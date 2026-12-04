import { StudentConnectBlock, StudentConnectControlConfig } from '../types';

export const STUDENT_CONNECT_ROOT = 'oneToOneChats/student_connect_global';
export const FS_STUDENT_CONNECT_MESSAGES = 'student_connect_messages';
export const FS_STUDENT_CONNECT_MEMBERS = 'student_connect_members';

export const STUDENT_CONNECT_TOPICS = [
  'General',
  'Doubts',
  'Physics',
  'Chemistry',
  'Maths',
  'Counselling',
] as const;

export const DEFAULT_STUDENT_CONNECT_CONTROL: StudentConnectControlConfig = {
  isChatPaused: false,
  pauseReason: '',
  pauseEndsAtMillis: 0,
  pausedBy: '',
  pausedByRole: '',
  slowModeSeconds: 0,
  pinnedNotice: '',
  updatedAtMillis: 0,
};

/**
 * Matches FirebaseRealtimeService.kt:2203-2214
 */
export function sanitizeStudentConnectBlockKey(rawKey: string): string {
  const cleaned = (rawKey || '')
    .trim()
    .toLowerCase()
    .replace(/\./g, '_')
    .replace(/#/g, '_')
    .replace(/\$/g, '_')
    .replace(/\[/g, '_')
    .replace(/\]/g, '_')
    .replace(/@/g, '_at_')
    .replace(/\//g, '_');
  return cleaned || 'unknown_user';
}

/**
 * Matches FirebaseRealtimeService.kt:2216-2228
 */
export function sanitizeRtdbKeyPreservingCase(rawKey: string): string {
  const cleaned = (rawKey || '')
    .trim()
    .replace(/\./g, '_')
    .replace(/#/g, '_')
    .replace(/\$/g, '_')
    .replace(/\[/g, '_')
    .replace(/\]/g, '_')
    .replace(/\//g, '_');
  return cleaned || 'unknown_user';
}

export function isControlEffectivelyPaused(
  cfg: StudentConnectControlConfig,
  nowMs: number
): boolean {
  if (!cfg.isChatPaused) return false;
  return cfg.pauseEndsAtMillis <= 0 || nowMs < cfg.pauseEndsAtMillis;
}

export function isBlockCurrentlyActive(
  b: StudentConnectBlock,
  nowMs: number
): boolean {
  return b.isPermanent || (b.blockedUntilMillis > 0 && nowMs < b.blockedUntilMillis);
}

export function blockMatchesUser(
  block: StudentConnectBlock,
  uid?: string,
  email?: string
): boolean {
  const cleanUid = (uid || '').trim().toLowerCase();
  const cleanEmail = (email || '').trim().toLowerCase();
  const bUid = (block.studentUid || '').trim().toLowerCase();
  const bEmail = (block.studentEmail || '').trim().toLowerCase();

  if (cleanUid && bUid && cleanUid === bUid) return true;
  if (cleanEmail && bEmail && cleanEmail === bEmail) return true;
  if (cleanUid && block.blockKey && sanitizeStudentConnectBlockKey(cleanUid) === block.blockKey) {
    return true;
  }
  if (cleanEmail && block.blockKey && sanitizeStudentConnectBlockKey(cleanEmail) === block.blockKey) {
    return true;
  }
  return false;
}

export function formatRemainingDuration(remainingMs: number): string {
  if (remainingMs <= 0) return '0s';
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function normalizeRtdbStringList(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((v) => String(v || '').trim()).filter(Boolean);
  }
  if (val && typeof val === 'object') {
    return Object.values(val as Record<string, unknown>)
      .map((v) => String(v || '').trim())
      .filter(Boolean);
  }
  return [];
}

const STATUS_RANK: Record<string, number> = {
  PENDING: 0,
  SENT: 1,
  DELIVERED: 2,
  READ: 3,
};

export function maxMessageStatus(a?: string, b?: string): string {
  const rankA = STATUS_RANK[(a || 'SENT').toUpperCase()] ?? 1;
  const rankB = STATUS_RANK[(b || 'SENT').toUpperCase()] ?? 1;
  return rankA >= rankB ? (a || 'SENT').toUpperCase() : (b || 'SENT').toUpperCase();
}
