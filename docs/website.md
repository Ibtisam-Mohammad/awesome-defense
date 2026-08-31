# Catalogue Website

The website is a static catalogue and workflow interface generated from `README.md` and `data/workflows.json`. Resource curation stays in the README; task recipes and their primary-source evidence stay in the workflow data file. `public/catalog.json` is a build artifact committed only so drift can be detected during review.

The generated index groups the catalogue's 47 domains into capability families, preserves every README appearance for provenance, and exposes stable resource deep links. The capability taxonomy lives in `scripts/build_site_data.py`; generation fails when a domain is missing from it or mapped more than once.

The workflow generator resolves every stage back to a canonical README resource. It also rejects unknown evidence references, missing handoffs, unsourced checks or limitations, duplicate IDs, and handoffs that do not follow the declared stage order. The authoring and evidence rules are documented in [`docs/workflows.md`](workflows.md).

Shortlists are stored only in the visitor's browser and can be copied or downloaded as Markdown. They do not change the README or send data to a service.

Interface fonts are bundled through Fontsource and served from the same origin as the site. Motion uses progressive View Transitions for catalogue reflow and theme changes, with CSS fallbacks and a reduced-motion path for visitors who request it.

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
```

`scripts/build_site_data.py` collapses repeated URLs into one website result while preserving every category in which the resource appears, then merges validated workflow data. GitHub Pages deployment runs from `.github/workflows/pages.yml` after changes reach `main`.

Before the first deployment, set the repository's Pages publishing source to **GitHub Actions** under **Settings > Pages**. Later pushes to `main` deploy automatically.

## Updating The Catalogue

1. Edit and validate `README.md` using the existing contribution rules.
2. When adding a task recipe, edit `data/workflows.json` under the rules in `docs/workflows.md`.
3. Run `npm run catalog` to refresh `public/catalog.json`.
4. Run the README validator and website tests before opening a pull request.

Do not edit `public/catalog.json` by hand.
