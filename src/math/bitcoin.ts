import {
  AffinePoint,
  GENERATOR_G,
  SECP256K1,
  encodePublicKey,
  padHex64,
  parsePublicKeyHex,
  scalarMult,
  sqrtSecp256k1,
} from './secp256k1';

// Pure-TypeScript SHA-256 (RFC 6234) so cryptographic hashing works synchronously in both Node and browser.
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256(data: Uint8Array): Uint8Array {
  const len = data.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outView.setUint32(i * 4, h[i], false);
  }
  return out;
}

// Pure-TypeScript RIPEMD-160 for Bitcoin HASH160 = RIPEMD160(SHA256(x))
const RMD_ZL = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
  7, 4, 13, 1, 10, 6, 15, 3, 12, 0, 9, 5, 2, 14, 11, 8,
  3, 10, 14, 4, 9, 15, 8, 1, 2, 7, 0, 6, 13, 11, 5, 12,
  1, 9, 11, 10, 0, 8, 12, 4, 13, 3, 7, 15, 14, 5, 6, 2,
  4, 0, 5, 9, 7, 12, 2, 10, 14, 1, 3, 8, 11, 6, 15, 13,
];
const RMD_ZR = [
  5, 14, 7, 0, 9, 2, 11, 4, 13, 6, 15, 8, 1, 10, 3, 12,
  6, 11, 3, 7, 0, 13, 5, 10, 14, 15, 8, 12, 4, 9, 1, 2,
  15, 5, 1, 3, 7, 14, 6, 9, 11, 8, 12, 2, 10, 0, 4, 13,
  8, 6, 4, 1, 3, 11, 15, 0, 5, 12, 2, 13, 9, 7, 10, 14,
  12, 15, 10, 4, 1, 5, 8, 7, 6, 2, 13, 14, 0, 3, 9, 11,
];
const RMD_SL = [
  11, 14, 15, 12, 5, 8, 7, 9, 11, 13, 14, 15, 6, 7, 9, 8,
  7, 6, 8, 13, 11, 9, 7, 15, 7, 12, 15, 9, 11, 7, 13, 12,
  11, 13, 6, 7, 14, 9, 13, 15, 14, 8, 13, 6, 5, 12, 7, 5,
  11, 12, 14, 15, 14, 15, 9, 8, 9, 14, 5, 6, 8, 6, 5, 12,
  9, 15, 5, 11, 6, 8, 13, 12, 5, 12, 13, 14, 11, 8, 5, 6,
];
const RMD_SR = [
  8, 9, 9, 11, 13, 15, 15, 5, 7, 7, 8, 11, 14, 14, 12, 6,
  9, 13, 15, 7, 12, 8, 9, 11, 7, 7, 12, 7, 6, 15, 13, 11,
  9, 7, 15, 11, 8, 6, 6, 14, 12, 13, 5, 14, 13, 13, 7, 5,
  15, 5, 8, 11, 14, 14, 6, 14, 6, 9, 12, 9, 12, 5, 15, 8,
  8, 5, 12, 9, 12, 5, 14, 6, 8, 13, 6, 5, 15, 13, 11, 11,
];
const RMD_KL = [0x00000000, 0x5a827999, 0x6ed9eba1, 0x8f1bbcdc, 0xa953fd4e];
const RMD_KR = [0x50a28be6, 0x5c4dd124, 0x6d703ef3, 0x7a6d76e9, 0x00000000];

function rotl(x: number, n: number): number {
  return ((x << n) | (x >>> (32 - n))) >>> 0;
}

function rmdF(j: number, x: number, y: number, z: number): number {
  if (j < 16) return (x ^ y ^ z) >>> 0;
  if (j < 32) return ((x & y) | (~x & z)) >>> 0;
  if (j < 48) return ((x | ~y) ^ z) >>> 0;
  if (j < 64) return ((x & z) | (y & ~z)) >>> 0;
  return (x ^ (y | ~z)) >>> 0;
}

export function ripemd160(data: Uint8Array): Uint8Array {
  const len = data.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, bitLen >>> 0, true);
  view.setUint32(paddedLen - 4, Math.floor(bitLen / 0x100000000), true);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const words = new Uint32Array(16);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      words[i] = view.getUint32(offset + i * 4, true);
    }

    let al = h0, bl = h1, cl = h2, dl = h3, el = h4;
    let ar = h0, br = h1, cr = h2, dr = h3, er = h4;

    for (let j = 0; j < 80; j++) {
      const round = Math.floor(j / 16);
      const tl = (rotl((al + rmdF(j, bl, cl, dl) + words[RMD_ZL[j]] + RMD_KL[round]) >>> 0, RMD_SL[j]) + el) >>> 0;
      al = el;
      el = dl;
      dl = rotl(cl, 10);
      cl = bl;
      bl = tl;

      const tr = (rotl((ar + rmdF(79 - j, br, cr, dr) + words[RMD_ZR[j]] + RMD_KR[round]) >>> 0, RMD_SR[j]) + er) >>> 0;
      ar = er;
      er = dr;
      dr = rotl(cr, 10);
      cr = br;
      br = tr;
    }

    const t = (h1 + cl + dr) >>> 0;
    h1 = (h2 + dl + er) >>> 0;
    h2 = (h3 + el + ar) >>> 0;
    h3 = (h4 + al + br) >>> 0;
    h4 = (h0 + bl + cr) >>> 0;
    h0 = t;
  }

  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, true);
  outView.setUint32(4, h1, true);
  outView.setUint32(8, h2, true);
  outView.setUint32(12, h3, true);
  outView.setUint32(16, h4, true);
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/i, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hash160(bytes: Uint8Array): Uint8Array {
  return ripemd160(sha256(bytes));
}

export function doubleSha256(bytes: Uint8Array): Uint8Array {
  return sha256(sha256(bytes));
}

// Base58Check
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function base58Encode(bytes: Uint8Array): string {
  let num = 0n;
  for (const b of bytes) {
    num = (num << 8n) | BigInt(b);
  }
  let encoded = '';
  while (num > 0n) {
    const rem = Number(num % 58n);
    num /= 58n;
    encoded = BASE58_ALPHABET[rem] + encoded;
  }
  for (const b of bytes) {
    if (b === 0) encoded = '1' + encoded;
    else break;
  }
  return encoded || '1';
}

export function base58CheckEncode(version: number, payload: Uint8Array): string {
  const data = new Uint8Array(1 + payload.length);
  data[0] = version;
  data.set(payload, 1);
  const checksum = doubleSha256(data).slice(0, 4);
  const full = new Uint8Array(data.length + 4);
  full.set(data);
  full.set(checksum, data.length);
  return base58Encode(full);
}

export function base58CheckDecode(addr: string): {
  valid: boolean;
  version?: number;
  payload?: Uint8Array;
  error?: string;
} {
  if (!addr || addr.length < 26 || addr.length > 35) {
    return { valid: false, error: 'Invalid Base58Check address length.' };
  }
  let num = 0n;
  for (const ch of addr) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx === -1) {
      return { valid: false, error: `Invalid Base58 character "${ch}".` };
    }
    num = num * 58n + BigInt(idx);
  }
  const bytes: number[] = [];
  while (num > 0n) {
    bytes.unshift(Number(num & 0xffn));
    num >>= 8n;
  }
  for (const ch of addr) {
    if (ch === '1') bytes.unshift(0);
    else break;
  }
  if (bytes.length < 5) {
    return { valid: false, error: 'Decoded payload too short for Base58Check.' };
  }
  const raw = new Uint8Array(bytes);
  const data = raw.slice(0, raw.length - 4);
  const checksum = raw.slice(raw.length - 4);
  const expected = doubleSha256(data).slice(0, 4);
  for (let i = 0; i < 4; i++) {
    if (checksum[i] !== expected[i]) {
      return { valid: false, error: 'Base58Check checksum verification failed.' };
    }
  }
  return {
    valid: true,
    version: data[0],
    payload: data.slice(1),
  };
}

// Bech32 / Bech32m (BIP-173 / BIP-350)
const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32_CONST = 1;
const BECH32M_CONST = 0x2bc830a3;

function bech32Polymod(values: number[]): number {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((top >>> i) & 1) chk ^= GEN[i];
    }
  }
  return chk >>> 0;
}

function bech32HrpExpand(hrp: string): number[] {
  const ret: number[] = [];
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) >>> 5);
  ret.push(0);
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) & 31);
  return ret;
}

function convertBits(data: number[], fromBits: number, toBits: number, pad: boolean): number[] | null {
  let acc = 0;
  let bits = 0;
  const ret: number[] = [];
  const maxv = (1 << toBits) - 1;
  for (const value of data) {
    if (value < 0 || value >> fromBits !== 0) return null;
    acc = (acc << fromBits) | value;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      ret.push((acc >> bits) & maxv);
    }
  }
  if (pad) {
    if (bits > 0) ret.push((acc << (toBits - bits)) & maxv);
  } else if (bits >= fromBits || ((acc << (toBits - bits)) & maxv) !== 0) {
    return null;
  }
  return ret;
}

export function bech32Encode(hrp: string, witnessVersion: number, program: Uint8Array): string {
  const words = convertBits(Array.from(program), 8, 5, true);
  if (!words) throw new Error('Failed bit conversion for Bech32.');
  const data = [witnessVersion, ...words];
  const spec = witnessVersion === 0 ? BECH32_CONST : BECH32M_CONST;
  const values = [...bech32HrpExpand(hrp), ...data, 0, 0, 0, 0, 0, 0];
  const polymod = bech32Polymod(values) ^ spec;
  const checksum: number[] = [];
  for (let i = 0; i < 6; i++) {
    checksum.push((polymod >>> (5 * (5 - i))) & 31);
  }
  return hrp + '1' + [...data, ...checksum].map((d) => BECH32_CHARSET[d]).join('');
}

export function bech32Decode(addr: string): {
  valid: boolean;
  hrp?: string;
  witnessVersion?: number;
  program?: Uint8Array;
  encoding?: 'bech32' | 'bech32m';
  error?: string;
} {
  const lower = addr.toLowerCase();
  const sep = lower.lastIndexOf('1');
  if (sep < 1 || sep + 7 > lower.length || lower.length > 90) {
    return { valid: false, error: 'Invalid Bech32 separator or length.' };
  }
  const hrp = lower.slice(0, sep);
  const dataStr = lower.slice(sep + 1);
  const data: number[] = [];
  for (const ch of dataStr) {
    const idx = BECH32_CHARSET.indexOf(ch);
    if (idx === -1) return { valid: false, error: `Invalid Bech32 character "${ch}".` };
    data.push(idx);
  }
  const polymod = bech32Polymod([...bech32HrpExpand(hrp), ...data]);
  let encoding: 'bech32' | 'bech32m' | null = null;
  if (polymod === BECH32_CONST) encoding = 'bech32';
  if (polymod === BECH32M_CONST) encoding = 'bech32m';
  if (!encoding) {
    return { valid: false, error: 'Bech32/Bech32m checksum verification failed.' };
  }
  const witnessVersion = data[0];
  if (witnessVersion === 0 && encoding !== 'bech32') {
    return { valid: false, error: 'Witness v0 must use Bech32 (not Bech32m).' };
  }
  if (witnessVersion > 0 && encoding !== 'bech32m') {
    return { valid: false, error: 'Witness v1+ (Taproot) must use Bech32m (BIP-350).' };
  }
  const decoded = convertBits(data.slice(1, data.length - 6), 5, 8, false);
  if (!decoded || decoded.length < 2 || decoded.length > 40) {
    return { valid: false, error: 'Invalid witness program length.' };
  }
  return {
    valid: true,
    hrp,
    witnessVersion,
    program: new Uint8Array(decoded),
    encoding,
  };
}

export interface BitcoinAnalysisResult {
  valid: boolean;
  inputType:
    | 'Legacy P2PKH'
    | 'Script Hash P2SH'
    | 'Native SegWit P2WPKH'
    | 'Native SegWit P2WSH'
    | 'Taproot P2TR'
    | 'Compressed Public Key'
    | 'Uncompressed Public Key'
    | 'Affine X/Y Coordinates'
    | 'Unrecognized';
  network: string;
  checksumStatus: string;
  payloadHex: string;
  payloadBytes: number;
  curvePointExposed: boolean;
  point: AffinePoint | null;
  xCoordinateParity?: 'even' | 'odd';
  recoverabilityStatement: string;
  mathematicalBarrier: string;
  error?: string;
}

export function analyzeBitcoinInput(rawInput: string, rawYInput?: string): BitcoinAnalysisResult {
  const input = rawInput.trim();
  if (!input) {
    return {
      valid: false,
      inputType: 'Unrecognized',
      network: 'Unknown',
      checksumStatus: 'Empty input',
      payloadHex: '',
      payloadBytes: 0,
      curvePointExposed: false,
      point: null,
      recoverabilityStatement: 'Enter a Bitcoin address, compressed/uncompressed public key, or X/Y coordinates.',
      mathematicalBarrier: 'No input provided.',
    };
  }

  // Case 1: Explicit X/Y Coordinate pair
  if (rawYInput !== undefined && rawYInput.trim() !== '') {
    try {
      const parseCoord = (s: string) => {
        const clean = s.trim();
        return clean.startsWith('0x') || /[a-fA-F]/.test(clean)
          ? BigInt(clean.startsWith('0x') ? clean : '0x' + clean)
          : BigInt(clean);
      };
      const x = parseCoord(input);
      const y = parseCoord(rawYInput);
      const hex = '04' + padHex64(x) + padHex64(y);
      const parsed = parsePublicKeyHex(hex);
      if (!parsed.valid || !parsed.point) {
        return {
          valid: false,
          inputType: 'Affine X/Y Coordinates',
          network: 'secp256k1',
          checksumStatus: 'Curve equation check failed',
          payloadHex: hex,
          payloadBytes: 65,
          curvePointExposed: false,
          point: null,
          recoverabilityStatement: parsed.error || 'Point is not on secp256k1.',
          mathematicalBarrier: 'Coordinates fail y² ≡ x³ + 7 (mod p).',
          error: parsed.error,
        };
      }
      return {
        valid: true,
        inputType: 'Affine X/Y Coordinates',
        network: 'secp256k1',
        checksumStatus: 'On-curve equation verified',
        payloadHex: hex,
        payloadBytes: 65,
        curvePointExposed: true,
        point: parsed.point,
        xCoordinateParity: (parsed.point.y & 1n) === 0n ? 'even' : 'odd',
        recoverabilityStatement:
          'Full affine point Q = (x, y) is directly available for endomorphism, subgroup, and ECDLP analysis.',
        mathematicalBarrier:
          'Recovering k from Q requires solving the secp256k1 ECDLP (2¹²⁸ generic group operations unless k is bounded or side-channel leaked).',
      };
    } catch {
      return {
        valid: false,
        inputType: 'Affine X/Y Coordinates',
        network: 'secp256k1',
        checksumStatus: 'Parse error',
        payloadHex: '',
        payloadBytes: 0,
        curvePointExposed: false,
        point: null,
        recoverabilityStatement: 'Could not parse X or Y as hexadecimal or decimal integer.',
        mathematicalBarrier: 'Invalid integer format.',
      };
    }
  }

  // Case 2: Bech32 / Bech32m (bc1... or tb1...)
  if (input.toLowerCase().startsWith('bc1') || input.toLowerCase().startsWith('tb1')) {
    const dec = bech32Decode(input);
    if (!dec.valid || !dec.program) {
      return {
        valid: false,
        inputType: 'Unrecognized',
        network: input.toLowerCase().startsWith('bc1') ? 'Mainnet' : 'Testnet',
        checksumStatus: dec.error || 'Invalid Bech32 checksum',
        payloadHex: '',
        payloadBytes: 0,
        curvePointExposed: false,
        point: null,
        recoverabilityStatement: 'Address failed Bech32/Bech32m checksum validation.',
        mathematicalBarrier: dec.error || 'Checksum error.',
        error: dec.error,
      };
    }

    const payloadHex = bytesToHex(dec.program);
    const network = dec.hrp === 'bc' ? 'Bitcoin Mainnet' : 'Bitcoin Testnet';

    if (dec.witnessVersion === 0 && dec.program.length === 20) {
      return {
        valid: true,
        inputType: 'Native SegWit P2WPKH',
        network,
        checksumStatus: 'Bech32 checksum valid (witness v0)',
        payloadHex,
        payloadBytes: 20,
        curvePointExposed: false,
        point: null,
        recoverabilityStatement:
          'This 20-byte witness program is HASH160(Q) = RIPEMD160(SHA256(Q)). No elliptic-curve coordinate (x, y) is exposed by an unspent P2WPKH address.',
        mathematicalBarrier:
          'One-way cryptographic hash preimage barrier (160-bit RIPEMD160 / 256-bit SHA256). The public key Q only becomes visible on-chain once a spending transaction witness is broadcast.',
      };
    }

    if (dec.witnessVersion === 0 && dec.program.length === 32) {
      return {
        valid: true,
        inputType: 'Native SegWit P2WSH',
        network,
        checksumStatus: 'Bech32 checksum valid (witness v0)',
        payloadHex,
        payloadBytes: 32,
        curvePointExposed: false,
        point: null,
        recoverabilityStatement:
          'This 32-byte witness program is SHA256(witnessScript). Neither a public key nor an elliptic-curve point is recoverable from this hash.',
        mathematicalBarrier: 'SHA-256 preimage resistance (2²⁵⁶).',
      };
    }

    if (dec.witnessVersion === 1 && dec.program.length === 32) {
      const parsed = parsePublicKeyHex(payloadHex);
      return {
        valid: parsed.valid,
        inputType: 'Taproot P2TR',
        network,
        checksumStatus: 'Bech32m checksum valid (BIP-341 / BIP-350)',
        payloadHex,
        payloadBytes: 32,
        curvePointExposed: parsed.valid,
        point: parsed.point,
        xCoordinateParity: parsed.valid ? 'even' : undefined,
        recoverabilityStatement: parsed.valid
          ? 'Taproot encodes the tweaked 32-byte x-only public key Q_x directly! Its y-coordinate is uniquely lifted via y² ≡ x³ + 7 (mod p) choosing the even y-root (BIP-340).'
          : 'Taproot witness program decoded, though the 32-byte x-coordinate did not lift to a valid curve point.',
        mathematicalBarrier:
          'While the curve point Q = P + H(P||m)G is directly known from a P2TR address, recovering the internal key or scalar still faces the 2¹²⁸ secp256k1 ECDLP barrier.',
      };
    }
  }

  // Case 3: Base58Check (1..., 3..., m..., n..., 2...)
  if (/^[123mn][1-9A-HJ-NP-Za-km-z]{24,34}$/.test(input)) {
    const dec = base58CheckDecode(input);
    if (!dec.valid || !dec.payload) {
      return {
        valid: false,
        inputType: 'Unrecognized',
        network: 'Bitcoin',
        checksumStatus: dec.error || 'Base58Check failed',
        payloadHex: '',
        payloadBytes: 0,
        curvePointExposed: false,
        point: null,
        recoverabilityStatement: 'Base58Check checksum failed; address is corrupted or malformed.',
        mathematicalBarrier: dec.error || 'Checksum error.',
        error: dec.error,
      };
    }

    const payloadHex = bytesToHex(dec.payload);
    const isP2SH = dec.version === 0x05 || dec.version === 0xc4;
    const network = dec.version === 0x00 || dec.version === 0x05 ? 'Bitcoin Mainnet' : 'Bitcoin Testnet';
    return {
      valid: true,
      inputType: isP2SH ? 'Script Hash P2SH' : 'Legacy P2PKH',
      network,
      checksumStatus: `Base58Check valid (version 0x${dec.version?.toString(16).padStart(2, '0')})`,
      payloadHex,
      payloadBytes: dec.payload.length,
      curvePointExposed: false,
      point: null,
      recoverabilityStatement: isP2SH
        ? 'A P2SH address encodes HASH160(redeemScript). No public-key coordinates exist in the address itself.'
        : 'A Legacy P2PKH address encodes HASH160(Q) = RIPEMD160(SHA256(Q)). It is a 20-byte cryptographic digest—NOT an elliptic-curve x or y coordinate.',
      mathematicalBarrier:
        'Hash inversion barrier: you cannot derive (x, y) ∈ secp256k1 from a P2PKH hash alone. Only spending scriptSig data exposes Q.',
    };
  }

  // Case 4: Hex public key (compressed 02/03, uncompressed 04, or 64-char x-only)
  const cleanHex = input.replace(/^0x/i, '');
  if (/^[0-9a-fA-F]+$/.test(cleanHex)) {
    const parsed = parsePublicKeyHex(cleanHex);
    if (parsed.valid && parsed.point) {
      return {
        valid: true,
        inputType:
          parsed.format === 'compressed'
            ? 'Compressed Public Key'
            : parsed.format === 'uncompressed'
            ? 'Uncompressed Public Key'
            : 'Affine X/Y Coordinates',
        network: 'secp256k1',
        checksumStatus: 'SEC1 encoding & curve equation valid',
        payloadHex: cleanHex.toLowerCase(),
        payloadBytes: cleanHex.length / 2,
        curvePointExposed: true,
        point: parsed.point,
        xCoordinateParity: (parsed.point.y & 1n) === 0n ? 'even' : 'odd',
        recoverabilityStatement:
          parsed.format === 'compressed'
            ? 'Compressed SEC1 key exposes x and the parity bit of y (02=even, 03=odd), allowing exact algebraic recovery of y via y = (x³+7)^((p+1)/4) mod p.'
            : parsed.format === 'uncompressed'
            ? 'Uncompressed SEC1 key explicitly provides both 256-bit affine coordinates (x, y).'
            : 'X-only 256-bit coordinate lifted to the canonical even-y point on secp256k1.',
        mathematicalBarrier:
          'Point Q = kG is known, so ECDLP methods apply directly; however, for general 256-bit k, Generic Group bounds require ~2¹²⁸ operations.',
      };
    }
    return {
      valid: false,
      inputType: 'Unrecognized',
      network: 'secp256k1',
      checksumStatus: 'Invalid public key',
      payloadHex: cleanHex,
      payloadBytes: cleanHex.length / 2,
      curvePointExposed: false,
      point: null,
      recoverabilityStatement: parsed.error || 'Hexadecimal value is not a valid secp256k1 point.',
      mathematicalBarrier: parsed.error || 'Curve validation failed.',
      error: parsed.error,
    };
  }

  return {
    valid: false,
    inputType: 'Unrecognized',
    network: 'Unknown',
    checksumStatus: 'Unrecognized format',
    payloadHex: '',
    payloadBytes: 0,
    curvePointExposed: false,
    point: null,
    recoverabilityStatement: 'Input does not match Base58Check, Bech32/Bech32m, or SEC1 hex public key format.',
    mathematicalBarrier: 'Invalid format.',
  };
}

export function deriveAddressesFromPoint(pt: AffinePoint): {
  p2pkh: string;
  p2wpkh: string;
  p2trUntweaked: string;
  hash160Hex: string;
} {
  const compressedBytes = hexToBytes(encodePublicKey(pt, true));
  const h160 = hash160(compressedBytes);
  const xOnlyBytes = hexToBytes(padHex64(pt.x));
  return {
    p2pkh: base58CheckEncode(0x00, h160),
    p2wpkh: bech32Encode('bc', 0, h160),
    p2trUntweaked: bech32Encode('bc', 1, xOnlyBytes),
    hash160Hex: bytesToHex(h160),
  };
}

export function buildControlledBitcoinVectors() {
  const scalars = [1n, 7n, 0x1a2b3cn, 0xdeadbeefn];
  return scalars.map((k, idx) => {
    const pt = scalarMult(k, GENERATOR_G);
    const addrs = deriveAddressesFromPoint(pt);
    return {
      label: `Synthetic Vector #${idx + 1} (k = 0x${k.toString(16)})`,
      kHex: '0x' + k.toString(16),
      compressedHex: encodePublicKey(pt, true),
      uncompressedHex: encodePublicKey(pt, false),
      ...addrs,
    };
  });
}
