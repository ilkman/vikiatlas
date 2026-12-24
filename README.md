# VikiAtlas

Türkçe Vikipedi'de bir madde arayın, bağlantı yönlerini inceleyin ve başka bir maddeyi merkeze alarak keşfe devam edin. **Liste** görünümü aynı ilişkileri metinle gösterir. Bir başlığı tarayıcınıza kaydedebilir veya kaynak maddeyi Vikipedi'de açabilirsiniz.

VikiAtlas is a free, independent, non-commercial, read-only contributor tool. The current local proof of concept covers Turkish Wikipedia. It samples up to 24 neighbors of a chosen article and verifies actual directed links among the selected pages. The counts apply to the visible sample. No account, database, API key or Toolforge membership is needed.

## Run locally

Use Python 3.14 and Node.js 24 with npm. From the repository root in PowerShell, run

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
npm ci
npm run build
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log --no-proxy-headers
```

On macOS or Linux, create the environment with `python3.14 -m venv .venv` and use `.venv/bin/python` in place of the Windows executable. Open [VikiAtlas](http://127.0.0.1:8000). Stop the server with Ctrl+C. For hot reload add `--reload --reload-dir backend` to Uvicorn and run `npm run dev` in another terminal. Vite proxies `/api` to port 8000. Build before starting the single-server version.

Try **/**, type **ankara**, select a result with the arrow keys and press Enter. Choose a node to recenter. Browser Back retraces navigation. Use the legend to filter and **?** for sampling and licensing details. Change the UI language in the globe menu. Article content stays in Turkish.

New queries require network access to tr.wikipedia.org. If the initial İstanbul request fails, a [dated, real capture](frontend/public/data/istanbul.json) appears with the label **Kayıtlı örnek**. Other failed queries display an error. When results are cached, the retrieval time stays unchanged. Bookmarks persist on this browser. The history panel only tracks this tab in memory. Browser history can separately retain visited titles.

## Verify

Run these checks with the virtual environment active and the JS dependencies installed. On Windows activation is optional if you substitute the virtual environment executable for `python`.

```sh
python -m pip check
python -m ruff check backend tests scripts
python -m ruff format --check backend tests scripts
python -m pytest
npm run check
npm test
npm run build
npx playwright install chromium
npm run e2e
```

On Windows with Edge installed, use `$env:PW_CHANNEL="msedge"` instead of installing Chromium. The browser suite starts its own server on port 8181. CI tests intercept API calls and run without Wikimedia. To measure real reads separately, run `python -m scripts.check_live`. The optional `--refresh-example` replaces the İstanbul capture. Check the revision and update [content credits](frontend/public/THIRD_PARTY.md) before committing a refresh.

## Project guide

| Document | Use |
| --- | --- |
| [Product requirements](docs/PRD.md) | Contributor goals, workflows, scope, measurements and safeguards |
| [Research notes](docs/RESEARCH.md) | Related tools, sources, policy and compatibility findings |
| [Architecture](docs/ARCHITECTURE.md) | API contract, sampling, tradeoffs and future data model |
| [Roadmap](docs/ROADMAP.md) | Delivery phases and testable gates |
| [Toolforge preparation](docs/TOOLFORGE.md) | Pending access, build checks, launch and rollback plan |
| [Validation](docs/VALIDATION.md) | Local measurements, independent review and gaps |
| [AGENTS.md](AGENTS.md) | Engineering instructions |

This checkout has no production deployment configured. The [GNU AGPL v3](LICENSE) covers VikiAtlas code. Wikipedia content, the Wikimedia Commons image, Inter and third-party software retain their [own licenses](frontend/public/THIRD_PARTY.md). Any served version must link to the corresponding source. This project has no Wikimedia Foundation endorsement.
