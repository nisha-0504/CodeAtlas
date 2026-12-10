import json
import os
import tempfile
import time

from threading import Lock

import numpy as np

from backend.app.repository import (
    REPOSITORY_DIR,
    extract_repository_files,
    run_git
)

from backend.app.analysis import (
    analyze_repository,
    read_python_source
)

from backend.app.embeddings import (
    MODEL_NAME,
    EMBEDDING_DIMENSION,
    get_embedding_model,
    generate_embeddings
)

from backend.app.chunking import build_code_chunks


INDEX_DIR = REPOSITORY_DIR.parent / "search_indexes"

INDEX_DIR.mkdir(parents=True, exist_ok=True)

INDEX_VERSION = 1

MAX_INDEX_CHUNKS = 3000

_index_lock = Lock()


def index_path(repository_id):

    return INDEX_DIR / f"{repository_id}.npz"


def save_index(repository_id, metadata, chunks, vectors):

    destination = index_path(repository_id)

    temporary_path = None

    try:

        with tempfile.NamedTemporaryFile(
            dir=INDEX_DIR,
            suffix=".npz",
            delete=False
        ) as temporary:

            temporary_path = temporary.name

            np.savez_compressed(
                temporary,
                vectors=vectors,
                payload=np.asarray(
                    json.dumps({
                        "metadata": metadata,
                        "chunks": chunks
                    }, ensure_ascii=False)
                )
            )

        os.replace(
            temporary_path,
            destination
        )

    finally:

        if temporary_path and os.path.exists(temporary_path):

            os.unlink(temporary_path)


def load_index(repository_id):

    with np.load(
        index_path(repository_id),
        allow_pickle=False
    ) as stored:

        vectors = stored["vectors"]

        payload = json.loads(
            stored["payload"].item()
        )

    metadata = payload["metadata"]
    chunks = payload["chunks"]

    if metadata["version"] != INDEX_VERSION:

        raise ValueError(
            "Index version changed. Rebuild the index."
        )

    if metadata["model"] != MODEL_NAME:

        raise ValueError(
            "Embedding model changed. Rebuild the index."
        )

    if vectors.shape != (
        len(chunks),
        EMBEDDING_DIMENSION
    ):

        raise ValueError(
            "Invalid embedding index dimensions."
        )

    if not np.isfinite(vectors).all():

        raise ValueError(
            "Invalid values in embedding index."
        )

    return metadata, chunks, vectors


def build_repository_index(repository_id, repository_path):

    with _index_lock:

        return _build_index(
            repository_id,
            repository_path
        )


def _build_index(repository_id, repository_path):

    start_time = time.perf_counter()

    commit = run_git([
        "-C",
        str(repository_path),
        "rev-parse",
        "HEAD"
    ]).stdout.decode().strip()

    analysis = analyze_repository(
        repository_path
    )

    repository_files = {
        item["path"]: item
        for item in extract_repository_files(
            repository_path
        )
    }

    model = get_embedding_model()

    chunks = []
    indexed_files = set()
    indexing_warnings = []

    for analyzed_file in analysis["files"]:

        path = analyzed_file["path"]

        if len(chunks) >= MAX_INDEX_CHUNKS:

            indexing_warnings.append({
                "path": path,
                "reason": "Index chunk limit reached"
            })

            continue

        file = repository_files[path]

        source = read_python_source(
            repository_path,
            file["object_id"]
        )

        file_chunks = build_code_chunks(
            source,
            path,
            analyzed_file,
            model.tokenizer
        )

        available = MAX_INDEX_CHUNKS - len(chunks)

        if len(file_chunks) > available:

            indexing_warnings.append({
                "path": path,
                "reason": "File partially indexed"
            })

        for chunk in file_chunks[:available]:

            token_count = len(
                model.tokenizer.encode(
                    chunk["embedding_text"],
                    add_special_tokens=True,
                    truncation=False
                )
            )

            if token_count > model.max_seq_length:

                indexing_warnings.append({
                    "path": path,
                    "reason": "Chunk exceeds model token limit"
                })

                continue

            chunks.append(chunk)

            indexed_files.add(path)

    vectors = generate_embeddings([
        chunk["embedding_text"]
        for chunk in chunks
    ])

    metadata = {
        "version": INDEX_VERSION,
        "repository_id": repository_id,
        "commit": commit,
        "model": MODEL_NAME,
        "embedding_dimension": EMBEDDING_DIMENSION,
        "total_chunks": len(chunks),
        "indexed_files": len(indexed_files),
        "python_files": analysis["statistics"]["python_files"],
        "analyzed_files": analysis["statistics"]["analyzed_files"],
        "failed_files": analysis["statistics"]["failed_files"],
        "skipped_files": analysis["statistics"]["skipped_files"],
        "warnings": indexing_warnings,
        "analysis_errors": analysis["errors"],
        "analysis_skipped": analysis["skipped"],
        "status": (
            "partial"
            if analysis["status"] == "partial"
            or indexing_warnings
            else "success"
        ),
        "indexing_time_seconds": round(
            time.perf_counter() - start_time,
            3
        )
    }

    save_index(
        repository_id,
        metadata,
        chunks,
        vectors
    )

    return metadata
