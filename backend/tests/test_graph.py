import unittest

from backend.app.analyzer import analyze_source
from backend.app.graph import build_knowledge_graph


def make_graph(sources):

    analysis = {
        "status": "success",
        "files": [
            analyze_source(source, path)
            for path, source in sources.items()
        ]
    }

    return build_knowledge_graph(analysis)


class TestKnowledgeGraph(unittest.TestCase):

    def test_node_creation(self):

        result = make_graph({
            "main.py": """
def main():
    return 1
"""
        })

        self.assertEqual(
            result["statistics"]["total_nodes"], 2
        )

        self.assertEqual(
            result["statistics"]["edge_types"]["CONTAINS"],
            1
        )

    def test_same_file_function_call(self):

        result = make_graph({
            "main.py": """
def helper():
    return 10

def main():
    return helper()
"""
        })

        self.assertEqual(
            result["statistics"]["resolved_calls"], 1
        )

        self.assertEqual(
            result["statistics"]["edge_types"]["CALLS"], 1
        )

    def test_cross_file_import(self):

        result = make_graph({
            "main.py": """
from utils import helper

def main():
    return helper()
""",
            "utils.py": """
def helper():
    return 10
"""
        })

        self.assertEqual(
            result["statistics"]["resolved_calls"], 1
        )

        self.assertEqual(
            result["statistics"]["edge_types"]["IMPORTS"], 1
        )

    def test_import_alias(self):

        result = make_graph({
            "main.py": """
from utils import helper as h

def main():
    return h()
""",
            "utils.py": """
def helper():
    return 10
"""
        })

        self.assertEqual(
            result["statistics"]["resolved_calls"], 1
        )

        edge = next(
            edge for edge in result["edges"]
            if edge["relationship"] == "CALLS"
        )

        self.assertIn(
            "utils.py::helper",
            edge["target"]
        )

    def test_relative_import(self):

        result = make_graph({
            "src/pkg/main.py": """
from .utils import helper

def main():
    return helper()
""",
            "src/pkg/utils.py": """
def helper():
    return 10
"""
        })

        self.assertEqual(
            result["statistics"]["resolved_calls"], 1
        )

    def test_class_relationships(self):

        result = make_graph({
            "model.py": """
class Base:
    pass

class Model(Base):

    def helper(self):
        return 10

    def predict(self):
        return self.helper()
"""
        })

        self.assertEqual(
            result["statistics"]["edge_types"]["INHERITS"],
            1
        )

        self.assertEqual(
            result["statistics"]["edge_types"]["DEFINES"],
            2
        )

        self.assertEqual(
            result["statistics"]["resolved_calls"], 1
        )

    def test_external_call_unresolved(self):

        result = make_graph({
            "main.py": """
import math

def main():
    return math.sqrt(10)
""",
            "unrelated.py": """
def sqrt(value):
    return value
"""
        })

        self.assertEqual(
            result["statistics"]["resolved_calls"], 0
        )

        self.assertEqual(
            result["statistics"]["unresolved_calls"], 1
        )

    def test_circular_dependency(self):

        result = make_graph({
            "a.py": "import b",
            "b.py": "import c",
            "c.py": "import a"
        })

        self.assertEqual(
            len(result["dependency_cycles"]), 1
        )

        self.assertEqual(
            result["dependency_cycles"][0],
            ["a.py", "b.py", "c.py"]
        )


if __name__ == "__main__":
    unittest.main()
