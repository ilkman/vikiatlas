from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import httpx
from fastapi import FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import atlas
from .mediawiki import MediaWiki, Problem


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient(timeout=6, follow_redirects=False) as client:
        app.state.wiki = MediaWiki(client)
        yield


app = FastAPI(
    title="VikiAtlas",
    version="0.2.0",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url="/api/openapi.json",
)


@app.middleware("http")
async def headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; "
        "base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    )
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Content-Type-Options"] = "nosniff"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(Problem)
async def error(request: Request, exc: Problem):
    headers = {"Retry-After": str(exc.retry)} if exc.retry else {}
    return JSONResponse({"error": exc.code}, status_code=exc.status, headers=headers)


@app.exception_handler(RequestValidationError)
async def invalid(request: Request, exc: RequestValidationError):
    return JSONResponse({"error": "invalid"}, status_code=422)


@app.get("/api/health")
async def health():
    return {"status": "ok"}


Term = Annotated[str, Query(min_length=1, max_length=255)]


@app.get("/api/search", response_model=atlas.Search)
async def search(
    request: Request,
    q: Term,
    offset: Annotated[int, Query(ge=0, le=atlas.LAST_OFFSET, multiple_of=atlas.PAGE)] = 0,
):
    wiki = request.app.state.wiki
    term = atlas.normalize(q)
    return await wiki.cached(
        ("search", term, offset),
        90,
        lambda: atlas.checked(atlas.Search, atlas.search(wiki, term, offset)),
    )


@app.get("/api/graph", response_model=atlas.Graph)
async def graph(request: Request, title: Term):
    wiki = request.app.state.wiki
    term = atlas.normalize(title)
    return await wiki.cached(
        ("graph", term), 600, lambda: atlas.checked(atlas.Graph, atlas.graph(wiki, term))
    )


@app.get("/api/discover", response_model=atlas.Discovery)
async def discover(
    request: Request,
    kind: atlas.Task,
    scope: atlas.Scope = "all",
    q: Annotated[str, Query(max_length=255)] = "",
    offset: Annotated[int, Query(ge=0, le=atlas.LAST_BATCH, multiple_of=atlas.BATCH)] = 0,
):
    wiki = request.app.state.wiki
    term = atlas.selection(kind, scope, q, offset)
    provider: atlas.DiscoveryProvider = atlas.ActionDiscovery(wiki)
    return await wiki.cached(
        ("discover", kind, scope, term, offset),
        300,
        lambda: atlas.checked(atlas.Discovery, provider.discover(kind, scope, term, offset)),
    )


dist = Path(__file__).resolve().parents[1] / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")
