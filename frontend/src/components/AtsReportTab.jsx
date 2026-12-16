import { AlertTriangle, CheckCircle2, FileCheck2, Loader2, ShieldAlert } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';

function getAtsColor(score) {
  if (score >= 80) return '#10b981';
  if (score >= 60) return '#0ea5e9';
  if (score >= 40) return '#f59e0b';
  return '#f43f5e';
}

const SEVERITY_BADGE = {
  high: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30',
  medium: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30',
  low: 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30',
};

export default function AtsReportTab({ atsReport, loading, error }) {
  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/75 p-12 text-slate-300">
        <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-indigo-400" />
        Running deterministic ATS compatibility audit...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
        {error}
      </div>
    );
  }

  if (!atsReport) {
    return (
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-10 text-center">
        <FileCheck2 className="mx-auto mb-3 h-9 w-9 text-slate-600" />
        <p className="text-sm font-medium text-slate-300">
          Upload a resume and enter a job description to begin analysis
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Click <span className="font-medium text-slate-300">Analyze Resume</span> in{' '}
          <span className="font-medium text-indigo-300">Overview &amp; Match</span> to generate your ATS Compatibility Report.
        </p>
      </div>
    );
  }

  const score = atsReport.ats_score ?? 0;
  const color = getAtsColor(score);
  const gaugeData = [
    { name: 'ATS', value: score },
    { name: 'Gap', value: Math.max(0, 100 - score) },
  ];

  const metrics = atsReport.metrics || {};

  return (
    <div className="space-y-6">
      {/* Top Row: ATS Gauge + Metrics Summary */}
      <div className="grid gap-6 md:grid-cols-12">
        <div className="print-card flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20 md:col-span-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            ATS Compatibility Score
          </p>
          <div className="relative mt-2 h-40 w-40">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={gaugeData}
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={70}
                  startAngle={90}
                  endAngle={-270}
                  dataKey="value"
                  stroke="none"
                  cornerRadius={6}
                >
                  <Cell fill={color} />
                  <Cell fill="#1e293b" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-extrabold text-white">{score}</span>
              <span className="text-[11px] text-slate-400">out of 100</span>
            </div>
          </div>
          <p className="mt-2 text-center text-xs text-slate-400">
            {score >= 80
              ? 'Strong ATS readiness'
              : score >= 60
              ? 'Good structure, minor fixes recommended'
              : 'Needs ATS formatting & impact improvements'}
          </p>
        </div>

        <div className="print-card rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20 md:col-span-7">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
            <FileCheck2 className="h-4 w-4 text-indigo-400" />
            Structural &amp; Impact Telemetry
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { label: 'Word Count', value: metrics.word_count ?? 0, ideal: '300–800' },
              {
                label: 'Quantified Bullets',
                value: metrics.quantified_achievements ?? 0,
                ideal: '3+ ideal',
              },
              {
                label: 'Action Verbs',
                value: metrics.strong_action_verbs ?? 0,
                ideal: 'Leading verbs',
              },
              {
                label: 'Passive Phrases',
                value: metrics.passive_phrases ?? 0,
                ideal: '0 ideal',
              },
              {
                label: 'Core Sections',
                value: `${metrics.sections_found?.length ?? 0}/4`,
                ideal: 'Edu, Exp, Proj, Skills',
              },
              {
                label: 'Warnings',
                value: atsReport.warnings?.length ?? 0,
                ideal: 'Action items',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
              >
                <p className="text-[11px] font-medium text-slate-400">
                  {item.label}
                </p>
                <p className="mt-1 text-xl font-bold text-white">{item.value}</p>
                <p className="mt-0.5 text-[10px] text-slate-500">{item.ideal}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Passed Checks & Warnings */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Passed Checks */}
        <div className="print-card rounded-2xl border border-emerald-500/25 bg-slate-900/75 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Passed Checks
            </h3>
            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
              {atsReport.passed_checks?.length || 0}
            </span>
          </div>
          {atsReport.passed_checks?.length > 0 ? (
            <div className="space-y-3">
              {atsReport.passed_checks.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-emerald-500/15 bg-slate-950/60 p-3.5"
                >
                  <p className="text-xs font-semibold text-emerald-200">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{item.detail}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No checks passed yet.</p>
          )}
        </div>

        {/* Warnings */}
        <div className="print-card rounded-2xl border border-amber-500/25 bg-slate-900/75 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <ShieldAlert className="h-4 w-4" />
              ATS Warnings &amp; Fixes
            </h3>
            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
              {atsReport.warnings?.length || 0}
            </span>
          </div>
          {atsReport.warnings?.length > 0 ? (
            <div className="space-y-3">
              {atsReport.warnings.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      {item.title}
                    </p>
                    {item.severity && (
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          SEVERITY_BADGE[item.severity] || SEVERITY_BADGE.medium
                        }`}
                      >
                        {item.severity}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">{item.detail}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-emerald-400">
              Zero ATS formatting warnings detected!
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
