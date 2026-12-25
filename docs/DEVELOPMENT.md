# Local development

[Documentation](README.md) · [Türkçe kurulum](../README.md) · [English setup](../README.en.md) · [Contribution guide](../CONTRIBUTING.md)

Use Python 3.14 and Node.js 24 with npm. Start from the repository root. To test a PR, check out its branch before installing dependencies. Inspect unfamiliar scripts and run only trusted changes in an isolated environment. The quick start builds `dist` and serves it with FastAPI. Rebuild and restart after asset changes. Never expose a development server publicly.

## Development loop

Use the virtual environment created in the quick start. Activate it with `.\.venv\Scripts\Activate.ps1` in PowerShell or `. .venv/bin/activate` in a POSIX shell. If activation is unavailable, substitute the virtual environment’s Python executable in the commands below.

```sh
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log --no-proxy-headers --reload --reload-dir backend
```

In another terminal run `npm run dev` and open Vite’s printed loopback address. Vite proxies `/api` to FastAPI on port 8000. Only one server can use that port. The development and built origins have separate browser storage. Check [health](http://127.0.0.1:8000/api/health) without contacting Wikimedia.

In the built app, try [citation requests](http://127.0.0.1:8000/#/discover?kind=citations), [red links from Ankara](http://127.0.0.1:8000/#/discover?kind=red&q=Ankara) and the [atlas](http://127.0.0.1:8000/#/atlas). Type ankara after pressing **/**, use arrows and Enter, then inspect a row in **Liste**. Back restores navigation. The help dialog explains sampling and credits. Legacy title fragments remain supported.

## Checks

Install the browser once with `npx playwright install chromium`. On Windows with Edge installed, set `$env:PW_CHANNEL="msedge"` in the current PowerShell session instead. Playwright starts its own server on port 8181. The tests use fixtures or intercepted requests and do not require Wikimedia access. Dependency and browser installation require network access.

```sh
python -m scripts.check_repository
python -m pip check
python -m ruff check backend tests scripts
python -m ruff format --check backend tests scripts
python -m pytest
npm run check
npm test
npm run build
npm run e2e
```

Format with `python -m ruff format backend tests scripts` and `npm run format`. The repository check uses Git’s tracked path list and working files. Stage new documentation and assets first. It checks the inline link and image syntax used here, local Markdown headings, matching README setup commands, attribution and common accidental files. It does not crawl external URLs or replace review of GitHub’s rendered pages.

Use the [Gitleaks CLI](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1) from a verified release. Check identities and diffs privately. From the repository root run

```sh
gitleaks git --pre-commit --staged --redact=100 --ignore-gitleaks-allow .
gitleaks git --log-opts="--all --full-history -m" --redact=100 --ignore-gitleaks-allow .
```

For a filesystem sweep use `gitleaks dir --redact=100 --ignore-gitleaks-allow .`. This may include local dependencies and generated output. Verify the origin of each finding privately. Ignore patterns alone cannot protect arbitrary key filenames or already tracked files. Review binary metadata and screenshots manually. Consult the [security policy](../SECURITY.md) for a suspected exposure.

The separate [layout job](../.github/workflows/ci.yml) installs the development and offline pins together on Python 3.14. Reproduce in a disposable environment with `python -m pip install -r requirements-dev.txt -r requirements-layout.txt`, `python -m pip check` and `python -m pytest -v tests/test_network.py -k layout`. CI also checks the JUnit results for the builder test by name and rejects every skipped case in this selection. The web job keeps the runtime independent. It can skip these tests. No dump download or full graph build runs in CI.

The [verify job](../.github/workflows/ci.yml) checks fetched history with a checksum-pinned CLI and default rules. It uses read-only repository permissions and uploads no reports. It tests a [hosted build](TOOLFORGE.md#match-the-build-to-its-source) against the checked-out commit. A PR merge ref is temporary. CI never deploys.

## Explicit live checks

For [article research](HEALTH.md) use `python -m scripts.check_live --article` alone. This checks Ferrari, times 30 local cache hits, verifies no additional upstream attempts and checks the built asset budgets. Cold availability and evidence change. The offline cases in [test_health.py](../tests/test_health.py), [health.test.ts](../frontend/src/health.test.ts) and [Playwright](../e2e/health.spec.ts) need no external responses. Do not put live data in test fixtures.

The optional [network workflow](NETWORK.md) uses local files. Run `node scripts/benchmark_render.mjs` after browser setup for the offline SVG/Canvas/WebGL comparison. With the optional layout and production server running locally, use `node scripts/benchmark_map.mjs 8000` for the [map measurements](VISUALIZATION.md). Installing `requirements-layout.txt` also enables the offline builder test. For an explicit online check only, `python -m scripts.check_live --sitelinks tmp/verified.sqlite` sends two batches of 50 public item IDs to Wikidata and compares the current Turkish sitelinks with the dated snapshot. A discrepancy needs investigation for moves and drift. No title list is printed.

For activity alone run `python -m scripts.check_live --radar`. It reads one bounded window and, if available, one small article edit with its parent. It prints counts and timings without titles or excerpts. The 30 local repeats check cache reuse. Use the synthetic `tests/test_radar.py` replay and `frontend/src/radar.test.ts` for interruption drills. Never replay against a live provider.

`python -m scripts.check_live` makes real reads. Add `--discovery` to inspect six feeds and two filters serially. Run sparingly and never load test Wikimedia. Inspect revision IDs and source changes independently before updating [validation results](VALIDATION.md).

The optional `--refresh-example` replaces the [dated İstanbul capture](../frontend/public/data/istanbul.json). Inspect the file for suppressed or unwanted data, verify the revision, update [credits](../frontend/public/THIRD_PARTY.md) and rerun tests. Historical screenshots may refer to a different revision. Preserve those credits independently.

## License review

Check the [source license](../LICENSE), npm lockfile, both requirements files and installed package metadata after dependency changes. Preserve Python license files, including those for platform-specific packages. The current Python pins include MIT, BSD, Apache, PSF and MPL terms. The npm lock also includes build-only and platform-specific packages. Inspect the realized bundle separately.

Compare generated `dist/licenses.md` with installed license files, including Lucide’s Feather notice. Compare `dist/INTER-LICENSE.txt` with the installed Inter package. Keep the [asset notices](../frontend/public/THIRD_PARTY.md) with the served files. Verify matching source and any redistribution obligations for the actual release artifact before hosting.
