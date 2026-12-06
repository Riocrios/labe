import { useMemo, useState } from 'react';
import {
  GENERATOR_G,
  SECP256K1,
  computeWNAF,
  glvDecompose,
  jacobianDouble,
  jacobianToAffine,
  mod,
  padHex64,
  scalarMult,
  toJacobian,
  toProjective,
} from '../math/secp256k1';

export function CoordinateLabModule() {
  const [scalarInput, setScalarInput] = useState('0x1a2b3c4d5e6f778899aabbccddeeff01');
  const [zScaleInput, setZScaleInput] = useState('0x07');
  const [wnafWidth, setWnafWidth] = useState(4);
  const [converterVal, setConverterVal] = useState('255');
  const [converterBase, setConverterBase] = useState<'dec' | 'hex'>('dec');

  const parsedScalar = useMemo(() => {
    try {
      const clean = scalarInput.trim();
      if (!clean) return 1n;
      const val =
        clean.startsWith('0x') || /[a-fA-F]/.test(clean)
          ? BigInt(clean.startsWith('0x') ? clean : '0x' + clean)
          : BigInt(clean);
      return mod(val, SECP256K1.n) || 1n;
    } catch {
      return null;
    }
  }, [scalarInput]);

  const parsedZ = useMemo(() => {
    try {
      const clean = zScaleInput.trim();
      if (!clean) return 1n;
      const val =
        clean.startsWith('0x') || /[a-fA-F]/.test(clean)
          ? BigInt(clean.startsWith('0x') ? clean : '0x' + clean)
          : BigInt(clean);
      return mod(val, SECP256K1.p) || 1n;
    } catch {
      return 1n;
    }
  }, [zScaleInput]);

  const labData = useMemo(() => {
    if (parsedScalar === null) return null;
    const affine = scalarMult(parsedScalar, GENERATOR_G);
    // Projective (X:Y:Z) with x = X/Z, y = Y/Z
    const proj = toProjective(affine, parsedZ);
    // Jacobian (X:Y:Z) with x = X/Z^2, y = Y/Z^3
    const z2 = (parsedZ * parsedZ) % SECP256K1.p;
    const z3 = (z2 * parsedZ) % SECP256K1.p;
    const jacScaled = {
      X: (affine.x * z2) % SECP256K1.p,
      Y: (affine.y * z3) % SECP256K1.p,
      Z: parsedZ,
    };
    const jacDoubled = jacobianDouble(toJacobian(affine));
    const doubledAffine = jacobianToAffine(jacDoubled);
    const direct2Q = scalarMult(mod(parsedScalar * 2n, SECP256K1.n), GENERATOR_G);
    const doublingMatch =
      doubledAffine.x === direct2Q.x && doubledAffine.y === direct2Q.y;

    const glv = glvDecompose(parsedScalar);
    const wnaf = computeWNAF(parsedScalar, wnafWidth);

    return {
      affine,
      proj,
      jacScaled,
      jacDoubled,
      doublingMatch,
      glv,
      wnaf,
    };
  }, [parsedScalar, parsedZ, wnafWidth]);

  const converted = useMemo(() => {
    try {
      const clean = converterVal.trim().replace(/^0x/i, '');
      if (!clean) return null;
      const num = converterBase === 'hex' ? BigInt('0x' + clean) : BigInt(clean);
      return {
        dec: num.toString(10),
        hex: '0x' + num.toString(16),
        bin: num.toString(2),
        modP: '0x' + padHex64(mod(num, SECP256K1.p)),
        modN: '0x' + padHex64(mod(num, SECP256K1.n)),
        bits: num === 0n ? 1 : (num < 0n ? -num : num).toString(2).length,
      };
    } catch {
      return null;
    }
  }, [converterVal, converterBase]);

  return (
    <div className="space-y-6">
      {/* Scalar & Coordinate System Controls */}
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-5">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">
            Coordinate &amp; Scalar Representation Laboratory
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Inspects Affine, Projective, and Jacobian point encodings alongside GLV Babai lattice
            decomposition and width-w Non-Adjacent Form (w-NAF) scalar representations.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-6">
            <label className="block text-xs text-slate-400 mb-1.5">
              Target Scalar k (Hex or Decimal, reduced mod n)
            </label>
            <input
              type="text"
              value={scalarInput}
              onChange={(e) => setScalarInput(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#07090E] border border-slate-700 focus:border-cyan-500 focus:outline-none text-xs font-mono text-slate-100"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs text-slate-400 mb-1.5">
              Projective / Jacobian Z Factor
            </label>
            <input
              type="text"
              value={zScaleInput}
              onChange={(e) => setZScaleInput(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#07090E] border border-slate-700 focus:border-cyan-500 focus:outline-none text-xs font-mono text-slate-100"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs text-slate-400 mb-1.5">w-NAF Window Width</label>
            <select
              value={wnafWidth}
              onChange={(e) => setWnafWidth(Number(e.target.value))}
              className="w-full px-3.5 py-2 bg-[#07090E] border border-slate-700 focus:border-cyan-500 focus:outline-none text-xs font-mono text-slate-100"
            >
              {[2, 3, 4, 5].map((w) => (
                <option key={w} value={w}>
                  w = {w} ({w === 2 ? 'Standard NAF' : 'Windowed NAF'})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {labData && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Point Coordinate Systems */}
          <div className="lg:col-span-6 border border-slate-800 bg-[#0D111A] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-100">
                Point Coordinate Transformations
              </h2>
              <span className="text-xs font-mono text-emerald-400">
                {labData.doublingMatch ? '● Jacobian 2Q Verified' : '✖ Mismatch'}
              </span>
            </div>

            <div className="space-y-3 text-xs font-mono">
              <div className="p-3 bg-[#07090E] border border-slate-800 space-y-1">
                <div className="text-cyan-400 font-medium">Affine (x, y)</div>
                <div className="text-slate-300 break-all">x: 0x{padHex64(labData.affine.x)}</div>
                <div className="text-slate-300 break-all">y: 0x{padHex64(labData.affine.y)}</div>
              </div>

              <div className="p-3 bg-[#07090E] border border-slate-800 space-y-1">
                <div className="text-slate-200 font-medium">
                  Standard Projective (X : Y : Z) — x = X/Z, y = Y/Z
                </div>
                <div className="text-slate-400 break-all">X: 0x{padHex64(labData.proj.X)}</div>
                <div className="text-slate-400 break-all">Y: 0x{padHex64(labData.proj.Y)}</div>
                <div className="text-slate-400 break-all">Z: 0x{padHex64(labData.proj.Z)}</div>
              </div>

              <div className="p-3 bg-[#07090E] border border-slate-800 space-y-1">
                <div className="text-slate-200 font-medium">
                  Jacobian (X : Y : Z) — x = X/Z², y = Y/Z³
                </div>
                <div className="text-slate-400 break-all">X: 0x{padHex64(labData.jacScaled.X)}</div>
                <div className="text-slate-400 break-all">Y: 0x{padHex64(labData.jacScaled.Y)}</div>
                <div className="text-slate-400 break-all">Z: 0x{padHex64(labData.jacScaled.Z)}</div>
              </div>
            </div>
          </div>

          {/* Scalar Representations: GLV & w-NAF */}
          <div className="lg:col-span-6 border border-slate-800 bg-[#0D111A] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-100">
                Scalar Decompositions (GLV &amp; {wnafWidth}-NAF)
              </h2>
              <span className="text-xs font-mono text-emerald-400">
                {labData.glv.verified ? '● k₁ + k₂λ ≡ k (mod n)' : '✖ Error'}
              </span>
            </div>

            <div className="p-3.5 bg-[#07090E] border border-slate-800 space-y-2 text-xs font-mono">
              <div className="flex justify-between text-slate-400">
                <span>GLV Lattice Split</span>
                <span>
                  |k₁| = {labData.glv.k1BitLength}b · |k₂| = {labData.glv.k2BitLength}b
                </span>
              </div>
              <div className="text-cyan-300 break-all">k₁ = {labData.glv.k1.toString()}</div>
              <div className="text-cyan-300 break-all">k₂ = {labData.glv.k2.toString()}</div>
            </div>

            <div className="p-3.5 bg-[#07090E] border border-slate-800 space-y-2 text-xs font-mono">
              <div className="flex justify-between text-slate-400">
                <span>{wnafWidth}-NAF Hamming Reduction</span>
                <span>
                  Non-zero digits: {labData.wnaf.nonZeroCount} vs Binary:{' '}
                  {labData.wnaf.binaryHammingWeight}
                </span>
              </div>
              <div className="text-slate-300 break-all leading-relaxed">
                [{labData.wnaf.digits
                  .slice()
                  .reverse()
                  .slice(0, 48)
                  .join(', ')}
                {labData.wnaf.digits.length > 48 ? ', …' : ''}]
              </div>
              <div className="text-slate-400">
                Point addition density reduced by{' '}
                <span className="text-emerald-400">
                  {(
                    (1 -
                      labData.wnaf.nonZeroCount /
                        Math.max(1, labData.wnaf.binaryHammingWeight)) *
                    100
                  ).toFixed(1)}
                  %
                </span>{' '}
                (MSB-first preview shown).
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Arbitrary-Precision HEX / DEC / BIN Converter */}
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-100">
            Arbitrary-Precision HEX / DEC / Modular Converter
          </h2>
          <div className="flex items-center gap-1 p-1 bg-[#07090E] border border-slate-800">
            <button
              onClick={() => setConverterBase('dec')}
              className={`px-3 py-1 text-xs font-medium cursor-pointer ${
                converterBase === 'dec' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Input Decimal
            </button>
            <button
              onClick={() => setConverterBase('hex')}
              className={`px-3 py-1 text-xs font-medium cursor-pointer ${
                converterBase === 'hex' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Input Hexadecimal
            </button>
          </div>
        </div>

        <input
          type="text"
          value={converterVal}
          onChange={(e) => setConverterVal(e.target.value)}
          placeholder={converterBase === 'dec' ? 'Enter decimal integer...' : 'Enter hex bytes...'}
          className="w-full px-3.5 py-2 bg-[#07090E] border border-slate-700 focus:border-cyan-500 focus:outline-none text-xs font-mono text-slate-100"
        />

        {converted && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
            <div className="p-3 bg-[#07090E] border border-slate-800 break-all">
              <div className="text-slate-400 mb-1">Decimal ({converted.bits} bits)</div>
              <div className="text-slate-100">{converted.dec}</div>
            </div>
            <div className="p-3 bg-[#07090E] border border-slate-800 break-all">
              <div className="text-slate-400 mb-1">Hexadecimal</div>
              <div className="text-cyan-300">{converted.hex}</div>
            </div>
            <div className="p-3 bg-[#07090E] border border-slate-800 break-all">
              <div className="text-slate-400 mb-1">Reduced mod p (secp256k1 field)</div>
              <div className="text-slate-200">{converted.modP}</div>
            </div>
            <div className="p-3 bg-[#07090E] border border-slate-800 break-all">
              <div className="text-slate-400 mb-1">Reduced mod n (subgroup order)</div>
              <div className="text-slate-200">{converted.modN}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
