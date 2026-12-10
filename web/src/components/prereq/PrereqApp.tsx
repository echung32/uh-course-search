/**
 * Prereq graph explorer island. Fetches /api/prereqs for the focused course and
 * renders a React Flow DAG laid out by layoutGraph. Searchable course/campus
 * pickers + direction/depth selects above the canvas. Clicking a node re-centers
 * the graph on it; nodes are draggable so a user can untangle dense graphs.
 * All four inputs live in the URL (nuqs) so a view is shareable. Theme-aware
 * (follows the app's .dark class via React Flow's colorMode).
 */
import { decodeBannerText } from "@/lib/bannerText";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  MarkerType,
  useNodesState,
  useNodesInitialized,
  useEdgesState,
  type Node,
  type Edge,
  type NodeProps,
  type ColorMode,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./prereq.css";
import { NuqsAdapter } from "nuqs/adapters/react";
import { useQueryStates, parseAsString, parseAsStringLiteral, parseAsInteger } from "nuqs";
import { layoutGraph, NODE_W } from "./layout";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { GraphNode, GraphEdge, PrereqSubgraph } from "@/lib/db/prereqQueries";

type Direction = "prereqs" | "unlocks" | "both";

const NODE_MOVE_DIRECTIONS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
} as const;

const GRAPH_ARIA_LABELS = {
  "node.a11yDescription.default": "Press Enter or Space to re-center on this course. Use the arrow keys to move it. Hold Shift for larger steps.",
};

// Edge colors chosen to read on both light and dark canvases.
const REQ_COLOR = "#64748b"; // slate-500 — an all-required (AND) prerequisite
const OR_COLOR = "#b45309"; // amber-700, visible on the light canvas
const OR_COLOR_DARK = "#fbbf24";

interface CourseNodeData {
  code: string;
  title: string | null;
  offered: boolean;
  isRoot: boolean;
  [key: string]: unknown;
}

/** A course box. Uses theme tokens (bg-card/border/foreground) so it renders
 *  correctly in dark mode, where React Flow's default white node is unreadable. */
function CourseNode({ data }: NodeProps) {
  const d = data as CourseNodeData;
  return (
    <div
      className={cn(
        "rounded-md border bg-card px-3 py-2 text-card-foreground shadow-sm",
        d.isRoot && "border-primary ring-2 ring-primary/40",
        // F-08: Keep the availability text at full theme contrast.
        !d.offered && "border-dashed"
      )}
      style={{ width: NODE_W }}
    >
      {/* target = where an incoming "is required by" edge lands (bottom);
          source = where an outgoing "is a prerequisite of" edge leaves (top). */}
      <Handle type="target" position={Position.Bottom} isConnectable={false} className="!h-1.5 !w-1.5 !border-0 !bg-muted-foreground" />
      <div className="font-mono text-sm font-semibold leading-tight">{d.code}</div>
      {d.title && (
        <div className="course-node-title truncate text-xs text-muted-foreground">
          {d.title}
        </div>
      )}
      {!d.offered && <div className="text-[10px] leading-tight text-muted-foreground">not offered this term</div>}
      <Handle type="source" position={Position.Top} isConnectable={false} className="!h-1.5 !w-1.5 !border-0 !bg-muted-foreground" />
    </div>
  );
}

const nodeTypes = { course: CourseNode };

// React Flow mounts nodes with visibility:hidden until it has measured them.
function FocusRoot({ onReady }: { onReady: () => void }) {
  const measured = useNodesInitialized();
  useEffect(() => {
    if (!measured) return;
    const frame = requestAnimationFrame(onReady);
    return () => cancelAnimationFrame(frame);
  }, [measured, onReady]);
  return null;
}

/** Masks the canvas while a graph is being fetched. A handful of node-shaped
 *  blocks loosely arranged like a DAG hints at what's loading in. */
function GraphSkeleton() {
  // (x%, y%) placements for placeholder nodes, suggesting a few tiers of a graph.
  const blocks = [
    { left: "44%", top: "8%" },
    { left: "22%", top: "38%" },
    { left: "66%", top: "38%" },
    { left: "10%", top: "70%" },
    { left: "40%", top: "70%" },
    { left: "72%", top: "70%" },
  ];
  return (
    <div className="relative h-full w-full bg-muted/20" aria-busy="true" aria-label="Loading graph">
      {blocks.map((b, i) => (
        <Skeleton
          key={i}
          className="absolute h-12"
          style={{ left: b.left, top: b.top, width: NODE_W }}
        />
      ))}
    </div>
  );
}

/** "ICS311" + subject "ICS" → "ICS 311" (the catalog display number, not the
 *  campus-suffixed stored course_number). */
function displayCode(n: GraphNode): string {
  const num = n.id.startsWith(n.subject) ? n.id.slice(n.subject.length) : n.number;
  return `${n.subject} ${num}`;
}

interface PrereqAppProps {
  campuses: string[];
  courses: ComboboxOption[];
}

function PrereqExplorer({ campuses, courses }: PrereqAppProps) {
  // URL-backed state (nuqs) so every view is shareable and the back button works.
  // Defaults (both / depth 1) are omitted from the URL by nuqs, keeping it clean.
  // Depth 1 keeps the default view to immediate neighbours, which is far easier to
  // read; users opt into deeper graphs via the Depth select.
  const [q, setQ] = useQueryStates(
    {
      course: parseAsString.withDefault(""),
      campus: parseAsString.withDefault(campuses[0] ?? ""),
      direction: parseAsStringLiteral(["prereqs", "unlocks", "both"] as const).withDefault("both"),
      depth: parseAsInteger.withDefault(1),
    },
    { history: "push" }
  );
  const { course, campus } = q;
  const direction = q.direction as Direction;
  const depth = Math.max(1, Math.min(6, q.depth));

  const [graph, setGraph] = useState<PrereqSubgraph | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const keyboardRoot = useRef<string | null>(null);
  const flow = useRef<ReactFlowInstance | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  // Wall-clock ms for the most recent /api/prereqs fetch, shown beside the legend.
  const [loadMs, setLoadMs] = useState<number | null>(null);

  // Follow the app's theme (ThemeToggle flips `.dark` on <html>) so React Flow's
  // canvas/controls/edges switch with it. Without this the canvas stays light.
  const [colorMode, setColorMode] = useState<ColorMode>("light");
  useEffect(() => {
    const el = document.documentElement;
    const sync = () => setColorMode(el.classList.contains("dark") ? "dark" : "light");
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    setLoadError(false);
    setLoadMs(null);
    if (!course || !campus) {
      setGraph(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const start = performance.now();
    const params = new URLSearchParams({ course, campus, direction, depth: String(depth) });
    const controller = new AbortController();
    fetch(`/api/prereqs?${params}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Prerequisite graph request returned ${response.status}`);
        return response.json();
      })
      .then((result: PrereqSubgraph) => {
        if (controller.signal.aborted) return;
        setGraph(result);
        setLoadMs(performance.now() - start);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        keyboardRoot.current = null;
        setGraph(null);
        setLoadError(true);
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
      });
    return () => controller.abort();
  }, [course, campus, direction, depth]);

  const campusOptions: ComboboxOption[] = useMemo(
    () => campuses.map((c) => ({ value: c, label: decodeBannerText(c) })),
    [campuses]
  );

  const { computedNodes, computedEdges } = useMemo(() => {
    if (!graph) return { computedNodes: [] as Node[], computedEdges: [] as Edge[] };
    const pos = new Map(layoutGraph(graph.nodes, graph.edges).map((p) => [p.id, p]));
    const root = graph.roots[0];
    const computedNodes: Node[] = graph.nodes.map((n: GraphNode) => ({
      id: n.id,
      type: "course",
      ariaRole: "button",
      position: { x: pos.get(n.id)?.x ?? 0, y: pos.get(n.id)?.y ?? 0 },
      data: {
        code: displayCode(n),
        title: n.title && decodeBannerText(n.title),
        offered: n.offered,
        isRoot: n.id === root,
      },
    }));

    // An edge is an OR-alternative when its (to, groupIndex) bucket holds more
    // than one distinct altIndex — i.e. several substitutable ways to satisfy it.
    const altCounts = new Map<string, Set<number>>();
    for (const e of graph.edges) {
      const key = `${e.to}|${e.groupIndex}`;
      (altCounts.get(key) ?? altCounts.set(key, new Set()).get(key)!).add(e.altIndex);
    }
    const names = new Map(graph.nodes.map((node) => [node.id, displayCode(node)]));
    const computedEdges: Edge[] = graph.edges.map((e: GraphEdge, i) => {
      const isOr = (altCounts.get(`${e.to}|${e.groupIndex}`)?.size ?? 0) > 1;
      const color = isOr ? (colorMode === "dark" ? OR_COLOR_DARK : OR_COLOR) : REQ_COLOR;
      const source = names.get(e.from) ?? e.from;
      const target = names.get(e.to) ?? e.to;
      const relationship = isOr
        ? `${target}, requirement ${e.groupIndex + 1}, alternative ${e.altIndex + 1}: ${source}`
        : `${target} requires ${source}`;
      return {
        id: `e${i}`,
        ariaLabel: relationship,
        source: e.from,
        target: e.to,
        type: "smoothstep",
        markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color },
        style: { stroke: color, strokeWidth: 1.5, strokeDasharray: isOr ? "5 4" : undefined },
      };
    });
    return { computedNodes, computedEdges };
  }, [graph, colorMode]);

  // Controlled node/edge state so nodes are draggable (the user can untangle a
  // dense graph). Re-synced whenever a new graph is computed.
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [moveAnnouncement, setMoveAnnouncement] = useState("");
  useEffect(() => {
    setNodes(computedNodes);
    setEdges(computedEdges);
    setMoveAnnouncement("");
  }, [computedNodes, computedEdges, setNodes, setEdges]);

  const onNodeClick = useCallback((_: unknown, node: Node) => setQ({ course: node.id }), [setQ]);

  // Remount (and thus re-fitView) whenever the underlying graph identity changes,
  // so a fresh query is framed correctly while drags persist within one graph.
  const graphKey = `${course}|${campus}|${direction}|${depth}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex w-56 flex-col gap-1">
          <Label htmlFor="prereq-course">Course</Label>
          <Combobox
            id="prereq-course"
            options={courses}
            value={course}
            onChange={(v) => setQ({ course: v })}
            placeholder="Select a course"
            searchPlaceholder="Search courses…"
          />
        </div>
        <div className="flex w-64 flex-col gap-1">
          <Label htmlFor="prereq-campus">Campus</Label>
          <Combobox
            id="prereq-campus"
            options={campusOptions}
            value={campus}
            onChange={(v) => setQ({ campus: v })}
            placeholder="Select a campus"
            searchPlaceholder="Search campuses…"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="prereq-direction">Direction</Label>
          <Select value={direction} onValueChange={(v) => setQ({ direction: v as Direction })}>
            <SelectTrigger id="prereq-direction" className="w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="both">Both</SelectItem>
              <SelectItem value="prereqs">Prerequisites ↓</SelectItem>
              <SelectItem value="unlocks">Unlocks ↑</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="prereq-depth">Depth</Label>
          <Select value={String(depth)} onValueChange={(v) => setQ({ depth: Number(v) })}>
            <SelectTrigger id="prereq-depth" className="w-[80px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <SelectItem key={n} value={String(n)}>{n}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div ref={canvas} className="prereq-canvas h-[620px] overflow-hidden rounded-md border" data-testid="prereq-canvas"
        onKeyDownCapture={(event) => {
          const target = event.target;
          const id = target instanceof HTMLElement && target.matches(".react-flow__node") ? target.dataset.id : null;
          if (!id) return;

          // F-10: Move only the focused node, without changing its selection or URL.
          const movement = NODE_MOVE_DIRECTIONS[event.key as keyof typeof NODE_MOVE_DIRECTIONS];
          if (movement && !event.altKey && !event.ctrlKey && !event.metaKey) {
            const focusedNode = nodes.find((node) => node.id === id);
            if (!focusedNode) return;
            event.preventDefault();
            event.stopPropagation();
            const step = event.shiftKey ? 50 : 10;
            const [dx, dy] = movement;
            const position = { x: focusedNode.position.x + dx * step, y: focusedNode.position.y + dy * step };
            setNodes((current) => current.map((node) => node.id === id ? { ...node, position } : node));
            const direction = event.key.slice("Arrow".length).toLowerCase();
            setMoveAnnouncement(`${focusedNode.data.code} moved ${direction} ${step} pixels. Position ${Math.round(position.x)}, ${Math.round(position.y)}.`);
            // Keep the focused node (and its focus ring) on screen: once it has
            // been re-drawn, pan the view by however far it left the canvas.
            requestAnimationFrame(() => {
              const frame = canvas.current?.getBoundingClientRect();
              const moved = canvas.current?.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
              const instance = flow.current;
              if (!frame || !moved || !instance) return;
              const margin = 12; // room for the 2px outline at its 3px offset
              const shiftX = Math.max(0, frame.left + margin - moved.left) - Math.max(0, moved.right - (frame.right - margin));
              const shiftY = Math.max(0, frame.top + margin - moved.top) - Math.max(0, moved.bottom - (frame.bottom - margin));
              if (shiftX === 0 && shiftY === 0) return;
              const view = instance.getViewport();
              instance.setViewport({ x: view.x + shiftX, y: view.y + shiftY, zoom: view.zoom });
            });
            return;
          }

          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          event.stopPropagation();
          if (id === course) return;
          keyboardRoot.current = id;
          document.getElementById("prereq-course")?.focus({ preventScroll: true });
          setQ({ course: id });
        }}
      >
        {/* F-12: Keep the live region mounted before the request can fail. */}
        <div role="alert" className={loadError ? "flex h-full items-center justify-center px-4 text-center text-sm" : "sr-only"}>
          {loadError && "Couldn't load the prerequisite graph. Try again later."}
        </div>
        {loading ? (
          <GraphSkeleton />
        ) : graph && graph.nodes.length > 0 ? (
          <ReactFlow
            key={graphKey}
            colorMode={colorMode}
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={nodeTypes}
            onNodeClick={onNodeClick}
            nodesConnectable={false}
            edgesFocusable={false}
            onInit={(instance) => { flow.current = instance; }}
            ariaLabelConfig={GRAPH_ARIA_LABELS}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.1}
            proOptions={{ hideAttribution: false }}
          >
            <FocusRoot onReady={() => {
              if (keyboardRoot.current !== course || graph.roots[0] !== course) return;
              const root = canvas.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(course)}"]`);
              if (!root || !nodes.find((node) => node.id === course)?.data.isRoot) return;
              if (document.activeElement?.id === "prereq-course") {
                root.focus();
                if (document.activeElement !== root) return;
              }
              keyboardRoot.current = null;
            }} />
            <Background />
            <Controls showInteractive={false} />
          </ReactFlow>
        ) : !loadError && (
          <div role="status" className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {course ? "No prerequisite data for this course." : "Select a course to explore its prerequisites."}
          </div>
        )}
      </div>

      <div role="status" className="sr-only" aria-atomic="true">{moveAnnouncement}</div>
      {!loading && computedEdges.length > 0 && (
        <details className="rounded-md border px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium">Relationships in this graph</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {computedEdges.map((edge) => <li key={edge.id}>{edge.ariaLabel}</li>)}
          </ul>
        </details>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-6 border-t-2" style={{ borderColor: REQ_COLOR }} />
          required (all needed)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-6 border-t-2 border-dashed" style={{ borderColor: colorMode === "dark" ? OR_COLOR_DARK : OR_COLOR }} />
          one of (alternatives)
        </span>
        <span>Edges point toward the course they unlock. Select a node to re-center. Drag or use the arrow keys to move a focused node. Hold Shift for larger steps.</span>
        {loadMs != null && !loading && (
          <span className="ml-auto tabular-nums" title="Time to fetch this graph">
            loaded in {Math.round(loadMs)} ms
          </span>
        )}
      </div>
    </div>
  );
}

export function PrereqApp(props: PrereqAppProps) {
  return (
    <NuqsAdapter>
      <PrereqExplorer {...props} />
    </NuqsAdapter>
  );
}
