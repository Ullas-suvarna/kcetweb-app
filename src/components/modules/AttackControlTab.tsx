import React, { useEffect, useMemo, useState } from 'react';
import {
  Swords,
  Shield,
  AlertOctagon,
  Eye,
  Pause,
  Play,
  Ban,
  OctagonX,
  AlertTriangle,
  RotateCcw,
  Camera,
  CameraOff,
  Bell,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Save,
  CloudUpload,
  BookOpen,
  Settings,
  ScrollText,
  Radio,
  X,
} from 'lucide-react';
import { useAdminData } from '../../context/AdminDataContext';
import {
  AttackBackgroundPolicy,
  AttackChallenge,
  AttackLiveCameraFrame,
  AttackQuestionSet,
  CorrectOption,
  StudentAttackQuestionSet,
  SubjectType,
} from '../../types';
import {
  addQuestionToAttackSet,
  cancelAttackChallenge,
  deleteAttackQuestionSet,
  disqualifyAttackChallenge,
  emergencyStopAllAttacks,
  isOngoingAttackStatus,
  pauseAttackChallenge,
  rejectStudentAttackSet,
  resetAttackChallenge,
  resumeAttackChallenge,
  rtdbAttackPath,
  saveAttackQuestionSet,
  saveAttackSettings,
  syncQuestionsToFirestoreBank,
  terminateAttackChallenge,
  toggleAttackCamera,
  verifyStudentAttackSet,
  warnAttackChallenge,
  FLAT_ATTACK_FAIL_PENALTY_XP,
} from '../../services/attackControlService';
import { onValue, ref, rtdb } from '../../services/firebase';

type AttackSubTab = 'live' | 'bank' | 'verify' | 'settings' | 'logs';
type VerifyFilter = 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED' | 'ALL';
type LogSubView = 'results' | 'warnings' | 'audit';

function formatTimeShort(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRemaining(ch: AttackChallenge, nowMs: number): string {
  if (!ch.deadlineTimeMs) return '00m 00s';
  const refTime = ch.paused && ch.pausedAtMs ? ch.pausedAtMs : nowMs;
  const diffSec = Math.max(0, Math.floor((ch.deadlineTimeMs - refTime) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export const AttackControlTab: React.FC = () => {
  const {
    attackSettings,
    attackChallenges,
    attackQuestionSets,
    studentAttackSets,
    attackResults,
    attackXpTransactions,
    attackWarnings,
    attackEvents,
    attackAuditLogs,
    questions,
    notifySuccess,
    notifyError,
    requestConfirm,
  } = useAdminData();

  const [subTab, setSubTab] = useState<AttackSubTab>('live');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Local editable settings form
  const [localSettings, setLocalSettings] = useState(attackSettings);
  useEffect(() => {
    setLocalSettings(attackSettings);
  }, [attackSettings]);

  // Live 1s countdown tick when on Live tab
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Derived lists
  const ongoingChallenges = useMemo(
    () => attackChallenges.filter((c) => isOngoingAttackStatus(c.status)),
    [attackChallenges]
  );

  const pendingVerifySets = useMemo(
    () => studentAttackSets.filter((s) => s.status === 'PENDING_VERIFICATION'),
    [studentAttackSets]
  );

  const [verifyFilter, setVerifyFilter] = useState<VerifyFilter>('PENDING_VERIFICATION');
  const filteredStudentSets = useMemo(() => {
    if (verifyFilter === 'ALL') return studentAttackSets;
    return studentAttackSets.filter((s) => s.status === verifyFilter);
  }, [studentAttackSets, verifyFilter]);

  const [logSubView, setLogSubView] = useState<LogSubView>('results');

  // Question Bank readiness counts
  const bankCounts = useMemo(() => {
    const seen = new Set<string>();
    let phy = 0;
    let chem = 0;
    let math = 0;
    let bio = 0;
    const countItem = (subj: string, text: string) => {
      const key = `${subj}:${(text || '').trim().toLowerCase().replace(/\s+/g, ' ')}`;
      if (!text || seen.has(key)) return;
      seen.add(key);
      if (subj === 'PHYSICS') phy += 1;
      else if (subj === 'CHEMISTRY') chem += 1;
      else if (subj === 'MATHEMATICS') math += 1;
      else if (subj === 'BIOLOGY') bio += 1;
    };
    questions.forEach((q) => countItem(q.subject, q.questionText));
    attackQuestionSets.forEach((s) => s.questions.forEach((q) => countItem(q.subject, q.questionText)));
    return { total: phy + chem + math + bio, phy, chem, math, bio };
  }, [questions, attackQuestionSets]);

  // Modals state
  const [emergencyModalOpen, setEmergencyModalOpen] = useState(false);
  const [emergencyReason, setEmergencyReason] = useState('Emergency maintenance / admin halt');

  const [cameraModalChallenge, setCameraModalChallenge] = useState<AttackChallenge | null>(null);
  const [liveCameraFrame, setLiveCameraFrame] = useState<AttackLiveCameraFrame | null>(null);

  useEffect(() => {
    if (!cameraModalChallenge) {
      setLiveCameraFrame(null);
      return;
    }
    const camRef = ref(rtdb, rtdbAttackPath(`cameraFeeds/${cameraModalChallenge.challengeId}`));
    const unsub = onValue(camRef, (snap) => {
      setLiveCameraFrame(snap.exists() ? (snap.val() as AttackLiveCameraFrame) : null);
    });
    return () => unsub();
  }, [cameraModalChallenge?.challengeId]);

  const [actionPrompt, setActionPrompt] = useState<{
    type: 'PAUSE' | 'CANCEL' | 'TERMINATE' | 'DISQUALIFY' | 'RESET' | 'WARN';
    challenge: AttackChallenge;
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [terminateWithPenalty, setTerminateWithPenalty] = useState(true);

  const [newSetModalOpen, setNewSetModalOpen] = useState(false);
  const [newSetTitle, setNewSetTitle] = useState('');
  const [newSetDesc, setNewSetDesc] = useState('');

  const [addQTargetSet, setAddQTargetSet] = useState<AttackQuestionSet | null>(null);
  const [qSubject, setQSubject] = useState<SubjectType>('PHYSICS');
  const [qText, setQText] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qOptD, setQOptD] = useState('');
  const [qCorrect, setQCorrect] = useState<CorrectOption>('A');
  const [qExplanation, setQExplanation] = useState('');

  const [viewSetModal, setViewSetModal] = useState<AttackQuestionSet | null>(null);
  const [rejectSetTarget, setRejectSetTarget] = useState<StudentAttackQuestionSet | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const runAction = async (key: string, fn: () => Promise<unknown>, successMsg: string) => {
    setBusyKey(key);
    try {
      await fn();
      notifySuccess(successMsg);
    } catch (err: any) {
      notifyError(err?.message || 'Operation failed');
    } finally {
      setBusyKey(null);
    }
  };

  // Master & Emergency Switch handlers
  const handleToggleMasterEnabled = async () => {
    const next = { ...localSettings, enabled: !localSettings.enabled };
    setLocalSettings(next);
    await runAction(
      'master_toggle',
      async () => {
        await saveAttackSettings(next);
      },
      `Leaderboard Attack Feature ${next.enabled ? 'ENABLED' : 'DISABLED'}`
    );
  };

  const handleToggleEmergencyStopLock = async () => {
    const turnOn = !localSettings.emergencyStopActive;
    const next = { ...localSettings, emergencyStopActive: turnOn };
    setLocalSettings(next);
    await runAction(
      'emergency_lock',
      async () => {
        await saveAttackSettings(next);
        if (turnOn && ongoingChallenges.length > 0) {
          await emergencyStopAllAttacks(ongoingChallenges, 'CANCEL_ALL', 'Emergency Stop toggled ON by Admin');
        }
      },
      turnOn
        ? `Emergency Stop Lock ON${ongoingChallenges.length > 0 ? ` (${ongoingChallenges.length} active attacks cancelled)` : ''}`
        : 'Emergency Stop Lock turned OFF'
    );
  };

  const handleSyncBankToFirestore = async () => {
    const set1 = attackQuestionSets.find((s) => s.setId === 'attack_set_1');
    const sourceQuestions = (set1 && set1.questions.length > 0 ? set1.questions : questions) || [];
    if (sourceQuestions.length === 0) {
      notifyError('No questions available in Set 1 or Question Bank to sync.');
      return;
    }
    await runAction(
      'sync_bank',
      async () => {
        const count = await syncQuestionsToFirestoreBank(sourceQuestions);
        notifySuccess(`Synced ${count} PCMB questions to Firestore`);
      },
      'Question Bank sync complete'
    );
  };

  const handleSubmitChallengeAction = async () => {
    if (!actionPrompt) return;
    const { type, challenge } = actionPrompt;
    const reason = actionReason.trim() || `${type} by Administrator`;
    setActionPrompt(null);
    setActionReason('');

    await runAction(
      `act_${challenge.challengeId}`,
      async () => {
        if (type === 'PAUSE') await pauseAttackChallenge(challenge, reason);
        else if (type === 'CANCEL') await cancelAttackChallenge(challenge, reason);
        else if (type === 'TERMINATE') await terminateAttackChallenge(challenge, attackSettings, terminateWithPenalty, reason);
        else if (type === 'DISQUALIFY') await disqualifyAttackChallenge(challenge, attackSettings, reason);
        else if (type === 'RESET') await resetAttackChallenge(challenge, reason);
        else if (type === 'WARN') await warnAttackChallenge(challenge, reason);
      },
      `Action ${type} applied to ${challenge.challengeId}`
    );
  };

  const handleCreateSet = async () => {
    if (!newSetTitle.trim()) {
      notifyError('Set title is required');
      return;
    }
    const setId = `attack_set_${attackQuestionSets.length + 1}_${Date.now() % 10000}`;
    const newSet: AttackQuestionSet = {
      setId,
      title: newSetTitle.trim(),
      description: newSetDesc.trim(),
      isBuiltIn: false,
      isActive: true,
      questions: [],
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
      createdBy: 'Admin',
    };
    setNewSetModalOpen(false);
    setNewSetTitle('');
    setNewSetDesc('');
    await runAction(
      'new_set',
      () => saveAttackQuestionSet(newSet),
      `Created question set "${newSet.title}"`
    );
  };

  const handleAddQuestionSubmit = async () => {
    if (!addQTargetSet) return;
    if (!qText.trim() || !qOptA.trim() || !qOptB.trim() || !qOptC.trim() || !qOptD.trim()) {
      notifyError('Question text and all 4 options are required');
      return;
    }
    const target = addQTargetSet;
    setAddQTargetSet(null);
    await runAction(
      'add_q',
      async () => {
        await addQuestionToAttackSet(target, {
          subject: qSubject,
          questionText: qText.trim(),
          imageUrl: qImageUrl.trim(),
          optionA: qOptA.trim(),
          optionB: qOptB.trim(),
          optionC: qOptC.trim(),
          optionD: qOptD.trim(),
          correctOption: qCorrect,
          explanation: qExplanation.trim(),
        });
        setQText('');
        setQImageUrl('');
        setQOptA('');
        setQOptB('');
        setQOptC('');
        setQOptD('');
        setQExplanation('');
      },
      `Added question to ${target.title}`
    );
  };

  const totalLogsCount =
    attackResults.length + attackXpTransactions.length + attackWarnings.length + attackEvents.length + attackAuditLogs.length;

  return (
    <div className="space-y-4">
      {/* 1. ATTACK CHALLENGE CONTROL CENTER HERO CARD */}
      <div className="rounded-2xl bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#B91C1C] text-white p-5 shadow-lg border border-red-400/30">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-lg sm:text-xl font-extrabold tracking-tight">
              <Swords className="w-6 h-6 text-amber-300" />
              <span>ATTACK CHALLENGE CONTROL CENTER</span>
            </div>
            <p className="text-red-100 text-xs sm:text-sm mt-1">
              Active: <span className="font-bold text-white">{ongoingChallenges.length}</span> • Total:{' '}
              <span className="font-bold text-white">{attackChallenges.length}</span> • Pass ≥
              <span className="font-bold text-white">{attackSettings.requiredPassPercent}%</span>
            </p>
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer bg-black/20 px-3 py-1.5 rounded-full border border-white/15">
            <span className="text-xs font-semibold">{localSettings.enabled ? 'Feature ON' : 'Feature OFF'}</span>
            <input
              type="checkbox"
              checked={localSettings.enabled}
              onChange={handleToggleMasterEnabled}
              disabled={busyKey === 'master_toggle'}
              className="sr-only peer"
            />
            <div className="w-10 h-5 bg-white/30 rounded-full peer peer-checked:bg-emerald-400 relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-5" />
          </label>
        </div>

        {/* Emergency Stop Lock Inner Box */}
        <div className="mt-4 rounded-xl bg-black/25 border border-white/15 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertOctagon className="w-5 h-5 text-red-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-sm">Emergency Stop Lock</div>
              <div className="text-xs text-red-100/90">
                Toggle ON to halt all active attacks &amp; lock new launches
              </div>
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={localSettings.emergencyStopActive}
              onChange={handleToggleEmergencyStopLock}
              disabled={busyKey === 'emergency_lock'}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-white/30 rounded-full peer peer-checked:bg-amber-400 relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-5" />
          </label>
        </div>

        {/* Emergency Stop / Pause All Active Button */}
        <button
          onClick={() => setEmergencyModalOpen(true)}
          disabled={ongoingChallenges.length === 0}
          className="mt-3 w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed border border-white/25 font-bold text-sm flex items-center justify-center gap-2 shadow transition-colors"
        >
          <span>🚨 Emergency Stop / Pause All Active ({ongoingChallenges.length})</span>
        </button>
      </div>

      {/* 2. QUESTION BANK READINESS CARD */}
      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm sm:text-base">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>Question Bank Ready ({bankCounts.total} unique PCMB)</span>
          </div>
          <div className="text-xs text-emerald-800 mt-1">
            Phy: {bankCounts.phy}/{attackSettings.physicsCount} • Chem: {bankCounts.chem}/{attackSettings.chemistryCount} • Math:{' '}
            {bankCounts.math}/{attackSettings.mathematicsCount} • Bio: {bankCounts.bio}/{attackSettings.biologyCount}
          </div>
        </div>
        <button
          onClick={handleSyncBankToFirestore}
          disabled={busyKey === 'sync_bank'}
          className="px-4 py-2 rounded-lg bg-white hover:bg-emerald-100 text-indigo-700 border border-emerald-300 font-semibold text-xs sm:text-sm flex items-center gap-2 shadow-sm transition-colors disabled:opacity-50"
        >
          <CloudUpload className="w-4 h-4" />
          <span>{busyKey === 'sync_bank' ? 'Syncing...' : 'Sync PCMB Questions to Firestore'}</span>
        </button>
      </div>

      {/* 3. SUB-TABS BAR */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
        {(
          [
            { id: 'live', label: `Live (${ongoingChallenges.length})`, icon: Radio },
            { id: 'bank', label: `Bank (${attackQuestionSets.length})`, icon: BookOpen },
            { id: 'verify', label: `Verify Sets (${pendingVerifySets.length})`, icon: Shield },
            { id: 'settings', label: 'Settings', icon: Settings },
            { id: 'logs', label: `Logs (${totalLogsCount})`, icon: ScrollText },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all ${
                active
                  ? 'bg-indigo-600 text-white shadow'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 4. SUB-TAB 1: LIVE */}
      {subTab === 'live' && (
        <div className="space-y-3">
          {ongoingChallenges.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 text-sm">
              No active or paused attack challenges right now.
            </div>
          ) : (
            ongoingChallenges.map((ch) => {
              const remainingQ = Math.max(0, (ch.totalQuestions || 200) - (ch.answeredCount || 0));
              const isPaused = ch.paused || ch.status === 'PAUSED';
              const camEnabled = ch.cameraEnabledForSession !== false;
              return (
                <div
                  key={ch.challengeId}
                  className="bg-white rounded-2xl border-2 border-red-200 p-4 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-mono text-slate-500">ID: {ch.challengeId}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                        isPaused ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {ch.status}
                    </span>
                  </div>

                  <div className="space-y-1 text-sm">
                    <div className="font-bold text-slate-900">
                      ⚔️ Attacker: {ch.attackerName || 'Unknown'}{' '}
                      <span className="font-normal text-slate-500">({ch.attackerEmail || ch.attackerUid})</span>
                    </div>
                    <div className="font-bold text-red-700">
                      🛡️ Defender: {ch.defenderName || 'Unknown'}{' '}
                      <span className="font-normal text-red-500/80">({ch.defenderEmail || ch.defenderUid})</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                    <div>
                      <span className="text-slate-500">Start:</span>{' '}
                      <span className="font-semibold">{formatTimeShort(ch.serverStartTimeMs)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Left:</span>{' '}
                      <span className="font-bold text-indigo-700">{formatRemaining(ch, nowMs)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Answered:</span>{' '}
                      <span className="font-semibold">{ch.answeredCount || 0}</span> / {ch.totalQuestions || 200} (Rem:{' '}
                      {remainingQ})
                    </div>
                    <div>
                      <span className="text-slate-500">Verified Score:</span>{' '}
                      <span className="font-bold text-emerald-700">{ch.verifiedScore || 0}</span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      📷 Cam: <strong>{ch.cameraStatus || 'PENDING'}</strong>
                    </span>
                    <span>
                      Screen: <strong>{ch.examVisibilityStatus || 'NOT_ENTERED'}</strong>
                    </span>
                    <span>
                      Warnings: <strong className="text-amber-700">{ch.warningCount || 0}</strong>
                    </span>
                    <span>
                      Net: <strong>{ch.networkStatus || 'ONLINE'}</strong>
                    </span>
                  </div>

                  {/* 8 Action Buttons */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      onClick={() => setCameraModalChallenge(ch)}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Live Cam</span>
                    </button>

                    {isPaused ? (
                      <button
                        onClick={() =>
                          runAction(`res_${ch.challengeId}`, () => resumeAttackChallenge(ch), 'Attack resumed')
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Resume</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setActionReason('Paused by Administrator');
                          setActionPrompt({ type: 'PAUSE', challenge: ch });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setActionReason('Cancelled by Administrator');
                        setActionPrompt({ type: 'CANCEL', challenge: ch });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-600 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>

                    <button
                      onClick={() => {
                        setTerminateWithPenalty(true);
                        setActionReason('Terminated by Administrator');
                        setActionPrompt({ type: 'TERMINATE', challenge: ch });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <OctagonX className="w-3.5 h-3.5" />
                      <span>Terminate</span>
                    </button>

                    <button
                      onClick={() => {
                        setActionReason('Disqualified for rule violation');
                        setActionPrompt({ type: 'DISQUALIFY', challenge: ch });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-900 hover:bg-rose-950 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Disqualify</span>
                    </button>

                    <button
                      onClick={() => {
                        setActionReason('Session reset by Administrator');
                        setActionPrompt({ type: 'RESET', challenge: ch });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>

                    <button
                      onClick={() =>
                        runAction(
                          `cam_${ch.challengeId}`,
                          () => toggleAttackCamera(ch, !camEnabled),
                          camEnabled ? 'Session camera disabled' : 'Session camera enabled'
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      {camEnabled ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                      <span>{camEnabled ? 'Cam Off' : 'Cam On'}</span>
                    </button>

                    <button
                      onClick={() => {
                        setActionReason('Keep face visible & stay in exam screen');
                        setActionPrompt({ type: 'WARN', challenge: ch });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>Warn</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 5. SUB-TAB 2: BANK */}
      {subTab === 'bank' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-indigo-600" />
                  <span>Attack Question Sets</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Active Source: <span className="font-semibold text-slate-700">{localSettings.selectedQuestionSetId}</span>
                </p>
              </div>
              <button
                onClick={() => setNewSetModalOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>+ New Set</span>
              </button>
            </div>

            {/* Source Selector Pills */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'ALL_ACTIVE', label: 'All Active Sets' },
                { id: 'attack_set_1', label: 'Set 1 Only' },
                ...attackQuestionSets
                  .filter((s) => s.setId !== 'attack_set_1')
                  .map((s) => ({ id: s.setId, label: s.title })),
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    const next = { ...localSettings, selectedQuestionSetId: opt.id };
                    setLocalSettings(next);
                    runAction('src_sel', () => saveAttackSettings(next), `Active question source set to ${opt.label}`);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    localSettings.selectedQuestionSetId === opt.id
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-300'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {attackQuestionSets.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 text-sm">
              No attack question sets found in RTDB yet. Click &quot;+ New Set&quot; to create one.
            </div>
          ) : (
            attackQuestionSets.map((setObj) => {
              const phy = setObj.questions.filter((q) => q.subject === 'PHYSICS').length;
              const chem = setObj.questions.filter((q) => q.subject === 'CHEMISTRY').length;
              const math = setObj.questions.filter((q) => q.subject === 'MATHEMATICS').length;
              const bio = setObj.questions.filter((q) => q.subject === 'BIOLOGY').length;
              return (
                <div key={setObj.setId} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{setObj.title}</span>
                        {setObj.isBuiltIn && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            BUILT-IN
                          </span>
                        )}
                      </div>
                      {setObj.description && <p className="text-xs text-slate-500 mt-0.5">{setObj.description}</p>}
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={setObj.isActive}
                        onChange={() =>
                          runAction(
                            `toggle_set_${setObj.setId}`,
                            () => saveAttackQuestionSet({ ...setObj, isActive: !setObj.isActive }),
                            `${setObj.title} ${!setObj.isActive ? 'activated' : 'deactivated'}`
                          )
                        }
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-slate-300 rounded-full peer peer-checked:bg-indigo-600 relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-5" />
                    </label>
                  </div>

                  <div className="text-xs font-medium text-slate-700">
                    Total: <strong>{setObj.questions.length} Qs</strong> • Phy {phy} • Chem {chem} • Math {math} • Bio {bio}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setAddQTargetSet(setObj)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add Question</span>
                    </button>
                    <button
                      onClick={() => setViewSetModal(setObj)}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-indigo-700 border border-slate-300 text-xs font-bold"
                    >
                      View ({setObj.questions.length})
                    </button>
                    {!setObj.isBuiltIn && (
                      <button
                        onClick={async () => {
                          const ok = await requestConfirm({
                            title: 'Delete Question Set',
                            message: `Delete custom attack set "${setObj.title}"?`,
                            confirmText: 'Delete Set',
                            isDestructive: true,
                          });
                          if (ok) {
                            await runAction(
                              `del_set_${setObj.setId}`,
                              () => deleteAttackQuestionSet(setObj.setId),
                              `Deleted ${setObj.title}`
                            );
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-red-50 text-red-600 border border-red-200 text-xs font-bold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Set</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 6. SUB-TAB 3: VERIFY SETS */}
      {subTab === 'verify' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'PENDING_VERIFICATION', label: `Pending (${studentAttackSets.filter((s) => s.status === 'PENDING_VERIFICATION').length})` },
                { id: 'VERIFIED', label: `Verified (${studentAttackSets.filter((s) => s.status === 'VERIFIED').length})` },
                { id: 'REJECTED', label: `Rejected (${studentAttackSets.filter((s) => s.status === 'REJECTED').length})` },
                { id: 'ALL', label: `All (${studentAttackSets.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setVerifyFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border ${
                  verifyFilter === f.id
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredStudentSets.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 text-sm">
              No student Attack Defense sets found in this filter.
            </div>
          ) : (
            filteredStudentSets.map((s) => (
              <div key={s.setId} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">
                      {s.title || `Slot ${s.slotNumber}`} — {s.studentName || s.studentUid}
                    </div>
                    <div className="text-xs text-slate-500">
                      {s.studentEmail} • Slot {s.slotNumber} • {s.questions.length} Questions
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      s.status === 'VERIFIED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : s.status === 'REJECTED'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {s.status}
                  </span>
                </div>

                {s.rejectionReason && (
                  <div className="text-xs bg-red-50 text-red-700 p-2 rounded-lg border border-red-200">
                    Rejection Reason: {s.rejectionReason}
                  </div>
                )}

                <div className="space-y-2">
                  {s.questions.map((q, idx) => (
                    <div key={idx} className="text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200 space-y-1">
                      <div className="font-bold text-indigo-700">
                        Q{idx + 1} [{q.subject}] — Correct: {q.correctOption}
                      </div>
                      <div className="text-slate-800">{q.questionText}</div>
                      <div className="text-slate-500">
                        A) {q.optionA} | B) {q.optionB} | C) {q.optionC} | D) {q.optionD}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() =>
                      runAction(`verify_${s.setId}`, () => verifyStudentAttackSet(s), `Verified "${s.title}"`)
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verify &amp; Approve</span>
                  </button>
                  <button
                    onClick={() => {
                      setRejectReason('');
                      setRejectSetTarget(s);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 7. SUB-TAB 4: SETTINGS */}
      {subTab === 'settings' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-6 shadow-sm">
          <div>
            <h3 className="text-base font-bold text-slate-900">Global Attack Challenge Settings</h3>
            <p className="text-xs text-slate-500">
              Syncs to RTDB <code className="bg-slate-100 px-1 rounded">oneToOneChats/attack_system/settings</code> &amp;
              Firestore <code className="bg-slate-100 px-1 rounded">attackChallengeSettings/global</code>.
            </p>
          </div>

          {/* 10 Feature Toggles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(
              [
                ['enabled', 'Enable Leaderboard Attack Feature'],
                ['cameraMonitoringEnabled', 'Enable Mandatory Front Camera Proctoring'],
                ['xpTransferEnabled', 'Enable XP Transfer on Attack Fail'],
                ['preventNegativeXp', 'Prevent Negative XP'],
                ['allowFullXpTransfer', 'Allow Full 100% XP Transfer (Override Cap)'],
                ['allowLiveViewing', 'Allow Students Live Progress Viewing'],
                ['allowSpectatorCamera', 'Allow Spectator Camera Feed'],
                ['allowRecordingOnAdminRequest', 'Allow Admin-Requested Session Recording'],
                ['requireFirestoreBankOnly', 'Require Firestore Question Bank Only'],
                ['fallbackToSet1IfShort', 'Fallback to Set 1 if Custom Set is Short'],
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-semibold text-slate-800">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(localSettings[field])}
                  onChange={(e) => setLocalSettings({ ...localSettings, [field]: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            ))}
          </div>

          {/* 9 Numeric Rules */}
          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-3">Exam &amp; XP Numeric Rules</h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {(
                [
                  ['durationMinutes', 'Duration (min)'],
                  ['requiredPassPercent', 'Pass %'],
                  ['xpTransferPercent', 'XP Transfer %'],
                  ['maxXpTransferCap', 'XP Cap'],
                  ['minimumTargetXp', 'Min Target XP'],
                  ['defenderPassBonusXp', 'Defense Bonus'],
                  ['attackCooldownMinutes', 'Cooldown (min)'],
                  ['dailyAttackLimitPerStudent', 'Daily Limit'],
                  ['attackerStakeXp', 'Attacker Stake'],
                  ['maxWarningsBeforeDisqualify', 'Max Warnings'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
                  <input
                    type="number"
                    value={Number(localSettings[field] ?? 0)}
                    onChange={(e) => setLocalSettings({ ...localSettings, [field]: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Subject Distribution */}
          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-2">
              Subject Distribution (Total ={' '}
              {localSettings.physicsCount +
                localSettings.chemistryCount +
                localSettings.mathematicsCount +
                localSettings.biologyCount}
              )
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ['physicsCount', 'Physics'],
                  ['chemistryCount', 'Chemistry'],
                  ['mathematicsCount', 'Mathematics'],
                  ['biologyCount', 'Biology'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
                  <input
                    type="number"
                    min={0}
                    value={Number(localSettings[field] ?? 0)}
                    onChange={(e) => setLocalSettings({ ...localSettings, [field]: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Background Policy */}
          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-2">Background / Minimize Policy</h4>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['RESUME_WITH_WARNING', 'Warn & Resume'],
                  ['PAUSE_REQUIRE_ACK', 'Auto-Pause'],
                  ['AUTO_DISQUALIFY', 'Auto-Disqualify'],
                ] as [AttackBackgroundPolicy, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setLocalSettings({ ...localSettings, backgroundPolicy: val })}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold border ${
                    localSettings.backgroundPolicy === val
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() =>
              runAction('save_settings', () => saveAttackSettings(localSettings), 'Global Attack Settings saved!')
            }
            disabled={busyKey === 'save_settings'}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow"
          >
            <Save className="w-4 h-4" />
            <span>{busyKey === 'save_settings' ? 'Saving...' : 'Save Global Attack Settings'}</span>
          </button>
        </div>
      )}

      {/* 8. SUB-TAB 5: LOGS */}
      {subTab === 'logs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setLogSubView('results')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border ${
                logSubView === 'results'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              Results ({attackResults.length}) &amp; XP Transfers ({attackXpTransactions.length})
            </button>
            <button
              onClick={() => setLogSubView('warnings')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border ${
                logSubView === 'warnings'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              Warnings ({attackWarnings.length}) &amp; Live Events ({attackEvents.length})
            </button>
            <button
              onClick={() => setLogSubView('audit')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border ${
                logSubView === 'audit'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              Admin Audit Logs ({attackAuditLogs.length})
            </button>
          </div>

          {logSubView === 'results' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                <h4 className="font-bold text-sm text-slate-900">Attack Results ({attackResults.length})</h4>
                <div className="max-h-96 overflow-y-auto space-y-2">
                  {attackResults.map((r) => (
                    <div key={r.challengeId} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-0.5">
                      <div className="flex justify-between font-bold">
                        <span>
                          {r.attackerName} vs {r.defenderName}
                        </span>
                        <span className={r.passed ? 'text-emerald-700' : 'text-red-700'}>{r.outcome}</span>
                      </div>
                      <div className="text-slate-600">
                        Score: {r.correctCount}/{r.totalQuestions} ({Number(r.accuracyPercent || 0).toFixed(1)}%) • XP:{' '}
                        {r.xpTransferred} • Bonus: {r.bonusXpAwarded}
                      </div>
                      <div className="text-slate-400">{formatDateTime(r.completedAtMs)}</div>
                    </div>
                  ))}
                  {attackResults.length === 0 && <div className="text-xs text-slate-400">No results yet.</div>}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                <h4 className="font-bold text-sm text-slate-900">XP Transfers ({attackXpTransactions.length})</h4>
                <div className="max-h-96 overflow-y-auto space-y-2">
                  {attackXpTransactions.map((tx) => (
                    <div key={tx.transactionId} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-0.5">
                      <div className="flex justify-between font-bold">
                        <span>{tx.type}</span>
                        <span className="text-indigo-700">+{tx.amount} XP</span>
                      </div>
                      <div className="text-slate-600">
                        From: {tx.fromUid} → To: {tx.toUid}
                      </div>
                      <div className="text-slate-500">{tx.reason}</div>
                      <div className="text-slate-400">{formatDateTime(tx.processedAtMs)}</div>
                    </div>
                  ))}
                  {attackXpTransactions.length === 0 && <div className="text-xs text-slate-400">No XP transfers yet.</div>}
                </div>
              </div>
            </div>
          )}

          {logSubView === 'warnings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                <h4 className="font-bold text-sm text-slate-900">Proctoring Warnings ({attackWarnings.length})</h4>
                <div className="max-h-96 overflow-y-auto space-y-2">
                  {attackWarnings.map((w) => (
                    <div key={w.warningId} className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs space-y-0.5">
                      <div className="flex justify-between font-bold text-amber-900">
                        <span>Warning #{w.warningNumber}</span>
                        <span>{w.issuedBy}</span>
                      </div>
                      <div className="text-slate-800">{w.reason}</div>
                      <div className="text-slate-500">
                        {w.challengeId} • {formatDateTime(w.createdAtMs)}
                      </div>
                    </div>
                  ))}
                  {attackWarnings.length === 0 && <div className="text-xs text-slate-400">No warnings logged.</div>}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                <h4 className="font-bold text-sm text-slate-900">Live Events ({attackEvents.length})</h4>
                <div className="max-h-96 overflow-y-auto space-y-2">
                  {attackEvents.map((ev) => (
                    <div key={ev.eventId} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-0.5">
                      <div className="flex justify-between font-bold">
                        <span>{ev.eventType}</span>
                        <span
                          className={
                            ev.severity === 'CRITICAL'
                              ? 'text-red-600'
                              : ev.severity === 'WARN'
                                ? 'text-amber-600'
                                : 'text-slate-500'
                          }
                        >
                          {ev.severity}
                        </span>
                      </div>
                      <div className="text-slate-700">{ev.description}</div>
                      <div className="text-slate-400">
                        {ev.challengeId} • {formatDateTime(ev.createdAtMs)}
                      </div>
                    </div>
                  ))}
                  {attackEvents.length === 0 && <div className="text-xs text-slate-400">No live events logged.</div>}
                </div>
              </div>
            </div>
          )}

          {logSubView === 'audit' && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <h4 className="font-bold text-sm text-slate-900">Admin Audit Logs ({attackAuditLogs.length})</h4>
              <div className="max-h-96 overflow-y-auto space-y-2">
                {attackAuditLogs.map((a) => (
                  <div key={a.logId} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-0.5">
                    <div className="flex justify-between font-bold">
                      <span className="text-indigo-700">{a.action}</span>
                      <span className="text-slate-500">{a.actorEmail || a.actorUid}</span>
                    </div>
                    <div className="text-slate-800">{a.reason}</div>
                    <div className="text-slate-400">
                      Target: {a.challengeId} • {formatDateTime(a.createdAtMs)}
                    </div>
                  </div>
                ))}
                {attackAuditLogs.length === 0 && <div className="text-xs text-slate-400">No audit logs yet.</div>}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL: Emergency Stop / Pause All */}
      {emergencyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-red-700 flex items-center gap-2">
                <AlertOctagon className="w-5 h-5" />
                <span>Emergency Stop / Pause All ({ongoingChallenges.length})</span>
              </h3>
              <button onClick={() => setEmergencyModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              value={emergencyReason}
              onChange={(e) => setEmergencyReason(e.target.value)}
              placeholder="Reason for emergency action"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={async () => {
                  setEmergencyModalOpen(false);
                  await runAction(
                    'em_pause',
                    () => emergencyStopAllAttacks(ongoingChallenges, 'PAUSE_ALL', emergencyReason),
                    'Paused all active challenges'
                  );
                }}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
              >
                Pause All
              </button>
              <button
                onClick={async () => {
                  setEmergencyModalOpen(false);
                  await runAction(
                    'em_cancel',
                    () => emergencyStopAllAttacks(ongoingChallenges, 'CANCEL_ALL', emergencyReason),
                    'Cancelled all active challenges'
                  );
                }}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
              >
                Cancel All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Live Camera Feed */}
      {cameraModalChallenge && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">📷 Live Camera Feed</h3>
                <p className="text-xs text-slate-500">
                  {cameraModalChallenge.attackerName} ({cameraModalChallenge.challengeId})
                </p>
              </div>
              <button onClick={() => setCameraModalChallenge(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-950 aspect-video flex items-center justify-center overflow-hidden border border-slate-800">
              {liveCameraFrame?.frameBase64 ? (
                <img
                  src={
                    liveCameraFrame.frameBase64.startsWith('data:')
                      ? liveCameraFrame.frameBase64
                      : `data:image/jpeg;base64,${liveCameraFrame.frameBase64}`
                  }
                  alt="Live Student Camera"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-slate-400 text-xs text-center p-4">
                  Waiting for camera frame from student device...
                </div>
              )}
            </div>

            <div className="text-xs text-slate-600 flex justify-between">
              <span>Status: {liveCameraFrame?.cameraStatus || cameraModalChallenge.cameraStatus}</span>
              <span>
                Updated:{' '}
                {liveCameraFrame?.updatedAtMs ? formatTimeShort(liveCameraFrame.updatedAtMs) : 'Not yet received'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 justify-end">
              <button
                onClick={() => {
                  const ch = cameraModalChallenge;
                  setCameraModalChallenge(null);
                  setActionReason('Paused from Live Cam monitor');
                  setActionPrompt({ type: 'PAUSE', challenge: ch });
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold"
              >
                Pause
              </button>
              <button
                onClick={() => {
                  const ch = cameraModalChallenge;
                  setCameraModalChallenge(null);
                  setActionReason('Camera proctoring warning');
                  setActionPrompt({ type: 'WARN', challenge: ch });
                }}
                className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-bold"
              >
                Warn
              </button>
              <button
                onClick={() => {
                  const ch = cameraModalChallenge;
                  setCameraModalChallenge(null);
                  setActionReason('Disqualified during Live Cam inspection');
                  setActionPrompt({ type: 'DISQUALIFY', challenge: ch });
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-900 text-white text-xs font-bold"
              >
                Disqualify
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Challenge Action Reason Prompt */}
      {actionPrompt && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="font-bold text-slate-900">
              {actionPrompt.type} — {actionPrompt.challenge.attackerName}
            </h3>
            <input
              type="text"
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="Enter reason / message"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            {actionPrompt.type === 'TERMINATE' && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={terminateWithPenalty}
                  onChange={(e) => setTerminateWithPenalty(e.target.checked)}
                  className="w-4 h-4 accent-red-600"
                />
                <span>
                  Apply {FLAT_ATTACK_FAIL_PENALTY_XP} XP penalty transfer (+
                  {actionPrompt.challenge.defenderPassBonusXp} Defense Bonus)
                </span>
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setActionPrompt(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmitChallengeAction}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                Confirm {actionPrompt.type}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: New Custom Set */}
      {newSetModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 shadow-xl">
            <h3 className="font-bold text-slate-900">Create New Attack Question Set</h3>
            <input
              type="text"
              value={newSetTitle}
              onChange={(e) => setNewSetTitle(e.target.value)}
              placeholder="Set Title (e.g. Set 2 — Custom Attack Pack)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <textarea
              value={newSetDesc}
              onChange={(e) => setNewSetDesc(e.target.value)}
              placeholder="Description (optional)"
              rows={2}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setNewSetModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateSet}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold"
              >
                Create Set
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Add Question to Attack Set */}
      {addQTargetSet && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-slate-900">Add Question to {addQTargetSet.title}</h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={qSubject}
                onChange={(e) => setQSubject(e.target.value as SubjectType)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
              >
                <option value="PHYSICS">PHYSICS</option>
                <option value="CHEMISTRY">CHEMISTRY</option>
                <option value="MATHEMATICS">MATHEMATICS</option>
                <option value="BIOLOGY">BIOLOGY</option>
              </select>
              <select
                value={qCorrect}
                onChange={(e) => setQCorrect(e.target.value as CorrectOption)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
              >
                <option value="A">Correct: A</option>
                <option value="B">Correct: B</option>
                <option value="C">Correct: C</option>
                <option value="D">Correct: D</option>
              </select>
            </div>
            <textarea
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              placeholder="Question Text *"
              rows={3}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="text"
              value={qImageUrl}
              onChange={(e) => setQImageUrl(e.target.value)}
              placeholder="Image URL or Base64 (optional)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input value={qOptA} onChange={(e) => setQOptA(e.target.value)} placeholder="Option A *" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              <input value={qOptB} onChange={(e) => setQOptB(e.target.value)} placeholder="Option B *" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              <input value={qOptC} onChange={(e) => setQOptC(e.target.value)} placeholder="Option C *" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              <input value={qOptD} onChange={(e) => setQOptD(e.target.value)} placeholder="Option D *" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <textarea
              value={qExplanation}
              onChange={(e) => setQExplanation(e.target.value)}
              placeholder="Explanation (optional)"
              rows={2}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setAddQTargetSet(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                onClick={handleAddQuestionSubmit}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold"
              >
                Save Question
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: View Questions in Set */}
      {viewSetModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 space-y-3 shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">
                {viewSetModal.title} ({viewSetModal.questions.length} Qs)
              </h3>
              <button onClick={() => setViewSetModal(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto space-y-2 flex-1 pr-1">
              {viewSetModal.questions.map((q, idx) => (
                <div key={q.id || idx} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="font-bold text-indigo-700">
                    #{q.id} [{q.subject}] — Correct: {q.correctOption}
                  </div>
                  <div className="text-slate-900">{q.questionText}</div>
                  <div className="text-slate-600">
                    A) {q.optionA} | B) {q.optionB} | C) {q.optionC} | D) {q.optionD}
                  </div>
                </div>
              ))}
              {viewSetModal.questions.length === 0 && (
                <div className="text-xs text-slate-500 py-6 text-center">No questions in this set yet.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Reject Student Defense Set */}
      {rejectSetTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 shadow-xl">
            <h3 className="font-bold text-red-700">Reject Defense Set — {rejectSetTarget.title}</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Enter rejection reason (required) *"
              rows={3}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRejectSetTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!rejectReason.trim()) {
                    notifyError('Rejection reason is required');
                    return;
                  }
                  const target = rejectSetTarget;
                  const reason = rejectReason.trim();
                  setRejectSetTarget(null);
                  await runAction(
                    `rej_${target.setId}`,
                    () => rejectStudentAttackSet(target, reason),
                    `Rejected "${target.title}"`
                  );
                }}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
