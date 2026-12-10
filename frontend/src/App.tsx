import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import {
  Network,
  Files,
  FolderTree,
  Code2,
  HardDrive,
  Search,
  Terminal,
  GitCommit,
  LoaderCircle,
  AlertCircle,
  ArrowUpRight
} from "lucide-react";

import FileTree from "./components/FileTree";
import CodeIntelligence from "./components/CodeIntelligence";
import ArchitectureExplorer from "./components/ArchitectureExplorer";
import AISearch from "./components/AISearch";

import {
  importRepository,
  getFileContent
} from "./services/api";

import type {
  RepositoryData,
  FileContent
} from "./types/repository";

import "./App.css";

const COLORS = [
  "#818cf8",
  "#2dd4bf",
  "#fbbf24",
  "#f472b6",
  "#38bdf8",
  "#a78bfa"
];

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;

  if (bytes < 1024 * 1024)
    return `${(bytes / 1024).toFixed(1)} KB`;

  return `${(
    bytes / (1024 * 1024)
  ).toFixed(1)} MB`;
}

function App() {
  const [url, setUrl] = useState("");

  const [view, setView] =
    useState<"overview" | "analysis" | "architecture" | "search">("overview");

  const [sourceLine, setSourceLine] =
    useState<number | null>(null);
  const [repo, setRepo] =
    useState<RepositoryData | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const [selected, setSelected] = useState("");
  const [file, setFile] =
    useState<FileContent | null>(null);

  const [fileLoading, setFileLoading] =
    useState(false);

  const [fileError, setFileError] =
    useState("");

  const fileRequest = useRef(0);

  useEffect(() => {
    if (file && sourceLine !== null && view === "overview") {
      document
        .getElementById(`source-line-${sourceLine}`)
        ?.scrollIntoView({
          behavior: "smooth",
          block: "center"
        });
    }
  }, [file, sourceLine, view]);

  async function handleImport(e: FormEvent) {
    e.preventDefault();

    if (!url.trim() || loading) return;

    fileRequest.current += 1;

    setLoading(true);
    setError("");
    setRepo(null);
    setFile(null);
    setSelected("");
    setSourceLine(null);
    setView("overview");
    setFileError("");
    setFileLoading(false);
    setSearch("");

    try {
      const data = await importRepository(url);
      setRepo(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Repository import failed"
      );
    } finally {
      setLoading(false);
    }
  }

  async function openFile(
    path: string,
    line: number | null = null
  ) {
    setSourceLine(line);
    if (!repo) return;

    const requestId = ++fileRequest.current;

    setSelected(path);
    setFileLoading(true);
    setFileError("");
    setFile(null);

    try {
      const data = await getFileContent(
        repo.repository_id,
        path
      );

      if (requestId === fileRequest.current)
        setFile(data);

    } catch (err) {
      if (requestId === fileRequest.current)
        setFileError(
          err instanceof Error
            ? err.message
            : "Unable to load file"
        );
    } finally {
      if (requestId === fileRequest.current)
        setFileLoading(false);
    }
  }

  const filteredFiles = repo?.files.filter(
    item => item.path.toLowerCase().includes(
      search.toLowerCase()
    )
  ) || [];

  const stats = repo ? [
    {
      label: "Total files",
      value: repo.statistics.total_files,
      icon: Files
    },
    {
      label: "Directories",
      value: repo.statistics.total_directories,
      icon: FolderTree
    },
    {
      label: "Python files",
      value: repo.statistics.python_files,
      icon: Code2
    },
    {
      label: "Content size",
      value: formatSize(
        repo.statistics.total_size_bytes
      ),
      icon: HardDrive
    }
  ] : [];

  return (
    <div className="app-shell">

      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Network size={24} />
          </div>

          <div>
            <strong>CodeAtlas</strong>
            <small>DEVELOPER INTELLIGENCE</small>
          </div>
        </div>

        <div className="version">
          <i /> Development preview · v0.1
        </div>
      </header>

      <main className="main">

        <section className="hero">
          <div className="eyebrow">
            REPOSITORY INTELLIGENCE
          </div>

          <h1>
            Understand code.
            <br />
            <span>See how it connects.</span>
          </h1>

          <p>
            Explore source code and discover
            the structure behind software.
          </p>

          <form
            className="import-form"
            onSubmit={handleImport}
          >
            <Terminal size={22} />

            <input
              aria-label="GitHub repository URL"
              value={url}
              onChange={e =>
                setUrl(e.target.value)
              }
              placeholder="https://github.com/owner/repository"
              required
            />

            <button disabled={loading}>
              {loading ? (
                <>
                  <LoaderCircle
                    className="spin"
                    size={18}
                  />
                  Importing...
                </>
              ) : (
                <>
                  Analyse repository
                  <ArrowUpRight size={18} />
                </>
              )}
            </button>
          </form>

          {error && (
            <div className="error">
              <AlertCircle size={17} />
              {error}
            </div>
          )}
        </section>

        {repo && (
          <section className="dashboard">

            <div className="repo-header">
              <div>
                <div className="eyebrow">
                  IMPORTED REPOSITORY
                </div>

                <h2>
                  {repo.repository.owner}/
                  {repo.repository.name}
                </h2>
              </div>

              <span className="commit">
                <GitCommit size={16} />
                {repo.repository.commit.slice(0, 7)}
              </span>
            </div>

            <nav className="workspace-tabs">

              <button
                className={view === "overview" ? "active" : ""}
                onClick={() => setView("overview")}
              >
                <FolderTree size={17} />
                Repository Overview
              </button>

              <button
                className={view === "analysis" ? "active" : ""}
                onClick={() => setView("analysis")}
              >
                <Code2 size={17} />
                Code Intelligence
              </button>

              <button
                className={
                  view === "architecture" ? "active" : ""
                }
                onClick={() => setView("architecture")}
              >
                <Network size={17} />
                Architecture Explorer
              </button>

              <button
                className={
                  view === "search" ? "active" : ""
                }
                onClick={() => setView("search")}
              >
                <Search size={17} />
                AI Search
              </button>

            </nav>

            <div hidden={view !== "overview"}>

            <div className="stats-grid">
              {stats.map(stat => (
                <div
                  className="stat-card"
                  key={stat.label}
                >
                  <stat.icon size={21} />
                  <span>{stat.label}</span>
                  <strong>{stat.value}</strong>
                </div>
              ))}
            </div>

            <div className="language-panel">
              <h3>Language distribution</h3>
              <small>Percentage by file count</small>

              <div className="language-bar">
                {repo.statistics.languages.map(
                  (lang, i) => (
                    <div
                      key={lang.language}
                      style={{
                        width: `${lang.percentage}%`,
                        background:
                          COLORS[i % COLORS.length]
                      }}
                      title={
                        `${lang.language}: ${lang.percentage}%`
                      }
                    />
                  )
                )}
              </div>

              <div className="language-legend">
                {repo.statistics.languages.map(
                  (lang, i) => (
                    <span key={lang.language}>
                      <i style={{
                        background:
                          COLORS[i % COLORS.length]
                      }} />

                      {lang.language}
                      {" "}{lang.percentage}%
                    </span>
                  )
                )}
              </div>
            </div>

            <div className="workspace">
              <aside className="explorer">
                <h3>
                  <FolderTree size={18} />
                  File explorer
                </h3>

                <div className="search-box">
                  <Search size={16} />

                  <input
                    aria-label="Search files"
                    placeholder="Search files..."
                    value={search}
                    onChange={e =>
                      setSearch(e.target.value)
                    }
                  />
                </div>

                <FileTree
                  key={`${repo.repository_id}:${Boolean(search)}`}
                  files={filteredFiles}
                  selected={selected}
                  onSelect={openFile}
                  searching={Boolean(search)}
                />
              </aside>

              <section className="code-panel">
                <div className="panel-header">
                  <Code2 size={18} />
                  {selected || "Source code"}
                </div>

                {fileLoading && (
                  <div className="empty-state">
                    <LoaderCircle
                      className="spin"
                      size={30}
                    />
                    Loading source code...
                  </div>
                )}

                {fileError && (
                  <div className="error">
                    <AlertCircle size={17} />
                    {fileError}
                  </div>
                )}

                {!file && !fileLoading &&
                 !fileError && (
                  <div className="empty-state">
                    <Terminal size={42} />
                    <h3>No file selected</h3>
                    <p>
                      Select a file from the explorer.
                    </p>
                  </div>
                )}

                {file && (
                  <>
                    <div className="code-meta">
                      {file.language}
                      {" · "}
                      {file.line_count} lines
                      {" · "}
                      {formatSize(file.size_bytes)}
                    </div>

                    <div className="code-content">
                      {file.content.split(/\r?\n/)
                        .map((line, i) => (
                          <div
                            className={
                              sourceLine === i + 1
                                ? "code-line highlighted"
                                : "code-line"
                            }
                            id={`source-line-${i + 1}`}
                            key={i}
                          >
                            <span>{i + 1}</span>
                            <code>{line || " "}</code>
                          </div>
                        ))}
                    </div>
                  </>
                )}
              </section>
            </div>
            </div>

            {view === "analysis" && (
              <CodeIntelligence
                key={repo.repository_id}
                repositoryId={repo.repository_id}
                onOpenSource={(path, line) => {
                  setView("overview");
                  void openFile(path, line);
                }}
              />
            )}

            {view === "architecture" && (
              <ArchitectureExplorer
                key={repo.repository_id}
                repositoryId={repo.repository_id}
                onOpenSource={(path, line) => {
                  setView("overview");
                  void openFile(path, line);
                }}
              />
            )}

            {view === "search" && (
              <AISearch
                key={repo.repository_id}
                repositoryId={repo.repository_id}
                onOpenSource={(path, line) => {
                  setView("overview");
                  void openFile(path, line);
                }}
              />
            )}

          </section>
        )}

        {!repo && !loading && (
          <div className="welcome-panel">
            <Network size={42} />
            <h3>Your codebase starts here.</h3>
            <p>
              Import a public GitHub repository
              to begin exploring.
            </p>

            <button
              className="example-button"
              onClick={() =>
                setUrl(
                  "https://github.com/pallets/itsdangerous"
                )
              }
            >
              Try an example repository
            </button>
          </div>
        )}

      </main>

      <footer>
        CodeAtlas / Repository Intelligence
        <span>Built for developers.</span>
      </footer>
    </div>
  );
}

export default App;
