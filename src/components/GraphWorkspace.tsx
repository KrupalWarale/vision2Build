import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  Eye,
  GitCompare,
  Pause,
  Play,
  Presentation,
  X,
  Zap,
} from 'lucide-react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  EDGE_RELATION_LABELS,
  NODE_TYPE_META,
  type ClarificationQuestion,
  type ImpactSimulation,
  type ProjectVersionSnapshot,
  type SpecEdge,
  type SpecNode,
  type ValidationIssue,
} from '../types';
import { getNeighborhood } from '../utils/graphEngine';
import {
  SWIMLANE_COLUMNS,
  buildPulseSteps,
  buildTourOrder,
  computeSnapshotDiff,
  computeSwimlanePositions,
  isUserVisibleSpec,
} from '../utils/specHelpers';
import { SpecNodeCard, type SpecFlowNodeData } from './SpecNodeCard';

const nodeTypes = {
  specNode: SpecNodeCard,
};

const SECURITY_RE = /\b(pci|security|auth|encrypt|privacy|gdpr|ccpa|compliance|rate.?limit|token)\b/i;

type QuickFilter = 'all' | 'ui' | 'fr' | 'nfr' | 'attention' | 'critical';

interface GraphWorkspaceProps {
  projectId: string;
  nodes: SpecNode[];
  edges: SpecEdge[];
  clarifications?: ClarificationQuestion[];
  validationIssues?: ValidationIssue[];
  projectVersions?: ProjectVersionSnapshot[];
  theme: 'dark' | 'light';
  selectedNodeId: string | null;
  activeSimulation: ImpactSimulation | null;
  fitTrigger: number;
  onSelectNode: (id: string | null) => void;
  onMoveNodes: (positions: Array<{ id: string; x: number; y: number }>) => void;
  onConnectNodes: (source: string, target: string) => void;
}

export function GraphWorkspace({
  projectId,
  nodes,
  edges,
  clarifications = [],
  validationIssues = [],
  projectVersions = [],
  theme,
  selectedNodeId,
  activeSimulation,
  fitTrigger,
  onSelectNode,
  onMoveNodes,
  onConnectNodes,
}: GraphWorkspaceProps) {
  const { fitView, setCenter } = useReactFlow();
  const isDark = theme === 'dark';

  // Presentation & view states
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [executiveView, setExecutiveView] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'free' | 'swimlanes'>('free');

  // Tour mode state
  const [tourActive, setTourActive] = useState(false);
  const [tourPlaying, setTourPlaying] = useState(true);
  const [tourIndex, setTourIndex] = useState(0);

  // Flow pulse state
  const [pulseRunning, setPulseRunning] = useState(false);
  const [pulseNodeIds, setPulseNodeIds] = useState<Set<string>>(new Set());
  const [pulseEdgeIds, setPulseEdgeIds] = useState<Set<string>>(new Set());
  const pulseTimersRef = useRef<number[]>([]);

  // Before/After snapshot compare state
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareVersionIdx, setCompareVersionIdx] = useState(0);

  const prevProjectRef = useRef<string>(projectId);
  const prevVersionsRef = useRef<Map<string, number> | null>(null);
  const [freshNodeIds, setFreshNodeIds] = useState<Set<string>>(new Set());

  // Reset transient presentation states when switching projects
  useEffect(() => {
    if (prevProjectRef.current !== projectId || prevVersionsRef.current === null) {
      prevProjectRef.current = projectId;
      prevVersionsRef.current = new Map(nodes.map((n) => [n.id, n.version]));
      setFreshNodeIds(new Set());
      setTourActive(false);
      setCompareOpen(false);
      setQuickFilter('all');
      setPulseRunning(false);
      setPulseNodeIds(new Set());
      setPulseEdgeIds(new Set());
      return;
    }

    const prev = prevVersionsRef.current;
    const changed: string[] = [];
    const nextMap = new Map<string, number>();

    for (const n of nodes) {
      nextMap.set(n.id, n.version);
      const oldVer = prev.get(n.id);
      if (oldVer === undefined || n.version > oldVer) {
        changed.push(n.id);
      }
    }
    prevVersionsRef.current = nextMap;

    if (changed.length > 0) {
      setFreshNodeIds((curr) => {
        const next = new Set(curr);
        for (const id of changed) next.add(id);
        return next;
      });
      const timer = window.setTimeout(() => {
        setFreshNodeIds((curr) => {
          const next = new Set(curr);
          for (const id of changed) next.delete(id);
          return next;
        });
      }, 5000);
      return () => window.clearTimeout(timer);
    }
  }, [nodes, projectId]);

  useEffect(() => {
    return () => {
      pulseTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fitView({ padding: 0.14, duration: 240 });
    }, 120);
    return () => clearTimeout(timer);
  }, [fitTrigger, fitView, nodes.length, layoutMode, executiveView]);

  const attentionMap = useMemo(() => {
    const map = new Map<string, string[]>();
    const add = (id: string, reason: string) => {
      const list = map.get(id) ?? [];
      if (!list.includes(reason)) list.push(reason);
      map.set(id, list);
    };
    for (const c of clarifications) {
      if (c.status === 'open') add(c.targetNodeId, 'Open clarification');
    }
    for (const v of validationIssues) {
      if (v.status === 'open') add(v.nodeId, `Validation: ${v.category.replace(/_/g, ' ')}`);
    }
    for (const n of nodes) {
      if (n.enrichmentStatus === 'outdated') add(n.id, 'Outdated enrichment');
      else if (n.enrichmentStatus === 'needs_verification') add(n.id, 'Enrichment needs verification');
    }
    return map;
  }, [clarifications, validationIssues, nodes]);

  // Apply Executive View + Quick Filter
  const displayedNodes = useMemo(() => {
    return nodes.filter((spec) => {
      if (executiveView) {
        if (spec.type === 'api' || spec.type === 'db_entity' || spec.type === 'test_case') {
          return false;
        }
        if (spec.type === 'component' && !isUserVisibleSpec(spec)) {
          return false;
        }
      }
      if (quickFilter === 'ui') return isUserVisibleSpec(spec);
      if (quickFilter === 'fr') return spec.type === 'functional_req';
      if (quickFilter === 'nfr') return spec.type === 'non_functional_req';
      if (quickFilter === 'attention') return (attentionMap.get(spec.id)?.length ?? 0) > 0;
      if (quickFilter === 'critical') return spec.priority === 'critical';
      return true;
    });
  }, [nodes, executiveView, quickFilter, attentionMap]);

  const displayedNodeIds = useMemo(() => new Set(displayedNodes.map((n) => n.id)), [displayedNodes]);

  const swimlanePositions = useMemo(() => {
    if (layoutMode !== 'swimlanes') return null;
    return computeSwimlanePositions(displayedNodes);
  }, [layoutMode, displayedNodes]);

  // Tour mode list & smooth camera zoom
  const tourNodes = useMemo(() => buildTourOrder(displayedNodes), [displayedNodes]);
  const currentTourNode = tourActive ? tourNodes[tourIndex] ?? null : null;

  useEffect(() => {
    if (!tourActive || !currentTourNode) return;
    const pos = swimlanePositions?.[currentTourNode.id] ?? currentTourNode.position;
    setCenter(pos.x + 126, pos.y + 52, { zoom: 1.12, duration: 550 });
  }, [tourActive, currentTourNode, swimlanePositions, setCenter]);

  useEffect(() => {
    if (!tourActive || !tourPlaying || tourNodes.length <= 1) return;
    const id = window.setInterval(() => {
      setTourIndex((i) => (i + 1) % tourNodes.length);
    }, 3000);
    return () => window.clearInterval(id);
  }, [tourActive, tourPlaying, tourNodes.length]);

  const startTour = () => {
    if (tourNodes.length === 0) return;
    setTourIndex(0);
    setTourPlaying(true);
    setTourActive(true);
  };

  // Flow pulse animation runner
  const runFlowPulse = () => {
    pulseTimersRef.current.forEach((t) => window.clearTimeout(t));
    pulseTimersRef.current = [];

    const startId =
      selectedNodeId && displayedNodeIds.has(selectedNodeId)
        ? selectedNodeId
        : displayedNodes.find((n) => n.type === 'client_statement')?.id ?? displayedNodes[0]?.id;
    if (!startId) return;

    const visibleEdges = edges.filter(
      (e) => displayedNodeIds.has(e.source) && displayedNodeIds.has(e.target),
    );
    const { nodeOrder, edgeIdsByStep } = buildPulseSteps(startId, visibleEdges);
    setPulseRunning(true);
    setPulseNodeIds(new Set([startId]));
    setPulseEdgeIds(new Set());

    edgeIdsByStep.forEach((stepEdges, stepIdx) => {
      if (stepIdx === 0) return;
      const t = window.setTimeout(() => {
        setPulseEdgeIds((prev) => new Set([...prev, ...stepEdges]));
        const reached = visibleEdges
          .filter((e) => stepEdges.includes(e.id))
          .map((e) => e.target);
        setPulseNodeIds((prev) => new Set([...prev, ...reached]));
      }, stepIdx * 700);
      pulseTimersRef.current.push(t);
    });

    const totalMs = Math.max(2200, edgeIdsByStep.length * 700 + 1800);
    const endTimer = window.setTimeout(() => {
      setPulseRunning(false);
      setPulseNodeIds(new Set());
      setPulseEdgeIds(new Set());
      if (nodeOrder.length === 1) {
        fitView({ padding: 0.2, duration: 240 });
      }
    }, totalMs);
    pulseTimersRef.current.push(endTimer);
  };

  // Snapshot compare diff
  const sortedVersions = useMemo(
    () => [...projectVersions].sort((a, b) => a.versionNumber - b.versionNumber),
    [projectVersions],
  );
  const activeSnapshot = sortedVersions[Math.min(compareVersionIdx, Math.max(0, sortedVersions.length - 1))];
  const snapshotDiff = useMemo(() => {
    if (!compareOpen || !activeSnapshot) return null;
    return computeSnapshotDiff(activeSnapshot.nodes, nodes);
  }, [compareOpen, activeSnapshot, nodes]);

  const neighborhood = useMemo(() => {
    const focusId = currentTourNode?.id ?? selectedNodeId;
    if (!focusId) return null;
    return getNeighborhood(focusId, edges);
  }, [currentTourNode?.id, selectedNodeId, edges]);

  const simMaps = useMemo(() => {
    if (!activeSimulation) return null;
    const impacted = new Map(activeSimulation.impacts.map((i) => [i.nodeId, i]));
    const simEdgePairs = new Set<string>();
    for (const imp of activeSimulation.impacts) {
      for (let i = 0; i < imp.dependencyPath.length - 1; i++) {
        simEdgePairs.add(`${imp.dependencyPath[i]}->${imp.dependencyPath[i + 1]}`);
      }
    }
    return {
      triggerId: activeSimulation.triggerNodeId,
      impacted,
      simEdgePairs,
    };
  }, [activeSimulation]);

  const flowNodes: Node[] = useMemo(
    () =>
      displayedNodes.map((spec) => {
        let highlightState: SpecFlowNodeData['highlightState'] = 'none';
        let simSeverity: string | undefined;
        const focusId = currentTourNode?.id ?? selectedNodeId;

        if (pulseRunning && pulseNodeIds.size > 0) {
          highlightState = pulseNodeIds.has(spec.id) ? 'none' : 'dimmed';
        } else if (simMaps) {
          if (spec.id === simMaps.triggerId) {
            highlightState = 'sim_trigger';
          } else if (simMaps.impacted.has(spec.id)) {
            const imp = simMaps.impacted.get(spec.id)!;
            simSeverity = imp.severity;
            highlightState = imp.decision === 'approved' ? 'sim_approved' : 'sim_impacted';
          } else if (focusId && spec.id !== focusId) {
            highlightState = 'dimmed';
          }
        } else if (focusId && neighborhood) {
          if (spec.id === focusId) {
            highlightState = 'none';
          } else if (neighborhood.incomingIds.has(spec.id)) {
            highlightState = 'incoming';
          } else if (neighborhood.outgoingIds.has(spec.id)) {
            highlightState = 'outgoing';
          } else {
            highlightState = 'dimmed';
          }
        }

        const isSecurityNfr =
          spec.type === 'non_functional_req' &&
          SECURITY_RE.test(`${spec.title} ${spec.description} ${spec.detailedContent}`);
        const isCriticalOrSecurity: SpecFlowNodeData['isCriticalOrSecurity'] = isSecurityNfr
          ? 'security'
          : spec.priority === 'critical'
            ? 'critical'
            : null;

        let diffBadge: 'added' | 'modified' | null = null;
        if (snapshotDiff) {
          if (snapshotDiff.added.has(spec.id)) diffBadge = 'added';
          else if (snapshotDiff.modified.has(spec.id)) diffBadge = 'modified';
        }

        return {
          id: spec.id,
          type: 'specNode',
          position: swimlanePositions?.[spec.id] ?? spec.position,
          selected: spec.id === focusId,
          data: {
            spec,
            isSelected: spec.id === focusId,
            highlightState,
            simSeverity,
            attentionReasons: attentionMap.get(spec.id) ?? [],
            isCriticalOrSecurity,
            isFresh: freshNodeIds.has(spec.id),
            pulseActive: pulseRunning && pulseNodeIds.has(spec.id),
            diffBadge,
          },
        };
      }),
    [
      displayedNodes,
      currentTourNode?.id,
      selectedNodeId,
      neighborhood,
      simMaps,
      attentionMap,
      freshNodeIds,
      pulseRunning,
      pulseNodeIds,
      snapshotDiff,
      swimlanePositions,
    ],
  );

  const flowEdges: Edge[] = useMemo(
    () =>
      edges
        .filter((e) => displayedNodeIds.has(e.source) && displayedNodeIds.has(e.target))
        .map((edge) => {
          const isPulseEdge = pulseRunning && pulseEdgeIds.has(edge.id);
          const isSimEdge = simMaps?.simEdgePairs.has(`${edge.source}->${edge.target}`);
          const isConnected = neighborhood?.connectedEdgeIds.has(edge.id);
          const focusId = currentTourNode?.id ?? selectedNodeId;
          const isOutgoing = focusId === edge.source;
          const sourceNode = displayedNodes.find((n) => n.id === edge.source);

          let stroke = sourceNode
            ? `${NODE_TYPE_META[sourceNode.type].color}${isDark ? '99' : 'b3'}`
            : isDark
              ? '#64748b'
              : '#94a3b8';
          let strokeWidth = 1.6;
          let opacity = 0.92;
          let animated = true;
          let strokeDasharray = edge.isInferred ? '2 5' : '5 5';
          let isActiveEdge = false;

          if (pulseRunning) {
            if (isPulseEdge) {
              stroke = sourceNode ? NODE_TYPE_META[sourceNode.type].color : '#3b82f6';
              strokeWidth = 3;
              opacity = 1;
              animated = true;
              strokeDasharray = '6 3';
              isActiveEdge = true;
            } else {
              opacity = 0.16;
              animated = false;
            }
          } else if (simMaps) {
            if (isSimEdge) {
              stroke = '#f59e0b';
              strokeWidth = 2.4;
              opacity = 1;
              animated = true;
              strokeDasharray = '6 4';
              isActiveEdge = true;
            } else {
              opacity = 0.18;
              animated = false;
            }
          } else if (focusId) {
            if (isConnected) {
              stroke = isOutgoing ? '#3b82f6' : '#06b6d4';
              strokeWidth = 2.2;
              opacity = 1;
              animated = true;
              strokeDasharray = '6 4';
              isActiveEdge = true;
            } else {
              opacity = 0.16;
              animated = false;
            }
          }

          return {
            id: edge.id,
            source: edge.source,
            target: edge.target,
            label: isConnected || isSimEdge || isPulseEdge ? EDGE_RELATION_LABELS[edge.label] : undefined,
            animated,
            className: isActiveEdge ? 'v2b-edge-active' : undefined,
            style: {
              stroke,
              strokeWidth,
              opacity,
              strokeDasharray,
            },
            markerEnd: {
              type: MarkerType.ArrowClosed,
              color: stroke,
              width: 14,
              height: 14,
            },
          };
        }),
    [
      edges,
      displayedNodes,
      displayedNodeIds,
      currentTourNode?.id,
      selectedNodeId,
      neighborhood,
      simMaps,
      pulseRunning,
      pulseEdgeIds,
      isDark,
    ],
  );

  const handleNodesChange = useCallback(
    (changes: Parameters<typeof Array.from>[0] | NodeChange[]) => {
      if (layoutMode === 'swimlanes') return;
      const list = Array.isArray(changes) ? changes : [];
      const moved = list
        .filter((c): c is NodeChange & { position: { x: number; y: number } } =>
          c.type === 'position' && 'position' in c && Boolean(c.position),
        )
        .map((c) => ({
          id: c.id,
          x: Math.round(c.position.x),
          y: Math.round(c.position.y),
        }));
      if (moved.length > 0) {
        onMoveNodes(moved);
      }
    },
    [onMoveNodes, layoutMode],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (connection.source && connection.target && connection.source !== connection.target) {
        onConnectNodes(connection.source, connection.target);
      }
    },
    [onConnectNodes],
  );

  const quickChips: Array<{ id: QuickFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'ui', label: 'UI' },
    { id: 'fr', label: 'FR' },
    { id: 'nfr', label: 'NFR' },
    { id: 'attention', label: 'Attention' },
    { id: 'critical', label: 'Critical' },
  ];

  return (
    <div
      className="flex h-full w-full flex-1 flex-col overflow-hidden bg-white dark:bg-[#0e0f12] transition-colors duration-200"
      data-testid="spec-graph-canvas"
    >
      {/* Compact docked presentation toolbar strip */}
      <div className="no-print flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#dce0e8] bg-white px-3 py-1.5 text-[11px] dark:border-[#22252d] dark:bg-[#121419]">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setLayoutMode((m) => (m === 'free' ? 'swimlanes' : 'free'))}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors ${
              layoutMode === 'swimlanes'
                ? 'bg-slate-900 text-white dark:bg-[#e8eaef] dark:text-[#111318]'
                : 'text-slate-600 hover:bg-slate-100 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26]'
            }`}
            title="Switch between Free Flow and architectural Swimlane columns"
          >
            <Columns3 className="h-3 w-3" />
            {layoutMode === 'swimlanes' ? 'Swimlanes' : 'Free Flow'}
          </button>

          <button
            type="button"
            onClick={() => setExecutiveView((v) => !v)}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors ${
              executiveView
                ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                : 'text-slate-600 hover:bg-slate-100 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26]'
            }`}
            title="Hide technical DB/API/Test nodes for non-technical stakeholders"
          >
            <Eye className="h-3 w-3" />
            Executive
          </button>

          <button
            type="button"
            onClick={runFlowPulse}
            disabled={displayedNodes.length === 0}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors disabled:opacity-40 ${
              pulseRunning
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26]'
            }`}
            title="Send a live glowing pulse along the dependency flow"
          >
            <Zap className="h-3 w-3" />
            {pulseRunning ? 'Pulsing…' : 'Flow Pulse'}
          </button>

          <button
            type="button"
            onClick={() => (tourActive ? setTourActive(false) : startTour())}
            disabled={tourNodes.length === 0}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors disabled:opacity-40 ${
              tourActive
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26]'
            }`}
            title="Auto-step presentation walkthrough from App Open to Tests"
          >
            <Presentation className="h-3 w-3" />
            Tour
          </button>

          {sortedVersions.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                setCompareOpen((o) => !o);
                setCompareVersionIdx(0);
              }}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors ${
                compareOpen
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26]'
              }`}
              title="Compare an earlier snapshot against the latest version"
            >
              <GitCompare className="h-3 w-3" />
              Compare
            </button>
          )}
        </div>

        {/* Swimlane column legend when active */}
        {layoutMode === 'swimlanes' && (
          <div className="hidden lg:flex items-center gap-2.5 text-[10px] text-slate-500 dark:text-slate-400">
            {SWIMLANE_COLUMNS.map((col) => (
              <span key={col.key} className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: col.accent }} />
                {col.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Docked Before vs After Snapshot Slider strip */}
      {compareOpen && activeSnapshot && snapshotDiff && (
        <div className="v2b-animate-in no-print flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-50/80 px-4 py-1.5 text-[11px] text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-center gap-2.5">
            <span className="font-semibold">
              v{activeSnapshot.versionNumber} → Latest
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, sortedVersions.length - 1)}
              value={compareVersionIdx}
              onChange={(e) => setCompareVersionIdx(Number(e.target.value))}
              className="h-1.5 w-32 accent-amber-500"
              aria-label="Snapshot version slider"
            />
            <span className="text-[10px] opacity-80 truncate max-w-[180px]">
              {activeSnapshot.label}
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-300">
              +{snapshotDiff.added.size} added
            </span>
            <span className="text-amber-700 dark:text-amber-300">
              ~{snapshotDiff.modified.size} modified
            </span>
            <span className="text-rose-700 dark:text-rose-300">
              -{snapshotDiff.removed.length} removed
            </span>
            <button
              type="button"
              onClick={() => setCompareOpen(false)}
              aria-label="Close snapshot compare"
              className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {/* Docked inline simulation bar */}
      {activeSimulation && (
        <div className="v2b-animate-in flex shrink-0 items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-200">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold shrink-0">
              {activeSimulation.mode === 'what_if' ? 'Test Simulation' : 'Impact Analysis'}
            </span>
            <span className="opacity-40" aria-hidden="true">·</span>
            <span className="truncate">
              {activeSimulation.triggerNodeId}: {activeSimulation.proposedChangeSummary}
            </span>
          </div>
          <span className="font-mono tabular-nums font-semibold text-rose-700 dark:text-rose-300 shrink-0">
            {activeSimulation.impacts.length} affected
          </span>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          className={theme}
          onNodesChange={handleNodesChange}
          onConnect={handleConnect}
          onNodeClick={(_evt, node) => onSelectNode(node.id)}
          onPaneClick={() => onSelectNode(null)}
          fitView
          fitViewOptions={{ padding: 0.14 }}
          minZoom={0.2}
          maxZoom={1.75}
          proOptions={{ hideAttribution: true }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={24}
            size={1.2}
            bgColor={isDark ? '#0e0f12' : '#ffffff'}
            color={isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.14)'}
          />
          <Controls position="bottom-left" showInteractive={false} />
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            nodeColor={(node) => {
              const d = node.data as unknown as SpecFlowNodeData | undefined;
              if (!d?.spec) return '#64748b';
              return NODE_TYPE_META[d.spec.type].color;
            }}
            maskColor={isDark ? 'rgba(14, 15, 18, 0.78)' : 'rgba(255, 255, 255, 0.72)'}
          />
        </ReactFlow>

        {/* Bottom-left compact vertical legend */}
        <div
          className="no-print pointer-events-none absolute bottom-3 left-14 z-10 flex flex-col gap-1 text-[10px] leading-tight text-slate-600 dark:text-slate-400 select-none"
          aria-label="Node color legend"
        >
          <span className="flex items-center gap-1.5 font-medium text-blue-700 dark:text-blue-300">
            <span className="h-2.5 w-2.5 rounded-sm border-2 border-blue-500 dark:border-blue-400" />
            FR · Full border
          </span>
          <span className="flex items-center gap-1.5 font-medium text-fuchsia-700 dark:text-fuchsia-300">
            <span className="h-2.5 w-2.5 rounded-sm border-2 border-fuchsia-500 dark:border-fuchsia-400" />
            NFR · Full border
          </span>
          <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <span className="v2b-glow-dot h-2 w-2 rounded-full bg-indigo-500 shadow-[0_0_6px_#6366f1]" />
            Inside glow = User sees in UI
          </span>
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            Border glow size = Sim &gt; Updated &gt; Attention &gt; Dep &gt; Critical
          </span>
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Approved ·
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Disapproved ·
            <span className="inline-flex h-2.5 w-2.5 items-center justify-center rounded-full bg-amber-500/25 text-amber-500">
              <Clock className="h-2 w-2" />
            </span>
            Pending
          </span>
          <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-500">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Rule ·
            <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
            API ·
            <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
            DB ·
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
            Test
          </span>
        </div>

        {/* Bottom-right Quick Filter chips, left of the MiniMap */}
        <div
          className="no-print absolute bottom-[15px] right-[228px] z-10 flex items-center gap-1"
          role="group"
          aria-label="Quick filters"
        >
          {quickChips.map((chip) => {
            const active = quickFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setQuickFilter(chip.id)}
                className={`rounded px-2 py-1 text-[10px] font-medium transition-colors ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-[#e8eaef] dark:text-[#111318]'
                    : 'border border-slate-300/70 bg-white/85 text-slate-600 hover:text-slate-950 dark:border-[#2c3140] dark:bg-[#161920]/90 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Docked Presentation / Tour Mode caption bar */}
      {tourActive && currentTourNode && (
        <div className="v2b-animate-in no-print flex shrink-0 items-center justify-between gap-3 border-t border-emerald-300 bg-white px-4 py-2 text-xs dark:border-emerald-500/30 dark:bg-[#121419]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0 tabular-nums">
              {tourIndex + 1}/{tourNodes.length}
            </span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white shrink-0">
              {currentTourNode.id}
            </span>
            <span className="font-medium text-slate-800 dark:text-slate-200 shrink-0">
              {currentTourNode.title}
            </span>
            <span className="hidden md:inline text-slate-400">·</span>
            <span className="hidden md:inline truncate text-slate-600 dark:text-slate-400">
              {currentTourNode.description}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setTourIndex((i) => (i - 1 + tourNodes.length) % tourNodes.length)}
              aria-label="Previous tour node"
              className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#1c1f26]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setTourPlaying((p) => !p)}
              aria-label={tourPlaying ? 'Pause tour' : 'Play tour'}
              className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#1c1f26]"
            >
              {tourPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setTourIndex((i) => (i + 1) % tourNodes.length)}
              aria-label="Next tour node"
              className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#1c1f26]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setTourActive(false)}
              aria-label="Exit tour mode"
              className="ml-1 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-[#1c1f26]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
