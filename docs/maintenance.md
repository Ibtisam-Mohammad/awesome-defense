# Maintenance

This repository is maintained as a curated index. The README is still the human-facing source of truth, with supporting machine-readable metadata in `data/`.

## Validation

### Weekly review

[Catalogue maintenance](https://github.com/Ibtisam-Mohammad/awesome-defense/actions/workflows/maintenance.yml) runs on Tuesdays at 07:37 UTC and can also be started manually. It is separate from Monday's external link and Git remote checks. It has read-only repository access. Each run records the base commit and keeps a review artifact for 30 days.

- Review the Actions summary each week. The evidence check requests each distinct URL, verifies both published input digests and checks the JPEG signature of one file per photo set. A network failure is a prompt to investigate. Retry transient failures before removing a source.
- Recheck each recipe and each source at least every 180 days. Future dates and overdue reviews fail the check. Read the claims against the original, check versions, platform assumptions and sample access, and revisit practitioner feedback. Advance `accessed` or `reviewed` only for items actually rechecked. Retain the original sample run date until a new run succeeds.
- Repository lookups run even when a source check fails. An unavailable repository, move, new archive or licence change stops the candidate refresh. Inspect the upstream history and licence, reconcile tags and preserve IDs for genuine moves. A GitHub API failure does not establish that a project disappeared.
- Otherwise the job refreshes the GitHub snapshot and regenerates the catalogue in the runner. Download the artifact from the trusted main-branch run, inspect `refresh.patch` and check that its base matches the current commit. An empty patch means nothing changed. For a non-empty patch use `git apply --check refresh.patch` then `git apply refresh.patch` on a review branch. If the base changed, rerun maintenance. Run the normal validation and tests before merging. The job never publishes unreviewed changes.

To run locally, use `python scripts/check_evidence.py` and `python scripts/fetch_github_facts.py --report metadata.md --output candidate.json` with a GitHub token for the second command. Keep the report and candidate outside the commit. [Repeat the sample checks](reproduction.md) when the input, software version or expected result changes.

### Editorial review

Compare each proposed addition with its upstream and closest earlier alternatives. Check the actual implementation, distribution terms, reusable work and examples. State a specific user benefit, its evidence and any untested claim. Hold a submission if a small change has no demonstrated benefit or if provenance remains unresolved. Development speed and AI assistance carry no negative weight. See the [contribution criteria](../CONTRIBUTING.md).

Run the local validator before opening or merging a pull request:

```sh
python3 scripts/validate_readme.py --check-duplicate-report docs/duplicate-urls.md
```

Run the slower external link check when doing a broader maintenance pass:

```sh
python3 scripts/validate_readme.py --check-external
```

Run the resource audit when reviewing curation quality:

```sh
python3 scripts/audit_resources.py --check-git
```

The resource audit writes `docs/resource-audit.md`, which is ignored by git and intended as a local review queue rather than a committed report.

Set `GITHUB_TOKEN` or `GH_TOKEN` and add `--github-api` when you need repository metadata such as archived status, last push date, license, stars, topics, and GitHub-native descriptions:

```sh
GITHUB_TOKEN=... python3 scripts/audit_resources.py --check-git --github-api
```

The API-backed audit also raises review prompts for unverified `OSS` licenses, stale untagged repositories, GitHub forks, low-reuse signals, and raw GitHub description suggestions that can ground README wording.

## Duplicate Review

The duplicate report tracks URLs that appear in more than one section. Cross-section duplicates are allowed when the resource is genuinely useful in each category, but same-section duplicates should be removed.

After intentionally adding or removing a cross-section duplicate, regenerate the report:

```sh
python3 scripts/validate_readme.py --write-duplicate-report docs/duplicate-urls.md
```

## Metadata

Allowed tags are defined in `data/tags.json`. Keep README legend text, `CONTRIBUTING.md`, and `data/tags.json` aligned when changing the tag vocabulary.

## Catalogue releases

When an upstream repository moves, confirm the new owner and record its existing catalogue ID under the new canonical URL in `data/resource-ids.json` before replacing the link. This preserves resource links, comparison URLs and shortlists. Give unrelated replacements their own IDs.

Run `npm run github` after changing repository URLs. A failed lookup leaves the previous snapshot intact. Resolve missing repositories before retrying. Run `npm run catalog` and commit the reviewed snapshot and catalogue together. See [the website guide](website.md) for release checks.

### Licence checks on 31 December 2026

A missing GitHub identifier can mean a project uses a nonstandard file layout or documents licences for individual components. The following upstream sources support retaining the existing OSS tags. Check component-specific terms before reuse.

- [RTKLIB](https://github.com/tomojitakasu/RTKLIB/blob/master/readme.txt) documents BSD terms with additional clauses.
- [AREDN](https://github.com/aredn/aredn) includes GPL v3 in its LICENSE file.
- [srsRAN Project](https://github.com/srsran/srsRAN_Project/blob/release_25_10/LICENSE) retains its AGPL v3 licence on the historical release. The default branch contains a transition notice.
- [NanoSat MO Framework](https://github.com/esa/nanosat-mo-framework) uses ESA Public License Weak Copyleft v2.4 in LICENCE.md.
- [Open MCT](https://github.com/nasa/openmct) identifies Apache 2.0 and supplies LICENSE.md and notices.
- [CloudCompare](https://github.com/CloudCompare/CloudCompare) describes GPL licensing and exceptions in its README.
- [PDAL](https://github.com/PDAL/PDAL) and [Potree](https://github.com/potree/potree) provide BSD-style licence files with component notices.
- [Safecast bGeigieZen](https://github.com/Safecast/bGeigieZen) identifies MIT in its README.
