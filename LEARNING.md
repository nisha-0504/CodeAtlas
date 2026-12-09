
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

