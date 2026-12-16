import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Award,
  CheckSquare,
  Loader2,
  Square,
  Users,
} from 'lucide-react';

const STATUS_BADGE = {
  'Strong Match': 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30',
  'Good Match': 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30',
  'Partial Match': 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30',
  'Low Match': 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30',
};

export default function RecruiterCompareView({ resumes }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [jobTitle, setJobTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [isComparing, setIsComparing] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [sortBy, setSortBy] = useState('overall_score');
  const [sortAsc, setSortAsc] = useState(false);

  const toggleResume = (id) => {
    setError(null);
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 5) {
        setError('You can compare up to 5 resumes at a time.');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleLoadSample = () => {
    setJobTitle(SAMPLE_JOB_TITLE);
    setJobDescription(SAMPLE_JOB_DESCRIPTION);
    setError(null);
  };

  const handleCompare = async (e) => {
    e.preventDefault();
    setError(null);

    if (selectedIds.length < 2 || selectedIds.length > 5) {
      setError('Please select between 2 and 5 resumes to compare.');
      return;
    }
    if (!jobTitle.trim()) {
      setError('Please enter a Job Title.');
      return;
    }
    if (!jobDescription.trim() || jobDescription.trim().length < 30) {
      setError(
        'Job Description must be at least 30 characters so meaningful skill extraction can run.'
      );
      return;
    }

    setIsComparing(true);
    try {
      const response = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resume_ids: selectedIds,
          job_title: jobTitle.trim(),
          job_description: jobDescription.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to compare resumes.');
      }
      setResult(data);
      setSortBy('overall_score');
      setSortAsc(false);
    } catch (err) {
      setError(err.message || 'An error occurred during comparison.');
    } finally {
      setIsComparing(false);
    }
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(field);
      // Missing skills defaults ascending (fewer missing = better); scores default descending
      setSortAsc(field === 'missing_skills_count');
    }
  };

  const sortedCandidates = useMemo(() => {
    if (!result?.candidates) return [];
    return [...result.candidates].sort((a, b) => {
      const valA = a[sortBy] ?? 0;
      const valB = b[sortBy] ?? 0;
      return sortAsc ? valA - valB : valB - valA;
    });
  }, [result, sortBy, sortAsc]);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Multi-Resume Comparison (Recruiter Mode)
              </h2>
              <p className="text-xs text-slate-400">
                Select 2 to 5 uploaded resumes and rank candidates against a
                single Job Description
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleCompare} className="space-y-5">
          {/* Resume Multi-Select */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Select Candidates ({selectedIds.length}/5 selected) <span className="text-rose-400">*</span>
              </label>
              <span className="text-[11px] text-slate-500">
                Minimum 2, maximum 5 resumes
              </span>
            </div>

            {resumes.length < 2 ? (
              <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-xs text-amber-300">
                Upload at least 2 resumes in Single Candidate Mode or Version
                History to run multi-resume comparison.
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {resumes.map((r) => {
                  const checked = selectedIds.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => toggleResume(r.id)}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                        checked
                          ? 'border-indigo-500/60 bg-indigo-500/10'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                      ) : (
                        <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-100">
                          {r.candidate_name || r.filename}
                        </p>
                        <p className="truncate text-[11px] text-slate-400">
                          #{r.id} &bull; {r.filename}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Job Title <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g., AI/ML Engineer Intern"
                className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Job Description <span className="text-rose-400">*</span>
            </label>
            <textarea
              rows={4}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the full job description here..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={
                isComparing ||
                resumes.length < 2 ||
                selectedIds.length < 2 ||
                !jobTitle.trim() ||
                !jobDescription.trim()
              }
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isComparing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Ranking Candidates...
                </>
              ) : (
                <>
                  <Award className="h-4 w-4" />
                  Compare &amp; Rank Resumes
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Ranked Leaderboard Table */}
      {result && (
        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/75 shadow-xl shadow-black/20">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-6 py-4">
            <div>
              <h3 className="text-sm font-bold text-white">
                Candidate Leaderboard — {result.job_title}
              </h3>
              <p className="text-xs text-slate-400">
                Click column headers to sort by Overall Match, Semantic Score,
                ATS Score, or Missing Skills
              </p>
            </div>
            <span className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
              {sortedCandidates.length} Candidates Ranked
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/60 uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('overall_score')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      Overall Match
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('semantic_score')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      Semantic Score
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('ats_score')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      ATS Score
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('missing_skills_count')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      Missing Skills
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Top Gaps</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-slate-200">
                {sortedCandidates.map((cand, idx) => (
                  <tr
                    key={cand.resume_id}
                    className="transition hover:bg-slate-800/30"
                  >
                    <td className="px-4 py-3.5 font-bold text-indigo-300">
                      #{idx + 1}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-white">
                        {cand.candidate_name}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {cand.filename}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">
                          {cand.overall_score}%
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            STATUS_BADGE[cand.status_label] ||
                            'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {cand.status_label}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-indigo-300">
                      {cand.semantic_score}%
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-emerald-300">
                      {cand.ats_score}/100
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-rose-300">
                      {cand.missing_skills_count}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {cand.missing_skills?.slice(0, 3).map((s) => (
                          <span
                            key={s}
                            className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-200"
                          >
                            {s}
                          </span>
                        ))}
                        {cand.missing_skills?.length > 3 && (
                          <span className="text-[10px] text-slate-500">
                            +{cand.missing_skills.length - 3} more
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
