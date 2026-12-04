import React, { useEffect, useRef, useState } from 'react';
import {
  TrendingUp,
  Plus,
  Edit3,
  Trash2,
  FileText,
  Upload,
  Eye,
  ExternalLink,
  Download,
  X,
  CheckCircle2,
  Link2,
} from 'lucide-react';
import { useAdminData } from '../../context/AdminDataContext';
import { CutoffRoundDocument, RankVsMarksTier } from '../../types';

const MAX_DIRECT_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB hard limit matching Android CutoffFileHelper

interface DraftFileState {
  fileName: string;
  fileExtension: string;
  mimeType: string;
  fileSizeBytes: number;
  fileSizeLabel: string;
  base64Content: string;
}

interface RoundSlotFormState {
  year: string;
  note: string;
  externalUrl: string;
  draftFile: DraftFileState | null;
  isSaving: boolean;
}

function formatBytesLabel(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function resolveMimeType(file: File, ext: string): string {
  if (file.type) return file.type;
  const map: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    txt: 'text/plain',
    csv: 'text/csv',
    json: 'application/json',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
  return map[ext] || 'application/octet-stream';
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file'));
    reader.readAsDataURL(file);
  });
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'application/octet-stream' });
  return URL.createObjectURL(blob);
}

const ROUND_THEMES: Record<
  number,
  { badgeBg: string; border: string; btn: string; outlineBtn: string }
> = {
  1: {
    badgeBg: 'bg-indigo-600 text-white',
    border: 'border-indigo-200',
    btn: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    outlineBtn: 'border-indigo-300 text-indigo-700 hover:bg-indigo-50',
  },
  2: {
    badgeBg: 'bg-teal-600 text-white',
    border: 'border-teal-200',
    btn: 'bg-teal-600 hover:bg-teal-700 text-white',
    outlineBtn: 'border-teal-300 text-teal-700 hover:bg-teal-50',
  },
  3: {
    badgeBg: 'bg-amber-600 text-white',
    border: 'border-amber-200',
    btn: 'bg-amber-600 hover:bg-amber-700 text-white',
    outlineBtn: 'border-amber-300 text-amber-700 hover:bg-amber-50',
  },
};

export const RankVsMarksTab: React.FC = () => {
  const {
    rankTiers,
    saveRankTier,
    deleteRankTier,
    cutoffRounds,
    saveCutoffRound,
    deleteCutoffRound,
    fetchCutoffRoundBase64,
    notifySuccess,
    notifyError,
    requestConfirm,
  } = useAdminData();

  // 3 Round Slot Form States
  const [slotForms, setSlotForms] = useState<Record<number, RoundSlotFormState>>({
    1: { year: '2025', note: '', externalUrl: '', draftFile: null, isSaving: false },
    2: { year: '2025', note: '', externalUrl: '', draftFile: null, isSaving: false },
    3: { year: '2025', note: '', externalUrl: '', draftFile: null, isSaving: false },
  });

  const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  // Sync slot form defaults from live Firestore rounds (preserving unsaved draftFile)
  useEffect(() => {
    setSlotForms((prev) => {
      const next = { ...prev };
      [1, 2, 3].forEach((rNum) => {
        const live = cutoffRounds.find((r) => r.roundNumber === rNum);
        if (live) {
          next[rNum] = {
            ...prev[rNum],
            year: live.year || '2025',
            note: live.description || '',
            externalUrl: live.externalUrl || '',
          };
        }
      });
      return next;
    });
  }, [cutoffRounds]);

  // Preview Modal State
  const [previewDoc, setPreviewDoc] = useState<{
    round: CutoffRoundDocument;
    blobUrl: string;
    textContent?: string;
  } | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      if (previewDoc?.blobUrl) URL.revokeObjectURL(previewDoc.blobUrl);
    };
  }, [previewDoc]);

  const handlePickFile = async (roundNumber: number, file: File | null) => {
    if (!file) return;
    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      notifyError('File exceeds the 12 MB upload limit. Please compress or use an External / Google Drive URL.');
      return;
    }
    try {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      const mimeType = resolveMimeType(file, ext);
      const base64Content = await readFileAsBase64(file);
      const draft: DraftFileState = {
        fileName: file.name,
        fileExtension: ext,
        mimeType,
        fileSizeBytes: file.size,
        fileSizeLabel: formatBytesLabel(file.size),
        base64Content,
      };
      setSlotForms((prev) => ({
        ...prev,
        [roundNumber]: { ...prev[roundNumber], draftFile: draft },
      }));
    } catch (err: any) {
      notifyError(err?.message || 'Unable to read selected file');
    }
  };

  const handlePublishSlot = async (roundNumber: number, existing?: CutoffRoundDocument) => {
    const form = slotForms[roundNumber];
    const cleanUrl = form.externalUrl.trim();
    const cleanYear = form.year.trim() || '2025';
    const hasDraft = Boolean(form.draftFile);
    const hasExistingEmbedded = Boolean(existing && (existing.inlineBase64 || existing.chunkCount > 0));

    if (!hasDraft && !cleanUrl && !hasExistingEmbedded) {
      notifyError(`Please select a file or paste an External / Google Drive URL for Round ${roundNumber}.`);
      return;
    }

    setSlotForms((prev) => ({
      ...prev,
      [roundNumber]: { ...prev[roundNumber], isSaving: true },
    }));

    const fileName = form.draftFile
      ? form.draftFile.fileName
      : existing?.fileName && !cleanUrl
      ? existing.fileName
      : cleanUrl
      ? `KCET_${cleanYear}_Round_${roundNumber}_Cutoff`
      : existing?.fileName || `KCET_${cleanYear}_Round_${roundNumber}_Cutoff`;

    const fileExtension = form.draftFile
      ? form.draftFile.fileExtension
      : existing?.fileExtension || (cleanUrl ? 'link' : '');

    const mimeType = form.draftFile
      ? form.draftFile.mimeType
      : existing?.mimeType || (cleanUrl ? 'text/uri-list' : '');

    const fileSizeBytes = form.draftFile ? form.draftFile.fileSizeBytes : existing?.fileSizeBytes || 0;
    const fileSizeLabel = form.draftFile
      ? form.draftFile.fileSizeLabel
      : existing?.fileSizeLabel || (cleanUrl ? 'External Link' : '');

    const ok = await saveCutoffRound({
      roundNumber,
      year: cleanYear,
      description: form.note.trim(),
      fileName,
      fileExtension,
      mimeType,
      fileSizeBytes,
      fileSizeLabel,
      externalUrl: cleanUrl,
      fullBase64: form.draftFile ? form.draftFile.base64Content : null,
      preserveExistingFileIfBlank: !form.draftFile && hasExistingEmbedded,
    });

    setSlotForms((prev) => ({
      ...prev,
      [roundNumber]: {
        ...prev[roundNumber],
        draftFile: ok ? null : prev[roundNumber].draftFile,
        isSaving: false,
      },
    }));
  };

  const handleRemoveSlot = async (roundNumber: number) => {
    const confirmed = await requestConfirm({
      title: `Remove Round ${roundNumber} Cutoff?`,
      message: `This removes the Round ${roundNumber} document from Firebase and hides Slot ${roundNumber} from all students.`,
      confirmText: 'Remove',
      cancelText: 'Cancel',
      isDestructive: true,
    });
    if (!confirmed) return;
    const ok = await deleteCutoffRound(roundNumber);
    if (ok) {
      setSlotForms((prev) => ({
        ...prev,
        [roundNumber]: { year: '2025', note: '', externalUrl: '', draftFile: null, isSaving: false },
      }));
    }
  };

  const handlePreviewSlot = async (round: CutoffRoundDocument) => {
    const hasEmbedded = Boolean(round.inlineBase64 || round.chunkCount > 0);
    if (!hasEmbedded && round.externalUrl) {
      window.open(round.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      setIsLoadingPreview(round.roundNumber);
      const base64 = await fetchCutoffRoundBase64(round);
      if (!base64) {
        if (round.externalUrl) {
          window.open(round.externalUrl, '_blank', 'noopener,noreferrer');
        } else {
          notifyError('No file data found for this cutoff document.');
        }
        return;
      }
      const blobUrl = base64ToBlobUrl(base64, round.mimeType);
      const isText =
        round.mimeType.startsWith('text/') ||
        ['txt', 'csv', 'json'].includes((round.fileExtension || '').toLowerCase());
      let textContent: string | undefined;
      if (isText) {
        try {
          textContent = atob(base64).slice(0, 250_000);
        } catch {}
      }
      setPreviewDoc({ round, blobUrl, textContent });
    } catch (err: any) {
      notifyError(err?.message || 'Failed to load cutoff document preview.');
    } finally {
      setIsLoadingPreview(null);
    }
  };

  // Rank vs Marks Range Form State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<RankVsMarksTier>({
    id: `rank_${Date.now()}`,
    marksRange: '140 - 155',
    expectedRankRange: '500 - 1,200',
    year: '2025',
    minMarks: 140,
    maxMarks: 155,
    description: 'Strong chances for top circuit branches in RVCE, BMSCE, and MSRIT.',
  });

  const handleOpenAdd = () => {
    setEditingId(null);
    setFormData({
      id: `rank_${Date.now()}`,
      marksRange: '',
      expectedRankRange: '',
      year: '2025',
      minMarks: 100,
      maxMarks: 109,
      description: '',
    });
    setIsFormOpen(true);
  };

  const handleEdit = (tier: RankVsMarksTier) => {
    setEditingId(tier.id);
    setFormData({ ...tier });
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.marksRange.trim()) return;
    await saveRankTier(formData);
    notifySuccess(
      editingId
        ? `Rank Tier "${formData.marksRange}" updated!`
        : `Rank Tier "${formData.marksRange}" saved to Firebase!`,
      editingId ? 'Tier Updated' : 'Tier Saved'
    );
    setIsFormOpen(false);
  };

  // Sort tiers by minMarks / maxMarks descending
  const sortedTiers = [...rankTiers].sort((a, b) => b.minMarks - a.minMarks || b.maxMarks - a.maxMarks);

  return (
    <div className="space-y-6 pb-10">
      {/* ============================================================ */}
      {/* 1. Previous Year Cutoff Documents (3 Round Slots)           */}
      {/* ============================================================ */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
        <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
          <FileText className="w-5 h-5 text-indigo-600" />
          <span>Previous Year Cutoff Documents (3 Round Slots)</span>
        </h2>
        <p className="text-xs font-semibold text-slate-500">
          Upload PDF, DOC, DOCX, XLS, XLSX, CSV, TXT, images or any format for Round 1, Round 2 &amp; Round 3. Empty rounds are automatically hidden from students.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((roundNum) => {
          const liveRound = cutoffRounds.find((r) => r.roundNumber === roundNum);
          const form = slotForms[roundNum];
          const theme = ROUND_THEMES[roundNum];
          const isPublished = Boolean(liveRound);
          const badgeLabel = (
            form.draftFile?.fileExtension ||
            liveRound?.fileExtension ||
            (liveRound?.externalUrl ? 'LINK' : 'FILE')
          ).toUpperCase();

          return (
            <div
              key={roundNum}
              className={`bg-white rounded-2xl border ${theme.border} p-4 sm:p-5 shadow-sm flex flex-col justify-between space-y-4`}
            >
              <div className="space-y-3.5">
                {/* Slot Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`px-3 py-1 rounded-lg text-xs font-black ${theme.badgeBg}`}>
                      Round {roundNum}
                    </span>
                    <span className="text-sm font-extrabold text-slate-900">
                      Slot {roundNum} Cutoff
                    </span>
                  </div>
                  {isPublished ? (
                    <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-black tracking-wide">
                      PUBLISHED
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] font-black tracking-wide">
                      EMPTY (HIDDEN)
                    </span>
                  )}
                </div>

                {/* Published File Card */}
                {liveRound && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <span className="px-2 py-1 rounded-md bg-indigo-100 text-indigo-800 text-[10px] font-black shrink-0">
                        {badgeLabel}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {liveRound.fileName || liveRound.roundTitle}
                        </p>
                        <p className="text-[11px] font-semibold text-slate-500">
                          KCET {liveRound.year || '2025'}
                          {liveRound.fileSizeLabel ? ` • ${liveRound.fileSizeLabel}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isLoadingPreview === roundNum}
                        onClick={() => handlePreviewSlot(liveRound)}
                        className="py-1.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-indigo-700 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{isLoadingPreview === roundNum ? 'Loading...' : 'Preview'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSlot(roundNum)}
                        className="py-1.5 px-3 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Year & Note Inputs */}
                <div className="grid grid-cols-5 gap-2.5">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Year (e.g. 2025)
                    </label>
                    <input
                      type="text"
                      value={form.year}
                      onChange={(e) =>
                        setSlotForms((prev) => ({
                          ...prev,
                          [roundNum]: { ...prev[roundNum], year: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Note (optional)
                    </label>
                    <input
                      type="text"
                      value={form.note}
                      onChange={(e) =>
                        setSlotForms((prev) => ({
                          ...prev,
                          [roundNum]: { ...prev[roundNum], note: e.target.value },
                        }))
                      }
                      placeholder="Note (optional)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                {/* File Picker Button */}
                <input
                  ref={(el) => {
                    fileInputRefs.current[roundNum] = el;
                  }}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    handlePickFile(roundNum, f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRefs.current[roundNum]?.click()}
                  className={`w-full py-2.5 px-3 rounded-xl border bg-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer ${theme.outlineBtn}`}
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {form.draftFile
                      ? `Selected: ${form.draftFile.fileName} (${form.draftFile.fileSizeLabel})`
                      : `Select Round ${roundNum} File (PDF, DOC, XLSX, Any Format)`}
                  </span>
                </button>

                {/* External / Google Drive URL */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Or Paste External / Google Drive URL (Optional)
                  </label>
                  <div className="relative">
                    <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={form.externalUrl}
                      onChange={(e) =>
                        setSlotForms((prev) => ({
                          ...prev,
                          [roundNum]: { ...prev[roundNum], externalUrl: e.target.value },
                        }))
                      }
                      placeholder="https://drive.google.com/..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={form.isSaving}
                onClick={() => handlePublishSlot(roundNum, liveRound)}
                className={`w-full py-2.5 px-4 rounded-xl text-xs font-black shadow-sm transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5 ${theme.btn}`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {form.isSaving
                    ? 'Saving...'
                    : isPublished
                    ? `Update Round ${roundNum} Cutoff`
                    : `Upload & Publish Round ${roundNum}`}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* ============================================================ */}
      {/* 2. Marks vs Rank Predictor Ranges (Firebase)                 */}
      {/* ============================================================ */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-card border border-admin-cardBorder shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-admin-heading flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-admin-primary" />
            Live Rank vs Marks Ranges in Firebase ({sortedTiers.length})
          </h2>
          <p className="text-sm text-admin-muted mt-0.5">
            Configure expected Karnataka state ranks according to total PCM / PCB aggregate scores.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-button bg-admin-royal hover:bg-blue-700 text-white font-bold text-sm shadow transition-all active:scale-95 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Rank Range</span>
        </button>
      </div>

      {/* Add / Edit Form Card */}
      {isFormOpen && (
        <div className="bg-white rounded-card border-2 border-admin-primary/40 shadow-lg p-6 animate-fadeIn">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
            <h3 className="font-bold text-base text-admin-heading flex items-center gap-2">
              <span className="p-1 rounded-md bg-indigo-50 text-admin-primary">
                {editingId ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </span>
              {editingId ? 'Edit KCET Marks vs Rank Range' : 'Add / Edit KCET Marks vs Rank Range (Firebase)'}
            </h3>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-admin-heading mb-1">
                  Marks Range (e.g. 150 - 159)
                </label>
                <input
                  type="text"
                  value={formData.marksRange}
                  onChange={(e) => setFormData({ ...formData, marksRange: e.target.value })}
                  placeholder="e.g. 150 - 159"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-admin-heading mb-1">
                  Expected Rank (e.g. 251 - 800)
                </label>
                <input
                  type="text"
                  value={formData.expectedRankRange}
                  onChange={(e) => setFormData({ ...formData, expectedRankRange: e.target.value })}
                  placeholder="e.g. 251 - 800"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-admin-heading mb-1">
                  Data Year (e.g. 2025)
                </label>
                <input
                  type="text"
                  value={formData.year}
                  onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                  placeholder="2025"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-admin-heading mb-1">
                  Min Marks (e.g. 150)
                </label>
                <input
                  type="number"
                  value={formData.minMarks}
                  onChange={(e) => setFormData({ ...formData, minMarks: Number(e.target.value) })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-admin-heading mb-1">
                  Max Marks (e.g. 159)
                </label>
                <input
                  type="number"
                  value={formData.maxMarks}
                  onChange={(e) => setFormData({ ...formData, maxMarks: Number(e.target.value) })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-admin-heading mb-1">
                College Scope / Recommendation Advice
              </label>
              <textarea
                rows={2}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Expected colleges: RVCE, BMSCE, Dayananda Sagar, UVCE..."
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-sm font-bold bg-admin-primary hover:bg-indigo-700 text-white shadow-md cursor-pointer"
              >
                Save Rank Range to Firebase
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rank Tiers Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sortedTiers.map((tier, idx) => (
          <div
            key={tier.id}
            className="bg-white rounded-card border border-admin-cardBorder p-5 shadow-sm hover:shadow transition-shadow flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-2">
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Tier #{idx + 1} • {tier.year}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleEdit(tier)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-admin-primary hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={async () => {
                      const ok = await requestConfirm({
                        title: 'Delete Rank vs Marks Tier',
                        itemName: `${tier.marksRange} → ${tier.expectedRankRange}`,
                        message: `Are you sure you want to delete this prediction band?`,
                        isDestructive: true,
                      });
                      if (ok) {
                        await deleteRankTier(tier.id);
                        notifySuccess(`Rank Tier "${tier.marksRange}" deleted.`, 'Tier Deleted');
                      }
                    }}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-admin-destructive hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-baseline justify-between mb-2">
                <div>
                  <span className="text-sm text-slate-500 font-medium">Marks Range</span>
                  <div className="text-base font-extrabold text-admin-heading">{tier.marksRange}</div>
                </div>
                <div className="text-right">
                  <span className="text-sm text-slate-500 font-medium">Predicted Rank</span>
                  <div className="text-base font-extrabold text-emerald-600">{tier.expectedRankRange}</div>
                </div>
              </div>

              <p className="text-sm text-admin-muted leading-relaxed line-clamp-2 mb-2">
                {tier.description || 'No advice notes added.'}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-sm text-slate-500">
              <span>Min: {tier.minMarks} • Max: {tier.maxMarks}</span>
              <span className="font-mono text-[10px]">ID: {tier.id}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Preview Modal for Embedded / Chunked Cutoff Files */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-slate-900 truncate">
                  Round {previewDoc.round.roundNumber}: {previewDoc.round.fileName}
                </h3>
                <p className="text-xs font-semibold text-slate-500">
                  KCET {previewDoc.round.year} • {previewDoc.round.fileSizeLabel}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.blobUrl}
                  download={previewDoc.round.fileName || `round_${previewDoc.round.roundNumber}_cutoff`}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                {previewDoc.round.externalUrl && (
                  <a
                    href={previewDoc.round.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-extrabold inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Link</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 bg-slate-50 flex items-center justify-center min-h-[300px]">
              {previewDoc.round.mimeType.startsWith('image/') ? (
                <img
                  src={previewDoc.blobUrl}
                  alt={previewDoc.round.fileName}
                  className="max-w-full max-h-[68vh] object-contain rounded-lg shadow-sm"
                />
              ) : previewDoc.round.mimeType === 'application/pdf' ? (
                <iframe
                  src={previewDoc.blobUrl}
                  title={previewDoc.round.fileName}
                  className="w-full h-[68vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : previewDoc.textContent !== undefined ? (
                <pre className="w-full max-h-[68vh] overflow-auto bg-white p-4 rounded-xl border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap">
                  {previewDoc.textContent}
                </pre>
              ) : (
                <div className="text-center space-y-3 py-8">
                  <FileText className="w-12 h-12 text-indigo-500 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">
                    Inline preview is not supported for {previewDoc.round.fileExtension.toUpperCase() || 'this'} format.
                  </p>
                  <a
                    href={previewDoc.blobUrl}
                    download={previewDoc.round.fileName || `round_${previewDoc.round.roundNumber}_cutoff`}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download File</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
