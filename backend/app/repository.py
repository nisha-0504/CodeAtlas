import os
import re
import shutil
import subprocess
import uuid

from pathlib import Path, PurePosixPath
from collections import Counter
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel


router = APIRouter(
    prefix="/api/repositories",
    tags=["Repository Intelligence"]
)

BASE_DIR = Path(__file__).resolve().parents[2]
REPOSITORY_DIR = BASE_DIR / "data" / "repositories"
REPOSITORY_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILES = 10000

LANGUAGE_MAP = {
    ".py": "Python",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".java": "Java",
    ".c": "C",
    ".cpp": "C++",
    ".h": "C/C++ Header",
    ".html": "HTML",
    ".css": "CSS",
    ".json": "JSON",
    ".md": "Markdown",
    ".yaml": "YAML",
    ".yml": "YAML",
    ".sql": "SQL",
    ".go": "Go",
    ".rs": "Rust",
    ".kt": "Kotlin",
    ".swift": "Swift",
    ".sh": "Shell",
    ".ipynb": "Jupyter Notebook"
}


class RepositoryRequest(BaseModel):
    url: str


def validate_github_url(url):

    pattern = (
        r"https://github\.com/"
        r"([A-Za-z0-9][A-Za-z0-9-]{0,38})/"
        r"([A-Za-z0-9_.-]{1,100}?)(?:\.git)?/?"
    )

    match = re.fullmatch(pattern, url.strip())

    if not match:
        raise HTTPException(
            status_code=400,
            detail="Invalid GitHub repository URL"
        )

    owner, name = match.groups()

    if name in {".", "..", ".git"}:
        raise HTTPException(
            status_code=400,
            detail="Invalid repository name"
        )

    return owner, name


def run_git(arguments, timeout=60):

    environment = os.environ.copy()

    environment.update({
        "GIT_TERMINAL_PROMPT": "0",
        "GIT_CONFIG_NOSYSTEM": "1",
        "GIT_CONFIG_GLOBAL": os.devnull,
        "GIT_ASKPASS": "/usr/bin/false"
    })

    return subprocess.run(
        [
            "git",
            "-c", "credential.helper=",
            "-c", "http.followRedirects=false",
            "-c", "protocol.file.allow=never",
            "-c", "protocol.ext.allow=never",
            *arguments
        ],
        capture_output=True,
        check=True,
        timeout=timeout,
        env=environment
    )


def clone_repository(owner, name, destination):

    url = f"https://github.com/{owner}/{name}.git"

    run_git([
        "clone",
        "--bare",
        "--depth", "1",
        "--single-branch",
        "--no-tags",
        "--",
        url,
        str(destination)
    ], timeout=120)


def extract_repository_files(repository_path):

    result = run_git([
        "-C",
        str(repository_path),
        "ls-tree",
        "-r",
        "-l",
        "-z",
        "HEAD"
    ])

    files = []

    for entry in result.stdout.split(b"\0"):

        if not entry:
            continue

        metadata, path_bytes = entry.split(b"\t", 1)

        mode, object_type, object_id, size = metadata.split()

        if object_type != b"blob" or mode == b"120000":
            continue

        path = path_bytes.decode("utf-8", errors="replace")

        extension = PurePosixPath(path).suffix.lower()

        files.append({
            "name": PurePosixPath(path).name,
            "path": path,
            "extension": extension,
            "language": LANGUAGE_MAP.get(extension, "Other"),
            "size_bytes": int(size),
            "object_id": object_id.decode()
        })

        if len(files) > MAX_FILES:
            raise HTTPException(
                status_code=413,
                detail="Repository exceeds supported file limit"
            )

    return files


def calculate_statistics(files):

    language_counts = Counter()
    directories = set()
    total_size = 0

    for file in files:

        language_counts[file["language"]] += 1
        total_size += file["size_bytes"]

        for parent in PurePosixPath(file["path"]).parents:

            if str(parent) != ".":
                directories.add(str(parent))

    languages = [
        {
            "language": language,
            "file_count": count,
            "percentage": round(count / len(files) * 100, 2)
        }
        for language, count in language_counts.most_common()
    ]

    return {
        "total_files": len(files),
        "total_directories": len(directories),
        "total_size_bytes": total_size,
        "python_files": language_counts.get("Python", 0),
        "languages": languages
    }


@router.post("/import")
def import_repository(request: RepositoryRequest):

    owner, name = validate_github_url(request.url)

    repository_id = uuid.uuid4().hex
    repository_path = REPOSITORY_DIR / repository_id

    try:

        clone_repository(owner, name, repository_path)

        files = extract_repository_files(repository_path)

        statistics = calculate_statistics(files)

        commit = run_git([
            "-C",
            str(repository_path),
            "rev-parse",
            "HEAD"
        ]).stdout.decode().strip()

        return {
            "status": "success",
            "repository_id": repository_id,
            "repository": {
                "name": name,
                "owner": owner,
                "url": f"https://github.com/{owner}/{name}",
                "commit": commit
            },
            "statistics": statistics,
            "files": files
        }

    except subprocess.TimeoutExpired:

        shutil.rmtree(repository_path, ignore_errors=True)

        raise HTTPException(
            status_code=504,
            detail="Repository import timed out"
        )

    except subprocess.CalledProcessError:

        shutil.rmtree(repository_path, ignore_errors=True)

        raise HTTPException(
            status_code=502,
            detail="Unable to import repository. Check URL and accessibility."
        )

    except Exception:

        shutil.rmtree(repository_path, ignore_errors=True)
        raise


@router.get("/{repository_id}/file")
def get_file_content(repository_id: str, path: str):

    if not re.fullmatch(r"[a-f0-9]{32}", repository_id):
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

    files = extract_repository_files(repository_path)

    selected_file = next(
        (file for file in files if file["path"] == path),
        None
    )

    if selected_file is None:
        raise HTTPException(
            status_code=404,
            detail="File not found"
        )

    if selected_file["size_bytes"] > 512 * 1024:
        raise HTTPException(
            status_code=413,
            detail="File is too large to preview"
        )

    result = run_git([
        "-C",
        str(repository_path),
        "cat-file",
        "blob",
        selected_file["object_id"]
    ])

    raw_content = result.stdout

    if b"\0" in raw_content:
        raise HTTPException(
            status_code=415,
            detail="Binary files cannot be previewed"
        )

    try:
        content = raw_content.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=415,
            detail="Unsupported file encoding"
        )

    return {
        "repository_id": repository_id,
        "path": path,
        "language": selected_file["language"],
        "size_bytes": selected_file["size_bytes"],
        "content": content,
        "line_count": len(content.splitlines())
    }
