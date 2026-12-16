import { useState } from 'react';
import {
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCode2,
  GraduationCap,
  Mail,
  Phone,
  Sparkles,
  User,
} from 'lucide-react';

const CATEGORY_STYLES = {
  'Programming Languages': {
    badge: 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30',
    dot: 'bg-sky-400',
  },
  'AI & Machine Learning': {
    badge: 'bg-purple-500/15 text-purple-300 ring-1 ring-purple-500/30',
    dot: 'bg-purple-400',
  },
  'Web & Backend': {
    badge: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30',
    dot: 'bg-emerald-400',
  },
  'Databases & Cloud': {
    badge: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30',
    dot: 'bg-amber-400',
  },
  'Data & Analytics': {
    badge: 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30',
    dot: 'bg-cyan-400',
  },
  'Tools & DevOps': {
    badge: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30',
    dot: 'bg-rose-400',
  },
  'Soft Skills': {
    badge: 'bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30',
    dot: 'bg-indigo-400',
  },
};

const DEFAULT_STYLE = {
  badge: 'bg-slate-700/60 text-slate-200 ring-1 ring-slate-600',
  dot: 'bg-slate-400',
};

export default function ProfileCard({ resume }) {
  const [showRawText, setShowRawText] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!resume) return null;

  const skillsByCategory = resume.skills || {};
  const categoryEntries = Object.entries(skillsByCategory);
  const totalSkills = categoryEntries.reduce(
    (sum, [, items]) => sum + items.length,
    0
  );
  const wordCount = resume.raw_text
    ? resume.raw_text.trim().split(/\s+/).length
    : 0;

  const handleCopy = async () => {
    if (!resume.raw_text) return;
    try {
      await navigator.clipboard.writeText(resume.raw_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors in non-HTTPS contexts
    }
  };

  return (
    <div className="space-y-5">
      {/* Candidate Overview Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/25 to-purple-500/25 text-indigo-300 ring-1 ring-indigo-500/30">
              <User className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white">
                {resume.candidate_name || 'Candidate Name Not Detected'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Source: <span className="text-slate-300">{resume.filename}</span>
                {resume.created_at && (
                  <>
                    {' '}
                    &bull; Parsed{' '}
                    {new Date(resume.created_at).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-full bg-indigo-500/10 px-3.5 py-1.5 text-xs font-semibold text-indigo-300 ring-1 ring-indigo-500/25">
            <Sparkles className="h-3.5 w-3.5" />
            {totalSkills} {totalSkills === 1 ? 'Skill' : 'Skills'} Extracted
          </div>
        </div>

        {/* Contact Info */}
        <div className="mt-4 flex flex-wrap gap-3">
          <div className="flex items-center gap-2 rounded-xl bg-slate-950/70 px-3.5 py-2 text-sm text-slate-300 ring-1 ring-slate-800">
            <Mail className="h-4 w-4 text-indigo-400" />
            <span>{resume.email || 'No email detected'}</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-slate-950/70 px-3.5 py-2 text-sm text-slate-300 ring-1 ring-slate-800">
            <Phone className="h-4 w-4 text-emerald-400" />
            <span>{resume.phone || 'No phone detected'}</span>
          </div>
        </div>

        {/* Education & Experience/Organizations */}
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-4">
            <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <GraduationCap className="h-4 w-4 text-amber-400" />
              Education Detected
            </h3>
            {resume.education && resume.education.length > 0 ? (
              <ul className="space-y-2 text-sm text-slate-200">
                {resume.education.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 leading-snug"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">
                No education entities detected.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-4">
            <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Briefcase className="h-4 w-4 text-sky-400" />
              Organizations &amp; Experience
            </h3>
            {resume.experience && resume.experience.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {resume.experience.map((org, idx) => (
                  <span
                    key={idx}
                    className="rounded-lg bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 ring-1 ring-slate-700"
                  >
                    {org}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                No organization entities detected.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Categorized Skills Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl shadow-black/20">
        <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-300">
          Extracted Skills by Category
        </h3>

        {categoryEntries.length > 0 ? (
          <div className="space-y-4">
            {categoryEntries.map(([category, skills]) => {
              const style = CATEGORY_STYLES[category] || DEFAULT_STYLE;
              return (
                <div
                  key={category}
                  className="rounded-xl border border-slate-800/70 bg-slate-950/50 p-4"
                >
                  <div className="mb-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${style.dot}`}
                      />
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-300">
                        {category}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">
                      {skills.length}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {skills.map((skill) => (
                      <span
                        key={skill}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium ${style.badge}`}
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            No matching skills from the taxonomy were detected in this resume.
          </p>
        )}
      </div>

      {/* Collapsible Raw Extracted Text Viewer */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/75 shadow-xl shadow-black/20">
        <button
          type="button"
          onClick={() => setShowRawText((prev) => !prev)}
          className="flex w-full items-center justify-between px-6 py-4 text-left transition hover:bg-slate-800/40"
        >
          <div className="flex items-center gap-2.5">
            <FileCode2 className="h-4 w-4 text-indigo-400" />
            <span className="text-sm font-semibold text-slate-200">
              Raw Extracted Text
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs text-slate-400">
              {wordCount} words
            </span>
          </div>
          {showRawText ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showRawText && (
          <div className="border-t border-slate-800 bg-slate-950/80 p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs text-slate-400">
                Blocks sorted by vertical &amp; horizontal coordinates{' '}
                <code className="text-slate-300">(y0, x0)</code> for multi-column
                accuracy
              </p>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Text
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-300">
              {resume.raw_text}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
