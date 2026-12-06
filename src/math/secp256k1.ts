/**
 * Exact secp256k1 domain parameters, finite-field arithmetic,
 * Affine/Projective/Jacobian point arithmetic, GLV endomorphism,
 * and NAF scalar representations using native arbitrary-precision BigInt.
 */

export const SECP256K1 = {
  name: 'secp256k1',
  p: 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn,
  n: 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n,
  a: 0n,
  b: 7n,
  h: 1n,
  Gx: 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
  Gy: 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n,
  // GLV endomorphism parameters: psi(x, y) = (beta * x mod p, y) = lambda * (x, y)
  beta: 0x7ae96a2b657c07106e64479eac3434e99cf0497512f58995c1396c28719501een,
  lambda: 0x5363ad4cc05c30e0a5261c028812645a122e22ea20816678df02967c1b23bd72n,
  // GLV lattice basis vectors (Babai rounding constants from Gallant-Lambert-Vanstone / libsecp256k1)
  a1: 0x3086d221a7d46bcde86c90e49284eb15n,
  b1: -0xe4437ed6010e88286f547fa90abfe4c3n,
  a2: 0x114ca50f7a8e2f3f657c1108d9d44cfd8n,
  b2: 0x3086d221a7d46bcde86c90e49284eb15n,
} as const;

export interface AffinePoint {
  x: bigint;
  y: bigint;
  infinity: boolean;
}

export interface JacobianPoint {
  X: bigint;
  Y: bigint;
  Z: bigint;
}

export interface ProjectivePoint {
  X: bigint;
  Y: bigint;
  Z: bigint;
}

export const POINT_AT_INFINITY: AffinePoint = {
  x: 0n,
  y: 0n,
  infinity: true,
};

export const GENERATOR_G: AffinePoint = {
  x: SECP256K1.Gx,
  y: SECP256K1.Gy,
  infinity: false,
};

export function mod(a: bigint, m: bigint): bigint {
  const r = a % m;
  return r >= 0n ? r : r + m;
}

export function modPow(base: bigint, exp: bigint, m: bigint): bigint {
  let result = 1n;
  let b = mod(base, m);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return result;
}

export function modInv(a: bigint, m: bigint): bigint {
  const a0 = mod(a, m);
  if (a0 === 0n) {
    throw new Error('Zero has no modular inverse');
  }
  let t = 0n;
  let newT = 1n;
  let r = m;
  let newR = a0;

  while (newR !== 0n) {
    const q = r / newR;
    [t, newT] = [newT, t - q * newT];
    [r, newR] = [newR, r - q * newR];
  }
  if (r > 1n) {
    throw new Error('Value is not invertible modulo m');
  }
  return t < 0n ? t + m : t;
}

export function legendreSymbol(a: bigint, p: bigint): -1 | 0 | 1 {
  const ls = modPow(a, (p - 1n) >> 1n, p);
  if (ls === 0n) return 0;
  return ls === 1n ? 1 : -1;
}

/**
 * Since secp256k1's p ≡ 3 (mod 4), sqrt(a) mod p = a^((p+1)/4) mod p when a is a QR.
 */
export function sqrtSecp256k1(a: bigint): bigint | null {
  const p = SECP256K1.p;
  const x = mod(a, p);
  if (x === 0n) return 0n;
  const root = modPow(x, (p + 1n) >> 2n, p);
  if ((root * root) % p !== x) return null;
  return root;
}

export function isOnSecp256k1(pt: AffinePoint): boolean {
  if (pt.infinity) return true;
  const p = SECP256K1.p;
  if (pt.x < 0n || pt.x >= p || pt.y < 0n || pt.y >= p) return false;
  const lhs = (pt.y * pt.y) % p;
  const rhs = (pt.x * pt.x * pt.x + 7n) % p;
  return lhs === rhs;
}

export function pointNegate(pt: AffinePoint, p: bigint = SECP256K1.p): AffinePoint {
  if (pt.infinity) return pt;
  return { x: pt.x, y: mod(-pt.y, p), infinity: false };
}

export function toJacobian(pt: AffinePoint): JacobianPoint {
  if (pt.infinity) return { X: 1n, Y: 1n, Z: 0n };
  return { X: pt.x, Y: pt.y, Z: 1n };
}

export function jacobianToAffine(pt: JacobianPoint, p: bigint = SECP256K1.p): AffinePoint {
  if (pt.Z === 0n) return POINT_AT_INFINITY;
  const zInv = modInv(pt.Z, p);
  const zInv2 = (zInv * zInv) % p;
  const zInv3 = (zInv2 * zInv) % p;
  return {
    x: (pt.X * zInv2) % p,
    y: (pt.Y * zInv3) % p,
    infinity: false,
  };
}

export function toProjective(pt: AffinePoint, zScale: bigint = 1n, p: bigint = SECP256K1.p): ProjectivePoint {
  if (pt.infinity) return { X: 0n, Y: 1n, Z: 0n };
  const z = mod(zScale, p) || 1n;
  return {
    X: (pt.x * z) % p,
    Y: (pt.y * z) % p,
    Z: z,
  };
}

/**
 * Jacobian doubling for a = 0 (secp256k1): 3M + 4S, zero inversions.
 */
export function jacobianDouble(pt: JacobianPoint, p: bigint = SECP256K1.p): JacobianPoint {
  if (pt.Z === 0n || pt.Y === 0n) return { X: 1n, Y: 1n, Z: 0n };
  const { X, Y, Z } = pt;
  const XX = (X * X) % p;
  const YY = (Y * Y) % p;
  const YYYY = (YY * YY) % p;
  const S = mod(4n * X * YY, p);
  const M = mod(3n * XX, p);
  const X3 = mod(M * M - 2n * S, p);
  const Y3 = mod(M * (S - X3) - 8n * YYYY, p);
  const Z3 = mod(2n * Y * Z, p);
  return { X: X3, Y: Y3, Z: Z3 };
}

export function jacobianAdd(p1: JacobianPoint, p2: JacobianPoint, p: bigint = SECP256K1.p): JacobianPoint {
  if (p1.Z === 0n) return p2;
  if (p2.Z === 0n) return p1;

  const Z1Z1 = (p1.Z * p1.Z) % p;
  const Z2Z2 = (p2.Z * p2.Z) % p;
  const U1 = (p1.X * Z2Z2) % p;
  const U2 = (p2.X * Z1Z1) % p;
  const S1 = (p1.Y * p2.Z * Z2Z2) % p;
  const S2 = (p2.Y * p1.Z * Z1Z1) % p;

  const H = mod(U2 - U1, p);
  const R = mod(S2 - S1, p);

  if (H === 0n) {
    if (R === 0n) {
      return jacobianDouble(p1, p);
    }
    return { X: 1n, Y: 1n, Z: 0n };
  }

  const HH = (H * H) % p;
  const HHH = (H * HH) % p;
  const V = (U1 * HH) % p;
  const X3 = mod(R * R - HHH - 2n * V, p);
  const Y3 = mod(R * (V - X3) - S1 * HHH, p);
  const Z3 = mod(p1.Z * p2.Z * H, p);
  return { X: X3, Y: Y3, Z: Z3 };
}

export function pointAdd(p1: AffinePoint, p2: AffinePoint): AffinePoint {
  if (p1.infinity) return p2;
  if (p2.infinity) return p1;
  const p = SECP256K1.p;

  if (p1.x === p2.x) {
    if (mod(p1.y + p2.y, p) === 0n) {
      return POINT_AT_INFINITY;
    }
    const slope = mod(3n * p1.x * p1.x * modInv(2n * p1.y, p), p);
    const x3 = mod(slope * slope - 2n * p1.x, p);
    const y3 = mod(slope * (p1.x - x3) - p1.y, p);
    return { x: x3, y: y3, infinity: false };
  }

  const slope = mod((p2.y - p1.y) * modInv(p2.x - p1.x, p), p);
  const x3 = mod(slope * slope - p1.x - p2.x, p);
  const y3 = mod(slope * (p1.x - x3) - p1.y, p);
  return { x: x3, y: y3, infinity: false };
}

export function scalarMult(k: bigint, pt: AffinePoint = GENERATOR_G): AffinePoint {
  let scalar = mod(k, SECP256K1.n);
  if (scalar === 0n || pt.infinity) return POINT_AT_INFINITY;

  let acc: JacobianPoint = { X: 1n, Y: 1n, Z: 0n };
  let addend = toJacobian(pt);

  while (scalar > 0n) {
    if (scalar & 1n) {
      acc = jacobianAdd(acc, addend);
    }
    addend = jacobianDouble(addend);
    scalar >>= 1n;
  }
  return jacobianToAffine(acc);
}

/**
 * Endomorphism psi(x, y) = (beta * x mod p, y) corresponding to lambda * P.
 */
export function applyEndomorphism(pt: AffinePoint): AffinePoint {
  if (pt.infinity) return pt;
  return {
    x: (pt.x * SECP256K1.beta) % SECP256K1.p,
    y: pt.y,
    infinity: false,
  };
}

/**
 * Returns the full 6-element GLV equivalence orbit:
 * { P, psi(P), psi^2(P), -P, -psi(P), -psi^2(P) }.
 */
export function getGLVOrbit(pt: AffinePoint): { label: string; scalarFactor: string; point: AffinePoint }[] {
  if (pt.infinity) return [{ label: 'O', scalarFactor: '0', point: pt }];
  const psi1 = applyEndomorphism(pt);
  const psi2 = applyEndomorphism(psi1);
  return [
    { label: 'Q', scalarFactor: '1', point: pt },
    { label: 'ψ(Q)', scalarFactor: 'λ', point: psi1 },
    { label: 'ψ²(Q)', scalarFactor: 'λ²', point: psi2 },
    { label: '-Q', scalarFactor: '-1', point: pointNegate(pt) },
    { label: '-ψ(Q)', scalarFactor: '-λ', point: pointNegate(psi1) },
    { label: '-ψ²(Q)', scalarFactor: '-λ²', point: pointNegate(psi2) },
  ];
}

function roundDiv(num: bigint, den: bigint): bigint {
  if (den < 0n) {
    num = -num;
    den = -den;
  }
  if (num >= 0n) {
    return (num + den / 2n) / den;
  }
  return -((-num + den / 2n) / den);
}

/**
 * Babai nearest-plane GLV decomposition: k ≡ k1 + k2 * lambda (mod n)
 * where |k1|, |k2| ≈ sqrt(n) (~128 bits).
 */
export function glvDecompose(k: bigint): {
  k: bigint;
  k1: bigint;
  k2: bigint;
  k1BitLength: number;
  k2BitLength: number;
  verified: boolean;
} {
  const n = SECP256K1.n;
  const kn = mod(k, n);
  const { a1, b1, a2, b2, lambda } = SECP256K1;

  // det = a1*b2 - a2*b1 = n
  const c1 = roundDiv(b2 * kn, n);
  const c2 = roundDiv(-b1 * kn, n);

  const k1 = kn - c1 * a1 - c2 * a2;
  const k2 = -(c1 * b1 + c2 * b2);

  const recon = mod(k1 + k2 * lambda, n);
  const abs1 = k1 < 0n ? -k1 : k1;
  const abs2 = k2 < 0n ? -k2 : k2;

  return {
    k: kn,
    k1,
    k2,
    k1BitLength: abs1 === 0n ? 0 : abs1.toString(2).length,
    k2BitLength: abs2 === 0n ? 0 : abs2.toString(2).length,
    verified: recon === kn,
  };
}

/**
 * Width-w Non-Adjacent Form (w-NAF) representation.
 */
export function computeWNAF(k: bigint, w: number = 2): {
  digits: number[];
  nonZeroCount: number;
  binaryHammingWeight: number;
  bitLength: number;
} {
  if (k === 0n) {
    return { digits: [0], nonZeroCount: 0, binaryHammingWeight: 0, bitLength: 1 };
  }
  const absK = k < 0n ? -k : k;
  const binStr = absK.toString(2);
  const binaryHammingWeight = binStr.split('').filter((c) => c === '1').length;

  const twoPowW = 1n << BigInt(w);
  const half = twoPowW >> 1n;
  let d = absK;
  const digits: number[] = [];

  while (d > 0n) {
    if (d & 1n) {
      let rem = d & (twoPowW - 1n);
      if (rem >= half) {
        rem -= twoPowW;
      }
      digits.push(Number(rem));
      d -= rem;
    } else {
      digits.push(0);
    }
    d >>= 1n;
  }

  return {
    digits,
    nonZeroCount: digits.filter((v) => v !== 0).length,
    binaryHammingWeight,
    bitLength: binStr.length,
  };
}

export function padHex64(val: bigint): string {
  return mod(val, SECP256K1.p).toString(16).padStart(64, '0');
}

export function encodePublicKey(pt: AffinePoint, compressed: boolean = true): string {
  if (pt.infinity) return '00';
  const xHex = padHex64(pt.x);
  if (compressed) {
    const prefix = (pt.y & 1n) === 0n ? '02' : '03';
    return prefix + xHex;
  }
  return '04' + xHex + padHex64(pt.y);
}

export function parsePublicKeyHex(rawHex: string): {
  valid: boolean;
  format: 'compressed' | 'uncompressed' | 'x-only' | 'invalid';
  point: AffinePoint | null;
  error?: string;
} {
  const clean = rawHex.trim().toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]+$/.test(clean)) {
    return { valid: false, format: 'invalid', point: null, error: 'Input contains non-hexadecimal characters.' };
  }

  if (clean.length === 66 && (clean.startsWith('02') || clean.startsWith('03'))) {
    const x = BigInt('0x' + clean.slice(2));
    if (x >= SECP256K1.p) {
      return { valid: false, format: 'compressed', point: null, error: 'x-coordinate exceeds field prime p.' };
    }
    const rhs = (x * x * x + 7n) % SECP256K1.p;
    const root = sqrtSecp256k1(rhs);
    if (root === null) {
      return { valid: false, format: 'compressed', point: null, error: 'x³ + 7 is not a quadratic residue modulo p.' };
    }
    const wantOdd = clean.startsWith('03');
    const y = (root & 1n) === (wantOdd ? 1n : 0n) ? root : SECP256K1.p - root;
    return { valid: true, format: 'compressed', point: { x, y, infinity: false } };
  }

  if (clean.length === 130 && clean.startsWith('04')) {
    const x = BigInt('0x' + clean.slice(2, 66));
    const y = BigInt('0x' + clean.slice(66, 130));
    const pt: AffinePoint = { x, y, infinity: false };
    if (!isOnSecp256k1(pt)) {
      return { valid: false, format: 'uncompressed', point: null, error: 'Point (x, y) does not satisfy y² ≡ x³ + 7 (mod p).' };
    }
    return { valid: true, format: 'uncompressed', point: pt };
  }

  if (clean.length === 64) {
    const x = BigInt('0x' + clean);
    if (x >= SECP256K1.p) {
      return { valid: false, format: 'x-only', point: null, error: 'x-only coordinate exceeds field prime p.' };
    }
    const rhs = (x * x * x + 7n) % SECP256K1.p;
    const root = sqrtSecp256k1(rhs);
    if (root === null) {
      return { valid: false, format: 'x-only', point: null, error: 'x³ + 7 has no square root modulo p.' };
    }
    const y = (root & 1n) === 0n ? root : SECP256K1.p - root;
    return { valid: true, format: 'x-only', point: { x, y, infinity: false } };
  }

  return {
    valid: false,
    format: 'invalid',
    point: null,
    error: `Expected 66 hex chars (compressed 02/03), 130 hex chars (uncompressed 04), or 64 hex chars (x-only). Got ${clean.length}.`,
  };
}

export function randomBigIntBits(bits: number): bigint {
  const byteCount = Math.ceil(bits / 8);
  const bytes = new Uint8Array(byteCount);
  globalThis.crypto.getRandomValues(bytes);
  let val = 0n;
  for (const b of bytes) {
    val = (val << 8n) | BigInt(b);
  }
  const mask = (1n << BigInt(bits)) - 1n;
  const masked = val & mask;
  return masked === 0n ? 1n : masked;
}

export function generateSyntheticVector(bits: number = 256): {
  k: bigint;
  point: AffinePoint;
  compressedHex: string;
  uncompressedHex: string;
} {
  let k = randomBigIntBits(bits);
  if (k >= SECP256K1.n) {
    k = mod(k, SECP256K1.n - 1n) + 1n;
  }
  const point = scalarMult(k, GENERATOR_G);
  return {
    k,
    point,
    compressedHex: encodePublicKey(point, true),
    uncompressedHex: encodePublicKey(point, false),
  };
}
