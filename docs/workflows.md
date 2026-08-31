# Workflow Evidence Model

The website's workflows are task-oriented recipes built from catalogue resources. They are not generated from category proximity, keyword similarity, or an assumed relationship between projects.

The editable source is `data/workflows.json`. `scripts/build_site_data.py` validates and merges it into `public/catalog.json`.

## Evidence Rules

1. A tool used in a stage must already exist in `README.md`. The generator resolves the canonical project URL and fails on an unknown resource.
2. Every stage, handoff, operator check, validation gate, and factual limitation must reference at least one known source.
3. The current first increment accepts official project documentation only. A later usage-evidence model may add institutional reports, public deployment records, or reproducible demonstrations as separate evidence classes.
4. A source record states the narrow claims it supports. Reviewers should confirm those claims against the linked page; the build validates references and structure, not the truth of prose.
5. Assumptions are displayed as assumptions. They must not be presented as verified compatibility or deployment evidence.
6. A successful software run is not treated as proof of operational suitability, accuracy, safety, legality, or field use.

## Evidence Types

`direct` means the cited primary source explicitly supports the capability, output, or handoff shown.

`cross-source` means separate primary sources document the producer and consumer sides of a shared artifact. The website labels this as a format-backed inference and does not claim native integration.

Examples:

- An official producer page says it exports GeoTIFF and an official consumer page says it opens GeoTIFF: valid `cross-source` handoff.
- A producer page explicitly says its GeoTIFF can be opened in the named consumer: valid `direct` file handoff.
- Two projects both mention mapping but do not document a shared artifact, protocol, or integration: no relationship should be added.

## Adding A Workflow

1. Define the task and its bounded outcome. Avoid broad outcomes such as "mission ready" or "operational system."
2. Add official sources and write only the claims each source directly supports.
3. Add stages using canonical project URLs from `README.md`.
4. Add one handoff for every adjacent stage. Name the artifact, transfer method, relationship type, evidence type, and non-claim where relevant.
5. Add operator checks, validation gates, assumptions, and sourced limitations.
6. Set the review date, run `npm run catalog`, and inspect the generated workflow in the website.
7. Run `npm test` before review.

The initial recipe, `uav-survey-orthophoto-review`, intentionally stops at a GeoTIFF loaded for GIS review. It does not claim that QGroundControl, OpenDroneMap, and QGIS form a native integration or that the chain has been field deployed as one system.
