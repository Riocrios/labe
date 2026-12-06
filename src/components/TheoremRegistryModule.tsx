import { useState } from 'react';
import { Play } from 'lucide-react';
import { THEOREM_REGISTRY, TheoremRecord, runTheoremVerifier } from '../math/theorems';
import { MathTex } from './MathTex';

export function TheoremRegistryModule() {
  const [verifications, setVerifications] = useState<
    Record<string, { passed: boolean; summary: string; samplesChecked: number }>
  >({});

  const handleVerify = (thm: TheoremRecord) => {
    const res = runTheoremVerifier(thm.counterexampleTestId);
    setVerifications((prev) => ({ ...prev, [thm.id]: res }));
  };

  const handleVerifyAll = () => {
    const next: Record<string, { passed: boolean; summary: string; samplesChecked: number }> = {};
    for (const thm of THEOREM_REGISTRY) {
      next[thm.id] = runTheoremVerifier(thm.counterexampleTestId);
    }
    setVerifications(next);
  };

  return (
    <div className="space-y-6">
      <div className="border border-slate-800 bg-[#0D111A] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">
            Theorem, Lemma &amp; Conjecture Registry
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Formal statements distinguishing proven theorems from unproven conjectures and
            counterexample-falsified hypotheses.
          </p>
        </div>
        <button
          onClick={handleVerifyAll}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          Run Counterexample Search on All
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {THEOREM_REGISTRY.map((thm) => {
          const v = verifications[thm.id];
          return (
            <article key={thm.id} className="border border-slate-800 bg-[#0D111A] p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-cyan-400">{thm.code}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-slate-400">{thm.domain}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span
                    className={`font-mono ${
                      thm.classification === 'Proven Theorem'
                        ? 'text-emerald-400'
                        : thm.classification === 'Counter-Lemma (Falsified)'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {thm.classification}
                  </span>
                </div>
                <button
                  onClick={() => handleVerify(thm)}
                  className="px-3 py-1 text-xs font-medium border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Check Counterexamples
                </button>
              </div>

              <h2 className="text-base font-semibold text-slate-100">{thm.title}</h2>

              <div className="p-4 bg-[#07090E] border border-slate-800 overflow-x-auto">
                <MathTex display latex={thm.statementLatex} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-300">
                <div>
                  <span className="text-slate-400">Domain Assumptions: </span>
                  {thm.assumptions}
                </div>
                <div>
                  <span className="text-slate-400">Literature: </span>
                  {thm.literature}
                </div>
              </div>

              <div className="text-sm text-slate-300 leading-relaxed">{thm.proofOrStatus}</div>

              {v && (
                <div className="p-3 bg-[#07090E] border border-slate-800 text-xs font-mono text-cyan-300">
                  {v.passed ? '● Computational Check Passed: ' : '✖ Counterexample Found: '}
                  {v.summary}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
