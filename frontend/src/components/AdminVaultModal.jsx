import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Database,
  Download,
  Eye,
  FileDown,
  KeyRound,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';

const SESSION_KEY = 'admin_secret_key';

export default function AdminVaultModal({ isOpen, onClose, onResumeDeleted }) {
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [verifiedKey, setVerifiedKey] = useState(
    () => sessionStorage.getItem(SESSION_KEY) || ''
  );
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [anonymize, setAnonymize] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [viewingResume, setViewingResume] = useState(null);

  const loadAdminResumes = useCallback(async (keyToUse) => {
    if (!keyToUse) return false;
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/admin/resumes', {
        headers: { 'X-Admin-Key': keyToUse },
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) {
          sessionStorage.removeItem(SESSION_KEY);
          setVerifiedKey('');
        }
        throw new Error(data.error || 'Unauthorized access.');
      }
      sessionStorage.setItem(SESSION_KEY, keyToUse);
      setVerifiedKey(keyToUse);
      setResumes(data);
      return true;
    } catch (err) {
      setError(err.message || 'Failed to unlock Admin Vault.');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && verifiedKey) {
      loadAdminResumes(verifiedKey);
    }
  }, [isOpen, verifiedKey, loadAdminResumes]);

  const filteredResumes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return resumes;
    return resumes.filter(
      (r) =>
        (r.candidate_name || '').toLowerCase().includes(q) ||
        (r.filename || '').toLowerCase().includes(q) ||
        (r.email || '').toLowerCase().includes(q)
    );
  }, [resumes, searchQuery]);

  if (!isOpen) return null;

  const handleUnlock = async (e) => {
    e.preventDefault();
    if (!adminKeyInput.trim()) {
      setError('Please enter the ADMIN_SECRET_KEY.');
      return;
    }
    await loadAdminResumes(adminKeyInput.trim());
  };

  const handleLock = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setVerifiedKey('');
    setAdminKeyInput('');
    setResumes([]);
    setViewingResume(null);
    setError(null);
  };

  const handleDownloadOriginal = async (resume) => {
    setError(null);
    try {
      const res = await fetch(`/api/admin/resumes/${resume.id}/download`, {
        headers: { 'X-Admin-Key': verifiedKey },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Original file unavailable.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = resume.filename || `resume_${resume.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Failed to download original file.');
    }
  };

  const handleDelete = async (resume) => {
    setError(null);
    try {
      const res = await fetch(`/api/admin/resumes/${resume.id}`, {
        method: 'DELETE',
        headers: { 'X-Admin-Key': verifiedKey },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete resume.');
      }
      setResumes((prev) => prev.filter((r) => r.id !== resume.id));
      if (viewingResume?.id === resume.id) {
        setViewingResume(null);
      }
      if (onResumeDeleted) {
        onResumeDeleted(resume.id);
      }
    } catch (err) {
      setError(err.message || 'Delete failed.');
    }
  };

  const handleExportJsonl = async () => {
    setExporting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/export-training-data?anonymize=${anonymize ? 'true' : 'false'}`,
        {
          headers: { 'X-Admin-Key': verifiedKey },
        }
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to export training dataset.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'training_dataset.jsonl';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Admin Resume Vault &amp; AI Training Exporter
              </h2>
              <p className="text-xs text-slate-400">
                Permanently stored resumes, original file downloads, and JSONL
                training dataset export
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {verifiedKey && (
              <button
                type="button"
                onClick={handleLock}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
              >
                <Lock className="h-3.5 w-3.5" />
                Lock Vault
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Close Admin Vault"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {!verifiedKey ? (
            <form
              onSubmit={handleUnlock}
              className="mx-auto my-8 max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900/75 p-6"
            >
              <div className="flex items-center gap-2.5 text-slate-200">
                <KeyRound className="h-5 w-5 text-indigo-400" />
                <h3 className="text-sm font-bold">Enter Admin Secret Key</h3>
              </div>
              <p className="text-xs text-slate-400">
                Protected by <code className="text-slate-300">ADMIN_SECRET_KEY</code>{' '}
                from <code className="text-slate-300">backend/.env</code>.
              </p>
              <input
                type="password"
                value={adminKeyInput}
                onChange={(e) => setAdminKeyInput(e.target.value)}
                placeholder="Enter ADMIN_SECRET_KEY..."
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{error}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    Unlock Admin Vault
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="relative min-w-[240px] flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by candidate name, filename, or email..."
                    className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2 pl-10 pr-4 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={anonymize}
                      onChange={(e) => setAnonymize(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-indigo-500"
                    />
                    Anonymize PII (Mask Emails &amp; Phones)
                  </label>

                  <button
                    type="button"
                    onClick={handleExportJsonl}
                    disabled={exporting}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-emerald-500/20 hover:from-emerald-400 hover:to-teal-500 disabled:opacity-60"
                  >
                    {exporting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" />
                    )}
                    Export JSONL for AI Training
                  </button>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{error}</span>
                </div>
              )}

              {/* Vault Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-slate-950/70 uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Candidate Name</th>
                      <th className="px-4 py-3">File Name</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Skills</th>
                      <th className="px-4 py-3">Consent</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-slate-200">
                    {loading ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-slate-400"
                        >
                          Loading stored resumes...
                        </td>
                      </tr>
                    ) : filteredResumes.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-slate-500"
                        >
                          No matching resumes found in the vault.
                        </td>
                      </tr>
                    ) : (
                      filteredResumes.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-800/30">
                          <td className="px-4 py-3 font-semibold text-white">
                            {item.candidate_name || 'Unknown'}
                          </td>
                          <td className="px-4 py-3 text-slate-300">
                            {item.filename}
                            {item.file_size_kb && (
                              <span className="ml-1.5 text-[10px] text-slate-500">
                                ({item.file_size_kb} KB)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-400">
                            {item.created_at
                              ? new Date(item.created_at).toLocaleDateString()
                              : '—'}
                          </td>
                          <td className="px-4 py-3 font-semibold text-indigo-300">
                            {item.skills_count ?? 0}
                          </td>
                          <td className="px-4 py-3">
                            {item.training_consent ? (
                              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
                                Consented
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-400 ring-1 ring-slate-700">
                                Opted Out
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewingResume(item)}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                              >
                                <Eye className="h-3 w-3 text-indigo-400" />
                                View Parsed Data
                              </button>
                              <button
                                type="button"
                                disabled={!item.has_stored_file}
                                onClick={() => handleDownloadOriginal(item)}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                                title={
                                  item.has_stored_file
                                    ? 'Download original file'
                                    : 'Uploaded before file vault storage was enabled'
                                }
                              >
                                <Download className="h-3 w-3 text-emerald-400" />
                                Download Original
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-medium text-rose-300 ring-1 ring-rose-500/30 hover:bg-rose-500/25"
                              >
                                <Trash2 className="h-3 w-3" />
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Parsed Data Inspector Drawer */}
              {viewingResume && (
                <div className="rounded-2xl border border-indigo-500/30 bg-slate-900/90 p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Database className="h-4 w-4 text-indigo-400" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                        Parsed Record #{viewingResume.id} —{' '}
                        {viewingResume.candidate_name || viewingResume.filename}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewingResume(null)}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      Close Preview
                    </button>
                  </div>
                  <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-[11px] text-slate-300">
                    {JSON.stringify(viewingResume, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
