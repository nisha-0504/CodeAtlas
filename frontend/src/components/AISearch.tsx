import { useEffect, useState } from "react";

import type { FormEvent } from "react";

import {
  Search,
  Database,
  Sparkles,
  BrainCircuit,
  Layers,
  LoaderCircle,
  AlertCircle,
  ArrowUpRight,
  RefreshCw,
  Clock,
  FileCode,
  CheckCircle2
} from "lucide-react";

import {
  getSearchIndex,
  buildSearchIndex,
  searchCode
} from "../services/api";

import type {
  SearchIndex,
  SearchMode,
  SearchResponse
} from "../types/search";

import "./AISearch.css";


interface Props {
  repositoryId: string;
  onOpenSource: (
    path: string,
    line: number
  ) => void;
}


const MODES = [
  {
    id: "semantic",
    name: "Semantic",
    description: "Search by meaning",
    icon: BrainCircuit
  },
  {
    id: "keyword",
    name: "Keyword",
    description: "Search exact terms",
    icon: Search
  },
  {
    id: "hybrid",
    name: "Hybrid",
    description: "Combine both approaches",
    icon: Layers
  }
] as const;


const EXAMPLE_QUERIES = [
  "Where is the main entry point?",
  "How are errors handled?",
  "Where are classes and functions defined?",
  "How is the application initialized?"
];


function errorMessage(error: unknown) {

  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}


export default function AISearch({
  repositoryId,
  onOpenSource
}: Props) {

  const [index, setIndex] =
    useState<SearchIndex | null>(null);

  const [checking, setChecking] = useState(true);
  const [indexing, setIndexing] = useState(false);
  const [searching, setSearching] = useState(false);

  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const [mode, setMode] =
    useState<SearchMode>("hybrid");

  const [topK, setTopK] = useState(5);

  const [response, setResponse] =
    useState<SearchResponse | null>(null);


  useEffect(() => {

    const controller = new AbortController();

    getSearchIndex(
      repositoryId,
      controller.signal
    )
      .then(result => {

        if (!controller.signal.aborted) {
          setIndex(result);
        }

      })
      .catch(error => {

        if (!controller.signal.aborted) {
          setError(errorMessage(error));
        }

      })
      .finally(() => {

        if (!controller.signal.aborted) {
          setChecking(false);
        }

      });

    return () => controller.abort();

  }, [repositoryId]);


  const busy = checking || indexing || searching;

  const ready =
    Boolean(index?.indexed) &&
    (index?.total_chunks ?? 0) > 0;


  async function handleIndex() {

    if (busy) return;

    setIndexing(true);
    setError("");
    setResponse(null);

    try {

      const result = await buildSearchIndex(
        repositoryId
      );

      setIndex(result);

    } catch (error) {

      setError(errorMessage(error));

    } finally {

      setIndexing(false);

    }
  }


  async function executeSearch(
    searchQuery: string
  ) {

    const cleanedQuery = searchQuery.trim();

    if (
      !cleanedQuery ||
      !ready ||
      busy
    ) return;

    setSearching(true);
    setError("");
    setResponse(null);

    try {

      const result = await searchCode(
        repositoryId,
        cleanedQuery,
        mode,
        topK
      );

      setResponse(result);

    } catch (error) {

      setError(errorMessage(error));

    } finally {

      setSearching(false);

    }
  }


  function handleSubmit(event: FormEvent) {

    event.preventDefault();

    void executeSearch(query);
  }


  return (
    <div className="ai-dashboard">

      <header className="ai-heading">

        <div className="eyebrow">
          SEMANTIC RETRIEVAL ENGINE
        </div>

        <div className="ai-title">

          <Sparkles size={30} />

          <h2>AI Code Search</h2>

        </div>

        <p>
          Explore your repository through natural
          language, semantic similarity and
          intelligent keyword retrieval.
        </p>

      </header>


      <section className="ai-index-panel">

        <div className="ai-index-heading">

          <div className="ai-index-icon">
            <Database size={26} />
          </div>

          <div className="ai-index-info">

            <h3>Repository search index</h3>

            <p>
              Local MiniLM embeddings
              {" · "}
              Persistent vector storage
            </p>

            {checking ? (

              <span className="ai-status">
                <LoaderCircle
                  size={14}
                  className="spin"
                />
                Checking index...
              </span>

            ) : ready ? (

              <span className="ai-status ready">
                <CheckCircle2 size={15} />
                Index ready
              </span>

            ) : index?.indexed ? (

              <span className="ai-status">
                No searchable code chunks
              </span>

            ) : (

              <span className="ai-status">
                Index unavailable
              </span>

            )}

          </div>

          <button
            className="ai-button"
            disabled={busy}
            onClick={() => void handleIndex()}
          >

            {indexing ? (

              <LoaderCircle
                size={16}
                className="spin"
              />

            ) : (

              <RefreshCw size={16} />

            )}

            {indexing
              ? "Indexing..."
              : index?.indexed
                ? "Rebuild index"
                : "Build search index"}

          </button>

        </div>


        {index?.indexed && (

          <div className="ai-index-stats">

            <div>
              <strong>
                {index.total_chunks ?? 0}
              </strong>
              <small>Indexed chunks</small>
            </div>

            <div>
              <strong>
                {index.indexed_files ?? 0}
              </strong>
              <small>Indexed files</small>
            </div>

            <div>
              <strong>
                {index.embedding_dimension ?? 384}
              </strong>
              <small>Dimensions</small>
            </div>

            <div>
              <strong>
                {index.indexing_time_seconds ?? 0}s
              </strong>
              <small>Indexing time</small>
            </div>

          </div>

        )}


        {index?.status === "partial" && (

          <details className="ai-error">

            <summary>
              Partial index — some code was skipped.
            </summary>

            <p>
              Failed files: {index.failed_files ?? 0}
              {" · "}
              Skipped files: {index.skipped_files ?? 0}
            </p>

            {index.warnings?.map(
              (warning, i) => (
                <p key={i}>
                  {warning.path}: {warning.reason}
                </p>
              )
            )}

          </details>

        )}


        {indexing && (

          <div className="ai-index-progress">

            <div className="ai-progress-track">
              <div />
            </div>

            <p>
              Analysing source code and generating
              local embeddings. Keep the backend
              server running.
            </p>

          </div>

        )}

      </section>


      {error && (

        <div className="ai-error">

          <AlertCircle size={18} />

          <span>{error}</span>

        </div>

      )}


      <section className="ai-search-panel">

        <h3>Search your codebase</h3>

        <form
          className="ai-search-form"
          onSubmit={handleSubmit}
        >

          <Search size={22} />

          <input
            aria-label="Search source code"
            placeholder="Ask anything about this codebase..."
            value={query}
            maxLength={500}
            disabled={!ready || indexing}
            onChange={event =>
              setQuery(event.target.value)
            }
          />

          <button
            className="ai-search-button"
            type="submit"
            disabled={
              !ready ||
              busy ||
              !query.trim()
            }
          >

            {searching
              ? <LoaderCircle
                  className="spin"
                  size={18}
                />
              : <Sparkles size={18} />}

            {searching ? "Searching..." : "Search"}

          </button>

        </form>


        <div className="ai-modes">

          {MODES.map(option => (

            <button
              type="button"
              key={option.id}
              disabled={busy}
              className={
                mode === option.id
                  ? "ai-mode active"
                  : "ai-mode"
              }
              onClick={() => setMode(option.id)}
            >

              <option.icon size={21} />

              <strong>{option.name}</strong>

              <small>{option.description}</small>

            </button>

          ))}

        </div>


        <div className="ai-search-options">

          <label>

            Maximum results

            <select
              value={topK}
              disabled={busy}
              onChange={event =>
                setTopK(Number(event.target.value))
              }
            >

              <option value={5}>5 results</option>
              <option value={10}>10 results</option>
              <option value={20}>20 results</option>

            </select>

          </label>

          <span>
            {mode === "hybrid"
              ? "Semantic + BM25 using RRF"
              : mode === "semantic"
                ? "Cosine similarity"
                : "BM25 keyword ranking"}
          </span>

        </div>


        <div className="ai-examples">

          <small>TRY A QUERY</small>

          <div>

            {EXAMPLE_QUERIES.map(example => (

              <button
                key={example}
                disabled={!ready || busy}
                onClick={() => {
                  setQuery(example);
                  void executeSearch(example);
                }}
              >

                {example}

              </button>

            ))}

          </div>

        </div>

      </section>


      {searching && (

        <div className="ai-empty">

          <LoaderCircle
            size={35}
            className="spin"
          />

          <h3>Retrieving relevant code...</h3>

          <p>
            Searching and ranking repository chunks.
          </p>

        </div>

      )}


      {response && !searching && (

        <section className="ai-results">

          <div className="ai-results-heading">

            <div>

              <h3>Search results</h3>

              <p>{response.query}</p>

            </div>

            <div className="ai-result-summary">

              <span>
                {response.total_results} results
              </span>

              <span>
                <Clock size={15} />

                {(
                  response.search_time_seconds
                  * 1000
                ).toFixed(1)} ms
              </span>

              <span>
                {response.mode.toUpperCase()}
              </span>

            </div>

          </div>


          {response.results.length === 0 && (

            <div className="ai-empty">

              <Search size={30} />

              <h3>No matching code found</h3>

              <p>
                Try different keywords or
                another retrieval mode.
              </p>

            </div>

          )}


          {response.results.map(result => (

            <article
              className="ai-result-card"
              key={result.chunk_id}
            >

              <div className="ai-result-top">

                <div className="ai-rank">
                  {String(result.rank).padStart(2, "0")}
                </div>

                <div className="ai-result-name">

                  <small>
                    {result.symbol_type.toUpperCase()}
                  </small>

                  <h3>{result.symbol_name}</h3>

                  <p>
                    <FileCode size={14} />
                    {result.path}
                  </p>

                  <span>
                    Lines {result.line_start}
                    {"–"}
                    {result.line_end}
                  </span>

                </div>

                <div className="ai-score">

                  <small>
                    {response.mode === "hybrid"
                      ? "RRF score"
                      : response.mode === "keyword"
                        ? "BM25 score"
                        : "Cosine similarity"}
                  </small>

                  <strong>
                    {result.score.toFixed(4)}
                  </strong>

                </div>

              </div>


              <pre className="ai-code-preview">
                <code>{result.content}</code>
              </pre>


              <div className="ai-result-footer">

                <div className="ai-ranking-details">

                  {result.semantic_rank != null && (
                    <span>
                      Semantic rank:
                      {" "}{result.semantic_rank}
                    </span>
                  )}

                  {result.keyword_rank != null && (
                    <span>
                      Keyword rank:
                      {" "}{result.keyword_rank}
                    </span>
                  )}

                </div>

                <button
                  className="ai-button"
                  onClick={() =>
                    onOpenSource(
                      result.path,
                      result.line_start
                    )
                  }
                >

                  View source
                  <ArrowUpRight size={15} />

                </button>

              </div>

            </article>

          ))}

        </section>

      )}


      {!response && !searching && (

        <div className="ai-empty">

          <BrainCircuit size={38} />

          <h3>
            {ready
              ? "Your codebase is ready to explore"
              : "Build your repository search index"}
          </h3>

          <p>
            {ready
              ? "Search by functionality, concepts or exact identifiers."
              : "Generate embeddings before performing AI search."}
          </p>

        </div>

      )}

    </div>
  );
}
