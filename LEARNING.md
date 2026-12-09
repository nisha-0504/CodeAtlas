
## Day 2 — Static Code Intelligence

### Concepts to revise
- Abstract Syntax Trees (AST)
- Static vs dynamic code analysis
- Visitor design pattern
- Python ast.NodeVisitor
- Recursive tree traversal
- Function and class scopes
- Qualified symbol names
- Cyclomatic complexity
- Unit testing
- Mock testing
- REST API integration
- React useEffect
- AbortController
- TypeScript interfaces

### Architecture decisions
- Use AST instead of an LLM for structural extraction.
- Assign unique identifiers to code symbols.
- Separate individual file analysis from repository analysis.
- Continue analysis when individual files fail.
- Restrict analysis size for resource management.

### Current limitations
- Python static analysis only.
- Function calls are syntactically extracted.
- Cross-file call resolution is not implemented yet.
- Complexity values are estimates.
- Dynamic Python relationships may not be detected.


## Day 3 — Knowledge Graph and Dependency Resolution

### Concepts to revise

- Graph data structures
- Directed graphs
- Directed multigraphs
- NetworkX
- Nodes and edges
- Graph adjacency
- Symbol tables
- Name resolution
- Lexical scoping
- Absolute and relative imports
- Import alias resolution
- Strongly connected components
- Circular dependency detection
- In-degree and outgoing dependencies
- Dependency analysis
- Static call graphs

### Architecture decisions

- Use NetworkX instead of Neo4j initially.
- Represent files, functions, methods and classes as nodes.
- Preserve different relationship types using MultiDiGraph.
- Retain source line evidence for relationships.
- Report unsupported and ambiguous references separately.
- Use strongly connected components for circular dependencies.
- Rank symbols by distinct incoming callers.

### Actual benchmark: itsdangerous

- Nodes: 159
- Edges: 257
- Detected calls: 348
- Resolved call occurrences: 80
- Unique CALLS edges: 67
- Call resolution coverage: 22.99%
- Graph construction time: 0.0021 seconds
- Total processing time: 0.1824 seconds

### Actual benchmark: CodeAtlas (Day 2 snapshot)

- Nodes: 61
- Edges: 100
- Detected calls: 223
- Resolved calls: 41
- Call resolution coverage: 18.39%
- Graph construction time: 0.0007 seconds
- Total processing time: 0.0882 seconds

### Current limitations

- Dynamic method dispatch is not fully supported.
- Variable assignments and shadowing are not fully resolved.
- Package re-exports need improved handling.
- External library calls are generally unresolved.
- Resolution coverage does not measure accuracy.
- Graph caching is not yet implemented.
- Static relationships may contain false positives.

### Testing

22 automated tests passed.

