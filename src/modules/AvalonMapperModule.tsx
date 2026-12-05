import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Link2, Navigation, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { TIERS } from '../data/albionData';
import {
  PortalSize,
  RoadEdge,
  RoadGraph,
  RoadNode,
  RoadZoneType,
  Tier,
} from '../types/albion';
import {
  decodeMapFromHash,
  encodeMapToHash,
  findShortestSafePath,
  formatCountdownHMS,
} from '../utils/albionMath';

const ZONE_TYPES: RoadZoneType[] = [
  'Royal City',
  'Outlands Black Zone',
  'Roads Green Chest',
  'Roads Blue Chest',
  'Roads Gold Chest',
  'Roads Hideout Zone',
];

const ZONE_COLORS: Record<RoadZoneType, { fill: string; stroke: string; badge: string }> = {
  'Royal City': { fill: '#10b981', stroke: '#34d399', badge: 'text-emerald-400' },
  'Outlands Black Zone': { fill: '#475569', stroke: '#94a3b8', badge: 'text-slate-300' },
  'Roads Green Chest': { fill: '#22c55e', stroke: '#4ade80', badge: 'text-green-400' },
  'Roads Blue Chest': { fill: '#3b82f6', stroke: '#60a5fa', badge: 'text-sky-400' },
  'Roads Gold Chest': { fill: '#f59e0b', stroke: '#fbbf24', badge: 'text-amber-400' },
  'Roads Hideout Zone': { fill: '#a855f7', stroke: '#c084fc', badge: 'text-purple-400' },
};

function createDefaultRoadGraph(): RoadGraph {
  const now = Date.now();
  return {
    nodes: [
      { id: 'royal-fs', name: 'Fort Sterling', zoneType: 'Royal City', tier: 4, x: 90, y: 180 },
      { id: 'road-1', name: 'Conel-Osum', zoneType: 'Roads Blue Chest', tier: 6, x: 260, y: 110 },
      { id: 'road-2', name: 'Cebos-Osum', zoneType: 'Roads Green Chest', tier: 4, x: 270, y: 275 },
      { id: 'road-3', name: 'Setent-Alem', zoneType: 'Roads Gold Chest', tier: 8, x: 460, y: 180 },
      { id: 'road-ho', name: 'Fieos-Ai', zoneType: 'Roads Hideout Zone', tier: 7, x: 640, y: 115 },
      { id: 'bz-1', name: 'Sunfang Wasteland', zoneType: 'Outlands Black Zone', tier: 7, x: 645, y: 270 },
    ],
    edges: [
      {
        id: 'e1',
        fromId: 'royal-fs',
        toId: 'road-1',
        portalSize: '7-man',
        chargesRemaining: 6,
        expiresAt: now + 3 * 3600 * 1000 + 22 * 60 * 1000,
      },
      {
        id: 'e2',
        fromId: 'royal-fs',
        toId: 'road-2',
        portalSize: '2-man',
        chargesRemaining: 2,
        expiresAt: now + 18 * 60 * 1000, // < 30m warning
      },
      {
        id: 'e3',
        fromId: 'road-1',
        toId: 'road-3',
        portalSize: '7-man',
        chargesRemaining: 5,
        expiresAt: now + 2 * 3600 * 1000 + 45 * 60 * 1000,
      },
      {
        id: 'e4',
        fromId: 'road-2',
        toId: 'road-3',
        portalSize: '20-man',
        chargesRemaining: 17,
        expiresAt: now + 5 * 3600 * 1000 + 10 * 60 * 1000,
      },
      {
        id: 'e5',
        fromId: 'road-3',
        toId: 'road-ho',
        portalSize: '20-man',
        chargesRemaining: 19,
        expiresAt: now + 4 * 3600 * 1000 + 15 * 60 * 1000,
      },
      {
        id: 'e6',
        fromId: 'road-3',
        toId: 'bz-1',
        portalSize: '7-man',
        chargesRemaining: 4,
        expiresAt: now + 52 * 60 * 1000,
      },
    ],
  };
}

export const AvalonMapperModule: React.FC = () => {
  const [graph, setGraph] = useState<RoadGraph>(() => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#map=')) {
      const decoded = decodeMapFromHash(window.location.hash);
      if (decoded && decoded.nodes.length > 0) {
        return decoded;
      }
    }
    return createDefaultRoadGraph();
  });

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copiedLink, setCopiedLink] = useState(false);

  // Add Node form
  const [newNodeName, setNewNodeName] = useState('');
  const [newZoneType, setNewZoneType] = useState<RoadZoneType>('Roads Blue Chest');
  const [newNodeTier, setNewNodeTier] = useState<Tier>(6);

  // Add Portal form
  const [fromId, setFromId] = useState<string>(graph.nodes[0]?.id ?? '');
  const [toId, setToId] = useState<string>(graph.nodes[1]?.id ?? '');
  const [portalSize, setPortalSize] = useState<PortalSize>('7-man');
  const [charges, setCharges] = useState<number>(7);
  const [ttlHours, setTtlHours] = useState<number>(3);
  const [ttlMins, setTtlMins] = useState<number>(30);

  // Pathfinding state
  const [currentStartId, setCurrentStartId] = useState<string>('road-ho');
  const [targetDestination, setTargetDestination] = useState<string>('NEAREST_ROYAL');

  // Tick every second for real-time countdown timers
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Load shared hash if hash changes externally
  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash.startsWith('#map=')) {
        const decoded = decodeMapFromHash(window.location.hash);
        if (decoded && decoded.nodes.length > 0) {
          setGraph(decoded);
        }
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const shortestPath = useMemo(() => {
    return findShortestSafePath(graph, currentStartId, targetDestination, nowMs);
  }, [graph, currentStartId, targetDestination, nowMs]);

  const handleAddNode = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newNodeName.trim();
    if (!trimmed) return;
    const id = `node-${Date.now().toString(36)}`;
    // Place nicely within 760x360 SVG canvas
    const idx = graph.nodes.length;
    const x = 110 + ((idx * 137) % 580);
    const y = 75 + ((idx * 97) % 230);
    const nextNode: RoadNode = {
      id,
      name: trimmed,
      zoneType: newZoneType,
      tier: newNodeTier,
      x,
      y,
    };
    setGraph((prev) => ({
      ...prev,
      nodes: [...prev.nodes, nextNode],
    }));
    setNewNodeName('');
    setToId(id);
  };

  const handleDeleteNode = (nodeId: string) => {
    setGraph((prev) => ({
      nodes: prev.nodes.filter((n) => n.id !== nodeId),
      edges: prev.edges.filter((e) => e.fromId !== nodeId && e.toId !== nodeId),
    }));
  };

  const handleAddEdge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromId || !toId || fromId === toId) return;
    const ttlMs = (Math.max(0, ttlHours) * 3600 + Math.max(0, ttlMins) * 60) * 1000;
    const newEdge: RoadEdge = {
      id: `edge-${Date.now().toString(36)}`,
      fromId,
      toId,
      portalSize,
      chargesRemaining: Math.max(1, charges),
      expiresAt: Date.now() + Math.max(60_000, ttlMs),
    };
    setGraph((prev) => ({
      ...prev,
      edges: [...prev.edges, newEdge],
    }));
  };

  const handleDeleteEdge = (edgeId: string) => {
    setGraph((prev) => ({
      ...prev,
      edges: prev.edges.filter((e) => e.id !== edgeId),
    }));
  };

  const handleCopyShareLink = async () => {
    const hash = encodeMapToHash(graph);
    window.history.replaceState(null, '', hash);
    const fullUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(fullUrl);
    } catch {
      // Clipboard fallback silently handled while hash updates URL
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleResetDemo = () => {
    const fresh = createDefaultRoadGraph();
    setGraph(fresh);
    setCurrentStartId('road-ho');
    setTargetDestination('NEAREST_ROYAL');
    window.history.replaceState(null, '', window.location.pathname);
  };

  const nodeById = useMemo(() => {
    const map = new Map<string, RoadNode>();
    graph.nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [graph.nodes]);

  const highlightedNodeSet = useMemo(() => new Set(shortestPath.nodeIds), [shortestPath]);
  const highlightedEdgeSet = useMemo(() => new Set(shortestPath.edgeIds), [shortestPath]);

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Pathfinding + Share Link */}
      <div className="bg-[#161b22] border border-[#21262d] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Navigation className="w-4 h-4 text-emerald-400" />
            <label htmlFor="roads-start-node" className="text-xs font-medium text-slate-300">
              Current Zone
            </label>
            <select
              id="roads-start-node"
              value={currentStartId}
              onChange={(e) => setCurrentStartId(e.target.value)}
              className="bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
            >
              {graph.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} (T{n.tier})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="roads-target-node" className="text-xs font-medium text-slate-300">
              Destination
            </label>
            <select
              id="roads-target-node"
              value={targetDestination}
              onChange={(e) => setTargetDestination(e.target.value)}
              className="bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
            >
              <option value="NEAREST_ROYAL">Nearest Royal City</option>
              {graph.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.zoneType})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleResetDemo}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#21262d] bg-[#0f1117] hover:bg-[#21262d] text-xs font-medium text-slate-300 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Map</span>
          </button>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Link Copied to Clipboard' : 'Copy Shareable Map Link'}</span>
          </button>
        </div>
      </div>

      {/* Interactive SVG Graph + Shortest Path Result */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-8 bg-[#161b22] border border-[#21262d] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-100">
                Roads Portal Topology
              </h2>
              <p className="text-xs text-slate-400">
                Click any zone node to set it as Current Zone · Shortest safe route highlighted in emerald
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-300">
              {shortestPath.found ? (
                <span className="text-emerald-400 font-semibold">
                  Safe Route: {shortestPath.hops} {shortestPath.hops === 1 ? 'hop' : 'hops'} (
                  {shortestPath.nodeIds.map((id) => nodeById.get(id)?.name ?? id).join(' → ')})
                </span>
              ) : (
                <span className="text-amber-400 font-semibold">
                  No active non-expired route found
                </span>
              )}
            </div>
          </div>

          <div className="bg-[#0f1117] border border-[#21262d] rounded-lg overflow-hidden">
            <svg
              viewBox="0 0 760 360"
              className="w-full h-[340px] select-none"
              role="img"
              aria-label="Roads of Avalon portal network graph"
            >
              {/* Subtle grid lines */}
              <defs>
                <pattern id="avalonGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path
                    d="M 40 0 L 0 0 0 40"
                    fill="none"
                    stroke="#21262d"
                    strokeWidth="0.6"
                  />
                </pattern>
              </defs>
              <rect width="760" height="360" fill="url(#avalonGrid)" />

              {/* Edges */}
              {graph.edges.map((edge) => {
                const a = nodeById.get(edge.fromId);
                const b = nodeById.get(edge.toId);
                if (!a || !b) return null;

                const msLeft = edge.expiresAt - nowMs;
                const isExpired = msLeft <= 0 || edge.chargesRemaining <= 0;
                const isWarning = msLeft > 0 && msLeft < 30 * 60 * 1000;
                const isRoute = highlightedEdgeSet.has(edge.id);

                const stroke = isExpired
                  ? '#ef4444'
                  : isRoute
                    ? '#10b981'
                    : isWarning
                      ? '#f59e0b'
                      : '#475569';

                const midX = (a.x + b.x) / 2;
                const midY = (a.y + b.y) / 2;

                return (
                  <g key={edge.id}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={stroke}
                      strokeWidth={isRoute ? 3.5 : 2}
                      strokeDasharray={isExpired ? '5 5' : undefined}
                      opacity={isExpired ? 0.5 : 0.95}
                    />
                    <rect
                      x={midX - 40}
                      y={midY - 11}
                      width="80"
                      height="22"
                      rx="4"
                      fill="#161b22"
                      stroke={stroke}
                      strokeWidth="1"
                    />
                    <text
                      x={midX}
                      y={midY + 3}
                      textAnchor="middle"
                      fill={isExpired ? '#f87171' : isWarning ? '#fbbf24' : '#e2e8f0'}
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {isExpired ? 'EXPIRED' : formatCountdownHMS(msLeft)}
                    </text>
                  </g>
                );
              })}

              {/* Nodes */}
              {graph.nodes.map((node) => {
                const colors = ZONE_COLORS[node.zoneType];
                const isStart = node.id === currentStartId;
                const isOnPath = highlightedNodeSet.has(node.id);
                return (
                  <g
                    key={node.id}
                    onClick={() => setCurrentStartId(node.id)}
                    className="cursor-pointer"
                  >
                    {isOnPath && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="25"
                        fill="none"
                        stroke="#10b981"
                        strokeWidth="2"
                        opacity="0.7"
                      />
                    )}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isStart ? 18 : 15}
                      fill="#0f1117"
                      stroke={isStart ? '#10b981' : colors.stroke}
                      strokeWidth={isStart ? 3.5 : 2.5}
                    />
                    <text
                      x={node.x}
                      y={node.y + 3.5}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      T{node.tier}
                    </text>
                    <text
                      x={node.x}
                      y={node.y + 32}
                      textAnchor="middle"
                      fill="#f1f5f9"
                      fontSize="11"
                      fontWeight="600"
                    >
                      {node.name}
                    </text>
                    <text
                      x={node.x}
                      y={node.y + 44}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="9"
                    >
                      {node.zoneType}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Add Zone & Portal Forms */}
        <section className="xl:col-span-4 space-y-5">
          <form
            onSubmit={handleAddNode}
            className="bg-[#161b22] border border-[#21262d] rounded-xl p-4 space-y-3"
          >
            <h3 className="font-display font-semibold text-sm text-slate-100">
              Add Zone Node
            </h3>
            <div className="space-y-2.5">
              <div>
                <label htmlFor="road-new-name" className="block text-xs text-slate-400 mb-1">
                  Zone Name
                </label>
                <input
                  id="road-new-name"
                  type="text"
                  placeholder="e.g. Qiitun-Etum"
                  value={newNodeName}
                  onChange={(e) => setNewNodeName(e.target.value)}
                  className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label htmlFor="road-new-type" className="block text-xs text-slate-400 mb-1">
                    Zone Type
                  </label>
                  <select
                    id="road-new-type"
                    value={newZoneType}
                    onChange={(e) => setNewZoneType(e.target.value as RoadZoneType)}
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    {ZONE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="road-new-tier" className="block text-xs text-slate-400 mb-1">
                    Tier
                  </label>
                  <select
                    id="road-new-tier"
                    value={newNodeTier}
                    onChange={(e) => setNewNodeTier(Number(e.target.value) as Tier)}
                    className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    {TIERS.map((t) => (
                      <option key={t} value={t}>
                        T{t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#21262d] hover:bg-[#30363d] text-xs font-semibold text-slate-100 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Zone</span>
              </button>
            </div>
          </form>

          <form
            onSubmit={handleAddEdge}
            className="bg-[#161b22] border border-[#21262d] rounded-xl p-4 space-y-3"
          >
            <h3 className="font-display font-semibold text-sm text-slate-100">
              Connect Portal Link
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="portal-from" className="block text-xs text-slate-400 mb-1">
                  From Zone
                </label>
                <select
                  id="portal-from"
                  value={fromId}
                  onChange={(e) => setFromId(e.target.value)}
                  className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2 py-1.5 text-xs text-slate-100"
                >
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="portal-to" className="block text-xs text-slate-400 mb-1">
                  To Zone
                </label>
                <select
                  id="portal-to"
                  value={toId}
                  onChange={(e) => setToId(e.target.value)}
                  className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2 py-1.5 text-xs text-slate-100"
                >
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="portal-size" className="block text-xs text-slate-400 mb-1">
                  Portal Size
                </label>
                <select
                  id="portal-size"
                  value={portalSize}
                  onChange={(e) => setPortalSize(e.target.value as PortalSize)}
                  className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2 py-1.5 text-xs text-slate-100"
                >
                  <option value="2-man">2-man</option>
                  <option value="7-man">7-man</option>
                  <option value="20-man">20-man</option>
                </select>
              </div>
              <div>
                <label htmlFor="portal-charges" className="block text-xs text-slate-400 mb-1">
                  Charges Remaining
                </label>
                <input
                  id="portal-charges"
                  type="number"
                  min={1}
                  max={25}
                  value={charges}
                  onChange={(e) => setCharges(Number(e.target.value) || 1)}
                  className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2 py-1.5 text-xs font-mono text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="portal-ttl-hrs" className="block text-xs text-slate-400 mb-1">
                  Expires (Hours)
                </label>
                <input
                  id="portal-ttl-hrs"
                  aria-label="Portal hours remaining"
                  type="number"
                  min={0}
                  max={24}
                  value={ttlHours}
                  onChange={(e) => setTtlHours(Number(e.target.value) || 0)}
                  className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2 py-1.5 text-xs font-mono text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="portal-ttl-mins" className="block text-xs text-slate-400 mb-1">
                  Expires (Minutes)
                </label>
                <input
                  id="portal-ttl-mins"
                  aria-label="Portal minutes remaining"
                  type="number"
                  min={0}
                  max={59}
                  value={ttlMins}
                  onChange={(e) => setTtlMins(Number(e.target.value) || 0)}
                  className="w-full bg-[#0f1117] border border-[#21262d] rounded-lg px-2 py-1.5 text-xs font-mono text-slate-100"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Add Portal Connection</span>
            </button>
          </form>
        </section>
      </div>

      {/* Live Portal & Node Ledgers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#161b22] border border-[#21262d] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#21262d] flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-slate-100">
              Active Portals & Live Timers ({graph.edges.length})
            </h3>
            <span className="text-xs text-amber-400">Warn &lt; 30m</span>
          </div>
          <div className="divide-y divide-[#21262d]">
            {graph.edges.map((edge) => {
              const a = nodeById.get(edge.fromId);
              const b = nodeById.get(edge.toId);
              const msLeft = edge.expiresAt - nowMs;
              const isExpired = msLeft <= 0 || edge.chargesRemaining <= 0;
              const isWarning = msLeft > 0 && msLeft < 30 * 60 * 1000;
              return (
                <div
                  key={edge.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-100 truncate">
                      {a?.name ?? edge.fromId} ↔ {b?.name ?? edge.toId}
                    </div>
                    <div className="text-slate-400">
                      {edge.portalSize} · {edge.chargesRemaining} charges
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        isExpired
                          ? 'text-rose-400'
                          : isWarning
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                      }`}
                    >
                      {isExpired ? 'EXPIRED' : formatCountdownHMS(msLeft)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteEdge(edge.id)}
                      aria-label={`Remove portal between ${a?.name ?? ''} and ${b?.name ?? ''}`}
                      className="p-1 text-slate-400 hover:text-rose-400 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-[#161b22] border border-[#21262d] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#21262d] flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-slate-100">
              Mapped Zones ({graph.nodes.length})
            </h3>
          </div>
          <div className="divide-y divide-[#21262d]">
            {graph.nodes.map((node) => (
              <div
                key={node.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-100 truncate">{node.name}</div>
                  <div className={ZONE_COLORS[node.zoneType].badge}>
                    {node.zoneType} · Tier {node.tier}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteNode(node.id)}
                  aria-label={`Remove zone ${node.name}`}
                  className="p-1 text-slate-400 hover:text-rose-400 rounded shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
