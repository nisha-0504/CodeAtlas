import re
import logging

from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.app.repository import REPOSITORY_DIR

from backend.app.search_index import (
    build_repository_index,
    load_index
)

from backend.app.retrieval import search_repository


router = APIRouter(
    prefix="/api/repositories",
    tags=["AI Code Search"]
)

logger = logging.getLogger(__name__)


class SearchRequest(BaseModel):

    query: str = Field(
        min_length=1,
        max_length=500
    )

    mode: Literal[
        "semantic",
        "keyword",
        "hybrid"
    ] = "hybrid"

    top_k: int = Field(
        default=10,
        ge=1,
        le=30
    )


def validate_repository(repository_id):

    if not re.fullmatch(
        r"[a-f0-9]{32}",
        repository_id
    ):

        raise HTTPException(
            status_code=400,
            detail="Invalid repository ID"
        )

    repository_path = (
        REPOSITORY_DIR / repository_id
    )

    if not repository_path.is_dir():

        raise HTTPException(
            status_code=404,
            detail="Repository not found"
        )

    return repository_path


@router.post("/{repository_id}/index")
def create_search_index(repository_id: str):

    repository_path = validate_repository(
        repository_id
    )

    try:

        metadata = build_repository_index(
            repository_id,
            repository_path
        )

        return {
            "indexed": True,
            **metadata
        }

    except Exception:

        logger.exception(
            "Search index generation failed"
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to create search index. Check server logs."
        )


@router.get("/{repository_id}/index")
def get_search_index(repository_id: str):

    validate_repository(repository_id)

    try:

        metadata, _, _ = load_index(
            repository_id
        )

        return {
            "indexed": True,
            **metadata
        }

    except FileNotFoundError:

        return {
            "repository_id": repository_id,
            "indexed": False
        }

    except Exception:

        logger.exception(
            "Unable to read search index"
        )

        raise HTTPException(
            status_code=409,
            detail="Search index unavailable. Rebuild the index."
        )


@router.post("/{repository_id}/search")
def search_code(
    repository_id: str,
    request: SearchRequest
):

    validate_repository(repository_id)

    query = request.query.strip()

    if not query:

        raise HTTPException(
            status_code=422,
            detail="Search query cannot be empty."
        )

    try:

        return search_repository(
            repository_id,
            query,
            request.mode,
            request.top_k
        )

    except FileNotFoundError:

        raise HTTPException(
            status_code=409,
            detail="Build the search index before searching."
        )

    except Exception:

        logger.exception(
            "Code search failed"
        )

        raise HTTPException(
            status_code=500,
            detail="Code search failed. Check server logs."
        )
