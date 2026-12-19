# Contribute

1. Install Node 26, [Bun](https://bun.sh) 1.4 and Python 3.12.
2. Install the packages: `npm install`.
3. Install the validator libraries: `python3 -m pip install -r checks/requirements.txt`.
4. Make one change in a new branch.
5. Run the gate: `sh scripts/gate.sh origin/main`.
6. Open a pull request, and fill each section of the template. If a change of a drawing file has no visible effect, ask for the label `no-visual-change`.

The owner merges each pull request.
