export type SearchMode =
  | "semantic"
  | "keyword"
  | "hybrid";

export interface SearchIndex {
  indexed: boolean;
  repository_id: string;
  commit?: string;
  model?: string;
  embedding_dimension?: number;
  total_chunks?: number;
  indexed_files?: number;
  python_files?: number;
  analyzed_files?: number;
  failed_files?: number;
  skipped_files?: number;
  indexing_time_seconds?: number;
  status?: "success" | "partial";
  warnings?: {
    path: string;
    reason: string;
  }[];
}

export interface SearchResult {
  rank: number;
  chunk_id: string;
  symbol_id: string | null;
  symbol_name: string;
  symbol_type: string;
  path: string;
  line_start: number;
  line_end: number;
  content: string;
  score: number;
  semantic_score: number | null;
  keyword_score: number | null;
  semantic_rank: number | null;
  keyword_rank: number | null;
}

export interface SearchResponse {
  repository_id: string;
  commit: string;
  query: string;
  mode: SearchMode;
  indexed_chunks: number;
  total_results: number;
  search_time_seconds: number;
  results: SearchResult[];
}
