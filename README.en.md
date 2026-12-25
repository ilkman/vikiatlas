# <img src="frontend/public/mark.svg" width="38" alt=""> VikiAtlas

[Türkçe](README.md) · **English** · [![CI · main](https://github.com/ilkman/vikiatlas/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ilkman/vikiatlas/actions/workflows/ci.yml?query=branch%3Amain) · [GNU AGPL-3.0-only](LICENSE)

Find a Turkish Wikipedia article to improve, inspect the evidence behind the suggestion and make your edit on Wikipedia. VikiAtlas is a free, open-source, read-only workspace.

**Development status** · Runs locally without an account, API key or Toolforge access. Only the optional snapshot network needs a local database. There is no public deployment yet.

![Home view with articles requesting citations and a choice of contribution tasks](docs/screenshots/home.png)

## Choose a contribution

1. **Home** previews up to four articles requesting more citations. In **Discovery**, choose more citations, unsourced claims, orphaned articles, uncategorized articles, style cleanup or red links.
2. For more citations, unsourced claims, orphaned articles and style cleanup, try İstanbul as a **Topic** or Örümcekler as a **Category**. Open **Evidence**, check the retrieval time and compare the article revision with the current record. For red links, try Ankara as the referring article.
3. In **Article atlas**, press **/** to search. Select an article and inspect link directions on the graph or in **List**. Filter to neighbors linked in the lead, save a title or share a link. Use the globe menu to switch the interface from Turkish to English.
4. In **VikiRadar**, filter article changes, new articles or log entries. Select **Inspect** to check revision evidence. **Diff** opens the full comparison on Wikipedia. Show incoming records when you are ready.
5. In **[Network](docs/NETWORK.md)**, explore a dated Turkish Wikipedia snapshot offline. Zoom into a community on the [optional map](docs/VISUALIZATION.md), search for an article or trace a directed path. Labels are examples. A community can span many topics. With category evidence enabled, select one to compare overlapping category shares and open their Wikidata records. Template links can influence the groups. Check current evidence in Discovery or VikiRadar.

6. Open **[Article health](http://127.0.0.1:8000/#/health?title=Ferrari)** from a result or search for a title. Follow the template to its section, check named references and compare cited titles and dates. **Compare** requests one English or German counterpart through Wikidata. On an article map, **Check maintenance templates** separately requests current evidence for up to 25 pages.

![Article atlas showing sampled links and article details for İstanbul](docs/screenshots/atlas.png)

[More screenshots and verification examples](docs/DISCOVERY.md) · Local application on 24 December 2026. Panorama © Juraj Patekar, CC BY 2.0. İstanbul excerpt © Turkish Wikipedia contributors, CC BY-SA 4.0. [Sources and modifications](frontend/public/THIRD_PARTY.md).

## Interpreting results

- [Article evidence](docs/HEALTH.md) describes a bounded observation. A matching identifier, an archive field or a difference between editions cannot establish reliability, availability or missing facts. Check the original source and the current article. There is no quality score.

- [VikiRadar](http://127.0.0.1:8000/#/radar) checks selected namespaces about every 20 seconds while open. It examines up to 200 records from the last 15 minutes. Counts describe the sample only. Interruptions can leave gaps. An entry does not imply that review is pending. [Scope and limitations](docs/RADAR.md).

- Lists are bounded. Indexes can lag and template links can mislead. The atlas shows up to 24 neighbors. Absence from the sample cannot rule out a link.
- **A red link does not establish notability.** Check alternate titles, redirects and reliable sources. Linking to an existing article may be enough.
- Current evidence requires internet access. A dated example may appear if the İstanbul graph fails to load. Home and discovery have no offline worklists. The [snapshot setup](docs/NETWORK.md#try-it-locally) is separate. No dumps or database are bundled.
- **Planned work** includes broader validation, reproducible lists and export. The [roadmap](docs/ROADMAP.md) explains the conditions for each.

## Quick start

Install Git, Python 3.14 and Node.js 24 with npm. Clone the repository and run the commands from its root.

```sh
git clone https://github.com/ilkman/vikiatlas.git
cd vikiatlas
```

**Windows · PowerShell**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
npm ci
npm run build
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log --no-proxy-headers
```

**Linux · macOS**

```sh
python3.14 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
npm ci
npm run build
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log --no-proxy-headers
```

[Open the application](http://127.0.0.1:8000/). Stop the server with Ctrl+C.

## Development and testing

Python, FastAPI and HTTPX access Turkish Wikipedia’s MediaWiki API. The interface uses React, TypeScript, Vite, Tailwind CSS and Graphology.

- With the backend running, use `npm run dev` in a second terminal for frontend development.
- With the virtual environment active, run `python -m pytest`, `npm run check`, `npm test`, `npm run build` and `npm run e2e`. Run `npx playwright install chromium` before the first browser test.
- The [development guide](docs/DEVELOPMENT.md) covers setup, all checks and optional live reads. The [documentation directory](docs/README.md) links to architecture, research and test results.

## Contributing and security

[Get support in Turkish or English](SUPPORT.md) · [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Changelog](CHANGELOG.md)

[Report vulnerabilities privately](SECURITY.md). Saved articles and preferences stay in your browser. Searches and selected titles go to the server and, when needed, to Wikimedia. See [privacy and logging limits](PRIVACY.md).

VikiAtlas code is licensed under the [GNU AGPL v3](LICENSE). Make corresponding source available for changes served over a network. [Turkish Wikipedia](https://tr.wikipedia.org/) content, the Commons image, font and dependencies have [separate licenses](frontend/public/THIRD_PARTY.md). VikiAtlas is an independent, non-commercial project with no affiliation with or endorsement by the Wikimedia Foundation.
