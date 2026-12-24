"""Offline checks for tracked files, documentation and optional hosted artifacts."""

import argparse
import json
import posixpath
import re
import subprocess
from collections.abc import Iterator
from pathlib import Path
from urllib.parse import unquote, urlsplit

# Check common local artifacts even if force-added. Gitleaks handles secret detection.
PRIVATE_NAME = re.compile(
    r"(?i)(?:^|/)(?:\.env[^/]*|\.ssh|\.aws|\.gnupg|\.netrc|\.npmrc|\.pypirc|"
    r"\.git-credentials|secrets?|credentials|private|\.venv|node_modules|dist|"
    r"playwright-report|test-results|browser-profile[^/]*|[^/]*-profile|"
    r"id_(?:rsa|ed25519|ecdsa|dsa)[^/]*|[^/]*(?:ssh[-_]key|private[-_]key)[^/]*|"
    r"[^/]*[-_](?:key|rsa|ed25519|ecdsa)|(?:credentials|secrets?)\.[^/]+|"
    r"tmp|sha1sums\.txt|[^/]*\.(?:sql(?:\.gz)?|jsonl|dump|sqlite[\w-]*|db(?:-[\w-]+)?|"
    r"pem|p12|pfx|key|ppk|openssh|cnf|har|log|trace|sarif))(/|$)"
)
PRIVATE_DATA = re.compile(
    rb"(?i)-----BEGIN (?:[\w ]+ )?PRIVATE KEY-----|PuTTY-User-Key-File-\d+:|"
    rb"(?:[a-z]:[\\/]+users[\\/]+|/(?:home|users)/)[^/\\\s]+[/\\]"
)
LINK = re.compile(r"""\]\(\s*<?([^\s)>]+)|<(?:img|a)\b[^>]*?\b(?:src|href)=["']([^"']+)""")
FENCE = re.compile(r"^(?:~~~|```)")


def headings(markdown: str) -> set[str]:
    result = set()
    for title in re.findall(r"^#{1,6}\s+(.+)$", markdown, re.MULTILINE):
        slug = re.sub(r"[^\w -]", "", re.sub("<[^>]+>", "", title).strip().lower())
        result.add(slug.replace(" ", "-"))
    return result


def doc_errors(name: str, docs: dict[str, str], files: set[str]) -> Iterator[str]:
    """Resolve the project's inline links and images against case-sensitive Git paths."""
    in_code = False
    for number, line in enumerate(docs[name].splitlines(), 1):
        if FENCE.match(line):
            in_code = not in_code
        if in_code:
            continue
        for md, html in LINK.findall(line):
            url = urlsplit(md or html)
            if url.scheme == "https" or (url.scheme == "http" and url.hostname == "127.0.0.1"):
                continue
            location = f"{name}:{number}"
            if url.scheme or url.netloc or url.path.startswith("/"):
                yield f"{location} unsupported link"
                continue
            path = name
            if url.path:
                path = posixpath.normpath(
                    posixpath.join(posixpath.dirname(name), unquote(url.path))
                )
            if path not in files:
                yield f"{location} missing local target"
            elif (
                url.fragment and path in docs and unquote(url.fragment) not in headings(docs[path])
            ):
                yield f"{location} missing heading"
    if in_code:
        yield f"{name} unclosed code block"


def repository_errors(files: set[str]) -> Iterator[str]:
    docs = {}
    for name in sorted(files):
        path = Path(name)
        if PRIVATE_NAME.search(name) or path.is_symlink() or not path.is_file():
            yield "Review tracked paths for generated, private, missing or linked files"
            continue
        data = path.read_bytes()
        if PRIVATE_DATA.search(data):
            yield "Review tracked contents for private keys or local home paths"
        if path.suffix.lower() == ".md":
            docs[name] = data.decode("utf-8")
    for name in docs:
        yield from doc_errors(name, docs, files)

    readmes = [docs.get(name, "") for name in ("README.md", "README.en.md")]
    commands = [re.findall(r"```.*?```", text, re.DOTALL) for text in readmes]
    if not commands[0] or commands[0] != commands[1]:
        yield "Keep both README setup examples in sync"
    for text, other in zip(readmes, ("README.en.md", "README.md"), strict=True):
        for target in (other, "LICENSE", "docs/README.md", "frontend/public/THIRD_PARTY.md"):
            if f"]({target})" not in text:
                yield f"README missing reference to {target}"
    example = json.loads(Path("frontend/public/data/istanbul.json").read_bytes())
    if f"oldid={example['revision']}" not in docs.get("frontend/public/THIRD_PARTY.md", ""):
        yield "Update the capture attribution to the recorded revision"


def build_errors(files: set[str], revision: str) -> Iterator[str]:
    dist = Path("dist")
    assets = {
        name.removeprefix("frontend/public/")
        for name in files
        if name.startswith("frontend/public/")
    }
    for name in assets:
        source = Path("frontend/public") / name
        target = dist / name
        if not target.is_file() or source.read_bytes() != target.read_bytes():
            yield "Missing or changed public asset"
    # One HTML entry, one optional Network import from the entry, and local CSS fonts.
    if not all((dist / name).is_file() for name in ("index.html", "licenses.md")):
        yield "Missing hosted entry point or license report"
        return
    html = (dist / "index.html").read_text(encoding="utf-8")
    linked = set(re.findall(r'"/(assets/[\w-]+\.(?:js|css))"', html))
    expected = assets | linked | {"index.html", "licenses.md"}
    for script in linked:
        if script.endswith(".js") and (dist / script).is_file():
            content = (dist / script).read_text(encoding="utf-8")
            imports = re.findall(r"""import\([`"']\./(Network-[\w-]+\.js)[`"']\)""", content)
            if len(imports) > 1:
                yield "Unexpected dynamic imports"
            expected.update("assets/" + name for name in imports)
    for css in linked:
        if css.endswith(".css") and (dist / css).is_file():
            text = (dist / css).read_text(encoding="utf-8")
            expected.update(re.findall(r"/(assets/[\w-]+\.woff2)", text))
    actual = set()
    for item in dist.rglob("*"):
        if item.is_symlink():
            yield "Symbolic link in hosted output"
        if item.is_file():
            actual.add(item.relative_to(dist).as_posix())
    if actual != expected:
        yield "Unexpected or missing file in hosted output"
    notices = (dist / "licenses.md").read_text(encoding="utf-8")
    for notice in ("lucide-react", "Feather", "react-dom", "graphology"):
        if notice not in notices:
            yield f"Missing bundled notice for {notice}"
    if not any(
        revision in file.read_text(encoding="utf-8")
        for file in dist.glob("assets/*.js")
        if file.relative_to(dist).as_posix() in linked
    ):
        yield "Hosted bundle does not identify this checkout"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", action="store_true", help="also check hosted output")
    args = parser.parse_args()
    files = set(subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")) - {""}
    errors = list(repository_errors(files))
    if args.build:
        revision = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
        errors.extend(build_errors(files, revision))
    for error in errors:
        print(error)
    print(f"Checked {len(files)} tracked paths, {len(errors)} problems")
    return int(bool(errors))


if __name__ == "__main__":
    raise SystemExit(main())
