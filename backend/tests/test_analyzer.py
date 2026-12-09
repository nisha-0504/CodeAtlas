import unittest

from backend.app.analyzer import analyze_source


class TestCodeAnalyzer(unittest.TestCase):

    def test_function_extraction(self):
        source = """
def add(a, b):
    return a + b
"""
        result = analyze_source(source, "test.py")

        self.assertEqual(
            result["statistics"]["functions"], 1
        )

        self.assertEqual(
            result["functions"][0]["name"], "add"
        )

        self.assertEqual(
            len(result["functions"][0]["parameters"]), 2
        )

    def test_class_and_method_extraction(self):
        source = """
class Calculator:
    def add(self, a, b):
        return a + b
"""
        result = analyze_source(source, "test.py")

        self.assertEqual(
            result["statistics"]["classes"], 1
        )

        self.assertEqual(
            result["functions"][0]["qualified_name"],
            "Calculator.add"
        )

        self.assertEqual(
            result["functions"][0]["kind"], "method"
        )

    def test_import_extraction(self):
        source = """
import math
from collections import Counter
"""
        result = analyze_source(source, "test.py")

        self.assertEqual(
            result["statistics"]["imports"], 2
        )

    def test_function_calls(self):
        source = """
def first():
    return 10

def second():
    return first()
"""
        result = analyze_source(source, "test.py")

        self.assertEqual(
            result["calls"][0]["target"], "first"
        )

        self.assertEqual(
            result["calls"][0]["caller_id"],
            result["functions"][1]["id"]
        )

    def test_complexity(self):
        source = """
def check(a, b):
    if a > 0 and b > 0:
        return True
    return False
"""
        result = analyze_source(source, "test.py")

        self.assertEqual(
            result["functions"][0]["complexity"], 3
        )

    def test_nested_function_complexity(self):
        source = """
def outer():
    def inner():
        if True:
            return 1
    return inner()
"""
        result = analyze_source(source, "test.py")

        self.assertEqual(
            result["functions"][0]["complexity"], 1
        )

        self.assertEqual(
            result["functions"][1]["complexity"], 2
        )

    def test_syntax_error(self):
        result = analyze_source(
            "def invalid(", "test.py"
        )

        self.assertEqual(result["status"], "error")

    def test_async_function(self):
        source = """
async def fetch_data():
    return 10
"""
        result = analyze_source(source, "test.py")

        self.assertTrue(
            result["functions"][0]["is_async"]
        )


if __name__ == "__main__":
    unittest.main()
