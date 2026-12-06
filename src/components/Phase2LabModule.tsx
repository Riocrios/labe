import { useMemo, useState } from 'react';
import { FileText, Play, RefreshCw } from 'lucide-react';
import { solvePollardKangarooSecp256k1 } from '../math/algorithms';
import { ResearchRecord } from '../math/discoveryEngine';
import {
  PHASE2_HYPOTHESES,
  analyzeGLVAlgebraicStructure,
  analyzeMultiPointInvariants,
  computeSmallCurveLatticeGeometry,
  executePhase2Hypothesis,
  solveBounded2DGLV,
  solveCenteredSymmetricKangaroo,
} from '../math/phase2Engine';
import { GENERATOR_G, SECP256K1, mod, scalarMult } from '../math/secp256k1';
import { MathTex } from './MathTex';

type Phase2Tab = 'glv-algebra' | 'multi-point' | 'lattice-geometry' | 'conjectures' | 'comparison';

interface Phase2LabModuleProps {
  records: ResearchRecord[];
  onRecordCreated: (rec: ResearchRecord) => void;
}

export function Phase2LabModule({ records, onRecordCreated }: Phase2LabModuleProps) {
  const [tab, setTab] = useState<Phase2Tab>('glv-algebra');

  // Priority 1: GLV Structure
  const glvReport = useMemo(() => analyzeGLVAlgebraicStructure(), []);

  // Priority 2: Multi-point invariants
  const [invK1, setInvK1] = useState(17);
  const [invK2, setInvK2] = useState(42);
  const invReport = useMemo(
    () => analyzeMultiPointInvariants(BigInt(invK1), BigInt(invK2)),
    [invK1, invK2]
  );

  // Priority 3: Lattice Geometry & 2D Bounded-GLV
  const [latPrime, setLatPrime] = useState(277);
  const latGeom = useMemo(() => computeSmallCurveLatticeGeometry(BigInt(latPrime)), [latPrime]);
  const [glvBoundBits, setGlvBoundBits] = useState(9);
  const [glvDemoK1, setGlvDemoK1] = useState(281);
  const [glvDemoK2, setGlvDemoK2] = useState(-177);
  const [bounded2DRes, setBounded2DRes] = useState<ReturnType<typeof solveBounded2DGLV> | null>(
    null
  );

  // Priority 4: Phase II Hypotheses
  const [selectedP2Code, setSelectedP2Code] = useState(PHASE2_HYPOTHESES[0].code);
  const [isSweepingP2, setIsSweepingP2] = useState(false);

  // Priority 5: Comparison Benchmark
  const [cmpRows, setCmpRows] = useState<
    {
      method: string;
      regime: string;
      ops: number;
      ms: number;
      verified: boolean;
      speedupType: string;
    }[]
  >([]);

  const phase2Records = useMemo(
    () => records.filter((r) => r.hypothesisCode.startsWith('H-P2-')),
    [records]
  );

  const activeP2Spec =
    PHASE2_HYPOTHESES.find((h) => h.code === selectedP2Code) ?? PHASE2_HYPOTHESES[0];
  const activeP2Result = phase2Records.find((r) => r.hypothesisCode === selectedP2Code) ?? null;

  const runSingleP2 = (code: string) => {
    const rec = executePhase2Hypothesis(code);
    onRecordCreated(rec);
  };

  const runAllP2 = async () => {
    setIsSweepingP2(true);
    for (const h of PHASE2_HYPOTHESES) {
      await new Promise((r) => setTimeout(r, 40));
      const rec = executePhase2Hypothesis(h.code);
      onRecordCreated(rec);
    }
    setIsSweepingP2(false);
  };

  const run2DPartialGLV = () => {
    const limit = 1 << glvBoundBits;
    const k1 = BigInt(Math.max(0, Math.min(limit - 1, glvDemoK1)));
    const k2 = BigInt(Math.max(-(limit - 1), Math.min(limit - 1, glvDemoK2)));
    const targetK = mod(k1 + k2 * SECP256K1.lambda, SECP256K1.n);
    const Q = scalarMult(targetK, GENERATOR_G);
    setBounded2DRes(solveBounded2DGLV(Q, glvBoundBits));
  };

  const runPhase2Comparison = () => {
    const kSym = 49123n;
    const QSym = scalarMult(kSym, GENERATOR_G);
    const stdK = solvePollardKangarooSecp256k1(QSym, 0n, 1n << 18n, 120000);
    const symK = solveCenteredSymmetricKangaroo(QSym, 1n << 17n, 120000);

    const kGlv = mod(211n + -145n * SECP256K1.lambda, SECP256K1.n);
    const QGlv = scalarMult(kGlv, GENERATOR_G);
    const glv2D = solveBounded2DGLV(QGlv, 9);

    setCmpRows([
      {
        method: "Standard Pollard's Kangaroo [0, 2¹⁸]",
        regime: 'Asymmetric Bounded Interval',
        ops: stdK.operations,
        ms: Number(stdK.elapsedMs.toFixed(2)),
        verified: stdK.verified,
        speedupType: 'Baseline O(√W)',
      },
      {
        method: 'Centered 3-Kangaroo Symmetry [−2¹⁷, +2¹⁷]',
        regime: 'Centered Symmetric Interval (±k)',
        ops: symK.operations,
        ms: Number(symK.elapsedMs.toFixed(2)),
        verified: symK.verified,
        speedupType: 'Constant Factor (~1.71√W Galbraith–Ruprai)',
      },
      {
        method: '2D Bounded-GLV Meet-in-the-Middle (B=9)',
        regime: 'Leaked GLV Half-Scalars (|k₁|,|k₂| < 2⁹)',
        ops: glv2D.operations,
        ms: Number(glv2D.elapsedMs.toFixed(2)),
        verified: glv2D.verified,
        speedupType: 'Conditional Side-Channel O(2^B)',
      },
    ]);
  };

  const downloadPhase2Report = () => {
    const lines = [
      '# GALACTIC ECC — PHASE II MATHEMATICAL RESEARCH REPORT',
      `Generated: ${new Date().toISOString()}`,
      '',
      '## 1. GLV Algebraic Structure Investigation',
      `- Legendre symbol (7 / p) on secp256k1: ${glvReport.legendre7ModP} (non-residue)`,
      `- Rational kernel ker(ψ − I)(F_p): {O} — ${glvReport.kernelImageSummary}`,
      `- Cyclotomic identities: 1+β+β² mod p = ${glvReport.cyclotomicBetaSumModP}, 1+λ+λ² mod n = ${glvReport.cyclotomicLambdaSumModN}`,
      `- Independent Lagrange-Gauss reduction converged in ${glvReport.reducedBasis.steps} steps; determinant equals n (${glvReport.reducedBasis.detEqualsN}); exact match with libsecp256k1 basis (${glvReport.reducedBasis.matchesLibsecp256k1}).`,
      '',
      '## 2. Multi-Point Invariant Discovery & Independence Audit',
      '- **Orbit Elementary Symmetric Polynomials:** e₁ ≡ 0 (mod p), e₂ ≡ 0 (mod p), e₃ ≡ y² − 7 (mod p). Mathematically dependent on Φ₃(β) = 0; yield zero independent scalar information.',
      '- **Semaev Summation Polynomial S₃(x_P, x_Q, x_R):** Verified identically 0 mod p for collinear triples. Reflects the chord-and-tangent group law; S_m degree 2^(m−2) prevents subexponential index calculus over prime F_p.',
      '',
      '## 3. Lattice Geometry & Exact Improvement Conditions',
      '- **General Black-Box 256-bit ECDLP:** Lagrange–Gauss proves ||v₁||, ||v₂|| ≈ 2¹²⁸; generic O(√n) bound holds.',
      '- **Centered Symmetric Intervals [−W/2, +W/2]:** 3-kangaroo ±Q negation symmetry achieves ~1.71√W constant-factor optimization (Galbraith–Ruprai 2010).',
      '- **Dual-Component GLV Leakage (|k₁|,|k₂| < 2^B):** 2D Meet-in-the-Middle recovers full 256-bit k in O(2^B) operations.',
      '',
      '## 4. Phase II Hypotheses & Proven Results',
      ...phase2Records.map(
        (r) =>
          `### ${r.hypothesisCode}: ${r.title}\n- Classification: ${r.classification}\n- Conclusion: ${r.conclusion}\n- Metrics: ${r.metrics
            .map((m) => `${m.label}: ${m.value}`)
            .join(' | ')}`
      ),
    ];

    const blob = new Blob([lines.join('\n\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'galactic-ecc-phase2-report.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  // SVG scale for small-curve lattice plot
  const latMaxCoord = useMemo(() => {
    const vals = [
      Math.abs(latGeom.v1[0]),
      Math.abs(latGeom.v1[1]),
      Math.abs(latGeom.v2[0]),
      Math.abs(latGeom.v2[1]),
      ...latGeom.mappedPoints.flatMap((pt) => [Math.abs(pt.k1), Math.abs(pt.k2)]),
    ];
    return Math.max(10, ...vals) * 1.15;
  }, [latGeom]);

  const toLatX = (x: number) => 240 + (x / latMaxCoord) * 200;
  const toLatY = (y: number) => 170 - (y / latMaxCoord) * 145;

  return (
    <div className="space-y-6">
      {/* Phase II Header & Sub-Navigation */}
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-cyan-400">
              Phase II · Deep Algebraic Structure, Multi-Point Invariants &amp; Lattice Geometry
            </div>
            <h1 className="text-xl font-semibold text-slate-100 mt-1">
              Phase II Advanced Mathematical Discovery Laboratory
            </h1>
          </div>
          <button
            onClick={downloadPhase2Report}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            Export Phase II Report
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#07090E] border border-slate-800 w-fit">
          {(
            [
              ['glv-algebra', '1. GLV Algebraic Structure'],
              ['multi-point', '2. Multi-Point Invariants'],
              ['lattice-geometry', '3. Lattice Geometry'],
              ['conjectures', '4. Phase II Conjectures'],
              ['comparison', '5. Algorithm Comparison'],
            ] as [Phase2Tab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                tab === id ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* PRIORITY 1: GLV ALGEBRAIC STRUCTURE */}
      {tab === 'glv-algebra' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-6 border border-slate-800 bg-[#0D111A] p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-100">
                Endomorphism Kernel, Image &amp; Cyclotomic Ring Structure
              </h2>
              <div className="p-4 bg-[#07090E] border border-slate-800 overflow-x-auto">
                <MathTex
                  display
                  latex={"\\Phi_3(\\psi) = \\psi^2 + \\psi + I = 0, \\quad \\left(\\frac{7}{p}\\right) = -1 \\implies \\ker(\\psi - I)(\\mathbb{F}_p) = \\{\\mathcal{O}\\}"}
                />
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">{glvReport.kernelImageSummary}</p>
              <div className="grid grid-cols-2 gap-3 text-xs font-mono pt-2">
                <div className="p-3 bg-[#07090E] border border-slate-800">
                  <div className="text-slate-400">Legendre (7 / p)</div>
                  <div className="mt-1 text-cyan-400 text-sm">
                    {glvReport.legendre7ModP} (Quadratic Non-Residue)
                  </div>
                </div>
                <div className="p-3 bg-[#07090E] border border-slate-800">
                  <div className="text-slate-400">1 + β + β² (mod p)</div>
                  <div className="mt-1 text-emerald-400 text-sm">
                    {glvReport.cyclotomicBetaSumModP} (Exact)
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 border border-slate-800 bg-[#0D111A] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-100">
                  Constructive Lagrange–Gauss Basis Derivation
                </h2>
                <span className="text-xs font-mono text-emerald-400">
                  {glvReport.reducedBasis.matchesLibsecp256k1
                    ? '● Matches libsecp256k1'
                    : '● Independent Basis'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Reduced directly from kernel lattice L = ⟨(n, 0), (−λ, 1)⟩ in{' '}
                {glvReport.reducedBasis.steps} iterations:
              </p>
              <div className="space-y-2 text-xs font-mono">
                <div className="p-3 bg-[#07090E] border border-slate-800 break-all">
                  <div className="text-slate-400 mb-1">
                    v₁ ({glvReport.reducedBasis.v1NormBits}-bit norm)
                  </div>
                  <div className="text-cyan-300">
                    ({glvReport.reducedBasis.v1[0].toString()},{' '}
                    {glvReport.reducedBasis.v1[1].toString()})
                  </div>
                </div>
                <div className="p-3 bg-[#07090E] border border-slate-800 break-all">
                  <div className="text-slate-400 mb-1">
                    v₂ ({glvReport.reducedBasis.v2NormBits}-bit norm)
                  </div>
                  <div className="text-cyan-300">
                    ({glvReport.reducedBasis.v2[0].toString()},{' '}
                    {glvReport.reducedBasis.v2[1].toString()})
                  </div>
                </div>
                <div className="p-3 bg-[#07090E] border border-slate-800 flex justify-between">
                  <span className="text-slate-400">|det(v₁, v₂)| == n</span>
                  <span className="text-emerald-400">
                    {glvReport.reducedBasis.detEqualsN ? 'Verified Exact' : 'Mismatch'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRIORITY 2: MULTI-POINT INVARIANTS */}
      {tab === 'multi-point' && (
        <div className="space-y-6">
          <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  Multi-Point Algebraic Invariant &amp; Semaev S₃ Evaluator
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Evaluates orbit symmetric polynomials and Semaev&apos;s 3-point summation polynomial
                  on P = k₁G, Q = k₂G, R = −(P + Q) directly over secp256k1.
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <label className="flex items-center gap-2 text-slate-300">
                  k₁:
                  <input
                    type="number"
                    min={1}
                    value={invK1}
                    onChange={(e) => setInvK1(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 px-2 py-1.5 bg-[#07090E] border border-slate-700 font-mono text-cyan-300"
                  />
                </label>
                <label className="flex items-center gap-2 text-slate-300">
                  k₂:
                  <input
                    type="number"
                    min={1}
                    value={invK2}
                    onChange={(e) => setInvK2(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 px-2 py-1.5 bg-[#07090E] border border-slate-700 font-mono text-cyan-300"
                  />
                </label>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Candidate Invariant</th>
                    <th className="py-2.5 pr-4 font-medium">secp256k1 Residual (mod p)</th>
                    <th className="py-2.5 pr-4 font-medium">Independence Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  <tr>
                    <td className="py-3 pr-4 font-mono text-slate-100">
                      e₁ = x(P) + x(ψP) + x(ψ²P)
                    </td>
                    <td className="py-3 pr-4 font-mono text-emerald-400">
                      {invReport.e1OrbitSum.toString()}
                    </td>
                    <td className="py-3 text-slate-300">
                      Dependent on Φ₃(β) = 0; identically 0 for every point (null discriminator).
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-mono text-slate-100">
                      e₂ = Σ x(ψⁱP)x(ψʲP)
                    </td>
                    <td className="py-3 pr-4 font-mono text-emerald-400">
                      {invReport.e2OrbitPairwise.toString()}
                    </td>
                    <td className="py-3 text-slate-300">
                      Dependent on (β+β²+β³)x² = (1+β+β²)x² ≡ 0; carries zero scalar entropy.
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-mono text-slate-100">
                      e₃ − (y² − 7)
                    </td>
                    <td className="py-3 pr-4 font-mono text-emerald-400">
                      {invReport.e3MinusY2Plus7.toString()}
                    </td>
                    <td className="py-3 text-slate-300">
                      Reduces identically to curve equation x³ = y² − 7 (no new scalar relation).
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-mono text-slate-100">
                      Semaev S₃(x_P, x_Q, x_R)
                    </td>
                    <td className="py-3 pr-4 font-mono text-emerald-400">
                      {invReport.semaevS3Residual.toString()}
                    </td>
                    <td className="py-3 text-slate-300">
                      Exact consequence of chord-and-tangent group law; S_m degree 2^(m−2) blocks prime-field index calculus.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PRIORITY 3: LATTICE GEOMETRY */}
      {tab === 'lattice-geometry' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-6 border border-slate-800 bg-[#0D111A] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-100">
                  2D GLV Fundamental Parallelepiped &amp; Babai Region
                </h2>
                <select
                  value={latPrime}
                  onChange={(e) => setLatPrime(Number(e.target.value))}
                  className="px-2.5 py-1 bg-[#07090E] border border-slate-700 text-xs font-mono text-cyan-300"
                >
                  <option value={163}>E(F_163) · ord=139</option>
                  <option value={277}>E(F_277) · ord=273</option>
                  <option value={1069}>E(F_1069) · ord=1057</option>
                </select>
              </div>

              <div className="bg-[#07090E] border border-slate-800 p-2">
                <svg viewBox="0 0 480 340" className="w-full h-[300px]">
                  <line x1={20} x2={460} y1={170} y2={170} stroke="#1e293b" />
                  <line x1={240} x2={240} y1={15} y2={325} stroke="#1e293b" />

                  {/* Fundamental parallelepiped centered around origin */}
                  <polygon
                    fill="#06b6d4"
                    fillOpacity={0.08}
                    stroke="#06b6d4"
                    strokeOpacity={0.45}
                    points={[
                      [
                        toLatX((-latGeom.v1[0] - latGeom.v2[0]) / 2),
                        toLatY((-latGeom.v1[1] - latGeom.v2[1]) / 2),
                      ],
                      [
                        toLatX((latGeom.v1[0] - latGeom.v2[0]) / 2),
                        toLatY((latGeom.v1[1] - latGeom.v2[1]) / 2),
                      ],
                      [
                        toLatX((latGeom.v1[0] + latGeom.v2[0]) / 2),
                        toLatY((latGeom.v1[1] + latGeom.v2[1]) / 2),
                      ],
                      [
                        toLatX((-latGeom.v1[0] + latGeom.v2[0]) / 2),
                        toLatY((-latGeom.v1[1] + latGeom.v2[1]) / 2),
                      ],
                    ]
                      .map((p) => p.join(','))
                      .join(' ')}
                  />

                  {/* Basis vectors v1 and v2 */}
                  <line
                    x1={240}
                    y1={170}
                    x2={toLatX(latGeom.v1[0])}
                    y2={toLatY(latGeom.v1[1])}
                    stroke="#22d3ee"
                    strokeWidth={2}
                  />
                  <line
                    x1={240}
                    y1={170}
                    x2={toLatX(latGeom.v2[0])}
                    y2={toLatY(latGeom.v2[1])}
                    stroke="#f59e0b"
                    strokeWidth={2}
                  />

                  {/* Babai-mapped scalars (k1, k2) */}
                  {latGeom.mappedPoints.map((pt) => (
                    <circle
                      key={pt.k}
                      cx={toLatX(pt.k1)}
                      cy={toLatY(pt.k2)}
                      r={2.5}
                      fill="#10b981"
                      fillOpacity={0.8}
                    />
                  ))}
                </svg>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                <div className="p-2 bg-[#07090E] border border-slate-800">
                  v₁ = ({latGeom.v1[0]}, {latGeom.v1[1]})
                </div>
                <div className="p-2 bg-[#07090E] border border-slate-800">
                  v₂ = ({latGeom.v2[0]}, {latGeom.v2[1]})
                </div>
                <div className="p-2 bg-[#07090E] border border-slate-800">
                  Orth. Defect: {latGeom.orthogonalityDefect}
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 border border-slate-800 bg-[#0D111A] p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-100">
                2D Bounded-GLV Partial-Information Recovery (secp256k1)
              </h2>
              <p className="text-xs text-slate-400">
                Tests Condition C: when side-channel leakage restricts both GLV components{' '}
                <span className="font-mono">|k₁|, |k₂| &lt; 2^B</span>, 2D Meet-in-the-Middle recovers
                a full 256-bit scalar <span className="font-mono">k = k₁ + k₂λ mod n</span> in{' '}
                <span className="font-mono">O(2^B)</span> operations.
              </p>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Bound B (bits)</label>
                  <select
                    value={glvBoundBits}
                    onChange={(e) => setGlvBoundBits(Number(e.target.value))}
                    className="w-full px-2.5 py-2 bg-[#07090E] border border-slate-700 text-xs font-mono text-slate-100"
                  >
                    {[7, 8, 9, 10, 11].map((b) => (
                      <option key={b} value={b}>
                        B = {b} bits
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Secret k₁ (≥ 0)</label>
                  <input
                    type="number"
                    value={glvDemoK1}
                    onChange={(e) => setGlvDemoK1(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 bg-[#07090E] border border-slate-700 text-xs font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Secret k₂ (signed)</label>
                  <input
                    type="number"
                    value={glvDemoK2}
                    onChange={(e) => setGlvDemoK2(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 bg-[#07090E] border border-slate-700 text-xs font-mono text-slate-100"
                  />
                </div>
              </div>

              <button
                onClick={run2DPartialGLV}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Run 2D Partial-GLV Recovery
              </button>

              {bounded2DRes && (
                <div className="p-3.5 bg-[#07090E] border border-slate-800 space-y-1.5 text-xs font-mono">
                  <div className={bounded2DRes.verified ? 'text-emerald-400' : 'text-rose-400'}>
                    {bounded2DRes.verified
                      ? '● Verified Full 256-bit Recovery (k_cand · G = Q)'
                      : '✖ Outside Bound'}
                  </div>
                  <div className="text-cyan-300">
                    Recovered (k₁, k₂) = ({bounded2DRes.k1?.toString() ?? '—'},{' '}
                    {bounded2DRes.k2?.toString() ?? '—'})
                  </div>
                  <div className="text-slate-300 break-all">
                    k = 0x{bounded2DRes.recoveredK?.toString(16) ?? '—'}
                  </div>
                  <div className="text-slate-400">
                    Ops: {bounded2DRes.operations.toLocaleString()} · Time:{' '}
                    {bounded2DRes.elapsedMs.toFixed(2)} ms
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PRIORITY 4: PHASE II CONJECTURES */}
      {tab === 'conjectures' && (
        <div className="space-y-6">
          <div className="border border-slate-800 bg-[#0D111A] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Phase II Hypothesis &amp; Conjecture Runner
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Every hypothesis passes through small-field testing, secp256k1 vectors, counterexample
                search, and persistent logging.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={() => runSingleP2(selectedP2Code)}
                disabled={isSweepingP2}
                className="px-3.5 py-2 text-xs font-medium border border-slate-700 text-slate-100 hover:bg-slate-800 cursor-pointer"
              >
                Test {selectedP2Code}
              </button>
              <button
                onClick={runAllP2}
                disabled={isSweepingP2}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSweepingP2 ? 'animate-spin' : ''}`} />
                Evaluate All 6 Phase II Hypotheses
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 border border-slate-800 bg-[#0D111A] p-5 space-y-2">
              {PHASE2_HYPOTHESES.map((h) => {
                const ran = phase2Records.find((r) => r.hypothesisCode === h.code);
                return (
                  <button
                    key={h.code}
                    onClick={() => setSelectedP2Code(h.code)}
                    className={`w-full text-left p-3 border transition-colors cursor-pointer ${
                      selectedP2Code === h.code
                        ? 'border-cyan-500 bg-[#07090E]'
                        : 'border-slate-800 bg-[#07090E]/50 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-cyan-400">{h.code}</span>
                      {ran && (
                        <span className={ran.status === 'verified' ? 'text-emerald-400' : 'text-rose-400'}>
                          {ran.classification}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-sm font-medium text-slate-100">{h.title}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{h.domain}</div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7 border border-slate-800 bg-[#0D111A] p-6 space-y-4">
              <div className="text-xs font-mono text-cyan-400">
                {activeP2Spec.code} · {activeP2Spec.domain}
              </div>
              <h3 className="text-lg font-semibold text-slate-100">{activeP2Spec.title}</h3>
              <div className="p-3.5 bg-[#07090E] border border-slate-800 overflow-x-auto">
                <MathTex display latex={activeP2Spec.formulationLatex} />
              </div>
              <div className="text-xs text-slate-400">
                Assumptions: <span className="text-slate-300">{activeP2Spec.assumptions}</span>
              </div>

              {activeP2Result ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {activeP2Result.metrics.map((m) => (
                      <div key={m.label} className="p-2.5 bg-[#07090E] border border-slate-800">
                        <div className="text-[11px] text-slate-400">{m.label}</div>
                        <div className="mt-1 text-xs font-mono text-slate-100">{m.value}</div>
                      </div>
                    ))}
                  </div>
                  <div className="p-3.5 bg-[#07090E] border border-slate-800 text-xs space-y-1">
                    <div className="text-emerald-400 font-mono">{activeP2Result.classification}</div>
                    <div className="text-slate-200">{activeP2Result.conclusion}</div>
                    <div className="text-slate-400">{activeP2Result.literatureComparison}</div>
                  </div>
                </div>
              ) : (
                <div className="p-6 bg-[#07090E] border border-slate-800 text-center text-xs text-slate-400">
                  Click &quot;Test {activeP2Spec.code}&quot; or &quot;Evaluate All 6 Phase II Hypotheses&quot; to run verification.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PRIORITY 5: ALGORITHM COMPARISON */}
      {tab === 'comparison' && (
        <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Phase II Algorithm Comparison (Constant-Factor vs Conditional Regimes)
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Separates genuine constant-factor equivalence-class gains from conditional
                side-channel leakage models without conflating either with an asymptotic break.
              </p>
            </div>
            <button
              onClick={runPhase2Comparison}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Run Comparative Benchmark
            </button>
          </div>

          {cmpRows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Algorithm</th>
                    <th className="py-2.5 pr-4 font-medium">Required Assumption</th>
                    <th className="py-2.5 pr-4 font-medium">Speedup Category</th>
                    <th className="py-2.5 pr-4 font-medium text-right">Group Ops</th>
                    <th className="py-2.5 pr-4 font-medium text-right">Time</th>
                    <th className="py-2.5 font-medium text-right">Q = kG Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {cmpRows.map((row) => (
                    <tr key={row.method}>
                      <td className="py-3 pr-4 font-medium text-slate-100">{row.method}</td>
                      <td className="py-3 pr-4 text-slate-300">{row.regime}</td>
                      <td className="py-3 pr-4 font-mono text-cyan-300">{row.speedupType}</td>
                      <td className="py-3 pr-4 text-right font-mono text-slate-200 tabular-nums">
                        {row.ops.toLocaleString()}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-slate-300 tabular-nums">
                        {row.ms} ms
                      </td>
                      <td className="py-3 text-right font-mono text-emerald-400">
                        {row.verified ? '● Verified' : '✖ Failed'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
