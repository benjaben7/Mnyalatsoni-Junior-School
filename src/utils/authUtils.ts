import { Exam, GradeSubjectItem, Teacher, TeacherPermissions } from '../types';

export function generateSaltHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  window.crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashTeacherPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(saltHex),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(derived), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyTeacherPassword(
  password: string,
  saltHex: string,
  expectedHash: string
): Promise<boolean> {
  if (!password || !saltHex || !expectedHash) return false;
  const computed = await hashTeacherPassword(password, saltHex);
  if (computed.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export function isExamDeadlineReached(exam?: Partial<Exam> | null): boolean {
  if (!exam?.deadline) return false;
  const raw = exam.deadline.trim();
  if (!raw) return false;
  const parsed = raw.includes('T') ? new Date(raw) : new Date(`${raw}T23:59:59`);
  if (Number.isNaN(parsed.getTime())) return false;
  return Date.now() > parsed.getTime();
}

export function isExamLockedForTeachers(exam?: Partial<Exam> | null): boolean {
  if (!exam) return false;
  if (exam.status === 'published' || exam.status === 'locked') return true;
  return isExamDeadlineReached(exam);
}

export function getExamStatusLabel(exam?: Partial<Exam> | null): {
  label: string;
  tone: 'open' | 'published' | 'locked' | 'deadline';
} {
  if (!exam) return { label: 'Open', tone: 'open' };
  if (exam.status === 'published') return { label: 'Published', tone: 'published' };
  if (exam.status === 'locked') return { label: 'Locked by Admin', tone: 'locked' };
  if (isExamDeadlineReached(exam)) return { label: 'Deadline Reached', tone: 'deadline' };
  return { label: 'Open for Marks', tone: 'open' };
}

export interface EffectiveAccess {
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  isSecondaryAdmin: boolean;
  isDelegatedAdmin: boolean;
  canAccessSettings: boolean;
  canManageExams: boolean;
  canPublishExams: boolean;
  canEditGrading: boolean;
  canManageAllLearners: boolean;
  canManageTeachers: boolean;
  canSendSms: boolean;
  canViewReports: boolean;
  canViewMerit: boolean;
  canViewSubjectAnalysis: boolean;
  canViewLearnerProgress: boolean;
  assignedClassGrade: string;
  subjectAssignments: string[];
}

export function computeEffectiveAccess(params: {
  isPrimaryAdmin: boolean;
  isSecondaryAdmin: boolean;
  activeTeacher: Teacher | null;
  isEmailDelegatedAdmin?: boolean;
  isEmailExamManager?: boolean;
}): EffectiveAccess {
  const {
    isPrimaryAdmin,
    isSecondaryAdmin,
    activeTeacher,
    isEmailDelegatedAdmin = false,
    isEmailExamManager = false,
  } = params;

  const perms: TeacherPermissions = activeTeacher?.permissions ?? {};
  const isDelegatedAdmin =
    isEmailDelegatedAdmin || Boolean(perms.isDelegatedAdmin);
  const isAdmin = isPrimaryAdmin || isSecondaryAdmin || isDelegatedAdmin;

  if (isAdmin) {
    return {
      isAdmin: true,
      isPrimaryAdmin,
      isSecondaryAdmin,
      isDelegatedAdmin,
      canAccessSettings: true,
      canManageExams: true,
      canPublishExams: true,
      canEditGrading: true,
      canManageAllLearners: true,
      canManageTeachers: true,
      canSendSms: true,
      canViewReports: true,
      canViewMerit: true,
      canViewSubjectAnalysis: true,
      canViewLearnerProgress: true,
      assignedClassGrade: activeTeacher?.assignedClassGrade ?? '',
      subjectAssignments: activeTeacher?.subjectAssignments ?? [],
    };
  }

  return {
    isAdmin: false,
    isPrimaryAdmin: false,
    isSecondaryAdmin: false,
    isDelegatedAdmin: false,
    canAccessSettings: Boolean(perms.canAccessSettings),
    canManageExams: Boolean(perms.canManageExams) || isEmailExamManager,
    canPublishExams: Boolean(perms.canPublishExams) || isEmailExamManager,
    canEditGrading: Boolean(perms.canEditGrading),
    canManageAllLearners: Boolean(perms.canManageAllLearners),
    canManageTeachers: false,
    canSendSms: Boolean(perms.canSendSms),
    canViewReports: Boolean(perms.canViewReports),
    canViewMerit: Boolean(perms.canViewMerit),
    canViewSubjectAnalysis: Boolean(perms.canViewSubjectAnalysis),
    canViewLearnerProgress: Boolean(perms.canViewLearnerProgress),
    assignedClassGrade: activeTeacher?.assignedClassGrade ?? '',
    subjectAssignments: activeTeacher?.subjectAssignments ?? [],
  };
}

export function canTeacherManageGradeLearners(access: EffectiveAccess, grade: string): boolean {
  if (access.isAdmin || access.canManageAllLearners) return true;
  if (access.assignedClassGrade && access.assignedClassGrade === grade) return true;
  const prefix = `${grade}:`;
  return access.subjectAssignments.some((token) => token.startsWith(prefix));
}

export function getAllowedGradesForAccess(
  allGrades: string[],
  access: EffectiveAccess
): string[] {
  if (access.isAdmin || access.canManageAllLearners) return allGrades;
  const allowed = new Set<string>();
  if (access.assignedClassGrade) allowed.add(access.assignedClassGrade);
  for (const token of access.subjectAssignments) {
    const idx = token.indexOf(':');
    if (idx > 0) allowed.add(token.slice(0, idx));
  }
  if (allowed.size === 0) return [];
  return allGrades.filter((g) => allowed.has(g));
}

export function getAllowedSubjectsForGradeAccess(
  grade: string,
  allGradeSubjects: GradeSubjectItem[],
  access: EffectiveAccess
): GradeSubjectItem[] {
  if (access.isAdmin || access.canManageAllLearners || access.assignedClassGrade === grade) {
    return allGradeSubjects;
  }
  const prefix = `${grade}:`;
  const assignedKeys = new Set(
    access.subjectAssignments
      .filter((t) => t.startsWith(prefix))
      .map((t) => t.slice(prefix.length))
  );
  if (assignedKeys.size === 0) return [];
  return allGradeSubjects.filter((s) => assignedKeys.has(s.key));
}
