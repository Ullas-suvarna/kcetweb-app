import React, { useEffect, useMemo, useState } from 'react';
import {
  Globe,
  PauseCircle,
  PlayCircle,
  Settings,
  Trash2,
  Send,
  ShieldAlert,
  Shield,
  Pin,
  PinOff,
  Clock,
  Search,
  UserX,
  UserCheck,
  Users,
  MessageSquare,
  X,
  Megaphone,
  Reply,
} from 'lucide-react';
import { useAdminData } from '../../context/AdminDataContext';
import { StudentConnectMessage } from '../../types';
import {
  STUDENT_CONNECT_TOPICS,
  isControlEffectivelyPaused,
  isBlockCurrentlyActive,
  blockMatchesUser,
  formatRemainingDuration,
} from '../../utils/studentConnectUtils';

interface BlockTarget {
  uid: string;
  email: string;
  name: string;
}

const PAUSE_PRESETS = [
  { label: 'Manual (Until Resumed)', mins: 0 },
  { label: '10 Mins', mins: 10 },
  { label: '30 Mins', mins: 30 },
  { label: '1 Hour', mins: 60 },
  { label: '3 Hours', mins: 180 },
  { label: '6 Hours', mins: 360 },
  { label: '24 Hours', mins: 1440 },
];

const SLOW_MODE_OPTIONS = [
  { label: 'Off', sec: 0 },
  { label: '5s', sec: 5 },
  { label: '15s', sec: 15 },
  { label: '30s', sec: 30 },
  { label: '60s', sec: 60 },
];

const BLOCK_DURATION_PRESETS = [
  { label: '5m', mins: 5 },
  { label: '15m', mins: 15 },
  { label: '30m', mins: 30 },
  { label: '1h', mins: 60 },
  { label: '6h', mins: 360 },
  { label: '24h', mins: 1440 },
  { label: '3 Days', mins: 4320 },
];

export const StudentConnectTab: React.FC = () => {
  const {
    students,
    studentConnectControl,
    studentConnectBlocks,
    studentConnectMessages,
    studentConnectOnlineCount,
    studentConnectTypingText,
    studentConnectNowMs,
    setStudentConnectGlobalPause,
    updateStudentConnectSettings,
    sendOfficialStudentConnectMessage,
    deleteStudentConnectMessage,
    togglePinStudentConnectMessage,
    clearAllStudentConnectMessages,
    blockStudentInConnectChat,
    unblockStudentInConnectChat,
    deleteStudentConnectMessagesByStudent,
    requestConfirm,
  } = useAdminData();

  // Card 1: Control Center state
  const [pauseDurationMins, setPauseDurationMins] = useState<number>(30);
  const [customPauseMinsText, setCustomPauseMinsText] = useState<string>('30');
  const [pauseReasonInput, setPauseReasonInput] = useState<string>('');
  const [isUpdatingPause, setIsUpdatingPause] = useState<boolean>(false);

  // Card 2: Slow Mode & Notice state
  const [selectedSlowMode, setSelectedSlowMode] = useState<number>(0);
  const [pinnedNoticeInput, setPinnedNoticeInput] = useState<string>('');
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);

  // Sync Card 2 inputs from live RTDB controlConfig
  useEffect(() => {
    setSelectedSlowMode(studentConnectControl.slowModeSeconds || 0);
    setPinnedNoticeInput(studentConnectControl.pinnedNotice || '');
    if (studentConnectControl.pauseReason && !isControlEffectivelyPaused(studentConnectControl, studentConnectNowMs)) {
      setPauseReasonInput(studentConnectControl.pauseReason);
    }
  }, [
    studentConnectControl.slowModeSeconds,
    studentConnectControl.pinnedNotice,
    studentConnectControl.updatedAtMillis,
  ]);

  // Card 3: Official ADMIN Reply state
  const [officialTopic, setOfficialTopic] = useState<string>('General');
  const [officialMsgInput, setOfficialMsgInput] = useState<string>('');
  const [isSendingOfficial, setIsSendingOfficial] = useState<boolean>(false);

  // Card 4: Student Picker & Block Modal state
  const [showStudentPicker, setShowStudentPicker] = useState<boolean>(false);
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [pendingBlockTarget, setPendingBlockTarget] = useState<BlockTarget | null>(null);

  // BlockStudentModal fields
  const [blockIsPermanent, setBlockIsPermanent] = useState<boolean>(false);
  const [blockHoursText, setBlockHoursText] = useState<string>('0');
  const [blockMinsText, setBlockMinsText] = useState<string>('30');
  const [blockReasonText, setBlockReasonText] = useState<string>(
    'Spamming / nonsense messages in Student Connect'
  );
  const [isSubmittingBlock, setIsSubmittingBlock] = useState<boolean>(false);

  // Card 5: Message search state
  const [msgSearch, setMsgSearch] = useState<string>('');

  const isPaused = isControlEffectivelyPaused(studentConnectControl, studentConnectNowMs);

  const activeBlocks = useMemo(
    () =>
      studentConnectBlocks
        .filter((b) => isBlockCurrentlyActive(b, studentConnectNowMs))
        .sort((a, b) => b.blockedAtMillis - a.blockedAtMillis),
    [studentConnectBlocks, studentConnectNowMs]
  );

  const filteredMessages = useMemo(() => {
    const q = msgSearch.trim().toLowerCase();
    return [...studentConnectMessages]
      .sort((a, b) => b.timestamp - a.timestamp || b.messageId.localeCompare(a.messageId))
      .filter((m) => {
        if (!q) return true;
        return (
          (m.message || '').toLowerCase().includes(q) ||
          (m.senderName || '').toLowerCase().includes(q) ||
          (m.senderEmail || '').toLowerCase().includes(q) ||
          (m.topicTag || '').toLowerCase().includes(q)
        );
      });
  }, [studentConnectMessages, msgSearch]);

  const pickerStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students
      .filter((s) => {
        if (!q) return true;
        return (
          (s.name || '').toLowerCase().includes(q) ||
          (s.email || '').toLowerCase().includes(q) ||
          (s.studentId || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [students, studentSearch]);

  // Handlers
  const handleSelectPausePreset = (mins: number) => {
    setPauseDurationMins(mins);
    setCustomPauseMinsText(String(mins));
  };

  const handleCustomPauseMinsChange = (val: string) => {
    const clean = val.replace(/\D/g, '');
    setCustomPauseMinsText(clean);
    setPauseDurationMins(clean ? parseInt(clean, 10) : 0);
  };

  const handleStopChat = async () => {
    const parsed = customPauseMinsText ? parseInt(customPauseMinsText, 10) : pauseDurationMins;
    const mins = Math.max(0, Number.isNaN(parsed) ? pauseDurationMins : parsed);
    setIsUpdatingPause(true);
    await setStudentConnectGlobalPause(true, mins, pauseReasonInput.trim());
    setIsUpdatingPause(false);
  };

  const handleResumeChat = async () => {
    setIsUpdatingPause(true);
    await setStudentConnectGlobalPause(false, 0, '');
    setIsUpdatingPause(false);
  };

  const handleSaveSettings = async () => {
    setIsSavingSettings(true);
    await updateStudentConnectSettings(selectedSlowMode, pinnedNoticeInput);
    setIsSavingSettings(false);
  };

  const handleClearAllConfirm = async () => {
    const confirmed = await requestConfirm({
      title: 'Clear Entire Student Connect Chat?',
      message:
        'This removes all messages in Student Connect Chat for all students immediately across both Firestore and Realtime Database.',
      confirmText: 'Clear All',
      cancelText: 'Cancel',
      isDestructive: true,
    });
    if (confirmed) {
      await clearAllStudentConnectMessages();
    }
  };

  const handleSendOfficial = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!officialMsgInput.trim() || isSendingOfficial) return;
    setIsSendingOfficial(true);
    const ok = await sendOfficialStudentConnectMessage(officialMsgInput, officialTopic);
    if (ok) setOfficialMsgInput('');
    setIsSendingOfficial(false);
  };

  const openBlockModal = (target: BlockTarget) => {
    setPendingBlockTarget(target);
    setBlockIsPermanent(false);
    setBlockHoursText('0');
    setBlockMinsText('30');
    setBlockReasonText('Spamming / nonsense messages in Student Connect');
  };

  const handleSelectBlockPresetMins = (totalMins: number) => {
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    setBlockHoursText(String(hrs));
    setBlockMinsText(String(mins));
  };

  const computedBlockTotalMins = useMemo(() => {
    const hrs = parseInt(blockHoursText || '0', 10) || 0;
    const mins = parseInt(blockMinsText || '0', 10) || 0;
    return Math.max(1, hrs * 60 + mins);
  }, [blockHoursText, blockMinsText]);

  const handleConfirmBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingBlockTarget || isSubmittingBlock) return;
    setIsSubmittingBlock(true);
    const ok = await blockStudentInConnectChat({
      uid: pendingBlockTarget.uid,
      email: pendingBlockTarget.email,
      name: pendingBlockTarget.name,
      isPermanent: blockIsPermanent,
      durationMinutes: computedBlockTotalMins,
      reason: blockReasonText,
    });
    setIsSubmittingBlock(false);
    if (ok) {
      setPendingBlockTarget(null);
    }
  };

  const handlePurgeStudentMessages = async (uid: string, email: string, name: string) => {
    const confirmed = await requestConfirm({
      title: 'Purge All Messages by Student?',
      message: `Delete every Student Connect message sent by ${name || email || 'this student'}?`,
      confirmText: 'Delete User Msgs',
      cancelText: 'Cancel',
      isDestructive: true,
    });
    if (confirmed) {
      await deleteStudentConnectMessagesByStudent(uid, email);
    }
  };

  const formatTimestamp = (ts: number) => {
    if (!ts) return 'Just now';
    try {
      return new Date(ts).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return '';
    }
  };

  const renderRoleBadge = (role: string) => {
    const r = (role || 'STUDENT').toUpperCase();
    if (r === 'ADMIN') {
      return (
        <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[11px] font-black tracking-wide">
          ADMIN
        </span>
      );
    }
    if (r === 'MENTOR') {
      return (
        <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-black tracking-wide">
          MENTOR
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md bg-sky-600 text-white text-[11px] font-black tracking-wide">
        STUDENT
      </span>
    );
  };

  const effectivePauseMins = customPauseMinsText
    ? parseInt(customPauseMinsText, 10) || 0
    : pauseDurationMins;

  return (
    <div className="space-y-5 pb-10 max-w-4xl mx-auto">
      {/* Live Status Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Users className="w-3.5 h-3.5" />
            {studentConnectOnlineCount} {studentConnectOnlineCount === 1 ? 'member' : 'members'} online
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
            <MessageSquare className="w-3.5 h-3.5" />
            {studentConnectMessages.length} messages
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
            <UserX className="w-3.5 h-3.5" />
            {activeBlocks.length} blocked
          </span>
        </div>
        {studentConnectTypingText && (
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 animate-pulse">
            <span className="w-2 h-2 rounded-full bg-indigo-500" />
            {studentConnectTypingText}
          </div>
        )}
      </div>

      {/* CARD 1: 🌐 Student Connect Control Center */}
      <section
        className={`bg-white rounded-2xl p-5 shadow-sm border-2 transition-colors ${
          isPaused ? 'border-rose-500' : 'border-emerald-500'
        }`}
      >
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Globe className="w-5 h-5 text-sky-600" />
              <span>Student Connect Control Center</span>
            </h2>
            <p className="text-xs font-semibold text-slate-500 mt-0.5">
              Logged in as ADMIN (KCET Admin)
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black tracking-wide border ${
              isPaused
                ? 'bg-rose-50 text-rose-700 border-rose-300'
                : 'bg-emerald-50 text-emerald-700 border-emerald-300'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isPaused ? 'bg-rose-600 animate-pulse' : 'bg-emerald-600'
              }`}
            />
            {isPaused ? 'PAUSED' : 'ACTIVE'}
          </span>
        </div>

        {isPaused ? (
          <div className="mt-4 space-y-3">
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 space-y-1.5">
              <p className="text-sm font-extrabold text-rose-800">
                {studentConnectControl.pauseEndsAtMillis > 0
                  ? `⏸️ Messaging Stopped • Auto-resumes in ${formatRemainingDuration(
                      studentConnectControl.pauseEndsAtMillis - studentConnectNowMs
                    )}`
                  : '⏸️ Messaging Completely Stopped (Manual)'}
              </p>
              {studentConnectControl.pauseReason && (
                <p className="text-xs font-semibold text-rose-700">
                  Reason: {studentConnectControl.pauseReason}
                </p>
              )}
              {studentConnectControl.pausedBy && (
                <p className="text-[11px] font-medium text-rose-600">
                  Paused by {studentConnectControl.pausedBy} ({studentConnectControl.pausedByRole || 'ADMIN'})
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={isUpdatingPause}
              onClick={handleResumeChat}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <PlayCircle className="w-5 h-5" />
              <span>Resume Student Messaging Now</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            <p className="text-xs font-bold text-slate-700">
              Temporary Complete Stop (with Timer) or Manual Pause:
            </p>

            {/* Duration Preset Chips */}
            <div className="flex flex-wrap gap-2">
              {PAUSE_PRESETS.map((preset) => {
                const selected = pauseDurationMins === preset.mins;
                return (
                  <button
                    key={preset.mins}
                    type="button"
                    onClick={() => handleSelectPausePreset(preset.mins)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                      selected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/40'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Custom Mins & Pause Reason */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Custom Mins (0=Manual)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={customPauseMinsText}
                  onChange={(e) => handleCustomPauseMinsChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Pause Reason
                </label>
                <input
                  type="text"
                  value={pauseReasonInput}
                  onChange={(e) => setPauseReasonInput(e.target.value)}
                  placeholder="Spam cleanup / Study hours"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={isUpdatingPause}
              onClick={handleStopChat}
              className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <PauseCircle className="w-5 h-5" />
              <span>
                {effectivePauseMins > 0
                  ? `Stop All Student Messages (${effectivePauseMins} min)`
                  : 'Stop All Student Messages (Manual)'}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* CARD 2: ⚙️ Slow Mode, Notice Banner & Chat Hygiene */}
      <section className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
          <Settings className="w-5 h-5 text-slate-600" />
          <span>Slow Mode, Notice Banner &amp; Chat Hygiene</span>
        </h2>

        <div>
          <p className="text-xs font-bold text-slate-700 mb-2">
            Slow Mode Cooldown per Student:
          </p>
          <div className="flex flex-wrap gap-2">
            {SLOW_MODE_OPTIONS.map((opt) => {
              const selected = selectedSlowMode === opt.sec;
              return (
                <button
                  key={opt.sec}
                  type="button"
                  onClick={() => setSelectedSlowMode(opt.sec)}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                    selected
                      ? 'bg-indigo-100 text-indigo-800 border-indigo-400 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-300'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Pinned Community Notice / Rules
          </label>
          <textarea
            rows={2}
            value={pinnedNoticeInput}
            onChange={(e) => setPinnedNoticeInput(e.target.value)}
            placeholder="Keep discussions respectful & KCET focused..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={isSavingSettings}
            onClick={handleSaveSettings}
            className="flex-1 min-w-[180px] py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <Megaphone className="w-4 h-4" />
            <span>{isSavingSettings ? 'Saving...' : 'Save Settings'}</span>
          </button>

          <button
            type="button"
            onClick={handleClearAllConfirm}
            className="py-2.5 px-5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-300 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear All</span>
          </button>
        </div>
      </section>

      {/* CARD 3: 💬 Post Official ADMIN Reply to Student Connect */}
      <section className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-3.5">
        <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-indigo-600" />
          <span>Post Official ADMIN Reply to Student Connect</span>
        </h2>

        <div className="flex flex-wrap gap-2">
          {STUDENT_CONNECT_TOPICS.map((topic) => {
            const selected = officialTopic === topic;
            return (
              <button
                key={topic}
                type="button"
                onClick={() => setOfficialTopic(topic)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                  selected
                    ? 'bg-indigo-100 text-indigo-800 border-indigo-400 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-300'
                }`}
              >
                {topic}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSendOfficial} className="flex items-stretch gap-2.5">
          <input
            type="text"
            value={officialMsgInput}
            onChange={(e) => setOfficialMsgInput(e.target.value)}
            placeholder="Write message as ADMIN..."
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={!officialMsgInput.trim() || isSendingOfficial}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            title="Send Official ADMIN Message"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </section>

      {/* CARD 4: 🚫 Blocked & Muted Students */}
      <section className="bg-amber-50/30 rounded-2xl p-5 shadow-sm border border-amber-300 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-lg font-extrabold text-amber-950 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
              <span>Blocked &amp; Muted Students ({activeBlocks.length})</span>
            </h2>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              Block permanently or temporarily with a live countdown timer.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setStudentSearch('');
              setShowStudentPicker(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <UserX className="w-4 h-4" />
            <span>Block Student</span>
          </button>
        </div>

        {activeBlocks.length === 0 ? (
          <p className="text-xs font-semibold text-slate-500 py-2">
            No students are currently blocked or muted in Student Connect.
          </p>
        ) : (
          <div className="space-y-2.5">
            {activeBlocks.map((b) => (
              <div
                key={b.blockKey}
                className="bg-white rounded-xl border border-amber-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-sm text-slate-900 truncate">
                      {b.studentName || 'Student'}
                    </span>
                    {b.isPermanent ? (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-black">
                        Permanent
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-black inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatRemainingDuration(b.blockedUntilMillis - studentConnectNowMs)}
                      </span>
                    )}
                  </div>
                  {b.studentEmail && (
                    <p className="text-xs font-semibold text-slate-500 truncate">{b.studentEmail}</p>
                  )}
                  {b.reason && (
                    <p className="text-xs font-semibold text-rose-700">Reason: {b.reason}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => unblockStudentInConnectChat(b.blockKey)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Unblock</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePurgeStudentMessages(b.studentUid, b.studentEmail, b.studentName)
                    }
                    className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Purge Msgs</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* CARD 5: 🛡️ Live Chat Messages Moderation */}
      <section className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
          <Shield className="w-5 h-5 text-slate-700" />
          <span>Live Chat Messages Moderation ({filteredMessages.length})</span>
        </h2>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={msgSearch}
            onChange={(e) => setMsgSearch(e.target.value)}
            placeholder="Search messages, students, or topic..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        {filteredMessages.length === 0 ? (
          <div className="text-center py-8 text-sm font-semibold text-slate-500">
            No Student Connect messages found.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredMessages.map((msg: StudentConnectMessage) => {
              const isAdminMsg = (msg.senderRole || '').toUpperCase() === 'ADMIN';
              const isSenderBlocked = activeBlocks.some((b) =>
                blockMatchesUser(b, msg.senderId, msg.senderEmail)
              );

              return (
                <div
                  key={msg.messageId}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-sm text-slate-900">
                      {msg.senderName || 'Student'}
                    </span>
                    {renderRoleBadge(msg.senderRole)}
                    {isSenderBlocked && (
                      <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-black">
                        BLOCKED
                      </span>
                    )}
                    {msg.isPinned && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-black">
                        📌 Pinned
                      </span>
                    )}
                  </div>

                  <p className="text-xs font-semibold text-slate-500">
                    {msg.senderEmail ? `${msg.senderEmail} • ` : ''}
                    {msg.topicTag || 'General'} • {formatTimestamp(msg.timestamp)}
                  </p>

                  {msg.replyToMessageId && msg.replyToPreview && (
                    <div className="rounded-lg bg-slate-50 border-l-2 border-indigo-400 px-3 py-1.5 text-xs text-slate-600 flex items-center gap-1.5">
                      <Reply className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="font-bold text-slate-700">
                        {msg.replyToSenderName || 'Reply'}:
                      </span>
                      <span className="truncate">{msg.replyToPreview}</span>
                    </div>
                  )}

                  <p className="text-sm font-medium text-slate-800 whitespace-pre-wrap break-words">
                    {msg.message}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => deleteStudentConnectMessage(msg.messageId)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 hover:border-rose-300 hover:bg-rose-50 text-rose-600 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => togglePinStudentConnectMessage(msg.messageId, !msg.isPinned)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        msg.isPinned
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                          : 'border-slate-300 hover:border-indigo-300 hover:bg-indigo-50 text-indigo-600'
                      }`}
                    >
                      {msg.isPinned ? (
                        <>
                          <PinOff className="w-3.5 h-3.5" />
                          <span>Unpin</span>
                        </>
                      ) : (
                        <>
                          <Pin className="w-3.5 h-3.5" />
                          <span>Pin</span>
                        </>
                      )}
                    </button>

                    {!isAdminMsg && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            openBlockModal({
                              uid: msg.senderId,
                              email: msg.senderEmail,
                              name: msg.senderName,
                            })
                          }
                          className="px-3 py-1.5 rounded-xl border border-slate-300 hover:border-amber-300 hover:bg-amber-50 text-amber-700 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Block / Timer</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handlePurgeStudentMessages(
                              msg.senderId,
                              msg.senderEmail,
                              msg.senderName
                            )
                          }
                          className="px-3 py-1.5 rounded-xl border border-slate-300 hover:border-rose-300 hover:bg-rose-50 text-rose-700 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete User Msgs</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal 1: Select Student to Block / Mute */}
      {showStudentPicker && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Select Student to Block / Mute
              </h3>
              <button
                type="button"
                onClick={() => setShowStudentPicker(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search student name or email"
                autoFocus
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {pickerStudents.length === 0 ? (
                <p className="text-xs font-semibold text-slate-500 p-4 text-center">
                  No matching students found.
                </p>
              ) : (
                pickerStudents.map((st) => (
                  <button
                    key={st.uid}
                    type="button"
                    onClick={() => {
                      setShowStudentPicker(false);
                      openBlockModal({
                        uid: st.uid,
                        email: st.email || '',
                        name: st.name || 'Student',
                      });
                    }}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-amber-50 transition-colors cursor-pointer"
                  >
                    <p className="text-sm font-extrabold text-slate-900 truncate">
                      {st.name || 'Student'}
                    </p>
                    <p className="text-xs font-semibold text-slate-500 truncate">
                      {st.email || st.uid}
                    </p>
                  </button>
                ))
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowStudentPicker(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-extrabold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Block / Mute Student in Chat (BlockStudentConnectDialog parity) */}
      {pendingBlockTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmBlock}
            className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Block / Mute Student in Chat
                </h3>
                <p className="text-xs font-semibold text-slate-500 mt-0.5">
                  {pendingBlockTarget.name || 'Student'}
                  {pendingBlockTarget.email ? ` (${pendingBlockTarget.email})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingBlockTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Radio: Temporary vs Permanent */}
            <div className="grid grid-cols-2 gap-2.5">
              <label
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                  !blockIsPermanent
                    ? 'bg-amber-50 border-amber-400 text-amber-900'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="blockType"
                  checked={!blockIsPermanent}
                  onChange={() => setBlockIsPermanent(false)}
                />
                <span>Temporary Block (Timer)</span>
              </label>
              <label
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                  blockIsPermanent
                    ? 'bg-rose-50 border-rose-400 text-rose-900'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="blockType"
                  checked={blockIsPermanent}
                  onChange={() => setBlockIsPermanent(true)}
                />
                <span>Permanent</span>
              </label>
            </div>

            {!blockIsPermanent && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {BLOCK_DURATION_PRESETS.map((p) => (
                    <button
                      key={p.mins}
                      type="button"
                      onClick={() => handleSelectBlockPresetMins(p.mins)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                        computedBlockTotalMins === p.mins
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-amber-400'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Hours
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={blockHoursText}
                      onChange={(e) => setBlockHoursText(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Minutes
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={blockMinsText}
                      onChange={(e) => setBlockMinsText(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Reason for Blocking / Muting
              </label>
              <input
                type="text"
                value={blockReasonText}
                onChange={(e) => setBlockReasonText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingBlockTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-extrabold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingBlock}
                className={`px-4 py-2 rounded-xl text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-60 ${
                  blockIsPermanent
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {blockIsPermanent
                  ? 'Block Permanently'
                  : `Mute (${computedBlockTotalMins} min)`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
