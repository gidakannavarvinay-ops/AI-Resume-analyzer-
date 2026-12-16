import { AlertCircle, HelpCircle, Loader2, MessageSquareCode, Sparkles } from 'lucide-react';

export default function InterviewPrepTab({
  analysis,
  optimization,
  isOptimizing,
  error,
  onRunOptimize,
}) {
  if (!analysis) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-10 text-center">
        <MessageSquareCode className="mx-auto mb-3 h-9 w-9 text-indigo-400" />
        <p className="text-sm font-semibold text-slate-200">
          Run Job Description Match First
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Analyze your resume against a Job Description in{' '}
          <span className="text-indigo-300 font-medium">Overview &amp; Match</span> to
          unlock tailored interview questions.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div>
          <h3 className="text-sm font-bold text-white">
            Tailored Interview Preparation
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            5 technical &amp; scenario questions targeting your skill gaps and
            listed projects for{' '}
            <span className="text-slate-200 font-medium">{analysis.job_title}</span>.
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
              Generating Questions...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              {optimization ? 'Regenerate Questions' : 'Generate Interview Prep'}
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

      {optimization?.interview_prep && (
        <div className="space-y-4">
          {optimization.interview_prep.map((item, idx) => (
            <div
              key={idx}
              className="print-card rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-lg shadow-black/20"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-indigo-400" />
                  <span className="text-xs font-semibold text-indigo-300">
                    Question #{idx + 1}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      item.type === 'Technical'
                        ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                        : 'bg-purple-500/15 text-purple-300 ring-1 ring-purple-500/30'
                    }`}
                  >
                    {item.type}
                  </span>
                </div>
                <span className="rounded-md bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
                  Focus: {item.focus_area}
                </span>
              </div>

              <p className="text-sm font-semibold leading-relaxed text-white">
                {item.question}
              </p>

              {item.expected_key_points?.length > 0 && (
                <div className="mt-4 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                    Expected Key Points in a Strong Answer
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    {item.expected_key_points.map((pt, pIdx) => (
                      <li key={pIdx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
