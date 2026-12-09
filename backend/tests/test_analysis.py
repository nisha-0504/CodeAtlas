import unittest

from pathlib import Path
from unittest.mock import patch

from backend.app.analysis import (
    analyze_repository,
    MAX_FILE_SIZE
)


class TestRepositoryAnalysis(unittest.TestCase):

    @patch("backend.app.analysis.read_python_source")
    @patch("backend.app.analysis.extract_repository_files")
    def test_repository_aggregation(
        self,
        mock_files,
        mock_source
    ):

        mock_files.return_value = [
            {
                "path": "math_utils.py",
                "extension": ".py",
                "size_bytes": 100,
                "object_id": "object1"
            },
            {
                "path": "main.py",
                "extension": ".py",
                "size_bytes": 100,
                "object_id": "object2"
            },
            {
                "path": "README.md",
                "extension": ".md",
                "size_bytes": 100,
                "object_id": "object3"
            }
        ]

        mock_source.side_effect = [
            """
def add(a, b):
    return a + b
""",
            """
from math_utils import add

def main():
    return add(10, 20)
"""
        ]

        result = analyze_repository(
            Path("mock-repository")
        )

        stats = result["statistics"]

        self.assertEqual(result["status"], "success")
        self.assertEqual(stats["python_files"], 2)
        self.assertEqual(stats["analyzed_files"], 2)
        self.assertEqual(stats["total_functions"], 2)
        self.assertEqual(stats["total_imports"], 1)
        self.assertEqual(stats["total_calls"], 1)

    @patch("backend.app.analysis.read_python_source")
    @patch("backend.app.analysis.extract_repository_files")
    def test_large_file_is_skipped(
        self,
        mock_files,
        mock_source
    ):

        mock_files.return_value = [{
            "path": "large.py",
            "extension": ".py",
            "size_bytes": MAX_FILE_SIZE + 1,
            "object_id": "object1"
        }]

        result = analyze_repository(
            Path("mock-repository")
        )

        self.assertEqual(result["status"], "partial")
        self.assertEqual(
            result["statistics"]["skipped_files"], 1
        )

        mock_source.assert_not_called()

    @patch("backend.app.analysis.read_python_source")
    @patch("backend.app.analysis.extract_repository_files")
    def test_invalid_python_file(
        self,
        mock_files,
        mock_source
    ):

        mock_files.return_value = [{
            "path": "broken.py",
            "extension": ".py",
            "size_bytes": 20,
            "object_id": "object1"
        }]

        mock_source.return_value = "def invalid("

        result = analyze_repository(
            Path("mock-repository")
        )

        self.assertEqual(result["status"], "partial")
        self.assertEqual(
            result["statistics"]["failed_files"], 1
        )


if __name__ == "__main__":
    unittest.main()
