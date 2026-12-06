import { useMemo, useState } from 'react';
import { FORMULA_CATALOG } from '../math/theorems';
import { enumerateSmallCurve } from '../math/smallField';
import { GENERATOR_G, SECP256K1, mod, scalarMult } from '../math/secp256k1';
import { MathTex } from './MathTex';

export function FormulaExplorerModule() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [evalPrime, setEvalPrime] = useState(199);
  const [evalScalar, setEvalScalar] = useState(42);

  const categories = useMemo(() => {
    return ['All', ...Array.from(new Set(FORMULA_CATALOG.map((f) => f.category)))];
  }, []);

  const filtered = useMemo(() => {
    if (selectedCategory === 'All') return FORMULA_CATALOG;
    return FORMULA_CATALOG.filter((f) => f.category === selectedCategory);
  }, [selectedCategory]);

  const liveEval = useMemo(() => {
    const p = BigInt(evalPrime);
    const enumRes = enumerateSmallCurve(p, 0n, 7n);
    const k = BigInt(evalScalar);
    const Q = scalarMult(k, GENERATOR_G);
    const psiQ = { x: (Q.x * SECP256K1.beta) % SECP256K1.p, y: Q.y };
    const lamQ = scalarMult(mod(k * SECP256K1.lambda, SECP256K1.n), GENERATOR_G);
    return {
      groupOrder: enumRes.groupOrder.toString(),
      hasseMin: enumRes.hasseMin,
      hasseMax: enumRes.hasseMax,
      frobeniusTrace: enumRes.frobeniusTrace,
      beta: enumRes.beta ? enumRes.beta.toString() : 'None (p ≢ 1 mod 3)',
      glvMatch: psiQ.x === lamQ.x && psiQ.y === lamQ.y,
      qxHex: Q.x.toString(16).slice(0, 20) + '…',
    };
  }, [evalPrime, evalScalar]);

  return (
    <div className="space-y-6">
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">
              Mathematical Formula Explorer
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Canonical equations governing secp256k1 arithmetic, complex multiplication endomorphisms,
              generic lower bounds, and lattice cryptanalysis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#07090E] border border-slate-800">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Formula Evaluator */}
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-100">
            Interactive Invariant &amp; Endomorphism Evaluator
          </h2>
          <div className="flex items-center gap-4 text-xs">
            <label className="flex items-center gap-2 text-slate-300">
              Test Prime p:
              <select
                value={evalPrime}
                onChange={(e) => setEvalPrime(Number(e.target.value))}
                className="px-2 py-1 bg-[#07090E] border border-slate-700 font-mono text-cyan-300"
              >
                {[17, 43, 97, 199, 331, 613].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-slate-300">
              secp256k1 k:
              <input
                type="number"
                min={1}
                max={999999}
                value={evalScalar}
                onChange={(e) => setEvalScalar(Math.max(1, Number(e.target.value) || 1))}
                className="w-24 px-2 py-1 bg-[#07090E] border border-slate-700 font-mono text-cyan-300"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-mono">
          <div className="p-3 bg-[#07090E] border border-slate-800">
            <div className="text-slate-400">#E(F_{evalPrime})</div>
            <div className="mt-1 text-slate-100 text-sm tabular-nums">{liveEval.groupOrder}</div>
          </div>
          <div className="p-3 bg-[#07090E] border border-slate-800">
            <div className="text-slate-400">Hasse Bounds</div>
            <div className="mt-1 text-slate-100 text-sm tabular-nums">
              [{liveEval.hasseMin}, {liveEval.hasseMax}]
            </div>
          </div>
          <div className="p-3 bg-[#07090E] border border-slate-800">
            <div className="text-slate-400">Trace of Frobenius t</div>
            <div className="mt-1 text-slate-100 text-sm tabular-nums">{liveEval.frobeniusTrace}</div>
          </div>
          <div className="p-3 bg-[#07090E] border border-slate-800">
            <div className="text-slate-400">ψ(kG) = λkG Check</div>
            <div className="mt-1 text-emerald-400 text-sm">
              {liveEval.glvMatch ? `● Exact (${liveEval.qxHex})` : '✖ Mismatch'}
            </div>
          </div>
        </div>
      </div>

      {/* Formula Cards */}
      <div className="grid grid-cols-1 gap-4">
        {filtered.map((entry) => (
          <article key={entry.id} className="border border-slate-800 bg-[#0D111A] p-6 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="text-cyan-400 font-mono">{entry.category}</span>
              <span aria-hidden="true">·</span>
              <span>{entry.variables}</span>
            </div>
            <h3 className="text-base font-semibold text-slate-100">{entry.title}</h3>
            <div className="p-4 bg-[#07090E] border border-slate-800/80 overflow-x-auto">
              <MathTex display latex={entry.latex} />
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">{entry.explanation}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
