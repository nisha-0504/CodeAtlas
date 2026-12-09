import re
import time
import subprocess

from fastapi import APIRouter, HTTPException

from backend.app.repository import REPOSITORY_DIR
from backend.app.analysis import analyze_repository
from backend.app.graph import build_knowledge_graph


router = APIRouter(
    prefix="/api/repositories",
    tags=["Knowledge Graph"]
)


@router.get("/{repository_id}/graph")
def get_repository_graph(repository_id: str):

    if not re.fullmatch(
        r"[a-f0-9]{32}",
        repository_id
    ):

        raise HTTPException(
            status_code=400,
            detail="Invalid repository ID"
        )

    repository_path = REPOSITORY_DIR / repository_id

    if not repository_path.is_dir():

        raise HTTPException(
            status_code=404,
            detail="Repository not found"
        )

    start_time = time.perf_counter()

    try:

        analysis = analyze_repository(
            repository_path
        )

        graph_start = time.perf_counter()

        result = build_knowledge_graph(
            analysis
        )

        graph_time = (
            time.perf_counter() - graph_start
        )

        total_time = (
            time.perf_counter() - start_time
        )

        result["statistics"].update({
            "graph_build_time_seconds": round(
                graph_time, 4
            ),
            "total_processing_time_seconds": round(
                total_time, 4
            ),
            "circular_dependency_groups": len(
                result["dependency_cycles"]
            )
        })

        return {
            "repository_id": repository_id,
            **result,
            "analysis_coverage": {
                "python_files":
                    analysis["statistics"]["python_files"],
                "analyzed_files":
                    analysis["statistics"]["analyzed_files"],
                "failed_files":
                    analysis["statistics"]["failed_files"],
                "skipped_files":
                    analysis["statistics"]["skipped_files"]
            },
            "analysis_errors": analysis["errors"],
            "skipped_files": analysis["skipped"]
        }

    except subprocess.TimeoutExpired:

        raise HTTPException(
            status_code=504,
            detail="Knowledge graph generation timed out"
        )

    except subprocess.CalledProcessError:

        raise HTTPException(
            status_code=500,
            detail="Unable to read repository"
        )
