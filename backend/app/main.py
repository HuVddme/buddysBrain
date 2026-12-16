import os
import logging
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .routes import resources, search, passage_admin, ingestion, speech

app = FastAPI()


@app.exception_handler(PyMongoError)
async def library_unavailable(request, exc):
    logging.getLogger(__name__).warning("Library unavailable (%s)", type(exc).__name__)
    return JSONResponse(status_code=503, headers={"X-Error-Code": "library_unavailable"},
                        content={"detail": "The library is offline. Try again later or open a sample lesson."})


@app.get("/health")
def health():
    # Liveness only; do not claim database or AI readiness or expose credentials.
    return {"status": "ok"}

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv("FRONTEND_ORIGINS", "http://localhost:5173").split(",") if origin.strip()],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After", "X-Error-Code"],
)

# Include routes
app.include_router(resources.router)
app.include_router(search.router)
app.include_router(speech.router)
app.include_router(passage_admin.router)
app.include_router(ingestion.router)
app.include_router(ingestion.admin_router)
