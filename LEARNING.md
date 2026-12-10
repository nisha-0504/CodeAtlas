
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


## Day 4 — Interactive Architecture Explorer

### Concepts to revise

- React Flow
- Dagre graph layout
- Graph visualization
- Directed dependency graphs
- Hierarchical layouts
- Controlled React components
- Node and edge filtering
- Graph neighbourhood traversal
- Interactive graph state
- TypeScript graph interfaces
- JSON export using Blob

### Architecture decisions

- Default to module-level visualization.
- Support four graph visualization modes.
- Use colours to distinguish relationship types.
- Highlight immediate dependencies of selected nodes.
- Provide source code navigation from graph nodes.
- Limit rendered graphs to 250 nodes and 1000 edges.

### Actual CodeAtlas benchmark

- Graph nodes: 101
- Graph edges: 189
- Resolved calls: 90
- Unresolved calls: 326
- Resolution coverage: 21.63%
- Python files analysed: 12
- Processing time: 0.1817 seconds

### Current limitations

- Static relationships are inferred.
- Large graphs require filtering and focus mode.
- Dynamic Python dependencies remain partially unresolved.
- Transitive impact analysis is not yet implemented.


## Day 5 — AI Code Search and Hybrid Retrieval

### Concepts to revise

- Natural language processing
- Sentence Transformers
- Tokenization
- Vector embeddings
- Semantic search
- Cosine similarity
- AST-aware chunking
- Token overlap
- BM25 ranking algorithm
- Inverse document frequency
- Reciprocal Rank Fusion
- Hybrid information retrieval
- Persistent vector indexing
- Lazy model initialization

### Technologies

- PyTorch
- Sentence Transformers
- Hugging Face
- all-MiniLM-L6-v2
- NumPy
- Rank BM25

### Actual CodeAtlas benchmark

- Indexed chunks: 144
- Embedding dimensions: 384
- Vector index size: 234 KB
- Semantic search time: 12.5 ms
- Keyword search time: 7.4 ms
- Hybrid search time: 12.8 ms
- Correct first-ranked symbol in all three modes:
  validate_github_url

### Architecture decisions

- Run embeddings locally on CPU.
- Load the embedding model lazily.
- Preserve AST symbol IDs for future GraphRAG integration.
- Store embeddings using compressed NumPy indexes.
- Use exact cosine similarity for bounded repositories.
- Combine semantic and keyword rankings using RRF.

### Current limitations

- Python-only retrieval.
- Maximum 3000 chunks per repository.
- General-purpose embedding model.
- Duplicate symbols may appear across chunks.
- BM25 index is reconstructed for each query.
- Formal retrieval quality evaluation is pending.
- LLM-based answer generation is not implemented yet.

