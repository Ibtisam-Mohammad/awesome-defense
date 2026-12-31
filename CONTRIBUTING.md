# Contributing

Thanks for helping improve Awesome Defence.

This repository is a curated map of public defence-adjacent resources. Suggest anything you think belongs. The maintainers read every submission and decide.

## Inclusion Criteria

A resource should:

- Fit the scope of physical defence, defence equipment, emergency response, unmanned systems, sensing, C2, geospatial tools, field communications, simulation, logistics, or related research.
- Be useful to practitioners, researchers, maintainers, or serious learners.
- Have a clear README, documentation, paper, dataset card, standard, or hardware description.
- Prefer open-source software, source-available repositories, open hardware, public papers, public datasets, public standards, or official documentation.
- Be placed in the most specific relevant section.

## Out Of Scope

One rule: nothing that is unlawful to publish or share. That means leaked or private material, export-controlled technical data, and tooling whose only use is an illegal act.

Everything else is judged on its merits when it arrives. If you are unsure whether something fits, open the issue and let the maintainers decide rather than filtering it yourself.

## Quality Bar

An addition must offer an original contribution or substantial practical value beyond the closest existing options. Speed of development, AI assistance, project age and star counts do not decide inclusion.

For a new resource, identify its closest predecessors, including relevant projects outside this list. Link the upstream project for forks or adaptations. Explain what someone can now do, what was reused and how to verify the difference. A working example, reproducible comparison, original dataset or specific practitioner report can demonstrate value. A new interface, renamed fork or small feature on its own rarely qualifies. A small change can qualify if it removes a major barrier and the submission demonstrates that outcome.

Maintainers compare the implementation, history, attribution and licence with earlier work. Record the comparison and a reproducible observation in the review. Describe unexplained overlap as an open question unless there is evidence of copying. Hold submissions with unresolved provenance or unsupported claims. Keep the catalogue description limited to demonstrated capabilities.

If you tried a recipe, [report a result or correction](https://github.com/Ibtisam-Mohammad/awesome-defense/issues/new?template=workflow-feedback.yml). Include failures and version differences. Never upload private logs or sensitive details.

These are about whether an entry earns its place, not whether it is allowed:

- No spam, SEO pages, affiliate links, or link farms.
- No broken links or projects with no usable public material.
- No context-only news articles, landscape pieces, commentary, or status updates.
- No duplicates unless the new entry adds meaningful context.
- No abandoned forks without unique value, unless historically important.
- No standalone courses or tutorials unless the repository also provides reusable code, data, standards, or hardware assets.

## Entry Format

Use this format:

```md
- [Name](URL) - One-sentence description. `OSS` `Active`
```

Good:

```md
- [QGroundControl](https://github.com/mavlink/qgroundcontrol) - Cross-platform ground control station for MAVLink-compatible drones. `OSS` `Active`
```

Avoid:

```md
- QGC - drone stuff
```

## Tags

Use tags sparingly:

- `OSS` - Open-source software with a visible open-source license
- `Source-available` - Public source repository without a verified open-source license
- `HW` - Open hardware or hardware design files
- `Dataset` - Dataset, benchmark, or corpus
- `Paper` - Public paper, preprint, or academic publication
- `Standard` - Protocol, standard, or interoperability artifact
- `Index` - Curated list, directory, or source hub
- `Active` - Recently maintained or visibly active
- `Archive` - Inactive but historically useful
- `Dual-use` - Has both civilian and military/defence applications
- `Fork` - Fork retained because it has curated value distinct from, or newer than, the upstream repository

The machine-readable tag vocabulary is kept in `data/tags.json`.

## Duplicate Entries

Before adding a duplicate URL, check `docs/duplicate-urls.md` and make sure the repeated entry adds useful section-specific context.

## Validation

Run the local validator before submitting a pull request:

```sh
python3 scripts/validate_readme.py --check-duplicate-report docs/duplicate-urls.md
```

If your change intentionally adds or removes a cross-section duplicate, regenerate the duplicate report:

```sh
python3 scripts/validate_readme.py --write-duplicate-report docs/duplicate-urls.md
```

## Pull Request Checklist

- [ ] The link is public, working, and lawful to share.
- [ ] The description is neutral, concise, and useful.
- [ ] The entry is in the most relevant section.
- [ ] The entry uses the standard format.
- [ ] Metadata tags use the vocabulary in `data/tags.json`.
- [ ] Any duplicate URL is intentional and reflected in `docs/duplicate-urls.md`.
- [ ] `python3 scripts/validate_readme.py --check-duplicate-report docs/duplicate-urls.md` passes.
- [ ] When catalogue inputs change, run `npm run catalog` and include `public/catalog.json`. See [the website guide](docs/website.md) for repository moves, workflow evidence and tests.

## Maintenance Notes

Maintainers may remove entries that disappear, are taken over by spam, lose public access, or no longer fit the scope.
