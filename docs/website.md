# Catalogue Website

The website is a static catalogue and workflow interface generated from `README.md` and `data/workflows.json`. Resource curation stays in the README. The workflow data includes requirements, stage-specific usage reports and bounded [sample runs](reproduction.md). The [weekly maintenance job](maintenance.md#weekly-review) checks the sources and prepares a metadata patch. Commit the generated `public/catalog.json` to detect drift during review.

The generated index groups the catalogue's 49 domains into capability families, preserves every README appearance for provenance, and exposes stable resource deep links. The capability taxonomy lives in `scripts/build_site_data.py`; generation fails when a domain is missing from it or mapped more than once.

The workflow generator resolves every stage back to a canonical README resource. It also rejects unknown evidence references, missing handoffs, unsourced checks or limitations, duplicate IDs, and handoffs that do not follow the declared stage order. The authoring and evidence rules are documented in [`docs/workflows.md`](workflows.md).

Shortlists are kept in memory if browser storage is unavailable. Otherwise they are stored only in the visitor's browser and can be copied or downloaded as Markdown. They do not change the README or send data to a service.

The interface uses one typeface, Inter, with Source Code Pro reserved for data such as hosts, dates, and file names; both are bundled through Fontsource and served from the same origin as the site. Colour is limited to a warm off-white canvas, an ink and grey text scale, and a single ruby accent used for the active navigation item, selected filters, focus rings, sequence markers, and the one primary action in each view. Evidence classes are distinguished by weight (outline, filled grey, filled ruby) rather than by hue. Motion uses progressive View Transitions for catalogue reflow and theme changes, with CSS fallbacks and a reduced-motion path for visitors who request it.

The **About** dialog, reachable from the header and footer, carries the project description, the four evidence rules, and the licence, so the individual views do not repeat them.

The production build is installable and precaches the application shell, generated catalogue, local fonts, and visual assets. After one successful online load, catalogue search and internal deep links continue to work offline. Remote project avatars may fall back to generated initials while offline.

## Operational Views

The header exposes five views. Each view keeps its active controls in the URL so a filtered result can be reviewed or shared directly.

- **Catalogue** searches and filters all curated resources. Search covers every README description, repository languages and licences, workflow titles, outcomes and exchanged formats. When only a workflow matches, the catalogue lists its tools. Licence, language and last-push filters use the dated GitHub snapshot and include an unknown value. The URL retains the query, filters, layout and optional open resource.
- **Workflows** presents source-backed task recipes with declared inputs, outputs, operator checks, handoffs, assumptions, limitations, sample data, and an evidence ledger. Each one opens with a diagram of its steps and what passes between them; clicking a step or an arrow scrolls to it.
- **Compare** starts empty. Pick up to four tools or load an example. Each connection distinguishes a documented handoff from a shared format and links to its evidence. Small screens stack the values for each field by resource.
- **Compatibility** lists only producer-artifact-consumer edges derived from adjacent stages in validated workflows. Similar names, tags, or categories do not create an edge. A map above the list draws every tool once, so shared tools such as OpenDroneMap and QGIS show up as junctions. Clicking a tool, or picking it in the Tool filter, narrows the list to its handoffs and fades the rest of the map.
- **Evidence** separates official documentation, official worked examples, and named public usage reports. A zero count is retained when the stronger evidence class has not been established.

Current view parameters include `license`, `language`, `maintenance`, `mode`, `workflow`, `compare`, `cq`, `ce`, `ct`, and `class`. Resource detail links can add `resource` without discarding the current view.

## GitHub Facts

`data/github.json` holds licence, main language, last push, latest release, stars, and archive and fork status for every GitHub-hosted entry, with the date it was fetched. Compare shows these for any tool, so tools outside the workflows still have something to compare. The build merges the file without network access; refresh it with `npm run github`, which needs `GITHUB_TOKEN`, `GH_TOKEN`, or a logged-in GitHub CLI and takes about ten requests. Commit the refreshed file with the regenerated catalogue.

These are GitHub's own facts. "None detected" for a licence means GitHub's licence detection found nothing; some projects state their licence only in the README.

## Diagrams

`src/flow.js` draws the workflow and compatibility diagrams as inline SVG, with no library. Each arrow shows the handoff's `mapLabel`, and a dashed arrow is a format match. A tool sits one column after the furthest tool that feeds it; an arrow that would cross another tool arcs over it. When the widest diagram doesn't fit the screen, all of them turn to run top to bottom. Colours come from the page's theme variables, so the diagrams follow light and dark mode.

## Logo

The source artwork lives at `design/logo-source.png` and is not deployed. `npm run logo` derives everything the site serves from it: the transparent header marks (`public/logo.png`, and `public/logo-dark.png` with the slate lifted for the dark theme), the favicon, which switches with the visitor's colour scheme, and the 192 and 512 px install icons. Edit the source, rerun the script, and commit the outputs.

## Local Development

The site requires Python 3 and Node.js 22 or newer.

```console
npm install
npx playwright install chromium
npm run dev
```

The development command rebuilds the catalogue before starting Vite.

## Checks

```console
npm run catalog:check
npm run build
npm test
npm run test:offline
```

`scripts/build_site_data.py` collapses repeated URLs into one website result while preserving every category in which the resource appears, then merges validated workflow data. GitHub Pages deployment runs from `.github/workflows/pages.yml` after changes reach `main`.

`npm test` verifies data integrity, desktop and mobile behavior, and an offline production preview. `npm run test:offline` rebuilds the site and runs only the service-worker check.

Before the first deployment, set the repository's Pages publishing source to **GitHub Actions** under **Settings > Pages**. Pushes to `main` run the reusable validation workflow before building and deploying. The manual deployment also requires `main`. Use the separate Validate workflow to check external URLs and repository availability.

The site works from the project address (`https://<owner>.github.io/awesome-defense/`) because every asset, data file, and in-page link is relative and all view state lives in the query string, so Pages needs no 404 fallback. The offline test serves the production build from `/awesome-defense/` to keep it that way.

## Updating The Catalogue

1. Edit and validate `README.md` using the existing contribution rules.
2. When adding a task recipe, edit `data/workflows.json` under the rules in `docs/workflows.md`.
3. Run `npm run catalog` to refresh `public/catalog.json`.
4. Run the README validator and website tests before opening a pull request.

For repository moves, use the [ID preservation and snapshot instructions](maintenance.md#catalogue-releases). Do not edit `public/catalog.json` by hand.
