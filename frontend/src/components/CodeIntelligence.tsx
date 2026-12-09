import { useEffect, useState } from "react";

import {
  Braces,
  Box,
  GitBranch,
  Activity,
  Search,
  RefreshCw,
  LoaderCircle,
  AlertCircle,
  ArrowUpRight,
  FileCode,
  Clock
} from "lucide-react";

import {
  getRepositoryAnalysis
} from "../services/api";

import type {
  RepositoryAnalysis,
  ComplexityRating,
  FunctionSymbol,
  ClassSymbol
} from "../types/analysis";

import "./CodeIntelligence.css";

interface Props {
  repositoryId: string;
  onOpenSource: (
    path: string,
    line: number
  ) => void;
}

const RATINGS: ComplexityRating[] = [
  "Low",
  "Moderate",
  "High",
  "Very High"
];

const COLORS: Record<ComplexityRating, string> = {
  Low: "#2dd4bf",
  Moderate: "#fbbf24",
  High: "#fb923c",
  "Very High": "#f87171"
};

export default function CodeIntelligence({
  repositoryId,
  onOpenSource
}: Props) {

  const [data, setData] =
    useState<RepositoryAnalysis | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  const [mode, setMode] =
    useState<"functions" | "classes">("functions");

  const [search, setSearch] = useState("");
  const [rating, setRating] = useState("All");
  const [sort, setSort] = useState("complexity");
  const [selectedId, setSelectedId] = useState("");

  useEffect(() => {

    const controller = new AbortController();

    getRepositoryAnalysis(
      repositoryId,
      controller.signal
    )
      .then(result => {
        if (!controller.signal.aborted) {
          setData(result);
        }
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Analysis failed"
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();

  }, [repositoryId, revision]);

  function refreshAnalysis() {
    setLoading(true);
    setError("");
    setRevision(value => value + 1);
  }

  if (loading) {
    return (
      <div className="ci-loading">
        <LoaderCircle className="spin" size={36} />
        <h3>Analysing repository...</h3>
        <p>Extracting Python symbols and metrics.</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="ci-loading">
        <AlertCircle size={35} />
        <h3>Analysis unavailable</h3>
        <p>{error || "No analysis data available."}</p>

        <button
          className="ci-button"
          onClick={refreshAnalysis}
        >
          Try again
        </button>
      </div>
    );
  }

  const stats = data.statistics;

  const functions = data.files.flatMap(
    file => file.functions
  );

  const classes = data.files.flatMap(
    file => file.classes
  );

  const query = search.trim().toLowerCase();

  const filteredFunctions = functions
    .filter(fn => {

      const matchesSearch =
        `${fn.qualified_name} ${fn.path}`
          .toLowerCase()
          .includes(query);

      const matchesRating =
        rating === "All" ||
        fn.complexity_rating === rating;

      return matchesSearch && matchesRating;
    })
    .sort((a, b) => {

      if (sort === "name") {
        return a.qualified_name.localeCompare(
          b.qualified_name
        );
      }

      if (sort === "length") {
        return (
          (b.line_end - b.line_start) -
          (a.line_end - a.line_start)
        );
      }

      return b.complexity - a.complexity;
    });

  const filteredClasses = classes
    .filter(cls =>
      `${cls.qualified_name} ${cls.path}`
        .toLowerCase()
        .includes(query)
    )
    .sort((a, b) =>
      a.qualified_name.localeCompare(
        b.qualified_name
      )
    );

  const symbols: (FunctionSymbol | ClassSymbol)[] =
    mode === "functions"
      ? filteredFunctions
      : filteredClasses;

  const selectedSymbol =
    symbols.find(item => item.id === selectedId)
    || symbols[0];

  const selectedFunction =
    selectedSymbol && "complexity" in selectedSymbol
      ? selectedSymbol
      : null;

  const selectedClass =
    selectedSymbol && "bases" in selectedSymbol
      ? selectedSymbol
      : null;

  const selectedFile = data.files.find(
    file => file.path === selectedSymbol?.path
  );

  const selectedCalls =
    selectedFile?.calls.filter(
      call => call.caller_id === selectedFunction?.id
    ) || [];

  const classMethods = selectedClass
    ? functions.filter(
        fn => fn.parent_id === selectedClass.id
      )
    : [];

  const cards = [
    {
      label: "Functions & methods",
      value: stats.total_functions,
      detail: `${stats.total_methods} methods`,
      icon: Braces
    },
    {
      label: "Classes",
      value: stats.total_classes,
      detail: "Python class definitions",
      icon: Box
    },
    {
      label: "Imports",
      value: stats.total_imports,
      detail: "Import entries",
      icon: GitBranch
    },
    {
      label: "Function calls",
      value: stats.total_calls,
      detail: "Static call expressions",
      icon: Activity
    }
  ];

  function inspectFunction(fn: FunctionSymbol) {
    setMode("functions");
    setSearch("");
    setRating("All");
    setSelectedId(fn.id);
  }

  return (
    <div className="ci-dashboard">

      <div className="ci-header">

        <div>
          <div className="eyebrow">
            STATIC ANALYSIS ENGINE
          </div>

          <h2>Code Intelligence</h2>

          <p>
            Explore symbols, complexity and
            relationships within your codebase.
          </p>
        </div>

        <button
          className="ci-button"
          onClick={refreshAnalysis}
        >
          <RefreshCw size={16} />
          Re-analyse
        </button>

      </div>

      <div className="ci-stats">

        {cards.map(card => (
          <div
            className="ci-card"
            key={card.label}
          >
            <card.icon size={21} />

            <span>{card.label}</span>

            <strong>{card.value}</strong>

            <small>{card.detail}</small>
          </div>
        ))}

      </div>

      <div className="ci-coverage">

        <span>
          <FileCode size={17} />
          {stats.analyzed_files}/{stats.python_files}
          {" "}Python files analysed
        </span>

        <span>
          {stats.total_lines.toLocaleString()}
          {" "}lines of code
        </span>

        <span>
          <Clock size={16} />
          {stats.analysis_time_seconds}s
        </span>

        <span>
          {stats.failed_files} failed
          {" · "}
          {stats.skipped_files} skipped
        </span>

      </div>

      {data.status === "partial" && (
        <details className="ci-warning">

          <summary>
            Partial analysis — view skipped
            files and errors
          </summary>

          {data.skipped.map(item => (
            <p key={item.path}>
              {item.path}: {item.reason}
            </p>
          ))}

          {data.errors.map(item => (
            <p key={item.path}>
              {item.path}: {item.error}
            </p>
          ))}

        </details>
      )}

      <div className="ci-charts">

        <section className="ci-panel">

          <h3>Complexity distribution</h3>

          <p className="ci-muted">
            Estimated cyclomatic complexity
          </p>

          <div className="ci-averages">

            <div>
              <strong>
                {stats.average_complexity}
              </strong>
              <small>Average complexity</small>
            </div>

            <div>
              <strong>
                {stats.max_complexity}
              </strong>
              <small>Maximum complexity</small>
            </div>

          </div>

          {RATINGS.map(level => {

            const count =
              stats.complexity_distribution[level];

            const percentage =
              stats.total_functions
                ? count / stats.total_functions * 100
                : 0;

            return (
              <div
                className="ci-distribution"
                key={level}
              >
                <div className="ci-bar-label">
                  <span>{level}</span>
                  <strong>{count}</strong>
                </div>

                <div className="ci-bar-track">
                  <div style={{
                    width: `${percentage}%`,
                    background: COLORS[level]
                  }} />
                </div>
              </div>
            );
          })}

        </section>

        <section className="ci-panel">

          <h3>Most complex functions</h3>

          <p className="ci-muted">
            Potential areas for further review
          </p>

          <div className="ci-ranking">

            {data.top_complex_functions.length === 0
              && <p>No functions detected.</p>}

            {data.top_complex_functions
              .slice(0, 6)
              .map((fn, index) => (

                <button
                  className="ci-ranking-item"
                  key={fn.id}
                  onClick={() => inspectFunction(fn)}
                >

                  <span className="ci-rank">
                    {String(index + 1).padStart(2, "0")}
                  </span>

                  <div>
                    <strong>{fn.qualified_name}</strong>
                    <small>{fn.path}</small>
                  </div>

                  <span
                    className="ci-score"
                    style={{
                      color: COLORS[
                        fn.complexity_rating
                      ]
                    }}
                  >
                    {fn.complexity}
                  </span>

                </button>

              ))}

          </div>

        </section>

      </div>

      <section className="ci-panel">

        <div className="ci-explorer-header">

          <div>
            <h3>Symbol explorer</h3>
            <p className="ci-muted">
              Inspect the building blocks
              of your codebase.
            </p>
          </div>

          <div className="ci-tabs">

            <button
              className={
                mode === "functions" ? "active" : ""
              }
              onClick={() => {
                setMode("functions");
                setSearch("");
                setSelectedId("");
              }}
            >
              Functions ({functions.length})
            </button>

            <button
              className={
                mode === "classes" ? "active" : ""
              }
              onClick={() => {
                setMode("classes");
                setSearch("");
                setSelectedId("");
              }}
            >
              Classes ({classes.length})
            </button>

          </div>

        </div>

        <div className="ci-controls">

          <div className="ci-search">

            <Search size={16} />

            <input
              aria-label="Search symbols"
              placeholder="Search by name or file..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />

          </div>

          {mode === "functions" && (
            <>
              <select
                aria-label="Complexity filter"
                value={rating}
                onChange={e => setRating(e.target.value)}
              >
                <option value="All">
                  All complexity levels
                </option>

                {RATINGS.map(level => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort functions"
                value={sort}
                onChange={e => setSort(e.target.value)}
              >
                <option value="complexity">
                  Complexity
                </option>

                <option value="name">
                  Name
                </option>

                <option value="length">
                  Function length
                </option>
              </select>
            </>
          )}

        </div>

        <div className="ci-symbol-workspace">

          <div className="ci-symbol-list">

            {symbols.length === 0 && (
              <p className="ci-muted">
                No matching symbols.
              </p>
            )}

            {symbols.map(symbol => (

              <button
                key={symbol.id}
                className={
                  selectedSymbol?.id === symbol.id
                    ? "ci-symbol selected"
                    : "ci-symbol"
                }
                onClick={() =>
                  setSelectedId(symbol.id)
                }
              >

                {"complexity" in symbol
                  ? <Braces size={17} />
                  : <Box size={17} />}

                <div>
                  <strong>
                    {symbol.qualified_name}
                  </strong>

                  <small>
                    {symbol.path}:{symbol.line_start}
                  </small>
                </div>

                {"complexity" in symbol && (
                  <span style={{
                    color: COLORS[
                      symbol.complexity_rating
                    ]
                  }}>
                    {symbol.complexity}
                  </span>
                )}

              </button>

            ))}

          </div>

          <div className="ci-symbol-detail">

            {selectedSymbol ? (
              <>

                <div className="ci-detail-title">

                  <div>
                    <span className="eyebrow">
                      SYMBOL DETAILS
                    </span>

                    <h3>
                      {selectedSymbol.qualified_name}
                    </h3>
                  </div>

                  <button
                    className="ci-button"
                    onClick={() =>
                      onOpenSource(
                        selectedSymbol.path,
                        selectedSymbol.line_start
                      )
                    }
                  >
                    View source
                    <ArrowUpRight size={15} />
                  </button>

                </div>

                <p className="ci-file-path">
                  {selectedSymbol.path}
                </p>

                <p className="ci-muted">
                  Lines {selectedSymbol.line_start}
                  {"–"}
                  {selectedSymbol.line_end}
                </p>

                {selectedFunction && (
                  <>

                    <div className="ci-detail-grid">

                      <div>
                        <small>Type</small>
                        <strong>
                          {selectedFunction.is_async
                            ? "Async "
                            : ""}
                          {selectedFunction.kind}
                        </strong>
                      </div>

                      <div>
                        <small>Complexity</small>

                        <strong style={{
                          color: COLORS[
                            selectedFunction
                              .complexity_rating
                          ]
                        }}>
                          {selectedFunction.complexity}
                          {" · "}
                          {selectedFunction
                            .complexity_rating}
                        </strong>
                      </div>

                      <div>
                        <small>Return type</small>
                        <strong>
                          {selectedFunction.return_type
                            || "Not annotated"}
                        </strong>
                      </div>

                    </div>

                    <h4>Parameters</h4>

                    {selectedFunction.parameters
                      .length === 0 && (
                        <p className="ci-muted">
                          No parameters.
                        </p>
                    )}

                    <div className="ci-parameters">

                      {selectedFunction.parameters
                        .map(param => (
                          <code key={param.name}>
                            {param.name}
                            {param.annotation
                              ? `: ${param.annotation}`
                              : ""}
                            <small>{param.kind}</small>
                          </code>
                        ))}

                    </div>

                    <h4>
                      Function calls
                      {" "}({selectedCalls.length})
                    </h4>

                    <div className="ci-call-list">

                      {selectedCalls.length === 0
                        && (
                          <p className="ci-muted">
                            No calls detected.
                          </p>
                        )}

                      {selectedCalls.map(
                        (call, index) => (
                          <div key={index}>
                            <code>{call.target}()</code>
                            <small>
                              Line {call.line}
                            </small>
                          </div>
                        )
                      )}

                    </div>

                  </>
                )}

                {selectedClass && (
                  <>

                    <h4>Base classes</h4>

                    <p className="ci-file-path">
                      {selectedClass.bases.join(", ")
                        || "No explicit base classes"}
                    </p>

                    <h4>
                      Methods ({classMethods.length})
                    </h4>

                    <div className="ci-call-list">

                      {classMethods.map(method => (

                        <button
                          key={method.id}
                          onClick={() =>
                            inspectFunction(method)
                          }
                        >
                          <code>{method.name}()</code>
                          <small>
                            Line {method.line_start}
                          </small>
                        </button>

                      ))}

                    </div>

                  </>
                )}

                <h4>Documentation</h4>

                <pre className="ci-docstring">
                  {selectedSymbol.docstring
                    || "No docstring available."}
                </pre>

                <h4>Imports in this file</h4>

                <div className="ci-call-list">

                  {selectedFile?.imports.map(
                    (item, index) => (
                      <div key={index}>

                        <code>
                          {item.type === "from"
                            ? `from ${".".repeat(item.level)}${item.module} import ${item.name}`
                            : `import ${item.name}`}
                          {item.alias
                            ? ` as ${item.alias}`
                            : ""}
                        </code>

                        <small>Line {item.line}</small>

                      </div>
                    )
                  )}

                </div>

              </>
            ) : (
              <p className="ci-muted">
                Select a symbol to inspect its details.
              </p>
            )}

          </div>

        </div>

      </section>

    </div>
  );
}
