from collections import defaultdict, Counter
from pathlib import PurePosixPath

import networkx as nx


def module_name(path):

    parts = list(
        PurePosixPath(path).with_suffix("").parts
    )

    if parts and parts[0] == "src":
        parts = parts[1:]

    if parts and parts[-1] == "__init__":
        parts = parts[:-1]

    return ".".join(parts)


def file_id(path):

    return f"file::{path}"


def unique(items):

    values = set(items)

    return next(iter(values)) if len(values) == 1 else None


class KnowledgeGraphBuilder:

    def __init__(self, analysis):

        self.analysis = analysis
        self.graph = nx.MultiDiGraph()

        self.modules = defaultdict(list)
        self.symbols = {}
        self.qualified_index = defaultdict(list)
        self.children = defaultdict(list)
        self.import_bindings = defaultdict(list)

        self.unresolved_calls = []
        self.unresolved_bases = []

        self.resolved_calls = 0
        self.total_calls = 0

    def add_relationship(
        self,
        source,
        target,
        relationship,
        line=None
    ):

        if self.graph.has_edge(
            source, target, key=relationship
        ):

            edge = self.graph[source][target][relationship]

            edge["occurrences"] += 1

            if line is not None and line not in edge["lines"]:
                edge["lines"].append(line)

            return

        self.graph.add_edge(
            source,
            target,
            key=relationship,
            relationship=relationship,
            occurrences=1,
            lines=[] if line is None else [line]
        )

    def create_nodes(self):

        for file in self.analysis["files"]:

            path = file["path"]
            module = module_name(path)

            self.modules[module].append(path)

            self.graph.add_node(
                file_id(path),
                label=PurePosixPath(path).name,
                type="file",
                path=path,
                module=module
            )

            for symbol in (
                file["classes"] + file["functions"]
            ):

                symbol_id = symbol["id"]

                self.symbols[symbol_id] = symbol

                self.qualified_index[
                    (path, symbol["qualified_name"])
                ].append(symbol_id)

                self.children[
                    (
                        path,
                        symbol["parent_id"],
                        symbol["name"]
                    )
                ].append(symbol_id)

                self.graph.add_node(
                    symbol_id,
                    label=symbol["name"],
                    qualified_name=symbol["qualified_name"],
                    type=symbol.get("kind", "class"),
                    path=path,
                    line_start=symbol["line_start"],
                    line_end=symbol["line_end"],
                    complexity=symbol.get("complexity"),
                    complexity_rating=symbol.get(
                        "complexity_rating"
                    )
                )

    def create_containment(self):

        for symbol_id, symbol in self.symbols.items():

            parent_id = symbol["parent_id"]

            source = (
                parent_id
                if parent_id in self.symbols
                else file_id(symbol["path"])
            )

            relationship = (
                "DEFINES"
                if symbol.get("kind") == "method"
                else "CONTAINS"
            )

            self.add_relationship(
                source,
                symbol_id,
                relationship,
                symbol["line_start"]
            )

    def absolute_import_module(
        self,
        path,
        imported_module,
        level
    ):

        if level == 0:
            return imported_module

        current = module_name(path)

        package = (
            current
            if PurePosixPath(path).name == "__init__.py"
            else current.rpartition(".")[0]
        )

        parts = package.split(".") if package else []

        if level > len(parts):
            return None

        if level > 1:
            parts = parts[:-(level - 1)]

        if imported_module:
            parts.extend(imported_module.split("."))

        return ".".join(parts)

    def resolve_module(self, name):

        return unique(self.modules.get(name, []))

    def create_imports(self):

        for file in self.analysis["files"]:

            path = file["path"]

            for item in file["imports"]:

                if item["type"] == "import":

                    full_name = item["module"]

                    binding = item["alias"] or full_name

                    candidates = [full_name]

                else:

                    base = self.absolute_import_module(
                        path,
                        item["module"],
                        item["level"]
                    )

                    if base is None:
                        continue

                    full_name = ".".join(
                        part for part in [
                            base,
                            item["name"]
                        ] if part
                    )

                    binding = (
                        item["alias"] or item["name"]
                    )

                    candidates = [base, full_name]

                if binding != "*":

                    self.import_bindings[
                        (path, item["scope_id"])
                    ].append(
                        (binding, full_name)
                    )

                targets = {
                    self.resolve_module(candidate)
                    for candidate in candidates
                    if candidate
                }

                for target_path in sorted(
                    target for target in targets if target
                ):

                    if target_path != path:

                        self.add_relationship(
                            file_id(path),
                            file_id(target_path),
                            "IMPORTS",
                            item["line"]
                        )

    def lexical_scopes(self, scope_id):

        current = scope_id
        first = True

        while current in self.symbols:

            symbol = self.symbols[current]

            is_class = "bases" in symbol

            if first or not is_class:
                yield current

            first = False

            current = symbol["parent_id"]

        yield None

    def resolve_qualified(self, reference):

        parts = reference.split(".")
        candidates = []

        for index in range(len(parts) - 1, 0, -1):

            module = ".".join(parts[:index])
            qualified = ".".join(parts[index:])

            module_path = self.resolve_module(module)

            if module_path is not None:

                candidates.extend(
                    self.qualified_index.get(
                        (module_path, qualified),
                        []
                    )
                )

        return unique(candidates)

    def resolve_reference(
        self,
        path,
        scope_id,
        reference
    ):

        parts = reference.split(".")

        if not all(part.isidentifier() for part in parts):
            return None

        # Resolve self.method() and cls.method().
        if (
            len(parts) == 2
            and parts[0] in {"self", "cls"}
            and scope_id in self.symbols
        ):

            parent = self.symbols[scope_id]["parent_id"]

            if (
                parent in self.symbols
                and "bases" in self.symbols[parent]
            ):

                return unique(
                    self.children.get(
                        (path, parent, parts[1]),
                        []
                    )
                )

        # Search local and enclosing function scopes,
        # followed by module-level symbols and imports.

        for scope in self.lexical_scopes(scope_id):

            local = self.children.get(
                (path, scope, parts[0]),
                []
            )

            bindings = [
                (alias, full_name)
                for alias, full_name in
                self.import_bindings.get(
                    (path, scope), []
                )
                if (
                    reference == alias
                    or reference.startswith(alias + ".")
                )
            ]

            # Conflicting definitions are ambiguous.
            if local and bindings:
                return None

            if local:

                local_id = unique(local)

                if local_id is None:
                    return None

                if len(parts) == 1:
                    return local_id

                symbol = self.symbols[local_id]

                qualified = ".".join(
                    [
                        symbol["qualified_name"],
                        *parts[1:]
                    ]
                )

                return unique(
                    self.qualified_index.get(
                        (path, qualified),
                        []
                    )
                )

            if bindings:

                longest = max(
                    len(alias)
                    for alias, _ in bindings
                )

                targets = [
                    full_name + reference[len(alias):]
                    for alias, full_name in bindings
                    if len(alias) == longest
                ]

                full_reference = unique(targets)

                if full_reference is None:
                    return None

                return self.resolve_qualified(
                    full_reference
                )

        return None

    def create_calls(self):

        for file in self.analysis["files"]:

            path = file["path"]

            for call in file["calls"]:

                self.total_calls += 1

                scope_id = call["scope_id"]

                source = (
                    call["caller_id"]
                    or scope_id
                    or file_id(path)
                )

                target = self.resolve_reference(
                    path,
                    scope_id,
                    call["target"]
                )

                if target is None:

                    self.unresolved_calls.append({
                        "path": path,
                        "caller_id": source,
                        "target": call["target"],
                        "line": call["line"],
                        "reason": (
                            "External, dynamic, ambiguous "
                            "or unsupported reference"
                        )
                    })

                    continue

                self.resolved_calls += 1

                self.add_relationship(
                    source,
                    target,
                    "CALLS",
                    call["line"]
                )

    def create_inheritance(self):

        for symbol_id, symbol in self.symbols.items():

            if "bases" not in symbol:
                continue

            for base in symbol["bases"]:

                target = self.resolve_reference(
                    symbol["path"],
                    symbol["parent_id"],
                    base
                )

                if (
                    target in self.symbols
                    and "bases" in self.symbols[target]
                    and target != symbol_id
                ):

                    self.add_relationship(
                        symbol_id,
                        target,
                        "INHERITS",
                        symbol["line_start"]
                    )

                else:

                    self.unresolved_bases.append({
                        "class_id": symbol_id,
                        "base": base,
                        "path": symbol["path"]
                    })

    def find_dependency_cycles(self):

        dependency_graph = nx.DiGraph()

        for source, target, data in self.graph.edges(
            data=True
        ):

            if data["relationship"] == "IMPORTS":

                dependency_graph.add_edge(
                    source,
                    target
                )

        cycles = []

        for component in nx.strongly_connected_components(
            dependency_graph
        ):

            if len(component) > 1:

                cycles.append(
                    sorted(
                        self.graph.nodes[node]["path"]
                        for node in component
                    )
                )

        return sorted(cycles)

    def graph_statistics(self):

        node_counts = Counter(
            data["type"]
            for _, data in self.graph.nodes(data=True)
        )

        edge_counts = Counter(
            data["relationship"]
            for _, _, data in self.graph.edges(data=True)
        )

        resolution_rate = (
            round(
                self.resolved_calls /
                self.total_calls * 100,
                2
            )
            if self.total_calls
            else 0
        )

        return {
            "total_nodes": self.graph.number_of_nodes(),
            "total_edges": self.graph.number_of_edges(),
            "node_types": dict(node_counts),
            "edge_types": dict(edge_counts),
            "total_calls": self.total_calls,
            "resolved_calls": self.resolved_calls,
            "unresolved_calls": len(self.unresolved_calls),
            "call_resolution_rate": resolution_rate
        }

    def important_symbols(self):

        ranking = []

        for symbol_id, symbol in self.symbols.items():

            callers = {
                source
                for source, _, data in self.graph.in_edges(
                    symbol_id,
                    data=True
                )
                if (
                    data["relationship"] == "CALLS"
                    and source != symbol_id
                )
            }

            if callers:

                ranking.append({
                    "id": symbol_id,
                    "name": symbol["qualified_name"],
                    "path": symbol["path"],
                    "incoming_callers": len(callers)
                })

        return sorted(
            ranking,
            key=lambda item: (
                -item["incoming_callers"],
                item["id"]
            )
        )[:10]

    def build(self):

        self.create_nodes()
        self.create_containment()
        self.create_imports()
        self.create_calls()
        self.create_inheritance()

        cycles = self.find_dependency_cycles()

        return {
            "status": self.analysis.get(
                "status",
                "success"
            ),
            "statistics": self.graph_statistics(),
            "nodes": [
                {"id": node_id, **data}
                for node_id, data in
                self.graph.nodes(data=True)
            ],
            "edges": [
                {
                    "source": source,
                    "target": target,
                    **data
                }
                for source, target, data in
                self.graph.edges(data=True)
            ],
            "dependency_cycles": cycles,
            "important_symbols": self.important_symbols(),
            "unresolved_calls": self.unresolved_calls,
            "unresolved_bases": self.unresolved_bases
        }


def build_knowledge_graph(analysis):

    builder = KnowledgeGraphBuilder(analysis)

    return builder.build()
