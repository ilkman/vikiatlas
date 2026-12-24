"""Bounded local reconciliation experiment. Never writes to a published snapshot."""

import argparse
import hashlib
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

type Title = Annotated[str, Field(min_length=1, max_length=255, pattern=r"^[^\x00-\x1f\x7f]+$")]
type Id = Annotated[int, Field(gt=0, le=20_000_000)]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: Id
    title: Title
    revision: int = Field(gt=0)
    links: list[Title] | None = None
    redirect: Title | None = None

    @model_validator(mode="after")
    def complete(self):
        if (self.links is None) == (self.redirect is None):
            raise ValueError("Require complete links or redirect")
        return self


class Observation(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    project: Literal["trwiki"]
    baseline: str = Field(pattern=r"^[a-f0-9]{64}$")
    sequence: int = Field(ge=1)
    records: list[Record] = Field(max_length=4096)
    removed: list[Id] = Field(max_length=4096)


def derive(pages):
    by_name = {r.title: r for r in pages.values()}
    if len(by_name) != len(pages) or sum(len(r.links or []) for r in pages.values()) > 100000:
        raise ValueError("Ambiguous title or replay limit")
    edges = set()
    for pid, record in pages.items():
        for label in record.links or []:
            target = by_name.get(label)
            for _ in range(8):
                if not target or not target.redirect:
                    break
                target = by_name.get(target.redirect)
            if target and not target.redirect and target.id != pid:
                edges.add((pid, target.id))
    return edges


class Replay:
    """Apply complete page observations, never infer link deltas from event metadata."""

    def __init__(self):
        self.baseline = None
        self.seen = {}
        self.pages = {}
        self.edges = set()

    def apply(self, batch: Observation):
        digest = hashlib.sha256(batch.model_dump_json().encode()).digest()
        if self.seen.get(batch.sequence) == digest:
            return False
        if (
            self.baseline not in (None, batch.baseline)
            or batch.sequence != len(self.seen) + 1
            or batch.sequence > 10000
        ):
            raise ValueError("Reconcile gap, conflicting replay or baseline change first")
        changed = {r.id: r for r in batch.records}
        if len(changed) != len(batch.records) or changed.keys() & set(batch.removed):
            raise ValueError("Conflicting records")
        pages = self.pages.copy()
        for pid in batch.removed:
            pages.pop(pid, None)
        pages.update(changed)
        if len(pages) > 4096:
            raise ValueError("Page budget exceeded")
        # A move, removal or redirect can invalidate other pages' resolved destinations.
        edges = derive(pages)
        self.baseline = batch.baseline
        self.pages, self.edges = pages, edges
        self.seen[batch.sequence] = digest
        return True


def replay(source):
    state = Replay()
    while line := source.readline(1048577):
        if len(line) > 1048576:
            raise ValueError("Oversized observation")
        state.apply(Observation.model_validate_json(line))
    return state


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    try:
        with parser.parse_args().input.open("rb") as stream:
            state = replay(stream)
    except ValueError:
        parser.error("Incomplete or invalid replay")
    print(len(state.seen), "batches", len(state.pages), "pages", len(state.edges), "links")
