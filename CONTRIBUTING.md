# Contribute

1. Install Node 26, [Bun](https://bun.sh) 1.4 and Python 3.12.
2. Install the packages: `npm install`.
3. Install the validator libraries: `python3 -m pip install -r checks/requirements.txt`.
4. Make one change in a new branch.
5. Run the gate: `sh scripts/gate.sh origin/main`.
6. Open a pull request, and fill each section of the template. If a change of a drawing file has no visible effect, ask for the label `no-visual-change`.

The owner merges each pull request.

## The software factory

`factory/factory.yaml` declares the stages of a change. A person or an agent can do the work of each stage. Only the owner merges.

~~~mermaid
flowchart LR
  TRIAGE["Triage"] -->|a change is necessary| PLAN["Plan"]
  TRIAGE -->|no change| DONE(["End"])
  PLAN --> BUILD
  subgraph PR["One pull request"]
    BUILD["Build"] --> VERIFY["Verify"]
    VERIFY -->|a check fails| BUILD
    VERIFY -->|all checks pass| REVIEW["Review"]
    REVIEW -->|a defect| BUILD
  end
  REVIEW -->|nothing to change| HAND["Hand-over"]
  HAND -->|the owner merges| DONE
  HAND -->|the owner wants changes| PLAN
~~~

When the same correction is necessary two times, add a check and a row in `docs/correction-ledger.md`.
