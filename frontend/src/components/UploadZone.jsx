import { useRef, useState } from 'react';
import { AlertCircle, FileText, Loader2, UploadCloud } from 'lucide-react';

export default function UploadZone({ onUploadSuccess }) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedFileName, setSelectedFileName] = useState(null);
  const [trainingConsent, setTrainingConsent] = useState(true);
  const inputRef = useRef(null);

  const handleFile = async (file) => {
    if (!file) return;
    setError(null);

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx'].includes(ext)) {
      setError('Unsupported file format. Please upload a .pdf or .docx file.');
      return;
    }

    setSelectedFileName(file.name);
    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('training_consent', trainingConsent ? 'true' : 'false');

      const response = await fetch('/api/upload-resume', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to parse resume.');
      }

      onUploadSuccess(data);
    } catch (err) {
      setError(err.message || 'An unexpected error occurred while uploading.');
    } finally {
      setIsUploading(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const onDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFile(file);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
          Upload Resume (PDF/DOCX) <span className="text-rose-400">*</span>
        </label>
      </div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => !isUploading && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
            inputRef.current?.click();
          }
        }}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all cursor-pointer ${
          isDragging
            ? 'border-indigo-400 bg-indigo-500/10 shadow-lg shadow-indigo-500/10'
            : 'border-slate-700/80 bg-slate-900/60 hover:border-indigo-500/60 hover:bg-slate-900'
        } ${isUploading ? 'pointer-events-none opacity-80' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />

        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
          {isUploading ? (
            <Loader2 className="h-7 w-7 animate-spin" />
          ) : (
            <UploadCloud className="h-7 w-7" />
          )}
        </div>

        {isUploading ? (
          <>
            <p className="text-base font-semibold text-slate-100">
              Analyzing {selectedFileName}...
            </p>
            <p className="mt-1 text-sm text-slate-400">
              Extracting layout-aware text, NLP entities, and categorized skills
            </p>
          </>
        ) : (
          <>
            <p className="text-base font-semibold text-slate-100">
              Drop your resume here, or{' '}
              <span className="text-indigo-400 underline underline-offset-4">
                browse files
              </span>
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-400">
              <FileText className="h-3.5 w-3.5 text-slate-500" />
              Supports selectable-text <code className="text-slate-300">.pdf</code> and{' '}
              <code className="text-slate-300">.docx</code> files
            </p>
          </>
        )}
      </div>

      <label className="flex items-start gap-2.5 rounded-xl border border-slate-800/80 bg-slate-900/50 px-3.5 py-2.5 text-xs text-slate-300 cursor-pointer hover:border-slate-700">
        <input
          type="checkbox"
          checked={trainingConsent}
          onChange={(e) => setTrainingConsent(e.target.checked)}
          className="mt-0.5 h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
        />
        <span>
          Allow this resume to be stored securely to help improve our AI models.
        </span>
      </label>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
