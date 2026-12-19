# Vendored — do not edit here

This directory is a copy of [slopgate](https://github.com/asigdel29/slopgate),
which implements the code-degradation metrics from
[SlopCodeBench (arXiv:2603.24755)](https://arxiv.org/abs/2603.24755).

| | |
|---|---|
| Upstream revision | `a534d30563d8fb766c4f06036acb5f3aaa38fd6c` |
| Upstream version  | `a534d30` |

**Do not edit these files.** Change them upstream, then re-vendor by cloning
slopgate and running its `scripts/vendor.sh` against this repository:

```sh
git clone https://github.com/asigdel29/slopgate
cd slopgate && git checkout a534d30563d8fb766c4f06036acb5f3aaa38fd6c
./scripts/vendor.sh /path/to/this/repo
```

That script lives in the slopgate repository, not here. The engine's tests live
upstream and run in its CI; what runs here is the gate itself.

Repository-specific settings are **not** in this directory — they live in
`scripts/slop.config.json`, which re-vendoring deliberately leaves alone.
