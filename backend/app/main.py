import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.routers import account, auth, integrations, planning

logger = logging.getLogger("rise")


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Rise API", version="0.1.0", docs_url="/docs" if settings.environment != "production" else None, redoc_url=None)

    if settings.cors_origin_list:
        app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_methods=["*"], allow_headers=["Authorization", "Content-Type"])

    @app.middleware("http")
    async def security_headers(request: Request, call_next):  # noqa: ANN001, ANN202
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception) -> JSONResponse:
        # Log the type and path only: request bodies may hold tokens or addresses.
        logger.error("Unhandled %s on %s %s", type(exc).__name__, request.method, request.url.path)
        return JSONResponse({"detail": "Something went wrong on our side."}, status_code=500)

    @app.get("/health", tags=["meta"])
    def health() -> dict[str, object]:
        return {
            "status": "ok",
            "integrations": {
                "google_signin": bool(settings.signin_client_ids),
                "google_calendar": settings.google_calendar_configured,
                "routes": bool(settings.google_maps_api_key),
            },
        }

    for r in (auth.router, account.router, planning.router, integrations.router):
        app.include_router(r)
    return app


app = create_app()
