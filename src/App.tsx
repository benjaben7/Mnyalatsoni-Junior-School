import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamPublishingView } from './components/ExamPublishingView';
import { LearnerManagementView } from './components/LearnerManagementView';
import { LearnerProfileModal } from './components/LearnerProfileModal';
import { LearnerProgressView } from './components/LearnerProgressView';
import { MarksUploadView } from './components/MarksUploadView';
import { MeritListView } from './components/MeritListView';
import { ParentSmsView } from './components/ParentSmsView';
import { ReportCardsView } from './components/ReportCardsView';
import { SettingsView } from './components/SettingsView';
import { SubjectAnalysisView } from './components/SubjectAnalysisView';
import { TeachersView } from './components/TeachersView';
import { PortalProvider, usePortal } from './context/PortalContext';
import { JUNIOR_GRADES, Learner, PRIMARY_GRADES_CATALOG, SchoolSection } from './types';
import { getAllowedGradesForAccess } from './utils/authUtils';
import { getEnabledPrimaryGrades } from './utils/grading';

type NavTab =
  | 'dashboard'
  | 'merit'
  | 'subjects'
  | 'progress'
  | 'learners'
  | 'upload'
  | 'publish'
  | 'reports'
  | 'sms'
  | 'teachers'
  | 'settings';

type NavGroupId = 'overview' | 'assessments' | 'analytics' | 'admin';

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  group: NavGroupId;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'overview', icon: LayoutDashboard },
  { id: 'upload', label: 'Upload & Marks', group: 'assessments', icon: FileSpreadsheet },
  { id: 'publish', label: 'Exam Publishing', group: 'assessments', icon: Send },
  { id: 'merit', label: 'Merit Lists', group: 'analytics', icon: BarChart3 },
  { id: 'subjects', label: 'Subject Analysis', group: 'analytics', icon: Award },
  { id: 'progress', label: 'Learner Progress', group: 'analytics', icon: TrendingUp },
  { id: 'reports', label: 'Report Cards', group: 'analytics', icon: FileText },
  { id: 'learners', label: 'Learner Management', group: 'admin', icon: UserCheck },
  { id: 'sms', label: 'Parent SMS', group: 'admin', icon: MessageSquare },
  { id: 'teachers', label: 'Teachers & Roles', group: 'admin', icon: Users },
  { id: 'settings', label: 'Settings', group: 'admin', icon: Settings },
];

const NAV_GROUPS: { id: NavGroupId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'assessments', label: 'Assessments' },
  { id: 'analytics', label: 'Analytics & Reports' },
  { id: 'admin', label: 'Administration' },
];

const PortalShell: React.FC = () => {
  const {
    user,
    authReady,
    dataLoading,
    seedingStatus,
    accessDenied,
    schoolConfig,
    learners,
    activeTeacher,
    access,
    requiresPortalLogin,
    loginRoleIntent,
    pendingLoginError,
    signInWithGoogle,
    logout,
    logoutPortal,
    loginAdminWithEmail,
    unlockTeacherWithPassword,
    resetTeacherPasswordWithCurrent,
    changeOwnTeacherPassword,
    updateSchoolConfig,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [section, setSection] = useState<SchoolSection>('junior');
  const [selectedGrade, setSelectedGrade] = useState<string>('Grade 7');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inspectedLearner, setInspectedLearner] = useState<Learner | null>(null);
  const [reportTarget, setReportTarget] = useState<{ learnerId: string; examId: string } | null>(
    null
  );

  // Unified Portal Login (Admin & Teacher) state
  const [loginTab, setLoginTab] = useState<'admin' | 'teacher'>('admin');
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [teacherPassword, setTeacherPassword] = useState('');
  const [teacherResetMode, setTeacherResetMode] = useState(false);
  const [newPreferredPwd, setNewPreferredPwd] = useState('');
  const [confirmPreferredPwd, setConfirmPreferredPwd] = useState('');
  const [showGatePwd, setShowGatePwd] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateSuccess, setGateSuccess] = useState<string | null>(null);
  const [gateBusy, setGateBusy] = useState(false);

  // In-portal Teacher Password Reset Modal state
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [ownCurrentPwd, setOwnCurrentPwd] = useState('');
  const [ownNewPwd, setOwnNewPwd] = useState('');
  const [ownConfirmPwd, setOwnConfirmPwd] = useState('');
  const [ownPwdError, setOwnPwdError] = useState<string | null>(null);
  const [ownPwdSuccess, setOwnPwdSuccess] = useState<string | null>(null);
  const [ownPwdBusy, setOwnPwdBusy] = useState(false);

  useEffect(() => {
    if (loginRoleIntent) {
      setLoginTab(loginRoleIntent);
    } else if (user?.email) {
      const emailLower = user.email.trim().toLowerCase();
      const isAdminEmail =
        emailLower === schoolConfig.adminEmail?.trim().toLowerCase() ||
        (Boolean(schoolConfig.secondaryAdminEmail) &&
          emailLower === schoolConfig.secondaryAdminEmail?.trim().toLowerCase());
      setLoginTab(isAdminEmail ? 'admin' : 'teacher');
    }
  }, [
    loginRoleIntent,
    user?.email,
    schoolConfig.adminEmail,
    schoolConfig.secondaryAdminEmail,
  ]);

  useEffect(() => {
    if (pendingLoginError) {
      setGateError(pendingLoginError);
    }
  }, [pendingLoginError]);

  const visibleNavItems = useMemo(() => {
    return NAV_ITEMS.filter((item) => {
      switch (item.id) {
        case 'dashboard':
          return true;
        case 'merit':
          return access.canViewMerit;
        case 'subjects':
          return access.canViewSubjectAnalysis;
        case 'progress':
          return access.canViewLearnerProgress;
        case 'learners':
          return (
            access.isAdmin ||
            access.canManageAllLearners ||
            Boolean(access.assignedClassGrade) ||
            access.subjectAssignments.length > 0
          );
        case 'upload':
          return (
            access.isAdmin ||
            access.canManageAllLearners ||
            access.canManageExams ||
            Boolean(access.assignedClassGrade) ||
            access.subjectAssignments.length > 0
          );
        case 'publish':
          return access.isAdmin || access.canPublishExams || access.canManageExams;
        case 'reports':
          return access.canViewReports;
        case 'sms':
          return access.canSendSms;
        case 'teachers':
          return access.canManageTeachers;
        case 'settings':
          return (
            access.isAdmin ||
            access.canAccessSettings ||
            access.canManageExams ||
            access.canEditGrading
          );
      }
    });
  }, [access]);

  const effectiveTab: NavTab = useMemo(() => {
    if (visibleNavItems.some((item) => item.id === activeTab)) return activeTab;
    return visibleNavItems[0]?.id ?? 'dashboard';
  }, [visibleNavItems, activeTab]);

  const enabledPrimaryGrades = useMemo(
    () => getEnabledPrimaryGrades(schoolConfig, learners),
    [schoolConfig, learners]
  );

  const rawJuniorGrades = useMemo(() => {
    const base = new Set<string>([...JUNIOR_GRADES]);
    for (const l of learners) {
      if ((JUNIOR_GRADES as readonly string[]).includes(l.grade)) {
        base.add(l.grade);
      }
    }
    return Array.from(base);
  }, [learners]);

  const allowedJuniorGrades = useMemo(
    () => getAllowedGradesForAccess(rawJuniorGrades, access),
    [rawJuniorGrades, access]
  );

  const allowedPrimaryGrades = useMemo(
    () => getAllowedGradesForAccess(enabledPrimaryGrades, access),
    [enabledPrimaryGrades, access]
  );

  const effectiveSection: SchoolSection = useMemo(() => {
    if (section === 'primary' && allowedPrimaryGrades.length === 0 && allowedJuniorGrades.length > 0) {
      return 'junior';
    }
    if (section === 'junior' && allowedJuniorGrades.length === 0 && allowedPrimaryGrades.length > 0) {
      return 'primary';
    }
    return section;
  }, [section, allowedPrimaryGrades.length, allowedJuniorGrades.length]);

  const gradeOptions = useMemo(() => {
    return effectiveSection === 'primary' ? allowedPrimaryGrades : allowedJuniorGrades;
  }, [effectiveSection, allowedPrimaryGrades, allowedJuniorGrades]);

  const effectiveGrade = useMemo(() => {
    if (gradeOptions.includes(selectedGrade)) return selectedGrade;
    return gradeOptions[0] ?? '';
  }, [gradeOptions, selectedGrade]);

  const handleSwitchSection = (next: SchoolSection) => {
    setSection(next);
    if (next === 'junior') {
      if (!allowedJuniorGrades.includes(selectedGrade) && allowedJuniorGrades[0]) {
        setSelectedGrade(allowedJuniorGrades[0]);
      }
    } else {
      if (allowedPrimaryGrades.length > 0 && !allowedPrimaryGrades.includes(selectedGrade)) {
        setSelectedGrade(allowedPrimaryGrades[0]);
      }
    }
  };

  const handleEnablePrimaryGrade = async (grade: string) => {
    const next = PRIMARY_GRADES_CATALOG.filter(
      (g) => g === grade || enabledPrimaryGrades.includes(g)
    );
    await updateSchoolConfig({ primaryGrades: next });
    setSelectedGrade(grade);
  };

  const handleEnableAllPrimary = async () => {
    await updateSchoolConfig({ primaryGrades: [...PRIMARY_GRADES_CATALOG] });
    setSelectedGrade('Grade 1');
  };

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError(null);
    setGateSuccess(null);
    setGateBusy(true);
    try {
      const res = await loginAdminWithEmail(adminEmailInput);
      if (!res.ok) {
        setGateError(res.error || 'Could not verify Administrator email.');
      }
    } finally {
      setGateBusy(false);
    }
  };

  const handleTeacherUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError(null);
    setGateSuccess(null);
    setGateBusy(true);
    try {
      if (teacherResetMode) {
        if (newPreferredPwd.trim() !== confirmPreferredPwd.trim()) {
          setGateError('New password and confirmation do not match.');
          return;
        }
        const res = await resetTeacherPasswordWithCurrent(teacherPassword, newPreferredPwd);
        if (!res.ok) {
          setGateError(res.error || 'Could not update password.');
        } else {
          setTeacherPassword('');
          setNewPreferredPwd('');
          setConfirmPreferredPwd('');
          setTeacherResetMode(false);
        }
      } else {
        const res = await unlockTeacherWithPassword(teacherPassword);
        if (!res.ok) {
          setGateError(res.error || 'Could not verify teacher password.');
        } else {
          setTeacherPassword('');
        }
      }
    } finally {
      setGateBusy(false);
    }
  };

  const handleOwnPwdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnPwdError(null);
    setOwnPwdSuccess(null);
    if (ownNewPwd.trim() !== ownConfirmPwd.trim()) {
      setOwnPwdError('New password and confirmation do not match.');
      return;
    }
    setOwnPwdBusy(true);
    try {
      const res = await changeOwnTeacherPassword(ownCurrentPwd, ownNewPwd);
      if (!res.ok) {
        setOwnPwdError(res.error || 'Failed to update password.');
      } else {
        setOwnPwdSuccess('Your preferred password has been saved.');
        setOwnCurrentPwd('');
        setOwnNewPwd('');
        setOwnConfirmPwd('');
      }
    } finally {
      setOwnPwdBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center p-6">
        <div className="text-sm text-slate-300">Connecting to Mnyalatsoni Junior School Portal...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-navy-850 border border-navy-700 rounded-xl p-7 space-y-5 shadow-lg shadow-black/25">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg border border-navy-600 bg-white flex items-center justify-center overflow-hidden shrink-0">
              {schoolConfig.logoUrl ? (
                <img src={schoolConfig.logoUrl} alt="School Crest" className="w-9 h-9 object-contain" />
              ) : (
                <GraduationCap className="w-5 h-5 text-navy-900" />
              )}
            </div>
            <div>
              <h1 className="text-lg font-bold text-white leading-tight">
                {schoolConfig.name || 'Mnyalatsoni Junior School'}
              </h1>
              <p className="text-xs text-slate-400">
                {schoolConfig.address} · {schoolConfig.motto}
              </p>
            </div>
          </div>

          <div>
            <h2 className="text-sm font-bold text-slate-100">Portal Login</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Choose whether you are logging in as School Administrator or Teacher.
            </p>
          </div>

          {/* Admin vs Teacher Choice Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setLoginTab('admin');
                setGateError(null);
              }}
              className={`p-3 rounded-lg border text-left transition-colors ${
                loginTab === 'admin'
                  ? 'border-sky-400/70 bg-navy-800 text-white'
                  : 'border-navy-700 bg-navy-900 text-slate-300 hover:bg-navy-800/70'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <ShieldCheck className="w-4 h-4 text-sky-400" />
                Admin
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Full portal &amp; staff control</p>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginTab('teacher');
                setGateError(null);
              }}
              className={`p-3 rounded-lg border text-left transition-colors ${
                loginTab === 'teacher'
                  ? 'border-sky-400/70 bg-navy-800 text-white'
                  : 'border-navy-700 bg-navy-900 text-slate-300 hover:bg-navy-800/70'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <KeyRound className="w-4 h-4 text-sky-400" />
                Teacher
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Secret password only</p>
            </button>
          </div>

          {gateError && (
            <div className="px-3 py-2.5 rounded-lg bg-rose-950/70 border border-rose-700/70 text-xs text-rose-200">
              {gateError}
            </div>
          )}

          {loginTab === 'admin' ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setGateError(null);
                setGateBusy(true);
                try {
                  await signInWithGoogle('admin', adminEmailInput);
                } catch {
                  setGateError('Google sign-in was cancelled. Please try again.');
                } finally {
                  setGateBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Saved Administrator Email
                </label>
                <input
                  type="email"
                  required
                  value={adminEmailInput}
                  onChange={(e) => setAdminEmailInput(e.target.value)}
                  placeholder="Enter saved admin email"
                  className="w-full px-3 py-2 text-xs bg-navy-950 border border-navy-700 text-white placeholder-slate-500 rounded-lg focus:outline-none focus:border-sky-400"
                />
              </div>
              <button
                type="submit"
                disabled={gateBusy}
                className="w-full py-2.5 px-4 bg-navy-500 hover:bg-navy-600 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                {gateBusy ? 'Connecting...' : 'Log in as Admin with Google'}
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                Teachers log in with only their given password (no teacher email required). Connect
                this browser once with an authorized school device Google account to continue.
              </p>
              <button
                type="button"
                disabled={gateBusy}
                onClick={async () => {
                  setGateError(null);
                  setGateBusy(true);
                  try {
                    await signInWithGoogle('teacher');
                  } catch {
                    setGateError('Google sign-in was cancelled. Please try again.');
                  } finally {
                    setGateBusy(false);
                  }
                }}
                className="w-full py-2.5 px-4 bg-navy-500 hover:bg-navy-600 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <BookOpen className="w-4 h-4" />
                {gateBusy ? 'Connecting...' : 'Continue as Teacher with Google'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-navy-850 border border-navy-700 rounded-xl p-7">
          <h2 className="text-base font-bold text-white">Authorization Required</h2>
          <p className="mt-2 text-xs text-slate-300 leading-relaxed">
            Signed in as <strong className="text-white">{user.email}</strong>. To protect learner records, ask the school
            administrator ({schoolConfig.adminEmail}) to admit you under{' '}
            <strong className="text-white">Teachers &amp; Roles</strong> or add your Google email to Staff Access.
          </p>
          <button
            type="button"
            onClick={logout}
            className="mt-5 px-4 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-100 rounded-lg hover:bg-navy-800"
          >
            Sign Out &amp; Switch Account
          </button>
        </div>
      </div>
    );
  }

  if (requiresPortalLogin) {
    return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-navy-850 border border-navy-700 rounded-xl p-7 space-y-5 shadow-lg shadow-black/25">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg border border-navy-600 bg-white flex items-center justify-center overflow-hidden shrink-0">
              {schoolConfig.logoUrl ? (
                <img src={schoolConfig.logoUrl} alt="School Crest" className="w-9 h-9 object-contain" />
              ) : (
                <GraduationCap className="w-5 h-5 text-navy-900" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white truncate">
                {schoolConfig.name || 'Mnyalatsoni Junior School'}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Portal Login · Google device: <strong className="text-slate-200">{user.email}</strong>
              </p>
            </div>
          </div>

          {/* Admin vs Teacher Login Choice */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setLoginTab('admin');
                setGateError(null);
                setGateSuccess(null);
              }}
              className={`p-3 rounded-lg border text-left transition-colors ${
                loginTab === 'admin'
                  ? 'border-sky-400/70 bg-navy-800 text-white'
                  : 'border-navy-700 bg-navy-900 text-slate-300 hover:bg-navy-800/70'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <ShieldCheck className="w-4 h-4 text-sky-400" />
                Log in as Admin
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Enter saved admin email</p>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginTab('teacher');
                setGateError(null);
                setGateSuccess(null);
              }}
              className={`p-3 rounded-lg border text-left transition-colors ${
                loginTab === 'teacher'
                  ? 'border-sky-400/70 bg-navy-800 text-white'
                  : 'border-navy-700 bg-navy-900 text-slate-300 hover:bg-navy-800/70'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <KeyRound className="w-4 h-4 text-sky-400" />
                Log in as Teacher
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Enter given password only</p>
            </button>
          </div>

          {gateError && (
            <div className="px-3 py-2.5 rounded-lg bg-rose-950/70 border border-rose-700/70 text-xs text-rose-200">
              {gateError}
            </div>
          )}
          {gateSuccess && (
            <div className="px-3 py-2.5 rounded-lg bg-emerald-950/70 border border-emerald-700/70 text-xs text-emerald-200">
              {gateSuccess}
            </div>
          )}

          {loginTab === 'admin' ? (
            <form onSubmit={handleAdminLoginSubmit} className="space-y-3.5">
              <p className="text-xs text-slate-300 leading-relaxed">
                Enter your saved Primary or Secondary Administrator email address to open the portal
                with full administrative control.
              </p>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Saved Administrator Email
                </label>
                <input
                  type="email"
                  required
                  value={adminEmailInput}
                  onChange={(e) => setAdminEmailInput(e.target.value)}
                  placeholder="Enter saved admin email"
                  className="w-full px-3 py-2 text-xs bg-navy-950 border border-navy-700 text-white placeholder-slate-500 rounded-lg focus:outline-none focus:border-sky-400"
                />
              </div>
              <div className="pt-1 flex items-center gap-2">
                <button
                  type="submit"
                  disabled={gateBusy || dataLoading}
                  className="flex-1 py-2.5 px-4 bg-navy-500 hover:bg-navy-600 text-white text-xs font-semibold rounded-lg disabled:opacity-50"
                >
                  {dataLoading ? 'Loading portal...' : 'Open Admin Portal'}
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="py-2.5 px-3 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800"
                >
                  Switch Google
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleTeacherUnlockSubmit} className="space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                {teacherResetMode
                  ? 'Enter your current given password to set your own preferred password.'
                  : 'Enter only the password given by the School Administrator to open your assigned classes.'}
              </p>

              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  {teacherResetMode ? 'Current Password' : 'Teacher Password'}
                </label>
                <div className="relative">
                  <input
                    type={showGatePwd ? 'text' : 'password'}
                    required
                    value={teacherPassword}
                    onChange={(e) => setTeacherPassword(e.target.value)}
                    placeholder="Enter given password"
                    className="w-full pl-3 pr-9 py-2 text-xs bg-navy-950 border border-navy-700 text-white placeholder-slate-500 rounded-lg font-mono-num focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGatePwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  >
                    {showGatePwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {teacherResetMode && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      New Preferred Password
                    </label>
                    <input
                      type={showGatePwd ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={newPreferredPwd}
                      onChange={(e) => setNewPreferredPwd(e.target.value)}
                      placeholder="Minimum 4 characters"
                      className="w-full px-3 py-2 text-xs bg-navy-950 border border-navy-700 text-white placeholder-slate-500 rounded-lg font-mono-num focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type={showGatePwd ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={confirmPreferredPwd}
                      onChange={(e) => setConfirmPreferredPwd(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full px-3 py-2 text-xs bg-navy-950 border border-navy-700 text-white placeholder-slate-500 rounded-lg font-mono-num focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setTeacherResetMode((v) => !v);
                    setGateError(null);
                    setGateSuccess(null);
                  }}
                  className="text-[11px] font-medium text-sky-300 hover:underline"
                >
                  {teacherResetMode ? 'Back to Teacher Login' : 'Reset to Preferred Password'}
                </button>
              </div>

              <div className="pt-1 flex items-center gap-2">
                <button
                  type="submit"
                  disabled={gateBusy || dataLoading}
                  className="flex-1 py-2.5 px-4 bg-navy-500 hover:bg-navy-600 text-white text-xs font-semibold rounded-lg disabled:opacity-50"
                >
                  {dataLoading
                    ? 'Loading staff directory...'
                    : teacherResetMode
                    ? 'Save New Password & Open'
                    : 'Log In to Portal'}
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="py-2.5 px-3 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800"
                >
                  Switch Google
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  const activeTitle = visibleNavItems.find((n) => n.id === effectiveTab)?.label ?? 'Portal';
  const showGradeSelectors = effectiveTab !== 'teachers' && effectiveTab !== 'settings';
  const showPrimaryOnboarding =
    showGradeSelectors &&
    effectiveSection === 'primary' &&
    gradeOptions.length === 0 &&
    (access.isAdmin || access.canAccessSettings);
  const canOpenSettingsShortcut = visibleNavItems.some((item) => item.id === 'settings');

  const roleSummary = access.isPrimaryAdmin
    ? 'Primary Admin'
    : access.isSecondaryAdmin
    ? 'Secondary Admin'
    : access.isDelegatedAdmin
    ? 'Delegated Admin'
    : activeTeacher
    ? `${activeTeacher.role}${activeTeacher.assignedClassGrade ? ` · ${activeTeacher.assignedClassGrade}` : ''}`
    : 'Staff';

  const groupedNav = NAV_GROUPS.map((grp) => ({
    ...grp,
    items: visibleNavItems.filter((item) => item.group === grp.id),
  })).filter((grp) => grp.items.length > 0);

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100 flex">
      {/* Desktop Navy Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 bg-navy-900 text-white shrink-0 border-r border-navy-800">
        <div className="px-4 py-4 border-b border-navy-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center overflow-hidden shrink-0">
              {schoolConfig.logoUrl ? (
                <img src={schoolConfig.logoUrl} alt="School Crest" className="w-9 h-9 object-contain" />
              ) : (
                <GraduationCap className="w-5 h-5 text-navy-900" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{schoolConfig.name}</div>
              <div className="text-[11px] text-sky-200/75 truncate">{schoolConfig.address}</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
          {groupedNav.map((group) => (
            <div key={group.id} className="space-y-1">
              <div className="px-3 text-[10.5px] font-semibold text-sky-300/60 tracking-wide">
                {group.label}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = effectiveTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-navy-800 text-white border border-sky-400/35 shadow-xs'
                        : 'text-slate-300 hover:bg-navy-800/60 hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : 'text-sky-300/75'}`} />
                    {item.label}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-navy-800 text-xs space-y-2 bg-navy-950/60">
          <div>
            <div className="font-semibold text-white truncate">
              {activeTeacher ? activeTeacher.name : user.displayName || user.email}
            </div>
            <div className="text-[11px] font-medium text-amber-300 truncate">{roleSummary}</div>
            <div className="text-[11px] text-sky-200/65 truncate">{user.email}</div>
          </div>
          {activeTeacher && activeTeacher.canResetPassword !== false && (
            <button
              type="button"
              onClick={() => {
                setOwnPwdError(null);
                setOwnPwdSuccess(null);
                setPwdModalOpen(true);
              }}
              className="w-full px-3 py-1.5 text-xs font-medium border border-navy-700 text-slate-100 rounded-lg hover:bg-navy-800 inline-flex items-center justify-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Reset Password
            </button>
          )}
          <button
            type="button"
            onClick={logoutPortal}
            className="w-full px-3 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Log Out
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full px-3 py-1 text-[11px] font-medium text-sky-200/75 hover:text-white rounded-lg hover:bg-navy-800/60"
          >
            Switch Google Account
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden bg-black/65 flex">
          <div className="w-64 bg-navy-900 text-white h-full flex flex-col border-r border-navy-800">
            <div className="px-4 py-4 border-b border-navy-800 flex items-center justify-between">
              <span className="text-sm font-bold text-white truncate">{schoolConfig.name}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-sky-200 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
              {groupedNav.map((group) => (
                <div key={group.id} className="space-y-1">
                  <div className="px-3 text-[10.5px] font-semibold text-sky-300/60 tracking-wide">
                    {group.label}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = effectiveTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg ${
                          active
                            ? 'bg-navy-800 text-white border border-sky-400/35'
                            : 'text-slate-300 hover:bg-navy-800/60 hover:text-white'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${active ? 'text-amber-300' : 'text-sky-300/75'}`} />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className="p-4 border-t border-navy-800 space-y-2 text-xs">
              <div className="font-semibold text-white truncate">
                {activeTeacher ? activeTeacher.name : user.displayName || user.email}
              </div>
              <div className="text-[11px] text-amber-300">{roleSummary}</div>
              {activeTeacher && activeTeacher.canResetPassword !== false && (
                <button
                  type="button"
                  onClick={() => {
                    setOwnPwdError(null);
                    setOwnPwdSuccess(null);
                    setPwdModalOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-xs font-medium border border-navy-700 text-white rounded-lg"
                >
                  Reset Password
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  logoutPortal();
                  setMobileMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg"
              >
                Log Out
              </button>
              <button
                type="button"
                onClick={logout}
                className="w-full px-3 py-1.5 text-[11px] font-medium text-sky-200/75 rounded-lg"
              >
                Switch Google Account
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className={`flex-1 flex flex-col min-w-0 ${inspectedLearner ? 'no-print' : ''}`}>
        {/* Top Bar */}
        <header className="no-print bg-navy-900 border-b border-navy-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 text-slate-200 hover:bg-navy-800 rounded-lg"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="font-semibold text-white">{activeTitle}</span>
                {showGradeSelectors && effectiveGrade && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{effectiveSection === 'primary' ? 'Primary' : 'Junior School'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-sky-300">{effectiveGrade}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {showGradeSelectors && (
              <>
                {/* Section Toggle: Junior School (7-9) vs Primary School (1-6) */}
                {(access.isAdmin ||
                  access.canManageAllLearners ||
                  allowedPrimaryGrades.length > 0) && (
                  <div className="flex items-center p-0.5 bg-navy-950 rounded-lg border border-navy-700">
                    {allowedJuniorGrades.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSwitchSection('junior')}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          effectiveSection === 'junior'
                            ? 'bg-navy-500 text-white shadow-xs'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Junior School (7–9)
                      </button>
                    )}
                    {(access.isAdmin ||
                      access.canManageAllLearners ||
                      allowedPrimaryGrades.length > 0) && (
                      <button
                        type="button"
                        onClick={() => handleSwitchSection('primary')}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          effectiveSection === 'primary'
                            ? 'bg-navy-500 text-white shadow-xs'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Primary School (1–6)
                      </button>
                    )}
                  </div>
                )}

                {gradeOptions.length > 0 && (
                  <div className="flex items-center p-0.5 bg-navy-950 rounded-lg border border-navy-700">
                    {gradeOptions.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setSelectedGrade(g)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          effectiveGrade === g
                            ? 'bg-navy-700 text-white shadow-xs font-bold'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {canOpenSettingsShortcut && (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="px-3 py-2 text-xs font-medium border border-navy-700 bg-navy-850 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 text-sky-300" />
                Settings
              </button>
            )}

            <button
              type="button"
              onClick={logoutPortal}
              className="px-3 py-2 text-xs font-medium border border-navy-700 bg-navy-850 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 text-sky-300" />
              Log Out
            </button>
          </div>
        </header>

        {/* Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto print:p-0 print:max-w-none">
          {seedingStatus ? (
            <div className="bg-navy-850 border border-navy-700 rounded-xl p-10 text-center space-y-2">
              <div className="text-sm font-semibold text-white">{seedingStatus}</div>
              <p className="text-xs text-slate-400">
                Uploading initial Grade 7, Grade 8, and Grade 9 merit list records to cloud storage.
              </p>
            </div>
          ) : dataLoading && learners.length === 0 ? (
            <div className="bg-navy-850 border border-navy-700 rounded-xl p-10 text-center text-sm text-slate-400">
              Loading school assessment records...
            </div>
          ) : showPrimaryOnboarding ? (
            <div className="bg-navy-850 border border-navy-700 rounded-xl p-8 max-w-2xl mx-auto space-y-4">
              <div>
                <h2 className="text-base font-bold text-white">
                  Set Up Primary School Grades (Grades 1–6)
                </h2>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Add one or more Primary School grades below to admit Primary learners, customize
                  compulsory &amp; optional subjects (or combine optional learning areas), enter
                  marks, and generate report cards. Junior School (Grades 7–9) remains unchanged.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {PRIMARY_GRADES_CATALOG.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => handleEnablePrimaryGrade(g)}
                    className="px-3.5 py-2 text-xs font-semibold border border-navy-600 rounded-lg bg-navy-900 text-slate-100 hover:bg-navy-800 hover:border-sky-400/60 inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5 text-sky-400" />
                    Add {g}
                  </button>
                ))}
              </div>
              <div className="pt-2 border-t border-navy-700 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleEnableAllPrimary}
                  className="px-4 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600"
                >
                  Enable All Primary Grades (1–6)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="px-4 py-2 text-xs font-medium border border-navy-600 text-slate-200 rounded-lg hover:bg-navy-800"
                >
                  Open Settings
                </button>
              </div>
            </div>
          ) : !effectiveGrade &&
            effectiveTab !== 'teachers' &&
            effectiveTab !== 'settings' &&
            effectiveTab !== 'publish' ? (
            <div className="bg-navy-850 border border-navy-700 rounded-xl p-8 max-w-xl mx-auto text-center space-y-2">
              <h2 className="text-sm font-bold text-white">No Class or Subjects Assigned Yet</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Ask the School Administrator to assign your Class Teacher grade or Subject Teacher
                learning areas under <strong className="text-white">Teachers &amp; Roles</strong>.
              </p>
            </div>
          ) : (
            <>
              {effectiveTab === 'dashboard' && effectiveGrade && (
                <DashboardView
                  selectedGrade={effectiveGrade}
                  onNavigate={(tab, grade, nextSection) => {
                    if (nextSection) setSection(nextSection);
                    if (grade) setSelectedGrade(grade);
                    setActiveTab(tab);
                  }}
                  onSelectLearner={(learner) => setInspectedLearner(learner)}
                />
              )}
              {effectiveTab === 'merit' && effectiveGrade && (
                <MeritListView
                  selectedGrade={effectiveGrade}
                  onSelectLearner={(learner) => setInspectedLearner(learner)}
                  onOpenReportCard={(learner, examId) => {
                    setReportTarget({ learnerId: learner.id, examId });
                    setActiveTab('reports');
                  }}
                />
              )}
              {effectiveTab === 'subjects' && effectiveGrade && (
                <SubjectAnalysisView
                  selectedGrade={effectiveGrade}
                  onSelectLearner={(learner) => setInspectedLearner(learner)}
                />
              )}
              {effectiveTab === 'progress' && effectiveGrade && (
                <LearnerProgressView
                  selectedGrade={effectiveGrade}
                  onSelectLearner={(learner) => setInspectedLearner(learner)}
                />
              )}
              {effectiveTab === 'learners' && effectiveGrade && (
                <LearnerManagementView selectedGrade={effectiveGrade} />
              )}
              {effectiveTab === 'upload' && effectiveGrade && (
                <MarksUploadView selectedGrade={effectiveGrade} />
              )}
              {effectiveTab === 'publish' && (
                <ExamPublishingView
                  selectedGrade={effectiveGrade || 'Grade 7'}
                  onNavigateSection={(tab) => setActiveTab(tab)}
                />
              )}
              {effectiveTab === 'reports' && effectiveGrade && (
                <ReportCardsView
                  selectedGrade={effectiveGrade}
                  initialLearnerId={reportTarget?.learnerId}
                  initialExamId={reportTarget?.examId}
                />
              )}
              {effectiveTab === 'sms' && effectiveGrade && (
                <ParentSmsView selectedGrade={effectiveGrade} />
              )}
              {effectiveTab === 'teachers' && <TeachersView />}
              {effectiveTab === 'settings' && <SettingsView />}
            </>
          )}
        </main>
      </div>

      {inspectedLearner && (
        <LearnerProfileModal
          learner={inspectedLearner}
          onClose={() => setInspectedLearner(null)}
        />
      )}

      {pwdModalOpen && activeTeacher && (
        <div className="no-print fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-navy-850 border border-navy-700 rounded-xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-bold text-white">Reset My Password</h3>
              </div>
              <button
                type="button"
                onClick={() => setPwdModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              Update your login password for <strong className="text-white">{activeTeacher.name}</strong>. The School
              Administrator can revoke or reset this if needed.
            </p>
            {ownPwdError && (
              <div className="px-3 py-2 rounded-lg bg-rose-950/70 border border-rose-700/70 text-xs text-rose-200">
                {ownPwdError}
              </div>
            )}
            {ownPwdSuccess && (
              <div className="px-3 py-2 rounded-lg bg-emerald-950/70 border border-emerald-700/70 text-xs text-emerald-200">
                {ownPwdSuccess}
              </div>
            )}
            <form onSubmit={handleOwnPwdSubmit} className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={ownCurrentPwd}
                  onChange={(e) => setOwnCurrentPwd(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-navy-950 border border-navy-700 text-white rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  New Preferred Password
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={ownNewPwd}
                  onChange={(e) => setOwnNewPwd(e.target.value)}
                  placeholder="Minimum 4 characters"
                  className="w-full px-3 py-2 text-xs bg-navy-950 border border-navy-700 text-white placeholder-slate-500 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={ownConfirmPwd}
                  onChange={(e) => setOwnConfirmPwd(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-navy-950 border border-navy-700 text-white rounded-lg font-mono-num"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPwdModalOpen(false)}
                  className="px-3 py-2 text-xs font-medium border border-navy-600 text-slate-200 rounded-lg hover:bg-navy-800"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={ownPwdBusy}
                  className="px-4 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50"
                >
                  {ownPwdBusy ? 'Saving...' : 'Save Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <PortalProvider>
        <PortalShell />
      </PortalProvider>
    </ErrorBoundary>
  );
}
