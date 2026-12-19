#!/usr/bin/env python3
"""Validate factory/ against Open Factory Spec v0.2.0.

Two layers, as the spec defines them: each file against its JSON Schema (copied to
factory/schemas/), then the cross-file rules of SPEC.md that a schema cannot express.

  checks/validate_factory.py [factory-root]     prints each error, exit 1 when there is one

Needs jsonschema and PyYAML (CI installs pinned versions).
"""
import json
import os
import re
import sys

import yaml
from jsonschema import Draft202012Validator
from referencing import Registry, Resource

SCHEMA_DIR = os.path.join(os.path.dirname(__file__), "..", "factory", "schemas")
RESERVED = {"start", "end", "foreman"}


class _UniqueKeyLoader(yaml.SafeLoader):
    """A YAML loader that rejects a duplicate mapping key, as SPEC.md section 3 requires."""


def _mapping(loader, node, deep=False):
    keys = [loader.construct_object(key, deep=deep) for key, _ in node.value]
    duplicates = {key for key in keys if keys.count(key) > 1}
    if duplicates:
        raise yaml.constructor.ConstructorError(None, None, f"duplicate key {sorted(duplicates)}", node.start_mark)
    return loader.construct_mapping(node, deep)


_UniqueKeyLoader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _mapping)


def load_yaml(path):
    """Returns the mapping of one YAML file."""
    with open(path, encoding="utf-8") as fh:
        return yaml.load(fh, Loader=_UniqueKeyLoader) or {}


def load_frontmatter(path):
    """Returns (frontmatter mapping, body) of a Markdown file with a `---` fenced frontmatter."""
    with open(path, encoding="utf-8") as fh:
        text = fh.read().replace("\r\n", "\n")
    match = re.match(r"---\n(.*?)\n?---\n?(.*)", text, re.S)
    if not match:
        raise ValueError(f"{path}: no `---` frontmatter fences")
    return yaml.load(match.group(1), Loader=_UniqueKeyLoader) or {}, match.group(2)


def _validators():
    """Returns one validator for each schema file, with relative $refs resolved."""
    registry = Registry()
    schemas = {}
    for name in os.listdir(SCHEMA_DIR):
        if name.endswith(".schema.json"):
            with open(os.path.join(SCHEMA_DIR, name), encoding="utf-8") as fh:
                schemas[name] = json.load(fh)
            registry = registry.with_resource(name, Resource.from_contents(schemas[name]))
    return {name: Draft202012Validator({"$ref": name}, registry=registry) for name in schemas}


def _schema_errors(validator, document, label):
    return [f"{label}: {'/'.join(map(str, e.absolute_path)) or '(root)'}: {e.message}" for e in validator.iter_errors(document)]


def _scope_errors(scope, workers, root, path, names, foreman, owners):
    """Checks one blueprint scope and its nested scopes, and collects every stage name."""
    errors = []
    stages = scope.get("stages", {})
    starts = scope["start"]["to"]
    for edge in [starts] if isinstance(starts, str) else [e["stage"] for e in starts]:
        if edge not in stages:
            errors.append(f"{path}: start.to `{edge}` is not a stage of this scope")
    graph = {}
    for name, stage in stages.items():
        if name in names:
            errors.append(f"{path}: stage name `{name}` is not unique in the blueprint")
        names.add(name)
        if stage["worker"] not in workers:
            errors.append(f"{path}/{name}: worker `{stage['worker']}` has no workers/{stage['worker']}/worker.md")
        if owners and stage["worker"] == foreman:
            errors.append(f"{path}/{name}: the foreman is staffed inside a nested scope")
        prompt = stage.get("prompt")
        if isinstance(prompt, dict) and not os.path.isfile(os.path.join(root, prompt["file"])):
            errors.append(f"{path}/{name}: prompt file {prompt['file']} does not exist")
        targets = [stage["to"]] if isinstance(stage["to"], str) else [e["stage"] for e in stage["to"]]
        for target in targets:
            if target != "end" and target not in stages:
                errors.append(f"{path}/{name}: edge to `{target}`, which is not a sibling stage or end")
        graph[name] = targets
        if "stages" in stage:
            if stage["worker"] in owners:
                errors.append(f"{path}/{name}: worker containment is cyclic")
            errors += _scope_errors(stage, workers, root, f"{path}/{name}", names, foreman, owners | {stage["worker"]})
    seen, todo = set(), [starts] if isinstance(starts, str) else [e["stage"] for e in starts]
    while todo:
        node = todo.pop()
        if node not in seen and node in graph:
            seen.add(node)
            todo += graph[node]
    if not any("end" in graph[node] for node in seen):
        errors.append(f"{path}: `end` is not reachable from start")
    return errors


def _automation_errors(validator, root, workers, stage_names):
    """Checks each automation: its schema, its prompt, and that its worker or stage exists."""
    errors = []
    base = os.path.join(root, "automations")
    for slug in sorted(os.listdir(base)) if os.path.isdir(base) else []:
        label = f"automations/{slug}/automation.md"
        meta, body = load_frontmatter(os.path.join(root, label))
        errors += _schema_errors(validator, meta, label)
        if not body.strip():
            errors.append(f"{label}: the prompt body is empty")
        for key, known in (("worker", workers), ("stage", stage_names)):
            if isinstance(meta.get(key), str) and meta[key] not in known:
                errors.append(f"{label}: unknown {key} `{meta[key]}`")
    return errors


def validate(root):
    """Returns every schema and cross-file error of the factory tree at root."""
    validators = _validators()
    errors = []
    factory = load_yaml(os.path.join(root, "factory.yaml"))
    errors += _schema_errors(validators["factory.schema.json"], factory, "factory.yaml")

    workers = {}
    for name in sorted(os.listdir(os.path.join(root, "workers"))):
        meta, _ = load_frontmatter(os.path.join(root, "workers", name, "worker.md"))
        errors += _schema_errors(validators["worker.schema.json"], meta, f"workers/{name}/worker.md")
        workers[name] = meta
    foremen = [name for name, meta in workers.items() if meta.get("workerRole") == "foreman"]
    if len(foremen) != 1:
        errors.append(f"workers: exactly one foreman is required, found {foremen}")
    foreman = foremen[0] if foremen else None

    stage_names = set()
    blueprint = factory.get("blueprint")
    if blueprint:
        if blueprint["worker"] != foreman:
            errors.append(f"blueprint.worker `{blueprint['worker']}` is not the foreman")
        errors += _scope_errors(blueprint, workers, root, "blueprint", stage_names, foreman, set())
        errors += [f"workers/{n}: spawnableBy is not allowed with a blueprint" for n, m in workers.items() if "spawnableBy" in m]
        if stage_names & RESERVED:
            errors.append(f"blueprint: reserved stage names {sorted(stage_names & RESERVED)}")

    errors += _automation_errors(validators["automation.schema.json"], root, workers, stage_names)

    scorer_names = set()
    for slug in sorted(os.listdir(os.path.join(root, "scorers"))):
        meta, body = load_frontmatter(os.path.join(root, "scorers", slug, "scorer.md"))
        label = f"scorers/{slug}/scorer.md"
        errors += _schema_errors(validators["scorer.schema.json"], meta, label)
        if not body.strip():
            errors.append(f"{label}: the rubric body is empty")
        if meta.get("name") in scorer_names:
            errors.append(f"{label}: scorer name `{meta.get('name')}` is not unique")
        scorer_names.add(meta.get("name"))
        values = [entry["value"] for entry in meta.get("labels", [])]
        scores = [entry["score"] for entry in meta.get("labels", [])]
        passing = meta.get("passingScore", 0)
        if len(set(values)) != len(values):
            errors.append(f"{label}: label values are not unique")
        if not any(s >= passing for s in scores) or not any(s < passing for s in scores):
            errors.append(f"{label}: labels need one score at or above passingScore and one below it")
        errors += [f"{label}: unknown worker `{w}`" for w in meta.get("workers", []) if w not in workers]
        errors += [f"{label}: unknown stage `{s}`" for s in meta.get("stages", []) if s not in stage_names]

    for suite_slug in sorted(os.listdir(os.path.join(root, "benchmarks"))):
        base = os.path.join(root, "benchmarks", suite_slug)
        suite = load_yaml(os.path.join(base, "suite.yaml"))
        errors += _schema_errors(validators["benchmark-suite.schema.json"], suite, f"benchmarks/{suite_slug}/suite.yaml")
        files = sorted(f[:-5] for f in os.listdir(os.path.join(base, "tasks")) if f.endswith(".yaml"))
        if sorted(suite.get("tasks", [])) != files:
            errors.append(f"benchmarks/{suite_slug}: tasks list {sorted(suite.get('tasks', []))} differs from task files {files}")
        for config in suite.get("configurations", []):
            errors += [f"benchmarks/{suite_slug}: configuration `{config['name']}` names unknown worker `{o['worker']}`"
                       for o in config.get("workers", []) if o["worker"] not in workers]
        if suite.get("stage") and suite["stage"] not in stage_names:
            errors.append(f"benchmarks/{suite_slug}: unknown stage `{suite['stage']}`")
        for task in files:
            errors += _schema_errors(validators["benchmark-task.schema.json"], load_yaml(os.path.join(base, "tasks", task + ".yaml")),
                                     f"benchmarks/{suite_slug}/tasks/{task}.yaml")
    return errors


def main(argv):
    """Validates the tree at argv[1] (default factory/) and returns the exit code."""
    root = argv[1] if len(argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "factory")
    errors = validate(root)
    for error in errors:
        print(error, file=sys.stderr)
    print(f"factory: {len(errors)} error(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
