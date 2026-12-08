"use client";

import "@xyflow/react/style.css";
import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { useMemo, useState } from "react";
import type { EdgeDraft } from "@/lib/workflows/types";
import { AppMark } from "./app-mark";
import { Icon, MethodBadge, type IconName } from "./ui";

export type CanvasStep = {
  key: string;
  kicker: string;
  title: string;
  detail: string;
  iconSrc?: string | null;
  mark?: IconName;
  markTone?: string;
  x: number;
  y: number;
};

export type CanvasSelection = { kind: "trigger" } | { kind: "step"; index: number } | { kind: "edge"; index: number };

type CardData = {
  kicker: string;
  title: string;
  detail: string;
  iconSrc?: string | null;
  mark?: IconName;
  markTone?: string;
  triggerIcon?: IconName;
  start: boolean;
  selected: boolean;
  isTrigger: boolean;
};

type CardNode = Node<CardData, "card">;

const outcomeColor: Record<EdgeDraft["on"], string> = { success: "var(--ok)", failure: "var(--bad)", always: "var(--muted)" };

export function FlowCanvas({
  trigger,
  steps,
  edges,
  selection,
  onSelect,
  onMove,
  onConnect,
}: {
  trigger: { title: string; detail: string; icon: IconName };
  steps: CanvasStep[];
  edges: EdgeDraft[];
  selection: CanvasSelection;
  onSelect: (selection: CanvasSelection) => void;
  onMove: (index: number, x: number, y: number) => void;
  onConnect: (from: string, to: string) => void;
}) {
  const nodeId = (key: string) => (key === "trigger" ? "trigger" : `step:${key}`);
  const startKeys = new Set(edges.filter((edge) => edge.from === "trigger").map((edge) => edge.to));

  const derived = useMemo<CardNode[]>(
    () => [
      {
        id: "trigger",
        type: "card",
        position: { x: 0, y: 0 },
        draggable: false,
        data: {
          kicker: "Trigger",
          title: trigger.title,
          detail: trigger.detail,
          triggerIcon: trigger.icon,
          start: false,
          selected: selection.kind === "trigger",
          isTrigger: true,
        },
      },
      ...steps.map((step, index) => ({
        id: nodeId(step.key),
        type: "card" as const,
        position: { x: step.x, y: step.y },
        data: {
          kicker: step.kicker,
          title: step.title,
          detail: step.detail,
          iconSrc: step.iconSrc,
          mark: step.mark,
          markTone: step.markTone,
          start: startKeys.has(step.key),
          selected: selection.kind === "step" && selection.index === index,
          isTrigger: false,
        },
      })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [steps, edges, selection, trigger.title, trigger.detail, trigger.icon],
  );
  const [nodes, setNodes] = useState<CardNode[]>(derived);
  const [synced, setSynced] = useState(derived);
  if (synced !== derived) {
    setSynced(derived);
    setNodes(derived);
  }

  const flowEdges: Edge[] = edges.map((edge, index) => {
    const color = outcomeColor[edge.on];
    const selected = selection.kind === "edge" && selection.index === index;
    const label = [edge.from === "trigger" ? null : edge.on, edge.condition?.left?.trim() ? "if" : null].filter(Boolean).join(" · ");
    return {
      id: `${edge.from}>${edge.to}>${edge.on}`,
      source: nodeId(edge.from),
      target: nodeId(edge.to),
      type: "default",
      label: label || undefined,
      animated: selected,
      style: { stroke: selected ? "var(--ember)" : color, strokeWidth: selected ? 2 : 1.5 },
      markerEnd: { type: MarkerType.ArrowClosed, color: selected ? "var(--ember)" : color, width: 16, height: 16 },
      labelStyle: { fill: color, fontSize: 10.5, fontFamily: "var(--font-mono)" },
      labelBgPadding: [5, 3] as [number, number],
      labelBgStyle: { fill: "var(--surface)", stroke: "var(--line)" },
    };
  });

  return (
    <ReactFlow<CardNode>
      nodes={nodes}
      edges={flowEdges}
      nodeTypes={nodeTypes}
      onNodesChange={(changes) => setNodes((current) => changes.applyTo(current))}
      onNodeDragStop={(_event, node) => {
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
      onConnect={(connection) => {
        if (!connection.source || !connection.target || connection.target === "trigger") return;
        const from = connection.source === "trigger" ? "trigger" : connection.source.replace(/^step:/, "");
        onConnect(from, connection.target.replace(/^step:/, ""));
      }}
      deleteKeyCode={null}
      fitView
      fitViewOptions={{ maxZoom: 1, padding: 0.3 }}
    >
      <Background variant={BackgroundVariant.Dots} gap={16} size={1} />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}

const handleClass = "!h-3 !w-3 !rounded-full !border-2 !border-surface !bg-ember";

function CardNodeView({ data }: NodeProps<CardNode>) {
  const edge = data.selected ? "border-ember ring-4 ring-ember/15" : "border-line-strong hover:border-muted";
  return (
    <div className={`relative flex w-[232px] items-center gap-2.5 rounded-lg border bg-surface py-2 pr-3 pl-3.5 text-left shadow-[0_1px_2px_rgb(0_0_0/0.08),0_8px_24px_rgb(0_0_0/0.04)] ${edge}`}>
      <span className="absolute top-2 bottom-2 left-0 w-1 rounded-r" style={{ background: data.markTone ?? (data.isTrigger ? "var(--ember)" : "color-mix(in srgb, var(--ink) 70%, transparent)") }} />
      {data.isTrigger ? null : <Handle type="target" position={Position.Left} className={handleClass} />}
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-sunken"
        style={data.markTone ? { background: `color-mix(in srgb, ${data.markTone} 18%, transparent)`, color: data.markTone } : undefined}
      >
        {data.isTrigger ? <Icon name={data.triggerIcon ?? "bolt"} className="h-4 w-4 text-ember" /> : data.mark ? <Icon name={data.mark} className="h-4 w-4" /> : <AppMark src={data.iconSrc} name={data.detail} className="h-6 w-6 !border-0 !p-0" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-medium">{data.title}</span>
          {data.start ? <span className="eyebrow !text-ok">Start</span> : null}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-muted">
          {data.isTrigger || data.mark ? data.kicker : <MethodBadge method={data.kicker} />}
          <span className="truncate">{data.detail}</span>
        </span>
      </span>
      <Handle type="source" position={Position.Right} className={handleClass} />
    </div>
  );
}

const nodeTypes = { card: CardNodeView };
