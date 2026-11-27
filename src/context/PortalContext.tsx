import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  SCHOOL_CONFIG_ID,
} from '../firebase';
import { SEED_EXAMS, SEED_LEARNERS, SEED_SCHOOL_CONFIG, SEED_SCORES } from '../data/seedAll';
import { matchRegisterRecord } from '../data/seedRegisterMetadata';
import {
  BUILT_IN_SUBJECT_KEYS,
  BuiltInSubjectKey,
  DEFAULT_GRADING_BANDS,
  DEFAULT_KPSEA_GRADING_BANDS,
  Exam,
  Learner,
  SchoolConfig,
  ScoreRecord,
  Teacher,
} from '../types';
import {
  computeEffectiveAccess,
  EffectiveAccess,
  generateSaltHex,
  hashTeacherPassword,
  verifyTeacherPassword,
} from '../utils/authUtils';
import { sortExamsChronologically } from '../utils/grading';

interface PortalContextValue {
  user: User | null;
  authReady: boolean;
  dataLoading: boolean;
  seedingStatus: string | null;
  accessDenied: boolean;
  schoolConfig: SchoolConfig;
  learners: Learner[];
  exams: Exam[];
  scores: ScoreRecord[];
  teachers: Teacher[];
  activeTeacher: Teacher | null;
  access: EffectiveAccess;
  requiresPortalLogin: boolean;
  requiresTeacherPassword: boolean;
  loginRoleIntent: 'admin' | 'teacher' | null;
  pendingLoginError: string | null;
  matchedGoogleTeacher: Teacher | null;
  signInWithGoogle: (roleIntent?: 'admin' | 'teacher', adminEmail?: string) => Promise<void>;
  logout: () => Promise<void>;
  logoutPortal: () => void;
  loginAdminWithEmail: (email: string) => Promise<{ ok: boolean; error?: string }>;
  unlockTeacherWithPassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  resetTeacherPasswordWithCurrent: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  changeOwnTeacherPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  setTeacherRevocation: (
    teacherId: string,
    patch: { revoked?: boolean; canResetPassword?: boolean }
  ) => Promise<void>;
  lockTeacherSession: () => void;
  admitLearner: (input: Omit<Learner, 'id' | 'adminEmail' | 'staffEmails' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  bulkAdmitLearners: (inputs: Omit<Learner, 'id' | 'adminEmail' | 'staffEmails' | 'createdAt' | 'updatedAt'>[]) => Promise<number>;
  updateLearner: (id: string, patch: Partial<Learner>) => Promise<void>;
  bulkUpdateLearners: (updates: { id: string; patch: Partial<Learner> }[]) => Promise<number>;
  syncRegisterRecords: () => Promise<number>;
  removeLearner: (id: string, deletePassword?: string) => Promise<void>;
  saveExam: (exam: Omit<Exam, 'adminEmail' | 'staffEmails' | 'createdAt' | 'updatedAt'>, isNew?: boolean) => Promise<void>;
  publishExamResults: (examId: string) => Promise<void>;
  setExamStatusAndDeadline: (
    examId: string,
    patch: { status?: 'open' | 'published' | 'locked'; deadline?: string; closingDate?: string; nextOpeningDate?: string }
  ) => Promise<void>;
  deleteExam: (examId: string, deletePassword?: string) => Promise<void>;
  submitSubjectMarkList: (
    examId: string,
    grade: string,
    subjectKey: string,
    learnersCount: number
  ) => Promise<void>;
  saveExamMarksBatch: (
    examId: string,
    gradeAtExam: string,
    updates: { learnerId: string; marks: Record<string, number | null> }[]
  ) => Promise<void>;
  saveTeacher: (
    teacher: Omit<Teacher, 'adminEmail' | 'staffEmails' | 'createdAt' | 'updatedAt'>,
    isNew?: boolean,
    plainPassword?: string
  ) => Promise<void>;
  deleteTeacher: (teacherId: string) => Promise<void>;
  updateSchoolConfig: (patch: Partial<SchoolConfig>) => Promise<void>;
  setAdminDeletePassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  verifyAdminDeletePassword: (password: string) => Promise<boolean>;
  updateSecondaryAdmin: (secondaryEmail: string) => Promise<void>;
  syncStaffEmails: (emails: string[]) => Promise<void>;
  transitionLearnersGrade: (learnerIds: string[], fromGrade: string, toGrade: string, markGraduated: boolean) => Promise<void>;
}

const PortalContext = createContext<PortalContextValue | null>(null);

function sanitizeId(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 96) || `id_${Date.now()}`;
}

export const PortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [seedingStatus, setSeedingStatus] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);

  const [schoolConfig, setSchoolConfig] = useState<SchoolConfig>(SEED_SCHOOL_CONFIG);
  const [learners, setLearners] = useState<Learner[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [scores, setScores] = useState<ScoreRecord[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [configExists, setConfigExists] = useState(false);
  const [unlockedTeacherId, setUnlockedTeacherId] = useState<string | null>(null);
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(false);
  const [loginRoleIntent, setLoginRoleIntent] = useState<'admin' | 'teacher' | null>(null);
  const [pendingLoginError, setPendingLoginError] = useState<string | null>(null);
  const pendingAdminEmailRef = useRef<string | null>(null);
  const registerSyncedRef = useRef(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      setAccessDenied(false);
      if (u) {
        try {
          const savedTeacher = sessionStorage.getItem(`mnyalatsoni_teacher_${u.uid}`);
          const savedAdmin = sessionStorage.getItem(`mnyalatsoni_admin_${u.uid}`) === '1';
          setUnlockedTeacherId(savedTeacher || null);
          setAdminUnlocked(savedAdmin && !savedTeacher);
        } catch {
          setUnlockedTeacherId(null);
          setAdminUnlocked(false);
        }
      } else {
        setUnlockedTeacherId(null);
        setAdminUnlocked(false);
      }
    });
    return () => unsub();
  }, []);

  const seedDatabaseIfEmpty = useCallback(async (currentUser: User) => {
    if (currentUser.email !== ADMIN_EMAIL) return;
    setSeedingStatus('Initializing Mnyalatsoni Junior School records...');
    try {
      const configRef = doc(db, 'schoolConfig', SCHOOL_CONFIG_ID);
      await setDoc(configRef, {
        name: SEED_SCHOOL_CONFIG.name,
        address: SEED_SCHOOL_CONFIG.address,
        email: SEED_SCHOOL_CONFIG.email,
        phone: SEED_SCHOOL_CONFIG.phone,
        motto: SEED_SCHOOL_CONFIG.motto,
        logoUrl: '/favicon.ico',
        academicYear: SEED_SCHOOL_CONFIG.academicYear,
        termClosingDate: SEED_SCHOOL_CONFIG.termClosingDate,
        nextOpeningDate: SEED_SCHOOL_CONFIG.nextOpeningDate,
        hoiName: SEED_SCHOOL_CONFIG.hoiName,
        primaryGrades: [],
        gradeSubjects: {},
        reportExamCount: 2,
        gradingBands: SEED_SCHOOL_CONFIG.gradingBands,
        primaryGradingBands: SEED_SCHOOL_CONFIG.primaryGradingBands ?? DEFAULT_KPSEA_GRADING_BANDS,
        adminEmail: ADMIN_EMAIL,
        secondaryAdminEmail: '',
        delegatedAdminEmails: [],
        examManagerEmails: [],
        staffEmails: [],
        seeded: true,
        updatedAt: serverTimestamp(),
      });

      const ops: { col: string; id: string; data: Record<string, unknown> }[] = [];
      for (const ex of SEED_EXAMS) {
        const { id, ...rest } = ex;
        ops.push({
          col: 'exams',
          id,
          data: { ...rest, status: 'open', createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        });
      }
      for (const lr of SEED_LEARNERS) {
        const { id, ...rest } = lr;
        ops.push({
          col: 'learners',
          id,
          data: { ...rest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        });
      }
      for (const sc of SEED_SCORES) {
        const { id, ...rest } = sc;
        ops.push({
          col: 'scores',
          id,
          data: { ...rest, updatedAt: serverTimestamp() },
        });
      }

      const CHUNK_SIZE = 420;
      for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
        const chunk = ops.slice(i, i + CHUNK_SIZE);
        setSeedingStatus(`Saving merit lists (${Math.min(i + chunk.length, ops.length)} of ${ops.length} records)...`);
        const batch = writeBatch(db);
        for (const item of chunk) {
          batch.set(doc(db, item.col, item.id), item.data);
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'schoolConfig/seed');
    } finally {
      setSeedingStatus(null);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.email) {
      setLearners([]);
      setExams([]);
      setScores([]);
      setTeachers([]);
      setConfigLoaded(false);
      return;
    }

    const email = user.email.toLowerCase();
    const isBootstrapped = email === ADMIN_EMAIL.toLowerCase();
    const makeQuery = (colName: string) =>
      isBootstrapped
        ? query(collection(db, colName), where('adminEmail', '==', ADMIN_EMAIL))
        : query(collection(db, colName), where('staffEmails', 'array-contains', email));

    setDataLoading(true);
    let pending = 5;
    const markDone = () => {
      pending = Math.max(0, pending - 1);
      if (pending === 0) setDataLoading(false);
    };

    const unsubConfig = onSnapshot(
      makeQuery('schoolConfig'),
      (snap) => {
        if (!snap.empty) {
          const d = snap.docs[0];
          setSchoolConfig({ ...(d.data() as SchoolConfig), id: d.id });
          setConfigExists(true);
        } else {
          setConfigExists(false);
          if (!isBootstrapped) {
            setAccessDenied(true);
            setDataLoading(false);
          }
        }
        setConfigLoaded(true);
        markDone();
      },
      (err) => {
        if (err.message.toLowerCase().includes('permission')) {
          setAccessDenied(true);
          setDataLoading(false);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'schoolConfig');
      }
    );

    const unsubLearners = onSnapshot(
      makeQuery('learners'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Learner), id: d.id }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setLearners(list);
        markDone();
      },
      (err) => {
        if (err.message.toLowerCase().includes('permission')) {
          setAccessDenied(true);
          setDataLoading(false);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'learners');
      }
    );

    const unsubExams = onSnapshot(
      makeQuery('exams'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Exam), id: d.id }));
        setExams(sortExamsChronologically(list));
        markDone();
      },
      (err) => {
        if (err.message.toLowerCase().includes('permission')) return;
        handleFirestoreError(err, OperationType.LIST, 'exams');
      }
    );

    const unsubScores = onSnapshot(
      makeQuery('scores'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as ScoreRecord), id: d.id }));
        setScores(list);
        markDone();
      },
      (err) => {
        if (err.message.toLowerCase().includes('permission')) return;
        handleFirestoreError(err, OperationType.LIST, 'scores');
      }
    );

    const unsubTeachers = onSnapshot(
      makeQuery('teachers'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Teacher), id: d.id }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setTeachers(list);
        markDone();
      },
      (err) => {
        if (err.message.toLowerCase().includes('permission')) return;
        handleFirestoreError(err, OperationType.LIST, 'teachers');
      }
    );

    return () => {
      unsubConfig();
      unsubLearners();
      unsubExams();
      unsubScores();
      unsubTeachers();
    };
  }, [authReady, user]);

  useEffect(() => {
    if (user && configLoaded && !configExists && user.email === ADMIN_EMAIL && !seedingStatus) {
      seedDatabaseIfEmpty(user);
    }
  }, [user, configLoaded, configExists, seedingStatus, seedDatabaseIfEmpty]);

  const userEmailLower = (user?.email ?? '').trim().toLowerCase();
  const isPrimaryAdmin = Boolean(user && userEmailLower === ADMIN_EMAIL.toLowerCase());
  const isSecondaryAdmin = Boolean(
    user &&
      schoolConfig.secondaryAdminEmail &&
      userEmailLower === schoolConfig.secondaryAdminEmail.trim().toLowerCase()
  );

  const matchedGoogleTeacher = useMemo(() => {
    if (!userEmailLower) return null;
    return teachers.find((t) => t.email?.trim().toLowerCase() === userEmailLower) ?? null;
  }, [teachers, userEmailLower]);

  const unlockedTeacher = useMemo(() => {
    if (!unlockedTeacherId) return null;
    const found = teachers.find((t) => t.id === unlockedTeacherId) ?? null;
    if (!found || found.revoked) return null;
    return found;
  }, [teachers, unlockedTeacherId]);

  const isAuthorizedAdminSession = Boolean(
    adminUnlocked && !unlockedTeacher && (isPrimaryAdmin || isSecondaryAdmin)
  );

  // Active teacher profile when unlocked via teacher login
  const activeTeacher = unlockedTeacher;

  // Always show Admin / Teacher login options unless explicitly unlocked in this session
  const requiresPortalLogin = useMemo(() => {
    if (!user || accessDenied) return false;
    if (unlockedTeacher) return false;
    if (isAuthorizedAdminSession) return false;
    return true;
  }, [user, accessDenied, unlockedTeacher, isAuthorizedAdminSession]);

  const requiresTeacherPassword = requiresPortalLogin;

  const access = useMemo(() => {
    const isEmailDelegatedAdmin = Boolean(
      userEmailLower &&
        (schoolConfig.delegatedAdminEmails ?? []).some((e) => e.toLowerCase() === userEmailLower)
    );
    const isEmailExamManager = Boolean(
      userEmailLower &&
        (schoolConfig.examManagerEmails ?? []).some((e) => e.toLowerCase() === userEmailLower)
    );
    return computeEffectiveAccess({
      isPrimaryAdmin: isPrimaryAdmin && isAuthorizedAdminSession,
      isSecondaryAdmin: isSecondaryAdmin && isAuthorizedAdminSession,
      activeTeacher,
      isEmailDelegatedAdmin: isAuthorizedAdminSession && isEmailDelegatedAdmin,
      isEmailExamManager: isAuthorizedAdminSession && isEmailExamManager,
    });
  }, [
    isPrimaryAdmin,
    isSecondaryAdmin,
    isAuthorizedAdminSession,
    activeTeacher,
    userEmailLower,
    schoolConfig.delegatedAdminEmails,
    schoolConfig.examManagerEmails,
  ]);

  const signInWithGoogle = useCallback(async (roleIntent?: 'admin' | 'teacher', adminEmail?: string) => {
    setPendingLoginError(null);
    if (roleIntent) {
      setLoginRoleIntent(roleIntent);
    }
    if (roleIntent === 'admin' && adminEmail?.trim()) {
      pendingAdminEmailRef.current = adminEmail.trim().toLowerCase();
    } else {
      pendingAdminEmailRef.current = null;
    }

    const cred = await signInWithPopup(auth, googleProvider);
    if (cred.user) {
      try {
        sessionStorage.removeItem(`mnyalatsoni_teacher_${cred.user.uid}`);
        sessionStorage.removeItem(`mnyalatsoni_admin_${cred.user.uid}`);
      } catch {
        // ignore
      }
      setUnlockedTeacherId(null);
      setAdminUnlocked(false);
    }
  }, []);

  const logout = useCallback(async () => {
    if (user) {
      try {
        sessionStorage.removeItem(`mnyalatsoni_teacher_${user.uid}`);
        sessionStorage.removeItem(`mnyalatsoni_admin_${user.uid}`);
      } catch {
        // ignore storage errors
      }
    }
    pendingAdminEmailRef.current = null;
    setPendingLoginError(null);
    setLoginRoleIntent(null);
    setUnlockedTeacherId(null);
    setAdminUnlocked(false);
    await signOut(auth);
  }, [user]);

  const logoutPortal = useCallback(() => {
    if (user) {
      try {
        sessionStorage.removeItem(`mnyalatsoni_teacher_${user.uid}`);
        sessionStorage.removeItem(`mnyalatsoni_admin_${user.uid}`);
      } catch {
        // ignore
      }
    }
    pendingAdminEmailRef.current = null;
    setPendingLoginError(null);
    setUnlockedTeacherId(null);
    setAdminUnlocked(false);
  }, [user]);

  const lockTeacherSession = useCallback(() => {
    logoutPortal();
  }, [logoutPortal]);

  const loginAdminWithEmail = useCallback(
    async (enteredEmail: string): Promise<{ ok: boolean; error?: string }> => {
      const cleaned = enteredEmail.trim().toLowerCase();
      if (!cleaned) {
        return { ok: false, error: 'Please enter your saved Administrator email address.' };
      }

      const savedAdminEmails = new Set<string>([ADMIN_EMAIL.toLowerCase()]);
      if (schoolConfig.secondaryAdminEmail?.trim()) {
        savedAdminEmails.add(schoolConfig.secondaryAdminEmail.trim().toLowerCase());
      }

      if (!savedAdminEmails.has(cleaned)) {
        return {
          ok: false,
          error: 'This email does not match the saved Primary or Secondary Admin email.',
        };
      }

      // If current Google user already matches this admin email, unlock immediately
      if (user?.email?.trim().toLowerCase() === cleaned) {
        try {
          sessionStorage.removeItem(`mnyalatsoni_teacher_${user.uid}`);
          sessionStorage.setItem(`mnyalatsoni_admin_${user.uid}`, '1');
        } catch {
          // ignore
        }
        setPendingLoginError(null);
        setUnlockedTeacherId(null);
        setAdminUnlocked(true);
        return { ok: true };
      }

      // Otherwise verify identity via Google popup for that admin email
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        const signedEmail = cred.user?.email?.trim().toLowerCase() ?? '';
        if (signedEmail !== cleaned) {
          return {
            ok: false,
            error: `Signed in as ${signedEmail || 'unknown'}, which does not match ${cleaned}.`,
          };
        }
        try {
          sessionStorage.removeItem(`mnyalatsoni_teacher_${cred.user.uid}`);
          sessionStorage.setItem(`mnyalatsoni_admin_${cred.user.uid}`, '1');
        } catch {
          // ignore
        }
        setPendingLoginError(null);
        setUnlockedTeacherId(null);
        setAdminUnlocked(true);
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'Google verification was cancelled. Sign in with the saved Admin Google account.',
        };
      }
    },
    [schoolConfig.secondaryAdminEmail, user]
  );

  // If user initiated Admin login from signed-out screen with an email, auto-verify once config loads
  useEffect(() => {
    const pendingEmail = pendingAdminEmailRef.current;
    if (!pendingEmail || !user || !configLoaded || accessDenied) return;
    pendingAdminEmailRef.current = null;

    const savedAdminEmails = new Set<string>([ADMIN_EMAIL.toLowerCase()]);
    if (schoolConfig.secondaryAdminEmail?.trim()) {
      savedAdminEmails.add(schoolConfig.secondaryAdminEmail.trim().toLowerCase());
    }

    if (!savedAdminEmails.has(pendingEmail)) {
      setPendingLoginError('Entered email does not match the saved Primary or Secondary Admin email.');
      return;
    }

    if (user.email?.trim().toLowerCase() !== pendingEmail) {
      setPendingLoginError(
        `Signed in Google account (${user.email}) does not match ${pendingEmail}.`
      );
      return;
    }

    try {
      sessionStorage.removeItem(`mnyalatsoni_teacher_${user.uid}`);
      sessionStorage.setItem(`mnyalatsoni_admin_${user.uid}`, '1');
    } catch {
      // ignore
    }
    setPendingLoginError(null);
    setUnlockedTeacherId(null);
    setAdminUnlocked(true);
  }, [user, configLoaded, accessDenied, schoolConfig.secondaryAdminEmail]);

  const unlockTeacherWithPassword = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!password) {
        return { ok: false, error: 'Enter the password given by the School Administrator.' };
      }

      const teachersWithPwd = teachers.filter(
        (t) => t.hasPassword && t.passwordSalt && t.passwordHash
      );
      if (teachersWithPwd.length === 0) {
        return {
          ok: false,
          error: 'No teacher passwords have been set yet. Ask the Administrator to set your password.',
        };
      }

      let matched: Teacher | null = null;
      for (const candidate of teachersWithPwd) {
        const valid = await verifyTeacherPassword(password, candidate.passwordSalt!, candidate.passwordHash!);
        if (valid) {
          matched = candidate;
          break;
        }
      }

      if (!matched) {
        return { ok: false, error: 'Incorrect password. Check the password given by your Administrator.' };
      }
      if (matched.revoked) {
        return {
          ok: false,
          error: 'Your portal access has been revoked by the School Administrator.',
        };
      }

      setAdminUnlocked(false);
      setUnlockedTeacherId(matched.id);
      if (user) {
        try {
          sessionStorage.setItem(`mnyalatsoni_teacher_${user.uid}`, matched.id);
          sessionStorage.removeItem(`mnyalatsoni_admin_${user.uid}`);
        } catch {
          // ignore
        }
      }
      return { ok: true };
    },
    [teachers, user]
  );

  const resetTeacherPasswordWithCurrent = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentPassword || !newPassword.trim()) {
        return { ok: false, error: 'Enter your current password and new preferred password.' };
      }
      if (newPassword.trim().length < 4) {
        return { ok: false, error: 'New preferred password must be at least 4 characters.' };
      }

      const teachersWithPwd = teachers.filter(
        (t) => t.hasPassword && t.passwordSalt && t.passwordHash
      );
      let candidate: Teacher | null = null;
      for (const t of teachersWithPwd) {
        const valid = await verifyTeacherPassword(currentPassword, t.passwordSalt!, t.passwordHash!);
        if (valid) {
          candidate = t;
          break;
        }
      }

      if (!candidate) {
        return { ok: false, error: 'Current password is incorrect.' };
      }
      if (candidate.revoked) {
        return { ok: false, error: 'Your portal access has been revoked by the School Administrator.' };
      }
      if (candidate.canResetPassword === false) {
        return {
          ok: false,
          error: 'Self-service password reset has been revoked for your account by the Administrator.',
        };
      }

      for (const other of teachersWithPwd) {
        if (other.id === candidate.id) continue;
        const collides = await verifyTeacherPassword(newPassword.trim(), other.passwordSalt!, other.passwordHash!);
        if (collides) {
          return {
            ok: false,
            error: 'Please choose a different password (that password is already in use by another staff member).',
          };
        }
      }

      const nextSalt = generateSaltHex(16);
      const nextHash = await hashTeacherPassword(newPassword.trim(), nextSalt);
      try {
        await updateDoc(doc(db, 'teachers', candidate.id), {
          hasPassword: true,
          passwordSalt: nextSalt,
          passwordHash: nextHash,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `teachers/${candidate.id}`);
        return { ok: false, error: 'Could not save new password. Contact the Administrator.' };
      }

      setAdminUnlocked(false);
      setUnlockedTeacherId(candidate.id);
      if (user) {
        try {
          sessionStorage.setItem(`mnyalatsoni_teacher_${user.uid}`, candidate.id);
          sessionStorage.removeItem(`mnyalatsoni_admin_${user.uid}`);
        } catch {
          // ignore
        }
      }
      return { ok: true };
    },
    [teachers, user]
  );

  const changeOwnTeacherPassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (!activeTeacher) {
        return { ok: false, error: 'No active teacher session found.' };
      }
      if (activeTeacher.revoked) {
        return { ok: false, error: 'Your portal access has been revoked by the School Administrator.' };
      }
      if (activeTeacher.canResetPassword === false) {
        return {
          ok: false,
          error: 'Self-service password reset has been revoked for your account by the Administrator.',
        };
      }
      if (!activeTeacher.passwordSalt || !activeTeacher.passwordHash) {
        return { ok: false, error: 'No initial password is set yet.' };
      }
      const valid = await verifyTeacherPassword(
        currentPassword,
        activeTeacher.passwordSalt,
        activeTeacher.passwordHash
      );
      if (!valid) {
        return { ok: false, error: 'Current password is incorrect.' };
      }
      return resetTeacherPasswordWithCurrent(currentPassword, newPassword);
    },
    [activeTeacher, resetTeacherPasswordWithCurrent]
  );

  const admitLearner = useCallback(
    async (input: Omit<Learner, 'id' | 'adminEmail' | 'staffEmails' | 'createdAt' | 'updatedAt'>) => {
      const id = `${sanitizeId(input.grade)}_${sanitizeId(input.name)}_${Date.now().toString(36)}`;
      try {
        await setDoc(doc(db, 'learners', id), {
          ...input,
          assessmentNo: input.assessmentNo ?? '',
          parentPhone: input.parentPhone ?? '',
          adminEmail: ADMIN_EMAIL,
          staffEmails: schoolConfig.staffEmails ?? [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `learners/${id}`);
      }
    },
    [schoolConfig.staffEmails]
  );

  const bulkAdmitLearners = useCallback(
    async (inputs: Omit<Learner, 'id' | 'adminEmail' | 'staffEmails' | 'createdAt' | 'updatedAt'>[]): Promise<number> => {
      if (inputs.length === 0) return 0;
      const baseTs = Date.now().toString(36);
      try {
        for (let i = 0; i < inputs.length; i += 400) {
          const chunk = inputs.slice(i, i + 400);
          const batch = writeBatch(db);
          chunk.forEach((input, idx) => {
            const id = `${sanitizeId(input.grade)}_${sanitizeId(input.name)}_${baseTs}_${i + idx}`;
            batch.set(doc(db, 'learners', id), {
              ...input,
              assessmentNo: input.assessmentNo ?? '',
              parentPhone: input.parentPhone ?? '',
              adminEmail: ADMIN_EMAIL,
              staffEmails: schoolConfig.staffEmails ?? [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        }
        return inputs.length;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'learners/bulkAdmit');
        return 0;
      }
    },
    [schoolConfig.staffEmails]
  );

  const updateLearner = useCallback(async (id: string, patch: Partial<Learner>) => {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    const allowed = ['name', 'grade', 'gender', 'assessmentNo', 'parentPhone', 'residence', 'status'] as const;
    for (const key of allowed) {
      if (patch[key] !== undefined) cleanPatch[key] = patch[key];
    }
    try {
      await updateDoc(doc(db, 'learners', id), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `learners/${id}`);
    }
  }, []);

  const bulkUpdateLearners = useCallback(
    async (updates: { id: string; patch: Partial<Learner> }[]): Promise<number> => {
      if (updates.length === 0) return 0;
      const allowed = ['name', 'grade', 'gender', 'assessmentNo', 'parentPhone', 'residence', 'status'] as const;
      try {
        for (let i = 0; i < updates.length; i += 400) {
          const chunk = updates.slice(i, i + 400);
          const batch = writeBatch(db);
          for (const item of chunk) {
            const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
            for (const key of allowed) {
              if (item.patch[key] !== undefined) cleanPatch[key] = item.patch[key];
            }
            batch.update(doc(db, 'learners', item.id), cleanPatch);
          }
          await batch.commit();
        }
        return updates.length;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'learners/bulkUpdate');
        return 0;
      }
    },
    []
  );

  const syncRegisterRecords = useCallback(async (): Promise<number> => {
    const updates: { id: string; patch: Partial<Learner> }[] = [];
    for (const l of learners) {
      const meta = matchRegisterRecord(l.id, l.name);
      if (!meta) continue;
      const patch: Partial<Learner> = {};
      if (meta.assessmentNo && l.assessmentNo !== meta.assessmentNo) {
        patch.assessmentNo = meta.assessmentNo;
      }
      if (meta.parentPhone && l.parentPhone !== meta.parentPhone) {
        patch.parentPhone = meta.parentPhone;
      }
      if (meta.residence && l.residence !== meta.residence) {
        patch.residence = meta.residence;
      }
      if (meta.gender !== 'Unspecified' && l.gender !== meta.gender) {
        patch.gender = meta.gender;
      }
      if (
        meta.fullName &&
        meta.fullName.length > l.name.length &&
        meta.fullName.toLowerCase().startsWith(l.name.toLowerCase())
      ) {
        patch.name = meta.fullName;
      }
      if (Object.keys(patch).length > 0) {
        updates.push({ id: l.id, patch });
      }
    }
    if (updates.length === 0) return 0;
    return bulkUpdateLearners(updates);
  }, [learners, bulkUpdateLearners]);

  // One-time non-destructive backfill of assessmentNo, parentPhone, gender, residence for existing seeded learners
  useEffect(() => {
    if (!user || dataLoading || seedingStatus || registerSyncedRef.current || learners.length === 0) {
      return;
    }
    if (!access.isAdmin) return;
    registerSyncedRef.current = true;
    const backfill: { id: string; patch: Partial<Learner> }[] = [];
    for (const l of learners) {
      const meta = matchRegisterRecord(l.id, l.name);
      if (!meta) continue;
      const patch: Partial<Learner> = {};
      if (!l.assessmentNo && meta.assessmentNo) patch.assessmentNo = meta.assessmentNo;
      if (!l.parentPhone && meta.parentPhone) patch.parentPhone = meta.parentPhone;
      if (l.gender === 'Unspecified' && meta.gender !== 'Unspecified') patch.gender = meta.gender;
      if (l.residence === 'Day' && meta.residence === 'Boarder') patch.residence = 'Boarder';
      if (
        meta.fullName &&
        meta.fullName.length > l.name.length &&
        meta.fullName.toLowerCase().startsWith(l.name.toLowerCase())
      ) {
        patch.name = meta.fullName;
      }
      if (Object.keys(patch).length > 0) {
        backfill.push({ id: l.id, patch });
      }
    }
    if (backfill.length > 0) {
      bulkUpdateLearners(backfill);
    }
  }, [user, dataLoading, seedingStatus, learners, bulkUpdateLearners, access.isAdmin]);

  const verifyAdminDeletePassword = useCallback(
    async (password: string): Promise<boolean> => {
      if (
        !schoolConfig.hasDeletePassword ||
        !schoolConfig.deletePasswordSalt ||
        !schoolConfig.deletePasswordHash
      ) {
        return false;
      }
      return verifyTeacherPassword(
        password,
        schoolConfig.deletePasswordSalt,
        schoolConfig.deletePasswordHash
      );
    },
    [schoolConfig.hasDeletePassword, schoolConfig.deletePasswordSalt, schoolConfig.deletePasswordHash]
  );

  const removeLearner = useCallback(
    async (id: string, deletePassword?: string) => {
      if (
        !schoolConfig.hasDeletePassword ||
        !schoolConfig.deletePasswordSalt ||
        !schoolConfig.deletePasswordHash
      ) {
        throw new Error(
          'Admin deletion password is not set yet. An administrator must set one in Settings first.'
        );
      }
      if (!deletePassword || !(await verifyAdminDeletePassword(deletePassword))) {
        throw new Error('Incorrect Admin deletion password.');
      }
      try {
        await deleteDoc(doc(db, 'learners', id));
        const learnerScores = scores.filter((s) => s.learnerId === id);
        for (let i = 0; i < learnerScores.length; i += 400) {
          const batch = writeBatch(db);
          for (const sc of learnerScores.slice(i, i + 400)) {
            batch.delete(doc(db, 'scores', sc.id));
          }
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `learners/${id}`);
      }
    },
    [
      scores,
      schoolConfig.hasDeletePassword,
      schoolConfig.deletePasswordSalt,
      schoolConfig.deletePasswordHash,
      verifyAdminDeletePassword,
    ]
  );

  const saveExam = useCallback(
    async (exam: Omit<Exam, 'adminEmail' | 'staffEmails' | 'createdAt' | 'updatedAt'>, isNew = false) => {
      const id = isNew ? `exam_${sanitizeId(exam.name)}_${exam.year}_${Date.now().toString(36)}` : exam.id;
      try {
        if (isNew) {
          await setDoc(doc(db, 'exams', id), {
            name: exam.name,
            term: exam.term,
            year: exam.year,
            order: exam.order,
            closingDate: exam.closingDate ?? '',
            nextOpeningDate: exam.nextOpeningDate ?? '',
            deadline: exam.deadline ?? '',
            status: exam.status ?? 'open',
            publishedAt: exam.publishedAt ?? '',
            publishedBy: exam.publishedBy ?? '',
            section: exam.section ?? 'all',
            grades: exam.grades,
            adminEmail: ADMIN_EMAIL,
            staffEmails: schoolConfig.staffEmails ?? [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const payload: Record<string, unknown> = {
            name: exam.name,
            term: exam.term,
            year: exam.year,
            order: exam.order,
            closingDate: exam.closingDate ?? '',
            nextOpeningDate: exam.nextOpeningDate ?? '',
            section: exam.section ?? 'all',
            grades: exam.grades,
            updatedAt: serverTimestamp(),
          };
          if (exam.deadline !== undefined) payload.deadline = exam.deadline;
          if (exam.status !== undefined) payload.status = exam.status;
          if (exam.publishedAt !== undefined) payload.publishedAt = exam.publishedAt;
          if (exam.publishedBy !== undefined) payload.publishedBy = exam.publishedBy;
          await updateDoc(doc(db, 'exams', id), payload);
        }
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `exams/${id}`);
      }
    },
    [schoolConfig.staffEmails]
  );

  const publishExamResults = useCallback(
    async (examId: string) => {
      const publisher = activeTeacher?.name || user?.displayName || user?.email || 'Administrator';
      try {
        await updateDoc(doc(db, 'exams', examId), {
          status: 'published',
          publishedAt: new Date().toISOString().slice(0, 16),
          publishedBy: publisher.slice(0, 120),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `exams/${examId}`);
      }
    },
    [activeTeacher, user]
  );

  const setExamStatusAndDeadline = useCallback(
    async (
      examId: string,
      patch: { status?: 'open' | 'published' | 'locked'; deadline?: string; closingDate?: string; nextOpeningDate?: string }
    ) => {
      const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.status !== undefined) clean.status = patch.status;
      if (patch.deadline !== undefined) clean.deadline = patch.deadline;
      if (patch.closingDate !== undefined) clean.closingDate = patch.closingDate;
      if (patch.nextOpeningDate !== undefined) clean.nextOpeningDate = patch.nextOpeningDate;
      if (patch.status === 'published') {
        const publisher = activeTeacher?.name || user?.displayName || user?.email || 'Administrator';
        clean.publishedAt = new Date().toISOString().slice(0, 16);
        clean.publishedBy = publisher.slice(0, 120);
      }
      try {
        await updateDoc(doc(db, 'exams', examId), clean);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `exams/${examId}`);
      }
    },
    [activeTeacher, user]
  );

  const deleteExam = useCallback(
    async (examId: string, deletePassword?: string) => {
      if (
        !schoolConfig.hasDeletePassword ||
        !schoolConfig.deletePasswordSalt ||
        !schoolConfig.deletePasswordHash
      ) {
        throw new Error(
          'Admin deletion password is not set yet. An administrator must set one in Settings first.'
        );
      }
      if (!deletePassword || !(await verifyAdminDeletePassword(deletePassword))) {
        throw new Error('Incorrect Admin deletion password.');
      }
      const targetExam = exams.find((e) => e.id === examId);
      if (targetExam?.status === 'published') {
        throw new Error('Published exams cannot be deleted. Unpublish the exam first.');
      }
      try {
        await deleteDoc(doc(db, 'exams', examId));
        const examScores = scores.filter((s) => s.examId === examId);
        for (let i = 0; i < examScores.length; i += 400) {
          const batch = writeBatch(db);
          for (const sc of examScores.slice(i, i + 400)) {
            batch.delete(doc(db, 'scores', sc.id));
          }
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `exams/${examId}`);
      }
    },
    [
      exams,
      scores,
      schoolConfig.hasDeletePassword,
      schoolConfig.deletePasswordSalt,
      schoolConfig.deletePasswordHash,
      verifyAdminDeletePassword,
    ]
  );

  const submitSubjectMarkList = useCallback(
    async (examId: string, grade: string, subjectKey: string, learnersCount: number) => {
      const targetExam = exams.find((e) => e.id === examId);
      if (targetExam?.status === 'published') {
        throw new Error('This exam is already published and locked.');
      }
      const submitter =
        activeTeacher?.name || user?.displayName || user?.email || 'Teacher';
      const subKey = `${grade}::${subjectKey}`;
      const nextSubmissions = {
        ...(targetExam?.submissions ?? {}),
        [subKey]: {
          submittedBy: submitter.slice(0, 100),
          submittedAt: new Date().toISOString().slice(0, 16),
          learnersCount,
        },
      };
      try {
        await updateDoc(doc(db, 'exams', examId), {
          submissions: nextSubmissions,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `exams/${examId}`);
      }
    },
    [exams, activeTeacher, user]
  );

  const saveExamMarksBatch = useCallback(
    async (
      examId: string,
      gradeAtExam: string,
      updates: { learnerId: string; marks: Record<string, number | null> }[]
    ) => {
      const targetExam = exams.find((e) => e.id === examId);
      if (targetExam?.status === 'published') {
        throw new Error('Exam results are published and locked. Admin must unpublish first.');
      }
      const existingMap = new Map<string, ScoreRecord>();
      for (const s of scores) {
        if (s.examId === examId) existingMap.set(s.learnerId, s);
      }

      const builtInSet = new Set<string>(BUILT_IN_SUBJECT_KEYS);

      try {
        for (let i = 0; i < updates.length; i += 400) {
          const chunk = updates.slice(i, i + 400);
          const batch = writeBatch(db);
          for (const item of chunk) {
            const docId = `${examId}_${item.learnerId}`;
            const prev = existingMap.get(item.learnerId);

            const builtInPayload: Record<string, number | null> = {};
            for (const key of BUILT_IN_SUBJECT_KEYS as BuiltInSubjectKey[]) {
              const incomingVal = item.marks[key];
              builtInPayload[key] =
                incomingVal !== undefined
                  ? incomingVal
                  : prev?.[key] !== undefined
                  ? (prev[key] ?? null)
                  : null;
            }

            const mergedCustom: Record<string, number | null> = {
              ...(prev?.customScores ?? {}),
            };
            for (const [k, v] of Object.entries(item.marks)) {
              if (!builtInSet.has(k) && v !== undefined) {
                mergedCustom[k] = v;
              }
            }

            const payload: Record<string, unknown> = {
              learnerId: item.learnerId,
              examId,
              gradeAtExam: prev?.gradeAtExam || gradeAtExam,
              ...builtInPayload,
              adminEmail: ADMIN_EMAIL,
              staffEmails: schoolConfig.staffEmails ?? [],
              updatedAt: serverTimestamp(),
            };
            if (Object.keys(mergedCustom).length > 0) {
              payload.customScores = mergedCustom;
            }

            batch.set(doc(db, 'scores', docId), payload);
          }
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `scores/${examId}`);
      }
    },
    [exams, scores, schoolConfig.staffEmails]
  );

  const syncStaffEmails = useCallback(
    async (emails: string[], extraConfigPatch?: Record<string, unknown>) => {
      const cleaned = Array.from(
        new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))
      ).slice(0, 50);
      try {
        await updateDoc(doc(db, 'schoolConfig', SCHOOL_CONFIG_ID), {
          staffEmails: cleaned,
          ...(extraConfigPatch ?? {}),
          updatedAt: serverTimestamp(),
        });
        const allDocs: { col: string; id: string }[] = [
          ...learners.map((l) => ({ col: 'learners', id: l.id })),
          ...exams.map((e) => ({ col: 'exams', id: e.id })),
          ...scores.map((s) => ({ col: 'scores', id: s.id })),
          ...teachers.map((t) => ({ col: 'teachers', id: t.id })),
        ];
        for (let i = 0; i < allDocs.length; i += 400) {
          const batch = writeBatch(db);
          for (const d of allDocs.slice(i, i + 400)) {
            batch.update(doc(db, d.col, d.id), { staffEmails: cleaned, updatedAt: serverTimestamp() });
          }
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'staffEmails');
      }
    },
    [learners, exams, scores, teachers]
  );

  const saveTeacher = useCallback(
    async (
      teacher: Omit<Teacher, 'adminEmail' | 'staffEmails' | 'createdAt' | 'updatedAt'>,
      isNew = false,
      plainPassword?: string
    ) => {
      const id = isNew ? `t_${sanitizeId(teacher.name)}_${Date.now().toString(36)}` : teacher.id;
      const existingTeacher = !isNew ? teachers.find((t) => t.id === id) : undefined;

      let hasPassword = Boolean(existingTeacher?.hasPassword);
      let passwordSalt = existingTeacher?.passwordSalt ?? '';
      let passwordHash = existingTeacher?.passwordHash ?? '';

      if (plainPassword && plainPassword.trim().length > 0) {
        passwordSalt = generateSaltHex(16);
        passwordHash = await hashTeacherPassword(plainPassword.trim(), passwordSalt);
        hasPassword = true;
      }

      const cleanEmail = teacher.email.trim().toLowerCase();
      const permissions = teacher.permissions ?? {};

      // Ensure teacher's email is in staffEmails and sync delegation lists on schoolConfig
      const nextStaffSet = new Set((schoolConfig.staffEmails ?? []).map((e) => e.toLowerCase()));
      if (cleanEmail) nextStaffSet.add(cleanEmail);
      const nextStaff = Array.from(nextStaffSet).slice(0, 50);

      const delegatedAdminSet = new Set(
        (schoolConfig.delegatedAdminEmails ?? []).map((e) => e.toLowerCase())
      );
      const examManagerSet = new Set(
        (schoolConfig.examManagerEmails ?? []).map((e) => e.toLowerCase())
      );

      if (cleanEmail) {
        if (permissions.isDelegatedAdmin) delegatedAdminSet.add(cleanEmail);
        else delegatedAdminSet.delete(cleanEmail);

        if (permissions.canManageExams || permissions.canPublishExams) examManagerSet.add(cleanEmail);
        else examManagerSet.delete(cleanEmail);
      }

      const revoked = teacher.revoked ?? existingTeacher?.revoked ?? false;
      const canResetPassword = teacher.canResetPassword ?? existingTeacher?.canResetPassword ?? true;

      try {
        if (isNew) {
          await setDoc(doc(db, 'teachers', id), {
            name: teacher.name,
            email: cleanEmail,
            phone: teacher.phone,
            tscNo: teacher.tscNo,
            role: teacher.role,
            assignedClassGrade: teacher.assignedClassGrade,
            subjectAssignments: teacher.subjectAssignments.slice(0, 100),
            hasPassword,
            passwordSalt,
            passwordHash,
            revoked,
            canResetPassword,
            permissions,
            adminEmail: ADMIN_EMAIL,
            staffEmails: nextStaff,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'teachers', id), {
            name: teacher.name,
            email: cleanEmail,
            phone: teacher.phone,
            tscNo: teacher.tscNo,
            role: teacher.role,
            assignedClassGrade: teacher.assignedClassGrade,
            subjectAssignments: teacher.subjectAssignments.slice(0, 100),
            hasPassword,
            passwordSalt,
            passwordHash,
            revoked,
            canResetPassword,
            permissions,
            staffEmails: nextStaff,
            updatedAt: serverTimestamp(),
          });
        }

        const extraPatch: Record<string, unknown> = {
          delegatedAdminEmails: Array.from(delegatedAdminSet).slice(0, 10),
          examManagerEmails: Array.from(examManagerSet).slice(0, 10),
        };
        const staffChanged =
          nextStaff.length !== (schoolConfig.staffEmails ?? []).length ||
          nextStaff.some((e) => !(schoolConfig.staffEmails ?? []).includes(e));

        if (staffChanged) {
          await syncStaffEmails(nextStaff, extraPatch);
        } else {
          await updateDoc(doc(db, 'schoolConfig', SCHOOL_CONFIG_ID), {
            ...extraPatch,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `teachers/${id}`);
      }
    },
    [teachers, schoolConfig.staffEmails, schoolConfig.delegatedAdminEmails, schoolConfig.examManagerEmails, syncStaffEmails]
  );

  const setTeacherRevocation = useCallback(
    async (teacherId: string, patch: { revoked?: boolean; canResetPassword?: boolean }) => {
      const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.revoked !== undefined) clean.revoked = patch.revoked;
      if (patch.canResetPassword !== undefined) clean.canResetPassword = patch.canResetPassword;
      try {
        await updateDoc(doc(db, 'teachers', teacherId), clean);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `teachers/${teacherId}`);
      }
    },
    []
  );

  const deleteTeacher = useCallback(async (teacherId: string) => {
    try {
      await deleteDoc(doc(db, 'teachers', teacherId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teachers/${teacherId}`);
    }
  }, []);

  const updateSchoolConfig = useCallback(async (patch: Partial<SchoolConfig>) => {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    const allowed = [
      'name',
      'address',
      'email',
      'phone',
      'motto',
      'logoUrl',
      'primaryLogoUrl',
      'hasDeletePassword',
      'deletePasswordSalt',
      'deletePasswordHash',
      'academicYear',
      'termClosingDate',
      'nextOpeningDate',
      'hoiName',
      'primaryGrades',
      'gradeSubjects',
      'reportExamCount',
      'gradingBands',
      'primaryGradingBands',
      'secondaryAdminEmail',
      'delegatedAdminEmails',
      'examManagerEmails',
      'staffEmails',
    ] as const;
    for (const key of allowed) {
      if (patch[key] !== undefined) cleanPatch[key] = patch[key];
    }
    try {
      await updateDoc(doc(db, 'schoolConfig', SCHOOL_CONFIG_ID), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `schoolConfig/${SCHOOL_CONFIG_ID}`);
    }
  }, []);

  const setAdminDeletePassword = useCallback(
    async (newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (!access.isAdmin) {
        return { ok: false, error: 'Only an Administrator can set the deletion password.' };
      }
      if (!newPassword || newPassword.trim().length < 4) {
        return { ok: false, error: 'Deletion password must be at least 4 characters.' };
      }
      const salt = generateSaltHex();
      const hash = await hashTeacherPassword(newPassword, salt);
      try {
        await updateDoc(doc(db, 'schoolConfig', SCHOOL_CONFIG_ID), {
          hasDeletePassword: true,
          deletePasswordSalt: salt,
          deletePasswordHash: hash,
          updatedAt: serverTimestamp(),
        });
        return { ok: true };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `schoolConfig/${SCHOOL_CONFIG_ID}`);
        return { ok: false, error: 'Failed to save deletion password.' };
      }
    },
    [access.isAdmin]
  );

  const updateSecondaryAdmin = useCallback(
    async (secondaryEmail: string) => {
      const cleaned = secondaryEmail.trim().toLowerCase();
      const prevSecondary = (schoolConfig.secondaryAdminEmail ?? '').trim().toLowerCase();
      const nextStaff = new Set(
        (schoolConfig.staffEmails ?? [])
          .map((e) => e.trim().toLowerCase())
          .filter((e) => e && e !== prevSecondary)
      );
      if (cleaned) nextStaff.add(cleaned);
      await syncStaffEmails(Array.from(nextStaff), {
        secondaryAdminEmail: cleaned,
      });
    },
    [schoolConfig.secondaryAdminEmail, schoolConfig.staffEmails, syncStaffEmails]
  );

  const transitionLearnersGrade = useCallback(
    async (learnerIds: string[], _fromGrade: string, toGrade: string, markGraduated: boolean) => {
      try {
        for (let i = 0; i < learnerIds.length; i += 400) {
          const batch = writeBatch(db);
          for (const id of learnerIds.slice(i, i + 400)) {
            batch.update(doc(db, 'learners', id), {
              grade: toGrade,
              status: markGraduated ? 'graduated' : 'active',
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'learners/transition');
      }
    },
    []
  );

  const value = useMemo<PortalContextValue>(
    () => ({
      user,
      authReady,
      dataLoading,
      seedingStatus,
      accessDenied,
      schoolConfig: {
        ...schoolConfig,
        logoUrl: schoolConfig.logoUrl || '/favicon.ico',
        primaryLogoUrl: schoolConfig.primaryLogoUrl || '',
        hasDeletePassword: Boolean(
          schoolConfig.hasDeletePassword &&
            schoolConfig.deletePasswordSalt &&
            schoolConfig.deletePasswordHash
        ),
        primaryGrades: schoolConfig.primaryGrades ?? [],
        gradeSubjects: schoolConfig.gradeSubjects ?? {},
        reportExamCount: schoolConfig.reportExamCount ?? 2,
        secondaryAdminEmail: schoolConfig.secondaryAdminEmail ?? '',
        delegatedAdminEmails: schoolConfig.delegatedAdminEmails ?? [],
        examManagerEmails: schoolConfig.examManagerEmails ?? [],
        gradingBands: schoolConfig.gradingBands?.length === 8 ? schoolConfig.gradingBands : DEFAULT_GRADING_BANDS,
        primaryGradingBands:
          schoolConfig.primaryGradingBands?.length === 4
            ? schoolConfig.primaryGradingBands
            : DEFAULT_KPSEA_GRADING_BANDS,
      },
      learners,
      exams,
      scores,
      teachers,
      activeTeacher,
      access,
      requiresPortalLogin,
      requiresTeacherPassword,
      loginRoleIntent,
      pendingLoginError,
      matchedGoogleTeacher,
      signInWithGoogle,
      logout,
      logoutPortal,
      loginAdminWithEmail,
      unlockTeacherWithPassword,
      resetTeacherPasswordWithCurrent,
      changeOwnTeacherPassword,
      setTeacherRevocation,
      lockTeacherSession,
      admitLearner,
      bulkAdmitLearners,
      updateLearner,
      bulkUpdateLearners,
      syncRegisterRecords,
      removeLearner,
      saveExam,
      publishExamResults,
      setExamStatusAndDeadline,
      deleteExam,
      submitSubjectMarkList,
      saveExamMarksBatch,
      saveTeacher,
      deleteTeacher,
      updateSchoolConfig,
      setAdminDeletePassword,
      verifyAdminDeletePassword,
      updateSecondaryAdmin,
      syncStaffEmails,
      transitionLearnersGrade,
    }),
    [
      user,
      authReady,
      dataLoading,
      seedingStatus,
      accessDenied,
      schoolConfig,
      learners,
      exams,
      scores,
      teachers,
      activeTeacher,
      access,
      requiresPortalLogin,
      requiresTeacherPassword,
      loginRoleIntent,
      pendingLoginError,
      matchedGoogleTeacher,
      signInWithGoogle,
      logout,
      logoutPortal,
      loginAdminWithEmail,
      unlockTeacherWithPassword,
      resetTeacherPasswordWithCurrent,
      changeOwnTeacherPassword,
      setTeacherRevocation,
      lockTeacherSession,
      admitLearner,
      bulkAdmitLearners,
      updateLearner,
      bulkUpdateLearners,
      syncRegisterRecords,
      removeLearner,
      saveExam,
      publishExamResults,
      setExamStatusAndDeadline,
      deleteExam,
      submitSubjectMarkList,
      saveExamMarksBatch,
      saveTeacher,
      deleteTeacher,
      updateSchoolConfig,
      setAdminDeletePassword,
      verifyAdminDeletePassword,
      updateSecondaryAdmin,
      syncStaffEmails,
      transitionLearnersGrade,
    ]
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
};

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
