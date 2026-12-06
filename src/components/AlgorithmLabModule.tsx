import { useState } from 'react';
import { Play } from 'lucide-react';
import {
  SolverResult,
  generateBiasedECDSASignatures,
  solveBSGS,
  solveECDSANonceBiasLLL,
  solveGLVRho,
  solvePohligHellman,
  solvePollardKangarooSecp256k1,
  solvePollardKangarooSmall,
  solvePollardRho,
} from '../math/algorithms';
import { GENERATOR_G, SECP256K1, mod, scalarMult } from '../math/secp256k1';
import { enumerateSmallCurve, smallScalarMult } from '../math/smallField';

type LabTab = 'small-ecdlp' | 'secp-kangaroo' | 'ecdsa-lll';

export function AlgorithmLabModule() {
  const [tab, setTab] = useState<LabTab>('small-ecdlp');

  // Small-curve baseline comparison state
  const [smallPrime, setSmallPrime] = useState(1069);
  const [smallTargetK, setSmallTargetK] = useState(413);
  const [smallResults, setSmallResults] = useState<SolverResult[]>([]);
  const [smallMeta, setSmallMeta] = useState<string>('');

  // Bounded secp256k1 Kangaroo state
  const [intervalBits, setIntervalBits] = useState(20);
  const [kangarooScalarInput, setKangarooScalarInput] = useState('712489');
  const [kangarooRes, setKangarooRes] = useState<SolverResult | null>(null);

  // ECDSA Biased Nonce LLL state
  const [leakedMsbBits, setLeakedMsbBits] = useState(16);
  const [sigCount, setSigCount] = useState(20);
  const [lllRes, setLllRes] = useState<SolverResult | null>(null);
  const [lllTargetKeyHex, setLllTargetKeyHex] = useState<string>('');

  const runSmallCurveComparison = () => {
    const p = BigInt(smallPrime);
    const enumRes = enumerateSmallCurve(p, 0n, 7n);
    const ord = enumRes.generatorOrder;
    const k = mod(BigInt(smallTargetK), ord) || 1n;
    const Q = smallScalarMult(k, enumRes.generator, enumRes.curve);

    const results = [
      solveBSGS(enumRes.curve, enumRes.generator, Q, ord),
      solvePollardRho(enumRes.curve, enumRes.generator, Q, ord),
      solveGLVRho(enumRes.curve, enumRes.generator, Q, ord),
      solvePohligHellman(enumRes.curve, enumRes.generator, Q, ord),
      solvePollardKangarooSmall(enumRes.curve, enumRes.generator, Q, 0n, ord),
    ];

    setSmallMeta(
      `Curve E(F_${smallPrime}): #E=${enumRes.groupOrder}, Generator ord(G)=${ord}, Factors=${enumRes.orderFactors
        .map((f) => (f.exp > 1 ? `${f.prime}^${f.exp}` : `${f.prime}`))
        .join('·')}, Target k=${k}`
    );
    setSmallResults(results);
  };

  const runSecpKangaroo = () => {
    const upper = 1n << BigInt(intervalBits);
    let k = 1n;
    try {
      k = BigInt(kangarooScalarInput.trim());
    } catch {
      k = upper / 3n;
    }
    if (k < 1n || k >= upper) {
      k = (upper * 3n) / 5n;
      setKangarooScalarInput(k.toString());
    }
    const Q = scalarMult(k, GENERATOR_G);
    const res = solvePollardKangarooSecp256k1(Q, 0n, upper, 220000);
    setKangarooRes(res);
  };

  const runECDSALLL = () => {
    const d = 0x77112233445566778899aabbccddeeff00112233445566778899aabbccddeeffn;
    const Q = scalarMult(d, GENERATOR_G);
    const sigs = generateBiasedECDSASignatures(d, sigCount, leakedMsbBits);
    const res = solveECDSANonceBiasLLL(sigs, Q);
    setLllTargetKeyHex('0x' + d.toString(16));
    setLllRes(res);
  };

  return (
    <div className="space-y-6">
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">
              Reference Cryptanalysis &amp; Algorithm Laboratory
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Executes Baby-Step Giant-Step, Pollard Rho, GLV Equivalence-Class Rho, Pohlig-Hellman,
              Bounded secp256k1 Pollard Kangaroo, and ECDSA Nonce-Bias LLL Lattice Reduction with
              independent <span className="font-mono">k_cand · G = Q_target</span> verification.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#07090E] border border-slate-800 shrink-0">
            <button
              onClick={() => setTab('small-ecdlp')}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                tab === 'small-ecdlp' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Small-Field ECDLP Suite
            </button>
            <button
              onClick={() => setTab('secp-kangaroo')}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                tab === 'secp-kangaroo' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              secp256k1 Kangaroo
            </button>
            <button
              onClick={() => setTab('ecdsa-lll')}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                tab === 'ecdsa-lll' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              ECDSA Nonce LLL
            </button>
          </div>
        </div>
      </div>

      {tab === 'small-ecdlp' && (
        <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs text-slate-400 mb-1.5">Prime Field p (y² ≡ x³+7 mod p)</label>
              <select
                value={smallPrime}
                onChange={(e) => setSmallPrime(Number(e.target.value))}
                className="w-full px-3 py-2 bg-[#07090E] border border-slate-700 text-xs font-mono text-slate-100"
              >
                <option value={163}>p = 163 (cyclic prime order 139 · GLV eligible)</option>
                <option value={277}>p = 277 (cyclic order 273 · GLV eligible)</option>
                <option value={1069}>p = 1069 (cyclic order 1057 · GLV eligible)</option>
                <option value={1297}>p = 1297 (cyclic order 1227 · GLV eligible)</option>
                <option value={1627}>p = 1627 (cyclic order 1659 · GLV eligible)</option>
                <option value={2689}>p = 2689 (cyclic order 2649 · GLV eligible)</option>
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs text-slate-400 mb-1.5">Target Scalar k (reduced mod ord(G))</label>
              <input
                type="number"
                min={1}
                value={smallTargetK}
                onChange={(e) => setSmallTargetK(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 bg-[#07090E] border border-slate-700 text-xs font-mono text-slate-100"
              />
            </div>
            <div className="md:col-span-4">
              <button
                onClick={runSmallCurveComparison}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Run All 5 Solvers
              </button>
            </div>
          </div>

          {smallMeta && (
            <div className="p-3 bg-[#07090E] border border-slate-800 text-xs font-mono text-cyan-300">
              {smallMeta}
            </div>
          )}

          {smallResults.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Algorithm</th>
                    <th className="py-2.5 pr-4 font-medium">Recovered k</th>
                    <th className="py-2.5 pr-4 font-medium">Q = kG Check</th>
                    <th className="py-2.5 pr-4 font-medium text-right">Group Ops</th>
                    <th className="py-2.5 pr-4 font-medium text-right">Memory</th>
                    <th className="py-2.5 font-medium text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {smallResults.map((res) => (
                    <tr key={res.algorithm}>
                      <td className="py-3 pr-4">
                        <div className="text-slate-100 font-medium">{res.algorithm}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{res.details}</div>
                      </td>
                      <td className="py-3 pr-4 font-mono text-cyan-300 tabular-nums">
                        {res.recoveredK !== null ? res.recoveredK.toString() : '—'}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs whitespace-nowrap">
                        {res.verified ? (
                          <span className="text-emerald-400">● Verified</span>
                        ) : (
                          <span className="text-rose-400">✖ Unverified</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-slate-200 tabular-nums">
                        {res.operations.toLocaleString()}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-slate-400 tabular-nums">
                        {(res.memoryBytesEstimate / 1024).toFixed(1)} KB
                      </td>
                      <td className="py-3 text-right font-mono text-slate-300 tabular-nums">
                        {res.elapsedMs.toFixed(2)} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'secp-kangaroo' && (
        <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              secp256k1 Bounded-Interval Pollard&apos;s Kangaroo (λ-Method)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Operates directly on full 256-bit secp256k1 points when scalar k is restricted to [0, 2^B].
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs text-slate-400 mb-1.5">
                Search Interval Width (2^{intervalBits})
              </label>
              <select
                value={intervalBits}
                onChange={(e) => setIntervalBits(Number(e.target.value))}
                className="w-full px-3 py-2 bg-[#07090E] border border-slate-700 text-xs font-mono text-slate-100"
              >
                {[14, 16, 18, 20, 22, 24].map((b) => (
                  <option key={b} value={b}>
                    {b}-bit interval (max {((1 << b) - 1).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs text-slate-400 mb-1.5">
                Synthetic Target Scalar k ∈ [1, 2^{intervalBits})
              </label>
              <input
                type="text"
                value={kangarooScalarInput}
                onChange={(e) => setKangarooScalarInput(e.target.value)}
                className="w-full px-3 py-2 bg-[#07090E] border border-slate-700 text-xs font-mono text-slate-100"
              />
            </div>
            <div className="md:col-span-4">
              <button
                onClick={runSecpKangaroo}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Solve Bounded secp256k1
              </button>
            </div>
          </div>

          {kangarooRes && (
            <div className="p-4 bg-[#07090E] border border-slate-800 space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between">
                <span className="text-slate-200 font-medium">{kangarooRes.algorithm}</span>
                <span className={kangarooRes.verified ? 'text-emerald-400' : 'text-rose-400'}>
                  {kangarooRes.verified ? '● Verified k_cand · G = Q_target' : '✖ Not Found'}
                </span>
              </div>
              <div className="text-cyan-300">
                Recovered Scalar k = {kangarooRes.recoveredK?.toString() ?? '—'} (
                {kangarooRes.recoveredK ? `0x${kangarooRes.recoveredK.toString(16)}` : '—'})
              </div>
              <div className="text-slate-400">
                Group Ops: {kangarooRes.operations.toLocaleString()} · Elapsed:{' '}
                {kangarooRes.elapsedMs.toFixed(1)} ms · Distinguished Point Table:{' '}
                {(kangarooRes.memoryBytesEstimate / 1024).toFixed(1)} KB
              </div>
              <div className="text-slate-300">{kangarooRes.details}</div>
            </div>
          )}
        </div>
      )}

      {tab === 'ecdsa-lll' && (
        <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              ECDSA Biased-Nonce Hidden Number Problem via LLL Lattice Reduction
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Synthesizes m secp256k1 ECDSA signatures whose ephemeral nonces k_i leak L leading zero MSBs,
              constructs Kannan&apos;s (m+2)×(m+2) embedding lattice, and runs LLL to recover the full 256-bit private scalar d.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs text-slate-400 mb-1.5">
                Leaked Zero MSBs per Nonce (L = {leakedMsbBits} bits)
              </label>
              <input
                type="range"
                min={6}
                max={20}
                value={leakedMsbBits}
                onChange={(e) => setLeakedMsbBits(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs text-slate-400 mb-1.5">
                Signature Sample Count (m = {sigCount})
              </label>
              <input
                type="range"
                min={14}
                max={42}
                value={sigCount}
                onChange={(e) => setSigCount(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
            <div className="md:col-span-4">
              <button
                onClick={runECDSALLL}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Run LLL Key Recovery
              </button>
            </div>
          </div>

          <div className="text-xs font-mono text-slate-400">
            Information-theoretic threshold: L · m = {leakedMsbBits * sigCount} leaked bits vs 256-bit secp256k1 key
            ({leakedMsbBits * sigCount > 275 ? 'Above LLL recovery threshold' : 'Below / marginal threshold'}).
          </div>

          {lllRes && (
            <div className="p-4 bg-[#07090E] border border-slate-800 space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between">
                <span className="text-slate-200 font-medium">{lllRes.algorithm}</span>
                <span className={lllRes.verified ? 'text-emerald-400' : 'text-amber-400'}>
                  {lllRes.verified ? '● Full 256-bit Key Recovered & Verified' : '▲ Safe / Need More Bias'}
                </span>
              </div>
              <div className="text-slate-400 break-all">Target Key d: {lllTargetKeyHex}</div>
              <div className="text-cyan-300 break-all">
                LLL Output d: {lllRes.recoveredK ? '0x' + lllRes.recoveredK.toString(16) : 'Not recovered'}
              </div>
              <div className="text-slate-300">
                {lllRes.details} ({lllRes.elapsedMs.toFixed(1)} ms)
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
