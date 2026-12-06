import { useEffect, useState } from 'react';
import {
  Activity,
  Binary,
  BookOpen,
  Compass,
  Cpu,
  FileSpreadsheet,
  FlaskConical,
  GitBranch,
  History,
  KeyRound,
  Layers,
  Menu,
  Scale,
  Sigma,
  X,
} from 'lucide-react';
import { AlgorithmLabModule } from './components/AlgorithmLabModule';
import { BenchmarkModule, BenchmarkRun } from './components/BenchmarkModule';
import { BitcoinAddressModule } from './components/BitcoinAddressModule';
import { CoordinateLabModule } from './components/CoordinateLabModule';
import { DashboardModule, ModuleId } from './components/DashboardModule';
import { DiscoveryEngineModule } from './components/DiscoveryEngineModule';
import { FormulaExplorerModule } from './components/FormulaExplorerModule';
import { Phase2LabModule } from './components/Phase2LabModule';
import { PublicKeyModule } from './components/PublicKeyModule';
import { ReportGeneratorModule } from './components/ReportGeneratorModule';
import { ResearchHistoryModule } from './components/ResearchHistoryModule';
import { TheoremRegistryModule } from './components/TheoremRegistryModule';
import { VisualizerModule } from './components/VisualizerModule';
import {
  RESEARCH_HYPOTHESES,
  ResearchRecord,
  executeHypothesisExperiment,
} from './math/discoveryEngine';

interface NavItem {
  id: ModuleId;
  label: string;
  icon: typeof Compass;
}

const MODULES: NavItem[] = [
  { id: 'dashboard', label: 'Research Dashboard', icon: Compass },
  { id: 'address-analyzer', label: 'Bitcoin Address Analyzer', icon: Binary },
  { id: 'pubkey-analyzer', label: 'Public-Key Analyzer', icon: KeyRound },
  { id: 'coordinate-lab', label: 'Coordinate Laboratory', icon: GitBranch },
  { id: 'visualizer', label: 'Elliptic-Curve Visualizer', icon: Activity },
  { id: 'formulas', label: 'Formula Explorer', icon: Sigma },
  { id: 'algorithms', label: 'Algorithm Laboratory', icon: FlaskConical },
  { id: 'discovery', label: 'Discovery Engine', icon: Cpu },
  { id: 'phase2', label: 'Phase II Research Lab', icon: Layers },
  { id: 'benchmarks', label: 'Experimental Benchmarks', icon: Scale },
  { id: 'theorems', label: 'Theorem Registry', icon: BookOpen },
  { id: 'history', label: 'Research History', icon: History },
  { id: 'reports', label: 'Scientific Reports', icon: FileSpreadsheet },
];

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [records, setRecords] = useState<ResearchRecord[]>([]);
  const [benchmarkRuns, setBenchmarkRuns] = useState<BenchmarkRun[]>([]);
  const [selectedPubKeyHex, setSelectedPubKeyHex] = useState<string | undefined>(undefined);
  const [isCycling, setIsCycling] = useState(false);

  useEffect(() => {
    const loadStore = async () => {
      try {
        const res = await fetch('/api/research-history');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.records)) setRecords(data.records);
          if (Array.isArray(data.benchmarkRuns)) setBenchmarkRuns(data.benchmarkRuns);
          return;
        }
      } catch {
        // Fallback to local execution if API unavailable
      }
      setRecords([
        executeHypothesisExperiment('H-001'),
        executeHypothesisExperiment('H-002'),
      ]);
    };
    loadStore();
  }, []);

  const persistRecord = async (rec: ResearchRecord) => {
    setRecords((prev) => [rec, ...prev.filter((r) => r.id !== rec.id)]);
    try {
      await fetch('/api/research-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rec),
      });
    } catch {
      // keep local state
    }
  };

  const handleDeleteRecord = async (id: string) => {
    setRecords((prev) => prev.filter((r) => r.id !== id));
    try {
      await fetch(`/api/research-history/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch {
      // ignore
    }
  };

  const handleRunQuickCycle = async () => {
    setIsCycling(true);
    for (let i = 0; i < RESEARCH_HYPOTHESES.length; i++) {
      const rec = executeHypothesisExperiment(RESEARCH_HYPOTHESES[i].code, i + 11);
      await persistRecord(rec);
    }
    setIsCycling(false);
    setActiveModule('discovery');
  };

  const navigate = (id: ModuleId) => {
    setActiveModule(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 flex flex-col">
      {/* Top Bar: Strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 h-14 bg-[#07090E]/95 backdrop-blur border-b border-slate-800 px-6 flex items-center justify-between gap-8">
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-1.5 text-slate-300 hover:text-white border border-slate-800 cursor-pointer"
            aria-label="Toggle module navigation"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <button
            onClick={() => navigate('dashboard')}
            className="text-base font-semibold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Galactic ECC
          </button>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          <button
            onClick={() => navigate('dashboard')}
            className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'dashboard' ? 'text-cyan-400 underline underline-offset-8' : ''
            }`}
          >
            Dashboard
          </button>
          <button
            onClick={() => navigate('address-analyzer')}
            className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'address-analyzer' ? 'text-cyan-400 underline underline-offset-8' : ''
            }`}
          >
            Address Lab
          </button>
          <button
            onClick={() => navigate('algorithms')}
            className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'algorithms' ? 'text-cyan-400 underline underline-offset-8' : ''
            }`}
          >
            Algorithm Lab
          </button>
          <button
            onClick={() => navigate('discovery')}
            className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'discovery' ? 'text-cyan-400 underline underline-offset-8' : ''
            }`}
          >
            Discovery Engine
          </button>
          <button
            onClick={() => navigate('phase2')}
            className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'phase2' ? 'text-cyan-400 underline underline-offset-8' : ''
            }`}
          >
            Phase II Lab
          </button>
        </nav>

        <div className="shrink-0">
          <button
            onClick={() => navigate('reports')}
            className="px-4 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Export Report
          </button>
        </div>
      </header>

      <div className="flex-1 flex relative">
        {/* Left Research Station Module Rail */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-14 left-0 z-20 block' : 'hidden'
          } lg:block w-60 shrink-0 border-r border-slate-800 bg-[#0A0D14] p-4`}
        >
          <div className="text-xs font-medium text-slate-400 px-2.5 pb-3">
            Research Modules
          </div>
          <nav className="space-y-1">
            {MODULES.map((mod) => {
              const Icon = mod.icon;
              const isActive = activeModule === mod.id;
              return (
                <button
                  key={mod.id}
                  onClick={() => navigate(mod.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium transition-colors text-left cursor-pointer ${
                    isActive
                      ? 'bg-[#121927] text-cyan-300 border border-slate-700'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-[#101520] border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{mod.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace Viewport */}
        <main className="flex-1 min-w-0 p-6 lg:p-8 max-w-[1360px]">
          {activeModule === 'dashboard' && (
            <DashboardModule
              records={records}
              onNavigate={navigate}
              onRunQuickCycle={handleRunQuickCycle}
              isCycling={isCycling}
            />
          )}
          {activeModule === 'address-analyzer' && (
            <BitcoinAddressModule
              onSendPointToAnalyzer={(hex) => {
                setSelectedPubKeyHex(hex);
                navigate('pubkey-analyzer');
              }}
            />
          )}
          {activeModule === 'pubkey-analyzer' && (
            <PublicKeyModule key={selectedPubKeyHex ?? 'default'} initialHex={selectedPubKeyHex} />
          )}
          {activeModule === 'coordinate-lab' && <CoordinateLabModule />}
          {activeModule === 'visualizer' && <VisualizerModule />}
          {activeModule === 'formulas' && <FormulaExplorerModule />}
          {activeModule === 'algorithms' && <AlgorithmLabModule />}
          {activeModule === 'discovery' && (
            <DiscoveryEngineModule records={records} onRecordCreated={persistRecord} />
          )}
          {activeModule === 'phase2' && (
            <Phase2LabModule records={records} onRecordCreated={persistRecord} />
          )}
          {activeModule === 'benchmarks' && (
            <BenchmarkModule
              benchmarkRuns={benchmarkRuns}
              onNewBenchmarkRun={(run) => setBenchmarkRuns((prev) => [run, ...prev])}
            />
          )}
          {activeModule === 'theorems' && <TheoremRegistryModule />}
          {activeModule === 'history' && (
            <ResearchHistoryModule records={records} onDeleteRecord={handleDeleteRecord} />
          )}
          {activeModule === 'reports' && (
            <ReportGeneratorModule records={records} benchmarkRuns={benchmarkRuns} />
          )}
        </main>
      </div>
    </div>
  );
}
