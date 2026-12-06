import { useMemo, useState } from 'react';
import { Shuffle } from 'lucide-react';
import { deriveAddressesFromPoint } from '../math/bitcoin';
import {
  GENERATOR_G,
  SECP256K1,
  encodePublicKey,
  generateSyntheticVector,
  getGLVOrbit,
  isOnSecp256k1,
  legendreSymbol,
  padHex64,
  parsePublicKeyHex,
  scalarMult,
} from '../math/secp256k1';

interface PublicKeyModuleProps {
  initialHex?: string;
}

export function PublicKeyModule({ initialHex }: PublicKeyModuleProps) {
  const [hexInput, setHexInput] = useState(
    initialHex || encodePublicKey(GENERATOR_G, true)
  );
  const [syntheticNote, setSyntheticNote] = useState<string | null>(null);

  const parsed = useMemo(() => parsePublicKeyHex(hexInput), [hexInput]);

  const inspection = useMemo(() => {
    if (!parsed.valid || !parsed.point) return null;
    const pt = parsed.point;
    const onCurve = isOnSecp256k1(pt);
    const nQ = scalarMult(SECP256K1.n, pt);
    const orderValid = nQ.infinity;
    const xLeg = legendreSymbol(pt.x, SECP256K1.p);
    const orbit = getGLVOrbit(pt);
    const addrs = deriveAddressesFromPoint(pt);
    const xBits = pt.x.toString(2).padStart(256, '0');
    const ones = xBits.split('').filter((b) => b === '1').length;

    // Verify orbit trace identity: sum of 3 orbit x-coords mod p === 0
    const traceSum =
      (orbit[0].point.x + orbit[1].point.x + orbit[2].point.x) % SECP256K1.p;

    return {
      pt,
      onCurve,
      orderValid,
      xLeg,
      orbit,
      addrs,
      ones,
      zeros: 256 - ones,
      traceSum,
      compressed: encodePublicKey(pt, true),
      uncompressed: encodePublicKey(pt, false),
    };
  }, [parsed]);

  const handleGenerateSynthetic = () => {
    const vec = generateSyntheticVector(256);
    setHexInput(vec.compressedHex);
    setSyntheticNote(`Generated synthetic keypair (scalar bit-length: ${vec.k.toString(2).length} bits)`);
  };

  return (
    <div className="space-y-6">
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">Public-Key Structural Analyzer</h1>
            <p className="text-sm text-slate-400 mt-1">
              Validates curve membership, subgroup order <span className="font-mono">nQ = O</span>,
              quadratic residuosity, and the 6-fold GLV complex multiplication orbit.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setHexInput(encodePublicKey(GENERATOR_G, true));
                setSyntheticNote('Loaded canonical secp256k1 generator G (k = 1).');
              }}
              className="px-3 py-2 text-xs font-medium border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              Load Generator G
            </button>
            <button
              onClick={handleGenerateSynthetic}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Synthetic Keypair
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs text-slate-400">
            SEC1 Public Key Hex (02/03 compressed · 04 uncompressed · 64-char x-only)
          </label>
          <input
            type="text"
            value={hexInput}
            onChange={(e) => {
              setHexInput(e.target.value);
              setSyntheticNote(null);
            }}
            className="w-full px-3.5 py-2.5 bg-[#07090E] border border-slate-700 focus:border-cyan-500 focus:outline-none text-xs font-mono text-slate-100"
          />
          {syntheticNote && <div className="text-xs text-cyan-400 font-mono">{syntheticNote}</div>}
          {!parsed.valid && (
            <div className="text-xs text-rose-400 font-mono">{parsed.error}</div>
          )}
        </div>
      </div>

      {inspection && (
        <>
          {/* Verification Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="border border-slate-800 bg-[#0D111A] p-4">
              <div className="text-xs text-slate-400">On-Curve Check</div>
              <div className="mt-1 text-sm font-mono text-emerald-400">
                {inspection.onCurve ? '● y² ≡ x³+7 (mod p)' : '✖ Off-Curve'}
              </div>
            </div>
            <div className="border border-slate-800 bg-[#0D111A] p-4">
              <div className="text-xs text-slate-400">Subgroup Order</div>
              <div className="mt-1 text-sm font-mono text-emerald-400">
                {inspection.orderValid ? '● n·Q = O (Prime n)' : '✖ Invalid Order'}
              </div>
            </div>
            <div className="border border-slate-800 bg-[#0D111A] p-4">
              <div className="text-xs text-slate-400">Legendre (x / p)</div>
              <div className="mt-1 text-sm font-mono text-slate-100 tabular-nums">
                {inspection.xLeg === 1 ? '+1 (Quadratic Residue)' : '−1 (Non-Residue)'}
              </div>
            </div>
            <div className="border border-slate-800 bg-[#0D111A] p-4">
              <div className="text-xs text-slate-400">X Hamming Weight</div>
              <div className="mt-1 text-sm font-mono text-slate-100 tabular-nums">
                {inspection.ones} / 256 bits
              </div>
            </div>
            <div className="border border-slate-800 bg-[#0D111A] p-4">
              <div className="text-xs text-slate-400">Orbit X-Trace Sum</div>
              <div className="mt-1 text-sm font-mono text-cyan-400 tabular-nums">
                {inspection.traceSum.toString()} (mod p)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-6 border border-slate-800 bg-[#0D111A] p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-100">
                Canonical Encodings &amp; Derived Identifiers
              </h2>
              <div className="space-y-3 text-xs font-mono">
                <div>
                  <div className="text-slate-400 mb-1">Affine X</div>
                  <div className="p-2.5 bg-[#07090E] border border-slate-800 break-all text-slate-100">
                    0x{padHex64(inspection.pt.x)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 mb-1">Affine Y</div>
                  <div className="p-2.5 bg-[#07090E] border border-slate-800 break-all text-slate-100">
                    0x{padHex64(inspection.pt.y)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 mb-1">Compressed SEC1 (33 bytes)</div>
                  <div className="p-2.5 bg-[#07090E] border border-slate-800 break-all text-cyan-300">
                    {inspection.compressed}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="text-slate-400 mb-1">P2PKH (Legacy)</div>
                    <div className="p-2 bg-[#07090E] border border-slate-800 break-all text-slate-200">
                      {inspection.addrs.p2pkh}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 mb-1">P2WPKH (SegWit v0)</div>
                    <div className="p-2 bg-[#07090E] border border-slate-800 break-all text-slate-200">
                      {inspection.addrs.p2wpkh}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 border border-slate-800 bg-[#0D111A] p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  6-Fold GLV Endomorphism Equivalence Orbit
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Automorphism group μ₆ acts on Q via ψ(x, y) = (βx mod p, y) = λQ and point negation.
                </p>
              </div>
              <div className="space-y-2">
                {inspection.orbit.map((item) => (
                  <div
                    key={item.label}
                    className="p-2.5 bg-[#07090E] border border-slate-800/80 grid grid-cols-12 gap-2 items-center text-xs font-mono"
                  >
                    <span className="col-span-2 text-cyan-400 font-medium">{item.label}</span>
                    <span className="col-span-2 text-slate-400">{item.scalarFactor}·k</span>
                    <span className="col-span-8 text-slate-200 truncate" title={padHex64(item.point.x)}>
                      x: 0x{padHex64(item.point.x)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
