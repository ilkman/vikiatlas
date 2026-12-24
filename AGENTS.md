# VikiAtlas engineering guide

## Mission and boundaries

Build a free, independent, non-commercial, open-source tool that helps Wikimedia contributors choose and verify work. Turkish Wikipedia is the first source. Keep publication, editorial judgment and moderation on the wiki. Never publish automatic edits. Preserve the GNU AGPL v3 license and offer corresponding source for hosted changes. Content and assets retain separate rights.

Consult [requirements](docs/PRD.md), [architecture](docs/ARCHITECTURE.md) and [roadmap](docs/ROADMAP.md) before changing contracts. Record materially different decisions and evidence. Keep the local path usable without credentials or Cloud Services access. Development and testing do not authorize deployment, public outreach or pushing to a remote.

## Work in this tree

- Python 3.14, Node 24, npm. Follow [README](README.md) for setup. Use the repository root as the working directory. FastAPI serves the production build at port 8000. Vite proxies local API traffic there. Playwright owns 8181.
- Keep provider transport in backend/mediawiki.py, domain and schema in backend/atlas.py, routes in backend/main.py. Keep transport, Graphology model, rendering, UI copy and state separate in frontend/src. Put reusable controls under ui. Keep service hosts allowlisted.
- Commit matching dependency pins and lockfiles. Review transitive, platform, licensing and bundle impact. Never commit generated dist, node_modules, virtual environments, credentials, database configuration, tokens, browser profiles or logs. Avoid unnecessary services and dependencies.
- For provider changes, verify current official documentation. Use an identifying contact User-Agent, HTTPS, bounded limits, pagination, deadlines, cache, rate controls and retry with provider delays. Keep large scans away from interactive APIs. No upstream load testing.
- Preserve wiki ID, page identity, edge direction, provenance, sample limits, partial state, UTC acquisition time and attribution. Do not infer readership, quality or missing content from absence in a sample. Never label snapshots, synthetic data or test fixtures as live. Use plain text for untrusted wiki data.
- Preserve privacy. No analytics, raw query logging, visitor identifiers, forwarded credentials or third-party requests from the page by default. Review Cloud Services policy before storing personal data. Separate public and private caches. Recheck suppression and removal handling when storing observations.
- Turkish is the default interface. Add matching keys to both locales. Preserve source titles and test dotted İ and dotless ı. Keep light/dark contrast, narrow screens, keyboard and reduced motion in scope. Every graph action needs a text alternative. Do not communicate direction by color alone.

## Public Repository Hygiene

Apply this policy to **every feature, fix, refactor and release**, including documentation, infrastructure and automated changes.

- Before each commit, check effective Git author and committer privately, including environment overrides and repository-local settings. Confirm both identities are suitable for publication. Never include raw identity output in issues, logs or reports.
- Inspect status, staged paths, the complete staged diff, binaries and generated output. Stage only necessary files. Run the [repository and secret checks](docs/DEVELOPMENT.md#checks). Also look for unintended personal information, paths, private URLs, machine names and internal notes. Stop on exposure, contain it and follow [security guidance](SECURITY.md).
- Read rendered public documentation. Inspect every screenshot and metadata for personal content, attribution and safe examples. Preserve the [license](LICENSE), applicable notices, content rights and matching source link.
- Maintain [Turkish](README.md) and [English](README.en.md) READMEs together when relevant. Update the [changelog](CHANGELOG.md) and applicable technical documentation. Separate implemented behavior, measured evidence, hypotheses and plans. Verify public claims at the cited sources.
- Use professional, descriptive commits and PRs. Record actual checks, review findings, unresolved limitations and unverified assumptions. Inspect public CI output, artifacts and PR text after publication. Do not copy secrets or unnecessary personal details into any of them.

## Verification

Run the applicable checks and report what you actually ran. With the virtual environment active and npm dependencies installed, the full sequence is

~~~sh
python -m scripts.check_repository
python -m pip check
python -m ruff check backend tests scripts
python -m ruff format --check backend tests scripts
python -m pytest
npm run check
npm test
npm run build
npm run e2e
~~~

Use `npm run format` and `python -m ruff format backend tests scripts` for formatting. Browser setup is in the [development guide](docs/DEVELOPMENT.md). Tests must run without contacting Wikimedia. Keep live verification explicit with `python -m scripts.check_live`. When intentionally refreshing the capture, inspect it for unwanted data and update [the notice](frontend/public/THIRD_PARTY.md) with its revision and any license changes. Check narrow desktop and mobile layouts for UI changes. Request an independent review for releases or material changes to data semantics, privacy or authorization. Document limitations and results. Toolforge steps are gated by [the readiness guide](docs/TOOLFORGE.md).
