import { useMemo, useState } from 'react';
import { enumerateSmallCurve, smallPointAdd, smallScalarMult } from '../math/smallField';

const SAMPLE_PRIMES = [17, 29, 43, 67, 97, 131, 199];

export function VisualizerModule() {
  const [mode, setMode] = useState<'real' | 'finite'>('finite');
  // Real curve parameters: P=(x1, sqrt(x1^3+7)), Q=(x2, sqrt(x2^3+7))
  const [x1, setX1] = useState(-1.4);
  const [x2, setX2] = useState(0.9);
  const [y1Sign, setY1Sign] = useState<1 | -1>(1);
  const [y2Sign, setY2Sign] = useState<1 | -1>(1);

  // Finite field parameters
  const [prime, setPrime] = useState(43);
  const [orbitSteps, setOrbitSteps] = useState(12);
  const [showEndomorphism, setShowEndomorphism] = useState(true);
  const [hoveredPt, setHoveredPt] = useState<{ x: number; y: number; k?: number } | null>(null);

  // Real curve SVG computation
  const realGeom = useMemo(() => {
    const minX = -Math.cbrt(7); // ≈ -1.9129
    const safeX1 = Math.max(minX + 0.02, x1);
    const safeX2 = Math.max(minX + 0.02, x2);
    const y1 = y1Sign * Math.sqrt(Math.max(0, safeX1 ** 3 + 7));
    const y2 = y2Sign * Math.sqrt(Math.max(0, safeX2 ** 3 + 7));

    let slope = 0;
    let x3 = 0;
    let y3 = 0;
    let validAdd = true;

    if (Math.abs(safeX1 - safeX2) < 1e-4) {
      if (Math.abs(y1 + y2) < 1e-4) {
        validAdd = false;
      } else {
        slope = (3 * safeX1 * safeX1) / (2 * y1);
        x3 = slope * slope - 2 * safeX1;
        y3 = slope * (safeX1 - x3) - y1;
      }
    } else {
      slope = (y2 - y1) / (safeX2 - safeX1);
      x3 = slope * slope - safeX1 - safeX2;
      y3 = slope * (safeX1 - x3) - y1;
    }

    // Build upper and lower curve paths for x in [minX, 3.8]
    const upperPts: string[] = [];
    const lowerPts: string[] = [];
    const steps = 160;
    for (let i = 0; i <= steps; i++) {
      const cx = minX + (i / steps) * (3.8 - minX);
      const cy = Math.sqrt(Math.max(0, cx ** 3 + 7));
      upperPts.push(`${cx},${cy}`);
      lowerPts.unshift(`${cx},${-cy}`);
    }

    return {
      P: { x: safeX1, y: y1 },
      Q: { x: safeX2, y: y2 },
      Rneg: { x: x3, y: -y3 },
      R: { x: x3, y: y3 },
      slope,
      validAdd,
      curvePathPts: [...lowerPts, ...upperPts],
    };
  }, [x1, x2, y1Sign, y2Sign]);

  // Finite-field curve enumeration
  const finiteData = useMemo(() => {
    const p = BigInt(prime);
    const enumRes = enumerateSmallCurve(p, 0n, 7n);
    const orbitMap = new Map<string, number>();
    const orbitPts: { x: number; y: number; k: number }[] = [];
    const maxK = Math.min(orbitSteps, Number(enumRes.generatorOrder) - 1);

    for (let k = 1; k <= maxK; k++) {
      const pt = smallScalarMult(BigInt(k), enumRes.generator, enumRes.curve);
      if (!pt.infinity) {
        const key = `${pt.x},${pt.y}`;
        if (!orbitMap.has(key)) orbitMap.set(key, k);
        orbitPts.push({ x: Number(pt.x), y: Number(pt.y), k });
      }
    }

    // Highlight GLV endomorphism orbit of G: {±G, ±ψ(G), ±ψ²(G)}
    const endoSet = new Set<string>();
    if (enumRes.beta !== null) {
      const g = enumRes.generator;
      const gx1 = (g.x * enumRes.beta) % p;
      const gx2 = (gx1 * enumRes.beta) % p;
      for (const xx of [g.x, gx1, gx2]) {
        endoSet.add(`${xx},${g.y}`);
        endoSet.add(`${xx},${p - g.y}`);
      }
    }

    // Also compute P + Q example for G + 2G = 3G
    const g2 = smallPointAdd(enumRes.generator, enumRes.generator, enumRes.curve);

    return {
      enumRes,
      orbitMap,
      orbitPts,
      endoSet,
      g2,
    };
  }, [prime, orbitSteps]);

  // Coordinate mapping for real SVG (viewBox 0..760 x 0..420, math x in [-3, 4], y in [-8, 8])
  const toSvgX = (mx: number) => ((mx + 3) / 7) * 760;
  const toSvgY = (my: number) => (1 - (my + 8) / 16) * 420;

  return (
    <div className="space-y-6">
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">
              Elliptic-Curve Geometric &amp; Finite-Field Visualizer
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Explore the continuous chord-and-tangent law over <span className="font-mono">R</span> and
              discrete point lattices, subgroup orbits, and <span className="font-mono">p ≡ 1 (mod 3)</span>{' '}
              endomorphism symmetries over <span className="font-mono">F_p</span>.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#07090E] border border-slate-800 shrink-0">
            <button
              onClick={() => setMode('finite')}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                mode === 'finite' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Finite Field E(F_p)
            </button>
            <button
              onClick={() => setMode('real')}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                mode === 'real' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Real Curve E(R)
            </button>
          </div>
        </div>
      </div>

      {mode === 'finite' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-4 border border-slate-800 bg-[#0D111A] p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-100">Finite-Field Controls</h2>

            <div className="space-y-2">
              <label className="block text-xs text-slate-400">Prime Modulus p</label>
              <div className="grid grid-cols-4 gap-1.5">
                {SAMPLE_PRIMES.map((pr) => (
                  <button
                    key={pr}
                    onClick={() => setPrime(pr)}
                    className={`py-1.5 text-xs font-mono border cursor-pointer ${
                      prime === pr
                        ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                        : 'bg-[#07090E] text-slate-300 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {pr}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Subgroup Orbit Steps (kG)</span>
                <span className="font-mono text-cyan-400 tabular-nums">{orbitSteps}</span>
              </div>
              <input
                type="range"
                min={2}
                max={Math.min(40, Number(finiteData.enumRes.generatorOrder) - 1)}
                value={orbitSteps}
                onChange={(e) => setOrbitSteps(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showEndomorphism}
                onChange={(e) => setShowEndomorphism(e.target.checked)}
                className="accent-cyan-400"
              />
              Highlight 6-fold GLV orbit {finiteData.enumRes.beta ? `(β=${finiteData.enumRes.beta})` : '(p ≢ 1 mod 3)'}
            </label>

            <div className="pt-4 border-t border-slate-800 space-y-2 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-slate-400">Group Order #E(F_{prime})</span>
                <span className="text-slate-100">{finiteData.enumRes.groupOrder.toString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Hasse Interval</span>
                <span className="text-slate-300">
                  [{finiteData.enumRes.hasseMin}, {finiteData.enumRes.hasseMax}]
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Frobenius Trace t</span>
                <span className="text-slate-300">{finiteData.enumRes.frobeniusTrace}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Generator G</span>
                <span className="text-cyan-400">
                  ({finiteData.enumRes.generator.x.toString()}, {finiteData.enumRes.generator.y.toString()})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">ord(G)</span>
                <span className="text-slate-100">{finiteData.enumRes.generatorOrder.toString()}</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 border border-slate-800 bg-[#0D111A] p-6 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-slate-300">
                Affine Lattice E(F_{prime}): y² ≡ x³ + 7 (mod {prime})
              </span>
              <span className="font-mono text-cyan-400 tabular-nums">
                {hoveredPt
                  ? `(${hoveredPt.x}, ${hoveredPt.y})${hoveredPt.k ? ` = ${hoveredPt.k}G` : ''}`
                  : 'Hover point for coordinates'}
              </span>
            </div>

            <div className="bg-[#07090E] border border-slate-800 p-2">
              <svg
                viewBox="0 0 700 440"
                className="w-full h-[390px] cursor-crosshair select-none"
              >
                {/* Symmetry horizontal line y = p / 2 */}
                <line
                  x1={40}
                  x2={680}
                  y1={220}
                  y2={220}
                  stroke="#1e293b"
                  strokeDasharray="4 4"
                />
                <text x={45} y={214} fill="#64748b" fontSize="10" fontFamily="monospace">
                  y = p/2 reflection axis (P vs −P)
                </text>

                {/* Axes */}
                <line x1={40} x2={680} y1={410} y2={410} stroke="#334155" />
                <line x1={40} x2={40} y1={20} y2={410} stroke="#334155" />

                {/* Orbit trajectory segments */}
                {finiteData.orbitPts.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#06b6d4"
                    strokeOpacity={0.35}
                    strokeWidth={1.2}
                    points={finiteData.orbitPts
                      .map((pt) => {
                        const sx = 40 + (pt.x / (prime - 1)) * 630;
                        const sy = 410 - (pt.y / (prime - 1)) * 380;
                        return `${sx},${sy}`;
                      })
                      .join(' ')}
                  />
                )}

                {/* All affine points */}
                {finiteData.enumRes.points.map((pt) => {
                  const px = Number(pt.x);
                  const py = Number(pt.y);
                  const sx = 40 + (px / (prime - 1)) * 630;
                  const sy = 410 - (py / (prime - 1)) * 380;
                  const key = `${px},${py}`;
                  const kVal = finiteData.orbitMap.get(key);
                  const isEndo = showEndomorphism && finiteData.endoSet.has(key);

                  return (
                    <g
                      key={key}
                      onMouseEnter={() => setHoveredPt({ x: px, y: py, k: kVal })}
                      onMouseLeave={() => setHoveredPt(null)}
                    >
                      {isEndo && (
                        <circle
                          cx={sx}
                          cy={sy}
                          r={8}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth={1.5}
                        />
                      )}
                      <circle
                        cx={sx}
                        cy={sy}
                        r={kVal !== undefined ? 4.5 : 3}
                        fill={kVal === 1 ? '#22d3ee' : kVal !== undefined ? '#06b6d4' : '#475569'}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className="flex flex-wrap items-center gap-6 text-xs text-slate-400">
              <span>Cyan trail: Cyclic subgroup orbit kG (k = 1…{orbitSteps})</span>
              <span>Amber ring: 6-fold GLV endomorphism orbit of G</span>
              <span>Slate dots: Remaining affine points</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-4 border border-slate-800 bg-[#0D111A] p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-100">Continuous E(R) Controls</h2>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Point P x-coordinate</span>
                <span className="font-mono text-cyan-400 tabular-nums">{realGeom.P.x.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={-1.88}
                max={2.8}
                step={0.02}
                value={x1}
                onChange={(e) => setX1(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => setY1Sign(1)}
                  className={`flex-1 py-1 text-xs border cursor-pointer ${
                    y1Sign === 1 ? 'bg-slate-800 text-white border-slate-600' : 'border-slate-800 text-slate-400'
                  }`}
                >
                  +y branch
                </button>
                <button
                  onClick={() => setY1Sign(-1)}
                  className={`flex-1 py-1 text-xs border cursor-pointer ${
                    y1Sign === -1 ? 'bg-slate-800 text-white border-slate-600' : 'border-slate-800 text-slate-400'
                  }`}
                >
                  −y branch
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Point Q x-coordinate</span>
                <span className="font-mono text-amber-400 tabular-nums">{realGeom.Q.x.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={-1.88}
                max={2.8}
                step={0.02}
                value={x2}
                onChange={(e) => setX2(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => setY2Sign(1)}
                  className={`flex-1 py-1 text-xs border cursor-pointer ${
                    y2Sign === 1 ? 'bg-slate-800 text-white border-slate-600' : 'border-slate-800 text-slate-400'
                  }`}
                >
                  +y branch
                </button>
                <button
                  onClick={() => setY2Sign(-1)}
                  className={`flex-1 py-1 text-xs border cursor-pointer ${
                    y2Sign === -1 ? 'bg-slate-800 text-white border-slate-600' : 'border-slate-800 text-slate-400'
                  }`}
                >
                  −y branch
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-2 text-xs font-mono">
              <div>
                <span className="text-slate-400">P = </span>
                <span className="text-cyan-400">
                  ({realGeom.P.x.toFixed(3)}, {realGeom.P.y.toFixed(3)})
                </span>
              </div>
              <div>
                <span className="text-slate-400">Q = </span>
                <span className="text-amber-400">
                  ({realGeom.Q.x.toFixed(3)}, {realGeom.Q.y.toFixed(3)})
                </span>
              </div>
              <div>
                <span className="text-slate-400">P + Q = </span>
                <span className="text-emerald-400">
                  {realGeom.validAdd
                    ? `(${realGeom.R.x.toFixed(3)}, ${realGeom.R.y.toFixed(3)})`
                    : 'Point at Infinity O'}
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 border border-slate-800 bg-[#0D111A] p-6">
            <div className="bg-[#07090E] border border-slate-800 p-2">
              <svg viewBox="0 0 760 420" className="w-full h-[390px]">
                {/* Axes */}
                <line x1={0} x2={760} y1={toSvgY(0)} y2={toSvgY(0)} stroke="#1e293b" />
                <line x1={toSvgX(0)} x2={toSvgX(0)} y1={0} y2={420} stroke="#1e293b" />

                {/* Curve y^2 = x^3 + 7 */}
                <polyline
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth={2}
                  points={realGeom.curvePathPts
                    .map((pair) => {
                      const [mx, my] = pair.split(',').map(Number);
                      return `${toSvgX(mx)},${toSvgY(my)}`;
                    })
                    .join(' ')}
                />

                {/* Secant / Tangent line */}
                {realGeom.validAdd && (
                  <>
                    <line
                      x1={toSvgX(-3)}
                      y1={toSvgY(realGeom.P.y + realGeom.slope * (-3 - realGeom.P.x))}
                      x2={toSvgX(4)}
                      y2={toSvgY(realGeom.P.y + realGeom.slope * (4 - realGeom.P.x))}
                      stroke="#06b6d4"
                      strokeOpacity={0.5}
                      strokeWidth={1.5}
                    />
                    <line
                      x1={toSvgX(realGeom.R.x)}
                      y1={toSvgY(realGeom.Rneg.y)}
                      x2={toSvgX(realGeom.R.x)}
                      y2={toSvgY(realGeom.R.y)}
                      stroke="#10b981"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                    <circle cx={toSvgX(realGeom.Rneg.x)} cy={toSvgY(realGeom.Rneg.y)} r={4} fill="#64748b" />
                    <circle cx={toSvgX(realGeom.R.x)} cy={toSvgY(realGeom.R.y)} r={5.5} fill="#10b981" />
                    <text
                      x={toSvgX(realGeom.R.x) + 8}
                      y={toSvgY(realGeom.R.y) - 6}
                      fill="#10b981"
                      fontSize="11"
                      fontFamily="monospace"
                    >
                      P+Q
                    </text>
                  </>
                )}

                <circle cx={toSvgX(realGeom.P.x)} cy={toSvgY(realGeom.P.y)} r={5.5} fill="#06b6d4" />
                <text
                  x={toSvgX(realGeom.P.x) + 8}
                  y={toSvgY(realGeom.P.y) - 6}
                  fill="#06b6d4"
                  fontSize="11"
                  fontFamily="monospace"
                >
                  P
                </text>

                <circle cx={toSvgX(realGeom.Q.x)} cy={toSvgY(realGeom.Q.y)} r={5.5} fill="#f59e0b" />
                <text
                  x={toSvgX(realGeom.Q.x) + 8}
                  y={toSvgY(realGeom.Q.y) + 14}
                  fill="#f59e0b"
                  fontSize="11"
                  fontFamily="monospace"
                >
                  Q
                </text>
              </svg>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
