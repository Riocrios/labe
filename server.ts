import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  generateBiasedECDSASignatures,
  solveBSGS,
  solveECDSANonceBiasLLL,
  solveGLVRho,
  solvePohligHellman,
  solvePollardKangarooSecp256k1,
  solvePollardRho,
} from './src/math/algorithms';
import { analyzeBitcoinInput, buildControlledBitcoinVectors } from './src/math/bitcoin';
import { ResearchRecord, executeHypothesisExperiment } from './src/math/discoveryEngine';
import { LINUX_INSTALL_SH } from './src/math/nativeBundle';
import {
  PHASE2_HYPOTHESES,
  analyzeGLVAlgebraicStructure,
  analyzeMultiPointInvariants,
  executePhase2Hypothesis,
  solveBounded2DGLV,
  solveCenteredSymmetricKangaroo,
} from './src/math/phase2Engine';
import {
  GENERATOR_G,
  SECP256K1,
  applyEndomorphism,
  glvDecompose,
  isOnSecp256k1,
  mod,
  scalarMult,
} from './src/math/secp256k1';
import { enumerateSmallCurve, smallScalarMult } from './src/math/smallField';

const app = express();
const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'research-store.json');

app.use(express.json({ limit: '2mb' }));

interface PersistentStore {
  records: ResearchRecord[];
  benchmarkRuns: {
    id: string;
    timestamp: string;
    rows: {
      bitLabel: string;
      prime: string;
      groupOrder: number;
      bsgsMs: number;
      bsgsOps: number;
      rhoMs: number;
      rhoOps: number;
      glvRhoMs: number;
      glvRhoOps: number;
      phMs: number;
      phOps: number;
    }[];
    scalingExponent: number;
  }[];
}

function ensureStore(): PersistentStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    // Seed initial baseline records by executing real verifiable Phase I & Phase II experiments once
    const initialRecords = [
      ...PHASE2_HYPOTHESES.map((h) => executePhase2Hypothesis(h.code)),
      executeHypothesisExperiment('H-001'),
      executeHypothesisExperiment('H-002'),
      executeHypothesisExperiment('H-004'),
      executeHypothesisExperiment('H-006'),
    ];
    const seed: PersistentStore = { records: initialRecords, benchmarkRuns: [] };
    fs.writeFileSync(STORE_PATH, JSON.stringify(seed, null, 2), 'utf-8');
    return seed;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as PersistentStore;
    const hasPhase2 = parsed.records.some((r) => r.hypothesisCode.startsWith('H-P2-'));
    if (!hasPhase2) {
      const p2Records = PHASE2_HYPOTHESES.map((h) => executePhase2Hypothesis(h.code));
      parsed.records = [...p2Records, ...parsed.records].slice(0, 100);
      fs.writeFileSync(STORE_PATH, JSON.stringify(parsed, null, 2), 'utf-8');
    }
    return parsed;
  } catch {
    return { records: [], benchmarkRuns: [] };
  }
}

function writeStore(store: PersistentStore) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

// 1. Live System Hardware & Process Telemetry
app.get('/api/system-metrics', (_req, res) => {
  const cpus = os.cpus();
  const mem = process.memoryUsage();
  res.json({
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.arch()}`,
    nodeVersion: process.version,
    cpuModel: cpus[0]?.model ?? 'Unknown CPU',
    cpuCores: cpus.length,
    loadAvg: os.loadavg(),
    totalMemMB: Math.round(os.totalmem() / (1024 * 1024)),
    freeMemMB: Math.round(os.freemem() / (1024 * 1024)),
    processRssMB: Number((mem.rss / (1024 * 1024)).toFixed(2)),
    heapUsedMB: Number((mem.heapUsed / (1024 * 1024)).toFixed(2)),
    uptimeSec: Math.round(process.uptime()),
  });
});

// 2. Persistent Research History CRUD
app.get('/api/research-history', (_req, res) => {
  const store = ensureStore();
  res.json(store);
});

app.post('/api/research-history', (req, res) => {
  const record = req.body as ResearchRecord;
  if (!record || !record.id || !record.title) {
    return res.status(400).json({ error: 'Invalid research record payload.' });
  }
  const store = ensureStore();
  store.records = [record, ...store.records.filter((r) => r.id !== record.id)].slice(0, 100);
  writeStore(store);
  return res.json({ ok: true, count: store.records.length });
});

app.delete('/api/research-history/:id', (req, res) => {
  const store = ensureStore();
  store.records = store.records.filter((r) => r.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true, count: store.records.length });
});

// 3. Server-Side Comparative Benchmark Suite
app.post('/api/run-benchmark', (_req, res) => {
  const primes: { label: string; p: bigint }[] = [
    { label: '~7-bit', p: 139n },
    { label: '~8-bit', p: 277n },
    { label: '~10-bit', p: 1069n },
    { label: '~11-bit', p: 1627n },
    { label: '~12-bit', p: 2689n },
  ];

  const rows = primes.map(({ label, p }) => {
    const curveEnum = enumerateSmallCurve(p, 0n, 7n);
    const G = curveEnum.generator;
    const ord = curveEnum.generatorOrder;
    const targetK = mod((ord * 5n) / 8n + 3n, ord) || 2n;
    const Q = smallScalarMult(targetK, G, curveEnum.curve);

    const bsgs = solveBSGS(curveEnum.curve, G, Q, ord);
    const rho = solvePollardRho(curveEnum.curve, G, Q, ord);
    const glv = solveGLVRho(curveEnum.curve, G, Q, ord);
    const ph = solvePohligHellman(curveEnum.curve, G, Q, ord);

    return {
      bitLabel: label,
      prime: p.toString(),
      groupOrder: Number(ord),
      bsgsMs: Number(bsgs.elapsedMs.toFixed(3)),
      bsgsOps: bsgs.operations,
      rhoMs: Number(rho.elapsedMs.toFixed(3)),
      rhoOps: rho.operations,
      glvRhoMs: Number(glv.elapsedMs.toFixed(3)),
      glvRhoOps: glv.operations,
      phMs: Number(ph.elapsedMs.toFixed(3)),
      phOps: ph.operations,
    };
  });

  // Compute empirical log-log slope alpha for BSGS operations vs groupOrder
  const xs = rows.map((r) => Math.log(r.groupOrder));
  const ys = rows.map((r) => Math.log(Math.max(1, r.bsgsOps)));
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (ys[i] - meanY);
    den += (xs[i] - meanX) ** 2;
  }
  const scalingExponent = Number((num / (den || 1)).toFixed(3));

  const run = {
    id: `BENCH-${Date.now()}`,
    timestamp: new Date().toISOString(),
    rows,
    scalingExponent,
  };

  const store = ensureStore();
  store.benchmarkRuns = [run, ...store.benchmarkRuns].slice(0, 20);
  writeStore(store);

  res.json(run);
});

// 4. Automated Reproducible Test Suite Endpoint
app.post('/api/run-test-suite', (_req, res) => {
  const tests: { name: string; passed: boolean; detail: string; ms: number }[] = [];

  const runTest = (name: string, fn: () => string) => {
    const t0 = performance.now();
    try {
      const detail = fn();
      tests.push({ name, passed: true, detail, ms: Number((performance.now() - t0).toFixed(2)) });
    } catch (err) {
      tests.push({
        name,
        passed: false,
        detail: err instanceof Error ? err.message : String(err),
        ms: Number((performance.now() - t0).toFixed(2)),
      });
    }
  };

  runTest('secp256k1 Generator & Curve Equation', () => {
    if (!isOnSecp256k1(GENERATOR_G)) throw new Error('G not on secp256k1');
    const nG = scalarMult(SECP256K1.n, GENERATOR_G);
    if (!nG.infinity) throw new Error('n*G != O');
    return 'G satisfies y² ≡ x³ + 7 (mod p) and n·G = O';
  });

  runTest('GLV Endomorphism ψ(kG) = (λk mod n)G', () => {
    const k = 0xabcdef1234567890fedcban;
    const Q = scalarMult(k, GENERATOR_G);
    const psiQ = applyEndomorphism(Q);
    const lamQ = scalarMult(mod(k * SECP256K1.lambda, SECP256K1.n), GENERATOR_G);
    if (psiQ.x !== lamQ.x || psiQ.y !== lamQ.y) throw new Error('Mismatch');
    const dec = glvDecompose(k);
    if (!dec.verified) throw new Error('Babai decomposition failed');
    return `Verified ψ(Q)=λQ and |k₁|=${dec.k1BitLength}b, |k₂|=${dec.k2BitLength}b`;
  });

  runTest('Bitcoin P2PKH / P2WPKH / Taproot P2TR Codec', () => {
    const vecs = buildControlledBitcoinVectors();
    const tap = analyzeBitcoinInput(vecs[2].p2trUntweaked);
    const leg = analyzeBitcoinInput(vecs[2].p2pkh);
    if (!tap.valid || !tap.curvePointExposed || !leg.valid || leg.curvePointExposed) {
      throw new Error('Address recoverability invariant violated');
    }
    return 'P2TR exposed curve point; P2PKH correctly isolated behind HASH160 barrier';
  });

  runTest('Small-Field BSGS / Pollard Rho / Pohlig-Hellman', () => {
    const c = enumerateSmallCurve(613n, 0n, 7n);
    const k = 47n;
    const Q = smallScalarMult(k, c.generator, c.curve);
    const r1 = solveBSGS(c.curve, c.generator, Q, c.generatorOrder);
    const r2 = solvePollardRho(c.curve, c.generator, Q, c.generatorOrder);
    const r3 = solvePohligHellman(c.curve, c.generator, Q, c.generatorOrder);
    if (!r1.verified || !r2.verified || !r3.verified) throw new Error('Solver verification failed');
    return `All 3 solvers independently verified k=47 on E(F_613)`;
  });

  runTest('Bounded secp256k1 Pollard Kangaroo (18-bit interval)', () => {
    const targetK = 195431n;
    const Q = scalarMult(targetK, GENERATOR_G);
    const res = solvePollardKangarooSecp256k1(Q, 0n, 1n << 18n, 120000);
    if (!res.verified || res.recoveredK !== targetK) throw new Error('Kangaroo failed');
    return `Recovered k=${res.recoveredK} in ${res.operations} ops (${res.elapsedMs.toFixed(1)} ms)`;
  });

  runTest('ECDSA 16-bit Biased Nonce LLL Key Recovery', () => {
    const d = 0x11223344556677889900aabbccddeeff11223344556677889900aabbccddeeffn;
    const Q = scalarMult(d, GENERATOR_G);
    const sigs = generateBiasedECDSASignatures(d, 20, 16);
    const res = solveECDSANonceBiasLLL(sigs, Q);
    if (!res.verified || res.recoveredK !== d) throw new Error('LLL failed to recover key');
    return `Recovered full 256-bit secp256k1 scalar via 22×22 LLL in ${res.elapsedMs.toFixed(1)} ms`;
  });

  runTest('Phase II: GLV ker(ψ − I) = {O} & Lagrange–Gauss Optimality', () => {
    const glv = analyzeGLVAlgebraicStructure();
    if (glv.legendre7ModP !== -1 || !glv.minimalPolyVerified || !glv.reducedBasis.detEqualsN || !glv.reducedBasis.matchesLibsecp256k1) {
      throw new Error('Phase II GLV algebraic invariant check failed');
    }
    return `(7/p)=−1, Φ₃ verified, Lagrange–Gauss matched libsecp256k1 in ${glv.reducedBasis.steps} steps`;
  });

  runTest('Phase II: Orbit Symmetric Polynomials & Semaev S₃ ≡ 0', () => {
    const inv = analyzeMultiPointInvariants(19n, 73n);
    if (!inv.allIdentitiesExact) throw new Error('Multi-point invariant residual non-zero');
    return 'e₁ ≡ 0, e₂ ≡ 0, e₃ ≡ y²−7, and Semaev S₃ ≡ 0 (mod p) verified';
  });

  runTest('Phase II: Centered 3-Kangaroo Symmetry (±k secp256k1)', () => {
    const kSigned = -54321n;
    const kMod = mod(kSigned, SECP256K1.n);
    const Q = scalarMult(kMod, GENERATOR_G);
    const res = solveCenteredSymmetricKangaroo(Q, 1n << 17n, 120000);
    if (!res.verified || res.recoveredK !== kMod) throw new Error('Symmetric Kangaroo failed');
    return `Recovered signed scalar −54321 in ${res.operations} ops (${res.elapsedMs.toFixed(1)} ms)`;
  });

  runTest('Phase II: 2D Bounded-GLV Partial Leakage Recovery', () => {
    const targetK = mod(275n + -191n * SECP256K1.lambda, SECP256K1.n);
    const Q = scalarMult(targetK, GENERATOR_G);
    const res = solveBounded2DGLV(Q, 9);
    if (!res.verified || res.recoveredK !== targetK) throw new Error('2D Bounded-GLV failed');
    return `Recovered full 256-bit scalar (275, −191) in ${res.operations} ops (${res.elapsedMs.toFixed(1)} ms)`;
  });

  res.json({
    passedCount: tests.filter((t) => t.passed).length,
    totalCount: tests.length,
    tests,
  });
});

// 5. Linux Installation Package Download
app.get('/api/export-linux-bundle', (_req, res) => {
  res.setHeader('Content-Type', 'application/x-sh; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="galactic-ecc-linux-install.sh"');
  res.send(LINUX_INSTALL_SH);
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Galactic ECC Research Station running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
