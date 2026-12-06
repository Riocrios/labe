import { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { analyzeBitcoinInput, buildControlledBitcoinVectors } from '../math/bitcoin';
import { padHex64 } from '../math/secp256k1';

interface BitcoinAddressModuleProps {
  onSendPointToAnalyzer?: (hexPubKey: string) => void;
}

export function BitcoinAddressModule({ onSendPointToAnalyzer }: BitcoinAddressModuleProps) {
  const vectors = useMemo(() => buildControlledBitcoinVectors(), []);
  const [mode, setMode] = useState<'single' | 'xy'>('single');
  const [inputVal, setInputVal] = useState(vectors[2].p2trUntweaked);
  const [yVal, setYVal] = useState('');

  const analysis = useMemo(() => {
    return mode === 'xy' ? analyzeBitcoinInput(inputVal, yVal) : analyzeBitcoinInput(inputVal);
  }, [mode, inputVal, yVal]);

  return (
    <div className="space-y-6">
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">
              Bitcoin Address &amp; Key Exposure Analyzer
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Decodes Legacy (P2PKH), Script Hash (P2SH), Native SegWit (Bech32), Taproot (Bech32m), SEC1
              public keys, and affine coordinates while distinguishing cryptographic hash digests from curve points.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#07090E] border border-slate-800 shrink-0">
            <button
              onClick={() => setMode('single')}
              className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'single' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Address / PubKey Hex
            </button>
            <button
              onClick={() => setMode('xy')}
              className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'xy' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Raw X / Y Coordinates
            </button>
          </div>
        </div>

        {/* Input Form */}
        {mode === 'single' ? (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">
              Bitcoin Address or Public Key (Base58Check / Bech32 / Bech32m / SEC1 Hex)
            </label>
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Paste 1..., 3..., bc1q..., bc1p..., 02..., 03..., or 04..."
              className="w-full px-3.5 py-2.5 bg-[#07090E] border border-slate-700 focus:border-cyan-500 focus:outline-none text-sm font-mono text-slate-100"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Affine X Coordinate (Hex or Decimal)
              </label>
              <input
                type="text"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder="0x79be667ef9dcbbac..."
                className="w-full px-3.5 py-2.5 bg-[#07090E] border border-slate-700 focus:border-cyan-500 focus:outline-none text-sm font-mono text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Affine Y Coordinate (Hex or Decimal)
              </label>
              <input
                type="text"
                value={yVal}
                onChange={(e) => setYVal(e.target.value)}
                placeholder="0x483ada7726a3c465..."
                className="w-full px-3.5 py-2.5 bg-[#07090E] border border-slate-700 focus:border-cyan-500 focus:outline-none text-sm font-mono text-slate-100"
              />
            </div>
          </div>
        )}

        {/* Quick Controlled Test Vectors */}
        <div className="pt-2">
          <div className="text-xs text-slate-400 mb-2">
            Controlled Synthetic Test Vectors (Known Scalars):
          </div>
          <div className="flex flex-wrap gap-2">
            {vectors.slice(0, 3).map((v) => (
              <div key={v.kHex} className="flex items-center gap-1.5 text-xs">
                <button
                  onClick={() => {
                    setMode('single');
                    setInputVal(v.p2pkh);
                  }}
                  className="px-2.5 py-1 border border-slate-800 bg-[#07090E] hover:border-slate-600 text-slate-300 font-mono whitespace-nowrap cursor-pointer"
                >
                  {v.kHex} P2PKH (1…)
                </button>
                <button
                  onClick={() => {
                    setMode('single');
                    setInputVal(v.p2wpkh);
                  }}
                  className="px-2.5 py-1 border border-slate-800 bg-[#07090E] hover:border-slate-600 text-slate-300 font-mono whitespace-nowrap cursor-pointer"
                >
                  SegWit (bc1q…)
                </button>
                <button
                  onClick={() => {
                    setMode('single');
                    setInputVal(v.p2trUntweaked);
                  }}
                  className="px-2.5 py-1 border border-slate-800 bg-[#07090E] hover:border-cyan-500/60 text-cyan-300 font-mono whitespace-nowrap cursor-pointer"
                >
                  Taproot (bc1p…)
                </button>
                <button
                  onClick={() => {
                    setMode('single');
                    setInputVal(v.compressedHex);
                  }}
                  className="px-2.5 py-1 border border-slate-800 bg-[#07090E] hover:border-slate-600 text-slate-300 font-mono whitespace-nowrap cursor-pointer"
                >
                  PubKey (02/03…)
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Diagnostic Output */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 border border-slate-800 bg-[#0D111A] p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-100">Cryptographic Decoding Report</h2>
            <span className={`text-xs font-mono ${analysis.valid ? 'text-emerald-400' : 'text-rose-400'}`}>
              {analysis.valid ? '● Valid Structure' : '✖ Invalid / Unrecognized'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-slate-800">
            <div>
              <div className="text-xs text-slate-400">Detected Type</div>
              <div className="mt-1 text-sm font-medium text-slate-100">{analysis.inputType}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Network / Curve</div>
              <div className="mt-1 text-sm font-medium text-slate-100">{analysis.network}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Payload Size</div>
              <div className="mt-1 text-sm font-mono text-slate-100 tabular-nums">
                {analysis.payloadBytes} bytes
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Curve Point Exposed</div>
              <div
                className={`mt-1 text-sm font-mono ${
                  analysis.curvePointExposed ? 'text-cyan-400' : 'text-amber-400'
                }`}
              >
                {analysis.curvePointExposed ? 'YES (x, y)' : 'NO (Hash Digest)'}
              </div>
            </div>
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <div className="text-xs text-slate-400 mb-1">Checksum / Validation Status</div>
              <div className="font-mono text-xs text-slate-200 bg-[#07090E] border border-slate-800 p-2.5">
                {analysis.checksumStatus}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-1">Decoded Payload (Hexadecimal)</div>
              <div className="font-mono text-xs text-cyan-300 bg-[#07090E] border border-slate-800 p-2.5 break-all">
                {analysis.payloadHex || '—'}
              </div>
            </div>

            {analysis.point && (
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Lifted / Parsed secp256k1 Coordinates</span>
                  {onSendPointToAnalyzer && (
                    <button
                      onClick={() => onSendPointToAnalyzer('04' + padHex64(analysis.point!.x) + padHex64(analysis.point!.y))}
                      className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Inspect in Public-Key Analyzer
                    </button>
                  )}
                </div>
                <div className="font-mono text-xs bg-[#07090E] border border-slate-800 p-3 space-y-1.5 break-all">
                  <div>
                    <span className="text-slate-400">x = </span>
                    <span className="text-slate-100">0x{padHex64(analysis.point.x)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">y = </span>
                    <span className="text-slate-100">0x{padHex64(analysis.point.y)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 border border-slate-800 bg-[#0D111A] p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-100">
            Information Recoverability &amp; Mathematical Barrier
          </h2>

          <div className="p-4 bg-[#07090E] border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
              {analysis.curvePointExposed ? (
                <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span>What Is Mathematically Recoverable</span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">{analysis.recoverabilityStatement}</p>
          </div>

          <div className="p-4 bg-[#07090E] border border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-200">Primary Cryptographic Barrier</div>
            <p className="text-sm text-slate-300 leading-relaxed">{analysis.mathematicalBarrier}</p>
          </div>

          <div className="text-xs text-slate-400 leading-relaxed pt-2 border-t border-slate-800">
            Fundamental Rule: Legacy <span className="font-mono text-slate-300">1...</span> and SegWit{' '}
            <span className="font-mono text-slate-300">bc1q...</span> addresses encode a 160-bit{' '}
            <span className="font-mono text-slate-300">RIPEMD160(SHA256(Q))</span> digest. Treating an
            address hash as an elliptic-curve x-coordinate is mathematically invalid.
          </div>
        </div>
      </div>
    </div>
  );
}
