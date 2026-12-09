import { useEffect, useState } from "react";

import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  MarkerType,
  Position,
  useNodesState
} from "@xyflow/react";

import type {
  Node,
  Edge
} from "@xyflow/react";

import dagre from "@dagrejs/dagre";

import {
  Network,
  Search,
  Download,
  LoaderCircle,
  AlertCircle,
  ArrowUpRight,
  Focus,
  GitBranch
} from "lucide-react";

import { getKnowledgeGraph } from "../services/api";

import type {
  KnowledgeGraph,
  GraphNode,
  GraphEdge,
  Relationship,
  NodeType
} from "../types/graph";

import "@xyflow/react/dist/style.css";
import "./ArchitectureExplorer.css";


type GraphMode = "modules" | "calls" | "classes" | "all";

const NODE_COLORS: Record<NodeType, string> = {
  file: "#818cf8",
  function: "#2dd4bf",
  class: "#fbbf24",
  method: "#38bdf8"
};

const EDGE_COLORS: Record<Relationship, string> = {
  IMPORTS: "#818cf8",
  CALLS: "#2dd4bf",
  INHERITS: "#fbbf24",
  CONTAINS: "#64748b",
  DEFINES: "#38bdf8"
};

const MAX_VISIBLE_NODES = 250;
const MAX_VISIBLE_EDGES = 1000;

interface Props {
  repositoryId: string;
  onOpenSource: (path: string, line: number) => void;
}


function createLayout(
  graphNodes: GraphNode[],
  graphEdges: GraphEdge[]
) {

  const layout = new dagre.graphlib.Graph();

  layout.setDefaultEdgeLabel(() => ({}));

  layout.setGraph({
    rankdir: "LR",
    nodesep: 25,
    ranksep: 85,
    marginx: 30,
    marginy: 30
  });

  for (const node of graphNodes) {
    layout.setNode(node.id, {
      width: 210,
      height: 60
    });
  }

  for (const edge of graphEdges) {
    layout.setEdge(edge.source, edge.target);
  }

  dagre.layout(layout);

  const nodes: Node[] = graphNodes.map(node => {

    const position = layout.node(node.id);
    const color = NODE_COLORS[node.type];

    return {
      id: node.id,
      position: {
        x: position.x - 105,
        y: position.y - 30
      },
      data: {
        label: node.qualified_name || node.label
      },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      style: {
        width: 210,
        height: 60,
        padding: 12,
        borderRadius: 9,
        background: "#171e30",
        border: `1.5px solid ${color}`,
        color: "#e2e8f0",
        fontSize: 16,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflowWrap: "anywhere"
      }
    };
  });

  const edges: Edge[] = graphEdges.map(edge => ({
    id: `${edge.source}-${edge.relationship}-${edge.target}`,
    source: edge.source,
    target: edge.target,
    type: "smoothstep",
    style: {
      stroke: EDGE_COLORS[edge.relationship],
      strokeWidth: 1.5
    },
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: EDGE_COLORS[edge.relationship]
    }
  }));

  return { nodes, edges };
}


interface CanvasProps {
  graphNodes: GraphNode[];
  graphEdges: GraphEdge[];
  selectedId: string;
  onSelect: (id: string) => void;
}


function GraphCanvas({
  graphNodes,
  graphEdges,
  selectedId,
  onSelect
}: CanvasProps) {

  const [initial] = useState(
    () => createLayout(graphNodes, graphEdges)
  );

  const [nodes, , onNodesChange] =
    useNodesState(initial.nodes);

  const neighbours = new Set<string>();

  if (selectedId) {
    neighbours.add(selectedId);

    for (const edge of graphEdges) {
      if (edge.source === selectedId) {
        neighbours.add(edge.target);
      }

      if (edge.target === selectedId) {
        neighbours.add(edge.source);
      }
    }
  }

  const displayNodes = nodes.map(node => ({
    ...node,
    selected: node.id === selectedId,
    style: {
      ...node.style,
      opacity:
        !selectedId || neighbours.has(node.id)
          ? 1
          : 0.5,
      boxShadow:
        node.id === selectedId
          ? "0 0 22px #818cf870"
          : "none"
    }
  }));

  const displayEdges = initial.edges.map(edge => {

    const connected =
      edge.source === selectedId ||
      edge.target === selectedId;

    return {
      ...edge,
      animated: Boolean(selectedId && connected),
      style: {
        ...edge.style,
        opacity:
          !selectedId || connected ? 1 : 0.35,
        strokeWidth: connected ? 3 : 1.5
      }
    };
  });

  return (
    <ReactFlow
      nodes={displayNodes}
      edges={displayEdges}
      onNodesChange={onNodesChange}
      onNodeClick={(_, node) => onSelect(node.id)}
      onPaneClick={() => onSelect("")}
      nodesConnectable={false}
      deleteKeyCode={null}
      fitView
      fitViewOptions={{ padding: 0.08 }}
      minZoom={0.05}
      maxZoom={3}
      colorMode="dark"
    >
      <Background
        gap={22}
        color="#30394d"
        size={1}
      />

      <Controls showInteractive={false} />

      <MiniMap
        nodeColor={node => {
          const original = graphNodes.find(
            item => item.id === node.id
          );

          return original
            ? NODE_COLORS[original.type]
            : "#818cf8";
        }}
        maskColor="#090c1480"
        pannable
        zoomable
      />
    </ReactFlow>
  );
}


export default function ArchitectureExplorer({
  repositoryId,
  onOpenSource
}: Props) {

  const [data, setData] =
    useState<KnowledgeGraph | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [mode, setMode] =
    useState<GraphMode>("modules");

  const [relationship, setRelationship] =
    useState("All");

  const [selectedId, setSelectedId] =
    useState("");

  const [search, setSearch] = useState("");
  const [focus, setFocus] = useState(false);
  const [revision, setRevision] = useState(0);


  useEffect(() => {

    const controller = new AbortController();

    getKnowledgeGraph(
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
              : "Graph generation failed"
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


  function refresh() {
    setLoading(true);
    setError("");
    setSelectedId("");
    setFocus(false);
    setRevision(value => value + 1);
  }


  if (loading) {
    return (
      <div className="ae-loading">
        <LoaderCircle className="spin" size={36} />
        <h3>Generating architecture...</h3>
        <p>Resolving code relationships.</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="ae-loading">
        <AlertCircle size={32} />
        <h3>Architecture unavailable</h3>
        <p>{error || "No graph data found."}</p>

        <button
          className="ae-button"
          onClick={refresh}
        >
          Try again
        </button>
      </div>
    );
  }


  const stats = data.statistics;

  const nodeMap = new Map(
    data.nodes.map(node => [node.id, node])
  );

  const selected = nodeMap.get(selectedId);

  const incoming = data.edges.filter(
    edge => edge.target === selectedId
  );

  const outgoing = data.edges.filter(
    edge => edge.source === selectedId
  );


  const modeNodes = data.nodes.filter(node => {

    if (mode === "modules") {
      return node.type === "file";
    }

    if (mode === "calls") {
      return node.type !== "file";
    }

    if (mode === "classes") {
      return node.type === "class";
    }

    return true;
  });

  const allowedRelations =
    mode === "modules" ? ["IMPORTS"] :
    mode === "calls" ? ["CALLS"] :
    mode === "classes" ? ["INHERITS"] :
    Object.keys(EDGE_COLORS);

  const modeIds = new Set(
    modeNodes.map(node => node.id)
  );

  let visibleEdges = data.edges.filter(edge =>
    modeIds.has(edge.source) &&
    modeIds.has(edge.target) &&
    allowedRelations.includes(edge.relationship) &&
    (
      relationship === "All" ||
      edge.relationship === relationship
    )
  );

  let visibleNodes = modeNodes;

  if (focus && selectedId) {

    const focusedIds = new Set([selectedId]);

    for (const edge of visibleEdges) {

      if (edge.source === selectedId) {
        focusedIds.add(edge.target);
      }

      if (edge.target === selectedId) {
        focusedIds.add(edge.source);
      }
    }

    visibleNodes = visibleNodes.filter(
      node => focusedIds.has(node.id)
    );
  }

  const availableNodes = visibleNodes.length;

  visibleNodes = visibleNodes.slice(
    0, MAX_VISIBLE_NODES
  );

  const visibleIds = new Set(
    visibleNodes.map(node => node.id)
  );

  visibleEdges = visibleEdges.filter(
    edge =>
      visibleIds.has(edge.source) &&
      visibleIds.has(edge.target)
  );

  const availableEdges = visibleEdges.length;

  visibleEdges = visibleEdges.slice(
    0, MAX_VISIBLE_EDGES
  );


  const matches = search.trim()
    ? data.nodes.filter(node =>
        `${node.qualified_name || node.label} ${node.path}`
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      ).slice(0, 12)
    : [];


  function changeMode(value: GraphMode) {
    setMode(value);
    setRelationship("All");
    setSelectedId("");
    setFocus(false);
    setSearch("");
  }


  function selectNode(id: string) {

    setSelectedId(id);

    if (!id) setFocus(false);
  }


  function focusSymbol(id: string) {

    setMode("all");
    setRelationship("All");
    setSelectedId(id);
    setFocus(true);
    setSearch("");
  }


  function exportGraph() {

    const blob = new Blob(
      [JSON.stringify(data, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = `codeatlas-${repositoryId}-graph.json`;

    link.click();

    setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );
  }


  const cards = [
    {
      label: "Graph nodes",
      value: stats.total_nodes
    },
    {
      label: "Relationships",
      value: stats.total_edges
    },
    {
      label: "Resolved calls",
      value: stats.resolved_calls
    },
    {
      label: "Resolution coverage",
      value: `${stats.call_resolution_rate}%`
    }
  ];


  return (
    <div className="ae-dashboard">

      <div className="ae-header">
        <div>

          <div className="eyebrow">
            KNOWLEDGE GRAPH ENGINE
          </div>

          <h2>Architecture Explorer</h2>

          <p>
            Navigate the relationships
            behind your codebase.
          </p>

        </div>

        <button
          className="ae-button"
          onClick={exportGraph}
        >
          <Download size={16} />
          Export JSON
        </button>
      </div>


      <div className="ae-stats">
        {cards.map(card => (
          <div
            className="stat-card"
            key={card.label}
          >
            <Network size={21} />
            <span>{card.label}</span>
            <strong>{card.value}</strong>
          </div>
        ))}
      </div>


      {data.status === "partial" && (
        <div className="ae-warning">
          Partial graph: some Python files
          were skipped or could not be analysed.
        </div>
      )}


      <div className="ae-toolbar">

        <div className="ae-modes">

          {([
            ["modules", "Modules"],
            ["calls", "Function calls"],
            ["classes", "Classes"],
            ["all", "Full graph"]
          ] as const).map(([value, label]) => (

            <button
              key={value}
              className={
                mode === value ? "active" : ""
              }
              onClick={() => changeMode(value)}
            >
              {label}
            </button>
          ))}

        </div>

        <select
          aria-label="Relationship filter"
          value={relationship}
          onChange={e =>
            setRelationship(e.target.value)
          }
        >
          <option value="All">
            All relationships
          </option>

          {allowedRelations.map(item => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <button
          className="ae-button"
          disabled={!selected}
          onClick={() => setFocus(value => !value)}
        >
          <Focus size={16} />
          {focus ? "Exit focus" : "Focus node"}
        </button>

      </div>


      <div className="ae-search-wrap">

        <div className="ae-search">
          <Search size={18} />

          <input
            aria-label="Search graph nodes"
            placeholder="Find a file, class or function..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {search.trim() && (
          <div className="ae-search-results">

            {matches.length === 0 && (
              <p>No matching nodes.</p>
            )}

            {matches.map(node => (
              <button
                key={node.id}
                onClick={() => focusSymbol(node.id)}
              >

                <strong>
                  {node.qualified_name || node.label}
                </strong>

                <small>
                  {node.type} · {node.path}
                </small>

              </button>
            ))}

          </div>
        )}

      </div>


      <div className="ae-legend">

        {Object.entries(NODE_COLORS).map(
          ([type, color]) => (
            <span key={type}>
              <i style={{ background: color }} />
              {type}
            </span>
          )
        )}

      </div>


      <div className="ae-workspace">

        <div className="ae-canvas">

          <div className="ae-canvas-label">

            <Network size={16} />

            {visibleNodes.length} nodes
            {" · "}
            {visibleEdges.length} edges

          </div>

          {visibleNodes.length === 0 ? (
            <div className="ae-loading">
              <Network size={35} />
              <p>No nodes available in this view.</p>
            </div>
          ) : (

            <GraphCanvas
              key={[
                repositoryId,
                mode,
                relationship,
                focus ? selectedId : "normal"
              ].join(":")}
              graphNodes={visibleNodes}
              graphEdges={visibleEdges}
              selectedId={selectedId}
              onSelect={selectNode}
            />

          )}

        </div>


        <aside className="ae-inspector">

          <div className="eyebrow">
            NODE INSPECTOR
          </div>

          {selected ? (
            <>

              <h3>
                {selected.qualified_name ||
                  selected.label}
              </h3>

              <span
                className="ae-node-type"
                style={{
                  color: NODE_COLORS[selected.type]
                }}
              >
                {selected.type}
              </span>

              <p className="ae-path">
                {selected.path}
              </p>

              {selected.line_start && (
                <p>
                  Lines {selected.line_start}
                  {"–"}
                  {selected.line_end}
                </p>
              )}

              {selected.complexity != null && (
                <p>
                  Complexity:
                  {" "}
                  {selected.complexity}
                  {" · "}
                  {selected.complexity_rating}
                </p>
              )}

              <button
                className="ae-button"
                onClick={() =>
                  onOpenSource(
                    selected.path,
                    selected.line_start || 1
                  )
                }
              >
                View source
                <ArrowUpRight size={15} />
              </button>

              <h4>
                All incoming relationships
                {" "}({incoming.length})
              </h4>

              {incoming.length === 0 && (
                <p>None detected.</p>
              )}

              {incoming.slice(0, 20).map(edge => (
                <button
                  className="ae-connection"
                  key={`${edge.source}-${edge.relationship}`}
                  onClick={() =>
                    focusSymbol(edge.source)
                  }
                >

                  <strong>
                    {nodeMap.get(edge.source)
                      ?.qualified_name ||
                     nodeMap.get(edge.source)?.label}
                  </strong>

                  <small style={{
                    color: EDGE_COLORS[
                      edge.relationship
                    ]
                  }}>
                    {edge.relationship}
                    {" · "}
                    {edge.occurrences} occurrence(s)
                  </small>

                </button>
              ))}

              <h4>
                All outgoing relationships
                {" "}({outgoing.length})
              </h4>

              {outgoing.length === 0 && (
                <p>None detected.</p>
              )}

              {outgoing.slice(0, 20).map(edge => (
                <button
                  className="ae-connection"
                  key={`${edge.target}-${edge.relationship}`}
                  onClick={() =>
                    focusSymbol(edge.target)
                  }
                >

                  <strong>
                    {nodeMap.get(edge.target)
                      ?.qualified_name ||
                     nodeMap.get(edge.target)?.label}
                  </strong>

                  <small style={{
                    color: EDGE_COLORS[
                      edge.relationship
                    ]
                  }}>
                    {edge.relationship}
                    {" · "}
                    {edge.occurrences} occurrence(s)
                  </small>

                </button>
              ))}

            </>
          ) : (

            <div className="ae-inspector-empty">
              <Focus size={32} />
              <h3>Select a node</h3>
              <p>
                Click a file, class or function
                to inspect its relationships.
              </p>
            </div>

          )}

        </aside>

      </div>


      {(availableNodes > MAX_VISIBLE_NODES ||
        availableEdges > MAX_VISIBLE_EDGES) && (
        <p className="ae-warning">
          Graph preview is limited to 250 nodes
          and 1,000 edges. Use search and focus
          mode to explore other symbols.
        </p>
      )}


      <div className="ae-legend">

        {Object.entries(EDGE_COLORS).map(
          ([type, color]) => (
            <span key={type}>
              <i style={{ background: color }} />
              {type}
            </span>
          )
        )}

      </div>


      <div className="ae-bottom-grid">

        <section className="ae-panel">

          <h3>Important symbols</h3>

          <p>Ranked by distinct detected callers.</p>

          {data.important_symbols.length === 0 && (
            <p>No internal callers detected.</p>
          )}

          {data.important_symbols.map(symbol => (
            <button
              key={symbol.id}
              className="ae-important"
              onClick={() =>
                focusSymbol(symbol.id)
              }
            >
              <div>
                <strong>{symbol.name}</strong>
                <small>{symbol.path}</small>
              </div>

              <span>
                {symbol.incoming_callers} callers
              </span>

            </button>
          ))}

        </section>


        <section className="ae-panel">

          <h3>
            <GitBranch size={18} />
            Circular dependencies
          </h3>

          {data.dependency_cycles.length === 0 ? (
            <p>
              No circular module dependency groups
              detected in the analysed files.
            </p>
          ) : (
            data.dependency_cycles.map(
              (group, index) => (
                <div
                  className="ae-warning"
                  key={index}
                >
                  <strong>Group {index + 1}</strong>

                  {group.map(path => (
                    <div key={path}>{path}</div>
                  ))}
                </div>
              )
            )
          )}

          <h3>Analysis coverage</h3>

          <p>
            {data.analysis_coverage.analyzed_files}
            {" / "}
            {data.analysis_coverage.python_files}
            {" "}Python files analysed.
          </p>

          <p>
            {stats.unresolved_calls}
            {" "}call expressions unresolved.
          </p>

          <p>
            Total processing:
            {" "}
            {stats.total_processing_time_seconds}s
          </p>

          <button
            className="ae-button"
            onClick={refresh}
          >
            Regenerate graph
          </button>

        </section>

      </div>

    </div>
  );
}
