import { useState } from 'react';
import { Play, RefreshCw } from 'lucide-react';
import {
  RESEARCH_HYPOTHESES,
  ResearchRecord,
  executeHypothesisExperiment,
} from '../math/discoveryEngine';
import { MathTex } from './MathTex';

interface DiscoveryEngineModuleProps {
  records: ResearchRecord[];
  onRecordCreated: (rec: ResearchRecord) => void;
}

const CYCLE_PHASES = [
  'FORMULATE',
  'DERIVE',
  'TEST',
  'VERIFY',
  'COMPARE',
  'DOCUMENT',
  'REFINE',
];

export function DiscoveryEngineModule({
  records,
  onRecordCreated,
}: DiscoveryEngineModuleProps) {
  const [selectedCode, setSelectedCode] = useState(RESEARCH_HYPOTHESES[0].code);
  const [activePhaseIdx, setActivePhaseIdx] = useState<number | null>(null);
  const [latestResult, setLatestResult] = useState<ResearchRecord | null>(
    records[0] ?? null
  );
  const [isRunningCycle, setIsRunningCycle] = useState(false);

  const selectedSpec =
    RESEARCH_HYPOTHESES.find((h) => h.code === selectedCode) ?? RESEARCH_HYPOTHESES[0];

  const runSingleHypothesis = (code: string) => {
    setActivePhaseIdx(2);
    const rec = executeHypothesisExperiment(code, Math.floor(Math.random() * 50) + 1);
    setLatestResult(rec);
    onRecordCreated(rec);
    setActivePhaseIdx(6);
  };

  const runAutonomousCycle = async () => {
    setIsRunningCycle(true);
    for (let i = 0; i < RESEARCH_HYPOTHESES.length; i++) {
      setActivePhaseIdx(i % CYCLE_PHASES.length);
      const spec = RESEARCH_HYPOTHESES[i];
      setSelectedCode(spec.code);
      await new Promise((r) => setTimeout(r, 80));
      const rec = executeHypothesisExperiment(spec.code, i + 7);
      setLatestResult(rec);
      onRecordCreated(rec);
    }
    setActivePhaseIdx(6);
    setIsRunningCycle(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Cycle Ribbon */}
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">
              Galactic Discovery Engine
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Executes the persistent autonomous research cycle, tests algebraic and statistical
              hypotheses through the 10-stage validation protocol, and records falsifications without bias.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => runSingleHypothesis(selectedCode)}
              disabled={isRunningCycle}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-slate-700 text-slate-100 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Test {selectedCode}
            </button>
            <button
              onClick={runAutonomousCycle}
              disabled={isRunningCycle}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRunningCycle ? 'animate-spin' : ''}`} />
              {isRunningCycle ? 'Executing Full Sweep...' : 'Run Full Autonomous Sweep'}
            </button>
          </div>
        </div>

        {/* Persistent Research Cycle Strip */}
        <div className="grid grid-cols-7 gap-1 pt-2">
          {CYCLE_PHASES.map((phase, idx) => (
            <div
              key={phase}
              className={`py-2 px-1 text-center text-[11px] font-mono border transition-colors ${
                activePhaseIdx === idx
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                  : 'border-slate-800 bg-[#07090E] text-slate-400'
              }`}
            >
              {phase}
            </div>
          ))}
        </div>
      </div>

      {/* Hypothesis Selector + 10-Stage Validation Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 border border-slate-800 bg-[#0D111A] p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-100">
            Research Hypothesis Queue
          </h2>
          <div className="space-y-2">
            {RESEARCH_HYPOTHESES.map((h) => {
              const lastRun = records.find((r) => r.hypothesisCode === h.code);
              const isSelected = h.code === selectedCode;
              return (
                <button
                  key={h.code}
                  onClick={() => {
                    setSelectedCode(h.code);
                    if (lastRun) setLatestResult(lastRun);
                  }}
                  className={`w-full text-left p-3.5 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-cyan-500 bg-[#07090E]'
                      : 'border-slate-800 bg-[#07090E]/60 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-cyan-400">{h.code}</span>
                    {lastRun && (
                      <span
                        className={
                          lastRun.status === 'verified'
                            ? 'text-emerald-400'
                            : lastRun.status === 'falsified'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                        }
                      >
                        {lastRun.classification}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-sm font-medium text-slate-100">{h.title}</div>
                  <div className="mt-0.5 text-xs text-slate-400">{h.domain}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 border border-slate-800 bg-[#0D111A] p-6 space-y-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono text-cyan-400">
                {selectedSpec.code} · {selectedSpec.domain}
              </span>
              {latestResult && latestResult.hypothesisCode === selectedSpec.code && (
                <span
                  className={`text-xs font-mono ${
                    latestResult.status === 'verified'
                      ? 'text-emerald-400'
                      : latestResult.status === 'falsified'
                      ? 'text-rose-400'
                      : 'text-amber-400'
                  }`}
                >
                  {latestResult.classification}
                </span>
              )}
            </div>
            <h2 className="text-lg font-semibold text-slate-100">{selectedSpec.title}</h2>
            <div className="p-3.5 bg-[#07090E] border border-slate-800 overflow-x-auto">
              <MathTex display latex={selectedSpec.formulationLatex} />
            </div>
            <p className="text-xs text-slate-400">
              Assumptions: <span className="text-slate-300">{selectedSpec.assumptions}</span>
            </p>
          </div>

          {latestResult && latestResult.hypothesisCode === selectedSpec.code ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {latestResult.metrics.map((m) => (
                  <div key={m.label} className="p-3 bg-[#07090E] border border-slate-800">
                    <div className="text-[11px] text-slate-400">{m.label}</div>
                    <div className="mt-1 text-xs font-mono text-slate-100 tabular-nums">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-300">
                  10-Stage Scientific Validation Protocol
                </div>
                <div className="divide-y divide-slate-800/70 border border-slate-800 bg-[#07090E]">
                  {latestResult.stages.map((st) => (
                    <div key={st.stage} className="px-3.5 py-2 flex items-start gap-3 text-xs">
                      <span className="font-mono text-slate-500 w-14 shrink-0">
                        STAGE {st.stage}
                      </span>
                      <span
                        className={`font-mono w-16 shrink-0 ${
                          st.passed ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {st.passed ? '● PASS' : '✖ FAIL'}
                      </span>
                      <div className="text-slate-300">
                        <span className="font-medium text-slate-100">{st.name}:</span> {st.summary}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3.5 bg-[#07090E] border border-slate-800 text-xs space-y-1.5">
                <div className="text-slate-200 font-medium">Conclusion &amp; Literature Comparison</div>
                <div className="text-slate-300">{latestResult.conclusion}</div>
                {latestResult.failureReason && (
                  <div className="text-rose-300">Falsification Cause: {latestResult.failureReason}</div>
                )}
                <div className="text-slate-400">{latestResult.literatureComparison}</div>
              </div>
            </>
          ) : (
            <div className="p-6 bg-[#07090E] border border-slate-800 text-center text-sm text-slate-400">
              Click &quot;Test {selectedSpec.code}&quot; above to execute the live computational validation stages.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
