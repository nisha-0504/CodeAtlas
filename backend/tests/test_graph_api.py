import unittest
import tempfile

from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException

from backend.app.analyzer import analyze_source
from backend.app.graph_api import get_repository_graph


class TestGraphAPI(unittest.TestCase):

    def test_invalid_repository_id(self):

        with self.assertRaises(HTTPException) as error:

            get_repository_graph("../invalid")

        self.assertEqual(
            error.exception.status_code,
            400
        )

    def test_missing_repository(self):

        with tempfile.TemporaryDirectory() as directory:

            with patch(
                "backend.app.graph_api.REPOSITORY_DIR",
                Path(directory)
            ):

                with self.assertRaises(HTTPException) as error:

                    get_repository_graph("a" * 32)

                self.assertEqual(
                    error.exception.status_code,
                    404
                )

    def test_successful_graph(self):

        repository_id = "a" * 32

        analysis = {
            "status": "success",
            "files": [
                analyze_source(
                    """
def helper():
    return 10

def main():
    return helper()
""",
                    "main.py"
                )
            ],
            "statistics": {
                "python_files": 1,
                "analyzed_files": 1,
                "failed_files": 0,
                "skipped_files": 0
            },
            "errors": [],
            "skipped": []
        }

        with tempfile.TemporaryDirectory() as directory:

            root = Path(directory)

            (root / repository_id).mkdir()

            with patch(
                "backend.app.graph_api.REPOSITORY_DIR",
                root
            ):

                with patch(
                    "backend.app.graph_api.analyze_repository",
                    return_value=analysis
                ):

                    result = get_repository_graph(
                        repository_id
                    )

        self.assertEqual(
            result["repository_id"],
            repository_id
        )

        self.assertEqual(
            result["statistics"]["total_nodes"],
            3
        )

        self.assertEqual(
            result["statistics"]["resolved_calls"],
            1
        )

        self.assertEqual(
            result["analysis_coverage"]["analyzed_files"],
            1
        )

        self.assertIn(
            "graph_build_time_seconds",
            result["statistics"]
        )


if __name__ == "__main__":
    unittest.main()
