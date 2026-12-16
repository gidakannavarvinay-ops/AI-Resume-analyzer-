import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  GitBranch,
  Loader2,
  PlusCircle,
  TrendingUp,
  Upload,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

function DeltaBadge({ label, fromVal, toVal, delta, suffix = '' }) {
  const isPositive = delta > 0;
  const isNegative = delta < 0;
  const deltaText = `${isPositive ? '+' : ''}${delta}${suffix}`;
  const badgeStyle = isPositive
    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
    : isNegative
    ? 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30'
    : 'bg-slate-800 text-slate-300 ring-1 ring-slate-700';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </p>
        <p className="mt-1 flex items-center gap-2 text-base font-bold text-white">
          <span>
            {fromVal}
            {suffix}
          </span>
          <ArrowRight className="h-4 w-4 text-slate-500" />
          <span>
            {toVal}
            {suffix}
          </span>
        </p>
      </div>
      <span className={`rounded-full px-3 py-1 text-xs font-bold ${badgeStyle}`}>
        {deltaText}
      </span>
    </div>
  );
}

export default function VersionHistoryView({
  resumes,
  selectedResume,
  onVersionAdded,
}) {
  const [baseResumeId, setBaseResumeId] = useState(
    selectedResume?.id || resumes[0]?.id || ''
  );
  const [jobTitle, setJobTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [baseAnalysisId, setBaseAnalysisId] = useState(null);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!baseResumeId && resumes.length > 0) {
      setBaseResumeId(selectedResume?.id || resumes[0].id);
    }
  }, [resumes, selectedResume?.id, baseResumeId]);

  useEffect(() => {
    if (!baseResumeId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      fetch(`/api/versions/${baseResumeId}`).then((r) => r.json()),
      fetch(`/api/resumes/${baseResumeId}/analyses`).then((r) =>
        r.ok ? r.json() : []
      ),
    ])
      .then(([verData, analyses]) => {
        if (cancelled) return;
        const verList = verData.versions || [];
        setVersions(verList);

        if (verList.length > 0) {
          setBaseAnalysisId(verList[0].analysis_id);
        } else if (Array.isArray(analyses) && analyses.length > 0) {
          setBaseAnalysisId(analyses[0].id);
        } else {
          setBaseAnalysisId(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Failed to load version history.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [baseResumeId]);

  const handleUploadVersion = async (e) => {
    e.preventDefault();
    setError(null);

    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      setError('Please select a revised .pdf or .docx resume file.');
      return;
    }
    if (!baseResumeId) {
      setError('Please select a base resume.');
      return;
    }
    if (!jobTitle.trim()) {
      setError('Please enter a Target Job Title.');
      return;
    }
    if (!jobDescription.trim() || jobDescription.trim().length < 30) {
      setError(
        'Job Description must be at least 30 characters so meaningful skill extraction can run.'
      );
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('base_resume_id', String(baseResumeId));
      formData.append('job_title', jobTitle.trim());
      formData.append('job_description', jobDescription.trim());
      if (baseAnalysisId) {
        formData.append('base_analysis_id', String(baseAnalysisId));
      }

      const res = await fetch('/api/versions/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to upload revised resume.');
      }

      setVersions(data.versions || []);
      if (data.latest_resume && onVersionAdded) {
        onVersionAdded(data.latest_resume);
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      setError(err.message || 'An error occurred while uploading the new version.');
    } finally {
      setUploading(false);
    }
  };

  const latest = versions.length > 0 ? versions[versions.length - 1] : null;
  const previous =
    versions.length >= 2 ? versions[versions.length - 2] : null;

  return (
    <div className="space-y-6">
      {/* Upload Revised Version Card */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
              <GitBranch className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Resume Version Tracking
              </h2>
              <p className="text-xs text-slate-400">
                Upload a revised resume against a Job Description to track score
                deltas and newly gained skills
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleUploadVersion} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Base Resume (v1) <span className="text-rose-400">*</span>
              </label>
              <select
                value={baseResumeId}
                onChange={(e) => setBaseResumeId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
              >
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    #{r.id} — {r.candidate_name || r.filename} ({r.filename})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Target Job Title <span className="text-rose-400">*</span>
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
              Target Job Description <span className="text-rose-400">*</span>
            </label>
            <textarea
              rows={4}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the full job description here..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-4">
            <div className="flex items-center gap-3">
              <Upload className="h-5 w-5 text-indigo-400" />
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx"
                className="text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-500/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-300 hover:file:bg-indigo-500/30"
              />
            </div>

            <button
              type="submit"
              disabled={
                uploading ||
                resumes.length === 0 ||
                !baseResumeId ||
                !jobTitle.trim() ||
                !jobDescription.trim()
              }
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Evaluating New Version...
                </>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" />
                  Upload &amp; Compare Version
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}
        </form>
      </section>

      {/* Version Comparison & Progression Chart */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/75 p-10 text-sm text-slate-300">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-400" />
          Loading version history...
        </div>
      ) : versions.length > 0 ? (
        <div className="space-y-6">
          {/* Score Delta Badges */}
          {previous && latest && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20">
              <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
                <TrendingUp className="h-4 w-4 text-emerald-400" />
                Version Comparison ({previous.version_label} vs{' '}
                {latest.version_label})
              </h3>

              <div className="grid gap-4 md:grid-cols-2">
                <DeltaBadge
                  label="Overall Match Score"
                  fromVal={previous.overall_score}
                  toVal={latest.overall_score}
                  delta={latest.overall_delta}
                  suffix="%"
                />
                <DeltaBadge
                  label="ATS Compatibility Score"
                  fromVal={previous.ats_score}
                  toVal={latest.ats_score}
                  delta={latest.ats_delta}
                />
              </div>

              <div className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Newly Gained Skills in {latest.version_label} (
                  {latest.newly_gained_skills?.length || 0})
                </p>
                {latest.newly_gained_skills?.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {latest.newly_gained_skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-500/40"
                      >
                        + {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    No new JD skills added compared to {previous.version_label}.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Recharts Line Chart: Score Progression */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20">
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-300">
              Score Progression Across Versions
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={versions}
                  margin={{ top: 10, right: 24, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="version_label"
                    tick={{ fill: '#cbd5e1', fontSize: 12 }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.75rem',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="overall_score"
                    name="Overall Match (%)"
                    stroke="#6366f1"
                    strokeWidth={3}
                    dot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ats_score"
                    name="ATS Score"
                    stroke="#10b981"
                    strokeWidth={3}
                    dot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="skill_match_score"
                    name="Skill Match (%)"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Version History Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/75 shadow-xl shadow-black/20">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/60 uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Filename</th>
                  <th className="px-4 py-3">Overall Match</th>
                  <th className="px-4 py-3">ATS Score</th>
                  <th className="px-4 py-3">Matched Skills</th>
                  <th className="px-4 py-3">Missing Skills</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-slate-200">
                {versions.map((v) => (
                  <tr key={v.version_number} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-bold text-indigo-300">
                      {v.version_label}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{v.filename}</td>
                    <td className="px-4 py-3 font-semibold">
                      {v.overall_score}%
                      {v.overall_delta !== 0 && (
                        <span
                          className={`ml-1.5 text-[11px] ${
                            v.overall_delta > 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          ({v.overall_delta > 0 ? '+' : ''}
                          {v.overall_delta}%)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {v.ats_score}
                      {v.ats_delta !== 0 && (
                        <span
                          className={`ml-1.5 text-[11px] ${
                            v.ats_delta > 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          ({v.ats_delta > 0 ? '+' : ''}
                          {v.ats_delta})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-emerald-300">
                      {v.matched_skills?.length || 0}
                    </td>
                    <td className="px-4 py-3 text-rose-300">
                      {v.missing_skills?.length || 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-8 text-center text-xs text-slate-400">
          No revised versions uploaded for this resume yet. Upload a revised PDF
          or DOCX above to start tracking v1 → v2 progression.
        </div>
      )}
    </div>
  );
}
