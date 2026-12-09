import io
import re
import time
import tokenize
import subprocess

from collections import Counter

from fastapi import APIRouter, HTTPException

from backend.app.repository import (
    REPOSITORY_DIR,
    extract_repository_files,
    run_git
)

from backend.app.analyzer import analyze_source


router = APIRouter(
    prefix="/api/repositories",
    tags=["Static Code Intelligence"]
)


MAX_PYTHON_FILES = 500
MAX_FILE_SIZE = 256 * 1024
MAX_TOTAL_SIZE = 5 * 1024 * 1024
MAX_ANALYSIS_SECONDS = 30


def read_python_source(repository_path, object_id):

    result = run_git([
        "-C",
        str(repository_path),
        "cat-file",
        "blob",
        object_id
    ], timeout=10)

    raw_content = result.stdout

    encoding, _ = tokenize.detect_encoding(
        io.BytesIO(raw_content).readline
    )

    return raw_content.decode(encoding)


def analyze_repository(repository_path):

    start_time = time.perf_counter()

    files = extract_repository_files(repository_path)

    python_files = [
        file for file in files
        if file["extension"] == ".py"
    ]

    analyzed_files = []
    skipped_files = []
    failed_files = []

    all_functions = []
    all_classes = []

    total_imports = 0
    total_calls = 0
    total_lines = 0

    processed_bytes = 0
    attempted_files = 0

    for file in python_files:

        path = file["path"]
        size = file["size_bytes"]

        reason = None

        if size > MAX_FILE_SIZE:
            reason = "File exceeds size limit"

        elif attempted_files >= MAX_PYTHON_FILES:
            reason = "Python file limit reached"

        elif processed_bytes + size > MAX_TOTAL_SIZE:
            reason = "Repository analysis size limit reached"

        elif (
            time.perf_counter() - start_time
            > MAX_ANALYSIS_SECONDS
        ):
            reason = "Analysis time budget reached"

        if reason:

            skipped_files.append({
                "path": path,
                "reason": reason
            })

            continue

        attempted_files += 1
        processed_bytes += size

        try:

            source = read_python_source(
                repository_path,
                file["object_id"]
            )

            result = analyze_source(
                source,
                path
            )

            if result["status"] == "error":

                failed_files.append({
                    "path": path,
                    "error": result["error"],
                    "line": result.get("line")
                })

                continue

            analyzed_files.append(result)

            all_functions.extend(
                result["functions"]
            )

            all_classes.extend(
                result["classes"]
            )

            total_imports += result["statistics"]["imports"]
            total_calls += result["statistics"]["calls"]
            total_lines += result["statistics"]["lines"]

        except (
            UnicodeError,
            SyntaxError,
            LookupError,
            ValueError,
            RecursionError,
            subprocess.CalledProcessError,
            subprocess.TimeoutExpired
        ) as error:

            failed_files.append({
                "path": path,
                "error": str(error)[:300]
            })

    complexity_scores = [
        function["complexity"]
        for function in all_functions
    ]

    distribution = Counter(
        function["complexity_rating"]
        for function in all_functions
    )

    complex_functions = sorted(
        all_functions,
        key=lambda function: function["complexity"],
        reverse=True
    )[:10]

    methods = sum(
        function["kind"] == "method"
        for function in all_functions
    )

    statistics = {
        "total_repository_files": len(files),
        "python_files": len(python_files),
        "analyzed_files": len(analyzed_files),
        "skipped_files": len(skipped_files),
        "failed_files": len(failed_files),

        "total_lines": total_lines,

        "total_functions": len(all_functions),
        "standalone_functions": len(all_functions) - methods,
        "total_methods": methods,
        "total_classes": len(all_classes),
        "total_imports": total_imports,
        "total_calls": total_calls,

        "async_functions": sum(
            function["is_async"]
            for function in all_functions
        ),

        "average_complexity": (
            round(
                sum(complexity_scores)
                / len(complexity_scores),
                2
            )
            if complexity_scores
            else 0
        ),

        "max_complexity": max(
            complexity_scores,
            default=0
        ),

        "complexity_distribution": {
            "Low": distribution.get("Low", 0),
            "Moderate": distribution.get("Moderate", 0),
            "High": distribution.get("High", 0),
            "Very High": distribution.get("Very High", 0)
        },

        "analysis_time_seconds": round(
            time.perf_counter() - start_time,
            3
        )
    }

    return {
        "status": (
            "partial"
            if failed_files or skipped_files
            else "success"
        ),
        "statistics": statistics,
        "top_complex_functions": complex_functions,
        "files": analyzed_files,
        "skipped": skipped_files,
        "errors": failed_files
    }


@router.get("/{repository_id}/analysis")
def get_repository_analysis(repository_id: str):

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

    try:

        result = analyze_repository(repository_path)

        return {
            "repository_id": repository_id,
            **result
        }

    except subprocess.TimeoutExpired:

        raise HTTPException(
            status_code=504,
            detail="Repository analysis timed out"
        )

    except subprocess.CalledProcessError:

        raise HTTPException(
            status_code=500,
            detail="Unable to read repository"
        )
