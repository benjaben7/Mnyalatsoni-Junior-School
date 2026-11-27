import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Edit2,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import {
  JUNIOR_GRADES,
  PRIMARY_GRADES_CATALOG,
  Teacher,
  TeacherPermissions,
  TeacherRole,
} from '../types';
import { verifyTeacherPassword } from '../utils/authUtils';
import { getEnabledPrimaryGrades, getSubjectsForGrade } from '../utils/grading';

const ROLES: TeacherRole[] = ['HOI', 'Class Teacher', 'Subject Teacher', 'Administrator'];

const DEFAULT_PERMISSIONS: TeacherPermissions = {
  isDelegatedAdmin: false,
  canAccessSettings: false,
  canManageExams: false,
  canPublishExams: false,
  canEditGrading: false,
  canManageAllLearners: false,
  canViewMerit: false,
  canViewSubjectAnalysis: false,
  canViewLearnerProgress: false,
  canViewReports: false,
  canSendSms: false,
};

function generateReadablePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint8Array(8);
  window.crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join('');
}

export const TeachersView: React.FC = () => {
  const {
    teachers,
    learners,
    schoolConfig,
    access,
    saveTeacher,
    deleteTeacher,
    setTeacherRevocation,
    updateSchoolConfig,
    updateSecondaryAdmin,
    syncStaffEmails,
  } = usePortal();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [tscNo, setTscNo] = useState('');
  const [role, setRole] = useState<TeacherRole>('Subject Teacher');
  const [assignedClassGrade, setAssignedClassGrade] = useState('');
  const [subjectAssignments, setSubjectAssignments] = useState<string[]>([]);
  const [secretPassword, setSecretPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [editingHasPassword, setEditingHasPassword] = useState(false);
  const [canResetPassword, setCanResetPassword] = useState(true);
  const [revoked, setRevoked] = useState(false);
  const [permissions, setPermissions] = useState<TeacherPermissions>({ ...DEFAULT_PERMISSIONS });
  const [assignmentSectionFilter, setAssignmentSectionFilter] = useState<'all' | 'junior' | 'primary'>('all');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [secondaryAdminDraft, setSecondaryAdminDraft] = useState(
    schoolConfig.secondaryAdminEmail || ''
  );
  const [newStaffEmail, setNewStaffEmail] = useState('');

  const enabledPrimary = useMemo(
    () => getEnabledPrimaryGrades(schoolConfig, learners),
    [schoolConfig, learners]
  );

  const allGradesForRoles = useMemo(() => {
    const primList = enabledPrimary.length > 0 ? enabledPrimary : [...PRIMARY_GRADES_CATALOG];
    if (assignmentSectionFilter === 'junior') return [...JUNIOR_GRADES];
    if (assignmentSectionFilter === 'primary') return primList;
    return [...primList, ...JUNIOR_GRADES];
  }, [enabledPrimary, assignmentSectionFilter]);

  const classTeacherGradeChoices = useMemo(
    () => [...PRIMARY_GRADES_CATALOG, ...JUNIOR_GRADES],
    []
  );

  if (!access.canManageTeachers) {
    return (
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-8 max-w-2xl mx-auto text-center space-y-2">
        <h3 className="text-sm font-bold text-white">Administrator Access Required</h3>
        <p className="text-xs text-slate-300 leading-relaxed">
          Only the School Administrator or a Delegated Administrator can add teachers, set teacher
          secret passwords, assign roles, or delegate permissions.
        </p>
      </div>
    );
  }

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setEmail('');
    setPhone('');
    setTscNo('');
    setRole('Subject Teacher');
    setAssignedClassGrade('');
    setSubjectAssignments([]);
    setSecretPassword('');
    setShowPassword(false);
    setEditingHasPassword(false);
    setCanResetPassword(true);
    setRevoked(false);
    setPermissions({ ...DEFAULT_PERMISSIONS });
  };

  const handleEdit = (t: Teacher) => {
    setEditingId(t.id);
    setName(t.name);
    setEmail(t.email);
    setPhone(t.phone);
    setTscNo(t.tscNo);
    setRole(t.role);
    setAssignedClassGrade(t.assignedClassGrade);
    setSubjectAssignments(t.subjectAssignments);
    setSecretPassword('');
    setShowPassword(false);
    setEditingHasPassword(Boolean(t.hasPassword || t.passwordHash));
    setCanResetPassword(t.canResetPassword !== false);
    setRevoked(Boolean(t.revoked));
    setPermissions({
      ...DEFAULT_PERMISSIONS,
      ...(t.permissions ?? {}),
      canSendSms: Boolean(t.permissions?.canSendSms),
    });
    setStatusMsg(null);
  };

  const toggleAssignment = (token: string) => {
    setSubjectAssignments((prev) =>
      prev.includes(token) ? prev.filter((x) => x !== token) : [...prev, token].slice(0, 100)
    );
  };

  const togglePermission = (key: keyof TeacherPermissions) => {
    setPermissions((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (key === 'isDelegatedAdmin' && next.isDelegatedAdmin) {
        next.canAccessSettings = true;
        next.canManageExams = true;
        next.canPublishExams = true;
        next.canEditGrading = true;
        next.canManageAllLearners = true;
        next.canViewMerit = true;
        next.canViewSubjectAnalysis = true;
        next.canViewLearnerProgress = true;
        next.canViewReports = true;
        next.canSendSms = true;
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setStatusMsg(null);
    setFormError(null);
    try {
      const trimmedPwd = secretPassword.trim();
      if (trimmedPwd) {
        for (const other of teachers) {
          if (editingId && other.id === editingId) continue;
          if (other.hasPassword && other.passwordSalt && other.passwordHash) {
            const collides = await verifyTeacherPassword(trimmedPwd, other.passwordSalt, other.passwordHash);
            if (collides) {
              setFormError(
                'That password is already assigned to another teacher. Give each teacher a unique password.'
              );
              return;
            }
          }
        }
      }

      const existing = editingId ? teachers.find((x) => x.id === editingId) : undefined;
      await saveTeacher(
        {
          id: editingId ?? '',
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          tscNo: tscNo.trim(),
          role,
          assignedClassGrade,
          subjectAssignments,
          hasPassword: existing?.hasPassword,
          passwordSalt: existing?.passwordSalt,
          passwordHash: existing?.passwordHash,
          revoked,
          canResetPassword,
          permissions,
        },
        !editingId,
        trimmedPwd || undefined
      );
      if (role === 'HOI') {
        await updateSchoolConfig({ hoiName: name.trim() });
      }
      setStatusMsg(
        editingId
          ? `Saved updates for ${name.trim()}${trimmedPwd ? ' (new secret password set)' : ''}.`
          : `Admitted ${name.trim()} with ${trimmedPwd ? 'secret password and ' : ''}assigned permissions.`
      );
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTeacherRevocation = async (t: Teacher) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const nextRevoked = !t.revoked;
      await setTeacherRevocation(t.id, { revoked: nextRevoked });
      setStatusMsg(
        nextRevoked
          ? `Revoked portal access for ${t.name}. They can no longer sign in until restored.`
          : `Restored portal access for ${t.name}.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSecondaryAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      await updateSecondaryAdmin(secondaryAdminDraft.trim().toLowerCase());
      setStatusMsg(
        secondaryAdminDraft.trim()
          ? `Secondary admin email updated to ${secondaryAdminDraft.trim().toLowerCase()}.`
          : 'Secondary admin email revoked.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeSecondaryAdmin = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      setSecondaryAdminDraft('');
      await updateSecondaryAdmin('');
      setStatusMsg('Secondary admin email revoked.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddStaffEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newStaffEmail.trim().toLowerCase();
    if (!cleaned) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      await syncStaffEmails([...(schoolConfig.staffEmails ?? []), cleaned]);
      setNewStaffEmail('');
      setStatusMsg(`Authorized ${cleaned} for multi-device sign-in.`);
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveStaffEmail = async (target: string) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      await syncStaffEmails((schoolConfig.staffEmails ?? []).filter((x) => x !== target));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="bg-navy-900 border border-sky-500/40 rounded-xl px-4 py-3 text-xs text-sky-200 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-sky-400" />
          {statusMsg}
        </div>
      )}
      {formError && (
        <div className="bg-rose-950/70 border border-rose-700/60 rounded-xl px-4 py-3 text-xs text-rose-200 font-medium">
          {formError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Add / Edit Teacher Form */}
        <div className="lg:col-span-5 bg-navy-850 border border-navy-700 rounded-xl p-5">
          <h3 className="text-sm font-bold text-white">
            {editingId ? 'Edit Teacher, Password & Permissions' : 'Admit Teacher / Assign Role'}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Only <strong className="text-slate-200">Full Name</strong> is required. Email is optional. Set secret password, subject assignments, and permissions.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mr. Juma Mwangi"
                className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as TeacherRole)}
                  className="w-full px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r === 'HOI' ? 'HOI (Head of Institution)' : r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Class Teacher For
                </label>
                <select
                  value={assignedClassGrade}
                  onChange={(e) => setAssignedClassGrade(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white"
                >
                  <option value="">None</option>
                  {classTeacherGradeChoices.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">TSC No</label>
                <input
                  type="text"
                  value={tscNo}
                  onChange={(e) => setTscNo(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-2.5 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="07..."
                  className="w-full px-2.5 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Email <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-2.5 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg"
                />
              </div>
            </div>

            {/* Secret Password Field */}
            <div className="p-3 rounded-lg bg-navy-900 border border-navy-700 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-slate-100 inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                  Teacher Secret Password
                </label>
                {editingId && editingHasPassword && (
                  <span className="text-[10px] font-semibold text-sky-300 bg-sky-950/70 border border-sky-700/60 px-1.5 py-0.5 rounded">
                    Password Set
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={secretPassword}
                    onChange={(e) => setSecretPassword(e.target.value)}
                    placeholder={
                      editingId && editingHasPassword
                        ? 'Leave blank to keep existing password'
                        : 'Set secret login password...'
                    }
                    className="w-full pl-3 pr-8 py-1.5 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white placeholder:text-slate-500 font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSecretPassword(generateReadablePassword());
                    setShowPassword(true);
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-medium border border-navy-600 bg-navy-850 text-slate-200 rounded-lg hover:bg-navy-800 whitespace-nowrap"
                >
                  Generate
                </button>
              </div>
              <p className="text-[10px] text-slate-400">
                Teachers log in using only this given password (no email required), and can reset it to their preferred password unless revoked by Admin.
              </p>
              <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-navy-700">
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canResetPassword}
                    onChange={(e) => setCanResetPassword(e.target.checked)}
                  />
                  <span>Allow teacher to reset own password</span>
                </label>
                {editingId && (
                  <label className="flex items-center gap-1.5 text-[11px] text-rose-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={revoked}
                      onChange={(e) => setRevoked(e.target.checked)}
                    />
                    <span>Revoke teacher portal access</span>
                  </label>
                )}
              </div>
            </div>

            {/* Subject Assignments */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-medium text-slate-300">
                  Subject Assignments ({subjectAssignments.length} selected)
                </label>
                <div className="flex items-center p-0.5 bg-navy-950 border border-navy-700 rounded text-[10px]">
                  {(
                    [
                      ['all', 'All'],
                      ['primary', 'Primary'],
                      ['junior', 'Junior'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAssignmentSectionFilter(val)}
                      className={`px-2 py-0.5 rounded font-medium ${
                        assignmentSectionFilter === val ? 'bg-navy-500 text-white' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="max-h-48 overflow-y-auto border border-navy-700 bg-navy-900/60 rounded-lg p-2.5 space-y-3">
                {allGradesForRoles.map((g) => {
                  const gradeSubs = getSubjectsForGrade(g, schoolConfig);
                  return (
                    <div key={g}>
                      <div className="text-[11px] font-semibold text-slate-200 mb-1">{g}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {gradeSubs.map((sub) => {
                          const token = `${g}:${sub.key}`;
                          const active = subjectAssignments.includes(token);
                          return (
                            <button
                              key={token}
                              type="button"
                              onClick={() => toggleAssignment(token)}
                              className={`px-2 py-1 text-[11px] rounded border transition-colors ${
                                active
                                  ? 'bg-navy-500 text-white border-sky-400'
                                  : 'bg-navy-900 text-slate-300 border-navy-700 hover:bg-navy-800'
                              }`}
                            >
                              {sub.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section Access & Delegation Permissions */}
            <div className="p-3 rounded-lg border border-navy-700 bg-navy-900/50 space-y-2.5">
              <div>
                <div className="text-[11px] font-semibold text-slate-100">
                  Section Permissions &amp; Admin Delegation
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  By default, teachers only access their assigned classes/subjects (Upload &amp; Marks + Learner Management). All sections below stay hidden unless checked.
                </p>
              </div>
              <label className="flex items-start gap-2 text-xs p-2 rounded bg-navy-900 border border-sky-500/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(permissions.isDelegatedAdmin)}
                  onChange={() => togglePermission('isDelegatedAdmin')}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-sky-300">Delegate Full Admin Control</strong>
                  <span className="block text-[10px] text-slate-300">
                    Grants full access to all grades, settings, exam publishing, deadlines, and teachers.
                  </span>
                </span>
              </label>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] text-slate-300">
                {(
                  [
                    ['canViewMerit', 'View Merit Lists'],
                    ['canViewSubjectAnalysis', 'Subject Analysis'],
                    ['canViewLearnerProgress', 'Learner Progress'],
                    ['canViewReports', 'Report Cards'],
                    ['canSendSms', 'Parent SMS'],
                    ['canManageAllLearners', 'Manage All Classes'],
                    ['canManageExams', 'Manage Exams & Dates'],
                    ['canPublishExams', 'Publish / Lock Exams'],
                    ['canEditGrading', 'Edit Grading System'],
                    ['canAccessSettings', 'General Settings'],
                  ] as const
                ).map(([permKey, permLabel]) => (
                  <label key={permKey} className="flex items-center gap-1.5 cursor-pointer py-0.5">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions[permKey])}
                      disabled={Boolean(permissions.isDelegatedAdmin)}
                      onChange={() => togglePermission(permKey)}
                    />
                    <span>{permLabel}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingId ? 'Save Changes' : 'Add Teacher'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Teachers Directory + Admin Accounts + Multi-Device Staff Access */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-navy-850 border border-navy-700 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-navy-700 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Staff Directory ({teachers.length})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Current HOI on Report Cards: <strong className="text-slate-200">{schoolConfig.hoiName}</strong>
                </p>
              </div>
            </div>

            {teachers.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No teachers added yet. Add your HOI, Class Teachers, and Subject Teachers on the left so their names, passwords, and permissions take effect.
              </div>
            ) : (
              <div className="divide-y divide-navy-800">
                {teachers.map((t) => {
                  const hasPwd = Boolean(t.hasPassword || t.passwordHash);
                  const permTags: string[] = [];
                  if (t.permissions?.isDelegatedAdmin) permTags.push('Delegated Admin');
                  else {
                    if (t.permissions?.canPublishExams) permTags.push('Publish Exams');
                    if (t.permissions?.canManageExams) permTags.push('Manage Exams');
                    if (t.permissions?.canAccessSettings) permTags.push('General Settings');
                    if (t.permissions?.canManageAllLearners) permTags.push('All Learners');
                    if (t.permissions?.canSendSms) permTags.push('SMS');
                  }
                  return (
                    <div
                      key={t.id}
                      className={`p-4 flex flex-wrap items-start justify-between gap-3 ${
                        t.revoked ? 'bg-rose-950/30' : ''
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-white">{t.name}</span>
                          {t.revoked && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-rose-950/80 text-rose-300 border-rose-700/60">
                              Revoked
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${
                              hasPwd
                                ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                                : 'bg-amber-950/70 text-amber-300 border-amber-700/60'
                            }`}
                          >
                            {hasPwd ? 'Password Set' : 'No Password'}
                          </span>
                          {t.canResetPassword === false && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded border bg-amber-950/70 text-amber-300 border-amber-700/60">
                              Reset Locked
                            </span>
                          )}
                          {permTags.map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] font-medium px-1.5 py-0.5 rounded border bg-navy-900 text-slate-300 border-navy-700"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                        <div className="text-xs text-slate-400">
                          {t.role}
                          {t.assignedClassGrade ? ` · Class Teacher (${t.assignedClassGrade})` : ''}
                          {t.tscNo ? ` · TSC ${t.tscNo}` : ''}
                          {t.phone ? ` · ${t.phone}` : ''}
                          {t.email ? ` · ${t.email}` : ''}
                        </div>
                        {t.subjectAssignments.length > 0 && (
                          <div className="text-[11px] text-sky-300">
                            Subjects: {t.subjectAssignments.join(', ')}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleTeacherRevocation(t)}
                          disabled={saving}
                          className={`px-2 py-1 text-[11px] font-medium rounded border inline-flex items-center gap-1 ${
                            t.revoked
                              ? 'border-emerald-700/60 bg-emerald-950/70 text-emerald-300 hover:bg-emerald-900/70'
                              : 'border-amber-700/60 bg-amber-950/70 text-amber-300 hover:bg-amber-900/70'
                          }`}
                          title={t.revoked ? 'Restore portal access' : 'Revoke portal access'}
                        >
                          {t.revoked ? (
                            <>
                              <RotateCcw className="w-3 h-3" />
                              Restore
                            </>
                          ) : (
                            <>
                              <Ban className="w-3 h-3" />
                              Revoke
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEdit(t)}
                          className="p-1.5 text-slate-300 hover:text-white rounded hover:bg-navy-800"
                          title="Edit teacher"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTeacher(t.id)}
                          className="p-1.5 text-rose-400 hover:text-rose-300 rounded hover:bg-rose-950/60"
                          title="Remove teacher"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Primary & Secondary Admin Email Configuration */}
          <div className="bg-navy-850 border border-navy-700 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-bold text-white">
                Administrator Login Accounts
              </h3>
            </div>
            <div className="text-xs text-slate-300 space-y-1">
              <div>
                Primary Admin (Fixed):{' '}
                <strong className="text-sky-300 font-mono-num">{schoolConfig.adminEmail}</strong>
              </div>
              <p className="text-slate-400">
                You can add one extra Secondary Admin Google email below with full portal control.
              </p>
            </div>
            <form onSubmit={handleSaveSecondaryAdmin} className="flex flex-wrap gap-2">
              <input
                type="email"
                value={secondaryAdminDraft}
                onChange={(e) => setSecondaryAdminDraft(e.target.value)}
                disabled={!access.isPrimaryAdmin}
                placeholder="secondary.admin@gmail.com (optional)"
                className="flex-1 min-w-[220px] px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg disabled:opacity-60"
              />
              {access.isPrimaryAdmin && (
                <>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50 whitespace-nowrap"
                  >
                    Save Secondary Admin
                  </button>
                  {schoolConfig.secondaryAdminEmail && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleRevokeSecondaryAdmin}
                      className="px-3 py-2 text-xs font-medium border border-rose-700/60 bg-rose-950/70 text-rose-300 rounded-lg hover:bg-rose-900/70 disabled:opacity-50 whitespace-nowrap"
                    >
                      Revoke
                    </button>
                  )}
                </>
              )}
            </form>
          </div>

          {/* Multi-device Staff Login Authorization */}
          <div className="bg-navy-850 border border-navy-700 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-bold text-white">
                Multi-Device Staff Google Emails ({schoolConfig.staffEmails?.length ?? 0}/50)
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Adding a teacher with an email above automatically authorizes them here. You can also authorize extra device Google emails below (up to 50) — teachers still enter their secret password upon login.
            </p>
            <form onSubmit={handleAddStaffEmail} className="flex gap-2">
              <input
                type="email"
                value={newStaffEmail}
                onChange={(e) => setNewStaffEmail(e.target.value)}
                placeholder="teacher.email@gmail.com"
                className="flex-1 px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg"
              />
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50 whitespace-nowrap"
              >
                Grant Access
              </button>
            </form>
            {(schoolConfig.staffEmails?.length ?? 0) > 0 && (
              <div className="divide-y divide-navy-800 border border-navy-700 bg-navy-900/50 rounded-lg max-h-48 overflow-y-auto">
                {schoolConfig.staffEmails.map((em) => (
                  <div key={em} className="px-3 py-2 flex items-center justify-between text-xs">
                    <span className="text-slate-200">{em}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveStaffEmail(em)}
                      className="text-rose-400 hover:text-rose-300 hover:underline text-[11px]"
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
