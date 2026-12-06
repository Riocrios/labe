import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ResearchRecord } from '../math/discoveryEngine';

interface ResearchHistoryModuleProps {
  records: ResearchRecord[];
  onDeleteRecord: (id: string) => void;
}

export function ResearchHistoryModule({
  records,
  onDeleteRecord,
}: ResearchHistoryModuleProps) {
  const [filter, setFilter] = useState<'all' | 'verified' | 'falsified' | 'conjecture'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return records;
    return records.filter((r) => r.status === filter);
  }, [records, filter]);

  return (
    <div className="space-y-6">
      <div className="border border-slate-800 bg-[#0D111A] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">
            Persistent Research History
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Audit trail of all executed hypotheses, failed trials, verified lemmas, and
            reproducibility timestamps stored on disk.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#07090E] border border-slate-800 shrink-0">
          {(['all', 'verified', 'falsified', 'conjecture'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 text-xs font-medium capitalize whitespace-nowrap cursor-pointer ${
                filter === f ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map((rec) => {
          const isOpen = expandedId === rec.id;
          return (
            <div key={rec.id} className="border border-slate-800 bg-[#0D111A] p-5 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span className="text-cyan-400">{rec.hypothesisCode}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-400">{new Date(rec.timestamp).toLocaleString()}</span>
                    <span className="text-slate-600">·</span>
                    <span
                      className={
                        rec.status === 'verified'
                          ? 'text-emerald-400'
                          : rec.status === 'falsified'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }
                    >
                      {rec.classification}
                    </span>
                  </div>
                  <div className="text-base font-medium text-slate-100">{rec.title}</div>
                  <div className="text-xs text-slate-300">{rec.conclusion}</div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setExpandedId(isOpen ? null : rec.id)}
                    className="px-3 py-1.5 text-xs border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    {isOpen ? 'Hide Stages' : 'Inspect Stages'}
                  </button>
                  <button
                    onClick={() => onDeleteRecord(rec.id)}
                    title="Delete record"
                    className="p-1.5 border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="pt-3 border-t border-slate-800 space-y-2 text-xs font-mono">
                  {rec.stages.map((s) => (
                    <div key={s.stage} className="flex gap-3 text-slate-300">
                      <span className="text-slate-500 w-16 shrink-0">STAGE {s.stage}</span>
                      <span className={s.passed ? 'text-emerald-400 w-12 shrink-0' : 'text-rose-400 w-12 shrink-0'}>
                        {s.passed ? 'PASS' : 'FAIL'}
                      </span>
                      <span>{s.summary}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="border border-slate-800 bg-[#0D111A] p-8 text-center text-sm text-slate-400">
            No research records match the selected filter.
          </div>
        )}
      </div>
    </div>
  );
}
