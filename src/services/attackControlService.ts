import {
  db,
  rtdb,
  auth,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
  ref,
  rtdbSet,
  rtdbGet,
  rtdbUpdate,
  rtdbRemove,
} from './firebase';
import { dispatchFcmNotification } from './fcmDispatch';
import {
  AttackAuditLog,
  AttackChallenge,
  AttackChallengeEvent,
  AttackChallengeResult,
  AttackChallengeSettings,
  AttackChallengeWarning,
  AttackQuestionItem,
  AttackQuestionSet,
  Question,
  StudentAttackQuestionSet,
} from '../types';

export const RTDB_ATTACK_ROOT = 'oneToOneChats/attack_system';
export const FLAT_ATTACK_FAIL_PENALTY_XP = 25;

export const DEFAULT_ATTACK_SETTINGS: AttackChallengeSettings = {
  enabled: true,
  emergencyStopActive: false,
  cameraMonitoringEnabled: true,
  xpTransferEnabled: true,
  preventNegativeXp: true,
  allowFullXpTransfer: false,
  allowLiveViewing: true,
  allowSpectatorCamera: false,
  allowRecordingOnAdminRequest: false,
  requireFirestoreBankOnly: false,
  durationMinutes: 180,
  requiredPassPercent: 90,
  xpTransferPercent: 25,
  maxXpTransferCap: 5000,
  minimumTargetXp: 50,
  defenderPassBonusXp: 100,
  attackCooldownMinutes: 30,
  dailyAttackLimitPerStudent: 5,
  attackerStakeXp: 0,
  physicsCount: 50,
  chemistryCount: 50,
  mathematicsCount: 50,
  biologyCount: 50,
  totalQuestions: 200,
  selectedQuestionSetId: 'ALL_ACTIVE',
  fallbackToSet1IfShort: true,
  backgroundPolicy: 'RESUME_WITH_WARNING',
  maxWarningsBeforeDisqualify: 5,
  updatedAt: 0,
  updatedBy: '',
};

export function safeRtdbKey(raw: string): string {
  return (raw || 'unknown').trim().replace(/[.#$[\]/]/g, '_');
}

export function rtdbAttackPath(subPath: string): string {
  return `${RTDB_ATTACK_ROOT}/${subPath}`;
}

export function isOngoingAttackStatus(status: string): boolean {
  return status === 'ACTIVE' || status === 'PAUSED';
}

function uidShort(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function getAdminActor(): { uid: string; email: string } {
  const user = auth.currentUser;
  return {
    uid: user?.uid || 'admin_web',
    email: user?.email || 'ullassuvarna65@gmail.com',
  };
}

async function mirrorFirestoreSet(collectionName: string, docId: string, data: Record<string, any>, merge = true): Promise<void> {
  try {
    await setDoc(doc(db, collectionName, docId), data, { merge });
  } catch (err) {
    console.warn(`Firestore mirror failed for ${collectionName}/${docId}:`, err);
  }
}

async function writeAuditLog(params: {
  challengeId: string;
  action: string;
  targetUid?: string;
  reason?: string;
}): Promise<void> {
  const now = Date.now();
  const actor = getAdminActor();
  const logId = uidShort('aud');
  const payload: AttackAuditLog = {
    logId,
    challengeId: params.challengeId,
    action: params.action,
    actorUid: actor.uid,
    actorEmail: actor.email,
    targetUid: params.targetUid || '',
    reason: params.reason || '',
    createdAtMs: now,
  };
  await rtdbSet(ref(rtdb, rtdbAttackPath(`audit/${logId}`)), payload);
  await mirrorFirestoreSet('attackAuditLogs', logId, payload, false);
}

async function writeChallengeEvent(params: {
  challengeId: string;
  studentUid: string;
  eventType: string;
  description: string;
  severity?: 'INFO' | 'WARN' | 'CRITICAL';
}): Promise<void> {
  const now = Date.now();
  const eventId = uidShort('evt');
  const payload: AttackChallengeEvent = {
    eventId,
    challengeId: params.challengeId,
    studentUid: params.studentUid,
    eventType: params.eventType,
    description: params.description,
    severity: params.severity || 'INFO',
    createdAtMs: now,
  };
  await rtdbSet(ref(rtdb, rtdbAttackPath(`events/${eventId}`)), payload);
  await mirrorFirestoreSet('attackChallengeEvents', eventId, payload, false);
}

async function sendAttackNotification(params: {
  targetUid: string;
  targetEmail?: string;
  notifId: string;
  title: string;
  message: string;
  actionType: string;
  challengeId?: string;
}): Promise<void> {
  if (!params.targetUid) return;
  if (params.targetUid.trim().toUpperCase() === 'ADMIN') return;
  const now = Date.now();
  const safeUid = safeRtdbKey(params.targetUid);
  const payload = {
    id: params.notifId,
    title: params.title,
    message: params.message,
    type: params.actionType,
    actionType: params.actionType,
    challengeId: params.challengeId || '',
    targetUid: params.targetUid,
    targetUserId: params.targetUid,
    targetUserEmail: params.targetEmail || '',
    userId: params.targetUid,
    read: false,
    timestamp: now,
    createdAtMs: now,
    createdAtMillis: now,
  };

  try {
    await rtdbSet(ref(rtdb, rtdbAttackPath(`notifications/${safeUid}/${params.notifId}`)), payload);
    await rtdbSet(ref(rtdb, `notifications/${safeUid}/${params.notifId}`), payload);
  } catch (err) {
    console.warn('RTDB notification write failed:', err);
  }
  await mirrorFirestoreSet('notifications', params.notifId, payload, true);
  await dispatchFcmNotification({
    id: params.notifId,
    title: params.title,
    message: params.message,
    type: params.actionType,
    actionType: params.actionType,
    targetUserId: params.targetUid,
    targetUserEmail: params.targetEmail || '',
    createdAtMillis: now,
  });
}

async function readUserXp(uid: string): Promise<number> {
  if (!uid) return 0;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const data = userSnap.data();
      const val = Number(data?.points ?? data?.xp ?? 0);
      if (!Number.isNaN(val)) return val;
    }
  } catch {
    // fallback to RTDB
  }
  try {
    const safeUid = safeRtdbKey(uid);
    const balSnap = await rtdbGet(ref(rtdb, rtdbAttackPath(`xpBalances/${safeUid}`)));
    if (balSnap.exists()) {
      return Number(balSnap.val()?.xp ?? 0) || 0;
    }
  } catch {
    // ignore
  }
  return 0;
}

async function syncUserXp(uid: string, email: string, newXp: number, challengeId: string): Promise<void> {
  if (!uid) return;
  const now = Date.now();
  const safeUid = safeRtdbKey(uid);

  await rtdbSet(ref(rtdb, rtdbAttackPath(`xpBalances/${safeUid}`)), {
    key: safeUid,
    uid,
    email: email || '',
    xp: newXp,
    updatedAtMs: now,
    challengeId,
  });

  try {
    await rtdbUpdate(ref(rtdb, `liveXP/${safeUid}`), { points: newXp, xp: newXp, updatedAtMs: now });
    await rtdbUpdate(ref(rtdb, `leaderboard/${safeUid}`), { points: newXp, xp: newXp, updatedAtMs: now });
  } catch {
    // best-effort legacy mirror
  }

  try {
    await updateDoc(doc(db, 'users', uid), { points: newXp, xp: newXp, lastUpdatedMillis: now });
  } catch {
    // ignore if user doc missing
  }
  try {
    await setDoc(doc(db, 'leaderboard', uid), { points: newXp, xp: newXp, lastUpdatedMillis: now }, { merge: true });
  } catch {
    // ignore
  }
}

async function processDefenderWinTransfer(
  challenge: AttackChallenge,
  settings: AttackChallengeSettings,
  reason: string
): Promise<{ transferred: number; bonusXp: number; processed: boolean }> {
  if (challenge.xpTransactionProcessed || !challenge.xpTransferEnabled) {
    return { transferred: 0, bonusXp: 0, processed: false };
  }

  const now = Date.now();
  const attCurrentXp = await readUserXp(challenge.attackerUid);
  const defCurrentXp = await readUserXp(challenge.defenderUid);

  const rawPenalty = FLAT_ATTACK_FAIL_PENALTY_XP;
  const transferAmount = settings.preventNegativeXp ? Math.min(rawPenalty, Math.max(0, attCurrentXp)) : rawPenalty;
  const attNewXp = settings.preventNegativeXp ? Math.max(0, attCurrentXp - transferAmount) : attCurrentXp - transferAmount;
  const bonusXp = Math.max(0, Number(challenge.defenderPassBonusXp ?? settings.defenderPassBonusXp ?? 0));
  const defNewXp = defCurrentXp + transferAmount + bonusXp;

  await syncUserXp(challenge.attackerUid, challenge.attackerEmail, attNewXp, challenge.challengeId);
  await syncUserXp(challenge.defenderUid, challenge.defenderEmail, defNewXp, challenge.challengeId);

  const txId = `def_win_${challenge.challengeId}`;
  const txPayload = {
    transactionId: txId,
    challengeId: challenge.challengeId,
    fromUid: challenge.attackerUid,
    toUid: challenge.defenderUid,
    amount: transferAmount,
    type: 'DEFENSE_SUCCESS_TRANSFER',
    reason: reason || 'Defender won / Admin penalty',
    processedAtMs: now,
  };
  await rtdbSet(ref(rtdb, rtdbAttackPath(`xpTransactions/${txId}`)), txPayload);
  await mirrorFirestoreSet('xpTransactions', txId, txPayload, false);

  if (bonusXp > 0) {
    const bonusTxId = `bonus_${challenge.challengeId}`;
    const bonusPayload = {
      transactionId: bonusTxId,
      challengeId: challenge.challengeId,
      fromUid: 'SYSTEM',
      toUid: challenge.defenderUid,
      amount: bonusXp,
      type: 'DEFENSE_BONUS',
      reason: 'Defense pass bonus XP',
      processedAtMs: now,
    };
    await rtdbSet(ref(rtdb, rtdbAttackPath(`xpTransactions/${bonusTxId}`)), bonusPayload);
    await mirrorFirestoreSet('xpTransactions', bonusTxId, bonusPayload, false);
  }

  return { transferred: transferAmount, bonusXp, processed: true };
}

export async function saveAttackSettings(settings: AttackChallengeSettings): Promise<AttackChallengeSettings> {
  const actor = getAdminActor();
  const now = Date.now();
  const physicsCount = Math.max(0, Number(settings.physicsCount) || 0);
  const chemistryCount = Math.max(0, Number(settings.chemistryCount) || 0);
  const mathematicsCount = Math.max(0, Number(settings.mathematicsCount) || 0);
  const biologyCount = Math.max(0, Number(settings.biologyCount) || 0);

  const normalized: AttackChallengeSettings = {
    ...settings,
    durationMinutes: Math.min(360, Math.max(10, Number(settings.durationMinutes) || 180)),
    requiredPassPercent: Math.min(100, Math.max(10, Number(settings.requiredPassPercent) || 90)),
    xpTransferPercent: Math.min(100, Math.max(0, Number(settings.xpTransferPercent) || 25)),
    maxXpTransferCap: Math.max(0, Number(settings.maxXpTransferCap) || 0),
    minimumTargetXp: Math.max(0, Number(settings.minimumTargetXp) || 0),
    defenderPassBonusXp: Math.max(0, Number(settings.defenderPassBonusXp) || 0),
    attackCooldownMinutes: Math.max(0, Number(settings.attackCooldownMinutes) || 0),
    dailyAttackLimitPerStudent: Math.max(0, Number(settings.dailyAttackLimitPerStudent) || 0),
    attackerStakeXp: Math.max(0, Number(settings.attackerStakeXp) || 0),
    physicsCount,
    chemistryCount,
    mathematicsCount,
    biologyCount,
    totalQuestions: Math.max(1, physicsCount + chemistryCount + mathematicsCount + biologyCount),
    maxWarningsBeforeDisqualify: Math.max(1, Number(settings.maxWarningsBeforeDisqualify) || 5),
    updatedAt: now,
    updatedBy: actor.email,
  };

  await rtdbSet(ref(rtdb, rtdbAttackPath('settings')), normalized);
  await mirrorFirestoreSet('attackChallengeSettings', 'global', normalized, true);
  await writeAuditLog({
    challengeId: 'global_settings',
    action: 'UPDATE_SETTINGS',
    reason: `Updated global attack settings (enabled=${normalized.enabled}, emergencyStop=${normalized.emergencyStopActive})`,
  });
  return normalized;
}

export async function pauseAttackChallenge(ch: AttackChallenge, reason = 'Paused by Administrator'): Promise<void> {
  const now = Date.now();
  const updates = {
    paused: true,
    status: 'PAUSED',
    pausedAtMs: now,
    pauseReason: reason,
  };
  await rtdbUpdate(ref(rtdb, rtdbAttackPath(`challenges/${ch.challengeId}`)), updates);
  await mirrorFirestoreSet('attackChallenges', ch.challengeId, updates, true);
  await writeChallengeEvent({
    challengeId: ch.challengeId,
    studentUid: ch.attackerUid,
    eventType: 'ADMIN_PAUSE',
    description: reason,
    severity: 'WARN',
  });
  await writeAuditLog({
    challengeId: ch.challengeId,
    action: 'PAUSE',
    targetUid: ch.attackerUid,
    reason,
  });
  await sendAttackNotification({
    targetUid: ch.attackerUid,
    targetEmail: ch.attackerEmail,
    notifId: `notif_atk_pause_${ch.challengeId}_${now}`,
    title: '⏸️ Attack Paused by Admin',
    message: reason,
    actionType: 'ATTACK_ADMIN',
    challengeId: ch.challengeId,
  });
}

export async function resumeAttackChallenge(ch: AttackChallenge): Promise<void> {
  const now = Date.now();
  const pausedDuration = ch.pausedAtMs > 0 ? Math.max(0, now - ch.pausedAtMs) : 0;
  const newDeadline = (ch.deadlineTimeMs || now) + pausedDuration;
  const updates = {
    paused: false,
    status: 'ACTIVE',
    resumedAtMs: now,
    pausedAtMs: 0,
    pauseReason: '',
    totalPausedMs: (ch.totalPausedMs || 0) + pausedDuration,
    deadlineTimeMs: newDeadline,
  };
  await rtdbUpdate(ref(rtdb, rtdbAttackPath(`challenges/${ch.challengeId}`)), updates);
  await mirrorFirestoreSet('attackChallenges', ch.challengeId, updates, true);
  await writeChallengeEvent({
    challengeId: ch.challengeId,
    studentUid: ch.attackerUid,
    eventType: 'ADMIN_RESUME',
    description: 'Attack challenge resumed by Administrator',
    severity: 'INFO',
  });
  await writeAuditLog({
    challengeId: ch.challengeId,
    action: 'RESUME',
    targetUid: ch.attackerUid,
    reason: 'Resumed by Administrator',
  });
  await sendAttackNotification({
    targetUid: ch.attackerUid,
    targetEmail: ch.attackerEmail,
    notifId: `notif_atk_resume_${ch.challengeId}_${now}`,
    title: '▶️ Attack Resumed by Admin',
    message: 'Your attack session has been resumed.',
    actionType: 'ATTACK_ADMIN',
    challengeId: ch.challengeId,
  });
}

async function finalizeByAdmin(params: {
  challenge: AttackChallenge;
  settings: AttackChallengeSettings;
  targetStatus: 'CANCELLED' | 'TERMINATED' | 'DISQUALIFIED';
  applyXpPenalty: boolean;
  reason: string;
}): Promise<void> {
  const { challenge: ch, settings, targetStatus, applyXpPenalty, reason } = params;
  const now = Date.now();

  let transferred = 0;
  let bonusXp = 0;
  let txProcessed = false;

  if (applyXpPenalty && ch.xpTransferEnabled) {
    const res = await processDefenderWinTransfer(ch, settings, reason);
    transferred = res.transferred;
    bonusXp = res.bonusXp;
    txProcessed = res.processed;
  }

  const reasonField =
    targetStatus === 'CANCELLED'
      ? { cancellationReason: reason }
      : targetStatus === 'TERMINATED'
        ? { terminationReason: reason }
        : { disqualificationReason: reason };

  const updates: Record<string, any> = {
    status: targetStatus,
    paused: false,
    submitted: true,
    completedAtMs: now,
    xpTransferred: transferred,
    xpTransactionProcessed: txProcessed,
    passed: applyXpPenalty,
    cameraStatus: 'STOPPED',
    examVisibilityStatus: targetStatus,
    ...reasonField,
  };

  await rtdbUpdate(ref(rtdb, rtdbAttackPath(`challenges/${ch.challengeId}`)), updates);
  await mirrorFirestoreSet('attackChallenges', ch.challengeId, updates, true);

  try {
    await rtdbRemove(ref(rtdb, rtdbAttackPath(`cameraFeeds/${ch.challengeId}`)));
  } catch {
    // ignore
  }

  const durationUsedSec =
    ch.serverStartTimeMs > 0 ? Math.max(0, Math.floor((now - ch.serverStartTimeMs - (ch.totalPausedMs || 0)) / 1000)) : 0;

  const resultPayload: AttackChallengeResult = {
    challengeId: ch.challengeId,
    attackerUid: ch.attackerUid,
    attackerName: ch.attackerName,
    defenderUid: ch.defenderUid,
    defenderName: ch.defenderName,
    outcome: targetStatus,
    totalQuestions: ch.totalQuestions,
    answeredCount: ch.answeredCount,
    correctCount: ch.correctCount,
    wrongCount: ch.wrongCount,
    unansweredCount: Math.max(0, ch.totalQuestions - ch.answeredCount),
    accuracyPercent: ch.accuracyPercent || 0,
    passed: applyXpPenalty,
    xpTransferred: transferred,
    bonusXpAwarded: bonusXp,
    durationUsedSec,
    reason,
    completedAtMs: now,
  };
  await rtdbSet(ref(rtdb, rtdbAttackPath(`results/${ch.challengeId}`)), resultPayload);
  await mirrorFirestoreSet('attackChallengeResults', ch.challengeId, resultPayload, true);

  await writeChallengeEvent({
    challengeId: ch.challengeId,
    studentUid: ch.attackerUid,
    eventType: targetStatus,
    description: reason,
    severity: targetStatus === 'CANCELLED' ? 'WARN' : 'CRITICAL',
  });
  await writeAuditLog({
    challengeId: ch.challengeId,
    action: targetStatus,
    targetUid: ch.attackerUid,
    reason,
  });

  const title =
    targetStatus === 'CANCELLED'
      ? '🚫 Attack Cancelled by Admin'
      : targetStatus === 'TERMINATED'
        ? '🛑 Attack Terminated by Admin'
        : '⚠️ Attack Disqualified by Admin';

  await sendAttackNotification({
    targetUid: ch.attackerUid,
    targetEmail: ch.attackerEmail,
    notifId: `notif_atk_res_att_${ch.challengeId}_${now}`,
    title,
    message: reason,
    actionType: 'ATTACK_RESULT',
    challengeId: ch.challengeId,
  });
  await sendAttackNotification({
    targetUid: ch.defenderUid,
    targetEmail: ch.defenderEmail,
    notifId: `notif_atk_res_def_${ch.challengeId}_${now}`,
    title,
    message: reason,
    actionType: 'ATTACK_RESULT',
    challengeId: ch.challengeId,
  });
}

export async function cancelAttackChallenge(ch: AttackChallenge, reason = 'Cancelled by Administrator'): Promise<void> {
  await finalizeByAdmin({
    challenge: ch,
    settings: DEFAULT_ATTACK_SETTINGS,
    targetStatus: 'CANCELLED',
    applyXpPenalty: false,
    reason,
  });
}

export async function terminateAttackChallenge(
  ch: AttackChallenge,
  settings: AttackChallengeSettings,
  applyXpPenalty: boolean,
  reason = 'Terminated by Administrator'
): Promise<void> {
  await finalizeByAdmin({
    challenge: ch,
    settings,
    targetStatus: 'TERMINATED',
    applyXpPenalty,
    reason,
  });
}

export async function disqualifyAttackChallenge(
  ch: AttackChallenge,
  settings: AttackChallengeSettings,
  reason = 'Disqualified by Administrator'
): Promise<void> {
  await finalizeByAdmin({
    challenge: ch,
    settings,
    targetStatus: 'DISQUALIFIED',
    applyXpPenalty: true,
    reason,
  });
}

export async function resetAttackChallenge(ch: AttackChallenge, reason = 'Reset by Administrator'): Promise<void> {
  const now = Date.now();
  await writeAuditLog({
    challengeId: ch.challengeId,
    action: 'RESET_CHALLENGE',
    targetUid: ch.attackerUid,
    reason: `${reason} (prevStatus=${ch.status}, prevAnswered=${ch.answeredCount})`,
  });

  const newDeadline = now + (ch.durationMinutes || 180) * 60_000;
  const updates = {
    status: 'ACTIVE',
    paused: false,
    pausedAtMs: 0,
    totalPausedMs: 0,
    pauseReason: '',
    serverStartTimeMs: now,
    deadlineTimeMs: newDeadline,
    answeredCount: 0,
    verifiedScore: 0,
    correctCount: 0,
    wrongCount: 0,
    unansweredCount: ch.totalQuestions,
    accuracyPercent: 0,
    passed: false,
    submitted: false,
    submittedAtMs: 0,
    completedAtMs: 0,
    warningCount: 0,
    lastWarningMessage: '',
    examVisibilityStatus: 'NOT_ENTERED',
    cameraStatus: ch.cameraEnabledForSession ? 'PENDING' : 'DISABLED_BY_ADMIN',
    resetCount: (ch.resetCount || 0) + 1,
  };

  await rtdbUpdate(ref(rtdb, rtdbAttackPath(`challenges/${ch.challengeId}`)), updates);
  await mirrorFirestoreSet('attackChallenges', ch.challengeId, updates, true);

  const emptyAnswers = {
    challengeId: ch.challengeId,
    studentUid: ch.attackerUid,
    answers: {},
    answeredCount: 0,
    submitted: false,
    updatedAtMs: now,
  };
  await rtdbSet(ref(rtdb, rtdbAttackPath(`answers/${ch.challengeId}`)), emptyAnswers);
  await mirrorFirestoreSet('attackChallengeAnswers', ch.challengeId, emptyAnswers, false);

  await writeChallengeEvent({
    challengeId: ch.challengeId,
    studentUid: ch.attackerUid,
    eventType: 'ADMIN_RESET',
    description: reason,
    severity: 'WARN',
  });
  await sendAttackNotification({
    targetUid: ch.attackerUid,
    targetEmail: ch.attackerEmail,
    notifId: `notif_atk_reset_${ch.challengeId}_${now}`,
    title: '🔄 Attack Session Reset by Admin',
    message: reason,
    actionType: 'ATTACK_ALERT',
    challengeId: ch.challengeId,
  });
}

export async function toggleAttackCamera(ch: AttackChallenge, enabled: boolean): Promise<void> {
  const updates = {
    cameraEnabledForSession: enabled,
    cameraRequired: enabled,
    cameraStatus: enabled ? 'PENDING' : 'DISABLED_BY_ADMIN',
  };
  await rtdbUpdate(ref(rtdb, rtdbAttackPath(`challenges/${ch.challengeId}`)), updates);
  await mirrorFirestoreSet('attackChallenges', ch.challengeId, updates, true);

  if (!enabled) {
    try {
      await rtdbRemove(ref(rtdb, rtdbAttackPath(`cameraFeeds/${ch.challengeId}`)));
    } catch {
      // ignore
    }
  }

  await writeAuditLog({
    challengeId: ch.challengeId,
    action: enabled ? 'ENABLE_CAMERA' : 'DISABLE_CAMERA',
    targetUid: ch.attackerUid,
    reason: enabled ? 'Admin enabled session camera' : 'Admin disabled session camera',
  });
}

export async function warnAttackChallenge(ch: AttackChallenge, reason: string): Promise<void> {
  const now = Date.now();
  const actor = getAdminActor();
  const newWarnCount = (ch.warningCount || 0) + 1;
  const warningId = uidShort('warn_adm');

  const warnPayload: AttackChallengeWarning = {
    warningId,
    challengeId: ch.challengeId,
    studentUid: ch.attackerUid,
    issuedBy: actor.email,
    reason,
    warningNumber: newWarnCount,
    createdAtMs: now,
  };
  await rtdbSet(ref(rtdb, rtdbAttackPath(`warnings/${warningId}`)), warnPayload);
  await mirrorFirestoreSet('attackChallengeWarnings', warningId, warnPayload, false);

  const updates = {
    warningCount: newWarnCount,
    lastWarningMessage: reason,
  };
  await rtdbUpdate(ref(rtdb, rtdbAttackPath(`challenges/${ch.challengeId}`)), updates);
  await mirrorFirestoreSet('attackChallenges', ch.challengeId, updates, true);

  await writeChallengeEvent({
    challengeId: ch.challengeId,
    studentUid: ch.attackerUid,
    eventType: 'ADMIN_WARNING',
    description: `Warning #${newWarnCount}: ${reason}`,
    severity: 'WARN',
  });
  await writeAuditLog({
    challengeId: ch.challengeId,
    action: 'SEND_WARNING',
    targetUid: ch.attackerUid,
    reason,
  });
  await sendAttackNotification({
    targetUid: ch.attackerUid,
    targetEmail: ch.attackerEmail,
    notifId: `notif_atk_warn_${ch.challengeId}_${now}`,
    title: `⚠️ Official Proctoring Warning #${newWarnCount}`,
    message: reason,
    actionType: 'ATTACK_ADMIN',
    challengeId: ch.challengeId,
  });
}

export async function emergencyStopAllAttacks(
  ongoing: AttackChallenge[],
  mode: 'PAUSE_ALL' | 'CANCEL_ALL',
  reason: string
): Promise<void> {
  for (const ch of ongoing) {
    if (mode === 'PAUSE_ALL') {
      await pauseAttackChallenge(ch, reason);
    } else {
      await cancelAttackChallenge(ch, reason);
    }
  }
  await writeAuditLog({
    challengeId: 'ALL_ACTIVE',
    action: mode === 'PAUSE_ALL' ? 'EMERGENCY_PAUSE_ALL' : 'EMERGENCY_CANCEL_ALL',
    reason: `${reason} (${ongoing.length} sessions)`,
  });
}

export async function saveAttackQuestionSet(setObj: AttackQuestionSet): Promise<void> {
  const now = Date.now();
  const payload: AttackQuestionSet = {
    ...setObj,
    updatedAtMs: now,
  };
  await rtdbSet(ref(rtdb, rtdbAttackPath(`questionSets/${payload.setId}`)), payload);
  await mirrorFirestoreSet('attackQuestionSets', payload.setId, payload, true);
}

export async function deleteAttackQuestionSet(setId: string): Promise<void> {
  await rtdbRemove(ref(rtdb, rtdbAttackPath(`questionSets/${setId}`)));
  await writeAuditLog({
    challengeId: setId,
    action: 'DELETE_QUESTION_SET',
    reason: `Deleted custom question set ${setId}`,
  });
}

export async function addQuestionToAttackSet(
  targetSet: AttackQuestionSet,
  question: Omit<AttackQuestionItem, 'id' | 'testSetId' | 'isPremium'>
): Promise<AttackQuestionSet> {
  const existingMax = targetSet.questions.reduce((max, q) => Math.max(max, Number(q.id) || 0), 90000);
  const newItem: AttackQuestionItem = {
    ...question,
    id: Math.max(90001, existingMax + 1),
    testSetId: targetSet.setId,
    isPremium: false,
  };
  const updated: AttackQuestionSet = {
    ...targetSet,
    questions: [...targetSet.questions, newItem],
    updatedAtMs: Date.now(),
  };
  await saveAttackQuestionSet(updated);
  await writeAuditLog({
    challengeId: targetSet.setId,
    action: 'ADD_ATTACK_QUESTION',
    reason: `Added ${newItem.subject} question #${newItem.id} to ${targetSet.title}`,
  });
  return updated;
}

export async function syncQuestionsToFirestoreBank(questionsToSync: Question[]): Promise<number> {
  if (questionsToSync.length === 0) return 0;
  let synced = 0;
  for (let i = 0; i < questionsToSync.length; i += 400) {
    const chunk = questionsToSync.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((q) => {
      const docRef = doc(db, 'questions', String(q.id));
      batch.set(
        docRef,
        {
          id: q.id,
          subject: q.subject,
          questionText: q.questionText,
          imageUrl: q.imageUrl || '',
          optionA: q.optionA,
          optionB: q.optionB,
          optionC: q.optionC,
          optionD: q.optionD,
          correctOption: q.correctOption,
          explanation: q.explanation || '',
          testSetId: q.testSetId || 'kcet_bank',
          isPremium: Boolean(q.isPremium),
        },
        { merge: true }
      );
      synced += 1;
    });
    await batch.commit();
  }
  await writeAuditLog({
    challengeId: 'questions_bank',
    action: 'SEED_220_QUESTIONS',
    reason: `Synced ${synced} PCMB questions to Firestore questions collection`,
  });
  return synced;
}

export async function verifyStudentAttackSet(setObj: StudentAttackQuestionSet, adminNote = ''): Promise<void> {
  const now = Date.now();
  const actor = getAdminActor();
  const updated: StudentAttackQuestionSet = {
    ...setObj,
    status: 'VERIFIED',
    rejectionReason: '',
    adminNote: adminNote.trim(),
    reviewedAtMs: now,
    reviewedBy: actor.email || actor.uid,
    updatedAtMs: now,
  };
  const ownerKey = setObj.ownerKey || safeRtdbKey(setObj.studentUid);
  await rtdbSet(
    ref(rtdb, rtdbAttackPath(`studentQuestionSets/${ownerKey}/slot_${setObj.slotNumber}`)),
    updated
  );
  await mirrorFirestoreSet('studentAttackQuestionSets', setObj.setId, updated, true);
  await writeAuditLog({
    challengeId: setObj.setId,
    action: 'VERIFY_STUDENT_ATTACK_SET',
    targetUid: setObj.studentUid,
    reason: adminNote.trim() || `Verified student defense set (${setObj.title})`,
  });
  await sendAttackNotification({
    targetUid: setObj.studentUid,
    targetEmail: setObj.studentEmail,
    notifId: `notif_defset_ok_${setObj.setId}_${now}`,
    title: '✅ Defense Question Set Verified',
    message: `Your attack defense set "${setObj.title}" has been verified by Admin.`,
    actionType: 'NAV_STUDENT_ATTACK_SETS',
    challengeId: setObj.setId,
  });
}

export async function rejectStudentAttackSet(setObj: StudentAttackQuestionSet, reason: string): Promise<void> {
  const now = Date.now();
  const actor = getAdminActor();
  const updated: StudentAttackQuestionSet = {
    ...setObj,
    status: 'REJECTED',
    isEnabled: false,
    rejectionReason: reason.trim(),
    reviewedAtMs: now,
    reviewedBy: actor.email || actor.uid,
    updatedAtMs: now,
  };
  const ownerKey = setObj.ownerKey || safeRtdbKey(setObj.studentUid);
  await rtdbSet(
    ref(rtdb, rtdbAttackPath(`studentQuestionSets/${ownerKey}/slot_${setObj.slotNumber}`)),
    updated
  );
  await mirrorFirestoreSet('studentAttackQuestionSets', setObj.setId, updated, true);
  await writeAuditLog({
    challengeId: setObj.setId,
    action: 'REJECT_STUDENT_ATTACK_SET',
    targetUid: setObj.studentUid,
    reason: reason.trim(),
  });
  await sendAttackNotification({
    targetUid: setObj.studentUid,
    targetEmail: setObj.studentEmail,
    notifId: `notif_defset_rej_${setObj.setId}_${now}`,
    title: '❌ Defense Question Set Rejected',
    message: reason.trim(),
    actionType: 'NAV_STUDENT_ATTACK_SETS',
    challengeId: setObj.setId,
  });
}
