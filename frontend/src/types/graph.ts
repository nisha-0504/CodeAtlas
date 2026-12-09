export type NodeType =
  | "file"
  | "function"
  | "class"
  | "method";

export type Relationship =
  | "CONTAINS"
  | "DEFINES"
  | "CALLS"
  | "IMPORTS"
  | "INHERITS";

export interface GraphNode {
  id: string;
  label: string;
  type: NodeType;
  path: string;
  module?: string;
  qualified_name?: string;
  line_start?: number;
  line_end?: number;
  complexity?: number | null;
  complexity_rating?: string | null;
}

export interface GraphEdge {
  source: string;
  target: string;
  relationship: Relationship;
  occurrences: number;
  lines: number[];
}

export interface KnowledgeGraph {
  repository_id: string;
  status: "success" | "partial";

  statistics: {
    total_nodes: number;
    total_edges: number;
    node_types: Record<string, number>;
    edge_types: Record<string, number>;
    total_calls: number;
    resolved_calls: number;
    unresolved_calls: number;
    call_resolution_rate: number;
    graph_build_time_seconds: number;
    total_processing_time_seconds: number;
    circular_dependency_groups: number;
  };

  nodes: GraphNode[];
  edges: GraphEdge[];

  dependency_cycles: string[][];

  important_symbols: {
    id: string;
    name: string;
    path: string;
    incoming_callers: number;
  }[];

  unresolved_calls: {
    path: string;
    caller_id: string;
    target: string;
    line: number;
    reason: string;
  }[];

  unresolved_bases: {
    class_id: string;
    base: string;
    path: string;
  }[];

  analysis_coverage: {
    python_files: number;
    analyzed_files: number;
    failed_files: number;
    skipped_files: number;
  };
}
