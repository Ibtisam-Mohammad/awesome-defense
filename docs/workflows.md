# Workflow Evidence Model

The website's workflows are task-oriented recipes built from catalogue resources. They are not generated from category proximity, keyword similarity, or an assumed relationship between projects.

The editable source is `data/workflows.json`. `scripts/build_site_data.py` validates and merges it into `public/catalog.json`.

## Evidence Rules

1. A tool used in a stage must already exist in `README.md`. The generator resolves the canonical project URL and fails on an unknown resource.
2. Every stage, handoff, operator check, validation gate, limitation, and alternative route must reference at least one known source.
3. Sources are classified separately from relationship evidence. Maintainer documentation supports documented capabilities; maintainer worked examples add concrete inputs or commands; named public usage reports require an identifiable user and context.
4. A source record states the narrow claims it supports. Reviewers should confirm those claims against the linked page; the build validates references and structure, not the truth of prose.
5. Assumptions are displayed as assumptions. They must not be presented as verified compatibility or deployment evidence.
6. A successful software run is not treated as proof of operational suitability, accuracy, safety, legality, or field use.

The generated catalogue also derives a compatibility index from adjacent workflow handoffs. An edge cannot be authored independently: its producer, consumer, artifact, relationship type, and evidence references come from a validated workflow. Category proximity never creates an edge.

## Requirements and sample runs

Every recipe has a non-empty `requirements` list of sourced notes. Distinguish a recommended machine from a minimum and from a single tested environment. Use `usageReports` on the specific stage whose tool is discussed. An interview published by a third party qualifies only when an identified practitioner speaks directly about the named organisation's use. Distinguish a training exercise from an incident response. A report must never supply a technical edge or imply that another tool in the chain was used.

The optional `reproduction` record requires one sample with a matching `sha256`, a run date, environment, observed result and scope. The same sample URL must have the same digest everywhere. Use `imageProbe` for a representative raw JPEG in a GitHub photo repository. See [repeatable checks and results](reproduction.md).

### Practitioner feedback

In the [original UAV mapping discussion](https://www.reddit.com/r/UAVmapping/comments/1v91okp/which_opensource_tools_actually_belong_in_a/), contributors asked for actual tasks and identified PDAL conversion to COPC for QGIS as useful. Keep the file and its validation visible in that recipe. These comments guide topic selection. They do not establish a deployment. The Nepal training account and Almaty incident interview are evidence of particular activities, not evaluations of this site.

Each recipe links to a public result form. During weekly triage, identify the stage, version, input and observed result. Try to reproduce reported failures using public material. Record unresolved disagreements and request primary evidence before changing a claim. Do not promote anonymous submissions or inferred handoffs to verified usage.

## Evidence Classes

`documentation` records what a maintainer says the software accepts, produces, or supports. It does not prove that a deployment succeeded.

`worked-example` requires concrete sample data, commands, or an exercised sequence published by a maintainer. It is stronger reproducibility evidence, but it is not evidence of field use.

`usage-report` is reserved for a named organization's public account of using a resource in a real activity. Use the `public-usage-report` source type with `organisation`, `context` and an ISO `published` date. No source should receive this class from repository popularity, a feature list, or an anonymous comment.

## Evidence Types

`direct` means the cited primary source explicitly supports the capability, output, or handoff shown.

`cross-source` means separate primary sources document the producer and consumer sides of a shared artifact. The build requires two distinct source URLs. Reviewers must verify that each side is covered. The website labels this as a format-backed inference and does not claim native integration.

Examples:

- An official producer page says it exports GeoTIFF and an official consumer page says it opens GeoTIFF: valid `cross-source` handoff.
- A producer page explicitly says its GeoTIFF can be opened in the named consumer: valid `direct` file handoff.
- Two projects both mention mapping but do not document a shared artifact, protocol, or integration: no relationship should be added.

## Adding A Workflow

1. Define the task and its bounded outcome. Avoid broad outcomes such as "mission ready" or "operational system."
2. Add official sources and write only the claims each source directly supports.
3. Add stages using canonical project URLs from `README.md`.
4. Add one handoff for every adjacent stage. Name the artifact, transfer method, relationship type, and evidence type, and give it a `mapLabel` of 24 characters or fewer for the diagram arrow, such as `GeoTIFF` or `CoT over TLS`.
5. Add operator checks, validation gates, assumptions, and sourced limitations. If a source documents another way to reach the same result (a different tool, a built-in option, a manual fallback), add it under `alternatives`; it appears on the page as "Other ways to do it".
6. Set the review date, run `npm run catalog`, and inspect the generated workflow in the website.
7. Add public sample data only when a primary source publishes or indexes it, and state the limits of the sample.
8. Write for someone doing the task. Short sentences, second person where it reads naturally, exact values (paths, ports, defaults) instead of general advice.
9. Run `npm test` before review.

Each recipe intentionally stops at a bounded, observable result such as a file loaded for review or a message accepted by a server. None of the current recipes claims that its complete chain has been field deployed as one system.
