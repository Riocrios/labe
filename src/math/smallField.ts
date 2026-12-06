import { AffinePoint, POINT_AT_INFINITY, legendreSymbol, mod, modInv, modPow } from './secp256k1';

export interface SmallCurveParams {
  p: bigint;
  a: bigint;
  b: bigint;
}

export function isPrime(n: bigint): boolean {
  if (n < 2n) return false;
  if (n === 2n || n === 3n) return true;
  if (n % 2n === 0n || n % 3n === 0n) return false;
  for (let i = 5n; i * i <= n; i += 6n) {
    if (n % i === 0n || n % (i + 2n) === 0n) return false;
  }
  return true;
}

/**
 * Tonelli-Shanks square root modulo an odd prime p.
 */
export function sqrtModPrime(nVal: bigint, p: bigint): bigint | null {
  const n = mod(nVal, p);
  if (n === 0n) return 0n;
  if (p === 2n) return n;
  if (legendreSymbol(n, p) !== 1) return null;

  if (p % 4n === 3n) {
    return modPow(n, (p + 1n) >> 2n, p);
  }

  let q = p - 1n;
  let s = 0n;
  while ((q & 1n) === 0n) {
    q >>= 1n;
    s += 1n;
  }

  let z = 2n;
  while (legendreSymbol(z, p) !== -1) {
    z += 1n;
  }

  let m = s;
  let c = modPow(z, q, p);
  let t = modPow(n, q, p);
  let r = modPow(n, (q + 1n) >> 1n, p);

  while (t !== 1n) {
    let i = 1n;
    let temp = (t * t) % p;
    while (temp !== 1n) {
      temp = (temp * temp) % p;
      i += 1n;
    }
    const b = modPow(c, 1n << (m - i - 1n), p);
    m = i;
    c = (b * b) % p;
    t = (t * c) % p;
    r = (r * b) % p;
  }
  return r;
}

export function smallPointAdd(p1: AffinePoint, p2: AffinePoint, curve: SmallCurveParams): AffinePoint {
  if (p1.infinity) return p2;
  if (p2.infinity) return p1;
  const { p, a } = curve;

  if (p1.x === p2.x) {
    if (mod(p1.y + p2.y, p) === 0n) {
      return POINT_AT_INFINITY;
    }
    const slope = mod((3n * p1.x * p1.x + a) * modInv(2n * p1.y, p), p);
    const x3 = mod(slope * slope - 2n * p1.x, p);
    const y3 = mod(slope * (p1.x - x3) - p1.y, p);
    return { x: x3, y: y3, infinity: false };
  }

  const slope = mod((p2.y - p1.y) * modInv(p2.x - p1.x, p), p);
  const x3 = mod(slope * slope - p1.x - p2.x, p);
  const y3 = mod(slope * (p1.x - x3) - p1.y, p);
  return { x: x3, y: y3, infinity: false };
}

export function smallPointNegate(pt: AffinePoint, p: bigint): AffinePoint {
  if (pt.infinity) return pt;
  return { x: pt.x, y: mod(-pt.y, p), infinity: false };
}

export function smallScalarMult(k: bigint, pt: AffinePoint, curve: SmallCurveParams): AffinePoint {
  if (k === 0n || pt.infinity) return POINT_AT_INFINITY;
  let scalar = k;
  let base = pt;
  if (scalar < 0n) {
    scalar = -scalar;
    base = smallPointNegate(pt, curve.p);
  }
  let acc: AffinePoint = POINT_AT_INFINITY;
  while (scalar > 0n) {
    if (scalar & 1n) {
      acc = smallPointAdd(acc, base, curve);
    }
    base = smallPointAdd(base, base, curve);
    scalar >>= 1n;
  }
  return acc;
}

export function smallPointKey(pt: AffinePoint): string {
  return pt.infinity ? 'INF' : `${pt.x.toString()},${pt.y.toString()}`;
}

/**
 * Finds non-trivial cube root of unity beta mod p when p ≡ 1 (mod 3).
 */
export function findCubeRootOfUnity(p: bigint): bigint | null {
  if (p % 3n !== 1n) return null;
  const exp = (p - 1n) / 3n;
  for (let g = 2n; g < p; g++) {
    const beta = modPow(g, exp, p);
    if (beta !== 1n && (beta * beta * beta) % p === 1n) {
      return beta;
    }
  }
  return null;
}

/**
 * Finds eigenvalue lambda mod order such that (beta * G.x, G.y) = lambda * G
 * on small j=0 curves.
 */
export function findSmallLambda(curve: SmallCurveParams, G: AffinePoint, order: bigint, beta: bigint): bigint | null {
  const psiG: AffinePoint = { x: (G.x * beta) % curve.p, y: G.y, infinity: false };
  // For small visualization/lab curves (order <= 50000), BSGS quickly finds lambda
  const m = BigInt(Math.ceil(Math.sqrt(Number(order))));
  const table = new Map<string, bigint>();
  let cur: AffinePoint = POINT_AT_INFINITY;
  for (let j = 0n; j < m; j++) {
    table.set(smallPointKey(cur), j);
    cur = smallPointAdd(cur, G, curve);
  }
  const negMG = smallPointNegate(smallScalarMult(m, G, curve), curve.p);
  let gamma = psiG;
  for (let i = 0n; i <= m; i++) {
    const j = table.get(smallPointKey(gamma));
    if (j !== undefined) {
      const lam = (i * m + j) % order;
      if ((lam * lam + lam + 1n) % order === 0n) {
        return lam;
      }
    }
    gamma = smallPointAdd(gamma, negMG, curve);
  }
  return null;
}

export interface CurveEnumeration {
  curve: SmallCurveParams;
  points: AffinePoint[];
  groupOrder: bigint;
  hasseMin: number;
  hasseMax: number;
  frobeniusTrace: number;
  beta: bigint | null;
  generator: AffinePoint;
  generatorOrder: bigint;
  orderFactors: { prime: bigint; exp: number }[];
}

export function primeFactorize(nVal: bigint): { prime: bigint; exp: number }[] {
  let n = nVal;
  const factors: { prime: bigint; exp: number }[] = [];
  let d = 2n;
  while (d * d <= n) {
    if (n % d === 0n) {
      let exp = 0;
      while (n % d === 0n) {
        n /= d;
        exp++;
      }
      factors.push({ prime: d, exp });
    }
    d += d === 2n ? 1n : 2n;
  }
  if (n > 1n) {
    factors.push({ prime: n, exp: 1 });
  }
  return factors;
}

export function pointOrder(pt: AffinePoint, groupOrder: bigint, curve: SmallCurveParams): bigint {
  if (pt.infinity) return 1n;
  let ord = groupOrder;
  for (const { prime } of primeFactorize(groupOrder)) {
    while (ord % prime === 0n && smallScalarMult(ord / prime, pt, curve).infinity) {
      ord /= prime;
    }
  }
  return ord;
}

export function enumerateSmallCurve(p: bigint, a: bigint = 0n, b: bigint = 7n): CurveEnumeration {
  const curve: SmallCurveParams = { p, a: mod(a, p), b: mod(b, p) };
  const points: AffinePoint[] = [];

  for (let x = 0n; x < p; x++) {
    const rhs = mod(x * x * x + curve.a * x + curve.b, p);
    const y = sqrtModPrime(rhs, p);
    if (y !== null) {
      points.push({ x, y, infinity: false });
      if (y !== 0n && p - y !== y) {
        points.push({ x, y: p - y, infinity: false });
      }
    }
  }

  const groupOrder = BigInt(points.length + 1); // +1 for point at infinity
  const pNum = Number(p);
  const twoSqrtP = 2 * Math.sqrt(pNum);
  const hasseMin = Math.ceil(pNum + 1 - twoSqrtP);
  const hasseMax = Math.floor(pNum + 1 + twoSqrtP);
  const frobeniusTrace = pNum + 1 - Number(groupOrder);
  const beta = curve.a === 0n ? findCubeRootOfUnity(p) : null;

  // Choose generator of largest subgroup (preferring prime-order or cyclic generator)
  let bestGen = points[0] ?? POINT_AT_INFINITY;
  let bestOrd = 1n;
  const maxCheck = Math.min(points.length, 40);
  for (let i = 0; i < maxCheck; i++) {
    const candidate = points[i];
    const ord = pointOrder(candidate, groupOrder, curve);
    if (ord > bestOrd) {
      bestOrd = ord;
      bestGen = candidate;
      if (ord === groupOrder) break;
    }
  }

  return {
    curve,
    points,
    groupOrder,
    hasseMin,
    hasseMax,
    frobeniusTrace,
    beta,
    generator: bestGen,
    generatorOrder: bestOrd,
    orderFactors: primeFactorize(bestOrd),
  };
}
