export type BuiltInSubjectKey =
  | 'eng'
  | 'kis'
  | 'mat'
  | 'intSci'
  | 'soc'
  | 'agri'
  | 'preTech'
  | 'arts'
  | 'cre'
  | 'ire'
  | 'kusoma'
  | 'reading'
  | 'env'
  | 'sciTech';

export type SubjectKey = string;

export const BUILT_IN_SUBJECT_KEYS: BuiltInSubjectKey[] = [
  'eng',
  'kis',
  'mat',
  'intSci',
  'soc',
  'agri',
  'preTech',
  'arts',
  'cre',
  'ire',
  'kusoma',
  'reading',
  'env',
  'sciTech',
];

export interface SubjectDefinition {
  key: BuiltInSubjectKey;
  label: string;
  shortLabel: string;
  compulsory?: boolean;
  isOptionalReligion?: boolean;
}

export interface GradeSubjectItem {
  key: string;
  label: string;
  shortLabel: string;
  compulsory?: boolean;
  isOptionalReligion?: boolean;
  combinedFrom?: BuiltInSubjectKey[];
}

// Junior School (Grades 7, 8, 9) strict learning areas — preserved unchanged
export const SUBJECTS: SubjectDefinition[] = [
  { key: 'eng', label: 'English', shortLabel: 'Eng', compulsory: true },
  { key: 'kis', label: 'Kiswahili', shortLabel: 'Kis', compulsory: true },
  { key: 'mat', label: 'Mathematics', shortLabel: 'Mat', compulsory: true },
  { key: 'intSci', label: 'Integrated Science', shortLabel: 'Int Sci' },
  { key: 'soc', label: 'Social Studies', shortLabel: 'Soc' },
  { key: 'agri', label: 'Agriculture and Nutrition', shortLabel: 'Agri' },
  { key: 'preTech', label: 'Pre-Technical Studies', shortLabel: 'Pre-Tech' },
  { key: 'arts', label: 'Creative Arts and Sports', shortLabel: 'Arts' },
  { key: 'cre', label: 'CRE', shortLabel: 'CRE', isOptionalReligion: true },
  { key: 'ire', label: 'IRE', shortLabel: 'IRE', isOptionalReligion: true },
];

export const CORE_SUBJECTS = SUBJECTS.filter((s) => !s.isOptionalReligion);

// Full Catalog (Compulsory + Optional learning areas for Primary School configuration)
export const COMPULSORY_PRIMARY_SUBJECTS: SubjectDefinition[] = [
  { key: 'mat', label: 'Mathematics', shortLabel: 'Mat', compulsory: true },
  { key: 'eng', label: 'English', shortLabel: 'Eng', compulsory: true },
  { key: 'kis', label: 'Kiswahili', shortLabel: 'Kis', compulsory: true },
];

export const OPTIONAL_PRIMARY_SUBJECTS: SubjectDefinition[] = [
  { key: 'cre', label: 'CRE', shortLabel: 'CRE', isOptionalReligion: true },
  { key: 'ire', label: 'IRE', shortLabel: 'IRE', isOptionalReligion: true },
  { key: 'preTech', label: 'Pre-Technical Studies', shortLabel: 'Pre-Tech' },
  { key: 'arts', label: 'Creative Arts and Sports', shortLabel: 'Arts' },
  { key: 'kusoma', label: 'Kusoma', shortLabel: 'Kus' },
  { key: 'reading', label: 'Reading', shortLabel: 'Read' },
  { key: 'env', label: 'Environmental Activities', shortLabel: 'Env' },
  { key: 'sciTech', label: 'Science and Technology', shortLabel: 'Sci & Tech' },
  { key: 'agri', label: 'Agriculture and Nutrition', shortLabel: 'Agri' },
  { key: 'intSci', label: 'Integrated Science', shortLabel: 'Int Sci' },
  { key: 'soc', label: 'Social Studies', shortLabel: 'Soc' },
];

export const ALL_CATALOG_SUBJECTS: SubjectDefinition[] = [
  ...COMPULSORY_PRIMARY_SUBJECTS,
  ...OPTIONAL_PRIMARY_SUBJECTS,
];

export const DEFAULT_PRIMARY_SUBJECTS: GradeSubjectItem[] = [
  { key: 'mat', label: 'Mathematics', shortLabel: 'Mat', compulsory: true },
  { key: 'eng', label: 'English', shortLabel: 'Eng', compulsory: true },
  { key: 'kis', label: 'Kiswahili', shortLabel: 'Kis', compulsory: true },
  { key: 'env', label: 'Environmental Activities', shortLabel: 'Env' },
  { key: 'sciTech', label: 'Science and Technology', shortLabel: 'Sci & Tech' },
  { key: 'arts', label: 'Creative Arts and Sports', shortLabel: 'Arts' },
  { key: 'cre', label: 'CRE', shortLabel: 'CRE', isOptionalReligion: true },
  { key: 'ire', label: 'IRE', shortLabel: 'IRE', isOptionalReligion: true },
];

export const JUNIOR_GRADES = ['Grade 7', 'Grade 8', 'Grade 9'] as const;
export const PRIMARY_GRADES_CATALOG = [
  'Grade 1',
  'Grade 2',
  'Grade 3',
  'Grade 4',
  'Grade 5',
  'Grade 6',
] as const;

export type SchoolSection = 'junior' | 'primary';

export interface GradingBand {
  code: string;
  label: string;
  min: number;
  max: number;
  points: number;
}

export const DEFAULT_GRADING_BANDS: GradingBand[] = [
  { code: 'EE1', label: 'Exceeding Expectation 1', min: 90, max: 100, points: 8 },
  { code: 'EE2', label: 'Exceeding Expectation 2', min: 75, max: 89, points: 7 },
  { code: 'ME1', label: 'Meeting Expectation 1', min: 58, max: 74, points: 6 },
  { code: 'ME2', label: 'Meeting Expectation 2', min: 41, max: 57, points: 5 },
  { code: 'AE1', label: 'Approaching Expectation 1', min: 31, max: 40, points: 4 },
  { code: 'AE2', label: 'Approaching Expectation 2', min: 21, max: 30, points: 3 },
  { code: 'BE1', label: 'Below Expectation 1', min: 11, max: 20, points: 2 },
  { code: 'BE2', label: 'Below Expectation 2', min: 0, max: 10, points: 1 },
];

export const DEFAULT_KPSEA_GRADING_BANDS: GradingBand[] = [
  { code: 'EE', label: 'Exceeding Expectation', min: 76, max: 100, points: 4 },
  { code: 'ME', label: 'Meeting Expectation', min: 51, max: 75, points: 3 },
  { code: 'AE', label: 'Approaching Expectation', min: 26, max: 50, points: 2 },
  { code: 'BE', label: 'Below Expectation', min: 0, max: 25, points: 1 },
];

export type GradeLevel = 'Grade 7' | 'Grade 8' | 'Grade 9' | string;

export interface SchoolConfig {
  id: string;
  name: string;
  address: string;
  email: string;
  phone: string;
  motto: string;
  logoUrl?: string;
  primaryLogoUrl?: string;
  hasDeletePassword?: boolean;
  deletePasswordSalt?: string;
  deletePasswordHash?: string;
  academicYear: number;
  termClosingDate: string;
  nextOpeningDate: string;
  hoiName: string;
  primaryGrades?: string[];
  gradeSubjects?: Record<string, GradeSubjectItem[]>;
  reportExamCount?: 1 | 2 | 3;
  gradingBands: GradingBand[];
  primaryGradingBands?: GradingBand[];
  adminEmail: string;
  secondaryAdminEmail?: string;
  delegatedAdminEmails?: string[];
  examManagerEmails?: string[];
  staffEmails: string[];
  seeded: boolean;
  updatedAt?: unknown;
}

export interface Learner {
  id: string;
  name: string;
  grade: GradeLevel;
  gender: 'Male' | 'Female' | 'Unspecified';
  assessmentNo: string;
  parentPhone: string;
  residence: 'Boarder' | 'Day';
  status: 'active' | 'inactive' | 'dismissed' | 'graduated' | 'archived';
  adminEmail: string;
  staffEmails: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubjectSubmission {
  submittedBy: string;
  submittedAt: string;
  learnersCount: number;
}

export interface Exam {
  id: string;
  name: string;
  term: 'Term 1' | 'Term 2' | 'Term 3';
  year: number;
  order: number;
  closingDate: string;
  nextOpeningDate: string;
  deadline?: string;
  status?: 'open' | 'published' | 'locked';
  publishedAt?: string;
  publishedBy?: string;
  submissions?: Record<string, SubjectSubmission>;
  section?: 'junior' | 'primary' | 'all';
  grades: string[];
  adminEmail: string;
  staffEmails: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SubjectScoreMap = {
  [K in BuiltInSubjectKey]?: number | null;
} & {
  customScores?: Record<string, number | null>;
};

export interface ScoreRecord extends SubjectScoreMap {
  id: string;
  learnerId: string;
  examId: string;
  gradeAtExam: string;
  adminEmail: string;
  staffEmails: string[];
  updatedAt?: unknown;
}

export type TeacherRole = 'HOI' | 'Class Teacher' | 'Subject Teacher' | 'Administrator';

export interface TeacherPermissions {
  isDelegatedAdmin?: boolean;
  canAccessSettings?: boolean;
  canManageExams?: boolean;
  canPublishExams?: boolean;
  canEditGrading?: boolean;
  canManageAllLearners?: boolean;
  canSendSms?: boolean;
  canViewReports?: boolean;
  canViewMerit?: boolean;
  canViewSubjectAnalysis?: boolean;
  canViewLearnerProgress?: boolean;
}

export interface Teacher {
  id: string;
  name: string;
  email: string;
  phone: string;
  tscNo: string;
  role: TeacherRole;
  assignedClassGrade: string;
  subjectAssignments: string[]; // format: "Grade 7:eng" or "Grade 4:comb_env_sciTech"
  hasPassword?: boolean;
  passwordSalt?: string;
  passwordHash?: string;
  revoked?: boolean;
  canResetPassword?: boolean;
  permissions?: TeacherPermissions;
  adminEmail: string;
  staffEmails: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ComputedSubjectScore {
  key: string;
  label: string;
  shortLabel: string;
  score: number | null;
  points: number;
  bandCode: string;
  bandLabel: string;
}

export interface ComputedMeritEntry {
  learner: Learner;
  scoreRecord: ScoreRecord | null;
  activeReligion: 'cre' | 'ire' | null;
  subjects: ComputedSubjectScore[];
  assessedCount: number;
  maxMarks: number;
  maxPoints: number;
  totalMarks: number;
  totalPoints: number;
  meanScore: number;
  overallBand: GradingBand | null;
  rank: number;
}

export interface ReportExamColumn {
  exam: Exam;
  entry: ComputedMeritEntry | null;
  classSize: number;
}

export interface SubjectClassSummary {
  key: string;
  label: string;
  learnersCount: number;
  meanMark: number;
  band: GradingBand | null;
}

export interface LearnerExamTrendPoint {
  exam: Exam;
  merit: ComputedMeritEntry;
  classSize: number;
}

export type ProgressDirection = 'Improved' | 'Declining' | 'Stable' | 'Insufficient Data';

export interface LearnerProgressSummary {
  points: LearnerExamTrendPoint[];
  direction: ProgressDirection;
  marksDelta: number;
  pointsDelta: number;
  meanDelta: number;
  rankDelta: number;
  subjectDeltas: {
    key: string;
    label: string;
    previous: number | null;
    latest: number | null;
    delta: number | null;
  }[];
}

export interface SubjectRankEntry {
  key: string;
  label: string;
  shortLabel: string;
  rank: number;
  learnersCount: number;
  meanMark: number;
  prevMeanMark: number | null;
  meanDelta: number | null;
  trend: 'Improved' | 'Declining' | 'Stable' | 'First Exam';
  band: GradingBand | null;
  bestLearners: { learner: Learner; score: number }[];
}

export interface SubjectTimeSeries {
  key: string;
  label: string;
  shortLabel: string;
  points: {
    examId: string;
    examName: string;
    term: string;
    year: number;
    meanMark: number | null;
    learnersCount: number;
  }[];
}
