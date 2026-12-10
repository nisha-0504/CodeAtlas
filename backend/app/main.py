from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="CodeAtlas API",
    description="AI-Powered Codebase Intelligence Platform",
    version="0.1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"]
)

@app.get("/")
def root():
    return {
        "application": "CodeAtlas",
        "message": "Welcome to CodeAtlas API",
        "version": "0.1.0"
    }

@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "service": "CodeAtlas Backend"
    }


from backend.app.repository import router as repository_router

app.include_router(repository_router)


from backend.app.analysis import router as analysis_router

app.include_router(analysis_router)


from backend.app.graph_api import router as graph_router

app.include_router(graph_router)


from backend.app.search_api import router as search_router

app.include_router(search_router)
