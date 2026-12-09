export type ComplexityRating =
  | "Low"
  | "Moderate"
  | "High"
  | "Very High";

export interface Parameter {
  name: string;
  kind: string;
  annotation?: string | null;
}

export interface FunctionSymbol {
  id: string;
  name: string;
  qualified_name: string;
  path: string;
  parent_id: string | null;
  kind: "function" | "method";
  is_async: boolean;
  line_start: number;
  line_end: number;
  parameters: Parameter[];
  return_type: string | null;
  docstring: string | null;
  complexity: number;
  complexity_rating: ComplexityRating;
}

export interface ClassSymbol {
  id: string;
  name: string;
  qualified_name: string;
  path: string;
  parent_id: string | null;
  line_start: number;
  line_end: number;
  bases: string[];
  docstring: string | null;
}

export interface ImportSymbol {
  module: string;
  name: string;
  alias: string | null;
  level: number;
  type: string;
  line: number;
  scope_id: string | null;
}

export interface CallSymbol {
  caller_id: string | null;
  scope_id: string | null;
  target: string;
  line: number;
  column: number;
}

export interface AnalyzedFile {
  path: string;
  status: string;
  functions: FunctionSymbol[];
  classes: ClassSymbol[];
  imports: ImportSymbol[];
  calls: CallSymbol[];
  statistics: {
    lines: number;
    functions: number;
    classes: number;
    imports: number;
    calls: number;
    average_complexity: number;
    max_complexity: number;
  };
}

export interface AnalysisStatistics {
  total_repository_files: number;
  python_files: number;
  analyzed_files: number;
  skipped_files: number;
  failed_files: number;
  total_lines: number;
  total_functions: number;
  standalone_functions: number;
  total_methods: number;
  total_classes: number;
  total_imports: number;
  total_calls: number;
  async_functions: number;
  average_complexity: number;
  max_complexity: number;
  complexity_distribution:
    Record<ComplexityRating, number>;
  analysis_time_seconds: number;
}

export interface RepositoryAnalysis {
  repository_id: string;
  status: "success" | "partial";
  statistics: AnalysisStatistics;
  top_complex_functions: FunctionSymbol[];
  files: AnalyzedFile[];
  skipped: {
    path: string;
    reason: string;
  }[];
  errors: {
    path: string;
    error: string;
    line?: number | null;
  }[];
}
