import {
  AffinePoint,
  GENERATOR_G,
  POINT_AT_INFINITY,
  SECP256K1,
  mod,
  modInv,
  pointAdd,
  pointNegate,
  scalarMult,
} from './secp256k1';
import {
  SmallCurveParams,
  findCubeRootOfUnity,
  primeFactorize,
  smallPointAdd,
  smallPointKey,
  smallPointNegate,
  smallScalarMult,
} from './smallField';

export interface SolverResult {
  algorithm: string;
  found: boolean;
  recoveredK: bigint | null;
  verified: boolean;
  operations: number;
  elapsedMs: number;
  memoryBytesEstimate: number;
  details: string;
  trace?: { step: number; label: string; pointKey: string }[];
}

/**
 * Baby-Step Giant-Step (BSGS) on E(F_p) for subgroup of known order.
 */
export function solveBSGS(
  curve: SmallCurveParams,
  G: AffinePoint,
  Q: AffinePoint,
  order: bigint
): SolverResult {
  const t0 = performance.now();
  const m = BigInt(Math.ceil(Math.sqrt(Number(order))));
  const babySteps = new Map<string, bigint>();

  let cur: AffinePoint = POINT_AT_INFINITY;
  let ops = 0;
  for (let j = 0n; j < m; j++) {
    const key = smallPointKey(cur);
    if (!babySteps.has(key)) {
      babySteps.set(key, j);
    }
    cur = smallPointAdd(cur, G, curve);
    ops++;
  }

  const mG = smallScalarMult(m, G, curve);
  const negMG = smallPointNegate(mG, curve.p);
  let gamma = Q;
  let recoveredK: bigint | null = null;

  for (let i = 0n; i <= m; i++) {
    const j = babySteps.get(smallPointKey(gamma));
    if (j !== undefined) {
      recoveredK = mod(i * m + j, order);
      break;
    }
    gamma = smallPointAdd(gamma, negMG, curve);
    ops++;
  }

  const elapsedMs = performance.now() - t0;
  const verified =
    recoveredK !== null && smallPointKey(smallScalarMult(recoveredK, G, curve)) === smallPointKey(Q);

  return {
    algorithm: 'Baby-Step Giant-Step (BSGS)',
    found: recoveredK !== null,
    recoveredK: verified ? recoveredK : null,
    verified,
    operations: ops,
    elapsedMs,
    memoryBytesEstimate: babySteps.size * 64,
    details: `Table size m = ${m.toString()} points; O(√n) time and O(√n) space.`,
  };
}

/**
 * Pollard's Rho with r-adding walk and Brent/Floyd cycle detection on E(F_p).
 */
export function solvePollardRho(
  curve: SmallCurveParams,
  G: AffinePoint,
  Q: AffinePoint,
  order: bigint,
  maxSteps: number = 150000
): SolverResult {
  const t0 = performance.now();
  const branches = 16;
  const rA: bigint[] = [];
  const rB: bigint[] = [];
  const rPts: AffinePoint[] = [];

  for (let i = 0; i < branches; i++) {
    const ai = BigInt(((i * 17 + 3) % Number(order)) || 1);
    const bi = BigInt(((i * 31 + 7) % Number(order)) || 1);
    rA.push(ai);
    rB.push(bi);
    rPts.push(smallPointAdd(smallScalarMult(ai, G, curve), smallScalarMult(bi, Q, curve), curve));
  }

  const stepFn = (pt: AffinePoint, a: bigint, b: bigint): [AffinePoint, bigint, bigint] => {
    const idx = pt.infinity ? 0 : Number(pt.x % BigInt(branches));
    return [smallPointAdd(pt, rPts[idx], curve), mod(a + rA[idx], order), mod(b + rB[idx], order)];
  };

  let ops = 0;
  const trace: { step: number; label: string; pointKey: string }[] = [];

  for (let attempt = 0; attempt < 5; attempt++) {
    let a1 = BigInt((attempt * 13 + 1) % Number(order));
    let b1 = BigInt((attempt * 29 + 2) % Number(order));
    let X1 = smallPointAdd(smallScalarMult(a1, G, curve), smallScalarMult(b1, Q, curve), curve);

    let a2 = a1;
    let b2 = b1;
    let X2 = X1;

    for (let step = 1; step <= maxSteps; step++) {
      [X1, a1, b1] = stepFn(X1, a1, b1);
      [X2, a2, b2] = stepFn(X2, a2, b2);
      [X2, a2, b2] = stepFn(X2, a2, b2);
      ops += 3;

      if (attempt === 0 && step <= 24) {
        trace.push({ step, label: `T(${a1},${b1})`, pointKey: smallPointKey(X1) });
      }

      if (smallPointKey(X1) === smallPointKey(X2)) {
        const db = mod(b2 - b1, order);
        if (db === 0n) break;
        const da = mod(a1 - a2, order);
        // Handle gcd(db, order) > 1 if order is composite
        const g = gcdBigInt(db, order);
        if (g === 1n) {
          const kCand = mod(da * modInv(db, order), order);
          const verified = smallPointKey(smallScalarMult(kCand, G, curve)) === smallPointKey(Q);
          if (verified) {
            return {
              algorithm: "Pollard's Rho (16-branch r-adding)",
              found: true,
              recoveredK: kCand,
              verified: true,
              operations: ops,
              elapsedMs: performance.now() - t0,
              memoryBytesEstimate: branches * 64,
              details: `Cycle collision at step ${step} (attempt ${attempt + 1}); O(√n) time, O(1) space.`,
              trace,
            };
          }
        } else {
          // Search among g candidates
          const subOrd = order / g;
          const baseK = mod((da / g) * modInv(db / g, subOrd), subOrd);
          for (let j = 0n; j < g && j < 64n; j++) {
            const kCand = baseK + j * subOrd;
            if (smallPointKey(smallScalarMult(kCand, G, curve)) === smallPointKey(Q)) {
              return {
                algorithm: "Pollard's Rho (16-branch r-adding)",
                found: true,
                recoveredK: kCand,
                verified: true,
                operations: ops,
                elapsedMs: performance.now() - t0,
                memoryBytesEstimate: branches * 64,
                details: `Collision with gcd(${db},${order})=${g}; resolved in ${ops} group ops.`,
                trace,
              };
            }
          }
        }
        break;
      }
    }
  }

  return {
    algorithm: "Pollard's Rho (16-branch r-adding)",
    found: false,
    recoveredK: null,
    verified: false,
    operations: ops,
    elapsedMs: performance.now() - t0,
    memoryBytesEstimate: branches * 64,
    details: 'No collision resolved within step budget.',
    trace,
  };
}

/**
 * GLV Equivalence-Class Pollard's Rho on j=0 curves where p ≡ 1 (mod 3).
 * Maps each point P to the canonical representative with minimal x-coordinate
 * across its 6-element orbit {±P, ±psi(P), ±psi^2(P)}.
 */
export function solveGLVRho(
  curve: SmallCurveParams,
  G: AffinePoint,
  Q: AffinePoint,
  order: bigint,
  maxSteps: number = 150000
): SolverResult {
  const t0 = performance.now();
  const beta = curve.a === 0n ? findCubeRootOfUnity(curve.p) : null;
  if (!beta) {
    return {
      algorithm: 'GLV Equivalence-Class Rho',
      found: false,
      recoveredK: null,
      verified: false,
      operations: 0,
      elapsedMs: performance.now() - t0,
      memoryBytesEstimate: 0,
      details: 'Curve does not admit non-trivial cube root of unity (requires a=0 and p ≡ 1 mod 3).',
    };
  }

  // Find lambda mod order such that psi(G) = lambda * G
  const bsgsLam = solveBSGS(curve, G, { x: (G.x * beta) % curve.p, y: G.y, infinity: false }, order);
  if (!bsgsLam.verified || bsgsLam.recoveredK === null) {
    return {
      algorithm: 'GLV Equivalence-Class Rho',
      found: false,
      recoveredK: null,
      verified: false,
      operations: 0,
      elapsedMs: performance.now() - t0,
      memoryBytesEstimate: 0,
      details: 'Subgroup is not closed under the GLV endomorphism.',
    };
  }
  const lambda = bsgsLam.recoveredK;
  const lambda2 = mod(lambda * lambda, order);
  const beta2 = (beta * beta) % curve.p;

  const canonicalize = (pt: AffinePoint, a: bigint, b: bigint): [AffinePoint, bigint, bigint] => {
    if (pt.infinity) return [pt, a, b];
    const x0 = pt.x;
    const x1 = (pt.x * beta) % curve.p;
    const x2 = (pt.x * beta2) % curve.p;

    let bestX = x0;
    let factor = 1n;
    if (x1 < bestX) {
      bestX = x1;
      factor = lambda;
    }
    if (x2 < bestX) {
      bestX = x2;
      factor = lambda2;
    }

    let bestY = pt.y;
    const negY = curve.p - pt.y;
    if (negY < bestY) {
      bestY = negY;
      factor = mod(-factor, order);
    }

    return [
      { x: bestX, y: bestY, infinity: false },
      mod(a * factor, order),
      mod(b * factor, order),
    ];
  };

  const branches = 16;
  const rA: bigint[] = [];
  const rB: bigint[] = [];
  const rPts: AffinePoint[] = [];
  for (let i = 0; i < branches; i++) {
    const ai = BigInt(((i * 19 + 5) % Number(order)) || 1);
    const bi = BigInt(((i * 37 + 11) % Number(order)) || 1);
    rA.push(ai);
    rB.push(bi);
    rPts.push(smallPointAdd(smallScalarMult(ai, G, curve), smallScalarMult(bi, Q, curve), curve));
  }

  const dpTable = new Map<string, { a: bigint; b: bigint }>();
  const recentKeys: string[] = [];
  let ops = 0;

  let a = 1n;
  let b = 0n;
  let X = G;
  [X, a, b] = canonicalize(X, a, b);

  const dpMask = order > 4096n ? 3n : 1n;

  for (let step = 1; step <= maxSteps; step++) {
    let idx = X.infinity ? 0 : Number(X.x % BigInt(branches));
    let nextX = smallPointAdd(X, rPts[idx], curve);
    let nextA = mod(a + rA[idx], order);
    let nextB = mod(b + rB[idx], order);
    [nextX, nextA, nextB] = canonicalize(nextX, nextA, nextB);
    let key = smallPointKey(nextX);

    // Escape fruitless short negation/endomorphism cycles deterministically
    if (recentKeys.includes(key)) {
      idx = (idx + 1) % branches;
      nextX = smallPointAdd(X, rPts[idx], curve);
      nextA = mod(a + rA[idx], order);
      nextB = mod(b + rB[idx], order);
      [nextX, nextA, nextB] = canonicalize(nextX, nextA, nextB);
      key = smallPointKey(nextX);
    }

    X = nextX;
    a = nextA;
    b = nextB;
    recentKeys.push(key);
    if (recentKeys.length > 6) recentKeys.shift();
    ops++;

    if (X.infinity || (X.x & dpMask) === 0n) {
      const prev = dpTable.get(key);
      if (prev) {
        const db = mod(b - prev.b, order);
        if (db !== 0n) {
          const da = mod(prev.a - a, order);
          const g = gcdBigInt(db, order);
          if (g === 1n) {
            const kCand = mod(da * modInv(db, order), order);
            if (smallPointKey(smallScalarMult(kCand, G, curve)) === smallPointKey(Q)) {
              return {
                algorithm: 'GLV Equivalence-Class Rho (Distinguished Points)',
                found: true,
                recoveredK: kCand,
                verified: true,
                operations: ops,
                elapsedMs: performance.now() - t0,
                memoryBytesEstimate: dpTable.size * 64,
                details: `Orbit-reduced collision in ${ops} group ops (${dpTable.size} distinguished points stored).`,
              };
            }
          } else {
            const subOrd = order / g;
            const baseK = mod((da / g) * modInv(db / g, subOrd), subOrd);
            for (let j = 0n; j < g && j < 64n; j++) {
              const kCand = baseK + j * subOrd;
              if (smallPointKey(smallScalarMult(kCand, G, curve)) === smallPointKey(Q)) {
                return {
                  algorithm: 'GLV Equivalence-Class Rho (Distinguished Points)',
                  found: true,
                  recoveredK: kCand,
                  verified: true,
                  operations: ops,
                  elapsedMs: performance.now() - t0,
                  memoryBytesEstimate: dpTable.size * 64,
                  details: `Orbit-reduced collision in ${ops} group ops (${dpTable.size} distinguished points stored).`,
                };
              }
            }
          }
        }
        // Reset walk on trivial self-collision
        a = BigInt((step * 7 + 3) % Number(order));
        b = BigInt((step * 11 + 5) % Number(order));
        X = smallPointAdd(smallScalarMult(a, G, curve), smallScalarMult(b, Q, curve), curve);
        [X, a, b] = canonicalize(X, a, b);
      } else {
        dpTable.set(key, { a, b });
      }
    }
  }

  return {
    algorithm: 'GLV Equivalence-Class Rho (Distinguished Points)',
    found: false,
    recoveredK: null,
    verified: false,
    operations: ops,
    elapsedMs: performance.now() - t0,
    memoryBytesEstimate: dpTable.size * 64,
    details: 'Step budget exhausted before non-trivial orbit collision.',
  };
}

/**
 * Pohlig-Hellman + Chinese Remainder Theorem for composite-order groups.
 */
export function solvePohligHellman(
  curve: SmallCurveParams,
  G: AffinePoint,
  Q: AffinePoint,
  order: bigint
): SolverResult {
  const t0 = performance.now();
  const factors = primeFactorize(order);
  let ops = 0;
  const congruences: { rem: bigint; mod: bigint }[] = [];

  for (const { prime: qi, exp: ei } of factors) {
    const pe = qi ** BigInt(ei);
    const gi = smallScalarMult(order / qi, G, curve);
    let x = 0n;
    let qPow = 1n;

    for (let k = 0; k < ei; k++) {
      const shifted = smallPointAdd(Q, smallPointNegate(smallScalarMult(x, G, curve), curve.p), curve);
      const hi = smallScalarMult(order / (qPow * qi), shifted, curve);
      const subRes = solveBSGS(curve, gi, hi, qi);
      ops += subRes.operations;
      if (!subRes.verified || subRes.recoveredK === null) {
        return {
          algorithm: 'Pohlig-Hellman + CRT',
          found: false,
          recoveredK: null,
          verified: false,
          operations: ops,
          elapsedMs: performance.now() - t0,
          memoryBytesEstimate: subRes.memoryBytesEstimate,
          details: `Failed on prime factor q=${qi}.`,
        };
      }
      x += subRes.recoveredK * qPow;
      qPow *= qi;
    }
    congruences.push({ rem: x, mod: pe });
  }

  // CRT combination
  let kCand = 0n;
  for (const { rem, mod: mi } of congruences) {
    const Mi = order / mi;
    const yi = modInv(Mi, mi);
    kCand = mod(kCand + rem * Mi * yi, order);
  }

  const verified = smallPointKey(smallScalarMult(kCand, G, curve)) === smallPointKey(Q);
  const factorStr = factors.map((f) => (f.exp > 1 ? `${f.prime}^${f.exp}` : `${f.prime}`)).join(' · ');

  return {
    algorithm: 'Pohlig-Hellman + CRT',
    found: verified,
    recoveredK: verified ? kCand : null,
    verified,
    operations: ops,
    elapsedMs: performance.now() - t0,
    memoryBytesEstimate: Math.max(...factors.map((f) => Math.ceil(Math.sqrt(Number(f.prime))) * 64)),
    details: `Order factorization n = ${factorStr}; solved ${factors.length} prime-power subgroup(s).`,
  };
}

/**
 * Pollard's Kangaroo (Lambda method) for bounded interval k in [minK, maxK].
 * Works on BOTH small curves and full 256-bit secp256k1!
 */
export function solvePollardKangarooSecp256k1(
  Q: AffinePoint,
  minK: bigint,
  maxK: bigint,
  maxOps: number = 250000
): SolverResult {
  const t0 = performance.now();
  const width = maxK - minK;
  if (width <= 0n) {
    return {
      algorithm: "Pollard's Kangaroo (secp256k1)",
      found: false,
      recoveredK: null,
      verified: false,
      operations: 0,
      elapsedMs: 0,
      memoryBytesEstimate: 0,
      details: 'Interval upper bound must exceed lower bound.',
    };
  }

  const bitWidth = Math.max(4, width.toString(2).length);
  const numJumps = Math.max(8, Math.min(32, bitWidth));
  const estStep = BigInt(Math.floor(Math.sqrt(Number(width)) / 2));
  const meanStepTarget = estStep > 2n ? estStep : 2n;

  // Deterministic power-of-2 jump sizes scaled around sqrt(width)/2
  const jumpDists: bigint[] = [];
  const jumpPts: AffinePoint[] = [];
  for (let i = 0; i < numJumps; i++) {
    const d = 1n << BigInt(i % Math.max(2, Math.floor(bitWidth / 2) + 2));
    jumpDists.push(d);
    jumpPts.push(scalarMult(d, GENERATOR_G));
  }

  const dpBits = BigInt(Math.max(2, Math.floor(bitWidth / 4)));
  const dpMask = (1n << dpBits) - 1n;

  const tameTable = new Map<string, bigint>();
  const wildTable = new Map<string, bigint>();

  let tameDist = 0n;
  let tamePt = scalarMult(maxK, GENERATOR_G);
  let wildDist = 0n;
  let wildPt = Q;
  let ops = 0;

  const pointId = (pt: AffinePoint) => (pt.infinity ? 'INF' : pt.x.toString(16));

  for (let step = 0; step < maxOps; step++) {
    // Tame step
    const tIdx = tamePt.infinity ? 0 : Number(tamePt.x % BigInt(numJumps));
    tamePt = pointAdd(tamePt, jumpPts[tIdx]);
    tameDist += jumpDists[tIdx];
    ops++;

    if (!tamePt.infinity && (tamePt.x & dpMask) === 0n) {
      const key = pointId(tamePt);
      const wDist = wildTable.get(key);
      if (wDist !== undefined) {
        const kCand = maxK + tameDist - wDist;
        const check = scalarMult(kCand, GENERATOR_G);
        if (!check.infinity && check.x === Q.x && check.y === Q.y) {
          return {
            algorithm: "Pollard's Kangaroo (secp256k1 Bounded)",
            found: true,
            recoveredK: kCand,
            verified: true,
            operations: ops,
            elapsedMs: performance.now() - t0,
            memoryBytesEstimate: (tameTable.size + wildTable.size) * 80,
            details: `Tame-Wild collision in ${bitWidth}-bit secp256k1 interval after ${ops} group ops (${tameTable.size + wildTable.size} DPs).`,
          };
        }
      }
      tameTable.set(key, tameDist);
    }

    // Wild step
    const wIdx = wildPt.infinity ? 0 : Number(wildPt.x % BigInt(numJumps));
    wildPt = pointAdd(wildPt, jumpPts[wIdx]);
    wildDist += jumpDists[wIdx];
    ops++;

    if (!wildPt.infinity && (wildPt.x & dpMask) === 0n) {
      const key = pointId(wildPt);
      const tDist = tameTable.get(key);
      if (tDist !== undefined) {
        const kCand = maxK + tDist - wildDist;
        const check = scalarMult(kCand, GENERATOR_G);
        if (!check.infinity && check.x === Q.x && check.y === Q.y) {
          return {
            algorithm: "Pollard's Kangaroo (secp256k1 Bounded)",
            found: true,
            recoveredK: kCand,
            verified: true,
            operations: ops,
            elapsedMs: performance.now() - t0,
            memoryBytesEstimate: (tameTable.size + wildTable.size) * 80,
            details: `Wild-Tame collision in ${bitWidth}-bit secp256k1 interval after ${ops} group ops (${tameTable.size + wildTable.size} DPs).`,
          };
        }
      }
      wildTable.set(key, wildDist);
    }

    // Reset wild kangaroo if it overshoots beyond interval + 2*meanStepTarget
    if (wildDist > width + 4n * meanStepTarget && step % 500 === 0) {
      const offset = BigInt(step);
      wildDist = offset;
      wildPt = pointAdd(Q, scalarMult(offset, GENERATOR_G));
    }
  }

  return {
    algorithm: "Pollard's Kangaroo (secp256k1 Bounded)",
    found: false,
    recoveredK: null,
    verified: false,
    operations: ops,
    elapsedMs: performance.now() - t0,
    memoryBytesEstimate: (tameTable.size + wildTable.size) * 80,
    details: `Did not collide within ${maxOps} ops for ${bitWidth}-bit interval.`,
  };
}

export function solvePollardKangarooSmall(
  curve: SmallCurveParams,
  G: AffinePoint,
  Q: AffinePoint,
  minK: bigint,
  maxK: bigint
): SolverResult {
  const t0 = performance.now();
  const width = maxK - minK;
  const bitWidth = Math.max(2, width.toString(2).length);
  const numJumps = Math.max(4, Math.min(16, bitWidth));
  const jumpDists: bigint[] = [];
  const jumpPts: AffinePoint[] = [];
  for (let i = 0; i < numJumps; i++) {
    const d = 1n << BigInt(i % Math.max(2, Math.floor(bitWidth / 2) + 1));
    jumpDists.push(d);
    jumpPts.push(smallScalarMult(d, G, curve));
  }

  const tameTable = new Map<string, bigint>();
  const wildTable = new Map<string, bigint>();
  let tameDist = 0n;
  let tamePt = smallScalarMult(maxK, G, curve);
  let wildDist = 0n;
  let wildPt = Q;
  let ops = 0;

  const maxOps = Number(width) * 6 + 200;
  for (let step = 0; step < maxOps; step++) {
    const tIdx = tamePt.infinity ? 0 : Number(tamePt.x % BigInt(numJumps));
    tamePt = smallPointAdd(tamePt, jumpPts[tIdx], curve);
    tameDist += jumpDists[tIdx];
    ops++;

    const tKey = smallPointKey(tamePt);
    const wMatch = wildTable.get(tKey);
    if (wMatch !== undefined) {
      const kCand = maxK + tameDist - wMatch;
      if (smallPointKey(smallScalarMult(kCand, G, curve)) === smallPointKey(Q)) {
        return {
          algorithm: "Pollard's Kangaroo (Small Curve)",
          found: true,
          recoveredK: kCand,
          verified: true,
          operations: ops,
          elapsedMs: performance.now() - t0,
          memoryBytesEstimate: (tameTable.size + wildTable.size) * 64,
          details: `Interval [${minK}, ${maxK}] solved in ${ops} group ops.`,
        };
      }
    }
    if (!tameTable.has(tKey)) tameTable.set(tKey, tameDist);

    const wIdx = wildPt.infinity ? 0 : Number(wildPt.x % BigInt(numJumps));
    wildPt = smallPointAdd(wildPt, jumpPts[wIdx], curve);
    wildDist += jumpDists[wIdx];
    ops++;

    const wKey = smallPointKey(wildPt);
    const tMatch = tameTable.get(wKey);
    if (tMatch !== undefined) {
      const kCand = maxK + tMatch - wildDist;
      if (smallPointKey(smallScalarMult(kCand, G, curve)) === smallPointKey(Q)) {
        return {
          algorithm: "Pollard's Kangaroo (Small Curve)",
          found: true,
          recoveredK: kCand,
          verified: true,
          operations: ops,
          elapsedMs: performance.now() - t0,
          memoryBytesEstimate: (tameTable.size + wildTable.size) * 64,
          details: `Interval [${minK}, ${maxK}] solved in ${ops} group ops.`,
        };
      }
    }
    if (!wildTable.has(wKey)) wildTable.set(wKey, wildDist);
  }

  return {
    algorithm: "Pollard's Kangaroo (Small Curve)",
    found: false,
    recoveredK: null,
    verified: false,
    operations: ops,
    elapsedMs: performance.now() - t0,
    memoryBytesEstimate: (tameTable.size + wildTable.size) * 64,
    details: 'Exhausted bounded kangaroo budget.',
  };
}

// =========================================================================
// ECDSA Biased-Nonce Hidden Number Problem + LLL Lattice Reduction (secp256k1)
// =========================================================================

export interface BiasedECDSASignature {
  r: bigint;
  s: bigint;
  z: bigint;
  leakedBits: number;
}

export function generateBiasedECDSASignatures(
  privateKey: bigint,
  count: number,
  leakedMsbZeroBits: number
): BiasedECDSASignature[] {
  const n = SECP256K1.n;
  const nonceBits = Math.max(8, 256 - leakedMsbZeroBits);
  const sigs: BiasedECDSASignature[] = [];

  for (let i = 0; i < count; i++) {
    const bytes = new Uint8Array(Math.ceil(nonceBits / 8));
    globalThis.crypto.getRandomValues(bytes);
    let k = 0n;
    for (const b of bytes) k = (k << 8n) | BigInt(b);
    k &= (1n << BigInt(nonceBits)) - 1n;
    if (k === 0n) k = 1n;

    const zBytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(zBytes);
    let z = 0n;
    for (const b of zBytes) z = (z << 8n) | BigInt(b);
    z = mod(z, n);

    const R = scalarMult(k, GENERATOR_G);
    const r = mod(R.x, n);
    if (r === 0n) {
      i--;
      continue;
    }
    const s = mod(modInv(k, n) * (z + r * privateKey), n);
    if (s === 0n) {
      i--;
      continue;
    }
    sigs.push({ r, s, z, leakedBits: leakedMsbZeroBits });
  }
  return sigs;
}

/**
 * Fast incremental BigInt fixed-point Gram-Schmidt + LLL reduction.
 * Uses 48-bit fixed-point scaling and updates only rows >= startIdx on swaps/reductions.
 */
function lllReduceBigIntBasis(basis: bigint[][]): bigint[][] {
  const m = basis.length;
  const cols = basis[0].length;
  const B = basis.map((row) => [...row]);

  const bf: number[][] = B.map((r) => r.map((v) => Number(v)));
  const bs: number[][] = bf.map((r) => [...r]);
  const mu: number[][] = Array.from({ length: m }, () => new Array(m).fill(0));
  const ns: number[] = new Array(m).fill(0);

  const updateFrom = (startRow: number) => {
    for (let i = startRow; i < m; i++) {
      for (let c = 0; c < cols; c++) {
        bf[i][c] = Number(B[i][c]);
        bs[i][c] = bf[i][c];
      }
      for (let j = 0; j < i; j++) {
        let dot = 0;
        for (let c = 0; c < cols; c++) dot += bf[i][c] * bs[j][c];
        mu[i][j] = ns[j] ? dot / ns[j] : 0;
        for (let c = 0; c < cols; c++) bs[i][c] -= mu[i][j] * bs[j][c];
      }
      let sum = 0;
      for (let c = 0; c < cols; c++) sum += bs[i][c] * bs[i][c];
      ns[i] = sum;
    }
  };

  updateFrom(0);

  let k = 1;
  let iter = 0;
  const maxIter = Math.max(20000, m * m * 160);

  while (k < m && iter < maxIter) {
    iter++;
    let chg = false;
    for (let j = k - 1; j >= 0; j--) {
      if (Math.abs(mu[k][j]) > 0.5) {
        const q = BigInt(Math.round(mu[k][j]));
        if (q !== 0n) {
          for (let c = 0; c < cols; c++) B[k][c] -= q * B[j][c];
          chg = true;
          const qn = Number(q);
          for (let l = 0; l < j; l++) mu[k][l] -= qn * mu[j][l];
          mu[k][j] -= qn;
        }
      }
    }
    if (chg) updateFrom(k);

    if (ns[k] >= (0.99 - mu[k][k - 1] * mu[k][k - 1]) * ns[k - 1]) {
      k++;
    } else {
      const tmp = B[k];
      B[k] = B[k - 1];
      B[k - 1] = tmp;
      const oldK = k;
      k = Math.max(1, k - 1);
      updateFrom(oldK - 1);
    }
  }

  return B;
}

/**
 * Recovers secp256k1 private key d from ECDSA signatures whose nonces have
 * `leakedBits` MSBs equal to 0, via centered Kannan's embedding + BigInt LLL.
 */
export function solveECDSANonceBiasLLL(
  signatures: BiasedECDSASignature[],
  targetPubKey: AffinePoint
): SolverResult {
  const t0 = performance.now();
  const n = SECP256K1.n;
  const m = signatures.length;
  if (m < 2) {
    return {
      algorithm: 'ECDSA Nonce-Bias LLL Lattice Attack',
      found: false,
      recoveredK: null,
      verified: false,
      operations: 0,
      elapsedMs: 0,
      memoryBytesEstimate: 0,
      details: 'Need at least 2 biased signatures.',
    };
  }

  const leakedBits = signatures[0].leakedBits;
  const K = 1n << BigInt(Math.max(8, 256 - leakedBits));
  const halfK = K >> 1n;
  const dim = m + 2;

  const tVals: bigint[] = [];
  const uVals: bigint[] = [];
  for (const sig of signatures) {
    const sInv = modInv(sig.s, n);
    tVals.push(mod(sig.r * sInv, n));
    uVals.push(mod(sig.z * sInv - halfK, n));
  }

  // Scale first m columns by W = 2^(leakedBits + 1) so W * |k_i - K/2| <= 2^256 ≈ n
  const W = 1n << BigInt(leakedBits + 1);
  const basis: bigint[][] = Array.from({ length: dim }, () => new Array(dim).fill(0n));
  for (let i = 0; i < m; i++) {
    basis[i][i] = W * n;
    basis[m][i] = W * tVals[i];
    basis[m + 1][i] = W * uVals[i];
  }
  basis[m][m] = 1n;
  basis[m + 1][m + 1] = n >> 1n;

  const reduced = lllReduceBigIntBasis(basis);
  let recoveredD: bigint | null = null;

  for (const row of reduced) {
    for (const sign of [1n, -1n]) {
      const dCand = mod(sign * row[m], n);
      if (dCand === 0n) continue;
      const pt = scalarMult(dCand, GENERATOR_G);
      if (!pt.infinity && pt.x === targetPubKey.x && pt.y === targetPubKey.y) {
        recoveredD = dCand;
        break;
      }
    }
    if (recoveredD !== null) break;

    if (row[0] % W === 0n) {
      for (const sign of [1n, -1n]) {
        const k0Centered = sign * (row[0] / W);
        const k0 = mod(k0Centered + halfK, n);
        if (k0 === 0n) continue;
        const dCand = mod((signatures[0].s * k0 - signatures[0].z) * modInv(signatures[0].r, n), n);
        const pt = scalarMult(dCand, GENERATOR_G);
        if (!pt.infinity && pt.x === targetPubKey.x && pt.y === targetPubKey.y) {
          recoveredD = dCand;
          break;
        }
      }
      if (recoveredD !== null) break;
    }
  }

  return {
    algorithm: 'ECDSA Nonce-Bias LLL Lattice Attack',
    found: recoveredD !== null,
    recoveredK: recoveredD,
    verified: recoveredD !== null,
    operations: dim * dim * dim,
    elapsedMs: performance.now() - t0,
    memoryBytesEstimate: dim * dim * 32,
    details: recoveredD !== null
      ? `Recovered 256-bit secp256k1 private key from ${m} signatures with ${leakedBits}-bit nonce bias via ${dim}×${dim} LLL basis.`
      : `LLL reduced ${dim}×${dim} basis; ${m} signatures with ${leakedBits}-bit bias fell below unique shortest-vector threshold (try more signatures or ≥12 leaked bits).`,
  };
}

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}
