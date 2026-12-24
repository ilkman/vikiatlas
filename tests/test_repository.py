from pathlib import Path

import pytest

from scripts.check_repository import PRIVATE_DATA, PRIVATE_NAME, build_errors, doc_errors


@pytest.mark.parametrize(
    "name",
    [
        ".env.local",
        "a/.ssh/custom",
        "custom-key",
        "keys/work_ed25519",
        "backup.ppk",
        "dist/index.html",
        "test-results/video.webm",
        ".aws/credentials",
        "my-private-key.txt",
        "trwiki-20261201-page.sql.gz",
        "server.stage.sqlite-journal",
        "tmp/report.png",
        "replay.jsonl",
    ],
)
def test_private_or_generated_paths(name):
    assert PRIVATE_NAME.search(name)


def test_private_content_independent_of_filename():
    assert PRIVATE_DATA.search(b"-----BEGIN " + b"OPENSSH PRIVATE KEY-----")
    assert PRIVATE_DATA.search(b"C:" + b"/Users/" + b"example/work")
    assert not PRIVATE_NAME.search("frontend/public/INTER-LICENSE.txt")
    assert not PRIVATE_DATA.search(b"https://github.com/ilkman/vikiatlas")


def test_local_links_respect_git_case_and_reject_escape():
    docs = {
        "docs/page.md": "# Ölçüm\n[ok](#%C3%B6l%C3%A7%C3%BCm)\n"
        "[ok](../LICENSE)\n![bad](../license)\n[bad](../../LICENSE)\n"
        '[bad](#missing)\n<img src="lost.svg">\n[bad](file:///example)'
    }
    errors = list(doc_errors("docs/page.md", docs, set(docs) | {"LICENSE"}))
    assert len(errors) == 5
    assert errors[0].startswith("docs/page.md:4 ")
    assert errors[-1].endswith("unsupported link")


def test_hosted_artifacts(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    assets = Path("dist/assets")
    assets.mkdir(parents=True)
    Path("dist/licenses.md").write_text("lucide-react Feather react-dom graphology")
    assert list(build_errors(set(), "a" * 40))
    Path("dist/index.html").write_text('<script src="/assets/app.js"></script>')
    (assets / "app.js").write_text("a" * 40)
    assert not list(build_errors(set(), "a" * 40))
    (assets / "app.js").write_text("a" * 40 + ";import('./Network-build.js')")
    assert list(build_errors(set(), "a" * 40))
    (assets / "Network-build.js").write_text("")
    assert not list(build_errors(set(), "a" * 40))
    (assets / "extra.js").write_text("")
    assert list(build_errors(set(), "a" * 40))
    Path("dist/.env").write_text("")
    errors = list(build_errors(set(), "b" * 40))
    assert len(errors) == 2
