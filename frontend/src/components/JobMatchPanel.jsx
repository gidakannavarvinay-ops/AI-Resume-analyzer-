import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FileCheck2,
  Loader2,
  MessageSquareCode,
  Printer,
  Sparkles,
  Target,
  Wand2,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import AtsReportTab from './AtsReportTab';
import BulletRewriterTab from './BulletRewriterTab';
import InterviewPrepTab from './InterviewPrepTab';

const STATUS_BADGE_STYLES = {
  'Strong Match': 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30',
  'Good Match': 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30',
  'Partial Match': 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30',
  'Low Match': 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30',
};

const TABS = [
  { id: 'overview', label: 'Overview & Match', icon: Target },
  { id: 'ats', label: 'ATS Compatibility Report', icon: FileCheck2 },
  { id: 'rewriter', label: 'AI Bullet Rewriter', icon: Wand2 },
  { id: 'interview', label: 'Interview Prep', icon: MessageSquareCode },
];

function getScoreColor(score) {
  if (score >= 80) return '#10b981';
  if (score >= 60) return '#0ea5e9';
  if (score >= 40) return '#f59e0b';
  return '#f43f5e';
}

export default function JobMatchPanel({ resume }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [jobTitle, setJobTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState(null);
  const [analysis, setAnalysis] = useState(null);

  // ATS Compatibility State
  const [atsReport, setAtsReport] = useState(null);
  const [atsLoading, setAtsLoading] = useState(false);
  const [atsError, setAtsError] = useState(null);

  // Gemini AI Optimization State
  const [optimization, setOptimization] = useState(null);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optError, setOptError] = useState(null);

  // Reset all analysis results when switching or uploading a resume (never auto-run)
  useEffect(() => {
    setJobTitle('');
    setJobDescription('');
    setError(null);
    setAnalysis(null);
    setOptimization(null);
    setOptError(null);
    setAtsReport(null);
    setAtsError(null);
    setActiveTab('overview');
  }, [resume?.id]);

  const handleAnalyze = async (e) => {
    e.preventDefault();
    setError(null);

    if (!resume?.id) {
      setError('Please upload or select a resume first.');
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

    setIsAnalyzing(true);
    setAtsLoading(true);
    setAtsError(null);
    setOptimization(null);
    setOptError(null);

    try {
      const [analyzeRes, atsRes] = await Promise.all([
        fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            resume_id: resume.id,
            job_title: jobTitle.trim(),
            job_description: jobDescription.trim(),
          }),
        }),
        fetch(`/api/resumes/${resume.id}/ats`),
      ]);

      const analyzeData = await analyzeRes.json();
      if (!analyzeRes.ok) {
        throw new Error(analyzeData.error || 'Failed to analyze job match.');
      }
      setAnalysis(analyzeData);

      const atsData = await atsRes.json();
      if (!atsRes.ok) {
        setAtsError(atsData.error || 'Failed to run ATS audit.');
      } else {
        setAtsReport(atsData);
      }
    } catch (err) {
      setError(err.message || 'An unexpected error occurred during analysis.');
    } finally {
      setIsAnalyzing(false);
      setAtsLoading(false);
    }
  };

  const handleRunOptimize = async () => {
    if (!analysis?.id || !resume?.id) return;
    setIsOptimizing(true);
    setOptError(null);

    try {
      const response = await fetch('/api/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resume_id: resume.id,
          analysis_id: analysis.id,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate AI optimization.');
      }
      setOptimization(data);
    } catch (err) {
      setOptError(err.message || 'Failed to contact Gemini optimization endpoint.');
    } finally {
      setIsOptimizing(false);
    }
  };

  const gaugeScore = analysis ? Math.max(0, Math.min(100, analysis.overall_score)) : 0;
  const gaugeColor = getScoreColor(gaugeScore);
  const gaugeData = [
    { name: 'Match', value: gaugeScore },
    { name: 'Gap', value: Math.max(0, 100 - gaugeScore) },
  ];

  const chartData = analysis?.skill_breakdown || [];
  const barChartHeight = Math.max(240, chartData.length * 32 + 40);

  return (
    <div className="space-y-6">
      {/* Tab Navigation + Print Report Button */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/75 p-2">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/25'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
                {tab.id === 'ats' && atsReport && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {atsReport.ats_score}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
        >
          <Printer className="h-3.5 w-3.5 text-indigo-400" />
          Print / Save PDF Report
        </button>
      </div>

      {/* TAB 1: Overview & Match */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Job Description Input Form */}
          <section className="no-print rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
                  <Target className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">
                    Job Description Match &amp; Skill Gap Analysis
                  </h2>
                  <p className="text-xs text-slate-400">
                    {resume ? (
                      <>
                        Selected resume:{' '}
                        <span className="font-medium text-slate-200">
                          {resume.candidate_name || resume.filename}
                        </span>
                      </>
                    ) : (
                      'Upload or select a resume to compare against a target role'
                    )}
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleAnalyze} className="space-y-4">
              <div>
                <label
                  htmlFor="job-title"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  Target Job Title <span className="text-rose-400">*</span>
                </label>
                <input
                  id="job-title"
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g., AI/ML Engineer Intern"
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label
                  htmlFor="job-description"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  Job Description <span className="text-rose-400">*</span>
                </label>
                <textarea
                  id="job-description"
                  rows={6}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste the full job description here..."
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-3 text-sm leading-relaxed text-slate-100 placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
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

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={
                    isAnalyzing ||
                    !resume?.id ||
                    !jobTitle.trim() ||
                    !jobDescription.trim()
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Running Hybrid Match...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Analyze Resume
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>

          {/* Analytics Results Dashboard or Empty State */}
          {!analysis ? (
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-10 text-center">
              <Target className="mx-auto mb-3 h-9 w-9 text-slate-600" />
              <p className="text-sm font-medium text-slate-300">
                Upload a resume and enter a job description to begin analysis
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Fill in all required (<span className="text-rose-400">*</span>)
                fields above and click <span className="text-slate-300 font-medium">Analyze Resume</span>.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Top Row: Circular Gauge + 3 Sub-Scores */}
              <div className="grid gap-6 md:grid-cols-12">
                <div className="print-card flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20 md:col-span-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Overall Match Score
                  </p>

                  <div className="relative mt-2 h-44 w-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={gaugeData}
                          cx="50%"
                          cy="50%"
                          innerRadius={58}
                          outerRadius={76}
                          startAngle={90}
                          endAngle={-270}
                          dataKey="value"
                          stroke="none"
                          cornerRadius={6}
                        >
                          <Cell fill={gaugeColor} />
                          <Cell fill="#1e293b" />
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-3xl font-extrabold text-white">
                        {analysis.overall_score}%
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Hybrid Score
                      </span>
                    </div>
                  </div>

                  <span
                    className={`mt-1 rounded-full px-3.5 py-1 text-xs font-semibold ${
                      STATUS_BADGE_STYLES[analysis.status_label] ||
                      'bg-slate-800 text-slate-200'
                    }`}
                  >
                    {analysis.status_label}
                  </span>
                  <p className="mt-2 text-center text-xs text-slate-400">
                    Role:{' '}
                    <span className="text-slate-200">{analysis.job_title}</span>
                  </p>
                </div>

                <div className="print-card flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20 md:col-span-7">
                  <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                      Hybrid Scoring Breakdown
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Weighted combination of taxonomy coverage, MiniLM semantic
                      similarity, and TF-IDF keyword overlap
                    </p>
                  </div>

                  <div className="mt-5 space-y-5">
                    {[
                      {
                        label: 'Skill Taxonomy Match',
                        weight: '50% weight',
                        score: analysis.skill_match_score,
                        barColor: 'bg-emerald-500',
                        textColor: 'text-emerald-300',
                      },
                      {
                        label: 'Semantic Similarity (all-MiniLM-L6-v2)',
                        weight: '35% weight',
                        score: analysis.semantic_score,
                        barColor: 'bg-indigo-500',
                        textColor: 'text-indigo-300',
                      },
                      {
                        label: 'TF-IDF Keyword Overlap',
                        weight: '15% weight',
                        score: analysis.tfidf_score,
                        barColor: 'bg-sky-500',
                        textColor: 'text-sky-300',
                      },
                    ].map((metric) => (
                      <div key={metric.label}>
                        <div className="mb-1.5 flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-200">
                            {metric.label}{' '}
                            <span className="text-slate-500">
                              ({metric.weight})
                            </span>
                          </span>
                          <span className={`font-bold ${metric.textColor}`}>
                            {metric.score}%
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${metric.barColor}`}
                            style={{
                              width: `${Math.max(
                                0,
                                Math.min(100, metric.score)
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Horizontal Bar Chart: Per-Skill Match Percentages */}
              <div className="print-card rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                      Per-Skill Match Breakdown
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Individual match percentage for each skill required in the
                      Job Description
                    </p>
                  </div>
                  <span className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
                    {chartData.length} JD Skills Evaluated
                  </span>
                </div>

                {chartData.length > 0 ? (
                  <div style={{ width: '100%', height: barChartHeight }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        layout="vertical"
                        margin={{ top: 8, right: 28, left: 16, bottom: 8 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#1e293b"
                          horizontal={false}
                        />
                        <XAxis
                          type="number"
                          domain={[0, 100]}
                          tick={{ fill: '#94a3b8', fontSize: 11 }}
                          unit="%"
                        />
                        <YAxis
                          type="category"
                          dataKey="skill"
                          width={150}
                          tick={{ fill: '#e2e8f0', fontSize: 12 }}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            borderColor: '#334155',
                            borderRadius: '0.75rem',
                            color: '#f8fafc',
                            fontSize: '12px',
                          }}
                          formatter={(value) => [`${value}%`, 'Match']}
                        />
                        <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={18}>
                          {chartData.map((entry) => (
                            <Cell
                              key={entry.skill}
                              fill={entry.score > 0 ? '#10b981' : '#f43f5e'}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    No taxonomy skills were detected in the Job Description.
                  </p>
                )}
              </div>

              {/* Side-by-Side Skill Gap Cards */}
              <div className="grid gap-5 md:grid-cols-3">
                <div className="print-card rounded-2xl border border-emerald-500/25 bg-slate-900/75 p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Matched Skills
                    </h4>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                      {analysis.matched_skills?.length || 0}
                    </span>
                  </div>
                  {analysis.matched_skills?.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {analysis.matched_skills.map((item) => (
                        <span
                          key={item.skill}
                          className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-200 ring-1 ring-emerald-500/30"
                        >
                          {item.skill}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      No direct JD skill matches found.
                    </p>
                  )}
                </div>

                <div className="print-card rounded-2xl border border-rose-500/25 bg-slate-900/75 p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-300">
                      <XCircle className="h-4 w-4" />
                      Missing Skills
                    </h4>
                    <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-300">
                      {analysis.missing_skills?.length || 0}
                    </span>
                  </div>
                  {analysis.missing_skills?.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {analysis.missing_skills.map((item) => (
                        <span
                          key={item.skill}
                          className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-200 ring-1 ring-rose-500/30"
                        >
                          {item.skill}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-emerald-400">
                      All required JD skills are covered!
                    </p>
                  )}
                </div>

                <div className="print-card rounded-2xl border border-amber-500/25 bg-slate-900/75 p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                      <BookOpen className="h-4 w-4" />
                      Recommended to Learn
                    </h4>
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                      {analysis.missing_skills?.length || 0}
                    </span>
                  </div>
                  {analysis.missing_skills?.length > 0 ? (
                    <ul className="space-y-2 text-xs text-slate-300">
                      {analysis.missing_skills.slice(0, 6).map((item) => (
                        <li
                          key={item.skill}
                          className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-1.5 ring-1 ring-slate-800"
                        >
                          <span className="font-medium text-amber-200">
                            {item.skill}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {item.category}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-400">
                      No critical skill gaps detected.
                    </p>
                  )}

                  {analysis.bonus_skills?.length > 0 && (
                    <div className="mt-4 border-t border-slate-800 pt-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                        Bonus Skills on Resume ({analysis.bonus_skills.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {analysis.bonus_skills.slice(0, 8).map((item) => (
                          <span
                            key={item.skill}
                            className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-300 ring-1 ring-sky-500/20"
                          >
                            {item.skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ATS Compatibility Report */}
      {activeTab === 'ats' && (
        <AtsReportTab
          atsReport={atsReport}
          loading={atsLoading}
          error={atsError}
        />
      )}

      {/* TAB 3: AI Bullet Rewriter */}
      {activeTab === 'rewriter' && (
        <BulletRewriterTab
          analysis={analysis}
          optimization={optimization}
          isOptimizing={isOptimizing}
          error={optError}
          onRunOptimize={handleRunOptimize}
        />
      )}

      {/* TAB 4: Interview Prep */}
      {activeTab === 'interview' && (
        <InterviewPrepTab
          analysis={analysis}
          optimization={optimization}
          isOptimizing={isOptimizing}
          error={optError}
          onRunOptimize={handleRunOptimize}
        />
      )}
    </div>
  );
}
