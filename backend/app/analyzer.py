import ast


class ComplexityVisitor(ast.NodeVisitor):

    def __init__(self):
        self.score = 1

    def decision(self, node):
        self.score += 1
        self.generic_visit(node)

    visit_If = decision
    visit_IfExp = decision
    visit_For = decision
    visit_AsyncFor = decision
    visit_While = decision
    visit_ExceptHandler = decision

    def visit_BoolOp(self, node):
        self.score += len(node.values) - 1
        self.generic_visit(node)

    def visit_comprehension(self, node):
        self.score += 1 + len(node.ifs)
        self.generic_visit(node)

    def visit_Match(self, node):
        for case in node.cases:
            is_default = (
                isinstance(case.pattern, ast.MatchAs)
                and case.pattern.pattern is None
                and case.guard is None
            )

            if not is_default:
                self.score += 1

        self.generic_visit(node)

    # Do not count nested scopes in the parent function.

    def visit_FunctionDef(self, node):
        pass

    def visit_AsyncFunctionDef(self, node):
        pass

    def visit_ClassDef(self, node):
        pass

    def visit_Lambda(self, node):
        pass


def calculate_complexity(node):

    visitor = ComplexityVisitor()

    for statement in node.body:
        visitor.visit(statement)

    return visitor.score


def complexity_rating(score):

    if score <= 5:
        return "Low"

    if score <= 10:
        return "Moderate"

    if score <= 20:
        return "High"

    return "Very High"


def extract_parameters(arguments):

    parameters = []

    groups = [
        ("positional_only", arguments.posonlyargs),
        ("positional", arguments.args),
        ("keyword_only", arguments.kwonlyargs)
    ]

    for kind, items in groups:

        for argument in items:

            parameters.append({
                "name": argument.arg,
                "kind": kind,
                "annotation": (
                    ast.unparse(argument.annotation)
                    if argument.annotation
                    else None
                )
            })

    if arguments.vararg:
        parameters.append({
            "name": arguments.vararg.arg,
            "kind": "varargs"
        })

    if arguments.kwarg:
        parameters.append({
            "name": arguments.kwarg.arg,
            "kind": "kwargs"
        })

    return parameters


class CodeAnalyzer(ast.NodeVisitor):

    def __init__(self, path):

        self.path = path

        self.functions = []
        self.classes = []
        self.imports = []
        self.calls = []

        self.scope = []

    def qualified_name(self, name):

        names = [
            scope["name"]
            for scope in self.scope
        ]

        return ".".join(names + [name])

    def current_scope(self):

        if not self.scope:
            return None

        return self.scope[-1]["id"]

    def symbol_id(self, qualified_name, line):

        return (
            f"{self.path}::"
            f"{qualified_name}:{line}"
        )

    def visit_ClassDef(self, node):

        qualified_name = self.qualified_name(
            node.name
        )

        class_id = self.symbol_id(
            qualified_name,
            node.lineno
        )

        self.classes.append({
            "id": class_id,
            "name": node.name,
            "qualified_name": qualified_name,
            "path": self.path,
            "parent_id": self.current_scope(),
            "line_start": node.lineno,
            "line_end": node.end_lineno,
            "bases": [
                ast.unparse(base)
                for base in node.bases
            ],
            "docstring": ast.get_docstring(node)
        })

        self.scope.append({
            "name": node.name,
            "kind": "class",
            "id": class_id
        })

        for statement in node.body:
            self.visit(statement)

        self.scope.pop()

    def process_function(self, node, is_async=False):

        qualified_name = self.qualified_name(
            node.name
        )

        function_id = self.symbol_id(
            qualified_name,
            node.lineno
        )

        is_method = bool(
            self.scope
            and self.scope[-1]["kind"] == "class"
        )

        complexity = calculate_complexity(node)

        function = {
            "id": function_id,
            "name": node.name,
            "qualified_name": qualified_name,
            "path": self.path,
            "parent_id": self.current_scope(),
            "kind": "method" if is_method else "function",
            "is_async": is_async,
            "line_start": node.lineno,
            "line_end": node.end_lineno,
            "parameters": extract_parameters(node.args),
            "return_type": (
                ast.unparse(node.returns)
                if node.returns
                else None
            ),
            "docstring": ast.get_docstring(node),
            "complexity": complexity,
            "complexity_rating": complexity_rating(
                complexity
            )
        }

        self.functions.append(function)

        self.scope.append({
            "name": node.name,
            "kind": "function",
            "id": function_id
        })

        for statement in node.body:
            self.visit(statement)

        self.scope.pop()

    def visit_FunctionDef(self, node):

        self.process_function(node)

    def visit_AsyncFunctionDef(self, node):

        self.process_function(
            node,
            is_async=True
        )

    def visit_Import(self, node):

        for item in node.names:

            self.imports.append({
                "module": item.name,
                "name": item.name,
                "alias": item.asname,
                "level": 0,
                "type": "import",
                "line": node.lineno,
                "scope_id": self.current_scope()
            })

    def visit_ImportFrom(self, node):

        for item in node.names:

            self.imports.append({
                "module": node.module or "",
                "name": item.name,
                "alias": item.asname,
                "level": node.level,
                "type": "from",
                "line": node.lineno,
                "scope_id": self.current_scope()
            })

    def visit_Call(self, node):

        caller_id = None

        if (
            self.scope
            and self.scope[-1]["kind"] == "function"
        ):
            caller_id = self.scope[-1]["id"]

        self.calls.append({
            "caller_id": caller_id,
            "scope_id": self.current_scope(),
            "target": ast.unparse(node.func),
            "line": node.lineno,
            "column": node.col_offset
        })

        self.generic_visit(node)

    def visit_Lambda(self, node):

        # Anonymous function scopes are not yet resolved.
        pass


def analyze_source(source, path):

    try:

        tree = ast.parse(
            source,
            filename=path
        )

    except SyntaxError as error:

        return {
            "path": path,
            "status": "error",
            "error": error.msg,
            "line": error.lineno
        }

    analyzer = CodeAnalyzer(path)

    analyzer.visit(tree)

    complexities = [
        item["complexity"]
        for item in analyzer.functions
    ]

    return {
        "path": path,
        "status": "success",
        "functions": analyzer.functions,
        "classes": analyzer.classes,
        "imports": analyzer.imports,
        "calls": analyzer.calls,
        "statistics": {
            "lines": len(source.splitlines()),
            "functions": len(analyzer.functions),
            "classes": len(analyzer.classes),
            "imports": len(analyzer.imports),
            "calls": len(analyzer.calls),
            "average_complexity": (
                round(
                    sum(complexities) / len(complexities),
                    2
                )
                if complexities
                else 0
            ),
            "max_complexity": max(
                complexities,
                default=0
            )
        }
    }
