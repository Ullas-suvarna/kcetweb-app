import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  Question,
  TestSeriesSet,
  Mentor,
  SeniorChatBooking,
  Resource,
  ImportantDate,
  RankVsMarksTier,
  Notification,
  Announcement,
  User,
  StudentTestResult,
  Helpline,
  PaymentReceipt,
  College,
  BranchCutoff,
  EngineeringBranch,
  DeletedStudent,
  BookingStatus,
  OneVsOneChallenge,
  ChallengeQuestionSet,
  ChallengeSettings,
  StudentConnectControlConfig,
  StudentConnectBlock,
  StudentConnectMessage,
  StudentConnectMember,
  StudentConnectTypingUser,
  AdminPricingConfig,
  CutoffRoundDocument,
  CollegeRecommendationControlConfig,
  BranchExplorerCollegeEntry,
  BranchExplorerControlConfig,
  AttackChallengeSettings,
  AttackChallenge,
  AttackQuestionSet,
  StudentAttackQuestionSet,
  AttackChallengeResult,
  AttackXpTransaction,
  AttackChallengeWarning,
  AttackChallengeEvent,
  AttackAuditLog
} from '../types';
import {
  DEFAULT_ATTACK_SETTINGS,
  rtdbAttackPath
} from '../services/attackControlService';
import { dispatchFcmNotification } from '../services/fcmDispatch';
import {
  INITIAL_QUESTIONS,
  INITIAL_TEST_SERIES,
  INITIAL_MENTORS,
  INITIAL_BOOKINGS,
  INITIAL_RESOURCES,
  INITIAL_IMPORTANT_DATES,
  INITIAL_RANK_VS_MARKS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_STUDENTS,
  DEFAULT_BENCHMARK_STUDENTS,
  DEFAULT_LEADERBOARD_STUDENTS,
  INITIAL_STUDENT_TEST_RESULTS,
  INITIAL_HELPLINES,
  INITIAL_RECEIPTS,
  INITIAL_COLLEGES,
  INITIAL_BRANCH_CUTOFFS,
  INITIAL_BRANCHES,
  INITIAL_CHALLENGES,
  INITIAL_QUESTION_SETS,
  INITIAL_CHALLENGE_SETTINGS
} from '../services/mockData';
import { ToastContainer, ToastItem, ToastType } from '../components/common/Toast';
import { ConfirmModal, ConfirmDialogState } from '../components/common/ConfirmModal';
import { db, rtdb, auth, signInWithEmailAndPassword, signOut, collection, doc, getDoc, getDocs, setDoc, deleteDoc, updateDoc, onSnapshot, query, where, orderBy, fsServerTimestamp, writeBatch, ref, rtdbSet, rtdbGet, rtdbUpdate, rtdbPush, rtdbRemove, rtdbQuery, orderByChild, equalTo, onValue, ADMIN_IDENTIFIER } from '../services/firebase';
import {
  STUDENT_CONNECT_ROOT,
  FS_STUDENT_CONNECT_MESSAGES,
  FS_STUDENT_CONNECT_MEMBERS,
  DEFAULT_STUDENT_CONNECT_CONTROL,
  sanitizeStudentConnectBlockKey,
  sanitizeRtdbKeyPreservingCase,
  isBlockCurrentlyActive,
  normalizeRtdbStringList,
  maxMessageStatus
} from '../utils/studentConnectUtils';
import { deduplicateStudentProfiles, RawStudent } from '../utils/studentDedup';
import { 
  DEFAULT_SYSTEM_SECURITY_KEY, 
  resolveEffectiveSecurityKey, 
  verifySecurityKey, 
  RemoteSecurityKeySnapshot 
} from '../utils/systemControlConfig';
import { 
  MaintenanceConfig, 
  resolveAuthoritativeMaintenanceConfig, 
  isMaintenanceEffectivelyActive, 
  getMaintenanceRemainingMillis, 
  validateDurationValues,
  AUTHORIZED_ADMIN_EMAIL 
} from '../utils/maintenanceConfig';

const toSafeKey = (str: string) => (str || '').trim().replace(/[.@#$[\]]/g, '_');
const toSafeEmailKey = (str: string) => (str || '').toLowerCase().trim().replace(/[.@#$[\]]/g, '_');
export interface ShutdownRequestLifecycle {
  requestId: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  displayLifecycle: 'sent' | 'seen' | 'approved' | 'rejected' | 'expired';
  isSeen: boolean;
  seenAt: number | null;
  createdAt: number;
  adminName?: string;
  adminEmail?: string;
  shutdownMode?: string;
}

interface AdminDataContextType {
  // Auth
  isAuthenticated: boolean;
  adminEmail: string;
  loginAdmin: (password: string) => Promise<boolean>;
  logoutAdmin: () => void;
  // ⚡ System Control & Security (Shutdown & Leaderboard Reset)
  isSystemShutdown: boolean;
  isResettingLeaderboard: boolean;
  systemSecurityKey: string;
  leaderboardResetAt: number;
  verifySystemSecurityKey: (enteredKey: string) => Promise<boolean>;
  setSystemShutdown: (enabled: boolean) => Promise<boolean>;
  requestSystemShutdown: (reason?: string) => Promise<{ success: boolean; message: string }>;
  latestShutdownRequest: ShutdownRequestLifecycle | null;
  refreshShutdownStatus: () => Promise<void>;
  resetAllLeaderboardXp: () => Promise<boolean>;
  loginAdminDirectFromShutdown: (key: string) => Promise<boolean>;
  // 🛠️ App Maintenance Mode
  maintenanceConfig: MaintenanceConfig;
  isMaintenanceActive: boolean;
  maintenanceRemainingMillis: number;
  serverTimeOffsetMs: number;
  isUpdatingMaintenance: boolean;
  activateMaintenance: (hours: number, minutes: number) => Promise<boolean>;
  extendMaintenance: (extraHours: number, extraMinutes: number, replaceFromNow?: boolean) => Promise<boolean>;
  disableMaintenance: () => Promise<boolean>;
  // Firebase status
  isFirebaseLive: boolean;
  syncStatus: string;
  seedDefaultsToFirebase: () => Promise<void>;
  // Data collections
  questions: Question[];
  testSeries: TestSeriesSet[];
  mentors: Mentor[];
  bookings: SeniorChatBooking[];
  resources: Resource[];
  dates: ImportantDate[];
  rankTiers: RankVsMarksTier[];
  announcements: Announcement[];
  notifications: Notification[];
  students: User[];
  studentTestResults: StudentTestResult[];
  helplines: Helpline[];
  receipts: PaymentReceipt[];
  colleges: College[];
  cutoffs: BranchCutoff[];
  branches: EngineeringBranch[];
  deletedStudents: DeletedStudent[];
  // CRUD Actions
  saveQuestion: (q: Question) => Promise<void>;
  deleteQuestion: (id: number) => Promise<void>;
  saveTestSeries: (ts: TestSeriesSet) => Promise<void>;
  deleteTestSeries: (id: string) => Promise<void>;
  saveMentor: (m: Mentor) => Promise<void>;
  deleteMentor: (id: string, mentorName?: string) => Promise<void>;
  updateBooking: (b: SeniorChatBooking) => Promise<void>;
  saveBooking: (b: SeniorChatBooking) => Promise<void>;
  deleteBooking: (id: string) => Promise<void>;
  saveResource: (r: Resource, notifyStudents?: boolean) => Promise<void>;
  deleteResource: (id: string) => Promise<void>;
  saveDate: (d: ImportantDate) => Promise<void>;
  deleteDate: (id: string) => Promise<void>;
  saveRankTier: (tier: RankVsMarksTier) => Promise<void>;
  deleteRankTier: (id: string) => Promise<void>;
  sendBroadcast: (notif: Partial<Notification>, makeBanner?: boolean) => Promise<void>;
  deleteAnnouncement: (id: string) => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  updateStudent: (student: Partial<User> & { uid: string }) => Promise<void>;
  togglePremium: (uid: string, current: boolean, email?: string, studentId?: string) => Promise<void>;
  blockStudent: (uid: string, reason: string, email?: string) => Promise<void>;
  unblockStudent: (uid: string, email?: string) => Promise<void>;
  forceLogoutStudent: (uid: string, email?: string) => Promise<void>;
  forceLogoutAllStudents: () => Promise<void>;
  deleteStudentPermanently: (uid: string, email: string) => Promise<void>;
  saveTestResult: (res: StudentTestResult) => Promise<void>;
  deleteTestResult: (id: string) => Promise<void>;
  saveHelpline: (h: Helpline) => Promise<void>;
  deleteHelpline: (id: string) => Promise<void>;
  // Responsive Toast System
  toasts: ToastItem[];
  showToast: (title: string, message?: string, type?: ToastType, duration?: number) => void;
  notifySuccess: (message: string, title?: string) => void;
  notifyError: (message: string, title?: string) => void;
  notifyInfo: (message: string, title?: string) => void;
  notifyWarning: (message: string, title?: string) => void;
  dismissToast: (id: string) => void;
  requestConfirm: (options: { title?: string; message: string; itemName?: string; confirmText?: string; cancelText?: string; isDestructive?: boolean; }) => Promise<boolean>;
  approveReceipt: (receipt: PaymentReceipt) => Promise<void>;
  rejectReceipt: (receiptId: string, reason: string) => Promise<void>;
  deleteReceipt: (receiptId: string) => Promise<void>;
  saveCollege: (c: College) => Promise<void>;
  deleteCollege: (id: string) => Promise<void>;
  saveCutoff: (cutoff: BranchCutoff) => Promise<void>;
  deleteCutoff: (id: string, collegeId?: string, branchCode?: string) => Promise<void>;
  saveBranch: (b: EngineeringBranch) => Promise<void>;
  deleteBranch: (id: string) => Promise<void>;
  // ⚔️ 1 vs 1 Challenges
  challenges: OneVsOneChallenge[];
  questionSets: ChallengeQuestionSet[];
  challengeSettings: ChallengeSettings;
  saveChallenge: (challenge: OneVsOneChallenge) => Promise<void>;
  deleteChallenge: (id: string) => Promise<void>;
  toggleQuestionSet: (id: string, active: boolean) => Promise<void>;
  updateChallengeSettings: (settings: Partial<ChallengeSettings>) => Promise<void>;
  // 🌐 Student Connect Moderation
  studentConnectControl: StudentConnectControlConfig;
  studentConnectBlocks: StudentConnectBlock[];
  studentConnectMessages: StudentConnectMessage[];
  studentConnectMembers: StudentConnectMember[];
  studentConnectOnlineCount: number;
  studentConnectTypingText: string;
  studentConnectNowMs: number;
  setStudentConnectGlobalPause: (paused: boolean, durationMinutes: number, reason: string) => Promise<boolean>;
  updateStudentConnectSettings: (slowModeSeconds: number, pinnedNotice: string) => Promise<boolean>;
  sendOfficialStudentConnectMessage: (message: string, topicTag: string) => Promise<boolean>;
  deleteStudentConnectMessage: (messageId: string) => Promise<boolean>;
  togglePinStudentConnectMessage: (messageId: string, isPinned: boolean) => Promise<boolean>;
  clearAllStudentConnectMessages: () => Promise<boolean>;
  blockStudentInConnectChat: (params: {
    uid: string;
    email: string;
    name: string;
    isPermanent: boolean;
    durationMinutes: number;
    reason: string;
  }) => Promise<boolean>;
  unblockStudentInConnectChat: (blockKey: string) => Promise<boolean>;
  deleteStudentConnectMessagesByStudent: (uid: string, email: string) => Promise<number>;
  // 💰 Admin Pricing & Offer Management
  adminPricing: AdminPricingConfig;
  updateAdminPricingOffer: (
    target: 'liveChat' | 'subscription',
    fromPrice: number,
    toPrice: number,
    offerDays: number,
    offerReason: string
  ) => Promise<boolean>;
  // 📊 Previous Year Cutoff Documents (3 Round Slots in rank_vs_marks)
  cutoffRounds: CutoffRoundDocument[];
  saveCutoffRound: (params: {
    roundNumber: number;
    year: string;
    description: string;
    fileName: string;
    fileExtension: string;
    mimeType: string;
    fileSizeBytes: number;
    fileSizeLabel: string;
    externalUrl: string;
    fullBase64?: string | null;
    preserveExistingFileIfBlank?: boolean;
  }) => Promise<boolean>;
  deleteCutoffRound: (roundNumber: number) => Promise<boolean>;
  fetchCutoffRoundBase64: (round: CutoffRoundDocument) => Promise<string>;
  // 🏛️ College Recommendation Admin Center Control Config
  collegeRecControl: CollegeRecommendationControlConfig;
  saveCollegeRecControl: (config: CollegeRecommendationControlConfig) => Promise<boolean>;
  // 🔬 Branch Explorer Admin Center (Isolated from College Recommendation)
  branchExplorerEntries: BranchExplorerCollegeEntry[];
  branchExplorerControl: BranchExplorerControlConfig;
  saveBranchExplorerEntry: (entry: BranchExplorerCollegeEntry) => Promise<boolean>;
  deleteBranchExplorerEntry: (id: string) => Promise<boolean>;
  saveBranchExplorerControl: (config: BranchExplorerControlConfig) => Promise<boolean>;
  // ⚔️ Attack Control System (RTDB oneToOneChats/attack_system/*)
  attackSettings: AttackChallengeSettings;
  attackChallenges: AttackChallenge[];
  attackQuestionSets: AttackQuestionSet[];
  studentAttackSets: StudentAttackQuestionSet[];
  attackResults: AttackChallengeResult[];
  attackXpTransactions: AttackXpTransaction[];
  attackWarnings: AttackChallengeWarning[];
  attackEvents: AttackChallengeEvent[];
  attackAuditLogs: AttackAuditLog[];
}
const AdminDataContext = createContext<AdminDataContextType | undefined>(undefined);
export const AdminDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('kcet_admin_auth') === 'true';
  });
  const [adminEmail] = useState(ADMIN_IDENTIFIER);
  const [isFirebaseLive, setIsFirebaseLive] = useState(false);
  const [syncStatus, setSyncStatus] = useState('Syncing with Firestore...');

  // Universal Warning & Confirmation Modal State
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    isOpen: false,
    title: 'Confirm Action',
    message: '',
    confirmText: 'Confirm',
    cancelText: 'Cancel',
    isDestructive: true,
    onConfirm: () => {},
    onCancel: () => {}
  });

  const requestConfirm = (options: { title?: string; message: string; itemName?: string; confirmText?: string; cancelText?: string; isDestructive?: boolean; }): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setConfirmDialog({
        isOpen: true,
        title: options.title || 'Warning: Action Required',
        message: options.message,
        itemName: options.itemName,
        confirmText: options.confirmText || (options.isDestructive !== false ? 'Confirm Delete' : 'Confirm'),
        cancelText: options.cancelText || 'Cancel',
        isDestructive: options.isDestructive !== false,
        onConfirm: () => {
          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
          resolve(true);
        },
        onCancel: () => {
          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
          resolve(false);
        }
      });
    });
  };

  // Responsive System Toast Notification State & Helpers
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const showToast = (title: string, message?: string, type: ToastType = 'success', duration = 3500) => {
    const id = 'toast_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const newToast: ToastItem = { id, title, message, type, duration };
    setToasts(prev => [newToast, ...prev].slice(0, 5));
    setTimeout(() => {
      dismissToast(id);
    }, duration);
  };

  const notifySuccess = (message: string, title: string = 'Success') => {
    showToast(title, message, 'success');
  };

  const notifyError = (message: string, title: string = 'Error') => {
    showToast(title, message, 'error', 4500);
  };

  const notifyInfo = (message: string, title: string = 'Notice') => {
    showToast(title, message, 'info');
  };

  const notifyWarning = (message: string, title: string = 'Warning') => {
    showToast(title, message, 'warning', 4000);
  };
  // State collections initialized with local Karnataka defaults
  const [questions, setQuestions] = useState<Question[]>(INITIAL_QUESTIONS);
  const [testSeries, setTestSeries] = useState<TestSeriesSet[]>(INITIAL_TEST_SERIES);
  const [mentors, setMentors] = useState<Mentor[]>(INITIAL_MENTORS);
  const [bookings, setBookings] = useState<SeniorChatBooking[]>(INITIAL_BOOKINGS);
  const [resources, setResources] = useState<Resource[]>(INITIAL_RESOURCES);
  const [dates, setDates] = useState<ImportantDate[]>(INITIAL_IMPORTANT_DATES);
  const [rankTiers, setRankTiers] = useState<RankVsMarksTier[]>(INITIAL_RANK_VS_MARKS);
  const [announcements, setAnnouncements] = useState<Announcement[]>(INITIAL_ANNOUNCEMENTS);
  const [notifications, setNotifications] = useState<Notification[]>(INITIAL_NOTIFICATIONS);
  const [students, setStudents] = useState<User[]>(() => {
    try {
      const cached = localStorage.getItem('kcet_admin_cached_students');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [];
  });
  const [studentTestResults, setStudentTestResults] = useState<StudentTestResult[]>(INITIAL_STUDENT_TEST_RESULTS);
  const [helplines, setHelplines] = useState<Helpline[]>(INITIAL_HELPLINES);
  const [receipts, setReceipts] = useState<PaymentReceipt[]>(INITIAL_RECEIPTS);
  const [colleges, setColleges] = useState<College[]>(INITIAL_COLLEGES);
  const [cutoffs, setCutoffs] = useState<BranchCutoff[]>(() => {
    const saved = localStorage.getItem('kcet_admin_cutoffs');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    return INITIAL_BRANCH_CUTOFFS;
  });
  const [branches, setBranches] = useState<EngineeringBranch[]>(INITIAL_BRANCHES);
  // ⚔️ 1 vs 1 Challenges State
  const [challenges, setChallenges] = useState<OneVsOneChallenge[]>([]);
  const [questionSets, setQuestionSets] = useState<ChallengeQuestionSet[]>(INITIAL_QUESTION_SETS);
  const [challengeSettings, setChallengeSettings] = useState<ChallengeSettings>(INITIAL_CHALLENGE_SETTINGS);
  // ⚔️ Attack Control System State
  const [attackSettings, setAttackSettings] = useState<AttackChallengeSettings>(DEFAULT_ATTACK_SETTINGS);
  const [attackChallenges, setAttackChallenges] = useState<AttackChallenge[]>([]);
  const [attackQuestionSets, setAttackQuestionSets] = useState<AttackQuestionSet[]>([]);
  const [studentAttackSets, setStudentAttackSets] = useState<StudentAttackQuestionSet[]>([]);
  const [attackResults, setAttackResults] = useState<AttackChallengeResult[]>([]);
  const [attackXpTransactions, setAttackXpTransactions] = useState<AttackXpTransaction[]>([]);
  const [attackWarnings, setAttackWarnings] = useState<AttackChallengeWarning[]>([]);
  const [attackEvents, setAttackEvents] = useState<AttackChallengeEvent[]>([]);
  const [attackAuditLogs, setAttackAuditLogs] = useState<AttackAuditLog[]>([]);
  const [deletedStudents, setDeletedStudents] = useState<DeletedStudent[]>([]);
  // Pending admin overrides — keyed by student uid.
  // mergeAndEmit applies these so the UI never flickers back to stale data
  // while onSnapshot is still propagating the Firestore write.
  const pendingStudentOverrides = useRef<Map<string, Partial<User>>>(new Map());
  // Tracks deleted mentor IDs and names to guarantee immediate UI updates without race condition flicker
  const deletedMentorIds = useRef<Set<string>>(new Set());
  const deletedMentorNames = useRef<Set<string>>(new Set());

  // ⚡ System Security Key, System Shutdown & Leaderboard Reset State
  const [isSystemShutdown, setIsSystemShutdown] = useState<boolean>(() => {
    return localStorage.getItem('kcet_admin_system_shutdown') === 'true';
  });
  const [isResettingLeaderboard, setIsResettingLeaderboard] = useState<boolean>(false);
  const [systemSecurityKey, setSystemSecurityKey] = useState<string>(() => {
    return localStorage.getItem('kcet_admin_security_key') || DEFAULT_SYSTEM_SECURITY_KEY;
  });
  const [leaderboardResetAt, setLeaderboardResetAt] = useState<number>(0);
  const [latestShutdownRequest, setLatestShutdownRequest] = useState<ShutdownRequestLifecycle | null>(null);

  // 🛠️ App-Wide Maintenance Mode State
  const [serverTimeOffsetMs, setServerTimeOffsetMs] = useState<number>(() => {
    const saved = localStorage.getItem('kcet_admin_server_time_offset');
    return saved ? Number(saved) : 0;
  });
  const [maintenanceConfig, setMaintenanceConfig] = useState<MaintenanceConfig>(() => {
    const saved = localStorage.getItem('kcet_admin_maintenance_config');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return {
      maintenanceEnabled: false,
      maintenanceStartTime: 0,
      maintenanceEndTime: 0,
      updatedAt: 0,
      updatedBy: ''
    };
  });
  const [isUpdatingMaintenance, setIsUpdatingMaintenance] = useState(false);
  const [maintenanceNowMs, setMaintenanceNowMs] = useState<number>(() => Date.now() + serverTimeOffsetMs);

  // 🌐 Student Connect Moderation State
  const [studentConnectControl, setStudentConnectControl] = useState<StudentConnectControlConfig>(DEFAULT_STUDENT_CONNECT_CONTROL);
  const [studentConnectBlocks, setStudentConnectBlocks] = useState<StudentConnectBlock[]>([]);
  const [studentConnectMessages, setStudentConnectMessages] = useState<StudentConnectMessage[]>([]);
  const [studentConnectMembers, setStudentConnectMembers] = useState<StudentConnectMember[]>([]);
  const [studentConnectOnlineUids, setStudentConnectOnlineUids] = useState<Set<string>>(new Set());
  const [studentConnectTypingUsers, setStudentConnectTypingUsers] = useState<StudentConnectTypingUser[]>([]);
  const [studentConnectNowMs, setStudentConnectNowMs] = useState<number>(() => Date.now() + serverTimeOffsetMs);
  const locallyDeletedStudentConnectIdsRef = useRef<Set<string>>(new Set());

  // 💰 Admin Pricing & Offer Management State (1:1 parity with Android AdminPricingConfig)
  const [adminPricing, setAdminPricing] = useState<AdminPricingConfig>({
    liveChatPrice: 50,
    liveChatOriginalPrice: 100,
    liveChatOfferDays: 0,
    liveChatOfferEndsAtMillis: 0,
    liveChatOfferReason: '',
    subscriptionPrice: 299,
    subscriptionOriginalPrice: 999,
    subscriptionOfferDays: 0,
    subscriptionOfferEndsAtMillis: 0,
    subscriptionOfferReason: '',
    updatedAtMillis: 0,
  });

  // 📊 Previous Year Cutoff Documents (3 Round Slots)
  const [cutoffRounds, setCutoffRounds] = useState<CutoffRoundDocument[]>([]);

  // 🏛️ College Recommendation Admin Center Control Config
  const DEFAULT_COLLEGE_REC_CONTROL: CollegeRecommendationControlConfig = {
    isFeatureEnabled: true,
    disabledMessage: 'College Recommendation is currently paused by Admin.',
    requirePremium: true,
    headerTitle: 'College Recommendation',
    headerSubtitle: 'Admin Managed Rank & Cutoff Analyzer',
    badgeText: 'LIVE',
    adminBannerText: '',
    showRankRangeDropdown: true,
    showCategoryDropdown: true,
    showBranchFilterDropdown: true,
    showFiltersButton: true,
    showFindButton: true,
    showDistrictFilter: true,
    showCollegeTypeFilter: true,
    showHostelFilter: true,
    showNirfFilter: true,
    showHistoryButton: true,
    showCompareButton: true,
    showShareButton: true,
    showFavoriteButton: true,
    showViewDetailsButton: true,
    showMapsButton: true,
    showWebsiteButton: true,
    showAdmissionChanceBadge: true,
    showAiExplanationBox: true,
    showPlacementStats: true,
    showFeeBreakdown: true,
    rankRanges: [],
    categories: [],
    districts: [],
    collegeTypes: [],
    branches: [],
    customButtons: [],
    updatedAtMillis: 0,
  };
  const [collegeRecControl, setCollegeRecControl] = useState<CollegeRecommendationControlConfig>(DEFAULT_COLLEGE_REC_CONTROL);

  // 🔬 Branch Explorer Admin Center State
  const DEFAULT_BRANCH_EXPLORER_CONTROL: BranchExplorerControlConfig = {
    isFeatureEnabled: true,
    disabledMessage: 'Branch Explorer is currently paused by Admin.',
    requirePremium: true,
    headerTitle: 'Engineering Branch Explorer',
    headerSubtitle: 'Admin Managed Branches & Cutoffs',
    badgeText: 'LIVE',
    adminBannerText: '',
    showSyncButton: true,
    showBranchDropdown: true,
    showBranchOverviewCard: true,
    showRankInput: true,
    showCategoryFilter: true,
    showDistrictFilter: true,
    showCollegeTypeFilter: true,
    showSearchButton: true,
    showViewAllToggleButton: true,
    showResetFiltersButton: true,
    showExpandDetailsToggle: true,
    showCategoryCutoffsGrid: true,
    showFeesAndPlacements: true,
    showWebsiteButton: true,
    showMapButton: true,
    showBrochureButton: true,
    categories: [],
    districts: [],
    collegeTypes: [],
    customButtons: [],
    updatedAtMillis: 0,
  };
  const [branchExplorerEntries, setBranchExplorerEntries] = useState<BranchExplorerCollegeEntry[]>([]);
  const [branchExplorerControl, setBranchExplorerControl] = useState<BranchExplorerControlConfig>(DEFAULT_BRANCH_EXPLORER_CONTROL);

  const isMaintenanceActive = isMaintenanceEffectivelyActive(maintenanceConfig, maintenanceNowMs);
  const maintenanceRemainingMillis = getMaintenanceRemainingMillis(maintenanceConfig, maintenanceNowMs);

  // Real-time Firestore snapshot synchronization
  useEffect(() => {
    let unsubs: (() => void)[] = [];
    // Ensure Admin Firebase Auth session is active for Realtime Database (RTDB) read/write
    const ensureAdminAuth = async () => {
      try {
        if (!auth.currentUser) {
          await signInWithEmailAndPassword(auth, ADMIN_IDENTIFIER, 'Ullas@17082006');
          console.log('Firebase Auth authenticated as Admin for RTDB & Firestore sync');
        }
      } catch (e) {
        console.warn('Admin Firebase Auth initialization notice:', e);
      }
    };
    ensureAdminAuth();
    try {
      // 1. Questions
      unsubs.push(onSnapshot(collection(db, 'questions'), (snap) => {
        if (!snap.empty) {
          const list: Question[] = [];
          snap.forEach(d => list.push({ ...d.data() } as Question));
          setQuestions(list);
          setIsFirebaseLive(true);
        }
      }, () => {}));
      // 2. Test Series Sets
      unsubs.push(onSnapshot(collection(db, 'test_series_sets'), (snap) => {
        if (!snap.empty) {
          const list: TestSeriesSet[] = [];
          snap.forEach(d => list.push({ id: d.id, ...d.data() } as TestSeriesSet));
          setTestSeries(list);
        }
      }, () => {}));
      // 3. Mentors — Dual-Database Synchronization (Firestore + Realtime Database 'registeredMentors')
      let fsMentorsList: Mentor[] = [];
      let rtdbMentorsList: Mentor[] = [];
      let regMentorsFsList: Mentor[] = [];
      let seniorMentorsFsList: Mentor[] = [];

      const syncMentorsMultiSource = () => {
        const combined = [...rtdbMentorsList, ...fsMentorsList, ...regMentorsFsList, ...seniorMentorsFsList];
        const map = new Map<string, Mentor>();

        for (const m of combined) {
          if (!m || !m.name) continue;
          const cleanName = m.name.trim();
          const normName = cleanName.toLowerCase();
          const mentorId = m.id || normName;

          // If deleted locally by admin, ignore from incoming snapshots
          if (deletedMentorIds.current.has(mentorId) || deletedMentorNames.current.has(normName)) {
            continue;
          }

          // Dedup by normalized name or ID
          let matchedKey = '';
          for (const [k, existing] of map.entries()) {
            if (k === normName || existing.id === mentorId || existing.name.toLowerCase() === normName) {
              matchedKey = k;
              break;
            }
          }

          if (matchedKey) {
            const existing = map.get(matchedKey)!;
            map.set(matchedKey, {
              id: existing.id || mentorId,
              name: existing.name || cleanName,
              branch: existing.branch || m.branch || '',
              college: existing.college || m.college || '',
              currentYear: existing.currentYear || m.currentYear || '',
              kcetRank: existing.kcetRank || m.kcetRank || '',
              rating: existing.rating || Number(m.rating) || 5.0,
              bio: existing.bio || m.bio || '',
              email: existing.email || m.email || '',
              instagram: existing.instagram || m.instagram || '',
              photoUrl: existing.photoUrl || m.photoUrl || ''
            });
          } else {
            map.set(normName, {
              id: mentorId,
              name: cleanName,
              branch: m.branch || '',
              college: m.college || '',
              currentYear: m.currentYear || '',
              kcetRank: m.kcetRank || '',
              rating: Number(m.rating) || 5.0,
              bio: m.bio || '',
              email: m.email || '',
              instagram: m.instagram || '',
              photoUrl: m.photoUrl || ''
            });
          }
        }

        const merged = Array.from(map.values());
        if (merged.length > 0 || (fsMentorsList.length === 0 && rtdbMentorsList.length === 0)) {
          setMentors(merged);
        }
      };

      // 3A. Firestore Collection: 'mentors'
      unsubs.push(onSnapshot(collection(db, 'mentors'), (snap) => {
        fsMentorsList = snap.docs.map(d => ({ id: d.id, ...d.data() } as Mentor));
        syncMentorsMultiSource();
      }, (err) => console.warn('Firestore mentors listener notice:', err)));

      // 3B. Firestore Collection: 'registered_mentors'
      unsubs.push(onSnapshot(collection(db, 'registered_mentors'), (snap) => {
        regMentorsFsList = snap.docs.map(d => ({ id: d.id, ...d.data() } as Mentor));
        syncMentorsMultiSource();
      }, () => {}));

      // 3C. Firestore Collection: 'senior_mentors'
      unsubs.push(onSnapshot(collection(db, 'senior_mentors'), (snap) => {
        seniorMentorsFsList = snap.docs.map(d => ({ id: d.id, ...d.data() } as Mentor));
        syncMentorsMultiSource();
      }, () => {}));

      // 3D. Realtime Database (RTDB): 'registeredMentors' (Direct match to Android observeAllSeniorMentors)
      try {
        const mentorsRtdbRef = ref(rtdb, 'registeredMentors');
        const unsubRtdbMentors = onValue(mentorsRtdbRef, (snap) => {
          try {
            const val = snap.val();
            if (!val) {
              rtdbMentorsList = [];
            } else if (Array.isArray(val)) {
              rtdbMentorsList = val.filter(Boolean).map((item, idx) => ({
                id: item.id || ('rtdb-' + idx),
                name: item.name || '',
                branch: item.branch || '',
                college: item.college || '',
                currentYear: item.currentYear || '',
                kcetRank: item.kcetRank || '',
                rating: Number(item.rating) || 5.0,
                bio: item.bio || '',
                email: item.email || '',
                instagram: item.instagram || '',
                photoUrl: item.photoUrl || ''
              }));
            } else if (typeof val === 'object') {
              rtdbMentorsList = Object.entries(val).map(([k, item]: [string, any]) => ({
                id: item?.id || k,
                name: item?.name || k.replace(/_/g, ' '),
                branch: item?.branch || '',
                college: item?.college || '',
                currentYear: item?.currentYear || '',
                kcetRank: item?.kcetRank || '',
                rating: Number(item?.rating) || 5.0,
                bio: item?.bio || '',
                email: item?.email || '',
                instagram: item?.instagram || '',
                photoUrl: item?.photoUrl || ''
              }));
            }
            syncMentorsMultiSource();
          } catch (e) {
            console.warn('RTDB registeredMentors parse notice:', e);
          }
        }, (err) => console.warn('RTDB registeredMentors listener notice:', err));
        unsubs.push(() => unsubRtdbMentors());
      } catch (e) {
        console.warn('Could not attach RTDB /registeredMentors listener:', e);
      }

      // 4. Senior Chat Bookings (Firestore + Realtime Database)
      unsubs.push(onSnapshot(collection(db, 'senior_chat_bookings'), (snap) => {
        const list: SeniorChatBooking[] = [];
        snap.forEach(d => list.push({ bookingId: d.id, ...d.data() } as SeniorChatBooking));
        setBookings(list);
      }, () => {}));

      try {
        const bookingsRtdbRef = ref(rtdb, 'senior_chat_bookings');
        const unsubRtdbBookings = onValue(bookingsRtdbRef, (snap) => {
          try {
            const val = snap.val();
            if (val && typeof val === 'object') {
              const rtdbList: SeniorChatBooking[] = Object.entries(val).map(([k, item]: [string, any]) => ({
                bookingId: item?.bookingId || k,
                ...(typeof item === 'object' ? item : {})
              }));
              setBookings(prev => {
                if (prev.length === 0) return rtdbList;
                const map = new Map<string, SeniorChatBooking>();
                prev.forEach(b => map.set(b.bookingId, b));
                rtdbList.forEach(b => {
                  if (!map.has(b.bookingId)) {
                    map.set(b.bookingId, b);
                  }
                });
                return Array.from(map.values());
              });
            }
          } catch (e) {
            console.warn('RTDB senior_chat_bookings notice:', e);
          }
        }, () => {});
        unsubs.push(() => unsubRtdbBookings());
      } catch (e) {
        console.warn('Could not attach RTDB /senior_chat_bookings listener:', e);
      }
      // 5. Resources
      unsubs.push(onSnapshot(collection(db, 'resources'), (snap) => {
        if (!snap.empty) {
          const list: Resource[] = [];
          snap.forEach(d => list.push({ id: d.id, ...d.data() } as Resource));
          setResources(list);
        }
      }, () => {}));
      // 6. Important Dates
      unsubs.push(onSnapshot(collection(db, 'important_dates'), (snap) => {
        if (!snap.empty) {
          const list: ImportantDate[] = [];
          snap.forEach(d => list.push({ id: d.id, ...d.data() } as ImportantDate));
          setDates(list);
        }
      }, () => {}));
      // 7. Rank vs Marks + Previous Year Cutoff Documents (3 Round Slots)
      unsubs.push(onSnapshot(collection(db, 'rank_vs_marks'), (snap) => {
        const tierList: RankVsMarksTier[] = [];
        const roundList: CutoffRoundDocument[] = [];
        snap.forEach(d => {
          const data = d.data() as any;
          const docType = String(data?.docType || '');
          if (docType === 'CUTOFF_ROUND_META') {
            const rNum = Number(data?.roundNumber || 0);
            if (rNum >= 1 && rNum <= 3) {
              const item: CutoffRoundDocument = {
                id: String(data?.id || d.id),
                roundNumber: rNum,
                roundTitle: String(data?.roundTitle || `Round ${rNum} Cutoff`),
                year: String(data?.year || '2025'),
                fileName: String(data?.fileName || ''),
                fileExtension: String(data?.fileExtension || ''),
                mimeType: String(data?.mimeType || ''),
                fileSizeBytes: Number(data?.fileSizeBytes || 0),
                fileSizeLabel: String(data?.fileSizeLabel || ''),
                description: String(data?.description || ''),
                externalUrl: String(data?.externalUrl || ''),
                inlineBase64: String(data?.inlineBase64 || ''),
                chunkCount: Number(data?.chunkCount || 0),
                updatedAt: Number(data?.updatedAt || 0),
                uploadedBy: String(data?.uploadedBy || ''),
              };
              const isEmpty =
                !item.fileName.trim() &&
                !item.externalUrl.trim() &&
                !item.inlineBase64.trim() &&
                item.chunkCount <= 0;
              if (!isEmpty) {
                roundList.push(item);
              }
            }
          } else if (
            !d.id.startsWith('cutoff_round_') &&
            docType !== 'CUTOFF_ROUND_CHUNK'
          ) {
            tierList.push({ id: d.id, ...data } as RankVsMarksTier);
          }
        });
        roundList.sort((a, b) => a.roundNumber - b.roundNumber);
        setCutoffRounds(roundList);
        if (tierList.length > 0) {
          setRankTiers(tierList);
        }
      }, () => {}));
      // 8. Announcements
      unsubs.push(onSnapshot(collection(db, 'announcements'), (snap) => {
        if (!snap.empty) {
          const list: Announcement[] = [];
          snap.forEach(d => list.push({ id: d.id, ...d.data() } as Announcement));
          setAnnouncements(list);
        }
      }, () => {}));
      // 9. Notifications
      unsubs.push(onSnapshot(collection(db, 'notifications'), (snap) => {
        if (!snap.empty) {
          const list: Notification[] = [];
          snap.forEach(d => list.push({ id: d.id, ...d.data() } as Notification));
          setNotifications(list);
        }
      }, () => {}));

      // 10. ⚔️ 1 vs 1 Challenges (Realtime Firestore onSnapshot on 'challenges' - 100% Real Android App Parity)
      const parseChallengeDoc = (d: any): OneVsOneChallenge => {
        const data = d.data();
        const id = d.id;
        const cAt = typeof data.createdAt === 'number' 
          ? data.createdAt 
          : (data.createdAt?.toMillis ? data.createdAt.toMillis() : (typeof data.timestamp === 'number' ? data.timestamp : (data.timestamp?.toMillis ? data.timestamp.toMillis() : Date.now())));

        const user1Id = data.challengerId || data.user1Id || '';
        const user2Id = data.challengedId || data.user2Id || '';
        const user1Name = data.challengerName || data.user1Name || data.challengerId || 'Student 1';
        const user2Name = data.challengedName || data.user2Name || data.challengedId || 'Student 2';
        const user1Avatar = data.challengerPhoto || data.user1Avatar;
        const user2Avatar = data.challengedPhoto || data.user2Avatar;

        const rawStatus = (data.status || 'WAITING').toUpperCase();
        
        const scoreUser1 = data.challengerScore !== null && data.challengerScore !== undefined 
          ? Number(data.challengerScore) 
          : (data.scoreUser1 !== undefined ? Number(data.scoreUser1) : 0);
        const scoreUser2 = data.challengedScore !== null && data.challengedScore !== undefined 
          ? Number(data.challengedScore) 
          : (data.scoreUser2 !== undefined ? Number(data.scoreUser2) : 0);

        const isXp = data.challengeType === 'XP' || data.xpChallenge === true || (data.entryXP && data.entryXP > 0) || data.type === 'XP_WAGER';
        const wagerXp = data.entryXP || data.wagerXp || (isXp ? 200 : 0);

        const winnerId = data.winnerId || null;
        let winnerName = data.winnerName;
        if (!winnerName && winnerId) {
          if (winnerId === user1Id) winnerName = user1Name;
          else if (winnerId === user2Id) winnerName = user2Name;
        }

        const timerString = data.timerString || '00:00:00';

        const createdAtFormatted = data.createdAtFormatted || new Date(cAt).toLocaleString('en-IN', {
          day: '2-digit', month: 'short', year: 'numeric',
          hour: '2-digit', minute: '2-digit', hour12: true
        });

        const subjectStr = data.subject || (data.questionSetId ? ('PCM Set ' + String(data.questionSetId).replace('set_', '').toUpperCase()) : 'Physics • Chemistry • Math PCM');

        return {
          challengeId: id,
          user1Id,
          user2Id,
          user1Name,
          user2Name,
          user1Avatar,
          user2Avatar,
          subject: subjectStr,
          status: rawStatus as any,
          type: (isXp ? 'XP_WAGER' : 'FRIENDLY') as any,
          wagerXp,
          entryXP: data.entryXP,
          prizeXP: data.prizeXP,
          timerString,
          timerSeconds: data.timerSeconds || 0,
          scoreUser1,
          scoreUser2,
          winnerId,
          winnerName,
          loserId: data.loserId,
          timestamp: cAt,
          createdAt: cAt,
          createdAtFormatted,
          questionSetId: data.questionSetId,
          questionIds: data.questionIds,
          paused: Boolean(data.paused),
          draw: Boolean(data.draw),
          terminationReason: data.terminationReason,
          notes: data.notes
        };
      };

      let realAndroidChallenges: OneVsOneChallenge[] = [];
      let legacyChallenges: OneVsOneChallenge[] = [];

      const syncAllChallenges = () => {
        const map = new Map<string, OneVsOneChallenge>();
        legacyChallenges.forEach(c => map.set(c.challengeId, c));
        // Real Android 'challenges' collection is authoritative
        realAndroidChallenges.forEach(c => map.set(c.challengeId, c));

        const list = Array.from(map.values());
        list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setChallenges(list);
      };

      // Listen directly to Android's primary 'challenges' collection in real-time!
      unsubs.push(onSnapshot(collection(db, 'challenges'), (snap) => {
        realAndroidChallenges = snap.docs.map(d => parseChallengeDoc(d));
        syncAllChallenges();
      }, (err) => console.warn('Firestore challenges listener notice:', err)));

      // Listen also to 'one_vs_one_challenges' if any doc exists
      unsubs.push(onSnapshot(collection(db, 'one_vs_one_challenges'), (snap) => {
        legacyChallenges = snap.docs.map(d => parseChallengeDoc(d));
        syncAllChallenges();
      }, (err) => console.warn('Firestore one_vs_one_challenges listener notice:', err)));

      // Realtime Database listener for chatConfig/price, chatConfig/challengeSettings & challengeConfig/timer
      try {
        const priceRef = ref(rtdb, 'chatConfig/price');
        const unsubPrice = onValue(priceRef, (snap) => {
          const p = snap.val();
          if (p !== null && p !== undefined) {
            setChallengeSettings(prev => ({ ...prev, liveChallengeEntryFee: Number(p) || prev.liveChallengeEntryFee }));
          }
        }, () => {});
        unsubs.push(() => unsubPrice());

        // Unified Android Reactive Config Path: chatConfig/challengeSettings
        const challengeSettingsRef = ref(rtdb, 'chatConfig/challengeSettings');
        const unsubChallengeSettings = onValue(challengeSettingsRef, (snap) => {
          const val = snap.val();
          if (val && typeof val === 'object') {
            setChallengeSettings(prev => ({
              ...prev,
              liveChallengeEntryFee: val.price !== undefined ? Number(val.price) : prev.liveChallengeEntryFee,
              durationSeconds: val.durationSeconds !== undefined ? Number(val.durationSeconds) : prev.durationSeconds,
              physicsEnabled: val.enabledSubjects?.PHYSICS !== undefined ? val.enabledSubjects.PHYSICS : prev.physicsEnabled,
              chemistryEnabled: val.enabledSubjects?.CHEMISTRY !== undefined ? val.enabledSubjects.CHEMISTRY : prev.chemistryEnabled,
              mathEnabled: val.enabledSubjects?.MATH !== undefined ? val.enabledSubjects.MATH : prev.mathEnabled,
              pcmEnabled: val.enabledSubjects?.PCM !== undefined ? val.enabledSubjects.PCM : prev.pcmEnabled,
            }));
          }
        }, () => {});
        unsubs.push(() => unsubChallengeSettings());

        const timerRef = ref(rtdb, 'challengeConfig/timer');
        const unsubTimer = onValue(timerRef, (snap) => {
          const t = snap.val();
          if (t && typeof t === 'object') {
            setChallengeSettings(prev => ({
              ...prev,
              durationHours: t.hours !== undefined ? Number(t.hours) : prev.durationHours,
              durationMinutes: t.minutes !== undefined ? Number(t.minutes) : prev.durationMinutes
            }));
          }
        }, () => {});
        unsubs.push(() => unsubTimer());

        // Dual real-time listener for question sets (challenge_question_sets + challengeQuestionSets)
        const setsA = new Map<string, any>();
        const setsB = new Map<string, any>();

        const syncQuestionSets = () => {
          const remoteMap = new Map<string, any>();
          setsB.forEach((val, key) => remoteMap.set(key, val));
          setsA.forEach((val, key) => remoteMap.set(key, val));

          const merged: ChallengeQuestionSet[] = INITIAL_QUESTION_SETS.map((init, idx) => {
            const underscoreKey = 'set_' + String(idx + 1).padStart(2, '0');
            const hyphenKey = 'set-' + String(idx + 1).padStart(2, '0');
            const remote = remoteMap.get(init.id) 
              || remoteMap.get(underscoreKey) 
              || remoteMap.get(hyphenKey);

            if (!remote) return init;
            const qCount = Array.isArray(remote.questions) ? remote.questions.length : (remote.questionCount ?? init.questionCount);
            return {
              ...init,
              ...remote,
              id: remote.setId || init.id,
              setId: remote.setId || init.id,
              name: remote.name || init.name || ('KCET PCM Challenge Set ' + String(idx + 1).padStart(2, '0')),
              description: remote.description || init.description,
              questionCount: qCount,
              subjects: remote.subjects || init.subjects,
              isActive: remote.isActive !== undefined ? Boolean(remote.isActive) : init.isActive,
              questions: remote.questions || []
            };
          });

          merged.sort((a, b) => a.id.localeCompare(b.id));
          setQuestionSets(merged);
        };

        // Listen to Android primary collection: challenge_question_sets
        unsubs.push(onSnapshot(collection(db, 'challenge_question_sets'), (snap) => {
          setsA.clear();
          snap.forEach(d => setsA.set(d.id, d.data()));
          syncQuestionSets();
        }, () => {}));

        // Listen also to challengeQuestionSets
        unsubs.push(onSnapshot(collection(db, 'challengeQuestionSets'), (snap) => {
          setsB.clear();
          snap.forEach(d => setsB.set(d.id, d.data()));
          syncQuestionSets();
        }, () => {}));
      } catch (e) {
        console.warn('Challenge listeners notice:', e);
      }
      // 10. Users / Students — Exact 1-to-1 mirror of Android's
      // FirebaseService.observeAllUserProfiles() + MainViewModel.allStudents
      {
        let rawUsers:       RawStudent[] = [];
        let rawAccounts:    RawStudent[] = [];
        let rawLeaderboard: RawStudent[] = [];
        let rawTestStudents: RawStudent[] = [];
        let rawReceiptStudents: RawStudent[] = [];
        let premiumSet:     Set<string> = new Set();

        const getLocalDeletedSet = (): Set<string> => {
          const s = new Set<string>();
          try {
            const raw = localStorage.getItem('kcet_admin_deleted_students');
            if (raw) {
              const arr = JSON.parse(raw);
              if (Array.isArray(arr)) {
                arr.forEach(item => {
                  const str = String(item).trim();
                  if (str) {
                    s.add(str);
                    s.add(str.toLowerCase());
                  }
                });
              }
            }
          } catch (e) {}
          return s;
        };

        let deletedSet: Set<string> = getLocalDeletedSet();

        // Strict filter to exclude artificial/fake mock students
        const isMockStudent = (s: RawStudent): boolean => {
          const uid = (s.uid || s.docId || '').trim().toLowerCase();
          const email = (s.email || s.userEmail || s.authEmail || '').trim().toLowerCase();
          if (uid.startsWith('mock_std_') || uid.startsWith('kcet_std_') || uid.startsWith('usr-10') || uid.startsWith('test_') || uid.startsWith('receipt_')) return true;
          if (uid === '6md5um2f151621') return true;
          if (email.endsWith('@kcet.local') || email.includes('.mock@') || email === 'jjj@kcetgenz.com' || email === 'student@kcetgenz.com') return true;
          // Must have a real registered email address (containing '@') or phone number
          if (!email || !email.includes('@')) {
            if (!s.phone && !s.phoneNumber) return true;
          }
          return false;
        };

        const mergeAndEmit = () => {
          // Only real registered students from live Firebase sources — NO test/receipt synthesis, NO fake mock data
          const combined: RawStudent[] = [
            ...rawUsers.filter(s => !isMockStudent(s)),
            ...rawAccounts.filter(s => !isMockStudent(s)),
            ...rawLeaderboard.filter(s => !isMockStudent(s) && (s.email || '').includes('@')),
          ];
          let unique: User[] = deduplicateStudentProfiles(combined, deletedSet, premiumSet);
          unique = unique.filter(s => !isMockStudent(s));

          // Apply any pending admin overrides so the UI reflects edits instantly.
          // The override is cleared once Firestore confirms the write via onSnapshot.
          if (pendingStudentOverrides.current.size > 0) {
            unique = unique.map(s => {
              const override = pendingStudentOverrides.current.get(s.uid);
              if (!override) return s;
              // Once Firestore data matches the override, clear it
              const overrideKeys = Object.keys(override) as (keyof User)[];
              const firestoreHasUpdate = overrideKeys.every(k =>
                k === 'lastUpdatedMillis' || (s as any)[k] === (override as any)[k]
              );
              if (firestoreHasUpdate) {
                pendingStudentOverrides.current.delete(s.uid);
              }
              return { ...s, ...override };
            });
          }

          setStudents(unique);
          try {
            localStorage.setItem('kcet_admin_cached_students', JSON.stringify(unique));
          } catch (e) {}
        };

        // 10a. /users collection
        unsubs.push(onSnapshot(collection(db, 'users'), (snap) => {
          rawUsers = snap.docs.map(d => ({ docId: d.id, ...(d.data() as any) }));
          mergeAndEmit();
        }, (err) => { console.warn('users onSnapshot:', err); }));

        // 10b. /user_accounts (sanitized-email-keyed docs written by Android)
        unsubs.push(onSnapshot(collection(db, 'user_accounts'), (snap) => {
          rawAccounts = snap.docs.map(d => ({ docId: d.id, ...(d.data() as any) }));
          mergeAndEmit();
        }, () => {}));

        // 10c. /premium_students — registry ONLY (used as premiumSet lookup, NOT as raw student rows)
        unsubs.push(onSnapshot(collection(db, 'premium_students'), (snap) => {
          const nextPrem = new Set<string>();
          snap.docs.forEach(d => {
            const data = d.data() as any;
            const isPrem = data?.isPremium !== undefined ? Boolean(data.isPremium)
              : (data?.premium !== undefined ? Boolean(data.premium) : true);
            if (isPrem) {
              nextPrem.add(d.id);
              nextPrem.add(d.id.toLowerCase());
              if (data.uid) { nextPrem.add(String(data.uid).trim()); nextPrem.add(String(data.uid).trim().toLowerCase()); }
              if (data.email) {
                const em = String(data.email).trim().toLowerCase();
                nextPrem.add(em);
                nextPrem.add(toSafeKey(em));
              }
              if (data.studentId) {
                const sid = String(data.studentId).trim();
                nextPrem.add(sid);
                nextPrem.add(sid.toLowerCase());
              }
            }
          });
          premiumSet = nextPrem;
          mergeAndEmit();
        }, () => {}));

        // 10d. /leaderboard — include ranked students (excluding mentors/admins), matching MainViewModel.kt
        unsubs.push(onSnapshot(collection(db, 'leaderboard'), (snap) => {
          rawLeaderboard = snap.docs
            .map(d => ({ docId: d.id, ...(d.data() as any) }))
            .filter(d => {
              const nm = String(d.name || '').trim().toLowerCase();
              return nm.length > 0 && !nm.includes('mentor') && !nm.includes('admin');
            })
            .map(d => ({
              uid: d.uid || d.docId,
              docId: d.docId,
              name: d.name,
              email: d.email || '',
              kcetTargetRank: d.kcetTargetRank || 'Under 1000',
              isPremium: false,
              registrationDate: '2026',
            }));
          mergeAndEmit();
        }, () => {}));

        // 10e. /deleted_students — reactive filter + state sync
        unsubs.push(onSnapshot(collection(db, 'deleted_students'), (snap) => {
          const fromFirestore = snap.docs.flatMap(d => {
            const data = d.data() as any;
            const entries = [d.id.trim(), d.id.trim().toLowerCase()];
            if (data.uid)   { entries.push((data.uid   as string).trim()); entries.push((data.uid   as string).trim().toLowerCase()); }
            if (data.email) { entries.push((data.email as string).trim().toLowerCase()); entries.push(toSafeKey(data.email)); }
            return entries;
          });
          const mergedDeleted = getLocalDeletedSet();
          fromFirestore.forEach(e => mergedDeleted.add(e));
          deletedSet = mergedDeleted;
          try {
            localStorage.setItem('kcet_admin_deleted_students', JSON.stringify(Array.from(deletedSet)));
          } catch (e) {}
          setDeletedStudents(snap.docs.map(d => d.data() as DeletedStudent));
          mergeAndEmit();
        }, () => {}));

        // 11. Test Results (also feeds rawTestStudents to match MainViewModel.kt)
        unsubs.push(onSnapshot(collection(db, 'test_results'), (snap) => {
          if (!snap.empty) {
            const list: StudentTestResult[] = snap.docs.map(d => {
              const data = d.data();
              // Normalize Android field names → web field names so the filter
              // and display logic works regardless of which platform wrote the doc.
              return {
                id: d.id,
                // Identity — prefer Android fields, fall back to web fields
                studentUid:   data.userId      || data.studentUid   || '',
                studentName:  data.userName    || data.studentName  || '',
                studentEmail: (data.userEmail  || data.studentEmail || '').toLowerCase(),
                studentId:    data.studentId   || '',
                // Test metadata
                testSetId:    data.attemptId   || data.testSetId    || d.id,
                testTitle:    data.testName    || data.testTitle    || 'Unnamed Test',
                // Scores
                score:        Number(data.score        || 0),
                maxScore:     Number(data.totalQuestions || data.maxScore || 0),
                correctCount: Number(data.correctCount || 0),
                wrongCount:   Number(data.wrongCount   || 0),
                unansweredCount: Number(data.unansweredCount ?? 0),
                percentage:   Number(data.percentage   || 0),
                timeTakenSeconds: Number(data.timeTakenSeconds || 0),
                // Timestamp — convert epoch ms to readable date string
                timestamp:    data.timestamp || 0,
                attemptDate:  data.attemptDate || (
                  data.timestamp
                    ? new Date(data.timestamp).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                    : ''
                ),
                // Keep raw Android fields too (for reference)
                userId:    data.userId,
                userName:  data.userName,
                userEmail: data.userEmail,
                testName:  data.testName,
                totalQuestions: data.totalQuestions,
                attemptId: data.attemptId,
              } as StudentTestResult;
            });
            // Sort newest first
            list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            setStudentTestResults(list);

            rawTestStudents = list
              .filter(t => (t.studentName || '').trim().length > 0 && t.studentName !== 'Guest')
              .map(t => ({
                uid: (t.studentUid || '').trim() || `test_${t.id}`,
                name: t.studentName,
                email: t.studentEmail || '',
                studentId: t.studentId || '',
                isPremium: false,
                registrationDate: '2026',
              }));
            mergeAndEmit();
          }
        }, () => {}));

        // 13. Payment Receipts (also feeds rawReceiptStudents to match MainViewModel.kt)
        // Note: 12. Helplines stays right below
        unsubs.push(onSnapshot(collection(db, 'payment_receipts'), (snap) => {
          if (!snap.empty) {
            const list: PaymentReceipt[] = [];
            snap.forEach(d => list.push({ receiptId: d.id, ...d.data() } as PaymentReceipt));
            setReceipts(list);

            rawReceiptStudents = list
              .filter(r => (r.userName || '').trim().length > 0)
              .map(r => ({
                uid: (r.userId || '').trim() || `receipt_${r.receiptId}`,
                name: r.userName,
                email: (r.userEmail || r.userPhone || '').trim(),
                isPremium: r.status === 'VERIFIED',
                registrationDate: '2026',
              }));
            mergeAndEmit();
          }
        }, () => {}));
      }
      // 12. Helplines
      unsubs.push(onSnapshot(collection(db, 'helplines'), (snap) => {
        if (!snap.empty) {
          const list: Helpline[] = [];
          snap.forEach(d => list.push({ id: d.id, ...d.data() } as Helpline));
          setHelplines(list);
        }
      }, () => {}));
      // 14. Colleges (Exact match with Android observeColleges aliases)
      unsubs.push(onSnapshot(collection(db, 'colleges'), (snap) => {
        const list: College[] = [];
        snap.forEach(d => {
          const v = d.data() as any;
          const name = String(v?.name || v?.collegeName || v?.college_name || '').trim();
          if (!name) return;
          list.push({
            id: String(v?.id || d.id),
            name,
            code: String(v?.code || v?.collegeCode || v?.college_code || ''),
            district: String(v?.district || v?.place || v?.city || ''),
            collegeType: String(v?.collegeType || v?.college_type || v?.type || 'Private') as any,
            imageResUrl: String(v?.imageResUrl || v?.image_url || v?.image || v?.banner || ''),
            logoResUrl: String(v?.logoResUrl || v?.logo_url || v?.logo || ''),
            naacGrade: String(v?.naacGrade || v?.naac_grade || v?.naac || 'A') as any,
            nirfRank: Number(v?.nirfRank ?? v?.nirf_rank ?? 0) || 0,
            tuitionFeePerYear: Number(v?.tuitionFeePerYear ?? v?.tuition_fee ?? 0) || 0,
            hostelFeePerYear: Number(v?.hostelFeePerYear ?? v?.hostel_fee ?? 0) || 0,
            highestPackageLpa: Number(v?.highestPackageLpa ?? v?.highest_package ?? 0) || 0,
            avgPackageLpa: Number(v?.avgPackageLpa ?? v?.avg_package ?? 0) || 0,
            placementPercentage: Number(v?.placementPercentage ?? v?.placement_percentage ?? 0) || 0,
            topRecruiters: Array.isArray(v?.topRecruiters) ? v.topRecruiters.map(String) : [],
            studentRating: Number(v?.studentRating ?? v?.rating ?? 0) || 0,
            hasHostel: v?.hasHostel === true || v?.hasHostel === 'true',
            websiteUrl: String(v?.websiteUrl || v?.website_url || v?.website || ''),
            mapLocationQuery: String(v?.mapLocationQuery || v?.map_location_query || v?.mapLocation || v?.location || ''),
            distanceKmFromBlr: Number(v?.distanceKmFromBlr ?? v?.distance ?? 0) || 0,
            brochureUrl: String(v?.brochureUrl || v?.brochure_url || v?.brochure || ''),
            cutoffRank: Number(v?.cutoffRank ?? v?.cutoff_rank ?? v?.cutoff ?? v?.gmCutoff ?? v?.gm_cutoff ?? v?.gmRank ?? v?.rank ?? 0) || 0,
            categoryCutoffs: v?.categoryCutoffs && typeof v.categoryCutoffs === 'object' ? v.categoryCutoffs : undefined,
          });
        });
        setColleges(list);
      }, () => {}));

      // 14b. College Recommendation Control Config (admin_config/college_recommendation_control)
      unsubs.push(onSnapshot(doc(db, 'admin_config', 'college_recommendation_control'), (snap) => {
        if (!snap.exists()) {
          setCollegeRecControl(DEFAULT_COLLEGE_REC_CONTROL);
          return;
        }
        const v = snap.data() as any;
        setCollegeRecControl({
          ...DEFAULT_COLLEGE_REC_CONTROL,
          ...v,
          rankRanges: Array.isArray(v?.rankRanges) ? v.rankRanges : [],
          categories: Array.isArray(v?.categories) ? v.categories : [],
          districts: Array.isArray(v?.districts) ? v.districts : [],
          collegeTypes: Array.isArray(v?.collegeTypes) ? v.collegeTypes : [],
          branches: Array.isArray(v?.branches) ? v.branches : [],
          customButtons: Array.isArray(v?.customButtons) ? v.customButtons : [],
          updatedAtMillis: Number(v?.updatedAtMillis || 0),
        });
      }, () => {}));
      // 15. Branch Cutoffs (Exact match with Android /branch_cutoffs schema)
      unsubs.push(onSnapshot(collection(db, 'branch_cutoffs'), (snap) => {
        const list: BranchCutoff[] = [];
        snap.forEach(d => {
          const data = d.data() as any;
          const rawMap = data.categoryCutoffs || data.category_cutoffs;
          const categoryCutoffsMap: Record<string, number> = {
            GM: Number(rawMap?.GM ?? data.GM ?? data.gm ?? 1200),
            '2A': Number(rawMap?.['2A'] ?? data['2A'] ?? data.cat2A ?? 2100),
            '2B': Number(rawMap?.['2B'] ?? data['2B'] ?? data.cat2B ?? 2300),
            '3A': Number(rawMap?.['3A'] ?? data['3A'] ?? data.cat3A ?? 1400),
            '3B': Number(rawMap?.['3B'] ?? data['3B'] ?? data.cat3B ?? 1500),
            SC: Number(rawMap?.SC ?? data.SC ?? data.sc ?? 12000),
            ST: Number(rawMap?.ST ?? data.ST ?? data.st ?? 18000)
          };

          const rawCollegeId = data.collegeId || data.college_id || (d.id.includes('_') ? d.id.split('_')[0] : '');
          const rawBranchCode = (data.branchCode || data.branch_code || (d.id.includes('_') ? d.id.split('_')[1] : 'CSE')).toUpperCase().trim();

          list.push({
            id: d.id,
            collegeId: rawCollegeId,
            branchCode: rawBranchCode,
            branchName: data.branchName || data.branch_name || rawBranchCode,
            categoryCutoffs: categoryCutoffsMap
          });
        });

        if (list.length > 0) {
          setCutoffs(list);
          try { localStorage.setItem('kcet_admin_cutoffs', JSON.stringify(list)); } catch (e) {}
        }
      }, (error) => {
        console.warn('Firestore onSnapshot branch_cutoffs notice:', error);
      }));
      // 16. Engineering Branches & Branch Explorer College Entries (/engineering_branches)
      unsubs.push(onSnapshot(collection(db, 'engineering_branches'), (snap) => {
        const branchList: EngineeringBranch[] = [];
        const entryList: BranchExplorerCollegeEntry[] = [];
        snap.forEach(d => {
          const v = d.data() as any;
          const entryType = String(v?.entryType || '');
          if (entryType === 'COLLEGE_ENTRY') {
            const collegeName = String(v?.collegeName || '').trim();
            const branchCode = String(v?.branchCode || '').toUpperCase().trim();
            if (!collegeName || !branchCode) return;
            const rawCutoffs = v?.categoryCutoffs && typeof v.categoryCutoffs === 'object' ? v.categoryCutoffs : {};
            const cleanCutoffs: Record<string, number> = {};
            Object.entries(rawCutoffs).forEach(([k, val]) => {
              const num = Number(val);
              if (num > 0) cleanCutoffs[k.toUpperCase().trim()] = num;
            });
            entryList.push({
              id: String(v?.id || d.id),
              branchCode,
              branchName: String(v?.branchName || branchCode),
              collegeName,
              collegeCode: String(v?.collegeCode || ''),
              district: String(v?.district || ''),
              collegeType: String(v?.collegeType || ''),
              naacGrade: String(v?.naacGrade || ''),
              nirfRank: Number(v?.nirfRank || 0) || 0,
              tuitionFeePerYear: Number(v?.tuitionFeePerYear || 0) || 0,
              hostelFeePerYear: Number(v?.hostelFeePerYear || 0) || 0,
              avgPackageLpa: Number(v?.avgPackageLpa || 0) || 0,
              highestPackageLpa: Number(v?.highestPackageLpa || 0) || 0,
              placementPercentage: Number(v?.placementPercentage || 0) || 0,
              imageResUrl: String(v?.imageResUrl || ''),
              logoResUrl: String(v?.logoResUrl || ''),
              websiteUrl: String(v?.websiteUrl || ''),
              mapLocationQuery: String(v?.mapLocationQuery || ''),
              brochureUrl: String(v?.brochureUrl || ''),
              overview: String(v?.overview || ''),
              admissionNote: String(v?.admissionNote || ''),
              categoryCutoffs: cleanCutoffs,
              updatedAtMillis: Number(v?.updatedAtMillis || 0) || 0,
            });
          } else {
            const rawCode = String(v?.branchCode || '').toUpperCase().trim();
            const rawName = String(v?.branchName || '').trim();
            if (!rawCode && !rawName) return;
            branchList.push({
              id: String(v?.id || d.id),
              branchCode: rawCode || rawName.slice(0, 4).toUpperCase(),
              branchName: rawName || rawCode,
              iconEmoji: String(v?.iconEmoji || '💻') || '💻',
              category: String(v?.category || '') as any,
              overview: String(v?.overview || ''),
              futureDemandLevel: String(v?.futureDemandLevel || ''),
              futureScope: String(v?.futureScope || ''),
              careerOpportunities: Array.isArray(v?.careerOpportunities) ? v.careerOpportunities.map(String) : [],
              higherStudiesOptions: Array.isArray(v?.higherStudiesOptions) ? v.higherStudiesOptions.map(String) : [],
              requiredSkills: Array.isArray(v?.requiredSkills) ? v.requiredSkills.map(String) : [],
              avgStartingSalaryLpa: Number(v?.avgStartingSalaryLpa || 0) || 0,
              topOfferingCollegesCount: Number(v?.topOfferingCollegesCount || 0) || 0,
              districtOrPlace: String(v?.districtOrPlace || ''),
            });
          }
        });
        branchList.sort((a, b) => a.branchName.toLowerCase().localeCompare(b.branchName.toLowerCase()));
        entryList.sort((a, b) => (a.categoryCutoffs?.GM || Number.MAX_SAFE_INTEGER) - (b.categoryCutoffs?.GM || Number.MAX_SAFE_INTEGER));
        setBranches(branchList);
        setBranchExplorerEntries(entryList);
      }, () => {}));

      // 16b. Branch Explorer Control Config (admin_config/branch_explorer_control)
      unsubs.push(onSnapshot(doc(db, 'admin_config', 'branch_explorer_control'), (snap) => {
        if (!snap.exists()) {
          setBranchExplorerControl(DEFAULT_BRANCH_EXPLORER_CONTROL);
          return;
        }
        const v = snap.data() as any;
        setBranchExplorerControl({
          ...DEFAULT_BRANCH_EXPLORER_CONTROL,
          ...v,
          categories: Array.isArray(v?.categories) ? v.categories : [],
          districts: Array.isArray(v?.districts) ? v.districts : [],
          collegeTypes: Array.isArray(v?.collegeTypes) ? v.collegeTypes : [],
          customButtons: Array.isArray(v?.customButtons) ? v.customButtons : [],
          updatedAtMillis: Number(v?.updatedAtMillis || 0),
        });
      }, () => {}));
      // Note: deleted_students is now handled inside the three-source student merge block (10c) above.
      // 17. Attack Control System (RTDB oneToOneChats/attack_system/*)
      try {
        unsubs.push(onValue(ref(rtdb, rtdbAttackPath('settings')), (snap) => {
          if (snap.exists() && snap.val()) {
            setAttackSettings({ ...DEFAULT_ATTACK_SETTINGS, ...(snap.val() as Partial<AttackChallengeSettings>) });
          } else {
            setAttackSettings(DEFAULT_ATTACK_SETTINGS);
          }
        }, () => {}));

        unsubs.push(onValue(ref(rtdb, rtdbAttackPath('challenges')), (snap) => {
          if (!snap.exists() || !snap.val()) { setAttackChallenges([]); return; }
          const raw = snap.val() as Record<string, any>;
          const list = Object.entries(raw)
            .filter(([, v]) => v && typeof v === 'object')
            .map(([id, v]) => ({ ...v, challengeId: v.challengeId || id } as AttackChallenge))
            .sort((a, b) => (b.createdAt || b.serverStartTimeMs || 0) - (a.createdAt || a.serverStartTimeMs || 0));
          setAttackChallenges(list);
        }, () => {}));

        unsubs.push(onValue(ref(rtdb, rtdbAttackPath('questionSets')), (snap) => {
          if (!snap.exists() || !snap.val()) { setAttackQuestionSets([]); return; }
          const raw = snap.val() as Record<string, any>;
          const list = Object.entries(raw)
            .filter(([, v]) => v && typeof v === 'object')
            .map(([id, v]) => ({
              ...v,
              setId: v.setId || id,
              questions: Array.isArray(v.questions) ? v.questions : Object.values(v.questions || {}),
            } as AttackQuestionSet))
            .sort((a, b) => (a.isBuiltIn === b.isBuiltIn ? (a.createdAtMs || 0) - (b.createdAtMs || 0) : a.isBuiltIn ? -1 : 1));
          setAttackQuestionSets(list);
        }, () => {}));

        unsubs.push(onValue(ref(rtdb, rtdbAttackPath('studentQuestionSets')), (snap) => {
          if (!snap.exists() || !snap.val()) { setStudentAttackSets([]); return; }
          const raw = snap.val() as Record<string, any>;
          const collected: StudentAttackQuestionSet[] = [];
          Object.entries(raw).forEach(([ownerKey, slots]) => {
            if (!slots || typeof slots !== 'object') return;
            Object.entries(slots).forEach(([slotKey, item]: [string, any]) => {
              if (!item || typeof item !== 'object') return;
              const slotNum = Number(item.slotNumber || slotKey.replace('slot_', '') || 1);
              collected.push({
                ...item,
                ownerKey: item.ownerKey || ownerKey,
                slotNumber: slotNum,
                setId: item.setId || `${ownerKey}_slot_${slotNum}`,
                questions: Array.isArray(item.questions) ? item.questions : Object.values(item.questions || {}),
              } as StudentAttackQuestionSet);
            });
          });
          collected.sort((a, b) => (b.submittedAtMs || b.updatedAtMs || 0) - (a.submittedAtMs || a.updatedAtMs || 0));
          setStudentAttackSets(collected);
        }, () => {}));

        unsubs.push(onValue(ref(rtdb, rtdbAttackPath('results')), (snap) => {
          if (!snap.exists() || !snap.val()) { setAttackResults([]); return; }
          const raw = snap.val() as Record<string, any>;
          const list = Object.values(raw)
            .filter((v) => v && typeof v === 'object')
            .sort((a: any, b: any) => (b.completedAtMs || 0) - (a.completedAtMs || 0)) as AttackChallengeResult[];
          setAttackResults(list);
        }, () => {}));

        unsubs.push(onValue(ref(rtdb, rtdbAttackPath('xpTransactions')), (snap) => {
          if (!snap.exists() || !snap.val()) { setAttackXpTransactions([]); return; }
          const raw = snap.val() as Record<string, any>;
          const list = Object.values(raw)
            .filter((v) => v && typeof v === 'object')
            .sort((a: any, b: any) => (b.processedAtMs || 0) - (a.processedAtMs || 0)) as AttackXpTransaction[];
          setAttackXpTransactions(list);
        }, () => {}));

        unsubs.push(onValue(ref(rtdb, rtdbAttackPath('warnings')), (snap) => {
          if (!snap.exists() || !snap.val()) { setAttackWarnings([]); return; }
          const raw = snap.val() as Record<string, any>;
          const list = Object.values(raw)
            .filter((v) => v && typeof v === 'object')
            .sort((a: any, b: any) => (b.createdAtMs || 0) - (a.createdAtMs || 0)) as AttackChallengeWarning[];
          setAttackWarnings(list);
        }, () => {}));

        unsubs.push(onValue(ref(rtdb, rtdbAttackPath('events')), (snap) => {
          if (!snap.exists() || !snap.val()) { setAttackEvents([]); return; }
          const raw = snap.val() as Record<string, any>;
          const list = Object.values(raw)
            .filter((v) => v && typeof v === 'object')
            .sort((a: any, b: any) => (b.createdAtMs || 0) - (a.createdAtMs || 0)) as AttackChallengeEvent[];
          setAttackEvents(list);
        }, () => {}));

        unsubs.push(onValue(ref(rtdb, rtdbAttackPath('audit')), (snap) => {
          if (!snap.exists() || !snap.val()) { setAttackAuditLogs([]); return; }
          const raw = snap.val() as Record<string, any>;
          const list = Object.values(raw)
            .filter((v) => v && typeof v === 'object')
            .sort((a: any, b: any) => (b.createdAtMs || 0) - (a.createdAtMs || 0)) as AttackAuditLog[];
          setAttackAuditLogs(list);
        }, () => {}));
      } catch (err) {
        console.warn('Attack Control RTDB listener error:', err);
      }

      // 18. Realtime Database /user_premium (Instant socket listener ~50ms)
      try {
        const premiumRef = ref(rtdb, 'user_premium');
        const unsubRtdb = onValue(premiumRef, (snapshot) => {
          if (snapshot.exists()) {
            const val = snapshot.val() as Record<string, boolean | string>;
            if (val && typeof val === 'object') {
              setStudents(prev => {
                let changed = false;
                const updated = prev.map(student => {
                  const sUid = (student.uid || '').replace(/[@.]/g, '_');
                  const sEmail = (student.email || '').replace(/[@.]/g, '_');
                  const sId = (student.studentId || '').replace(/[@.]/g, '_');

                  const rtdbRaw = val[sUid] ?? (sEmail ? val[sEmail] : undefined) ?? (sId ? val[sId] : undefined);
                  if (rtdbRaw !== undefined) {
                    const rtdbStatus = rtdbRaw === true || rtdbRaw === 'true';
                    if (student.isPremium !== rtdbStatus) {
                      changed = true;
                      return { ...student, isPremium: rtdbStatus };
                    }
                  }
                  return student;
                });
                return changed ? updated : prev;
              });
            }
          }
        }, (err) => {
          console.warn('RTDB user_premium onValue listener notice:', err);
        });
        unsubs.push(() => unsubRtdb());
      } catch (e) {
        console.warn('Could not attach RTDB /user_premium listener:', e);
      }

      // 19. Seed System Security Key If Missing
      const ensureSystemSecurityKeySeeded = async () => {
        try {
          const secDoc = await getDoc(doc(db, 'admin_config', 'security'));
          const existingSecKey = secDoc.exists() ? (secDoc.data()?.securityKey || secDoc.data()?.pin) : null;
          if (!secDoc.exists() || !existingSecKey) {
            const seedKey = DEFAULT_SYSTEM_SECURITY_KEY;
            const payload = {
              securityKey: seedKey,
              pin: seedKey,
              securityKeyUpdatedAtMillis: Date.now()
            };
            await setDoc(doc(db, 'admin_config', 'security'), payload, { merge: true });
            await rtdbUpdate(ref(rtdb, 'admin_config'), {
              securityKey: seedKey,
              pin: seedKey,
              securityKeyUpdatedAtMillis: Date.now()
            });
          }
        } catch (e) {
          console.warn('Notice seeding system security key:', e);
        }
      };
      ensureSystemSecurityKeySeeded();

      // 19b. Automatic background cleanup of legacy mock students from Firestore & RTDB
      const purgeLegacyMockStudents = async () => {
        try {
          const mockUids = [
            '6md5Um2f151621', '6md5um2f151621',
            'usr-101', 'usr-102', 'usr-103', 'usr-104', 'usr-105', 'usr-106',
            'kcet_std_001', 'kcet_std_002', 'kcet_std_003', 'kcet_std_004', 'kcet_std_005', 'kcet_std_006',
            'jjj@kcetgenz.com', 'student@kcetgenz.com', 'student_kcetgenz_com'
          ];
          for (let i = 1; i <= 25; i++) {
            mockUids.push(`mock_std_${String(i).padStart(2, '0')}`);
          }
          const cols = ['users', 'user_accounts', 'user_profiles', 'leaderboard', 'premium_students'];
          for (const mId of mockUids) {
            for (const col of cols) {
              deleteDoc(doc(db, col, mId)).catch(() => {});
            }
            try {
              rtdbSet(ref(rtdb, 'users/' + mId), null);
              rtdbSet(ref(rtdb, 'user_profiles/' + mId), null);
              rtdbSet(ref(rtdb, 'leaderboard/' + mId), null);
              rtdbSet(ref(rtdb, 'liveXP/' + mId), null);
            } catch (e) {}
          }
        } catch (e) {}
      };
      purgeLegacyMockStudents();

      // 20. Real-time Listener for Firestore admin_config/system_status
      try {
        unsubs.push(onSnapshot(doc(db, 'admin_config', 'system_status'), (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            const isShut = !!data?.isShutdown;
            setIsSystemShutdown(isShut);
            localStorage.setItem('kcet_admin_system_shutdown', String(isShut));
          }
        }, (err) => console.warn('Firestore system_status listener notice:', err)));
      } catch (e) {
        console.warn('Could not attach Firestore system_status listener:', e);
      }

      // 21. Real-time Listener for Firestore admin_config/security
      try {
        unsubs.push(onSnapshot(doc(db, 'admin_config', 'security'), (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            const secKey = (data?.securityKey || data?.security_key || data?.pin || data?.admin_pin || '').toString().trim();
            const pin = (data?.pin || data?.admin_pin || '').toString().trim();
            const updatedAt = Number(data?.securityKeyUpdatedAtMillis || data?.updatedAtMillis || 0);
            const fsSnapshot: RemoteSecurityKeySnapshot = { securityKey: secKey, pin, updatedAtMillis: updatedAt };
            const resolved = resolveEffectiveSecurityKey(fsSnapshot, null, null, 0);
            if (resolved) {
              setSystemSecurityKey(resolved);
              localStorage.setItem('kcet_admin_security_key', resolved);
            }
          }
        }, (err) => console.warn('Firestore security key listener notice:', err)));
      } catch (e) {
        console.warn('Could not attach Firestore security key listener:', e);
      }

      // 22. Real-time Listener for Firestore admin_config/leaderboard (Leaderboard Reset Sync)
      try {
        unsubs.push(onSnapshot(doc(db, 'admin_config', 'leaderboard'), (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            const ts = Number(data?.leaderboardResetAt || 0);
            if (ts > 0) {
              setLeaderboardResetAt(prev => {
                if (ts > prev) {
                  setStudents(stList => stList.map(s => {
                    const email = (s.email || '').trim().toLowerCase();
                    if (s.uid === 'admin_ullas' || s.uid === 'mentor_ullas_85' || email === 'ullassuvarna65@gmail.com' || email === 'ullassuvarna85@gmail.com') {
                      return s;
                    }
                    return { ...s, points: 0, xp: 0 };
                  }));
                  return ts;
                }
                return prev;
              });
            }
          }
        }, (err) => console.warn('Firestore leaderboard reset listener notice:', err)));
      } catch (e) {
        console.warn('Could not attach Firestore leaderboard reset listener:', e);
      }

      // 23. Real-time Listener for RTDB admin_config
      try {
        const adminConfigRef = ref(rtdb, 'admin_config');
        const unsubAdminConfig = onValue(adminConfigRef, (snap) => {
          if (snap.exists()) {
            const val = snap.val() as any;
            if (val && typeof val === 'object') {
              // System Shutdown
              const boolDirect = val.systemShutdown;
              const statusBool = val.systemStatus?.isShutdown;
              const effectiveBool = statusBool !== undefined ? !!statusBool : (boolDirect !== undefined ? !!boolDirect : undefined);
              if (effectiveBool !== undefined) {
                setIsSystemShutdown(effectiveBool);
                localStorage.setItem('kcet_admin_system_shutdown', String(effectiveBool));
              }
              // Security Key
              const rSecKey = (val.securityKey || val.pin || '').toString().trim();
              const rPin = (val.pin || '').toString().trim();
              const rUpdated = Number(val.securityKeyUpdatedAtMillis || 0);
              if (rSecKey) {
                const resolved = resolveEffectiveSecurityKey(null, rSecKey, rPin, rUpdated);
                if (resolved) {
                  setSystemSecurityKey(resolved);
                  localStorage.setItem('kcet_admin_security_key', resolved);
                }
              }
              // Leaderboard Reset
              const rResetAt = Number(val.leaderboardResetAt || 0);
              if (rResetAt > 0) {
                setLeaderboardResetAt(prev => {
                  if (rResetAt > prev) {
                    setStudents(stList => stList.map(s => {
                      const email = (s.email || '').trim().toLowerCase();
                      if (s.uid === 'admin_ullas' || s.uid === 'mentor_ullas_85' || email === 'ullassuvarna65@gmail.com' || email === 'ullassuvarna85@gmail.com') {
                        return s;
                      }
                      return { ...s, points: 0, xp: 0 };
                    }));
                    return rResetAt;
                  }
                  return prev;
                });
              }
            }
          }
        }, (err) => console.warn('RTDB admin_config listener notice:', err));
        unsubs.push(() => unsubAdminConfig());
      } catch (e) {
        console.warn('Could not attach RTDB admin_config listener:', e);
      }
      // 24. Real-time Listener for RTDB .info/serverTimeOffset
      try {
        const offsetRef = ref(rtdb, '.info/serverTimeOffset');
        const unsubOffset = onValue(offsetRef, (snap) => {
          const raw = snap.val();
          const offset = typeof raw === 'number' ? raw : (raw ? Number(raw) || 0 : 0);
          setServerTimeOffsetMs(offset);
          try { localStorage.setItem('kcet_admin_server_time_offset', String(offset)); } catch (e) {}
        }, (err) => console.warn('Notice RTDB serverTimeOffset listener:', err));
        unsubs.push(() => unsubOffset());
      } catch (e) {
        console.warn('Could not attach RTDB serverTimeOffset listener:', e);
      }

      // 25. Real-time Listeners for App-Wide Maintenance Mode (Firestore + RTDB)
      let currentFsMaint: MaintenanceConfig | null = null;
      let currentRtdbMaint: MaintenanceConfig | null = null;

      const syncAuthoritativeMaintenance = () => {
        const authoritative = resolveAuthoritativeMaintenanceConfig(currentFsMaint, currentRtdbMaint);
        if (authoritative) {
          setMaintenanceConfig(authoritative);
          try { localStorage.setItem('kcet_admin_maintenance_config', JSON.stringify(authoritative)); } catch (e) {}
        }
      };

      try {
        unsubs.push(onSnapshot(doc(db, 'admin_config', 'maintenance'), (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            currentFsMaint = {
              maintenanceEnabled: Boolean(data?.maintenanceEnabled),
              maintenanceStartTime: Number(data?.maintenanceStartTime || 0),
              maintenanceEndTime: Number(data?.maintenanceEndTime || 0),
              updatedAt: Number(data?.updatedAt || 0),
              updatedBy: String(data?.updatedBy || '')
            };
            syncAuthoritativeMaintenance();
          }
        }, (err) => console.warn('Firestore maintenance listener notice:', err)));
      } catch (e) {
        console.warn('Could not attach Firestore maintenance listener:', e);
      }

      try {
        const maintRtdbRef = ref(rtdb, 'admin_config/maintenance');
        const unsubMaintRtdb = onValue(maintRtdbRef, (snap) => {
          if (snap.exists()) {
            const val = snap.val() as any;
            if (val && typeof val === 'object') {
              currentRtdbMaint = {
                maintenanceEnabled: Boolean(val.maintenanceEnabled),
                maintenanceStartTime: Number(val.maintenanceStartTime || 0),
                maintenanceEndTime: Number(val.maintenanceEndTime || 0),
                updatedAt: Number(val.updatedAt || 0),
                updatedBy: String(val.updatedBy || '')
              };
              syncAuthoritativeMaintenance();
            }
          }
        }, (err) => console.warn('RTDB maintenance listener notice:', err));
        unsubs.push(() => unsubMaintRtdb());
      } catch (e) {
        console.warn('Could not attach RTDB maintenance listener:', e);
      }

      // 26. Student Connect Real-time Listeners (1:1 parity with Android FirebaseRealtimeService)
      try {
        // 26a. RTDB Controls: oneToOneChats/student_connect_global/controls
        const scControlsRef = ref(rtdb, `${STUDENT_CONNECT_ROOT}/controls`);
        unsubs.push(onValue(scControlsRef, (snap) => {
          if (!snap.exists()) {
            setStudentConnectControl(DEFAULT_STUDENT_CONNECT_CONTROL);
            return;
          }
          const v = snap.val() as any;
          setStudentConnectControl({
            isChatPaused: Boolean(v?.isChatPaused),
            pauseReason: String(v?.pauseReason || ''),
            pauseEndsAtMillis: Number(v?.pauseEndsAtMillis || 0),
            pausedBy: String(v?.pausedBy || ''),
            pausedByRole: String(v?.pausedByRole || ''),
            slowModeSeconds: Number(v?.slowModeSeconds || 0),
            pinnedNotice: String(v?.pinnedNotice || ''),
            updatedAtMillis: Number(v?.updatedAtMillis || 0),
          });
        }, (err) => console.warn('Student Connect controls listener notice:', err)));

        // 26b. RTDB Blocks: oneToOneChats/student_connect_global/blocks
        const scBlocksRef = ref(rtdb, `${STUDENT_CONNECT_ROOT}/blocks`);
        unsubs.push(onValue(scBlocksRef, (snap) => {
          if (!snap.exists()) {
            setStudentConnectBlocks([]);
            return;
          }
          const val = snap.val() as Record<string, any>;
          const list: StudentConnectBlock[] = Object.entries(val || {}).map(([key, b]) => ({
            blockKey: String(b?.blockKey || key),
            studentUid: String(b?.studentUid || ''),
            studentEmail: String(b?.studentEmail || ''),
            studentName: String(b?.studentName || 'Student'),
            reason: String(b?.reason || ''),
            isPermanent: Boolean(b?.isPermanent),
            durationMinutes: Number(b?.durationMinutes || 0),
            blockedAtMillis: Number(b?.blockedAtMillis || 0),
            blockedUntilMillis: Number(b?.blockedUntilMillis || 0),
            blockedBy: String(b?.blockedBy || ''),
            blockedByRole: String(b?.blockedByRole || 'ADMIN'),
          }));
          setStudentConnectBlocks(list);
        }, (err) => console.warn('Student Connect blocks listener notice:', err)));

        // 26c. Dual-Storage Messages Merge (Firestore student_connect_messages + RTDB .../messages)
        let fsMessagesMap = new Map<string, StudentConnectMessage>();
        let rtdbMessagesMap = new Map<string, StudentConnectMessage>();

        const emitMergedMessages = () => {
          const allIds = new Set<string>([
            ...Array.from(fsMessagesMap.keys()),
            ...Array.from(rtdbMessagesMap.keys()),
          ]);
          const merged: StudentConnectMessage[] = [];
          allIds.forEach((id) => {
            if (locallyDeletedStudentConnectIdsRef.current.has(id)) return;
            const fsMsg = fsMessagesMap.get(id);
            const rtMsg = rtdbMessagesMap.get(id);
            const base = fsMsg || rtMsg;
            if (!base) return;
            const deliveredSet = new Set<string>([
              ...(fsMsg?.deliveredTo || []),
              ...(rtMsg?.deliveredTo || []),
            ]);
            const readSet = new Set<string>([
              ...(fsMsg?.readBy || []),
              ...(rtMsg?.readBy || []),
            ]);
            merged.push({
              ...base,
              messageId: id,
              isPinned: Boolean(fsMsg?.isPinned || rtMsg?.isPinned),
              deliveredTo: Array.from(deliveredSet),
              readBy: Array.from(readSet),
              messageStatus: maxMessageStatus(fsMsg?.messageStatus, rtMsg?.messageStatus),
              timestamp: Number(fsMsg?.timestamp || rtMsg?.timestamp || 0),
            });
          });
          merged.sort((a, b) => (a.timestamp - b.timestamp) || a.messageId.localeCompare(b.messageId));
          setStudentConnectMessages(merged);
        };

        const parseMsgTimestamp = (val: any): number => {
          if (typeof val === 'number') return val;
          if (val && typeof val.toMillis === 'function') return val.toMillis();
          if (val && typeof val.seconds === 'number') return val.seconds * 1000;
          return Number(val || 0);
        };

        unsubs.push(onSnapshot(query(collection(db, FS_STUDENT_CONNECT_MESSAGES), orderBy('timestamp', 'asc')), (snap) => {
          const next = new Map<string, StudentConnectMessage>();
          snap.docs.forEach((d) => {
            const v = d.data() as any;
            const id = String(v?.messageId || d.id);
            next.set(id, {
              messageId: id,
              chatId: String(v?.chatId || 'student_connect_global'),
              senderId: String(v?.senderId || ''),
              senderEmail: String(v?.senderEmail || ''),
              senderName: String(v?.senderName || 'Student'),
              senderRole: String(v?.senderRole || 'STUDENT'),
              senderTargetRank: String(v?.senderTargetRank || ''),
              topicTag: String(v?.topicTag || 'General'),
              message: String(v?.message || ''),
              replyToMessageId: String(v?.replyToMessageId || ''),
              replyToSenderName: String(v?.replyToSenderName || ''),
              replyToPreview: String(v?.replyToPreview || ''),
              isPinned: Boolean(v?.isPinned),
              timestamp: parseMsgTimestamp(v?.timestamp),
              sentAt: parseMsgTimestamp(v?.sentAt || v?.timestamp),
              deliveredTo: normalizeRtdbStringList(v?.deliveredTo),
              readBy: normalizeRtdbStringList(v?.readBy),
              messageStatus: String(v?.messageStatus || 'SENT'),
            });
          });
          fsMessagesMap = next;
          emitMergedMessages();
        }, (err) => console.warn('Firestore student_connect_messages listener notice:', err)));

        const scMsgsRtdbRef = ref(rtdb, `${STUDENT_CONNECT_ROOT}/messages`);
        unsubs.push(onValue(scMsgsRtdbRef, (snap) => {
          const next = new Map<string, StudentConnectMessage>();
          if (snap.exists()) {
            const val = snap.val() as Record<string, any>;
            Object.entries(val || {}).forEach(([key, v]) => {
              if (!v || typeof v !== 'object') return;
              const id = String(v.messageId || key);
              next.set(id, {
                messageId: id,
                chatId: String(v.chatId || 'student_connect_global'),
                senderId: String(v.senderId || ''),
                senderEmail: String(v.senderEmail || ''),
                senderName: String(v.senderName || 'Student'),
                senderRole: String(v.senderRole || 'STUDENT'),
                senderTargetRank: String(v.senderTargetRank || ''),
                topicTag: String(v.topicTag || 'General'),
                message: String(v.message || ''),
                replyToMessageId: String(v.replyToMessageId || ''),
                replyToSenderName: String(v.replyToSenderName || ''),
                replyToPreview: String(v.replyToPreview || ''),
                isPinned: Boolean(v.isPinned),
                timestamp: Number(v.timestamp || 0),
                sentAt: Number(v.sentAt || v.timestamp || 0),
                deliveredTo: normalizeRtdbStringList(v.deliveredTo),
                readBy: normalizeRtdbStringList(v.readBy),
                messageStatus: String(v.messageStatus || 'SENT'),
              });
            });
          }
          rtdbMessagesMap = next;
          emitMergedMessages();
        }, (err) => console.warn('RTDB student_connect_global/messages listener notice:', err)));

        // 26d. Dual-Storage Members Merge (Firestore student_connect_members + RTDB .../members)
        let fsMembersMap = new Map<string, StudentConnectMember>();
        let rtdbMembersMap = new Map<string, StudentConnectMember>();
        const emitMergedMembers = () => {
          const merged = new Map<string, StudentConnectMember>();
          rtdbMembersMap.forEach((m, k) => merged.set(k, m));
          fsMembersMap.forEach((m, k) => merged.set(k, m));
          setStudentConnectMembers(Array.from(merged.values()));
        };

        unsubs.push(onSnapshot(collection(db, FS_STUDENT_CONNECT_MEMBERS), (snap) => {
          const next = new Map<string, StudentConnectMember>();
          snap.docs.forEach((d) => {
            const v = d.data() as any;
            const id = String(v?.memberId || v?.uid || d.id);
            next.set(id, {
              memberId: id,
              uid: String(v?.uid || d.id),
              email: String(v?.email || ''),
              name: String(v?.name || 'Student'),
              role: String(v?.role || 'STUDENT'),
              isActive: v?.isActive !== undefined ? Boolean(v.isActive) : true,
              joinedAt: Number(v?.joinedAt || 0),
              lastActiveAt: Number(v?.lastActiveAt || 0),
            });
          });
          fsMembersMap = next;
          emitMergedMembers();
        }, () => {}));

        unsubs.push(onValue(ref(rtdb, `${STUDENT_CONNECT_ROOT}/members`), (snap) => {
          const next = new Map<string, StudentConnectMember>();
          if (snap.exists()) {
            const val = snap.val() as Record<string, any>;
            Object.entries(val || {}).forEach(([key, v]) => {
              if (!v || typeof v !== 'object') return;
              const id = String(v.memberId || v.uid || key);
              next.set(id, {
                memberId: id,
                uid: String(v.uid || key),
                email: String(v.email || ''),
                name: String(v.name || 'Student'),
                role: String(v.role || 'STUDENT'),
                isActive: v.isActive !== undefined ? Boolean(v.isActive) : true,
                joinedAt: Number(v.joinedAt || 0),
                lastActiveAt: Number(v.lastActiveAt || 0),
              });
            });
          }
          rtdbMembersMap = next;
          emitMergedMembers();
        }, () => {}));

        // 26e. RTDB Online Presence & Typing Indicators
        const presenceQuery = rtdbQuery(ref(rtdb, 'presence'), orderByChild('online'), equalTo(true));
        unsubs.push(onValue(presenceQuery, (snap) => {
          const onlineSet = new Set<string>();
          if (snap.exists()) {
            const val = snap.val() as Record<string, any>;
            Object.entries(val || {}).forEach(([uid, v]) => {
              if (v && v.online === true) {
                onlineSet.add(uid);
              }
            });
          }
          setStudentConnectOnlineUids(onlineSet);
        }, () => {}));

        unsubs.push(onValue(ref(rtdb, `${STUDENT_CONNECT_ROOT}/typing`), (snap) => {
          if (!snap.exists()) {
            setStudentConnectTypingUsers([]);
            return;
          }
          const observedAtMs = Date.now() + serverTimeOffsetMs;
          const val = snap.val() as Record<string, any>;
          const list: StudentConnectTypingUser[] = Object.entries(val || {})
            .map(([key, v]) => ({
              uid: String(v?.uid || key),
              name: String(v?.name || 'Student'),
              role: String(v?.role || 'STUDENT'),
              isTyping: Boolean(v?.isTyping),
              lastTypingAt: Number(v?.lastTypingAt || 0),
              observedAtMs,
            }))
            .filter((t) => t.isTyping);
          setStudentConnectTypingUsers(list);
        }, () => {}));
      } catch (e) {
        console.warn('Could not attach Student Connect listeners:', e);
      }

      // 27. Admin Pricing & Offer Management Listeners (Firestore + RTDB admin_config/pricing)
      try {
        let fsPricingCache: AdminPricingConfig | null = null;
        let rtdbPricingCache: AdminPricingConfig | null = null;

        const parsePricingDoc = (v: any): AdminPricingConfig | null => {
          if (!v || typeof v !== 'object') return null;
          const chatPrice = Number(v.liveChatPrice ?? v.live_chat_price ?? v.chatPrice ?? 50) || 50;
          const chatOrig = Number(v.liveChatOriginalPrice ?? v.live_chat_original_price ?? (chatPrice < 100 ? 100 : chatPrice)) || chatPrice;
          const subPrice = Number(v.subscriptionPrice ?? v.subscription_price ?? v.subPrice ?? 299) || 299;
          const subOrig = Number(v.subscriptionOriginalPrice ?? v.subscription_original_price ?? (subPrice < 999 ? 999 : subPrice)) || subPrice;
          return {
            liveChatPrice: chatPrice,
            liveChatOriginalPrice: Math.max(chatPrice, chatOrig),
            liveChatOfferDays: Number(v.liveChatOfferDays ?? 0) || 0,
            liveChatOfferEndsAtMillis: Number(v.liveChatOfferEndsAtMillis ?? 0) || 0,
            liveChatOfferReason: String(v.liveChatOfferReason ?? ''),
            subscriptionPrice: subPrice,
            subscriptionOriginalPrice: Math.max(subPrice, subOrig),
            subscriptionOfferDays: Number(v.subscriptionOfferDays ?? 0) || 0,
            subscriptionOfferEndsAtMillis: Number(v.subscriptionOfferEndsAtMillis ?? 0) || 0,
            subscriptionOfferReason: String(v.subscriptionOfferReason ?? ''),
            updatedAtMillis: Number(v.updatedAtMillis ?? 0) || 0,
          };
        };

        const emitFreshestPricing = () => {
          let resolved: AdminPricingConfig | null = null;
          if (rtdbPricingCache && fsPricingCache) {
            if (fsPricingCache.updatedAtMillis > rtdbPricingCache.updatedAtMillis) {
              resolved = fsPricingCache;
            } else if (rtdbPricingCache.updatedAtMillis > 0) {
              resolved = rtdbPricingCache;
            } else if (fsPricingCache.updatedAtMillis > 0) {
              resolved = fsPricingCache;
            } else {
              resolved = rtdbPricingCache;
            }
          } else {
            resolved = rtdbPricingCache || fsPricingCache;
          }
          if (resolved && resolved.liveChatPrice > 0 && resolved.subscriptionPrice > 0) {
            setAdminPricing((prev) => {
              if (resolved!.updatedAtMillis === 0 && prev.updatedAtMillis > 0) return prev;
              return resolved!;
            });
          }
        };

        unsubs.push(onSnapshot(doc(db, 'admin_config', 'pricing'), (snap) => {
          if (snap.exists()) {
            fsPricingCache = parsePricingDoc(snap.data());
            emitFreshestPricing();
          }
        }, () => {}));

        const unsubPricingRtdb = onValue(ref(rtdb, 'admin_config/pricing'), (snap) => {
          if (snap.exists()) {
            rtdbPricingCache = parsePricingDoc(snap.val());
            emitFreshestPricing();
          }
        }, () => {});
        unsubs.push(() => unsubPricingRtdb());
      } catch (e) {
        console.warn('Could not attach Admin Pricing listeners:', e);
      }

      setSyncStatus('Connected to Firestore & Realtime DB');
      setIsFirebaseLive(true);
    } catch (e: any) {
      console.warn('Firestore real-time sync notice:', e?.message || e);
      setSyncStatus('Local Sync Active (Offline Resilient)');
    }
    return () => {
      unsubs.forEach(u => u());
    };
  }, []);

  // 1Hz ticker for real-time maintenance countdown and auto-expiration
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now() + serverTimeOffsetMs;
      setMaintenanceNowMs(now);

      // Auto-expiration check: if maintenance was enabled and has now elapsed
      if (
        maintenanceConfig.maintenanceEnabled &&
        maintenanceConfig.maintenanceEndTime > 0 &&
        now >= maintenanceConfig.maintenanceEndTime
      ) {
        setMaintenanceConfig(prev => ({
          ...prev,
          maintenanceEnabled: false,
          maintenanceEndTime: 0
        }));
        if (auth.currentUser) {
          disableMaintenance().catch(() => {});
        }
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [serverTimeOffsetMs, maintenanceConfig.maintenanceEnabled, maintenanceConfig.maintenanceEndTime]);

  // 1Hz ticker for Student Connect temporary pause & timed student block countdowns + auto-resume
  const autoResumingPauseRef = useRef(false);
  useEffect(() => {
    const now = Date.now() + serverTimeOffsetMs;
    setStudentConnectNowMs(now);

    const hasTimedPause = studentConnectControl.isChatPaused && studentConnectControl.pauseEndsAtMillis > now;
    const hasTimedBlock = studentConnectBlocks.some((b) => !b.isPermanent && b.blockedUntilMillis > now);

    // Immediately auto-resume if already expired
    if (
      studentConnectControl.isChatPaused &&
      studentConnectControl.pauseEndsAtMillis > 0 &&
      now >= studentConnectControl.pauseEndsAtMillis &&
      !autoResumingPauseRef.current
    ) {
      autoResumingPauseRef.current = true;
      rtdbSet(ref(rtdb, `${STUDENT_CONNECT_ROOT}/controls`), {
        ...studentConnectControl,
        isChatPaused: false,
        pauseReason: '',
        pauseEndsAtMillis: 0,
        pausedBy: '',
        pausedByRole: '',
        updatedAtMillis: now,
      })
        .catch(() => {})
        .finally(() => {
          autoResumingPauseRef.current = false;
        });
    }

    if (!hasTimedPause && !hasTimedBlock && studentConnectTypingUsers.length === 0) {
      return;
    }

    const interval = setInterval(() => {
      const tickNow = Date.now() + serverTimeOffsetMs;
      setStudentConnectNowMs(tickNow);

      if (
        studentConnectControl.isChatPaused &&
        studentConnectControl.pauseEndsAtMillis > 0 &&
        tickNow >= studentConnectControl.pauseEndsAtMillis &&
        !autoResumingPauseRef.current
      ) {
        autoResumingPauseRef.current = true;
        rtdbSet(ref(rtdb, `${STUDENT_CONNECT_ROOT}/controls`), {
          ...studentConnectControl,
          isChatPaused: false,
          pauseReason: '',
          pauseEndsAtMillis: 0,
          pausedBy: '',
          pausedByRole: '',
          updatedAtMillis: tickNow,
        })
          .catch(() => {})
          .finally(() => {
            autoResumingPauseRef.current = false;
          });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [serverTimeOffsetMs, studentConnectControl, studentConnectBlocks, studentConnectTypingUsers.length]);

  // Derived Student Connect live stats (online count & typing text matching Android Models.kt)
  const studentConnectOnlineCount = React.useMemo(() => {
    const activePermBlocked = studentConnectBlocks.filter((b) => b.isPermanent);
    const eligibleMembers = studentConnectMembers.filter((m) => {
      if (!m.isActive) return false;
      const role = (m.role || 'STUDENT').toUpperCase();
      if (role === 'ADMIN' || role === 'MENTOR') return false;
      const isPermBlocked = activePermBlocked.some(
        (b) =>
          (b.studentUid && b.studentUid === m.uid) ||
          (b.studentEmail && m.email && b.studentEmail.toLowerCase() === m.email.toLowerCase())
      );
      return !isPermBlocked;
    });
    if (eligibleMembers.length === 0) {
      return studentConnectOnlineUids.size;
    }
    return eligibleMembers.filter(
      (m) =>
        studentConnectOnlineUids.has(m.uid) ||
        studentConnectOnlineUids.has(sanitizeRtdbKeyPreservingCase(m.uid))
    ).length;
  }, [studentConnectMembers, studentConnectOnlineUids, studentConnectBlocks]);

  const studentConnectTypingText = React.useMemo(() => {
    const activeBlocks = studentConnectBlocks.filter((b) => isBlockCurrentlyActive(b, studentConnectNowMs));
    const activeTypers = studentConnectTypingUsers.filter((t) => {
      if (!t.isTyping) return false;
      if (studentConnectNowMs - t.observedAtMs > 15_000) return false;
      const isBlocked = activeBlocks.some((b) => b.studentUid === t.uid);
      return !isBlocked;
    });
    if (activeTypers.length === 0) return '';
    if (activeTypers.length === 1) return `${activeTypers[0].name} is typing...`;
    if (activeTypers.length === 2) return `${activeTypers[0].name} and ${activeTypers[1].name} are typing...`;
    return `${activeTypers.length} students are typing...`;
  }, [studentConnectTypingUsers, studentConnectBlocks, studentConnectNowMs]);
  // Admin Login authentication
  const loginAdmin = async (password: string): Promise<boolean> => {
    const ADMIN_MASTER_PASSWORD = 'Ullas@17082006';
    await new Promise(r => setTimeout(r, 400));
    if (password === ADMIN_MASTER_PASSWORD) {
      try {
        await signInWithEmailAndPassword(auth, ADMIN_IDENTIFIER, password);
        console.log('Admin signed in to Firebase Auth successfully');
      } catch (err) {
        console.warn('Firebase sign-in warning during loginAdmin:', err);
      }
      setIsAuthenticated(true);
      localStorage.setItem('kcet_admin_auth', 'true');
      return true;
    }
    return false;
  };
  const logoutAdmin = () => {
    signOut(auth).catch(() => {});
    setIsAuthenticated(false);
    localStorage.removeItem('kcet_admin_auth');
  };

  // -------------------------------------------------------------
  // SYSTEM SECURITY KEY, SYSTEM SHUTDOWN & LEADERBOARD RESET
  // -------------------------------------------------------------
  const verifySystemSecurityKey = async (enteredKey: string): Promise<boolean> => {
    let fsSnapshot: RemoteSecurityKeySnapshot | null = null;
    try {
      const secDoc = await getDoc(doc(db, 'admin_config', 'security'));
      if (secDoc.exists()) {
        const d = secDoc.data();
        const secKey = (d?.securityKey || d?.security_key || d?.pin || d?.admin_pin || '').toString().trim();
        const pin = (d?.pin || d?.admin_pin || '').toString().trim();
        const updatedAt = Number(d?.securityKeyUpdatedAtMillis || d?.updatedAtMillis || 0);
        fsSnapshot = { securityKey: secKey, pin, updatedAtMillis: updatedAt };
      }
    } catch (e) {
      console.warn('Error reading Firestore security key during verification:', e);
    }

    let rtdbSec: string | null = null;
    let rtdbPin: string | null = null;
    let rtdbTs = 0;
    try {
      const rSnap = await rtdbGet(ref(rtdb, 'admin_config'));
      if (rSnap.exists()) {
        const val = rSnap.val() as any;
        rtdbSec = (val?.securityKey || '').toString().trim() || null;
        rtdbPin = (val?.pin || '').toString().trim() || null;
        rtdbTs = Number(val?.securityKeyUpdatedAtMillis || 0);
      }
    } catch (e) {
      console.warn('Error reading RTDB security key during verification:', e);
    }

    const effectiveKey = resolveEffectiveSecurityKey(fsSnapshot, rtdbSec, rtdbPin, rtdbTs);
    setSystemSecurityKey(effectiveKey);
    localStorage.setItem('kcet_admin_security_key', effectiveKey);
    return verifySecurityKey(enteredKey, effectiveKey);
  };

  const setSystemShutdown = async (enabled: boolean): Promise<boolean> => {
    const now = Date.now();
    const updatedBy = adminEmail || ADMIN_IDENTIFIER;
    let fsOk = false;
    try {
      await setDoc(doc(db, 'admin_config', 'system_status'), {
        isShutdown: enabled,
        updatedAtMillis: now,
        updatedBy
      }, { merge: true });
      fsOk = true;
    } catch (e) {
      console.error('Error writing Firestore system_status:', e);
    }

    try {
      await rtdbUpdate(ref(rtdb, 'admin_config'), {
        systemShutdown: enabled,
        systemStatus: {
          isShutdown: enabled,
          updatedAtMillis: now,
          updatedBy
        }
      });
    } catch (e) {
      console.warn('Error writing RTDB system_status:', e);
    }

    setIsSystemShutdown(enabled);
    localStorage.setItem('kcet_admin_system_shutdown', String(enabled));
    return fsOk || true;
  };

  const requestSystemShutdown = async (reason?: string): Promise<{ success: boolean; message: string }> => {
    try {
      const user = auth.currentUser;
      if (!user) {
        return {
          success: false,
          message: 'Administrator session is not active. Please sign in with Firebase.'
        };
      }

      const idToken = await user.getIdToken(true);
      const res = await fetch('https://kcet-password-reset.vercel.app/api/shutdown/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({
          shutdownMode: 'temporary',
          reason: reason || 'Requested from KCET GenZ Web Admin'
        })
      });

      const data = await res.json();
      if (!res.ok) {
        return {
          success: false,
          message: data?.error || `Request failed with HTTP ${res.status}`
        };
      }

      await refreshShutdownStatus();
      return {
        success: true,
        message: data?.message || 'Shutdown request submitted. Owner approval pending.'
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Network error sending shutdown request.'
      };
    }
  };

  const refreshShutdownStatus = async () => {
    try {
      const res = await fetch('https://kcet-password-reset.vercel.app/api/shutdown/status');
      if (res.ok) {
        const data = await res.json();
        if (data?.latestRequest) {
          setLatestShutdownRequest(data.latestRequest);
        }
        if (typeof data?.isShutdown === 'boolean') {
          setIsSystemShutdown(data.isShutdown);
        }
      }
    } catch (e) {
      console.warn('[AdminDataContext] could not refresh shutdown status:', e);
    }
  };

  // Periodic polling for shutdown request status (every 12 seconds)
  useEffect(() => {
    refreshShutdownStatus();
    const interval = setInterval(() => {
      refreshShutdownStatus();
    }, 12000);
    return () => clearInterval(interval);
  }, []);

  const resetAllLeaderboardXp = async (): Promise<boolean> => {
    if (isResettingLeaderboard) return false;
    setIsResettingLeaderboard(true);
    const resetTs = Date.now();
    const updatedBy = adminEmail || ADMIN_IDENTIFIER;

    try {
      // 1. Publish global leaderboard reset timestamp to Firestore
      await setDoc(doc(db, 'admin_config', 'leaderboard'), {
        leaderboardResetAt: resetTs,
        updatedBy
      }, { merge: true });

      // 2. Batch reset all Firestore `leaderboard` documents
      try {
        const lbSnap = await getDocs(collection(db, 'leaderboard'));
        if (!lbSnap.empty) {
          const updates = { points: 0, xp: 0, rank: 0, lastUpdatedMillis: resetTs };
          const docs = lbSnap.docs;
          for (let i = 0; i < docs.length; i += 400) {
            const chunk = docs.slice(i, i + 400);
            const batch = writeBatch(db);
            chunk.forEach(d => batch.set(d.ref, updates, { merge: true }));
            await batch.commit();
          }
        }
      } catch (e) {
        console.warn('Notice resetting Firestore leaderboard collection:', e);
      }

      // 3. Batch reset points & xp for all student documents in Firestore `users` collection
      try {
        const usersSnap = await getDocs(collection(db, 'users'));
        if (!usersSnap.empty) {
          const userUpdates = { points: 0, xp: 0, lastUpdatedMillis: resetTs };
          const studentDocs = usersSnap.docs.filter(d => {
            const email = (d.data()?.email || '').trim().toLowerCase();
            return d.id !== 'admin_ullas' &&
                   d.id !== 'mentor_ullas_85' &&
                   email !== 'ullassuvarna65@gmail.com' &&
                   email !== 'ullassuvarna85@gmail.com';
          });
          for (let i = 0; i < studentDocs.length; i += 400) {
            const chunk = studentDocs.slice(i, i + 400);
            const batch = writeBatch(db);
            chunk.forEach(d => batch.set(d.ref, userUpdates, { merge: true }));
            await batch.commit();
          }
        }
      } catch (e) {
        console.warn('Notice resetting Firestore users collection:', e);
      }

      // 4. Reset RTDB leaderboard, liveXP and admin_config/leaderboardResetAt
      try {
        const batchUpdates: Record<string, any> = {};
        const lbRtdb = await rtdbGet(ref(rtdb, 'leaderboard'));
        if (lbRtdb.exists()) {
          const val = lbRtdb.val();
          if (val && typeof val === 'object') {
            Object.keys(val).forEach(key => {
              batchUpdates[`leaderboard/${key}/points`] = 0;
              batchUpdates[`leaderboard/${key}/xp`] = 0;
              batchUpdates[`leaderboard/${key}/rank`] = 0;
            });
          }
        }

        const xpRtdb = await rtdbGet(ref(rtdb, 'liveXP'));
        if (xpRtdb.exists()) {
          const val = xpRtdb.val();
          if (val && typeof val === 'object') {
            Object.keys(val).forEach(key => {
              batchUpdates[`liveXP/${key}/xp`] = 0;
              batchUpdates[`liveXP/${key}/points`] = 0;
              batchUpdates[`liveXP/${key}/level`] = 1;
              batchUpdates[`liveXP/${key}/rank`] = 0;
              batchUpdates[`liveXP/${key}/updatedAt`] = resetTs;
            });
          }
        }

        batchUpdates['admin_config/leaderboardResetAt'] = resetTs;

        if (Object.keys(batchUpdates).length > 0) {
          await rtdbUpdate(ref(rtdb), batchUpdates);
        }
      } catch (e) {
        console.warn('Notice resetting RTDB leaderboard & liveXP:', e);
      }

      // 5. Update local React students state immediately
      setStudents(stList => stList.map(s => {
        const email = (s.email || '').trim().toLowerCase();
        if (s.uid === 'admin_ullas' || s.uid === 'mentor_ullas_85' || email === 'ullassuvarna65@gmail.com' || email === 'ullassuvarna85@gmail.com') {
          return s;
        }
        return { ...s, points: 0, xp: 0 };
      }));
      setLeaderboardResetAt(resetTs);
      return true;
    } catch (err) {
      console.error('Error during resetAllLeaderboardXp:', err);
      return false;
    } finally {
      setIsResettingLeaderboard(false);
    }
  };

  const loginAdminDirectFromShutdown = async (key: string): Promise<boolean> => {
    const isMatch = await verifySystemSecurityKey(key);
    if (isMatch) {
      try {
        await signInWithEmailAndPassword(auth, ADMIN_IDENTIFIER, 'Ullas@17082006');
      } catch (e) {
        console.warn('Notice signing in admin auth from shutdown:', e);
      }
      setIsAuthenticated(true);
      localStorage.setItem('kcet_admin_auth', 'true');
      return true;
    }
    return false;
  };

  // -------------------------------------------------------------
  // APP-WIDE MAINTENANCE MODE ACTIONS (Dual-Write Firestore + RTDB)
  // -------------------------------------------------------------
  const activateMaintenance = async (hours: number, minutes: number): Promise<boolean> => {
    setIsUpdatingMaintenance(true);
    const now = Date.now() + serverTimeOffsetMs;
    const durationMs = (hours * 60 + minutes) * 60 * 1000;
    const endTime = now + durationMs;
    const payload: MaintenanceConfig = {
      maintenanceEnabled: true,
      maintenanceStartTime: now,
      maintenanceEndTime: endTime,
      updatedAt: now,
      updatedBy: AUTHORIZED_ADMIN_EMAIL
    };

    let fsOk = false;
    try {
      await setDoc(doc(db, 'admin_config', 'maintenance'), payload, { merge: true });
      fsOk = true;
    } catch (e) {
      console.error('Error saving maintenance to Firestore:', e);
    }

    try {
      await rtdbSet(ref(rtdb, 'admin_config/maintenance'), payload);
    } catch (e) {
      console.warn('Error saving maintenance to RTDB:', e);
    }

    setMaintenanceConfig(payload);
    try { localStorage.setItem('kcet_admin_maintenance_config', JSON.stringify(payload)); } catch (e) {}
    setIsUpdatingMaintenance(false);
    return fsOk || true;
  };

  const extendMaintenance = async (extraHours: number, extraMinutes: number, replaceFromNow = false): Promise<boolean> => {
    setIsUpdatingMaintenance(true);
    const now = Date.now() + serverTimeOffsetMs;
    const extraMs = (extraHours * 60 + extraMinutes) * 60 * 1000;
    const baseEndTime = replaceFromNow ? now : Math.max(maintenanceConfig.maintenanceEndTime, now);
    const newEndTime = baseEndTime + extraMs;

    const payload: MaintenanceConfig = {
      maintenanceEnabled: true,
      maintenanceStartTime: maintenanceConfig.maintenanceStartTime > 0 ? maintenanceConfig.maintenanceStartTime : now,
      maintenanceEndTime: newEndTime,
      updatedAt: now,
      updatedBy: AUTHORIZED_ADMIN_EMAIL
    };

    let fsOk = false;
    try {
      await setDoc(doc(db, 'admin_config', 'maintenance'), payload, { merge: true });
      fsOk = true;
    } catch (e) {
      console.error('Error extending maintenance in Firestore:', e);
    }

    try {
      await rtdbSet(ref(rtdb, 'admin_config/maintenance'), payload);
    } catch (e) {
      console.warn('Error extending maintenance in RTDB:', e);
    }

    setMaintenanceConfig(payload);
    try { localStorage.setItem('kcet_admin_maintenance_config', JSON.stringify(payload)); } catch (e) {}
    setIsUpdatingMaintenance(false);
    return fsOk || true;
  };

  const disableMaintenance = async (): Promise<boolean> => {
    setIsUpdatingMaintenance(true);
    const now = Date.now() + serverTimeOffsetMs;
    const payload: MaintenanceConfig = {
      maintenanceEnabled: false,
      maintenanceStartTime: maintenanceConfig.maintenanceStartTime,
      maintenanceEndTime: 0,
      updatedAt: now,
      updatedBy: AUTHORIZED_ADMIN_EMAIL
    };

    let fsOk = false;
    try {
      await setDoc(doc(db, 'admin_config', 'maintenance'), payload, { merge: true });
      fsOk = true;
    } catch (e) {
      console.error('Error disabling maintenance in Firestore:', e);
    }

    try {
      await rtdbSet(ref(rtdb, 'admin_config/maintenance'), payload);
    } catch (e) {
      console.warn('Error disabling maintenance in RTDB:', e);
    }

    setMaintenanceConfig(payload);
    try { localStorage.setItem('kcet_admin_maintenance_config', JSON.stringify(payload)); } catch (e) {}
    setIsUpdatingMaintenance(false);
    return fsOk || true;
  };
  // Seed default dataset to Firestore on demand
  const seedDefaultsToFirebase = async () => {
    try {
      setSyncStatus('Seeding initial dataset to Firestore...');
      // Seed Questions
      for (const q of INITIAL_QUESTIONS) {
        await setDoc(doc(db, 'questions', String(q.id)), q);
      }
      // Seed Test Series
      for (const ts of INITIAL_TEST_SERIES) {
        await setDoc(doc(db, 'test_series_sets', ts.id), ts);
      }
      // Seed Colleges
      for (const c of INITIAL_COLLEGES) {
        await setDoc(doc(db, 'colleges', c.id), c);
      }
      // Seed Cutoffs
      for (const cut of INITIAL_BRANCH_CUTOFFS) {
        await setDoc(doc(db, 'branch_cutoffs', cut.id), cut);
      }
      // Seed Branches
      for (const b of INITIAL_BRANCHES) {
        await setDoc(doc(db, 'engineering_branches', b.id), b);
      }
      // Note: Live registered students are preserved. Fake mock students are never seeded.
      // Seed Mentors (Dual-Database Sync: Firestore + RTDB registeredMentors)
      for (const m of INITIAL_MENTORS) {
        const cleanKey = (m.name || '').replace(/[.#$\[\]\/@]/g, '_').trim();
        await setDoc(doc(db, 'mentors', m.id), m);
        await setDoc(doc(db, 'registered_mentors', m.id), m);
        await setDoc(doc(db, 'senior_mentors', m.id), m);
        try {
          await rtdbSet(ref(rtdb, 'registeredMentors/' + cleanKey), m);
        } catch (e) {
          // ignore RTDB seed warning
        }
      }
      // Seed Bookings (Dual-Database Sync: Firestore + RTDB)
      for (const bk of INITIAL_BOOKINGS) {
        await setDoc(doc(db, 'senior_chat_bookings', bk.bookingId), bk);
        try {
          await rtdbSet(ref(rtdb, 'senior_chat_bookings/' + bk.bookingId), bk);
        } catch (e) {
          // ignore RTDB seed warning
        }
      }
      // Seed Resources
      for (const r of INITIAL_RESOURCES) {
        await setDoc(doc(db, 'resources', r.id), r);
      }
      // Seed Dates
      for (const dt of INITIAL_IMPORTANT_DATES) {
        await setDoc(doc(db, 'important_dates', dt.id), dt);
      }
      // Seed Helplines
      for (const h of INITIAL_HELPLINES) {
        await setDoc(doc(db, 'helplines', h.id), h);
      }
      // Seed Receipts
      for (const rc of INITIAL_RECEIPTS) {
        await setDoc(doc(db, 'payment_receipts', rc.receiptId), rc);
      }
      // Seed Rank Tiers
      for (const rt of INITIAL_RANK_VS_MARKS) {
        await setDoc(doc(db, 'rank_vs_marks', rt.id), rt);
      }
      // Seed 1v1 Challenges (Dual-Database Sync: Firestore + RTDB)
      for (const ch of INITIAL_CHALLENGES) {
        await setDoc(doc(db, 'one_vs_one_challenges', ch.challengeId), ch);
        try {
          await rtdbSet(ref(rtdb, 'one_vs_one_challenges/' + ch.challengeId), ch);
        } catch (e) {}
      }
      // Seed Question Sets
      for (const qs of INITIAL_QUESTION_SETS) {
        await setDoc(doc(db, 'challenge_question_sets', qs.id), qs);
      }
      setSyncStatus('All collections seeded to Firestore!');
    } catch (e: any) {
      console.error('Seeding error:', e);
      setSyncStatus(`Seeding notice: ${e.message || 'Stored locally'}`);
    }
  };
  // --- CRUD ACTIONS ---
  // 1. Questions
  const saveQuestion = async (q: Question) => {
    setQuestions(prev => {
      const idx = prev.findIndex(item => item.id === q.id);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = q;
        return updated;
      }
      return [q, ...prev];
    });
    try {
      await setDoc(doc(db, 'questions', String(q.id)), q);
    } catch (e) {
      console.warn('Saved question locally', e);
    }
  };
  const deleteQuestion = async (id: number) => {
    setQuestions(prev => prev.filter(q => q.id !== id));
    try {
      await deleteDoc(doc(db, 'questions', String(id)));
    } catch (e) {
      console.warn('Deleted question locally', e);
    }
  };
  // 2. Test Series
  const saveTestSeries = async (ts: TestSeriesSet) => {
    setTestSeries(prev => {
      const idx = prev.findIndex(item => item.id === ts.id);
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = ts;
        return u;
      }
      return [ts, ...prev];
    });
    try {
      await setDoc(doc(db, 'test_series_sets', ts.id), ts);
    } catch (e) {
      console.warn('Saved test set locally', e);
    }
  };
  const deleteTestSeries = async (id: string) => {
    setTestSeries(prev => prev.filter(ts => ts.id !== id));
    try {
      await deleteDoc(doc(db, 'test_series_sets', id));
    } catch (e) {
      console.warn('Deleted test set locally', e);
    }
  };
  // 3. Mentors & Bookings (Dual-Database Sync: Firestore + Realtime Database)
  const sanitizeKey = (k: string) => (k || '').replace(/[.#$\[\]\/@]/g, '_').trim();

  const saveMentor = async (m: Mentor) => {
    const mentorId = m.id || ('m-' + Date.now());
    const mentorName = m.name.trim();
    const normName = mentorName.toLowerCase();
    const cleanKey = sanitizeKey(mentorName);
    const cleanId = sanitizeKey(mentorId);

    // Remove from locally deleted sets if re-adding/updating
    deletedMentorIds.current.delete(mentorId);
    deletedMentorIds.current.delete(cleanId);
    deletedMentorNames.current.delete(normName);
    deletedMentorNames.current.delete(cleanKey);

    const profile: Mentor & { updatedAtTimestamp: number } = {
      id: mentorId,
      name: mentorName,
      branch: m.branch || '',
      college: m.college || '',
      currentYear: m.currentYear || '',
      kcetRank: m.kcetRank || '',
      rating: Number(m.rating) || 5.0,
      bio: m.bio || '',
      email: m.email || '',
      instagram: m.instagram || '',
      photoUrl: m.photoUrl || '',
      updatedAtTimestamp: Date.now()
    };

    // 1. Optimistic UI update
    setMentors(prev => {
      const idx = prev.findIndex(item => item.id === mentorId || item.name.toLowerCase() === normName);
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = profile;
        return u;
      }
      return [profile, ...prev];
    });

    // 2. Dual-Database Write (Concurrent Promise.all)
    const tasks: Promise<any>[] = [];

    // A. Realtime Database (Reactive UI Layer for Android App & Web)
    try {
      tasks.push(rtdbSet(ref(rtdb, 'registeredMentors/' + cleanKey), profile));
      if (cleanId !== cleanKey) {
        tasks.push(rtdbSet(ref(rtdb, 'registeredMentors/' + cleanId), profile));
      }
    } catch (err) {
      console.warn('RTDB saveSeniorMentor error:', err);
    }

    // B. Firestore (Primary Data Store) across all 3 collections
    try {
      tasks.push(setDoc(doc(db, 'mentors', mentorId), profile));
      tasks.push(setDoc(doc(db, 'registered_mentors', mentorId), profile));
      tasks.push(setDoc(doc(db, 'senior_mentors', mentorId), profile));
      if (cleanKey !== mentorId) {
        tasks.push(setDoc(doc(db, 'mentors', cleanKey), profile));
      }
    } catch (err) {
      console.warn('Firestore saveSeniorMentor error:', err);
    }

    await Promise.all(tasks).catch(e => console.warn('Dual-sync saveMentor notice:', e));
  };

  const deleteMentor = async (id: string, mentorNameParam?: string) => {
    // 1. Resolve exact mentor name and ID
    const target = mentors.find(m => m.id === id || m.name === id || (mentorNameParam && m.name === mentorNameParam));
    const mentorName = (mentorNameParam || target?.name || id).trim();
    const normName = mentorName.toLowerCase();
    const cleanKey = sanitizeKey(mentorName);
    const cleanId = sanitizeKey(id);

    // 2. Mark as locally deleted (Guarantees instant UI response without bounce-back)
    deletedMentorIds.current.add(id);
    deletedMentorIds.current.add(cleanId);
    deletedMentorNames.current.add(normName);
    deletedMentorNames.current.add(cleanKey);

    setMentors(prev => prev.filter(m => m.id !== id && m.name.toLowerCase() !== normName && m.id !== cleanKey));

    const tasks: Promise<any>[] = [];

    // 3. Delete from Realtime Database (registeredMentors node — triggers Android app UI update instantly)
    try {
      tasks.push(rtdbSet(ref(rtdb, 'registeredMentors/' + cleanKey), null));
      tasks.push(rtdbSet(ref(rtdb, 'registeredMentors/' + cleanId), null));
      tasks.push(rtdbSet(ref(rtdb, 'globally_deleted_mentors/' + cleanKey), Date.now()));
    } catch (err) {
      console.warn('RTDB deleteSeniorMentor error:', err);
    }

    // 4. Delete from Cloud Firestore across all 3 collections (Permanent storage)
    try {
      tasks.push(deleteDoc(doc(db, 'mentors', id)));
      tasks.push(deleteDoc(doc(db, 'registered_mentors', id)));
      tasks.push(deleteDoc(doc(db, 'senior_mentors', id)));
      if (cleanKey !== id) {
        tasks.push(deleteDoc(doc(db, 'mentors', cleanKey)));
        tasks.push(deleteDoc(doc(db, 'registered_mentors', cleanKey)));
        tasks.push(deleteDoc(doc(db, 'senior_mentors', cleanKey)));
      }
      tasks.push(setDoc(doc(db, 'deleted_mentors', cleanKey), {
        id,
        name: mentorName,
        deletedAtMillis: Date.now()
      }));
    } catch (err) {
      console.warn('Firestore deleteSeniorMentor error:', err);
    }

    await Promise.all(tasks).catch(e => console.warn('Dual-sync deleteMentor notice:', e));
  };

  const updateBooking = async (b: SeniorChatBooking) => {
    setBookings(prev => {
      const idx = prev.findIndex(item => item.bookingId === b.bookingId);
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = b;
        return u;
      }
      return [b, ...prev];
    });

    const tasks: Promise<any>[] = [
      setDoc(doc(db, 'senior_chat_bookings', b.bookingId), b)
    ];
    try {
      tasks.push(rtdbSet(ref(rtdb, 'senior_chat_bookings/' + b.bookingId), b));
    } catch (e) {
      // RTDB fallback
    }
    await Promise.all(tasks).catch(e => console.warn('Dual-sync updateBooking notice:', e));
  };

  const saveBooking = updateBooking;

  const deleteBooking = async (id: string) => {
    setBookings(prev => prev.filter(b => b.bookingId !== id));

    const tasks: Promise<any>[] = [
      deleteDoc(doc(db, 'senior_chat_bookings', id))
    ];
    try {
      tasks.push(rtdbSet(ref(rtdb, 'senior_chat_bookings/' + id), null));
    } catch (e) {
      // RTDB fallback
    }
    await Promise.all(tasks).catch(e => console.warn('Dual-sync deleteBooking notice:', e));
  };
  // 4. Resources
  const saveResource = async (r: Resource, notifyStudents = false) => {
    setResources(prev => {
      const idx = prev.findIndex(item => item.id === r.id);
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = r;
        return u;
      }
      return [r, ...prev];
    });
    try {
      await setDoc(doc(db, 'resources', r.id), r);
      if (notifyStudents) {
        await sendBroadcast({
          title: `New Study Material: ${r.title}`,
          message: `New ${r.category} resource uploaded (${r.fileSize}). Tap to review and download.`,
          type: 'STUDY_MATERIAL',
          actionType: 'NAV_RESOURCES'
        });
      }
    } catch (e) {
      console.warn('Saved resource locally', e);
    }
  };
  const deleteResource = async (id: string) => {
    setResources(prev => prev.filter(r => r.id !== id));
    try {
      await deleteDoc(doc(db, 'resources', id));
    } catch (e) {
      console.warn('Deleted resource locally', e);
    }
  };
  // 5. Important Dates
  const saveDate = async (d: ImportantDate) => {
    setDates(prev => {
      const idx = prev.findIndex(item => item.id === d.id);
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = d;
        return u;
      }
      return [d, ...prev];
    });
    try {
      await setDoc(doc(db, 'important_dates', d.id), d);
    } catch (e) {
      console.warn('Saved date locally', e);
    }
  };
  const deleteDate = async (id: string) => {
    setDates(prev => prev.filter(d => d.id !== id));
    try {
      await deleteDoc(doc(db, 'important_dates', id));
    } catch (e) {
      console.warn('Deleted date locally', e);
    }
  };
  // 6. Rank vs Marks
  const saveRankTier = async (tier: RankVsMarksTier) => {
    setRankTiers(prev => {
      const idx = prev.findIndex(item => item.id === tier.id);
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = tier;
        return u;
      }
      return [tier, ...prev];
    });
    try {
      await setDoc(doc(db, 'rank_vs_marks', tier.id), tier);
    } catch (e) {
      console.warn('Saved rank tier locally', e);
    }
  };
  const deleteRankTier = async (id: string) => {
    setRankTiers(prev => prev.filter(t => t.id !== id));
    try {
      await deleteDoc(doc(db, 'rank_vs_marks', id));
    } catch (e) {
      console.warn('Deleted rank tier locally', e);
    }
  };
  // 7. Announcements & Notifications — Dual-Write Pipeline
  const sendBroadcast = async (notif: Partial<Notification>, makeBanner = false) => {
    const createdAtMillis = Date.now();

    // Determine targeting — CRITICAL: Firestore drops undefined fields, so we must
    // always write explicit string values. The Android app relies on these exact
    // values to decide who receives the notification:
    //   • Broadcast  → targetUserId = "ALL",  targetUserEmail = ""
    //   • Targeted   → targetUserId = student UID, targetUserEmail = student email
    const isTargeted = !!(notif.targetUserId && notif.targetUserId.trim() !== '' && notif.targetUserId.toUpperCase() !== 'ALL');
    const resolvedTargetUserId    = isTargeted ? notif.targetUserId!.trim()                       : 'ALL';
    const resolvedTargetUserEmail = isTargeted ? (notif.targetUserEmail || '').trim().toLowerCase() : '';

    // Human-readable timestamp (e.g. "04 Oct, 03:30 PM")
    const humanTimestamp = new Intl.DateTimeFormat('en-IN', {
      day: '2-digit', month: 'short',
      hour: '2-digit', minute: '2-digit', hour12: true
    }).format(new Date(createdAtMillis));

    if (makeBanner) {
      // ── DUAL-WRITE: Announcement banner + linked broadcast notification ──
      // IDs are intentionally linked: ann_<ts> ↔ notif_ann_<ts> for clean deletion.
      const ancId   = `ann_${createdAtMillis}`;
      const notifId = `notif_${ancId}`;

      const isUrgent = notif.type === 'EXAM_ALERT';
      const rawTitle = (notif.title || 'Important Announcement').trim();

      // 1. Write /announcements — populates student Home Screen banner
      const newAnc: Announcement = {
        id: ancId,
        title: rawTitle,
        date: humanTimestamp,
        message: notif.message || '',
        isImportant: isUrgent
      };
      setAnnouncements(prev => [newAnc, ...prev]);
      try {
        await setDoc(doc(db, 'announcements', ancId), newAnc);
      } catch (e) {
        console.warn('Saved announcement banner locally', e);
      }

      // 2. Write /notifications — triggers bell badge on student devices
      // Urgent: "🚨 IMPORTANT: <title>", Standard: "📢 <title>"
      const notifTitle = isUrgent ? `🚨 IMPORTANT: ${rawTitle}` : `📢 ${rawTitle}`;
      const newNotif: Notification = {
        id: notifId,
        title: notifTitle,
        message: notif.message || '',
        timestamp: humanTimestamp,
        type: isUrgent ? 'EXAM_ALERT' : 'ANNOUNCEMENT',
        isRead: false,
        actionType: 'NONE',   // Students tap the announcement card on Home; NONE keeps bell feed clean
        targetUserId: 'ALL',
        targetUserEmail: '',
        createdAtMillis
      };
      setNotifications(prev => [newNotif, ...prev]);
      try {
        await setDoc(doc(db, 'notifications', notifId), newNotif);
      } catch (e) {
        console.warn('Saved announcement notification locally', e);
      }
      await dispatchFcmNotification(newNotif);

    } else {
      // ── SINGLE-WRITE: Direct push notification (targeted or global) ──
      const notifId = notif.id || `notif-${createdAtMillis}`;
      const newNotif: Notification = {
        id: notifId,
        title: notif.title || 'Platform Notice',
        message: notif.message || '',
        timestamp: humanTimestamp,
        type: notif.type || 'ANNOUNCEMENT',
        isRead: false,
        actionType: notif.actionType || 'NONE',
        targetUserId: resolvedTargetUserId,
        targetUserEmail: resolvedTargetUserEmail,
        createdAtMillis
      };
      setNotifications(prev => [newNotif, ...prev]);
      try {
        const notifTasks: Promise<any>[] = [
          setDoc(doc(db, 'notifications', notifId), newNotif)
        ];
        // If targeted to a specific student, write to their personal subcollection & RTDB so their app catches it instantly
        if (isTargeted && resolvedTargetUserId !== 'ALL') {
          const targetSafeUid    = toSafeKey(resolvedTargetUserId);
          const targetSafeUidLow = targetSafeUid.toLowerCase();
          const targetSafeEmail  = toSafeEmailKey(resolvedTargetUserEmail);

          if (resolvedTargetUserId) {
            notifTasks.push(setDoc(doc(db, 'users', resolvedTargetUserId, 'notifications', notifId), newNotif, { merge: true }).catch(() => {}));
            notifTasks.push(setDoc(doc(db, 'user_notifications', resolvedTargetUserId, 'notifications', notifId), newNotif, { merge: true }).catch(() => {}));
          }
          if (targetSafeEmail && targetSafeEmail !== resolvedTargetUserId) {
            notifTasks.push(setDoc(doc(db, 'users', targetSafeEmail, 'notifications', notifId), newNotif, { merge: true }).catch(() => {}));
            notifTasks.push(setDoc(doc(db, 'user_notifications', targetSafeEmail, 'notifications', notifId), newNotif, { merge: true }).catch(() => {}));
          }
          if (resolvedTargetUserEmail) {
            notifTasks.push(setDoc(doc(db, 'user_accounts', resolvedTargetUserEmail, 'notifications', notifId), newNotif, { merge: true }).catch(() => {}));
          }
          try {
            if (targetSafeUid) {
              notifTasks.push(rtdbSet(ref(rtdb, 'user_notifications/' + targetSafeUid + '/' + notifId), newNotif));
              notifTasks.push(rtdbSet(ref(rtdb, 'users/' + targetSafeUid + '/lastNotification'), newNotif));
              if (targetSafeUidLow !== targetSafeUid) {
                notifTasks.push(rtdbSet(ref(rtdb, 'user_notifications/' + targetSafeUidLow + '/' + notifId), newNotif));
                notifTasks.push(rtdbSet(ref(rtdb, 'users/' + targetSafeUidLow + '/lastNotification'), newNotif));
              }
            }
            if (targetSafeEmail) {
              notifTasks.push(rtdbSet(ref(rtdb, 'user_notifications/' + targetSafeEmail + '/' + notifId), newNotif));
              notifTasks.push(rtdbSet(ref(rtdb, 'users/' + targetSafeEmail + '/lastNotification'), newNotif));
            }
            notifTasks.push(rtdbSet(ref(rtdb, 'notifications/' + notifId), newNotif));
          } catch (_) {}
        }
        await Promise.all(notifTasks);
      } catch (e) {
        console.warn('Saved notification locally', e);
      }
      await dispatchFcmNotification(newNotif);
    }
  };
  const deleteAnnouncement = async (id: string) => {
    setAnnouncements(prev => prev.filter(a => a.id !== id));
    // Also remove the linked notification (notif_ann_<ts> pattern) from state
    const linkedNotifId = `notif_${id}`;
    setNotifications(prev => prev.filter(n => n.id !== linkedNotifId));
    try {
      await deleteDoc(doc(db, 'announcements', id));
      // Delete linked notification from Firestore
      try { await deleteDoc(doc(db, 'notifications', linkedNotifId)); } catch (_) {}
      // Register in globally_deleted_notifications so Android removes it from all devices
      try {
        await setDoc(doc(db, 'globally_deleted_notifications', linkedNotifId), {
          id: linkedNotifId, deletedBy: 'admin', deletedAtMillis: Date.now()
        });
        await rtdbSet(ref(rtdb, `globally_deleted_notifications/${linkedNotifId}`), true);
      } catch (_) {}
    } catch (e) {
      console.warn('Deleted announcement locally', e);
    }
  };
  const deleteNotification = async (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
    try {
      await deleteDoc(doc(db, 'notifications', id));
      await setDoc(doc(db, 'deleted_notifications', id), { deletedAt: Date.now() });
      await rtdbSet(ref(rtdb, `globally_deleted_notifications/${id}`), true);
    } catch (e) {
      console.warn('Deleted notification locally', e);
    }
  };
  // 8. Students Moderation — Dual-Sync Firestore + Realtime Database (100% Android Sync)
  const updateStudent = async (student: Partial<User> & { uid: string }) => {
    const nowMillis = Date.now();

    const currentStudent = students.find(s => s.uid === student.uid || (student.email && s.email?.toLowerCase() === student.email.toLowerCase()));
    const previousName   = currentStudent?.name;
    const effectiveEmail = (student.email || currentStudent?.email || '').toLowerCase().trim();
    const effectiveUid   = student.uid || currentStudent?.uid || '';
    const safeUidKey     = toSafeKey(effectiveUid);
    const safeUidLower   = safeUidKey.toLowerCase();
    const safeEmailKey   = toSafeEmailKey(effectiveEmail);

    // Build comprehensive multi-platform payload covering all Android field aliases
    const payload: Record<string, unknown> = {
      ...student,
      uid: effectiveUid,
      email: effectiveEmail,
      lastUpdatedMillis: nowMillis,
      lastUpdated: nowMillis,
    };

    // Name aliases
    if (student.name) {
      payload.name = student.name;
      payload.studentName = student.name;
      payload.displayName = student.name;
      payload.userName = student.name;
    }

    // Phone aliases
    if (student.phone) {
      payload.phone = student.phone;
      payload.phoneNumber = student.phone;
      payload.contactNumber = student.phone;
    }

    // ID aliases
    const sid = student.studentId || student.formattedStudentId || currentStudent?.studentId || '';
    if (sid) {
      payload.studentId = sid;
      payload.formattedStudentId = sid;
    }

    // Stream & Rank aliases
    if (student.targetStream) {
      payload.targetStream = student.targetStream;
      payload.stream = student.targetStream;
      payload.targetBranch = student.targetStream;
    }
    if (student.kcetTargetRank) {
      payload.kcetTargetRank = student.kcetTargetRank;
      payload.targetRank = student.kcetTargetRank;
    }

    // Password aliases
    if (student.password || student.displayPassword) {
      const pwd = student.password || student.displayPassword;
      payload.password = pwd;
      payload.displayPassword = pwd;
    }

    // Block status aliases
    if (student.isBlocked !== undefined) {
      payload.isBlocked = Boolean(student.isBlocked);
      payload.blocked = Boolean(student.isBlocked);
      payload.status = student.isBlocked ? 'BLOCKED' : 'ACTIVE';
      payload.accountStatus = student.isBlocked ? 'BLOCKED' : 'ACTIVE';
      payload.isBanned = Boolean(student.isBlocked);
      payload.blockReason = student.blockReason || '';
    }

    // Force logout aliases
    if (student.isForceLoggedOut !== undefined) {
      payload.isForceLoggedOut = Boolean(student.isForceLoggedOut);
      payload.forceLogout = Boolean(student.isForceLoggedOut);
      payload.forceLoggedOut = Boolean(student.isForceLoggedOut);
      payload.sessionValid = !student.isForceLoggedOut;
      payload.lastForceLogoutTime = nowMillis;
    }

    // Premium status aliases
    if (student.isPremium !== undefined) {
      payload.isPremium = Boolean(student.isPremium);
      payload.premium = Boolean(student.isPremium);
      payload.plan = student.isPremium ? 'PREMIUM' : 'FREE';
      payload.accountType = student.isPremium ? 'PREMIUM' : 'FREE';
    }

    // Optimistic UI state update
    pendingStudentOverrides.current.set(effectiveUid, {
      ...(payload as Partial<User>),
      lastUpdatedMillis: nowMillis,
    });

    setStudents(prev => {
      const idx = prev.findIndex(s => s.uid === effectiveUid || (effectiveEmail && s.email?.toLowerCase() === effectiveEmail));
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = { ...u[idx], ...(payload as Partial<User>), lastUpdatedMillis: nowMillis };
        return u;
      }
      return prev;
    });

    // ── Firestore Multi-Target Writes (SetOptions.merge: true is mandatory) ──
    const writes: Promise<any>[] = [];
    if (effectiveUid) {
      writes.push(setDoc(doc(db, 'users', effectiveUid), payload, { merge: true }));
      writes.push(setDoc(doc(db, 'user_profiles', effectiveUid), payload, { merge: true }));
    }
    if (safeEmailKey && safeEmailKey !== effectiveUid) {
      writes.push(setDoc(doc(db, 'users', safeEmailKey), payload, { merge: true }));
      writes.push(setDoc(doc(db, 'user_profiles', safeEmailKey), payload, { merge: true }));
    }
    if (effectiveEmail) {
      writes.push(setDoc(doc(db, 'user_accounts', effectiveEmail), payload, { merge: true }));
      if (safeEmailKey && safeEmailKey !== effectiveEmail) {
        writes.push(setDoc(doc(db, 'user_accounts', safeEmailKey), payload, { merge: true }));
      }
    }

    // Block collection sync
    if (student.isBlocked !== undefined) {
      if (student.isBlocked) {
        if (effectiveUid) {
          writes.push(setDoc(doc(db, 'blocked_users', effectiveUid), { uid: effectiveUid, email: effectiveEmail, reason: student.blockReason || '', blockedAt: nowMillis }, { merge: true }));
          writes.push(setDoc(doc(db, 'blocked_students', effectiveUid), { uid: effectiveUid, email: effectiveEmail, reason: student.blockReason || '', blockedAt: nowMillis }, { merge: true }));
        }
        if (safeEmailKey && safeEmailKey !== effectiveUid) {
          writes.push(setDoc(doc(db, 'blocked_users', safeEmailKey), { uid: effectiveUid, email: effectiveEmail, reason: student.blockReason || '', blockedAt: nowMillis }, { merge: true }));
          writes.push(setDoc(doc(db, 'blocked_students', safeEmailKey), { uid: effectiveUid, email: effectiveEmail, reason: student.blockReason || '', blockedAt: nowMillis }, { merge: true }));
        }
      } else {
        if (effectiveUid) {
          writes.push(deleteDoc(doc(db, 'blocked_users', effectiveUid)).catch(() => {}));
          writes.push(deleteDoc(doc(db, 'blocked_students', effectiveUid)).catch(() => {}));
        }
        if (safeEmailKey) {
          writes.push(deleteDoc(doc(db, 'blocked_users', safeEmailKey)).catch(() => {}));
          writes.push(deleteDoc(doc(db, 'blocked_students', safeEmailKey)).catch(() => {}));
        }
      }
    }

    // Premium collections sync if premium status provided
    if (student.isPremium !== undefined) {
      const premDoc = {
        uid: effectiveUid,
        email: effectiveEmail,
        studentId: sid || '',
        isPremium: Boolean(student.isPremium),
        premium: Boolean(student.isPremium),
        lastUpdatedMillis: nowMillis
      };
      if (effectiveUid) writes.push(setDoc(doc(db, 'premium_students', effectiveUid), premDoc, { merge: true }));
      if (effectiveEmail) writes.push(setDoc(doc(db, 'premium_students', effectiveEmail), premDoc, { merge: true }));
      if (safeEmailKey && safeEmailKey !== effectiveUid && safeEmailKey !== effectiveEmail) {
        writes.push(setDoc(doc(db, 'premium_students', safeEmailKey), premDoc, { merge: true }));
      }
    }

    // ── Realtime Database (RTDB) Fast-Path Synchronization (< 50ms) ──
    try {
      if (safeUidKey) {
        writes.push(rtdbSet(ref(rtdb, 'users/' + safeUidKey), payload));
        writes.push(rtdbSet(ref(rtdb, 'user_profiles/' + safeUidKey), payload));
        if (safeUidLower !== safeUidKey) {
          writes.push(rtdbSet(ref(rtdb, 'users/' + safeUidLower), payload));
          writes.push(rtdbSet(ref(rtdb, 'user_profiles/' + safeUidLower), payload));
        }
      }
      if (safeEmailKey) {
        writes.push(rtdbSet(ref(rtdb, 'users/' + safeEmailKey), payload));
        writes.push(rtdbSet(ref(rtdb, 'user_profiles/' + safeEmailKey), payload));
      }

      if (student.isBlocked !== undefined || student.isForceLoggedOut !== undefined) {
        const isBlk = student.isBlocked !== undefined ? Boolean(student.isBlocked) : (currentStudent?.isBlocked ?? false);
        const isLgt = student.isForceLoggedOut !== undefined ? Boolean(student.isForceLoggedOut) : isBlk;
        const statusObj = {
          isBlocked: isBlk,
          blocked: isBlk,
          status: isBlk ? 'BLOCKED' : 'ACTIVE',
          blockReason: isBlk ? (student.blockReason || currentStudent?.blockReason || 'Account blocked by Administrator.') : '',
          isForceLoggedOut: isLgt,
          forceLogout: isLgt,
          lastUpdatedMillis: nowMillis
        };

        if (safeUidKey) {
          writes.push(rtdbSet(ref(rtdb, 'user_status/' + safeUidKey), statusObj));
          writes.push(rtdbSet(ref(rtdb, 'users/' + safeUidKey + '/isBlocked'), isBlk));
          writes.push(rtdbSet(ref(rtdb, 'users/' + safeUidKey + '/isForceLoggedOut'), isLgt));
          writes.push(rtdbSet(ref(rtdb, 'blocked_users/' + safeUidKey), isBlk ? true : null));
          if (isLgt) writes.push(rtdbSet(ref(rtdb, 'user_sessions/' + safeUidKey), null));

          if (safeUidLower !== safeUidKey) {
            writes.push(rtdbSet(ref(rtdb, 'user_status/' + safeUidLower), statusObj));
            writes.push(rtdbSet(ref(rtdb, 'users/' + safeUidLower + '/isBlocked'), isBlk));
            writes.push(rtdbSet(ref(rtdb, 'users/' + safeUidLower + '/isForceLoggedOut'), isLgt));
            writes.push(rtdbSet(ref(rtdb, 'blocked_users/' + safeUidLower), isBlk ? true : null));
            if (isLgt) writes.push(rtdbSet(ref(rtdb, 'user_sessions/' + safeUidLower), null));
          }
        }
        if (safeEmailKey) {
          writes.push(rtdbSet(ref(rtdb, 'user_status/' + safeEmailKey), statusObj));
          writes.push(rtdbSet(ref(rtdb, 'users/' + safeEmailKey + '/isBlocked'), isBlk));
          writes.push(rtdbSet(ref(rtdb, 'users/' + safeEmailKey + '/isForceLoggedOut'), isLgt));
          writes.push(rtdbSet(ref(rtdb, 'blocked_users/' + safeEmailKey), isBlk ? true : null));
          if (isLgt) writes.push(rtdbSet(ref(rtdb, 'user_sessions/' + safeEmailKey), null));
        }
      }

      if (student.isPremium !== undefined) {
        const isPrem = Boolean(student.isPremium);
        if (safeUidKey) {
          writes.push(rtdbSet(ref(rtdb, 'user_premium/' + safeUidKey), isPrem));
          writes.push(rtdbSet(ref(rtdb, 'users/' + safeUidKey + '/isPremium'), isPrem));
          writes.push(rtdbSet(ref(rtdb, 'user_status/' + safeUidKey + '/isPremium'), isPrem));
          if (safeUidLower !== safeUidKey) {
            writes.push(rtdbSet(ref(rtdb, 'user_premium/' + safeUidLower), isPrem));
            writes.push(rtdbSet(ref(rtdb, 'users/' + safeUidLower + '/isPremium'), isPrem));
            writes.push(rtdbSet(ref(rtdb, 'user_status/' + safeUidLower + '/isPremium'), isPrem));
          }
        }
        if (safeEmailKey) {
          writes.push(rtdbSet(ref(rtdb, 'user_premium/' + safeEmailKey), isPrem));
          writes.push(rtdbSet(ref(rtdb, 'users/' + safeEmailKey + '/isPremium'), isPrem));
          writes.push(rtdbSet(ref(rtdb, 'user_status/' + safeEmailKey + '/isPremium'), isPrem));
        }
      }
    } catch (e) {
      console.warn('RTDB student update notice:', e);
    }

    // Leaderboard sync
    const newName = (student.name || currentStudent?.name || '').trim();
    if (newName && previousName && newName !== previousName.trim()) {
      if (effectiveUid) writes.push(setDoc(doc(db, 'leaderboard', effectiveUid), { name: newName, lastUpdatedMillis: nowMillis }, { merge: true }));
      if (safeEmailKey) writes.push(setDoc(doc(db, 'leaderboard', safeEmailKey), { name: newName, lastUpdatedMillis: nowMillis }, { merge: true }));
    }

    await Promise.all(writes).catch(e => console.warn('updateStudent sync error:', e));

    setTimeout(() => {
      pendingStudentOverrides.current.delete(effectiveUid);
    }, 5000);
  };

  const togglePremium = async (uid: string, current: boolean, studentEmail?: string, studentId?: string) => {
    const newStatus = !current;
    const now = Date.now();

    const target = students.find(s => s.uid === uid || (studentEmail && s.email?.toLowerCase() === studentEmail.toLowerCase()));
    const effectiveEmail = (studentEmail || target?.email || '').toLowerCase().trim();
    const effectiveUid   = uid || target?.uid || '';
    const sid            = studentId || target?.formattedStudentId || target?.studentId || '';
    const safeUidKey     = toSafeKey(effectiveUid);
    const safeEmailKey   = toSafeEmailKey(effectiveEmail);

    // 1. Optimistic Local State Update (keeps active session alive while updating premium status in real time)
    setStudents(prev => prev.map(s => {
      if (s.uid === effectiveUid || (effectiveEmail && s.email?.toLowerCase() === effectiveEmail)) {
        return { ...s, isPremium: newStatus, isForceLoggedOut: false, lastUpdatedMillis: now };
      }
      return s;
    }));

    // Ensure Firebase Auth session is active before RTDB write so write permissions are never denied
    if (!auth.currentUser) {
      try {
        await signInWithEmailAndPassword(auth, ADMIN_IDENTIFIER, 'Ullas@17082006');
      } catch (authErr) {
        console.warn('Admin auth retry notice before RTDB write:', authErr);
      }
    }

    // 1. Prepare Update Data (keeps student's active session intact while updating premium status)
    const updatePayload = {
      isPremium: Boolean(newStatus),
      premium: Boolean(newStatus),
      plan: newStatus ? 'PREMIUM' : 'FREE',
      accountType: newStatus ? 'PREMIUM' : 'FREE',
      isForceLoggedOut: false,
      forceLogout: false,
      status: "ACTIVE", // Ensures account is ACTIVE and not BLOCKED
      accountStatus: "ACTIVE",
      sessionValid: true,
      lastUpdatedMillis: now
    };

    const premStudentDoc = {
      uid: effectiveUid,
      email: effectiveEmail,
      studentId: sid,
      isPremium: Boolean(newStatus),
      premium: Boolean(newStatus),
      isForceLoggedOut: false,
      status: "ACTIVE",
      lastUpdatedMillis: now
    };

    // Build comprehensive key set covering all potential identifier keys used by student app
    const keysToUpdate = new Set<string>();
    if (effectiveUid) {
      keysToUpdate.add(toSafeKey(effectiveUid));
      keysToUpdate.add(toSafeKey(effectiveUid).toLowerCase());
    }
    if (effectiveEmail) {
      keysToUpdate.add(toSafeEmailKey(effectiveEmail));
      keysToUpdate.add(toSafeKey(effectiveEmail));
    }
    if (sid) {
      keysToUpdate.add(toSafeKey(sid));
      keysToUpdate.add(toSafeKey(sid).toLowerCase());
      keysToUpdate.add(toSafeKey(sid.replace(/-/g, '')));
      keysToUpdate.add(toSafeKey(sid.replace(/-/g, '')).toLowerCase());
    }

    // Status node payload for RTDB — updates premium status in real time without logging student out
    const statusData = {
      isForceLoggedOut: false,
      forceLogout: false,
      isBlocked: false,
      blocked: false,
      status: "ACTIVE",
      isPremium: Boolean(newStatus),
      updatedAt: now,
      lastUpdatedMillis: now
    };

    // 2. Realtime Database (RTDB) Instant Real-Time Premium Sync (< 50ms)
    const rtdbWrites: Promise<any>[] = [];
    try {
      for (const k of keysToUpdate) {
        // Update Premium Node
        rtdbWrites.push(rtdbSet(ref(rtdb, 'user_premium/' + k), Boolean(newStatus)));
        rtdbWrites.push(rtdbSet(ref(rtdb, 'users/' + k + '/isPremium'), Boolean(newStatus)));
        rtdbWrites.push(rtdbSet(ref(rtdb, 'users/' + k + '/isForceLoggedOut'), false));
        // Update Status Node (keeps student signed in)
        rtdbWrites.push(rtdbSet(ref(rtdb, 'user_status/' + k), statusData));
      }
    } catch (rtdbErr) {
      console.warn('RTDB user_premium and user_status update notice:', rtdbErr);
    }

    // 3. Cloud Firestore Persistent Storage (SetOptions.merge: true is mandatory)
    const fsWrites: Promise<any>[] = [];
    if (effectiveUid) {
      fsWrites.push(setDoc(doc(db, 'users', effectiveUid), updatePayload, { merge: true }));
      fsWrites.push(setDoc(doc(db, 'user_profiles', effectiveUid), updatePayload, { merge: true }));
    }
    if (safeEmailKey && safeEmailKey !== effectiveUid) {
      fsWrites.push(setDoc(doc(db, 'users', safeEmailKey), updatePayload, { merge: true }));
      fsWrites.push(setDoc(doc(db, 'user_profiles', safeEmailKey), updatePayload, { merge: true }));
    }
    if (effectiveEmail) {
      fsWrites.push(setDoc(doc(db, 'user_accounts', effectiveEmail), updatePayload, { merge: true }));
      if (safeEmailKey && safeEmailKey !== effectiveEmail) {
        fsWrites.push(setDoc(doc(db, 'user_accounts', safeEmailKey), updatePayload, { merge: true }));
      }
    }

    // premium_students collection handling:
    // When Granting: Register student in premium_students
    // When Revoking: Purge student from premium_students registry so any exists() check or query is invalidated
    if (newStatus) {
      if (effectiveUid) {
        fsWrites.push(setDoc(doc(db, 'premium_students', effectiveUid), premStudentDoc, { merge: true }));
      }
      if (safeEmailKey && safeEmailKey !== effectiveUid) {
        fsWrites.push(setDoc(doc(db, 'premium_students', safeEmailKey), premStudentDoc, { merge: true }));
      }
      if (effectiveEmail) {
        fsWrites.push(setDoc(doc(db, 'premium_students', effectiveEmail), premStudentDoc, { merge: true }));
      }
    } else {
      if (effectiveUid) {
        fsWrites.push(deleteDoc(doc(db, 'premium_students', effectiveUid)).catch(() => {}));
      }
      if (safeEmailKey) {
        fsWrites.push(deleteDoc(doc(db, 'premium_students', safeEmailKey)).catch(() => {}));
      }
      if (effectiveEmail) {
        fsWrites.push(deleteDoc(doc(db, 'premium_students', effectiveEmail)).catch(() => {}));
      }
      if (sid) {
        fsWrites.push(deleteDoc(doc(db, 'premium_students', toSafeKey(sid))).catch(() => {}));
        fsWrites.push(deleteDoc(doc(db, 'premium_students', toSafeKey(sid).toLowerCase())).catch(() => {}));
      }
    }

    await Promise.all([...rtdbWrites, ...fsWrites]).catch(e => console.warn('Premium toggle sync error:', e));

    // 4. Send Broadcast Notification
    if (newStatus) {
      await sendBroadcast({
        title: '👑 Premium Access Granted!',
        message: 'Your KCET Gen Z account has been upgraded to Premium by Admin. Please log back in to activate your unlocked test series and predictor features.',
        type: 'PAYMENT',
        actionType: 'NAV_PROFILE',
        targetUserId: effectiveUid,
        targetUserEmail: effectiveEmail
      });
    } else {
      await sendBroadcast({
        title: 'Premium Access Revoked',
        message: 'Your KCET Gen Z Premium access has been set to Free plan by Admin. Please log back in.',
        type: 'PAYMENT',
        actionType: 'NAV_PROFILE',
        targetUserId: effectiveUid,
        targetUserEmail: effectiveEmail
      });
    }
  };

      const blockStudent = async (uid: string, reason: string, studentEmail?: string) => {
    const target = students.find(s => s.uid === uid || (studentEmail && s.email?.toLowerCase() === studentEmail.toLowerCase()));
    await updateStudent({
      uid,
      email: studentEmail || target?.email || '',
      isBlocked: true,
      blockReason: reason,
      isForceLoggedOut: true
    });
  };

  const unblockStudent = async (uid: string, studentEmail?: string) => {
    const target = students.find(s => s.uid === uid || (studentEmail && s.email?.toLowerCase() === studentEmail.toLowerCase()));
    await updateStudent({
      uid,
      email: studentEmail || target?.email || '',
      isBlocked: false,
      blockReason: ''
    });
  };

  const forceLogoutStudent = async (uid: string, studentEmail?: string) => {
    const target = students.find(s => s.uid === uid || (studentEmail && s.email?.toLowerCase() === studentEmail.toLowerCase()));
    await updateStudent({
      uid,
      email: studentEmail || target?.email || '',
      isForceLoggedOut: true
    });
  };

  const forceLogoutAllStudents = async () => {
    setStudents(prev => prev.map(s => ({ ...s, isForceLoggedOut: true })));
    for (const s of students) {
      try {
        await updateDoc(doc(db, 'users', s.uid), { isForceLoggedOut: true });
        const safeK   = toSafeKey(s.uid);
        const safeKL  = safeK.toLowerCase();
        const safeEm  = toSafeEmailKey(s.email);
        if (safeK) await rtdbSet(ref(rtdb, 'user_status/' + safeK + '/isForceLoggedOut'), true);
        if (safeKL && safeKL !== safeK) await rtdbSet(ref(rtdb, 'user_status/' + safeKL + '/isForceLoggedOut'), true);
        if (safeEm) await rtdbSet(ref(rtdb, 'user_status/' + safeEm + '/isForceLoggedOut'), true);
      } catch (e) {}
    }
    try {
      await rtdbSet(ref(rtdb, 'system_config/force_logout_all'), true);
    } catch (e) {}
  };

  const deleteStudentPermanently = async (uid: string, email: string) => {
    const student = students.find(s => s.uid === uid || (email && s.email?.toLowerCase() === email.toLowerCase()));
    const effectiveName = student?.name || 'Student';
    const effectiveEmail = (email || student?.email || '').toLowerCase().trim();
    const effectiveUid   = uid || student?.uid || '';
    const safeUidKey     = toSafeKey(effectiveUid);
    const safeUidLower   = safeUidKey.toLowerCase();
    const safeEmailKey   = toSafeEmailKey(effectiveEmail);
    const safeEmailLower = safeEmailKey.toLowerCase();

    // 1. Immediate in-memory & local storage sync so page refresh NEVER revives the student
    setStudents(prev => {
      const filtered = prev.filter(s => {
        const sUid = (s.uid || '').trim();
        const sEmail = (s.email || '').toLowerCase().trim();
        if (effectiveUid && (sUid === effectiveUid || sUid.toLowerCase() === effectiveUid.toLowerCase())) return false;
        if (effectiveEmail && sEmail === effectiveEmail) return false;
        return true;
      });
      try {
        localStorage.setItem('kcet_admin_cached_students', JSON.stringify(filtered));
      } catch (e) {}
      return filtered;
    });

    const deletedEntry: DeletedStudent = {
      uid: effectiveUid,
      email: effectiveEmail,
      name: effectiveName,
      deletedAt: Date.now()
    };
    setDeletedStudents(prev => [deletedEntry, ...prev]);

    // Persist to local storage deleted blacklist immediately
    try {
      const rawDel = localStorage.getItem('kcet_admin_deleted_students');
      const delArr = rawDel ? JSON.parse(rawDel) : [];
      const newDelSet = new Set<string>(Array.isArray(delArr) ? delArr : []);
      if (effectiveUid) {
        newDelSet.add(effectiveUid);
        newDelSet.add(effectiveUid.toLowerCase());
      }
      if (effectiveEmail) {
        newDelSet.add(effectiveEmail);
        newDelSet.add(effectiveEmail.toLowerCase());
        newDelSet.add(toSafeKey(effectiveEmail));
      }
      if (safeEmailKey) {
        newDelSet.add(safeEmailKey);
        newDelSet.add(safeEmailLower);
      }
      if (student?.studentId) {
        newDelSet.add(student.studentId);
        newDelSet.add(student.studentId.toLowerCase());
      }
      if (student?.formattedStudentId) {
        newDelSet.add(student.formattedStudentId);
        newDelSet.add(student.formattedStudentId.toLowerCase());
      }
      localStorage.setItem('kcet_admin_deleted_students', JSON.stringify(Array.from(newDelSet)));
    } catch (e) {}

    // 2. Cloud Firestore Multi-Collection Cleanup
    const fsTasks: Promise<any>[] = [];
    if (effectiveUid) {
      fsTasks.push(deleteDoc(doc(db, 'users', effectiveUid)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'user_profiles', effectiveUid)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'user_accounts', effectiveUid)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'leaderboard', effectiveUid)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'blocked_users', effectiveUid)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'blocked_students', effectiveUid)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'premium_students', effectiveUid)).catch(() => {}));
      fsTasks.push(setDoc(doc(db, 'deleted_students', effectiveUid), {
        uid: effectiveUid,
        email: effectiveEmail,
        name: effectiveName,
        deletedAtMillis: Date.now()
      }));
    }
    if (safeEmailKey && safeEmailKey !== effectiveUid) {
      fsTasks.push(deleteDoc(doc(db, 'users', safeEmailKey)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'user_profiles', safeEmailKey)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'user_accounts', safeEmailKey)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'user_accounts', safeEmailLower)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'leaderboard', safeEmailKey)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'blocked_users', safeEmailKey)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'blocked_students', safeEmailKey)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'premium_students', safeEmailKey)).catch(() => {}));
      fsTasks.push(setDoc(doc(db, 'deleted_students', safeEmailKey), {
        uid: effectiveUid,
        email: effectiveEmail,
        name: effectiveName,
        deletedAtMillis: Date.now()
      }));
    }
    if (effectiveEmail) {
      fsTasks.push(deleteDoc(doc(db, 'users', effectiveEmail)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'user_accounts', effectiveEmail)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'user_accounts', effectiveEmail.toLowerCase())).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'leaderboard', effectiveEmail)).catch(() => {}));
      fsTasks.push(deleteDoc(doc(db, 'premium_students', effectiveEmail)).catch(() => {}));
    }

    // 3. Clean test_results for student
    const studentResults = studentTestResults.filter(
      r => (effectiveUid && (r.studentUid === effectiveUid || r.userId === effectiveUid || (r.studentUid && r.studentUid.startsWith(effectiveUid)) || (r.userId && r.userId.startsWith(effectiveUid)))) ||
           (effectiveEmail && (r.studentEmail === effectiveEmail || r.userEmail === effectiveEmail))
    );
    for (const res of studentResults) {
      fsTasks.push(deleteDoc(doc(db, 'test_results', res.id)).catch(() => {}));
    }
    setStudentTestResults(prev => prev.filter(
      r => !((effectiveUid && (r.studentUid === effectiveUid || r.userId === effectiveUid || (r.studentUid && r.studentUid.startsWith(effectiveUid)) || (r.userId && r.userId.startsWith(effectiveUid)))) ||
             (effectiveEmail && (r.studentEmail === effectiveEmail || r.userEmail === effectiveEmail)))
    ));

    // 4. Realtime Database Cleanup (both exact case and lowercased)
    const rtdbTasks: Promise<any>[] = [];
    try {
      if (safeUidKey) {
        rtdbTasks.push(rtdbSet(ref(rtdb, 'users/' + safeUidKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'user_profiles/' + safeUidKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'user_accounts/' + safeUidKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'leaderboard/' + safeUidKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'liveXP/' + safeUidKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'user_status/' + safeUidKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'user_premium/' + safeUidKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'user_sessions/' + safeUidKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'blocked_users/' + safeUidKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'deleted_students/' + safeUidKey), true));

        if (safeUidLower !== safeUidKey) {
          rtdbTasks.push(rtdbSet(ref(rtdb, 'users/' + safeUidLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'user_profiles/' + safeUidLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'user_accounts/' + safeUidLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'leaderboard/' + safeUidLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'liveXP/' + safeUidLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'user_status/' + safeUidLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'user_premium/' + safeUidLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'user_sessions/' + safeUidLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'blocked_users/' + safeUidLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'deleted_students/' + safeUidLower), true));
        }
      }
      if (safeEmailKey) {
        rtdbTasks.push(rtdbSet(ref(rtdb, 'users/' + safeEmailKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'user_profiles/' + safeEmailKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'user_accounts/' + safeEmailKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'leaderboard/' + safeEmailKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'liveXP/' + safeEmailKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'user_status/' + safeEmailKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'user_premium/' + safeEmailKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'user_sessions/' + safeEmailKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'blocked_users/' + safeEmailKey), null));
        rtdbTasks.push(rtdbSet(ref(rtdb, 'deleted_students/' + safeEmailKey), true));

        if (safeEmailLower !== safeEmailKey) {
          rtdbTasks.push(rtdbSet(ref(rtdb, 'users/' + safeEmailLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'user_profiles/' + safeEmailLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'user_accounts/' + safeEmailLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'leaderboard/' + safeEmailLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'liveXP/' + safeEmailLower), null));
          rtdbTasks.push(rtdbSet(ref(rtdb, 'deleted_students/' + safeEmailLower), true));
        }
      }
    } catch (e) {
      console.warn('RTDB student deletion cleanup notice:', e);
    }

    await Promise.all([...fsTasks, ...rtdbTasks]).catch(e => console.warn('Student permanent delete error:', e));
    notifySuccess('Student record permanently deleted across all databases and synced with App.', 'Account Terminated');
  };

    // Student Test Results
  const saveTestResult = async (res: StudentTestResult) => {
    const enriched: any = {
      ...res,
      id: res.id,
      userId: res.studentUid || (res as any).userId || '',
      studentUid: res.studentUid || (res as any).userId || '',
      userName: res.studentName || (res as any).userName || 'Student',
      studentName: res.studentName || (res as any).userName || 'Student',
      userEmail: (res.studentEmail || (res as any).userEmail || '').toLowerCase(),
      studentEmail: (res.studentEmail || (res as any).userEmail || '').toLowerCase(),
      studentId: res.studentId || '',
      testName: res.testTitle || (res as any).testName || 'Unnamed Test',
      testTitle: res.testTitle || (res as any).testName || 'Unnamed Test',
      totalQuestions: res.maxScore || (res as any).totalQuestions || 20,
      maxScore: res.maxScore || (res as any).totalQuestions || 20,
      score: Number(res.score || 0),
      timestamp: res.timestamp || Date.now()
    };

    setStudentTestResults(prev => {
      const idx = prev.findIndex(r => r.id === res.id);
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = enriched;
        return u;
      }
      return [enriched, ...prev];
    });

    const tasks: Promise<any>[] = [
      setDoc(doc(db, 'test_results', res.id), enriched, { merge: true })
    ];
    if (enriched.userId) {
      tasks.push(setDoc(doc(db, 'users', enriched.userId, 'test_results', res.id), enriched, { merge: true }).catch(() => {}));
    }
    await Promise.all(tasks).catch(e => console.warn('Saved test result sync notice:', e));
    notifySuccess('Test result saved and synced with student account.', 'Scores Updated');
  };
  const deleteTestResult = async (id: string) => {
    setStudentTestResults(prev => prev.filter(r => r.id !== id));
    try {
      await deleteDoc(doc(db, 'test_results', id));
    } catch (e) {
      console.warn('Deleted test result locally', e);
    }
  };
  // 9. Helplines
  const saveHelpline = async (h: Helpline) => {
    setHelplines(prev => {
      const idx = prev.findIndex(item => item.id === h.id);
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = h;
        return u;
      }
      return [h, ...prev];
    });
    try {
      await setDoc(doc(db, 'helplines', h.id), h);
    } catch (e) {
      console.warn('Saved helpline locally', e);
    }
  };
  const deleteHelpline = async (id: string) => {
    setHelplines(prev => prev.filter(h => h.id !== id));
    try {
      await deleteDoc(doc(db, 'helplines', id));
    } catch (e) {
      console.warn('Deleted helpline locally', e);
    }
  };
  // 10. Receipts
  const approveReceipt = async (receipt: PaymentReceipt) => {
    const now = Date.now();
    const updated: PaymentReceipt = {
      ...receipt,
      status: 'VERIFIED',
      verifiedAtTimestamp: now
    };
    setReceipts(prev => prev.map(r => r.receiptId === receipt.receiptId ? updated : r));

    // Automatically grant premium to student across RTDB & Firestore
    const targetUid = receipt.userId || (students.find(s => s.email.toLowerCase() === receipt.userEmail.toLowerCase())?.uid || '');
    if (targetUid) {
      await togglePremium(targetUid, false, receipt.userEmail);
    }

    try {
      await setDoc(doc(db, 'payment_receipts', receipt.receiptId), {
        ...updated,
        verifiedAtMillis: now
      }, { merge: true });

      // Send confirmation broadcast
      await sendBroadcast({
        title: '💳 Payment Verified!',
        message: 'Your payment receipt has been approved. Premium test series unlocked!',
        type: 'PAYMENT',
        actionType: 'NAV_PRACTICE',
        targetUserId: targetUid,
        targetUserEmail: receipt.userEmail
      });
    } catch (e) {
      console.warn('Approved receipt locally', e);
    }
  };
  const rejectReceipt = async (receiptId: string, reason: string) => {
    const target = receipts.find(r => r.receiptId === receiptId);
    if (!target) return;
    const targetUid = target.userId || (students.find(s => s.email?.toLowerCase() === target.userEmail?.toLowerCase())?.uid || '');
    const updated: PaymentReceipt = {
      ...target,
      status: 'REJECTED',
      rejectionReason: reason
    };
    setReceipts(prev => prev.map(r => r.receiptId === receiptId ? updated : r));
    // Send push notification about rejection
    await sendBroadcast({
      title: 'Payment Verification Notice',
      message: `Your payment receipt of ?${target.amountPaid} was rejected. Reason: ${reason}. Please resubmit in the Profile tab.`,
      type: 'PAYMENT',
      actionType: 'NAV_PROFILE',
      targetUserId: targetUid,
      targetUserEmail: target.userEmail
    });
    try {
      await setDoc(doc(db, 'payment_receipts', receiptId), updated);
    } catch (e) {
      console.warn('Rejected receipt locally', e);
    }
  };
  const deleteReceipt = async (receiptId: string) => {
    const cleanId = (receiptId || '').trim();
    if (!cleanId) {
      notifyError('Invalid receipt ID.');
      return;
    }

    try {
      const deletedIds = new Set<string>([cleanId]);
      const deleteTasks: Promise<void>[] = [
        deleteDoc(doc(db, 'payment_receipts', cleanId))
      ];

      // Also delete any matching records stored under a random Firestore doc ID
      const matchingSnap = await getDocs(
        query(collection(db, 'payment_receipts'), where('receiptId', '==', cleanId))
      );
      matchingSnap.forEach((docSnap) => {
        if (!deletedIds.has(docSnap.id)) {
          deletedIds.add(docSnap.id);
          deleteTasks.push(deleteDoc(doc(db, 'payment_receipts', docSnap.id)));
        }
      });

      await Promise.all(deleteTasks);

      setReceipts(prev => prev.filter(r => r.receiptId !== cleanId && !deletedIds.has(r.receiptId)));
      notifySuccess(`Receipt #${cleanId} permanently deleted.`, 'Receipt Deleted');
    } catch (e: any) {
      console.error('Failed to delete receipt:', e);
      notifyError(e?.message || 'Failed to delete payment receipt from Firebase.', 'Delete Failed');
      throw e;
    }
  };
  // 11. Colleges & Cutoffs (1:1 parity with Android FirebaseService.saveCollege/deleteCollege/saveBranchCutoff)
  const saveCollege = async (c: College) => {
    const id = (c.id || '').trim() || `col_${Date.now()}`;
    const cleanCollege: College = { ...c, id };
    setColleges(prev => {
      const idx = prev.findIndex(item => item.id === id);
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = cleanCollege;
        return u;
      }
      return [cleanCollege, ...prev];
    });
    try {
      const docMap: Record<string, any> = {
        id,
        name: cleanCollege.name || '',
        code: cleanCollege.code || '',
        district: cleanCollege.district || '',
        collegeType: cleanCollege.collegeType || '',
        imageResUrl: cleanCollege.imageResUrl || '',
        logoResUrl: cleanCollege.logoResUrl || '',
        naacGrade: cleanCollege.naacGrade || '',
        nirfRank: Number(cleanCollege.nirfRank) || 0,
        tuitionFeePerYear: Number(cleanCollege.tuitionFeePerYear) || 0,
        hostelFeePerYear: Number(cleanCollege.hostelFeePerYear) || 0,
        highestPackageLpa: Number(cleanCollege.highestPackageLpa) || 0,
        avgPackageLpa: Number(cleanCollege.avgPackageLpa) || 0,
        placementPercentage: Number(cleanCollege.placementPercentage) || 0,
        topRecruiters: Array.isArray(cleanCollege.topRecruiters) ? cleanCollege.topRecruiters : [],
        studentRating: Number(cleanCollege.studentRating) || 0,
        hasHostel: Boolean(cleanCollege.hasHostel),
        websiteUrl: cleanCollege.websiteUrl || '',
        mapLocationQuery: cleanCollege.mapLocationQuery || '',
        distanceKmFromBlr: Number(cleanCollege.distanceKmFromBlr) || 0,
        brochureUrl: cleanCollege.brochureUrl || '',
        cutoffRank: Number(cleanCollege.cutoffRank) || 0,
      };
      if (cleanCollege.categoryCutoffs) {
        docMap.categoryCutoffs = cleanCollege.categoryCutoffs;
      }
      await setDoc(doc(db, 'colleges', id), docMap);
    } catch (e) {
      console.warn('Saved college locally', e);
    }
  };
  const deleteCollege = async (id: string) => {
    if (!id) return;
    setColleges(prev => prev.filter(c => c.id !== id));
    setCutoffs(prev => prev.filter(cut => cut.collegeId !== id));
    try {
      await deleteDoc(doc(db, 'colleges', id));
      // Clean up any branch_cutoffs associated with this recommendation college
      const qSnap = await getDocs(query(collection(db, 'branch_cutoffs'), where('collegeId', '==', id)));
      for (const d of qSnap.docs) {
        await deleteDoc(d.ref).catch(() => {});
      }
    } catch (e) {
      console.warn('Deleted college locally', e);
    }
  };
  const saveCutoff = async (cutoff: BranchCutoff) => {
    const cleanBranch = (cutoff.branchCode || '').toUpperCase().trim() || 'ALL';
    const docId = `${cutoff.collegeId}_${cleanBranch}`;

    const categoryMap: Record<string, number> = {};
    Object.entries(cutoff.categoryCutoffs || {}).forEach(([k, v]) => {
      const num = Number(v);
      if (num > 0) categoryMap[k.toUpperCase().trim()] = num;
    });

    const payload = {
      collegeId: cutoff.collegeId,
      branchCode: cleanBranch,
      branchName: cutoff.branchName || cleanBranch,
      categoryCutoffs: categoryMap,
      lastUpdated: Date.now()
    };

    // Update local state and persistent storage
    setCutoffs(prev => {
      const idx = prev.findIndex(item => item.id === docId || (item.collegeId === cutoff.collegeId && item.branchCode === cleanBranch));
      let updated: BranchCutoff[];
      const item: BranchCutoff = {
        id: docId,
        collegeId: cutoff.collegeId,
        branchCode: cleanBranch,
        branchName: cutoff.branchName || cleanBranch,
        categoryCutoffs: categoryMap
      };

      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = item;
      } else {
        updated = [item, ...prev];
      }
      try { localStorage.setItem('kcet_admin_cutoffs', JSON.stringify(updated)); } catch (e) {}
      return updated;
    });

    // Writes to the exact Firestore path /branch_cutoffs/{collegeId}_{branchCode} used by Android
    await setDoc(doc(db, 'branch_cutoffs', docId), payload);

    // Side effect matching Android FirebaseService.saveBranchCutoff: update GM cutoffRank & categoryCutoffs on colleges/{collegeId}
    const gm = categoryMap['GM'];
    if (gm && gm > 0 && cutoff.collegeId) {
      try {
        await updateDoc(doc(db, 'colleges', cutoff.collegeId), {
          cutoffRank: gm,
          categoryCutoffs: categoryMap
        });
      } catch (e) {}
    }
  };

  const deleteCutoff = async (id: string, collegeId?: string, branchCode?: string) => {
    let docId = id;
    const cleanBranch = (branchCode || '').toUpperCase().trim();
    if (collegeId && cleanBranch) {
      docId = `${collegeId}_${cleanBranch}`;
    } else if (!docId.includes('_')) {
      const target = cutoffs.find(c => c.id === id);
      if (target) {
        docId = `${target.collegeId}_${target.branchCode.toUpperCase().trim()}`;
      }
    }

    setCutoffs(prev => {
      const updated = prev.filter(c => c.id !== id && c.id !== docId);
      try { localStorage.setItem('kcet_admin_cutoffs', JSON.stringify(updated)); } catch (e) {}
      return updated;
    });

    await deleteDoc(doc(db, 'branch_cutoffs', docId));
    if (collegeId && cleanBranch) {
      const strippedId = `${collegeId.replace(/^col_/, '')}_${cleanBranch}`;
      if (strippedId !== docId) {
        try { await deleteDoc(doc(db, 'branch_cutoffs', strippedId)); } catch (e) {}
      }
    }
    if (docId !== id) {
      try { await deleteDoc(doc(db, 'branch_cutoffs', id)); } catch (e) {}
    }
  };
  // 12. Branch Explorer (1:1 parity with Android FirebaseService.saveBranch / saveBranchExplorerEntry / saveBranchExplorerControl)
  const saveBranch = async (b: EngineeringBranch) => {
    const cleanCode = (b.branchCode || '').toUpperCase().trim();
    const id = (b.id || '').trim() || `br_${cleanCode.toLowerCase()}_${Date.now()}`;
    const payload = {
      id,
      entryType: 'BRANCH',
      branchCode: cleanCode,
      branchName: (b.branchName || '').trim(),
      iconEmoji: (b.iconEmoji || '').trim() || '💻',
      category: (b.category || '').trim(),
      overview: (b.overview || '').trim(),
      futureDemandLevel: (b.futureDemandLevel || '').trim(),
      futureScope: (b.futureScope || '').trim(),
      careerOpportunities: Array.isArray(b.careerOpportunities) ? b.careerOpportunities : [],
      higherStudiesOptions: Array.isArray(b.higherStudiesOptions) ? b.higherStudiesOptions : [],
      requiredSkills: Array.isArray(b.requiredSkills) ? b.requiredSkills : [],
      avgStartingSalaryLpa: Number(b.avgStartingSalaryLpa) || 0,
      topOfferingCollegesCount: 0,
      districtOrPlace: '',
      updatedAtMillis: Date.now(),
    };
    setBranches(prev => {
      const idx = prev.findIndex(item => item.id === id);
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = { ...b, id, branchCode: cleanCode };
        return u;
      }
      return [{ ...b, id, branchCode: cleanCode }, ...prev];
    });
    try {
      await setDoc(doc(db, 'engineering_branches', id), payload);
    } catch (e) {
      console.warn('Saved branch locally', e);
    }
  };
  const deleteBranch = async (id: string) => {
    setBranches(prev => prev.filter(b => b.id !== id));
    try {
      await deleteDoc(doc(db, 'engineering_branches', id));
    } catch (e) {
      console.warn('Deleted branch locally', e);
    }
  };

  const saveBranchExplorerEntry = async (entry: BranchExplorerCollegeEntry): Promise<boolean> => {
    const cleanCode = (entry.branchCode || '').toUpperCase().trim();
    const id = (entry.id || '').trim() || `bec_${cleanCode.toLowerCase()}_${Date.now()}`;
    const nowMs = Date.now();
    const cleanCutoffs: Record<string, number> = {};
    Object.entries(entry.categoryCutoffs || {}).forEach(([k, val]) => {
      const num = Number(val);
      if (num > 0) cleanCutoffs[k.toUpperCase().trim()] = num;
    });
    const payload = {
      id,
      entryType: 'COLLEGE_ENTRY',
      branchCode: cleanCode,
      branchName: (entry.branchName || '').trim() || cleanCode,
      collegeName: (entry.collegeName || '').trim(),
      collegeCode: (entry.collegeCode || '').trim(),
      district: (entry.district || '').trim(),
      collegeType: (entry.collegeType || '').trim(),
      naacGrade: (entry.naacGrade || '').trim(),
      nirfRank: Number(entry.nirfRank) || 0,
      tuitionFeePerYear: Number(entry.tuitionFeePerYear) || 0,
      hostelFeePerYear: Number(entry.hostelFeePerYear) || 0,
      avgPackageLpa: Number(entry.avgPackageLpa) || 0,
      highestPackageLpa: Number(entry.highestPackageLpa) || 0,
      placementPercentage: Number(entry.placementPercentage) || 0,
      imageResUrl: (entry.imageResUrl || '').trim(),
      logoResUrl: '',
      websiteUrl: (entry.websiteUrl || '').trim(),
      mapLocationQuery: (entry.mapLocationQuery || '').trim(),
      brochureUrl: (entry.brochureUrl || '').trim(),
      overview: (entry.overview || '').trim(),
      admissionNote: (entry.admissionNote || '').trim(),
      categoryCutoffs: cleanCutoffs,
      updatedAtMillis: nowMs,
    };
    try {
      await setDoc(doc(db, 'engineering_branches', id), payload);
      return true;
    } catch (err: any) {
      console.error('saveBranchExplorerEntry error:', err);
      notifyError('Failed to save Branch Explorer entry: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  const deleteBranchExplorerEntry = async (id: string): Promise<boolean> => {
    setBranchExplorerEntries(prev => prev.filter(e => e.id !== id));
    try {
      await deleteDoc(doc(db, 'engineering_branches', id));
      return true;
    } catch (err: any) {
      console.error('deleteBranchExplorerEntry error:', err);
      notifyError('Failed to delete Branch Explorer entry: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  const saveBranchExplorerControl = async (config: BranchExplorerControlConfig): Promise<boolean> => {
    const nextConfig: BranchExplorerControlConfig = {
      ...config,
      updatedAtMillis: Date.now(),
    };
    setBranchExplorerControl(nextConfig);
    try {
      await setDoc(doc(db, 'admin_config', 'branch_explorer_control'), nextConfig);
      return true;
    } catch (err: any) {
      console.error('saveBranchExplorerControl error:', err);
      notifyError('Failed to save Branch Explorer controls: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  // ⚔️ 1 vs 1 Challenges Operations (Dual-Database Sync: Firestore + Realtime Database)
  const saveChallenge = async (challenge: OneVsOneChallenge) => {
    setChallenges(prev => {
      const idx = prev.findIndex(item => item.challengeId === challenge.challengeId);
      if (idx >= 0) {
        const u = [...prev];
        u[idx] = challenge;
        return u;
      }
      return [challenge, ...prev];
    });

    const tasks: Promise<any>[] = [
      setDoc(doc(db, 'one_vs_one_challenges', challenge.challengeId), challenge)
    ];
    try {
      tasks.push(rtdbSet(ref(rtdb, 'one_vs_one_challenges/' + challenge.challengeId), challenge));
    } catch (e) {}

    await Promise.all(tasks).catch(e => console.warn('Dual-sync saveChallenge error:', e));
  };

  const deleteChallenge = async (id: string) => {
    setChallenges(prev => prev.filter(c => c.challengeId !== id));

    // Two-step atomic deletion (Firestore 'challenges' + 'one_vs_one_challenges' + Realtime Database)
    const tasks: Promise<any>[] = [
      deleteDoc(doc(db, 'challenges', id)),
      deleteDoc(doc(db, 'one_vs_one_challenges', id)),
      setDoc(doc(db, 'deleted_challenges', id), {
        challengeId: id,
        deletedAtMillis: Date.now()
      })
    ];
    try {
      tasks.push(rtdbSet(ref(rtdb, 'challenges/' + id), null));
      tasks.push(rtdbSet(ref(rtdb, 'one_vs_one_challenges/' + id), null));
      tasks.push(rtdbSet(ref(rtdb, 'active_challenges/' + id), null));
    } catch (e) {}

    await Promise.all(tasks).catch(e => console.warn('Dual-sync deleteChallenge error:', e));
    notifySuccess('Challenge permanently deleted and synced with App.', 'Challenge Deleted');
  };

  const toggleQuestionSet = async (id: string, active: boolean) => {
    const idWithUnderscore = id.replace('-', '_');
    const idWithHyphen = id.replace('_', '-');

    setQuestionSets(prev => prev.map(s => 
      (s.id === id || s.id === idWithUnderscore || s.id === idWithHyphen || s.setId === idWithUnderscore || s.setId === idWithHyphen) 
        ? { ...s, isActive: active } 
        : s
    ));

    // Direct Firestore merge write to BOTH collections with BOTH ID formats (underscore & hyphen)
    // Ensures whether Android listens to 'challenge_question_sets' or 'challengeQuestionSets', it receives the update!
    const tasks: Promise<any>[] = [
      setDoc(doc(db, 'challenge_question_sets', idWithUnderscore), { isActive: active }, { merge: true }),
      setDoc(doc(db, 'challenge_question_sets', idWithHyphen), { isActive: active }, { merge: true }),
      setDoc(doc(db, 'challengeQuestionSets', idWithUnderscore), { isActive: active }, { merge: true }),
      setDoc(doc(db, 'challengeQuestionSets', idWithHyphen), { isActive: active }, { merge: true })
    ];

    await Promise.all(tasks).catch(e => console.warn('Toggle question set error:', e));
    notifySuccess('Question Set ' + idWithUnderscore + ' is now ' + (active ? 'ACTIVE' : 'DISABLED') + ' and synced with App.', 'Set Updated');
  };

  const updateChallengeSettings = async (settings: Partial<ChallengeSettings>) => {
    setChallengeSettings(prev => {
      const next = { ...prev, ...settings };
      const tasks: Promise<any>[] = [
        setDoc(doc(db, 'challenge_settings', 'global'), next, { merge: true })
      ];
      try {
        if (settings.liveChallengeEntryFee !== undefined) {
          tasks.push(rtdbSet(ref(rtdb, 'chatConfig/price'), Number(settings.liveChallengeEntryFee)));
        }
        // Unified Android RTDB sync: chatConfig/challengeSettings
        tasks.push(rtdbSet(ref(rtdb, 'chatConfig/challengeSettings'), {
          price: Number(next.liveChallengeEntryFee) || 50,
          durationSeconds: Number(next.durationSeconds) || 120,
          enabledSubjects: {
            PHYSICS: Boolean(next.physicsEnabled),
            CHEMISTRY: Boolean(next.chemistryEnabled),
            MATH: Boolean(next.mathEnabled),
            PCM: Boolean(next.pcmEnabled)
          }
        }));
        if (settings.durationHours !== undefined || settings.durationMinutes !== undefined) {
          tasks.push(rtdbSet(ref(rtdb, 'challengeConfig/timer'), {
            hours: next.durationHours,
            minutes: next.durationMinutes
          }));
        }
      } catch (e) {}
      Promise.all(tasks).catch(e => console.warn('Update challenge settings error:', e));
      return next;
    });
    notifySuccess('Challenge settings updated and broadcasted to all students.', 'Settings Synced');
  };

  // 🌐 Student Connect Moderation Actions (1:1 parity with Android MainViewModel + FirebaseRealtimeService)
  const setStudentConnectGlobalPause = async (
    paused: boolean,
    durationMinutes: number,
    reason: string
  ): Promise<boolean> => {
    const nowMs = Date.now() + serverTimeOffsetMs;
    const mins = Math.max(0, Math.floor(durationMinutes || 0));
    const nextConfig: StudentConnectControlConfig = paused
      ? {
          ...studentConnectControl,
          isChatPaused: true,
          pauseReason: reason.trim(),
          pauseEndsAtMillis: mins > 0 ? nowMs + mins * 60_000 : 0,
          pausedBy: 'KCET Admin',
          pausedByRole: 'ADMIN',
          updatedAtMillis: nowMs,
        }
      : {
          ...studentConnectControl,
          isChatPaused: false,
          pauseReason: '',
          pauseEndsAtMillis: 0,
          pausedBy: '',
          pausedByRole: '',
          updatedAtMillis: nowMs,
        };

    try {
      await rtdbSet(ref(rtdb, `${STUDENT_CONNECT_ROOT}/controls`), nextConfig);
      setStudentConnectControl(nextConfig);
      if (paused) {
        notifyWarning(
          mins > 0
            ? `Student Connect paused for ${mins} min.`
            : 'Student Connect paused manually until resumed.',
          'Chat Paused'
        );
      } else {
        notifySuccess('Student Connect messaging has been resumed.', 'Chat Active');
      }
      return true;
    } catch (err: any) {
      console.error('setStudentConnectGlobalPause error:', err);
      notifyError('Failed to update Student Connect pause state: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  const updateStudentConnectSettings = async (
    slowModeSeconds: number,
    pinnedNotice: string
  ): Promise<boolean> => {
    const nowMs = Date.now() + serverTimeOffsetMs;
    const nextConfig: StudentConnectControlConfig = {
      ...studentConnectControl,
      slowModeSeconds: Math.max(0, Number(slowModeSeconds) || 0),
      pinnedNotice: pinnedNotice.trim(),
      updatedAtMillis: nowMs,
    };

    try {
      await rtdbSet(ref(rtdb, `${STUDENT_CONNECT_ROOT}/controls`), nextConfig);
      setStudentConnectControl(nextConfig);
      notifySuccess('Slow mode and community notice updated across all students.', 'Settings Saved');
      return true;
    } catch (err: any) {
      console.error('updateStudentConnectSettings error:', err);
      notifyError('Failed to save Student Connect settings: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  const sendOfficialStudentConnectMessage = async (
    message: string,
    topicTag: string
  ): Promise<boolean> => {
    const trimmed = message.trim();
    if (!trimmed) return false;
    const nowMs = Date.now() + serverTimeOffsetMs;

    try {
      const msgListRef = ref(rtdb, `${STUDENT_CONNECT_ROOT}/messages`);
      const pushedRef = rtdbPush(msgListRef);
      const msgId = pushedRef.key || `admin_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
      const senderId = auth.currentUser?.uid || 'admin_ullas';

      // RTDB payload omits deliveredTo/readBy (Android uses maps or empty)
      const rtdbPayload = {
        messageId: msgId,
        chatId: 'student_connect_global',
        senderId,
        senderEmail: ADMIN_IDENTIFIER,
        senderName: 'KCET Admin',
        senderRole: 'ADMIN',
        senderTargetRank: '',
        topicTag: topicTag || 'General',
        message: trimmed,
        replyToMessageId: '',
        replyToSenderName: '',
        replyToPreview: '',
        isPinned: false,
        timestamp: nowMs,
        sentAt: nowMs,
        messageStatus: 'SENT',
      };

      // Firestore payload uses string[] for deliveredTo/readBy and serverTimestamp for sentAt
      const fsPayload = {
        ...rtdbPayload,
        sentAt: fsServerTimestamp(),
        deliveredTo: [],
        readBy: [],
      };

      await Promise.all([
        rtdbSet(ref(rtdb, `${STUDENT_CONNECT_ROOT}/messages/${msgId}`), rtdbPayload),
        setDoc(doc(db, FS_STUDENT_CONNECT_MESSAGES, msgId), fsPayload),
      ]);

      notifySuccess('Official ADMIN reply posted to Student Connect.', 'Message Sent');
      return true;
    } catch (err: any) {
      console.error('sendOfficialStudentConnectMessage error:', err);
      notifyError('Failed to post official reply: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  const deleteStudentConnectMessage = async (messageId: string): Promise<boolean> => {
    if (!messageId) return false;
    locallyDeletedStudentConnectIdsRef.current.add(messageId);
    setStudentConnectMessages((prev) => prev.filter((m) => m.messageId !== messageId));

    try {
      await Promise.all([
        rtdbRemove(ref(rtdb, `${STUDENT_CONNECT_ROOT}/messages/${messageId}`)).catch(() => {}),
        deleteDoc(doc(db, FS_STUDENT_CONNECT_MESSAGES, messageId)).catch(() => {}),
      ]);
      notifySuccess('Message permanently deleted from Student Connect.', 'Message Deleted');
      return true;
    } catch (err: any) {
      console.error('deleteStudentConnectMessage error:', err);
      notifyError('Failed to delete message: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  const togglePinStudentConnectMessage = async (
    messageId: string,
    isPinned: boolean
  ): Promise<boolean> => {
    if (!messageId) return false;
    setStudentConnectMessages((prev) =>
      prev.map((m) => (m.messageId === messageId ? { ...m, isPinned } : m))
    );

    try {
      await Promise.all([
        rtdbSet(ref(rtdb, `${STUDENT_CONNECT_ROOT}/messages/${messageId}/isPinned`), isPinned),
        updateDoc(doc(db, FS_STUDENT_CONNECT_MESSAGES, messageId), { isPinned }).catch(() => {}),
      ]);
      notifySuccess(isPinned ? 'Message pinned to Student Connect.' : 'Message unpinned.', isPinned ? 'Pinned' : 'Unpinned');
      return true;
    } catch (err: any) {
      console.error('togglePinStudentConnectMessage error:', err);
      notifyError('Failed to update pin status: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  const clearAllStudentConnectMessages = async (): Promise<boolean> => {
    try {
      studentConnectMessages.forEach((m) => locallyDeletedStudentConnectIdsRef.current.add(m.messageId));
      setStudentConnectMessages([]);

      // 1. Delete all Firestore docs in chunks of 400
      const snap = await getDocs(collection(db, FS_STUDENT_CONNECT_MESSAGES));
      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }

      // 2. Remove RTDB messages node
      await rtdbRemove(ref(rtdb, `${STUDENT_CONNECT_ROOT}/messages`));

      notifySuccess('All Student Connect messages have been permanently cleared.', 'Chat Cleared');
      return true;
    } catch (err: any) {
      console.error('clearAllStudentConnectMessages error:', err);
      notifyError('Failed to clear all messages: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  const blockStudentInConnectChat = async (params: {
    uid: string;
    email: string;
    name: string;
    isPermanent: boolean;
    durationMinutes: number;
    reason: string;
  }): Promise<boolean> => {
    const nowMs = Date.now() + serverTimeOffsetMs;
    const rawKey = (params.uid || params.email || params.name || '').trim();
    const blockKey = sanitizeStudentConnectBlockKey(rawKey);
    const mins = params.isPermanent ? 0 : Math.max(1, Math.floor(params.durationMinutes || 30));

    const payload: StudentConnectBlock = {
      blockKey,
      studentUid: params.uid || '',
      studentEmail: (params.email || '').toLowerCase().trim(),
      studentName: params.name || 'Student',
      reason: (params.reason || '').trim() || 'Spamming / nonsense messages in Student Connect',
      isPermanent: Boolean(params.isPermanent),
      durationMinutes: mins,
      blockedAtMillis: nowMs,
      blockedUntilMillis: params.isPermanent ? 0 : nowMs + mins * 60_000,
      blockedBy: 'KCET Admin',
      blockedByRole: 'ADMIN',
    };

    try {
      const tasks: Promise<any>[] = [
        rtdbSet(ref(rtdb, `${STUDENT_CONNECT_ROOT}/blocks/${blockKey}`), payload),
      ];

      if (params.isPermanent) {
        const memberRtdbKey = sanitizeRtdbKeyPreservingCase(params.uid || params.email || blockKey);
        tasks.push(rtdbRemove(ref(rtdb, `${STUDENT_CONNECT_ROOT}/members/${memberRtdbKey}`)).catch(() => {}));
        if (memberRtdbKey !== blockKey) {
          tasks.push(rtdbRemove(ref(rtdb, `${STUDENT_CONNECT_ROOT}/members/${blockKey}`)).catch(() => {}));
        }
        if (params.uid) {
          tasks.push(
            setDoc(
              doc(db, FS_STUDENT_CONNECT_MEMBERS, params.uid),
              { isActive: false, lastActiveAt: nowMs },
              { merge: true }
            ).catch(() => {})
          );
        }
      }

      await Promise.all(tasks);
      notifyWarning(
        params.isPermanent
          ? `${payload.studentName} permanently blocked from Student Connect.`
          : `${payload.studentName} muted for ${mins} minutes.`,
        params.isPermanent ? 'Student Blocked' : 'Student Muted'
      );
      return true;
    } catch (err: any) {
      console.error('blockStudentInConnectChat error:', err);
      notifyError('Failed to block student: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  const unblockStudentInConnectChat = async (blockKey: string): Promise<boolean> => {
    if (!blockKey) return false;
    try {
      await rtdbRemove(ref(rtdb, `${STUDENT_CONNECT_ROOT}/blocks/${blockKey}`));
      setStudentConnectBlocks((prev) => prev.filter((b) => b.blockKey !== blockKey));
      notifySuccess('Student unblocked and restored to Student Connect.', 'Student Unblocked');
      return true;
    } catch (err: any) {
      console.error('unblockStudentInConnectChat error:', err);
      notifyError('Failed to unblock student: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  const deleteStudentConnectMessagesByStudent = async (
    uid: string,
    email: string
  ): Promise<number> => {
    const cleanUid = (uid || '').trim().toLowerCase();
    const cleanEmail = (email || '').trim().toLowerCase();

    const matching = studentConnectMessages.filter((m) => {
      const mUid = (m.senderId || '').trim().toLowerCase();
      const mEmail = (m.senderEmail || '').trim().toLowerCase();
      return (cleanUid && mUid === cleanUid) || (cleanEmail && mEmail === cleanEmail);
    });

    if (matching.length === 0) {
      notifyInfo('No messages found for this student in Student Connect.', 'Nothing to Purge');
      return 0;
    }

    try {
      const rtdbUpdates: Record<string, null> = {};
      matching.forEach((m) => {
        locallyDeletedStudentConnectIdsRef.current.add(m.messageId);
        rtdbUpdates[m.messageId] = null;
      });
      setStudentConnectMessages((prev) =>
        prev.filter((m) => !locallyDeletedStudentConnectIdsRef.current.has(m.messageId))
      );

      // Firestore chunked batch delete (chunks of 400)
      for (let i = 0; i < matching.length; i += 400) {
        const batch = writeBatch(db);
        matching.slice(i, i + 400).forEach((m) => {
          batch.delete(doc(db, FS_STUDENT_CONNECT_MESSAGES, m.messageId));
        });
        await batch.commit();
      }

      // RTDB multi-path null update
      await rtdbUpdate(ref(rtdb, `${STUDENT_CONNECT_ROOT}/messages`), rtdbUpdates);

      notifySuccess(
        `Purged ${matching.length} message(s) by this student from Student Connect.`,
        'Messages Purged'
      );
      return matching.length;
    } catch (err: any) {
      console.error('deleteStudentConnectMessagesByStudent error:', err);
      notifyError('Failed to purge student messages: ' + (err?.message || 'Unknown error'));
      return 0;
    }
  };

  // 💰 Admin Pricing & Offer Management (Dual-sync: Firestore + RTDB admin_config/pricing)
  const updateAdminPricingOffer = async (
    target: 'liveChat' | 'subscription',
    fromPrice: number,
    toPrice: number,
    offerDays: number,
    offerReason: string
  ): Promise<boolean> => {
    const safeNew = Math.max(1, Math.floor(toPrice || 0));
    const safeOrig = Math.max(safeNew, Math.floor(fromPrice || safeNew));
    const safeDays = Math.max(0, Math.floor(offerDays || 0));
    const cleanReason = (offerReason || '').trim();
    const nowMs = Date.now() + serverTimeOffsetMs;
    const endsAt = safeDays > 0 ? nowMs + safeDays * 86_400_000 : 0;

    const nextPricing: AdminPricingConfig =
      target === 'liveChat'
        ? {
            ...adminPricing,
            liveChatPrice: safeNew,
            liveChatOriginalPrice: safeOrig,
            liveChatOfferDays: safeDays,
            liveChatOfferEndsAtMillis: endsAt,
            liveChatOfferReason: cleanReason,
            updatedAtMillis: Date.now(),
          }
        : {
            ...adminPricing,
            subscriptionPrice: safeNew,
            subscriptionOriginalPrice: safeOrig,
            subscriptionOfferDays: safeDays,
            subscriptionOfferEndsAtMillis: endsAt,
            subscriptionOfferReason: cleanReason,
            updatedAtMillis: Date.now(),
          };

    try {
      setAdminPricing(nextPricing);
      await Promise.all([
        rtdbSet(ref(rtdb, 'admin_config/pricing'), nextPricing),
        setDoc(doc(db, 'admin_config', 'pricing'), nextPricing),
      ]);
      notifySuccess(
        target === 'liveChat'
          ? `Live Chat updated to ₹${safeNew} across all student accounts!`
          : `Premium Pass updated to ₹${safeNew} across all student accounts!`,
        'Pricing Synced'
      );
      return true;
    } catch (err: any) {
      console.error('updateAdminPricingOffer error:', err);
      notifyError('Failed to update pricing: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };

  // 📊 Previous Year Cutoff Documents (3 Round Slots in Firestore rank_vs_marks)
  const CUTOFF_INLINE_MAX_CHARS = 350_000;
  const CUTOFF_CHUNK_SIZE_CHARS = 450_000;

  const saveCutoffRound = async (params: {
    roundNumber: number;
    year: string;
    description: string;
    fileName: string;
    fileExtension: string;
    mimeType: string;
    fileSizeBytes: number;
    fileSizeLabel: string;
    externalUrl: string;
    fullBase64?: string | null;
    preserveExistingFileIfBlank?: boolean;
  }): Promise<boolean> => {
    const roundNum = Math.min(3, Math.max(1, Math.floor(params.roundNumber || 1)));
    const metaDocId = `cutoff_round_${roundNum}`;
    const nowMs = Date.now();

    try {
      const existingSnap = await getDoc(doc(db, 'rank_vs_marks', metaDocId)).catch(() => null);
      const existingData = existingSnap && existingSnap.exists() ? (existingSnap.data() as any) : null;
      const previousChunkCount = Number(existingData?.chunkCount || 0);

      let effectiveBase64 = params.fullBase64 || '';
      let storedInline = '';
      let newChunkCount = 0;

      let finalFileName = params.fileName;
      let finalExt = params.fileExtension;
      let finalMime = params.mimeType;
      let finalSizeBytes = params.fileSizeBytes;
      let finalSizeLabel = params.fileSizeLabel;

      // If Admin updated only Year/Note/URL without picking a new file, preserve existing embedded file if present
      if (!effectiveBase64 && params.preserveExistingFileIfBlank && existingData) {
        storedInline = String(existingData.inlineBase64 || '');
        newChunkCount = Number(existingData.chunkCount || 0);
        if (!finalFileName && existingData.fileName) {
          finalFileName = String(existingData.fileName || '');
          finalExt = String(existingData.fileExtension || '');
          finalMime = String(existingData.mimeType || '');
          finalSizeBytes = Number(existingData.fileSizeBytes || 0);
          finalSizeLabel = String(existingData.fileSizeLabel || '');
        }
      } else if (effectiveBase64) {
        if (effectiveBase64.length <= CUTOFF_INLINE_MAX_CHARS) {
          storedInline = effectiveBase64;
          newChunkCount = 0;
        } else {
          const chunks: string[] = [];
          for (let i = 0; i < effectiveBase64.length; i += CUTOFF_CHUNK_SIZE_CHARS) {
            chunks.push(effectiveBase64.slice(i, i + CUTOFF_CHUNK_SIZE_CHARS));
          }
          newChunkCount = chunks.length;
          for (let idx = 0; idx < chunks.length; idx++) {
            const chunkDocId = `${metaDocId}_chunk_${idx}`;
            await setDoc(doc(db, 'rank_vs_marks', chunkDocId), {
              docType: 'CUTOFF_ROUND_CHUNK',
              roundNumber: roundNum,
              chunkIndex: idx,
              data: chunks[idx],
              updatedAt: nowMs,
            });
          }
        }
      }

      const metaMap = {
        docType: 'CUTOFF_ROUND_META',
        id: metaDocId,
        roundNumber: roundNum,
        roundTitle: `Round ${roundNum} Cutoff`,
        year: (params.year || '').trim() || '2025',
        fileName: finalFileName,
        fileExtension: finalExt,
        mimeType: finalMime,
        fileSizeBytes: finalSizeBytes,
        fileSizeLabel: finalSizeLabel,
        description: (params.description || '').trim(),
        externalUrl: (params.externalUrl || '').trim(),
        inlineBase64: storedInline,
        chunkCount: newChunkCount,
        updatedAt: nowMs,
        uploadedBy: auth.currentUser?.email || ADMIN_IDENTIFIER || 'KCET Admin',
      };

      await setDoc(doc(db, 'rank_vs_marks', metaDocId), metaMap);

      // Clean up leftover chunk documents from a previous larger upload
      if (previousChunkCount > newChunkCount) {
        for (let idx = newChunkCount; idx < previousChunkCount; idx++) {
          await deleteDoc(doc(db, 'rank_vs_marks', `${metaDocId}_chunk_${idx}`)).catch(() => {});
        }
      }

      notifySuccess(`Round ${roundNum} cutoff document published to Firebase!`, `Round ${roundNum} Published`);
      return true;
    } catch (err: any) {
      console.error('saveCutoffRound error:', err);
      notifyError(`Failed to save Round ${roundNum} cutoff: ${err?.message || 'Unknown error'}`);
      return false;
    }
  };

  const deleteCutoffRound = async (roundNumber: number): Promise<boolean> => {
    const roundNum = Math.min(3, Math.max(1, Math.floor(roundNumber || 1)));
    const metaDocId = `cutoff_round_${roundNum}`;
    try {
      const existingSnap = await getDoc(doc(db, 'rank_vs_marks', metaDocId)).catch(() => null);
      const chunkCount = existingSnap && existingSnap.exists() ? Number((existingSnap.data() as any)?.chunkCount || 0) : 0;

      await deleteDoc(doc(db, 'rank_vs_marks', metaDocId));
      for (let idx = 0; idx < chunkCount; idx++) {
        await deleteDoc(doc(db, 'rank_vs_marks', `${metaDocId}_chunk_${idx}`)).catch(() => {});
      }

      setCutoffRounds(prev => prev.filter(r => r.roundNumber !== roundNum));
      notifySuccess(`Round ${roundNum} cutoff document removed and hidden from students.`, `Round ${roundNum} Removed`);
      return true;
    } catch (err: any) {
      console.error('deleteCutoffRound error:', err);
      notifyError(`Failed to remove Round ${roundNum}: ${err?.message || 'Unknown error'}`);
      return false;
    }
  };

  const fetchCutoffRoundBase64 = async (round: CutoffRoundDocument): Promise<string> => {
    if (round.inlineBase64) return round.inlineBase64;
    if (!round.chunkCount || round.chunkCount <= 0) return '';
    const metaDocId = `cutoff_round_${round.roundNumber}`;
    const chunkPromises = Array.from({ length: round.chunkCount }, (_, idx) =>
      getDoc(doc(db, 'rank_vs_marks', `${metaDocId}_chunk_${idx}`)).then(snap => {
        if (!snap.exists()) throw new Error(`Missing chunk ${idx} for Round ${round.roundNumber}`);
        return String((snap.data() as any)?.data || '');
      })
    );
    const chunks = await Promise.all(chunkPromises);
    return chunks.join('');
  };

  // 🏛️ College Recommendation Admin Center Control Config
  const saveCollegeRecControl = async (config: CollegeRecommendationControlConfig): Promise<boolean> => {
    const nextConfig: CollegeRecommendationControlConfig = {
      ...config,
      updatedAtMillis: Date.now(),
    };
    setCollegeRecControl(nextConfig);
    try {
      await setDoc(doc(db, 'admin_config', 'college_recommendation_control'), nextConfig);
      return true;
    } catch (err: any) {
      console.error('saveCollegeRecControl error:', err);
      notifyError('Failed to save College Recommendation settings: ' + (err?.message || 'Unknown error'));
      return false;
    }
  };
  return (
    <AdminDataContext.Provider
      value={{
        isAuthenticated,
        adminEmail,
        loginAdmin,
        logoutAdmin,
        isFirebaseLive,
        syncStatus,
        seedDefaultsToFirebase,
        questions,
        testSeries,
        mentors,
        bookings,
        resources,
        dates,
        rankTiers,
        announcements,
        notifications,
        students,
        studentTestResults,
        helplines,
        receipts,
        colleges,
        cutoffs,
        branches,
        deletedStudents,
        saveQuestion,
        deleteQuestion,
        saveTestSeries,
        deleteTestSeries,
        saveMentor,
        deleteMentor,
        updateBooking,
        saveBooking,
        deleteBooking,
        saveResource,
        deleteResource,
        saveDate,
        deleteDate,
        saveRankTier,
        deleteRankTier,
        sendBroadcast,
        deleteAnnouncement,
        deleteNotification,
        updateStudent,
        togglePremium,
        blockStudent,
        unblockStudent,
        forceLogoutStudent,
        forceLogoutAllStudents,
        deleteStudentPermanently,
        saveTestResult,
        deleteTestResult,
        saveHelpline,
        deleteHelpline,
        approveReceipt,
        rejectReceipt,
        deleteReceipt,
        saveCollege,
        deleteCollege,
        saveCutoff,
        deleteCutoff,
        saveBranch,
        toasts,
        showToast,
        notifySuccess,
        notifyError,
        notifyInfo,
        notifyWarning,
        dismissToast,
        requestConfirm,
        deleteBranch,
        challenges,
        questionSets,
        challengeSettings,
        saveChallenge,
        deleteChallenge,
        toggleQuestionSet,
        updateChallengeSettings,
        // ⚡ System Control & Security (Shutdown & Leaderboard Reset)
        isSystemShutdown,
        isResettingLeaderboard,
        systemSecurityKey,
        leaderboardResetAt,
        verifySystemSecurityKey,
        setSystemShutdown,
        requestSystemShutdown,
        latestShutdownRequest,
        refreshShutdownStatus,
        resetAllLeaderboardXp,
        loginAdminDirectFromShutdown,
        // 🛠️ App Maintenance Mode
        maintenanceConfig,
        isMaintenanceActive,
        maintenanceRemainingMillis,
        serverTimeOffsetMs,
        isUpdatingMaintenance,
        activateMaintenance,
        extendMaintenance,
        disableMaintenance,
        // 🌐 Student Connect Moderation
        studentConnectControl,
        studentConnectBlocks,
        studentConnectMessages,
        studentConnectMembers,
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
        // 💰 Admin Pricing & Offer Management
        adminPricing,
        updateAdminPricingOffer,
        // 📊 Previous Year Cutoff Documents (3 Round Slots)
        cutoffRounds,
        saveCutoffRound,
        deleteCutoffRound,
        fetchCutoffRoundBase64,
        // 🏛️ College Recommendation Admin Center Control Config
        collegeRecControl,
        saveCollegeRecControl,
        // 🔬 Branch Explorer Admin Center
        branchExplorerEntries,
        branchExplorerControl,
        saveBranchExplorerEntry,
        deleteBranchExplorerEntry,
        saveBranchExplorerControl,
        // ⚔️ Attack Control System
        attackSettings,
        attackChallenges,
        attackQuestionSets,
        studentAttackSets,
        attackResults,
        attackXpTransactions,
        attackWarnings,
        attackEvents,
        attackAuditLogs
      }}
    >
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <ConfirmModal dialog={confirmDialog} />
    </AdminDataContext.Provider>
  );
};
export const useAdminData = () => {
  const context = useContext(AdminDataContext);
  if (!context) {
    throw new Error('useAdminData must be used within an AdminDataProvider');
  }
  return context;
};