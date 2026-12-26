export type SubjectType = 'PHYSICS' | 'CHEMISTRY' | 'MATHEMATICS' | 'BIOLOGY';


export type CorrectOption = 'A' | 'B' | 'C' | 'D';





export interface Question {


  id: number;


  subject: SubjectType;


  questionText: string;


  imageUrl?: string;


  optionA: string;


  optionB: string;


  optionC: string;


  optionD: string;


  correctOption: CorrectOption;


  explanation: string;


  testSetId: string;


  isPremium: boolean;


}





export type TestCategory = 


  | 'Full Mock Tests' 


  | 'Previous Year Papers' 


  | 'Chapter-wise Tests' 


  | 'Daily Practice';





export interface TestSeriesSet {


  id: string;


  title: string;


  category: TestCategory;


  questionCount: number;


  durationMins: number;


  isPremium: boolean;


  description: string;


  createdDate: string;


}





export interface Mentor {


  id: string;


  name: string;


  branch: string;


  college: string;


  currentYear: string;


  kcetRank: string;


  rating: number;


  bio: string;


  email: string;


  instagram: string;


  photoUrl: string;


}





export type BookingStatus = 
  | 'Under Verification' 
  | 'Waiting for Senior Confirmation' 
  | 'Confirmed' 
  | 'Accepted'
  | 'Completed'
  | 'Rejected by Mentor'
  | 'Reschedule Needed' 
  | 'Declined' 
  | 'Expired';





export interface SeniorChatBooking {


  bookingId: string;


  userId: string;


  userName: string;


  userEmail: string;


  selectedDate: string;


  selectedTime: string;


  mentorName: string;


  assignedMentorEmail: string;


  amountPaid: number;


  paymentRefNumber: string;

  // Receipt image — Android uploads to Firebase Storage and stores URL here
  receiptUrl?: string;
  receiptImageUri?: string;


  bookedAtTimestamp: number;


  status: BookingStatus;


  adminMessage?: string;
  rejectionReason?: string;
  endChatStatus?: 'Pending' | 'Accepted' | 'Rejected' | 'Continued' | 'Ended' | string;
  endChatRequestedBy?: string;
  endChatRequestedAt?: number;
}





export type ResourceCategory = 'Syllabus' | 'PYQ' | 'Formula' | 'Tips' | 'Notes';





export interface Resource {


  id: string;


  title: string;


  category: ResourceCategory;


  fileFormat: 'PDF' | string;


  fileSize: string;


  yearOrSubject: string;


  downloadUrl: string;


  description: string;


}





export type DateCategory = 'Exam' | 'Counselling' | 'Application' | 'Results' | 'Admit Card';


export type DateStatus = 'Upcoming' | 'Active Now' | 'Completed' | 'Crucial';





export interface ImportantDate {


  id: string;


  eventTitle: string;


  dateOrDeadline: string;


  status: DateStatus;


  description: string;


  category: DateCategory;


  isHighlighted: boolean;


}





export interface RankVsMarksTier {


  id: string;


  marksRange: string;


  expectedRankRange: string;


  year: string;


  description: string;


  minMarks: number;


  maxMarks: number;


}





export type NotificationType = 


  | 'ANNOUNCEMENT' 


  | 'EXAM_ALERT' 


  | 'STUDY_MATERIAL' 


  | 'COUNSELLING' 


  | 'SYSTEM' 


  | 'PAYMENT' 


  | 'BOOKING';





export type ActionRoute = 


  | 'NAV_PRACTICE'
  | 'NAV_AI_RECOMMENDATION'
  | 'NAV_BRANCH_EXPLORER' 


  | 'NAV_RESOURCES' 


  | 'NAV_COUNSELLING' 


  | 'NAV_TEST_SERIES' 


  | 'NAV_PROFILE' 
  | 'NAV_SENIOR_CHAT'


  | 'NONE';





export interface Notification {


  id: string;


  title: string;


  message: string;


  timestamp: string;


  type: NotificationType;


  isRead: boolean;


  actionType?: ActionRoute;


  /** "ALL" for broadcast, or the student's Firebase UID for targeted sends */
  targetUserId: string;


  /** "" for broadcast, or the student's email (lowercase) for targeted sends */
  targetUserEmail: string;


  createdAtMillis: number;


}





export interface Announcement {


  id: string;


  title: string;


  date: string;


  message: string;


  isImportant: boolean;


}





export interface User {


  uid: string;


  name: string;


  email: string;


  phone?: string;


  photoUrl?: string;


  isPremium: boolean;


  kcetTargetRank: string;


  targetStream: string;


  registrationDate: string;


  isForceLoggedOut: boolean;


  isBlocked: boolean;


  blockReason: string;


  signInMethod: string;


  studentId: string;
  formattedStudentId?: string;
  password?: string;
  displayPassword?: string;
  createdAt?: string;
  examYear?: string | number;
  lastUpdatedMillis: number;
  isActiveNow?: boolean;
  lastProfileUpdateNote?: string;
  lastProfileUpdateTime?: string;
}





export interface StudentTestResult {
  // ── Document ID (always present) ──
  id: string;

  // ── Web-side field names (used by mock data & admin edits) ──
  studentUid?: string;
  studentName?: string;
  studentEmail?: string;
  testSetId?: string;
  testTitle?: string;
  maxScore?: number;
  attemptDate?: string;

  // ── Android Firebase field names (written by the student app) ──
  /** Student UID — Android writes this as `userId` */
  userId?: string;
  /** Student full name — Android writes this as `userName` */
  userName?: string;
  /** Student email — Android writes this as `userEmail` */
  userEmail?: string;
  /** Student ID string — Android writes this as `studentId` */
  studentId?: string;
  /** Test name — Android writes this as `testName` */
  testName?: string;
  /** Total questions — Android writes this as `totalQuestions` */
  totalQuestions?: number;
  /** Time taken in seconds — Android writes this as `timeTakenSeconds` */
  timeTakenSeconds?: number;
  /** Epoch ms timestamp — Android writes this as `timestamp` */
  timestamp?: number;
  /** Attempt ID — Android writes this as `attemptId` */
  attemptId?: string;
  /** Unanswered count — both platforms */
  unansweredCount?: number;

  // ── Always present ──
  score: number;
  correctCount: number;
  wrongCount: number;
  percentage: number;
}





export type HelplineType = 'EMAIL' | 'PHONE' | 'WHATSAPP' | 'INSTAGRAM';





export interface Helpline {


  id: string;


  title: string;


  contactValue: string;


  type: HelplineType;


  description: string;


  actionUrl: string;


  isHighlighted: boolean;


}





export type ReceiptStatus = 'UNDER_VERIFICATION' | 'VERIFIED' | 'REJECTED';





export interface PaymentReceipt {


  receiptId: string;


  userId: string;


  userName: string;


  userEmail: string;


  userPhone: string;


  amountPaid: number;


  transactionRef: string;


  receiptImageUri: string;


  submittedAtTimestamp: number;


  status: ReceiptStatus;


  rejectionReason: string;


  verifiedAtTimestamp?: number;


}





export type CollegeType = 'Autonomous' | 'Government' | 'Private' | 'Deemed University' | 'Private University';


export type NaacGrade = 'A++' | 'A+' | 'A' | 'B++' | 'B+' | 'B' | 'NA';





export interface College {


  id: string;


  name: string;


  code: string;


  district: string;


  collegeType: CollegeType;


  imageResUrl: string;


  logoResUrl?: string;


  naacGrade: NaacGrade;


  nirfRank: number;


  tuitionFeePerYear: number;


  hostelFeePerYear: number;


  highestPackageLpa: number;


  avgPackageLpa: number;


  placementPercentage: number;


  topRecruiters: string[];


  studentRating: number;


  hasHostel: boolean;


  websiteUrl: string;


  mapLocationQuery: string;


  distanceKmFromBlr: number;


  brochureUrl?: string;
  cutoffRank?: number;
  categoryCutoffs?: Record<string, number>;


}





export interface BranchCutoff {


  id: string;


  collegeId: string;


  branchCode: string;


  branchName: string;


  categoryCutoffs: Record<string, number>; // GM, 2A, 2B, 3A, 3B, SC, ST


}





export type BranchCategory = 'Tech & AI' | 'Core' | 'Allied & Emerging';





export interface EngineeringBranch {


  id: string;


  branchCode: string;


  branchName: string;


  iconEmoji: string;


  category: BranchCategory;


  overview: string;


  futureDemandLevel: string;


  futureScope: string;


  careerOpportunities: string[];


  higherStudiesOptions: string[];


  requiredSkills: string[];


  avgStartingSalaryLpa: number;


  topOfferingCollegesCount: number;


  districtOrPlace: string;


}





export interface DeletedStudent {
  email: string;
  uid: string;
  name?: string;
  deletedAt: number;
  deletedAtMillis?: number;
}





export const KARNATAKA_DISTRICTS = [


  'Bagalkote',


  'Ballari',


  'Belagavi',


  'Bengaluru Rural',


  'Bengaluru Urban',


  'Bidar',


  'Chamarajanagar',


  'Chikkaballapura',


  'Chikkamagaluru',


  'Chitradurga',


  'Dakshina Kannada',


  'Davanagere',


  'Dharwad',


  'Gadag',


  'Hassan',


  'Haveri',


  'Kalaburagi',


  'Kodagu',


  'Kolar',


  'Koppal',


  'Mandya',


  'Mysuru',


  'Raichur',


  'Ramanagara',


  'Shivamogga',


  'Tumakuru',


  'Udupi',


  'Uttara Kannada',


  'Vijayanagara',


  'Vijayapura',


  'Yadgir'


] as const;





export const CUTOFF_CATEGORIES = ['GM', '2A', '2B', '3A', '3B', 'SC', 'ST'] as const;





export const RANK_RANGES = [


  '1 – 1,000',


  '1,000 – 2,500',


  '2,500 – 5,000',


  '5,000 – 10,000',


  '10,000 – 15,000',


  '15,000 – 25,000',


  '25,000 – 50,000',


  '50,000 – 75,000',


  '75,000 – 100,000+'


] as const;





export const CATEGORY_MULTIPLIERS: Record<string, number> = {


  GM: 1.0,


  '2A': 2.1,


  '2B': 2.4,


  '3A': 1.35,


  '3B': 1.45,


  SC: 5.5,


  ST: 6.8


};





export const DEMANDED_BRANCHES = [


  { code: 'CSE', name: 'Computer Science & Engineering', emoji: '💻' },


  { code: 'AIML', name: 'Artificial Intelligence & Machine Learning', emoji: '🤖' },


  { code: 'AIDS', name: 'AI & Data Science', emoji: '📊' },


  { code: 'ISE', name: 'Information Science & Engineering', emoji: '🌐' },


  { code: 'CSD', name: 'Computer Science & Design', emoji: '🎨' },


  { code: 'CSBS', name: 'Computer Science & Business Systems', emoji: '💼' },


  { code: 'ECE', name: 'Electronics & Communication Engineering', emoji: '📡' },


  { code: 'EEE', name: 'Electrical & Electronics Engineering', emoji: '⚡' },


  { code: 'ME', name: 'Mechanical Engineering', emoji: '⚙️' },


  { code: 'CE', name: 'Civil Engineering', emoji: '🏗️' },


  { code: 'RAI', name: 'Robotics & Automation', emoji: '🦾' },


  { code: 'CY', name: 'Cyber Security Engineering', emoji: '🛡️' },


  { code: 'BT', name: 'Biotechnology Engineering', emoji: '🧬' },


  { code: 'AE', name: 'Aeronautical / Aerospace Engineering', emoji: '🚀' }


];





export const STANDARD_BRANCHES = DEMANDED_BRANCHES;

// ==========================================
// ⚔️ 1 VS 1 CHALLENGE CONTROL CENTER TYPES
// ==========================================
export type ChallengeStatus = 
  | 'WAITING' 
  | 'PENDING' 
  | 'PREPARING'
  | 'IN_PROGRESS' 
  | 'RUNNING' 
  | 'COMPLETED' 
  | 'DRAW'
  | 'ABANDONED' 
  | 'TERMINATED' 
  | 'EXPIRED' 
  | 'PAUSED'
  | string;

export type ChallengeType = 'FRIENDLY' | 'XP_WAGER' | 'XP' | string;

export interface OneVsOneChallenge {
  challengeId: string;
  user1Id: string;
  user2Id: string;
  user1Name: string;
  user2Name: string;
  user1Avatar?: string;
  user2Avatar?: string;
  subject: string;
  status: ChallengeStatus;
  type: ChallengeType;
  wagerXp?: number;
  entryXP?: number;
  prizeXP?: number;
  timerString?: string;
  timerSeconds?: number;
  scoreUser1: number;
  scoreUser2: number;
  winnerId?: string | null;
  winnerName?: string | null;
  loserId?: string | null;
  timestamp?: number | any;
  createdAt?: number;
  createdAtFormatted?: string;
  questionSetId?: string;
  questionIds?: number[];
  paused?: boolean;
  draw?: boolean;
  terminationReason?: string | null;
  notes?: string;
}

export interface ChallengeQuestionSet {
  id: string;
  setId?: string;
  name: string;
  description?: string;
  questionCount: number;
  subjects: string;
  isActive: boolean;
  createdAt?: number;
  questions?: any[];
}

export interface ChallengeSettings {
  liveChallengeEntryFee: number;
  physicsEnabled: boolean;
  chemistryEnabled: boolean;
  mathEnabled: boolean;
  pcmEnabled: boolean;
  durationSeconds: number;
  durationHours: number;
  durationMinutes: number;
  autoExpireMinutes: number;
  maxWagerXp: number;
}

// 🌐 Student Connect Management System (1:1 parity with Android Models.kt)
export interface StudentConnectControlConfig {
  isChatPaused: boolean;
  pauseReason: string;
  pauseEndsAtMillis: number; // 0 = manual pause until resumed; >0 = epoch ms auto-resume
  pausedBy: string;
  pausedByRole: 'ADMIN' | 'MENTOR' | string;
  slowModeSeconds: number; // 0 | 5 | 15 | 30 | 60
  pinnedNotice: string;
  updatedAtMillis: number;
}

export interface StudentConnectBlock {
  blockKey: string;
  studentUid: string;
  studentEmail: string;
  studentName: string;
  reason: string;
  isPermanent: boolean;
  durationMinutes: number;
  blockedAtMillis: number;
  blockedUntilMillis: number; // 0 if permanent
  blockedBy: string;
  blockedByRole: 'ADMIN' | 'MENTOR' | string;
}

export interface StudentConnectMessage {
  messageId: string;
  chatId: string; // "student_connect_global"
  senderId: string;
  senderEmail: string;
  senderName: string;
  senderRole: 'STUDENT' | 'MENTOR' | 'ADMIN' | string;
  senderTargetRank: string;
  topicTag: string; // "General" | "Doubts" | "Physics" | "Chemistry" | "Maths" | "Counselling"
  message: string;
  replyToMessageId: string;
  replyToSenderName: string;
  replyToPreview: string;
  isPinned: boolean;
  timestamp: number;
  sentAt: number;
  deliveredTo: string[];
  readBy: string[];
  messageStatus: 'PENDING' | 'SENT' | 'DELIVERED' | 'READ' | string;
}

export interface StudentConnectMember {
  memberId: string;
  uid: string;
  email: string;
  name: string;
  role: 'STUDENT' | 'MENTOR' | 'ADMIN' | string;
  isActive: boolean;
  joinedAt: number;
  lastActiveAt: number;
}

export interface StudentConnectTypingUser {
  uid: string;
  name: string;
  role: string;
  isTyping: boolean;
  lastTypingAt: number;
  observedAtMs: number;
}

// 💰 Admin Pricing & Offer Management (1:1 parity with Android Models.kt AdminPricingConfig)
export interface AdminPricingConfig {
  liveChatPrice: number;
  liveChatOriginalPrice: number;
  liveChatOfferDays: number;
  liveChatOfferEndsAtMillis: number;
  liveChatOfferReason: string;
  subscriptionPrice: number;
  subscriptionOriginalPrice: number;
  subscriptionOfferDays: number;
  subscriptionOfferEndsAtMillis: number;
  subscriptionOfferReason: string;
  updatedAtMillis: number;
}

// 📊 Previous Year Cutoff Document Slot (Firestore rank_vs_marks/cutoff_round_<1|2|3>)
export interface CutoffRoundDocument {
  id: string; // "cutoff_round_1" | "cutoff_round_2" | "cutoff_round_3"
  roundNumber: number; // 1 | 2 | 3
  roundTitle: string; // "Round 1 Cutoff"
  year: string;
  fileName: string;
  fileExtension: string;
  mimeType: string;
  fileSizeBytes: number;
  fileSizeLabel: string;
  description: string;
  externalUrl: string;
  inlineBase64: string;
  chunkCount: number;
  updatedAt: number;
  uploadedBy: string;
}

// 🏛️ College Recommendation Admin Center (Firestore admin_config/college_recommendation_control)
export interface RankRangeOption {
  id: string;
  label: string;
  representativeRank: number;
}

export interface AdminCustomControlButton {
  id: string;
  label: string;
  emoji: string;
  actionType: 'OPEN_URL' | 'SHOW_NOTICE' | 'NAV_SENIOR_CHAT' | 'NAV_STUDENT_CONNECT' | string;
  actionTarget: string;
  colorHex: string;
  isEnabled: boolean;
}

export interface CollegeRecommendationControlConfig {
  isFeatureEnabled: boolean;
  disabledMessage: string;
  requirePremium: boolean;
  headerTitle: string;
  headerSubtitle: string;
  badgeText: string;
  adminBannerText: string;
  showRankRangeDropdown: boolean;
  showCategoryDropdown: boolean;
  showBranchFilterDropdown: boolean;
  showFiltersButton: boolean;
  showFindButton: boolean;
  showDistrictFilter: boolean;
  showCollegeTypeFilter: boolean;
  showHostelFilter: boolean;
  showNirfFilter: boolean;
  showHistoryButton: boolean;
  showCompareButton: boolean;
  showShareButton: boolean;
  showFavoriteButton: boolean;
  showViewDetailsButton: boolean;
  showMapsButton: boolean;
  showWebsiteButton: boolean;
  showAdmissionChanceBadge: boolean;
  showAiExplanationBox: boolean;
  showPlacementStats: boolean;
  showFeeBreakdown: boolean;
  rankRanges: RankRangeOption[];
  categories: string[];
  districts: string[];
  collegeTypes: string[];
  branches: string[];
  customButtons: AdminCustomControlButton[];
  updatedAtMillis: number;
}

// 🔬 Branch Explorer College Entry (Firestore engineering_branches where entryType == "COLLEGE_ENTRY")
export interface BranchExplorerCollegeEntry {
  id: string;
  branchCode: string;
  branchName: string;
  collegeName: string;
  collegeCode: string;
  district: string;
  collegeType: string;
  naacGrade: string;
  nirfRank: number;
  tuitionFeePerYear: number;
  hostelFeePerYear: number;
  avgPackageLpa: number;
  highestPackageLpa: number;
  placementPercentage: number;
  imageResUrl: string;
  logoResUrl: string;
  websiteUrl: string;
  mapLocationQuery: string;
  brochureUrl: string;
  overview: string;
  admissionNote: string;
  categoryCutoffs: Record<string, number>;
  updatedAtMillis: number;
}

// 🔬 Branch Explorer Control Config (Firestore admin_config/branch_explorer_control)
export interface BranchExplorerControlConfig {
  isFeatureEnabled: boolean;
  disabledMessage: string;
  requirePremium: boolean;
  headerTitle: string;
  headerSubtitle: string;
  badgeText: string;
  adminBannerText: string;
  showSyncButton: boolean;
  showBranchDropdown: boolean;
  showBranchOverviewCard: boolean;
  showRankInput: boolean;
  showCategoryFilter: boolean;
  showDistrictFilter: boolean;
  showCollegeTypeFilter: boolean;
  showSearchButton: boolean;
  showViewAllToggleButton: boolean;
  showResetFiltersButton: boolean;
  showExpandDetailsToggle: boolean;
  showCategoryCutoffsGrid: boolean;
  showFeesAndPlacements: boolean;
  showWebsiteButton: boolean;
  showMapButton: boolean;
  showBrochureButton: boolean;
  categories: string[];
  districts: string[];
  collegeTypes: string[];
  customButtons: AdminCustomControlButton[];
  updatedAtMillis: number;
}

// ⚔️ ATTACK CONTROL SYSTEM TYPES (RTDB oneToOneChats/attack_system/* + Firestore mirrors)
export type AttackBackgroundPolicy = 'RESUME_WITH_WARNING' | 'PAUSE_REQUIRE_ACK' | 'AUTO_DISQUALIFY';

export type AttackStatus =
  | 'ACTIVE'
  | 'PAUSED'
  | 'DEFENDED'
  | 'FAILED'
  | 'CANCELLED'
  | 'TERMINATED'
  | 'DISQUALIFIED'
  | 'EXPIRED';

export type StudentAttackSetStatus = 'DRAFT' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';

export interface AttackChallengeSettings {
  enabled: boolean;
  emergencyStopActive: boolean;
  cameraMonitoringEnabled: boolean;
  xpTransferEnabled: boolean;
  preventNegativeXp: boolean;
  allowFullXpTransfer: boolean;
  allowLiveViewing: boolean;
  allowSpectatorCamera: boolean;
  allowRecordingOnAdminRequest: boolean;
  requireFirestoreBankOnly: boolean;
  durationMinutes: number;
  requiredPassPercent: number;
  xpTransferPercent: number;
  maxXpTransferCap: number;
  minimumTargetXp: number;
  defenderPassBonusXp: number;
  attackCooldownMinutes: number;
  dailyAttackLimitPerStudent: number;
  attackerStakeXp: number;
  physicsCount: number;
  chemistryCount: number;
  mathematicsCount: number;
  biologyCount: number;
  totalQuestions: number;
  selectedQuestionSetId: string;
  fallbackToSet1IfShort: boolean;
  backgroundPolicy: AttackBackgroundPolicy;
  maxWarningsBeforeDisqualify: number;
  updatedAt: number;
  updatedBy: string;
}

export interface AttackChallenge {
  challengeId: string;
  attackerUid: string;
  attackerName: string;
  attackerEmail: string;
  attackerPhoto: string;
  attackerRank: number;
  attackerXp: number;
  defenderUid: string;
  defenderName: string;
  defenderEmail: string;
  defenderPhoto: string;
  defenderRank: number;
  defenderXp: number;
  status: AttackStatus | string;
  totalQuestions: number;
  durationMinutes: number;
  requiredPassPercent: number;
  xpTransferPercent: number;
  xpTransferEnabled: boolean;
  defenderPassBonusXp: number;
  attackerStakeXp: number;
  physicsCount: number;
  chemistryCount: number;
  mathematicsCount: number;
  biologyCount: number;
  serverStartTimeMs: number;
  deadlineTimeMs: number;
  paused: boolean;
  pausedAtMs: number;
  totalPausedMs: number;
  pauseReason: string;
  resumedAtMs: number;
  enteredExamAtMs: number;
  cameraStartedAtMs: number;
  submittedAtMs: number;
  completedAtMs: number;
  createdAt: number;
  answeredCount: number;
  verifiedScore: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  accuracyPercent: number;
  passed: boolean;
  xpTransferred: number;
  xpTransactionProcessed: boolean;
  submitted: boolean;
  cameraRequired: boolean;
  cameraEnabledForSession: boolean;
  cameraStatus: string;
  examVisibilityStatus: string;
  networkStatus: string;
  warningCount: number;
  lastWarningMessage: string;
  lastHeartbeatAtMs: number;
  terminationReason: string;
  disqualificationReason: string;
  cancellationReason: string;
  resetCount: number;
  questionSourceSetId: string;
  questionSourceSetTitle: string;
  isDefenderCustomSet: boolean;
}

export interface AttackLiveCameraFrame {
  challengeId: string;
  studentUid: string;
  frameBase64: string;
  cameraStatus: string;
  networkStatus: string;
  visibilityStatus: string;
  updatedAtMs: number;
}

export interface AttackQuestionItem {
  id: number;
  subject: SubjectType;
  questionText: string;
  imageUrl: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: CorrectOption;
  explanation: string;
  testSetId: string;
  isPremium: boolean;
}

export interface AttackQuestionSet {
  setId: string;
  title: string;
  description: string;
  isBuiltIn: boolean;
  isActive: boolean;
  questions: AttackQuestionItem[];
  createdAtMs: number;
  updatedAtMs: number;
  createdBy: string;
}

export interface StudentAttackQuestionSet {
  setId: string;
  ownerKey: string;
  slotNumber: number;
  studentUid: string;
  studentName: string;
  studentEmail: string;
  title: string;
  questions: AttackQuestionItem[];
  status: StudentAttackSetStatus;
  isEnabled: boolean;
  rejectionReason: string;
  adminNote: string;
  submittedAtMs: number;
  reviewedAtMs: number;
  reviewedBy: string;
  updatedAtMs: number;
}

export interface AttackXpTransaction {
  transactionId: string;
  challengeId: string;
  fromUid: string;
  toUid: string;
  amount: number;
  type: string;
  reason: string;
  processedAtMs: number;
}

export interface AttackChallengeWarning {
  warningId: string;
  challengeId: string;
  studentUid: string;
  issuedBy: string;
  reason: string;
  warningNumber: number;
  createdAtMs: number;
}

export interface AttackChallengeEvent {
  eventId: string;
  challengeId: string;
  studentUid: string;
  eventType: string;
  description: string;
  severity: 'INFO' | 'WARN' | 'CRITICAL' | string;
  createdAtMs: number;
}

export interface AttackChallengeResult {
  challengeId: string;
  attackerUid: string;
  attackerName: string;
  defenderUid: string;
  defenderName: string;
  outcome: string;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  accuracyPercent: number;
  passed: boolean;
  xpTransferred: number;
  bonusXpAwarded: number;
  durationUsedSec: number;
  reason: string;
  completedAtMs: number;
}

export interface AttackAuditLog {
  logId: string;
  challengeId: string;
  action: string;
  actorUid: string;
  actorEmail: string;
  targetUid: string;
  reason: string;
  createdAtMs: number;
}




