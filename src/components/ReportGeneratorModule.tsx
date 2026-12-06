import { useMemo, useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { ResearchRecord } from '../math/discoveryEngine';
import { CPP_GMP_BENCHMARK, PYTHON_RESEARCH_SUITE } from '../math/nativeBundle';
import { THEOREM_REGISTRY } from '../math/theorems';
import { BenchmarkRun } from './BenchmarkModule';

interface ReportGeneratorModuleProps {
  records: ResearchRecord[];
  benchmarkRuns: BenchmarkRun[];
}

export function ReportGeneratorModule({
  records,
  benchmarkRuns,
}: ReportGeneratorModuleProps) {
  const [format, setFormat] = useState<'markdown' | 'python' | 'cpp'>('markdown');

  const markdownReport = useMemo(() => {
    const latestBench = benchmarkRuns[0];
    const lines: string[] = [
      '# GALACTIC ECC — Scientific Research Report',
      `Generated: ${new Date().toISOString()}`,
      '',
      '## 1. Executive Summary & Honest Negative Result Posture',
      'This report documents systematic experimental mathematics conducted on the Bitcoin elliptic curve `secp256k1` ($y^2 \\equiv x^3 + 7 \\pmod p$, $p = 2^{256} - 2^{32} - 977$).',
      '',
      '- **General Black-Box ECDLP:** No subexponential or polynomial-time attack was discovered. All general-purpose discrete logarithm experiments confirm Shoup\'s $\\Omega(\\sqrt{n}) \\approx 2^{128}$ Generic Group Model lower bound.',
      '- **GLV Endomorphism Speedup:** Confirmed up to $\\sqrt{6} \\approx 2.45\\times$ constant-factor reduction via 6-fold equivalence classes $\\{\\pm P, \\pm\\psi(P), \\pm\\psi^2(P)\\}$, preserving $O(\\sqrt{n})$ asymptotic scaling.',
      '- **Falsified Hypotheses Preserved:** Naive x-coordinate parity / Legendre predictors and GLV Babai contraction on small bounded intervals ($k \\ll \\sqrt{n}$) were rigorously falsified.',
      '- **Conditional / Side-Channel Regimes:** Confirmed $O(\\sqrt{b-a})$ bounded interval recovery via Pollard Kangaroo and polynomial-time private key recovery via LLL lattice reduction when ECDSA nonces leak leading zero MSBs.',
      '- **Phase II GLV & Lattice Geometry:** Proved $\\ker(\\psi - I)(\\mathbb{F}_p) = \\{\\mathcal{O}\\}$ via $(7/p) = -1$, verified Lagrange–Gauss global optimality ($\\|v_1\\|, \\|v_2\\| \\approx 2^{128}$, $\\det = n$), proved orbit symmetric polynomials $e_1, e_2 \\equiv 0$, $e_3 \\equiv y^2 - 7$ collapse without new entropy, and verified Semaev $S_3 \\equiv 0$ alongside $O(2^B)$ 2D Bounded-GLV leakage recovery and Galbraith–Ruprai centered 3-kangaroo symmetry.',
      '',
      '## 2. Validated & Falsified Research Records (Phase I & Phase II)',
    ];

    for (const r of records) {
      lines.push(`### ${r.hypothesisCode}: ${r.title}`);
      lines.push(`- **Classification:** ${r.classification}`);
      lines.push(`- **Domain:** ${r.domain}`);
      lines.push(`- **Assumptions:** ${r.assumptions}`);
      lines.push(`- **Conclusion:** ${r.conclusion}`);
      if (r.failureReason) lines.push(`- **Falsification Reason:** ${r.failureReason}`);
      lines.push(`- **Metrics:** ${r.metrics.map((m) => `${m.label}: ${m.value}`).join(' | ')}`);
      lines.push('');
    }

    lines.push('## 3. Formal Theorem & Conjecture Registry');
    for (const thm of THEOREM_REGISTRY) {
      lines.push(`- **${thm.code} (${thm.classification}):** ${thm.title} — \`${thm.statementLatex}\``);
    }
    lines.push('');

    if (latestBench) {
      lines.push('## 4. Empirical Scaling Benchmark');
      lines.push(`Empirical log-log scaling exponent: **α = ${latestBench.scalingExponent}** (theoretical √n = 0.500).`);
      lines.push('');
      lines.push('| Prime | Group Order | BSGS Ops | Pollard Rho Ops | GLV-Rho Ops | Pohlig-Hellman Ops |');
      lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
      for (const row of latestBench.rows) {
        lines.push(
          `| ${row.prime} | ${row.groupOrder} | ${row.bsgsOps} | ${row.rhoOps} | ${row.glvRhoOps} | ${row.phOps} |`
        );
      }
    }

    return lines.join('\n');
  }, [records, benchmarkRuns]);

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewContent =
    format === 'markdown'
      ? markdownReport
      : format === 'python'
      ? PYTHON_RESEARCH_SUITE
      : CPP_GMP_BENCHMARK;

  return (
    <div className="space-y-6">
      <div className="border border-slate-800 bg-[#0D111A] p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">
              Scientific Report Generator &amp; Linux Package Export
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Exports live experimental records, negative proofs, and benchmarks as Markdown or JSON,
              alongside the reproducible Python / C++ (GMP + libsecp256k1 + OpenMP) Linux package.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() =>
                downloadFile('galactic-ecc-report.md', markdownReport, 'text/markdown;charset=utf-8')
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Export Markdown Report
            </button>
            <button
              onClick={() =>
                downloadFile(
                  'galactic-ecc-archive.json',
                  JSON.stringify({ generatedAt: new Date().toISOString(), records, benchmarkRuns }, null, 2),
                  'application/json'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-700 text-slate-100 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              Export JSON Data
            </button>
            <a
              href="/api/export-linux-bundle"
              download="galactic-ecc-linux-install.sh"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-cyan-500/60 text-cyan-300 hover:bg-cyan-500/10 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download Linux Installer (.sh)
            </a>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#07090E] border border-slate-800 w-fit">
          <button
            onClick={() => setFormat('markdown')}
            className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
              format === 'markdown' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            Scientific Report (MD)
          </button>
          <button
            onClick={() => setFormat('python')}
            className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
              format === 'python' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            Python Research Suite
          </button>
          <button
            onClick={() => setFormat('cpp')}
            className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
              format === 'cpp' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            C++ / GMP / libsecp256k1
          </button>
        </div>
      </div>

      <div className="border border-slate-800 bg-[#0D111A] p-6">
        <pre className="p-4 bg-[#07090E] border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto max-h-[540px] leading-relaxed whitespace-pre-wrap">
          {previewContent}
        </pre>
      </div>
    </div>
  );
}
