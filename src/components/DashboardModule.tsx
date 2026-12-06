import { ArrowRight, Play, ShieldCheck } from 'lucide-react';
import { ResearchRecord } from '../math/discoveryEngine';
import { SECP256K1, generateSyntheticVector, padHex64 } from '../math/secp256k1';
import { MathTex } from './MathTex';

export type ModuleId =
  | 'dashboard'
  | 'address-analyzer'
  | 'pubkey-analyzer'
  | 'coordinate-lab'
  | 'visualizer'
  | 'formulas'
  | 'algorithms'
  | 'discovery'
  | 'phase2'
  | 'benchmarks'
  | 'theorems'
  | 'history'
  | 'reports';

interface DashboardModuleProps {
  records: ResearchRecord[];
  onNavigate: (id: ModuleId) => void;
  onRunQuickCycle: () => void;
  isCycling: boolean;
}

export function DashboardModule({
  records,
  onNavigate,
  onRunQuickCycle,
  isCycling,
}: DashboardModuleProps) {
  const verifiedCount = records.filter((r) => r.status === 'verified').length;
  const falsifiedCount = records.filter((r) => r.status === 'falsified').length;
  const conjectureCount = records.filter((r) => r.status === 'conjecture').length;
  const sampleVector = generateSyntheticVector(256);

  return (
    <div className="space-y-8">
      {/* Hero Specification Banner */}
      <section className="border border-slate-800 bg-[#0D111A] p-6 lg:p-8">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="text-xs font-mono text-cyan-400 tracking-wide">
              Computational Number Theory · secp256k1 ECDLP Laboratory
            </div>
            <h1 className="text-2xl lg:text-3xl font-semibold text-slate-50 tracking-tight text-balance">
              Autonomous Mathematical Investigation of Elliptic Curve Discrete Logarithms
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
              Systematic, falsifiable exploration of secp256k1 group structure, GLV complex multiplication
              endomorphisms, coordinate invariants, generic-group bounds, and side-channel lattice formulations.
              Every candidate recovery is independently verified against <span className="font-mono text-slate-100">Q = kG</span>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={onRunQuickCycle}
              disabled={isCycling}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              {isCycling ? 'Running Research Cycle...' : 'Run Discovery Cycle'}
            </button>
            <button
              onClick={() => onNavigate('phase2')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-cyan-500/50 text-cyan-300 hover:border-cyan-400 hover:bg-cyan-500/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Phase II Research Lab
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="mt-6 pt-6 border-t border-slate-800/90 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <div className="text-xs text-slate-400">Curve Definition</div>
            <div className="mt-1 text-base font-mono text-slate-100 tabular-nums">y² ≡ x³ + 7 (mod p)</div>
            <div className="mt-1 text-xs text-slate-400">Koblitz j = 0 · CM D = −3</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Generic Group Lower Bound</div>
            <div className="mt-1 text-base font-mono text-slate-100 tabular-nums">Ω(√n) ≈ 2¹²⁸ ops</div>
            <div className="mt-1 text-xs text-slate-400">Shoup (1997) · Prime order n</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Empirical Registry</div>
            <div className="mt-1 text-base font-mono text-slate-100 tabular-nums">
              {verifiedCount} Verified · {falsifiedCount} Falsified
            </div>
            <div className="mt-1 text-xs text-slate-400">{conjectureCount} Open Conjectures Logged</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Endomorphism Speedup</div>
            <div className="mt-1 text-base font-mono text-cyan-400 tabular-nums">√6 ≈ 2.449× (Constant)</div>
            <div className="mt-1 text-xs text-slate-400">GLV 6-fold orbit equivalence</div>
          </div>
        </div>
      </section>

      {/* Canonical Domain Parameters & Literature Posture */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 border border-slate-800 bg-[#0D111A] p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-100">
              01. secp256k1 Canonical Algebraic Specification
            </h2>
            <span className="text-xs font-mono text-slate-400">SEC 2 v2.0 · Cofactor h = 1</span>
          </div>

          <div className="p-4 bg-[#07090E] border border-slate-800/80 overflow-x-auto">
            <MathTex
              display
              latex="p = 2^{256} - 2^{32} - 977, \qquad \psi(x,y) = (\beta x \bmod p,\, y) = \lambda(x,y)"
            />
          </div>

          <dl className="space-y-3 text-xs font-mono">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 py-1.5 border-b border-slate-800/60">
              <dt className="sm:col-span-3 text-slate-400">Field Prime p</dt>
              <dd className="sm:col-span-9 text-slate-200 break-all tabular-nums">
                0x{padHex64(SECP256K1.p)}
              </dd>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 py-1.5 border-b border-slate-800/60">
              <dt className="sm:col-span-3 text-slate-400">Subgroup Order n</dt>
              <dd className="sm:col-span-9 text-slate-200 break-all tabular-nums">
                0x{padHex64(SECP256K1.n)}
              </dd>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 py-1.5 border-b border-slate-800/60">
              <dt className="sm:col-span-3 text-slate-400">Generator G.x</dt>
              <dd className="sm:col-span-9 text-slate-200 break-all tabular-nums">
                0x{padHex64(SECP256K1.Gx)}
              </dd>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 py-1.5 border-b border-slate-800/60">
              <dt className="sm:col-span-3 text-slate-400">GLV β (mod p)</dt>
              <dd className="sm:col-span-9 text-cyan-300 break-all tabular-nums">
                0x{padHex64(SECP256K1.beta)}
              </dd>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 py-1.5">
              <dt className="sm:col-span-3 text-slate-400">GLV λ (mod n)</dt>
              <dd className="sm:col-span-9 text-cyan-300 break-all tabular-nums">
                0x{padHex64(SECP256K1.lambda)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="lg:col-span-5 border border-slate-800 bg-[#0D111A] p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-slate-100">
              02. Literature Baseline & Boundary Conditions
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Current mathematical theory establishes a sharp separation between general black-box ECDLP
              and restricted problem regimes:
            </p>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li className="pb-2.5 border-b border-slate-800/70">
                <span className="font-medium text-slate-100">General Black-Box ECDLP:</span>{' '}
                No index calculus or Weil-descent subexponential transfer applies over prime{' '}
                <span className="font-mono text-slate-200">F_p</span>. Best known complexity is{' '}
                <span className="font-mono text-cyan-300">O(√n)</span> via GLV-accelerated Pollard Rho.
              </li>
              <li className="pb-2.5 border-b border-slate-800/70">
                <span className="font-medium text-slate-100">Bounded Intervals [a, b]:</span>{' '}
                Pollard&apos;s Kangaroo solves in <span className="font-mono text-cyan-300">O(√(b−a))</span>{' '}
                when scalar entropy is restricted.
              </li>
              <li>
                <span className="font-medium text-slate-100">Partial Nonce Leakage (HNP):</span>{' '}
                Biased ECDSA nonces collapse to polynomial-time recovery via LLL lattice reduction.
              </li>
            </ul>
          </div>

          <div className="p-3.5 bg-[#07090E] border border-slate-800 text-xs text-slate-300 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Ethical Protocol: Active experiments operate exclusively on synthetic scalars (e.g.,{' '}
              <span className="font-mono text-slate-200">
                0x{sampleVector.k.toString(16).slice(0, 12)}…
              </span>
              ) and finite-field test curves.
            </span>
          </div>
        </section>
      </div>

      {/* Recent Discovery Engine Records */}
      <section className="border border-slate-800 bg-[#0D111A] p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              03. Recent Discovery Engine Investigations
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Falsifiable hypotheses executed through the 10-stage scientific validation protocol.
            </p>
          </div>
          <button
            onClick={() => onNavigate('discovery')}
            className="text-xs font-medium text-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap cursor-pointer"
          >
            Inspect All Hypotheses →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Code</th>
                <th className="py-2.5 pr-4 font-medium">Hypothesis</th>
                <th className="py-2.5 pr-4 font-medium">Classification</th>
                <th className="py-2.5 pr-4 font-medium">Outcome</th>
                <th className="py-2.5 font-medium text-right">Runtime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {records.slice(0, 5).map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-800/20">
                  <td className="py-3 pr-4 font-mono text-xs text-cyan-400 whitespace-nowrap">
                    {rec.hypothesisCode}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="text-slate-100 font-medium">{rec.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{rec.conclusion}</div>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-300 whitespace-nowrap">
                    {rec.classification}
                  </td>
                  <td className="py-3 pr-4 text-xs font-mono whitespace-nowrap">
                    {rec.status === 'verified' ? (
                      <span className="text-emerald-400">● Verified</span>
                    ) : rec.status === 'falsified' ? (
                      <span className="text-rose-400">✖ Falsified</span>
                    ) : (
                      <span className="text-amber-400">▲ Conjecture</span>
                    )}
                  </td>
                  <td className="py-3 text-right font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                    {rec.elapsedMs.toFixed(1)} ms
                  </td>
                </tr>
              ))}
              {records.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-sm text-slate-400">
                    No discovery records persisted yet. Click &quot;Run Discovery Cycle&quot; to begin.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
