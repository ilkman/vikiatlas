"""Read the line-per-tuple Wikimedia SQL export. Never execute dump SQL."""

import gzip
import hashlib
import re
from pathlib import Path

FIELDS = {
    "page": "page_id page_namespace page_title page_is_redirect page_is_new page_random "
    "page_touched page_links_updated page_latest page_len page_content_model page_lang",
    "redirect": "rd_from rd_namespace rd_title rd_interwiki rd_fragment",
    "linktarget": "lt_id lt_namespace lt_title",
    "pagelinks": "pl_from pl_from_namespace pl_target_id",
    "page_props": "pp_page pp_propname pp_value pp_sortkey",
    "categorylinks": "cl_from cl_sortkey cl_timestamp cl_sortkey_prefix cl_type "
    "cl_collation_id cl_target_id",
}
MAX_ROW = 2**20
MAX_ID = 20_000_000  # trwiki only. Bounds dense integer lookups even on sparse inputs.
QUOTED = rb"'(?:[^'\\]++|\\.)*+'"
FIELD = re.compile(rb"(" + QUOTED + rb"|NULL|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(,|\))")
LINK = re.compile(rb"\((\d+),(-?\d+),(\d+)\)[,;]\n")
ESCAPE = re.compile(rb"\\(.)")
ESCAPES = {
    b"0": b"\0",
    b"b": b"\b",
    b"n": b"\n",
    b"r": b"\r",
    b"t": b"\t",
    b"Z": b"\x1a",
    b"'": b"'",
    b'"': b'"',
    b"\\": b"\\",
}


def identifier(value: bytes) -> int:
    number = int(value)
    if not 0 < number <= MAX_ID:
        raise ValueError("ID outside the trwiki import budget")
    return number


def title(value: bytes) -> str:
    if not value.startswith(b"'"):
        raise ValueError("Expected quoted title")
    raw = ESCAPE.sub(lambda m: ESCAPES[m[1]], value[1:-1])
    if not 0 < len(raw) <= 255 or any(x < 32 or x == 127 for x in raw):
        raise ValueError("Invalid title")
    return raw.decode("utf8").replace("_", " ")


def verify(directory: Path, date: str, props: bool):
    names = list(FIELDS) if props else list(FIELDS)[:4]
    manifest = (directory / "sha1sums.txt").read_text(encoding="ascii").splitlines()
    files, hashes = {}, {}
    for table in names:
        name = f"trwiki-{date}-{table}.sql.gz"
        path = directory / name
        expected = [
            parts[0] for line in manifest if len(parts := line.split()) == 2 and parts[1] == name
        ]
        with path.open("rb") as file:
            if expected != [hashlib.file_digest(file, "sha1").hexdigest()]:
                raise ValueError(f"Unverified or incomplete {table} input")
        files[table], hashes[table] = path, expected[0]
    return files, hashes


def fields(line: bytes, count: int):
    pos, values = 1, []
    for i in range(count):
        match = FIELD.match(line, pos)
        if not match or match[2] != (b"," if i + 1 < count else b")"):
            raise ValueError("Unexpected SQL tuple")
        values.append(match[1])
        pos = match.end()
    if pos != len(line) - 2:
        raise ValueError("Trailing SQL data")
    return values


def rows(path: Path, table: str, offset=0):
    """Yield the uncompressed restart position, then a validated tuple."""
    columns = FIELDS[table].split()
    header = f"INSERT INTO `{table}` VALUES\n".encode()
    ddl = f"CREATE TABLE `{table}` (".encode()
    seen, active, inserted = [], bool(offset), bool(offset)
    with gzip.open(path, "rb") as source:
        position = source.seek(offset - 2 if offset else 0)
        if offset:
            seen = columns
            active = source.read(2) == b",\n"
            position = source.tell()
        if position != offset:
            raise ValueError("Checkpoint beyond EOF")
        while line := source.readline(MAX_ROW + 1):
            position += len(line)
            if len(line) > MAX_ROW:
                raise ValueError("Oversized dump row")
            if active:
                if not line.startswith(b"(") or line[-3:] not in (b"),\n", b");\n"):
                    raise ValueError("Expected one tuple per line")
                active = line[-2] == 44
                if table == "pagelinks":
                    if not (match := LINK.fullmatch(line)):
                        raise ValueError("Invalid link")
                    yield position, match.groups()
                else:
                    yield position, fields(line, len(columns))
            elif line == header and seen == columns:
                inserted = active = True
            elif line.startswith(ddl):
                seen = []
            elif line.startswith(b"  `"):
                seen.append(line.split(b"`")[1].decode("ascii"))
            elif line.startswith((b"INSERT", b"(")):
                raise ValueError("Unexpected schema or statement")
    if active or not inserted:
        raise ValueError("Incomplete SQL input")
