import { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  GitBranch,
  Lock,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import AdminVaultModal from './components/AdminVaultModal';
import JobMatchPanel from './components/JobMatchPanel';
import ProfileCard from './components/ProfileCard';
import RecruiterCompareView from './components/RecruiterCompareView';
import UploadZone from './components/UploadZone';
import VersionHistoryView from './components/VersionHistoryView';

const NAV_MODES = [
  { id: 'single', label: 'Single Candidate Mode', icon: UserCheck },
  { id: 'versions', label: 'Version History', icon: GitBranch },
  { id: 'compare', label: 'Multi-Resume Comparison', icon: Users },
];

export default function App() {
  const [mode, setMode] = useState('single');
  const [resumes, setResumes] = useState([]);
  const [activeResume, setActiveResume] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [isVaultOpen, setIsVaultOpen] = useState(false);

  const fetchResumes = useCallback(async () => {
    try {
      const response = await fetch('/api/resumes');
      if (!response.ok) return;
      const data = await response.json();
      setResumes(data);
    } catch {
      // Backend may still be starting
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    fetchResumes();
  }, [fetchResumes]);

  const handleUploadSuccess = (newResume) => {
    setResumes((prev) => [newResume, ...prev]);
    setActiveResume(newResume);
  };

  const handleVersionAdded = (newResume) => {
    setResumes((prev) => [newResume, ...prev]);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navigation */}
      <header className="no-print sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/25">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                AI Resume Analyzer
              </h1>
              <p className="text-xs text-slate-400">
                ATS Audit, Hybrid NLP Matching &amp; Gemini 2.5 Flash Optimization
              </p>
            </div>
          </div>

          {/* Mode Switcher */}
          <nav
            aria-label="Application Modes"
            className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 p-1"
          >
            {NAV_MODES.map((item) => {
              const Icon = item.icon;
              const isActive = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-indigo-500 text-white shadow-sm shadow-indigo-500/30'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {mode === 'single' && (
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Left / Main Workspace */}
            <div className="print-full-width space-y-6 lg:col-span-8">
              <div className="no-print">
                <UploadZone onUploadSuccess={handleUploadSuccess} />
              </div>

              <JobMatchPanel resume={activeResume} />
              {activeResume && <ProfileCard resume={activeResume} />}
            </div>

            {/* Right Sidebar: Previously Uploaded Resumes */}
            <aside className="no-print lg:col-span-4">
              <div className="sticky top-24 rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-xl shadow-black/20">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                    <Clock className="h-4 w-4 text-indigo-400" />
                    Uploaded Resumes
                  </h2>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs text-slate-400">
                    {resumes.length}
                  </span>
                </div>

                {loadingHistory ? (
                  <p className="text-xs text-slate-500">Loading history...</p>
                ) : resumes.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Uploaded resumes will appear here once processed.
                  </p>
                ) : (
                  <div className="max-h-[34rem] space-y-2 overflow-y-auto pr-1">
                    {resumes.map((item) => {
                      const isSelected = activeResume?.id === item.id;
                      const skillCount = Object.values(item.skills || {}).reduce(
                        (sum, arr) => sum + arr.length,
                        0
                      );
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveResume(item)}
                          className={`w-full rounded-xl border p-3.5 text-left transition ${
                            isSelected
                              ? 'border-indigo-500/60 bg-indigo-500/10'
                              : 'border-slate-800 bg-slate-950/50 hover:border-slate-700 hover:bg-slate-900'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate text-sm font-semibold text-slate-100">
                              {item.candidate_name || item.filename}
                            </p>
                            <span className="shrink-0 rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
                              {skillCount} skills
                            </span>
                          </div>
                          <p className="mt-1 truncate text-xs text-slate-400">
                            {item.filename}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {mode === 'versions' && (
          <VersionHistoryView
            resumes={resumes}
            selectedResume={activeResume}
            onVersionAdded={handleVersionAdded}
          />
        )}

        {mode === 'compare' && <RecruiterCompareView resumes={resumes} />}
      </main>

      {/* Subtle Footer with Admin Vault Access */}
      <footer className="no-print border-t border-slate-900 bg-slate-950/80 py-5">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span>AI-Powered Resume Analyzer</span>
          <button
            type="button"
            onClick={() => setIsVaultOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-slate-500 transition hover:bg-slate-900 hover:text-slate-300"
          >
            <Lock className="h-3.5 w-3.5" />
            Admin Vault
          </button>
        </div>
      </footer>

      <AdminVaultModal
        isOpen={isVaultOpen}
        onClose={() => setIsVaultOpen(false)}
        onResumeDeleted={(deletedId) => {
          setResumes((prev) => prev.filter((r) => r.id !== deletedId));
          setActiveResume((prev) => (prev?.id === deletedId ? null : prev));
        }}
      />
    </div>
  );
}
