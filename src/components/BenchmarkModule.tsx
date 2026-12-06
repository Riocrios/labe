import { useEffect, useState } from 'react';
import { Play, RefreshCw } from 'lucide-react';

export interface BenchmarkRun {
  id: string;
  timestamp: string;
  rows: {
    bitLabel: string;
    prime: string;
    groupOrder: number;
    bsgsMs: number;
    bsgsOps: number;
    rhoMs: number;
    rhoOps: number;
    glvRhoMs: number;
    glvRhoOps: number;
    phMs: number;
    phOps: number;
  }[];
  scalingExponent: number;
}

interface SystemMetrics {
  hostname: string;
  platform: string;
  nodeVersion: string;
  cpuModel: string;
  cpuCores: number;
  loadAvg: number[];
  totalMemMB: number;
  freeMemMB: number;
  processRssMB: number;
  heapUsedMB: number;
  uptimeSec: number;
}

interface TestSuiteResult {
  passedCount: number;
  totalCount: number;
  tests: { name: string; passed: boolean; detail: string; ms: number }[];
}

interface BenchmarkModuleProps {
  benchmarkRuns: BenchmarkRun[];
  onNewBenchmarkRun: (run: BenchmarkRun) => void;
}

export function BenchmarkModule({
  benchmarkRuns,
  onNewBenchmarkRun,
}: BenchmarkModuleProps) {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [gpuRenderer, setGpuRenderer] = useState<string>('Detecting WebGL adapter…');
  const [isBenchmarking, setIsBenchmarking] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testSuite, setTestSuite] = useState<TestSuiteResult | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const fetchMetrics = async () => {
    try {
      const res = await fetch('/api/system-metrics');
      if (res.ok) setMetrics(await res.json());
    } catch {
      // ignore transient poll error
    }
  };

  useEffect(() => {
    fetchMetrics();
    const timer = setInterval(fetchMetrics, 5000);

    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (gl && gl instanceof WebGLRenderingContext) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          const renderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
          setGpuRenderer(String(renderer));
        } else {
          setGpuRenderer('WebGL Active (Unmasked info restricted)');
        }
      } else {
        setGpuRenderer('Software / No WebGL GPU context');
      }
    } catch {
      setGpuRenderer('Unavailable');
    }

    return () => clearInterval(timer);
  }, []);

  const runServerBenchmark = async () => {
    setIsBenchmarking(true);
    try {
      const res = await fetch('/api/run-benchmark', { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as BenchmarkRun;
        onNewBenchmarkRun(data);
      }
    } finally {
      setIsBenchmarking(false);
      fetchMetrics();
    }
  };

  const runTestSuite = async () => {
    setIsTesting(true);
    try {
      const res = await fetch('/api/run-test-suite', { method: 'POST' });
      if (res.ok) {
        setTestSuite(await res.json());
      }
    } finally {
      setIsTesting(false);
    }
  };

  const activeRun = benchmarkRuns[0] ?? null;

  // Chart scaling
  const chartW = 680;
  const chartH = 260;
  const padL = 58;
  const padR = 24;
  const padT = 20;
  const padB = 38;

  const plotPoints = activeRun
    ? activeRun.rows.map((r) => ({
        label: r.bitLabel,
        logN: Math.log2(Math.max(2, r.groupOrder)),
        logBsgs: Math.log2(Math.max(1, r.bsgsOps)),
        logRho: Math.log2(Math.max(1, r.rhoOps)),
        logGlv: Math.log2(Math.max(1, r.glvRhoOps)),
        raw: r,
      }))
    : [];

  const minX = plotPoints.length ? Math.min(...plotPoints.map((p) => p.logN)) - 0.5 : 6;
  const maxX = plotPoints.length ? Math.max(...plotPoints.map((p) => p.logN)) + 0.5 : 16;
  const maxY = plotPoints.length
    ? Math.max(...plotPoints.map((p) => Math.max(p.logBsgs, p.logRho, p.logGlv))) + 0.8
    : 10;

  const mapX = (lx: number) =>
    padL + ((lx - minX) / Math.max(0.1, maxX - minX)) * (chartW - padL - padR);
  const mapY = (ly: number) =>
    chartH - padB - (ly / Math.max(0.1, maxY)) * (chartH - padT - padB);

  return (
    <div className="space-y-6">
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">
              Experimental Benchmarking &amp; Hardware Monitor
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Measures real server-side ECDLP execution times, group operation counts, empirical
              scaling exponent <span className="font-mono">α</span>, memory footprint, and automated
              correctness assertions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={runTestSuite}
              disabled={isTesting}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-slate-700 text-slate-100 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
              {isTesting ? 'Verifying Suite…' : 'Run Automated Test Suite'}
            </button>
            <button
              onClick={runServerBenchmark}
              disabled={isBenchmarking}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {isBenchmarking ? 'Benchmarking…' : 'Run Scaling Benchmark'}
            </button>
          </div>
        </div>
      </div>

      {/* Live Hardware Telemetry Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-slate-800 bg-[#0D111A] p-4">
          <div className="text-xs text-slate-400">CPU Architecture &amp; Cores</div>
          <div className="mt-1 text-sm font-mono text-slate-100 tabular-nums">
            {metrics ? `${metrics.cpuCores} Cores · ${metrics.platform}` : 'Loading…'}
          </div>
          <div className="mt-1 text-xs text-slate-400 truncate" title={metrics?.cpuModel}>
            {metrics?.cpuModel ?? '—'}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#0D111A] p-4">
          <div className="text-xs text-slate-400">OS Load &amp; Free RAM</div>
          <div className="mt-1 text-sm font-mono text-slate-100 tabular-nums">
            {metrics ? `${metrics.loadAvg[0].toFixed(2)} load · ${metrics.freeMemMB} MB free` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            Total Host RAM: {metrics ? `${metrics.totalMemMB} MB` : '—'}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#0D111A] p-4">
          <div className="text-xs text-slate-400">Compute Heap &amp; RSS</div>
          <div className="mt-1 text-sm font-mono text-cyan-400 tabular-nums">
            {metrics ? `${metrics.heapUsedMB} MB Heap` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            Process RSS: {metrics ? `${metrics.processRssMB} MB` : '—'}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#0D111A] p-4">
          <div className="text-xs text-slate-400">Browser GPU / WebGL Context</div>
          <div className="mt-1 text-xs font-mono text-slate-200 truncate" title={gpuRenderer}>
            {gpuRenderer}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            CUDA benchmark source available in Linux bundle
          </div>
        </div>
      </div>

      {/* Benchmark Scaling Chart & Table */}
      {activeRun ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-6 border border-slate-800 bg-[#0D111A] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-100">
                Empirical Scaling Curve (log₂ Ops vs log₂ n)
              </h2>
              <span className="text-xs font-mono text-cyan-400 tabular-nums">
                Slope α = {activeRun.scalingExponent} (Theory: 0.500)
              </span>
            </div>

            <div className="bg-[#07090E] border border-slate-800 p-2">
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-[250px] cursor-crosshair">
                <line x1={padL} x2={chartW - padR} y1={chartH - padB} y2={chartH - padB} stroke="#334155" />
                <line x1={padL} x2={padL} y1={padT} y2={chartH - padB} stroke="#334155" />

                {/* Theoretical O(sqrt(n)) dashed line */}
                {plotPoints.length > 1 && (
                  <line
                    x1={mapX(plotPoints[0].logN)}
                    y1={mapY(plotPoints[0].logN * 0.5)}
                    x2={mapX(plotPoints[plotPoints.length - 1].logN)}
                    y2={mapY(plotPoints[plotPoints.length - 1].logN * 0.5)}
                    stroke="#64748b"
                    strokeDasharray="4 4"
                    strokeWidth={1.2}
                  />
                )}

                {/* BSGS line */}
                <polyline
                  fill="none"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  points={plotPoints.map((p) => `${mapX(p.logN)},${mapY(p.logBsgs)}`).join(' ')}
                />
                {/* Pollard Rho line */}
                <polyline
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  points={plotPoints.map((p) => `${mapX(p.logN)},${mapY(p.logRho)}`).join(' ')}
                />
                {/* GLV-Rho line */}
                <polyline
                  fill="none"
                  stroke="#10b981"
                  strokeWidth={2}
                  points={plotPoints.map((p) => `${mapX(p.logN)},${mapY(p.logGlv)}`).join(' ')}
                />

                {plotPoints.map((p, idx) => (
                  <g
                    key={p.label}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                  >
                    <circle cx={mapX(p.logN)} cy={mapY(p.logBsgs)} r={4} fill="#06b6d4" />
                    <circle cx={mapX(p.logN)} cy={mapY(p.logRho)} r={4} fill="#f59e0b" />
                    <circle cx={mapX(p.logN)} cy={mapY(p.logGlv)} r={4} fill="#10b981" />
                    <text
                      x={mapX(p.logN)}
                      y={chartH - 14}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {p.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>Cyan: BSGS · Amber: Pollard Rho · Emerald: GLV-Rho · Dashed: √n</span>
              {hoverIdx !== null && plotPoints[hoverIdx] && (
                <span className="font-mono text-cyan-300 tabular-nums">
                  p={plotPoints[hoverIdx].raw.prime} · BSGS={plotPoints[hoverIdx].raw.bsgsOps} ·
                  Rho={plotPoints[hoverIdx].raw.rhoOps} · GLV={plotPoints[hoverIdx].raw.glvRhoOps}
                </span>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 border border-slate-800 bg-[#0D111A] p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-100">
              Measured Trial Matrix
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3">Prime</th>
                    <th className="py-2 pr-3 text-right">Order</th>
                    <th className="py-2 pr-3 text-right">BSGS Ops</th>
                    <th className="py-2 pr-3 text-right">Rho Ops</th>
                    <th className="py-2 pr-3 text-right">GLV Ops</th>
                    <th className="py-2 text-right">PH Ops</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {activeRun.rows.map((r) => (
                    <tr key={r.prime}>
                      <td className="py-2.5 pr-3 text-cyan-400">{r.prime}</td>
                      <td className="py-2.5 pr-3 text-right text-slate-200 tabular-nums">
                        {r.groupOrder}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-slate-300 tabular-nums">
                        {r.bsgsOps} ({r.bsgsMs}ms)
                      </td>
                      <td className="py-2.5 pr-3 text-right text-amber-300 tabular-nums">
                        {r.rhoOps}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-emerald-300 tabular-nums">
                        {r.glvRhoOps}
                      </td>
                      <td className="py-2.5 text-right text-slate-300 tabular-nums">{r.phOps}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="border border-slate-800 bg-[#0D111A] p-8 text-center text-sm text-slate-400">
          No scaling benchmark recorded yet. Click &quot;Run Scaling Benchmark&quot; to measure real
          operation counts and empirical slope α on the server.
        </div>
      )}

      {/* Automated Reproducible Test Suite Results */}
      {testSuite && (
        <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100">
              Automated Mathematical Verification Suite
            </h2>
            <span className="text-xs font-mono text-emerald-400 tabular-nums">
              {testSuite.passedCount} / {testSuite.totalCount} Assertions Passed
            </span>
          </div>
          <div className="divide-y divide-slate-800/70 border border-slate-800 bg-[#07090E]">
            {testSuite.tests.map((t) => (
              <div
                key={t.name}
                className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <div>
                  <span className={`font-mono mr-3 ${t.passed ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {t.passed ? '● PASS' : '✖ FAIL'}
                  </span>
                  <span className="text-slate-100 font-medium">{t.name}</span>
                  <div className="text-slate-400 font-mono mt-0.5">{t.detail}</div>
                </div>
                <span className="font-mono text-slate-400 tabular-nums shrink-0">{t.ms} ms</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
