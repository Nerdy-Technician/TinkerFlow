"use client";

import "@xyflow/react/style.css";
import { Background, BackgroundVariant, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps, type ReactFlowInstance } from "@xyflow/react";
import { useMemo, useState } from "react";
import type { EdgeDraft } from "@/lib/workflows/types";
import { AppMark } from "./app-mark";
import { Icon, type IconName } from "./ui";

export type CanvasStep = {
  key: string;
  label: string;
  detail?: string;
  iconSrc?: string | null;
  appName?: string;
  mark?: IconName;
  markTone?: string;
  x: number;
  y: number;
};

export type FitOptions = { padding?: number; maxZoom?: number; duration?: number };

export type CanvasSelection = { kind: "none" } | { kind: "trigger" } | { kind: "step"; index: number } | { kind: "edge"; index: number };

// What the left panel puts on the drag, read back when it lands on the canvas.
export const dragType = "application/x-tinkerflow-step";
export type DragPayload = { kind: "action"; operationId: string } | { kind: "builtin"; builtin: string };

type TileData = {
  label: string;
  detail?: string;
  iconSrc?: string | null;
  appName?: string;
  mark?: IconName;
  markTone?: string;
  triggerIcon?: IconName;
  isTrigger: boolean;
  selected: boolean;
  status?: string;
  onDuplicate?: () => void;
  onRemove?: () => void;
  // React Flow doesn't report clicks on nodes that can't be dragged, so read-only tiles select themselves.
  onPick?: () => void;
};

type TileNode = Node<TileData, "tile">;

const outcomeColor: Record<EdgeDraft["on"], string> = { success: "var(--ok)", failure: "var(--bad)", always: "var(--muted)" };
const statusColor: Record<string, string> = { succeeded: "var(--ok)", failed: "var(--bad)", waiting: "var(--warn)", running: "var(--ember)" };

export function FlowCanvas({
  trigger,
  steps,
  edges,
  selection,
  statuses,
  readOnly = false,
  onSelect,
  onMove,
  onConnect,
  onDuplicate,
  onRemove,
  onDrop,
  onReady,
}: {
  trigger: { label: string; icon: IconName };
  steps: CanvasStep[];
  edges: EdgeDraft[];
  selection: CanvasSelection;
  statuses?: Map<string, string>;
  readOnly?: boolean;
  onSelect: (selection: CanvasSelection) => void;
  onMove: (index: number, x: number, y: number) => void;
  onConnect: (from: string, to: string) => void;
  onDuplicate: (index: number) => void;
  onRemove: (index: number) => void;
  onDrop: (payload: DragPayload, position: { x: number; y: number }) => void;
  onReady?: (controls: { fitView: (options?: FitOptions) => void }) => void;
}) {
  const [instance, setInstance] = useState<ReactFlowInstance<TileNode> | null>(null);
  const nodeId = (key: string) => (key === "trigger" ? "trigger" : `step:${key}`);

  const derived = useMemo<TileNode[]>(
    () => [
      {
        id: "trigger",
        type: "tile",
        position: { x: 0, y: 0 },
        draggable: false,
        data: { label: trigger.label, triggerIcon: trigger.icon, isTrigger: true, selected: selection.kind === "trigger", status: statuses ? "succeeded" : undefined, onPick: () => onSelect({ kind: "trigger" }) },
      },
      ...steps.map((step, index) => {
        const selected = selection.kind === "step" && selection.index === index;
        return {
          id: nodeId(step.key),
          type: "tile" as const,
          position: { x: step.x, y: step.y },
          data: {
            label: step.label,
            detail: step.detail,
            iconSrc: step.iconSrc,
            appName: step.appName,
            mark: step.mark,
            markTone: step.markTone,
            isTrigger: false,
            selected,
            status: statuses ? (statuses.get(step.key) ?? "skipped") : undefined,
            onDuplicate: selected && !readOnly ? () => onDuplicate(index) : undefined,
            onRemove: selected && !readOnly ? () => onRemove(index) : undefined,
            onPick: readOnly ? () => onSelect({ kind: "step", index }) : undefined,
          },
        };
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [steps, selection, statuses, trigger.label, trigger.icon, readOnly],
  );
  const [nodes, setNodes] = useState<TileNode[]>(derived);
  const [synced, setSynced] = useState(derived);
  if (synced !== derived) {
    setSynced(derived);
    setNodes(derived);
  }

  const flowEdges: Edge[] = edges.map((edge, index) => {
    const selected = selection.kind === "edge" && selection.index === index;
    const color = selected ? "var(--ember)" : outcomeColor[edge.on];
    const label = [edge.from === "trigger" || edge.on === "success" ? null : edge.on === "failure" ? "on fail" : "either", edge.port || null, edge.condition?.left?.trim() ? "if" : null].filter(Boolean).join(" · ");
    return {
      id: `${edge.from}>${edge.to}>${edge.on}>${edge.port ?? ""}`,
      source: nodeId(edge.from),
      target: nodeId(edge.to),
      type: "default",
      label: label || undefined,
      animated: selected,
      style: { stroke: color, strokeWidth: selected ? 2 : 1.25, opacity: statuses ? 0.6 : 1 },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 12, height: 12 },
      labelStyle: { fill: color, fontSize: 10, fontFamily: "var(--font-mono)" },
      labelBgPadding: [4, 2] as [number, number],
      labelBgStyle: { fill: "var(--bg)" },
    };
  });

  return (
    <ReactFlow<TileNode>
      nodes={nodes}
      edges={flowEdges}
      nodeTypes={nodeTypes}
      onInit={(flow) => {
        setInstance(flow);
        onReady?.({ fitView: (options) => void flow.fitView(options) });
      }}
      onNodesChange={(changes) => setNodes((current) => changes.applyTo(current))}
      nodesDraggable={!readOnly}
      nodesConnectable={!readOnly}
      onNodeDragStop={(_event, node) => {
        if (readOnly) return;
        const index = steps.findIndex((step) => nodeId(step.key) === node.id);
        if (index >= 0) onMove(index, node.position.x, node.position.y);
      }}
      onNodeClick={(_event, node) => {
        if (node.id === "trigger") onSelect({ kind: "trigger" });
        else onSelect({ kind: "step", index: steps.findIndex((step) => nodeId(step.key) === node.id) });
      }}
      onEdgeClick={(_event, edge) => {
        const index = flowEdges.findIndex((item) => item.id === edge.id);
        if (index >= 0) onSelect({ kind: "edge", index });
      }}
      onPaneClick={(event) => {
        // With dragging off, a click on a tile also reaches the pane; that one isn't a click on empty space.
        if ((event.target as Element | null)?.closest(".react-flow__node")) return;
        onSelect({ kind: "none" });
      }}
      onConnect={(connection) => {
        if (!connection.source || !connection.target || connection.target === "trigger") return;
        const from = connection.source === "trigger" ? "trigger" : connection.source.replace(/^step:/, "");
        onConnect(from, connection.target.replace(/^step:/, ""));
      }}
      onDragOver={(event) => {
        if (readOnly || !event.dataTransfer.types.includes(dragType)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(event) => {
        const raw = event.dataTransfer.getData(dragType);
        if (readOnly || !raw || !instance) return;
        event.preventDefault();
        const position = instance.screenToFlowPosition({ x: event.clientX - 22, y: event.clientY - 22 });
        let payload: unknown;
        try {
          payload = JSON.parse(raw);
        } catch {
          return;
        }
        if (isDragPayload(payload)) onDrop(payload, position);
      }}
      deleteKeyCode={null}
      fitView
      fitViewOptions={{ maxZoom: 1.2, padding: 0.35 }}
      minZoom={0.3}
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} gap={18} size={1} />
    </ReactFlow>
  );
}

const handleClass = "!h-2 !w-2 !min-h-0 !min-w-0 !rounded-full !border !border-surface !bg-line-strong hover:!bg-ember";

function TileNodeView({ data }: NodeProps<TileNode>) {
  const ring = data.status && data.status !== "skipped" ? statusColor[data.status] : undefined;
  const border = data.selected ? "border-ember ring-4 ring-ember/20" : ring ? "" : "border-line-strong group-hover:border-muted";
  const dim = data.status === "skipped" ? "opacity-40" : "";
  return (
    <div className={`group relative flex w-11 flex-col items-center ${dim}`} onClick={data.onPick}>
      {data.onDuplicate || data.onRemove ? (
        <div className="nodrag absolute top-0 -left-7 grid gap-0.5">
          {data.onDuplicate ? (
            <button type="button" title="Duplicate" onClick={(event) => { event.stopPropagation(); data.onDuplicate?.(); }} className="flex h-5 w-5 items-center justify-center rounded bg-surface text-muted shadow-sm hover:text-ink">
              <Icon name="copy" className="h-3 w-3" />
            </button>
          ) : null}
          {data.onRemove ? (
            <button type="button" title="Delete" onClick={(event) => { event.stopPropagation(); data.onRemove?.(); }} className="flex h-5 w-5 items-center justify-center rounded bg-surface text-muted shadow-sm hover:text-bad">
              <Icon name="trash" className="h-3 w-3" />
            </button>
          ) : null}
        </div>
      ) : null}
      {data.isTrigger ? null : <Handle type="target" position={Position.Left} className={handleClass} style={{ top: 22 }} />}
      <div
        className={`flex h-11 w-11 items-center justify-center border-2 bg-surface shadow-sm transition-colors ${data.isTrigger ? "rounded-full" : "rounded-lg"} ${border}`}
        style={{
          ...(ring && !data.selected ? { borderColor: ring } : {}),
          ...(data.markTone && !data.isTrigger ? { background: `color-mix(in srgb, ${data.markTone} 22%, var(--surface))`, color: data.markTone } : {}),
        }}
      >
        {data.isTrigger ? (
          <Icon name={data.triggerIcon ?? "bolt"} className="h-4.5 w-4.5 text-ember" />
        ) : data.mark ? (
          <Icon name={data.mark} className="h-5 w-5" />
        ) : (
          <AppMark src={data.iconSrc} name={data.appName ?? data.label} className="h-7 w-7 !border-0 !p-0" />
        )}
      </div>
      <span className={`pointer-events-none absolute top-[50px] grid w-40 justify-items-center gap-0.5 text-center text-[11px] leading-tight [overflow-wrap:anywhere] ${data.selected ? "text-ink" : "text-muted"}`}>
        <span className={data.selected ? "font-medium" : ""}>{data.label}</span>
        {data.detail && data.detail !== data.label ? <span className="text-[10px] text-muted">{data.detail}</span> : null}
      </span>
      <Handle type="source" position={Position.Right} className={handleClass} style={{ top: 22 }} />
    </div>
  );
}

const nodeTypes = { tile: TileNodeView };

function isDragPayload(value: unknown): value is DragPayload {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (item.kind === "action" && typeof item.operationId === "string") || (item.kind === "builtin" && typeof item.builtin === "string");
}
