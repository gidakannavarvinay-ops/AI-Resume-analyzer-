import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FolderGit2,
  Loader2,
  Sparkles,
  Wand2,
} from 'lucide-react';

export default function BulletRewriterTab({
  analysis,
  optimization,
  isOptimizing,
  error,
  onRunOptimize,
}) {
  const [copiedIdx, setCopiedIdx] = useState(null);

  const handleCopy = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  if (!analysis) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-10 text-center">
        <Wand2 className="mx-auto mb-3 h-9 w-9 text-indigo-400" />
        <p className="text-sm font-semibold text-slate-200">
          Run Job Description Match First
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Go to the <span className="text-indigo-300 font-medium">Overview &amp; Match</span> tab
          and analyze your resume against a Job Description so Gemini 2.5 Flash can
          target your exact missing skills.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Action Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div>
          <h3 className="text-sm font-bold text-white">
            Gemini 2.5 Flash Resume Optimizer
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Rewrites weak bullets into XYZ/STAR format for{' '}
            <span className="text-slate-200 font-medium">{analysis.job_title}</span>{' '}
            and recommends bridge projects for your skill gaps.
          </p>
        </div>
        <button
          type="button"
          onClick={onRunOptimize}
          disabled={isOptimizing}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-purple-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isOptimizing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Optimizing with Gemini...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              {optimization ? 'Regenerate AI Optimization' : 'Generate AI Optimization'}
            </>
          )}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {optimization && (
        <>
          {/* Rewritten Bullets */}
          <div className="print-card rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20">
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-300">
              High-Impact XYZ / STAR Rewritten Bullets
            </h3>
            <div className="space-y-4">
              {optimization.rewritten_bullets?.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
                >
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
                      Bullet #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.rewritten, idx)}
                      className="no-print inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
                    >
                      {copiedIdx === idx ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>

                  <p className="text-xs text-slate-500 line-through">
                    Original: {item.original}
                  </p>
                  <p className="mt-2 text-sm font-medium leading-relaxed text-emerald-200">
                    {item.rewritten}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {item.keywords_added?.map((kw) => (
                      <span
                        key={kw}
                        className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-500/25"
                      >
                        + {kw}
                      </span>
                    ))}
                  </div>
                  {item.improvement_note && (
                    <p className="mt-2 text-xs text-slate-400">
                      {item.improvement_note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Bridge Project Recommendations */}
          <div className="print-card rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
              <FolderGit2 className="h-4 w-4 text-purple-400" />
              Bridge Project Recommendations
            </h3>
            <div className="grid gap-4 md:grid-cols-2">
              {optimization.bridge_projects?.map((proj, idx) => (
                <div
                  key={idx}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-4"
                >
                  <div>
                    <h4 className="text-sm font-bold text-white">{proj.title}</h4>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {proj.target_skills?.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-md bg-purple-500/15 px-2 py-0.5 text-[11px] font-medium text-purple-300 ring-1 ring-purple-500/30"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-slate-300">
                      {proj.description}
                    </p>
                  </div>

                  {proj.deliverables?.length > 0 && (
                    <div className="mt-4 border-t border-slate-800 pt-3">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Key Deliverables
                      </p>
                      <ul className="space-y-1 text-xs text-slate-300">
                        {proj.deliverables.map((deliv, dIdx) => (
                          <li key={dIdx} className="flex items-start gap-1.5">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-400" />
                            <span>{deliv}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
