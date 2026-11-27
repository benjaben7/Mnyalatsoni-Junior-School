import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Edit2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import {
  BuiltInSubjectKey,
  COMPULSORY_PRIMARY_SUBJECTS,
  DEFAULT_GRADING_BANDS,
  DEFAULT_KPSEA_GRADING_BANDS,
  DEFAULT_PRIMARY_SUBJECTS,
  Exam,
  GradeSubjectItem,
  GradingBand,
  JUNIOR_GRADES,
  Learner,
  OPTIONAL_PRIMARY_SUBJECTS,
  PRIMARY_GRADES_CATALOG,
} from '../types';
import { getExamStatusLabel } from '../utils/authUtils';
import { getEnabledPrimaryGrades, getSubjectsForGrade, makeCombinedSubjectKey } from '../utils/grading';
import { DeletePasswordModal } from './DeletePasswordModal';

type SettingsTab = 'learners' | 'primary' | 'exams' | 'grading' | 'transition';

async function resizeImageToDataUri(file: File, maxSize = 480): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });

  const renderAtSize = (limit: number, mime: 'image/png' | 'image/jpeg', quality?: number): string => {
    const scale = Math.min(1, limit / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    return quality !== undefined ? canvas.toDataURL(mime, quality) : canvas.toDataURL(mime);
  };

  let output = renderAtSize(maxSize, 'image/png');
  if (output.length > 180000) {
    output = renderAtSize(360, 'image/png');
  }
  if (output.length > 180000) {
    output = renderAtSize(maxSize, 'image/jpeg', 0.92);
  }
  if (output.length > 180000) {
    output = renderAtSize(300, 'image/jpeg', 0.85);
  }
  return output;
}

export const SettingsView: React.FC = () => {
  const {
    learners,
    exams,
    schoolConfig,
    access,
    admitLearner,
    updateLearner,
    removeLearner,
    saveExam,
    setExamStatusAndDeadline,
    deleteExam,
    updateSchoolConfig,
    setAdminDeletePassword,
    updateSecondaryAdmin,
    transitionLearnersGrade,
  } = usePortal();

  const allowedSettingsTabs = useMemo(() => {
    const items: { key: SettingsTab; label: string }[] = [];
    if (access.isAdmin || access.canManageAllLearners || Boolean(access.assignedClassGrade)) {
      items.push({ key: 'learners', label: 'Learners & Admissions' });
    }
    if (access.isAdmin || access.canAccessSettings) {
      items.push({ key: 'primary', label: 'Primary School & Subjects' });
    }
    if (access.isAdmin || access.canManageExams || access.canPublishExams || access.canAccessSettings) {
      items.push({ key: 'exams', label: 'Exams & Deadlines' });
    }
    if (access.isAdmin || access.canEditGrading) {
      items.push({ key: 'grading', label: 'Grading System (KPSEA & KJSEA)' });
    }
    if (access.isAdmin || access.canAccessSettings) {
      items.push({ key: 'transition', label: 'School Profile, Admin & Transition' });
    }
    return items;
  }, [access]);

  const [tab, setTab] = useState<SettingsTab>('learners');
  const activeTab: SettingsTab | null = useMemo(() => {
    if (allowedSettingsTabs.length === 0) return null;
    if (allowedSettingsTabs.some((t) => t.key === tab)) return tab;
    return allowedSettingsTabs[0].key;
  }, [allowedSettingsTabs, tab]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Learners Admission / Edit state
  const [learnerFilterGrade, setLearnerFilterGrade] = useState('Grade 7');
  const [learnerSearch, setLearnerSearch] = useState('');
  const [editingLearnerId, setEditingLearnerId] = useState<string | null>(null);
  const [lName, setLName] = useState('');
  const [lGrade, setLGrade] = useState('Grade 7');
  const [lGender, setLGender] = useState<'Male' | 'Female' | 'Unspecified'>('Male');
  const [lAssessNo, setLAssessNo] = useState('');
  const [lParentPhone, setLParentPhone] = useState('');
  const [lResidence, setLResidence] = useState<'Boarder' | 'Day'>('Day');

  // Primary School Config state
  const enabledPrimaryGrades = useMemo(
    () => getEnabledPrimaryGrades(schoolConfig, learners),
    [schoolConfig, learners]
  );
  const [selectedPrimaryGrade, setSelectedPrimaryGrade] = useState<string>(
    enabledPrimaryGrades[0] || 'Grade 1'
  );
  const [combineSelected, setCombineSelected] = useState<BuiltInSubjectKey[]>([]);
  const [combineTitle, setCombineTitle] = useState('');
  const [combineShort, setCombineShort] = useState('');

  // Exams Add / Edit state
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [eName, setEName] = useState('');
  const [eTerm, setETerm] = useState<'Term 1' | 'Term 2' | 'Term 3'>('Term 3');
  const [eYear, setEYear] = useState(schoolConfig.academicYear || 2026);
  const [eOrder, setEOrder] = useState(exams.length + 1);
  const [eSection, setESection] = useState<'junior' | 'primary' | 'all'>('all');
  const [eClosing, setEClosing] = useState(schoolConfig.termClosingDate || '');
  const [eOpening, setEOpening] = useState(schoolConfig.nextOpeningDate || '');
  const [eDeadline, setEDeadline] = useState('');

  // Grading Bands state (Junior KJSEA 8-band + Primary KPSEA 4-band)
  const [draftBands, setDraftBands] = useState<GradingBand[]>(schoolConfig.gradingBands);
  const [draftPrimaryBands, setDraftPrimaryBands] = useState<GradingBand[]>(
    schoolConfig.primaryGradingBands ?? DEFAULT_KPSEA_GRADING_BANDS
  );

  // School Profile & Year Transition state
  const [schoolName, setSchoolName] = useState(schoolConfig.name);
  const [schoolAddress, setSchoolAddress] = useState(schoolConfig.address);
  const [schoolEmail, setSchoolEmail] = useState(schoolConfig.email);
  const [schoolPhone, setSchoolPhone] = useState(schoolConfig.phone);
  const [schoolMotto, setSchoolMotto] = useState(schoolConfig.motto);
  const [logoUrl, setLogoUrl] = useState(schoolConfig.logoUrl || '/favicon.ico');
  const [primaryLogoUrl, setPrimaryLogoUrl] = useState(schoolConfig.primaryLogoUrl || '');
  const [hoiName, setHoiName] = useState(schoolConfig.hoiName);
  const [secondaryAdminDraft, setSecondaryAdminDraft] = useState(schoolConfig.secondaryAdminEmail || '');
  const [newDeletePwd, setNewDeletePwd] = useState('');
  const [confirmDeletePwd, setConfirmDeletePwd] = useState('');
  const [showNewDeletePwd, setShowNewDeletePwd] = useState(false);
  const [deletePwdError, setDeletePwdError] = useState<string | null>(null);
  const [academicYear, setAcademicYear] = useState(schoolConfig.academicYear);
  const [defaultClosing, setDefaultClosing] = useState(schoolConfig.termClosingDate);
  const [defaultOpening, setDefaultOpening] = useState(schoolConfig.nextOpeningDate);

  const [pendingDeleteTarget, setPendingDeleteTarget] = useState<
    { type: 'learner'; learner: Learner } | { type: 'exam'; exam: Exam } | null
  >(null);

  const [transitionFrom, setTransitionFrom] = useState('Grade 9');
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setDraftBands(schoolConfig.gradingBands);
    setDraftPrimaryBands(schoolConfig.primaryGradingBands ?? DEFAULT_KPSEA_GRADING_BANDS);
    setSchoolName(schoolConfig.name);
    setSchoolAddress(schoolConfig.address);
    setSchoolEmail(schoolConfig.email);
    setSchoolPhone(schoolConfig.phone);
    setSchoolMotto(schoolConfig.motto);
    setLogoUrl(schoolConfig.logoUrl || '/favicon.ico');
    setPrimaryLogoUrl(schoolConfig.primaryLogoUrl || '');
    setHoiName(schoolConfig.hoiName);
    setSecondaryAdminDraft(schoolConfig.secondaryAdminEmail || '');
    setAcademicYear(schoolConfig.academicYear);
    setDefaultClosing(schoolConfig.termClosingDate);
    setDefaultOpening(schoolConfig.nextOpeningDate);
  }, [schoolConfig]);

  useEffect(() => {
    if (!editingExamId) {
      setEOrder(exams.length + 1);
    }
  }, [exams.length, editingExamId]);

  const availableGrades = useMemo(() => {
    if (!access.isAdmin && !access.canManageAllLearners && access.assignedClassGrade) {
      return [access.assignedClassGrade];
    }
    const base = new Set<string>([...enabledPrimaryGrades, ...JUNIOR_GRADES]);
    for (const l of learners) {
      if (l.grade && !l.grade.startsWith('Graduated')) base.add(l.grade);
    }
    return Array.from(base);
  }, [enabledPrimaryGrades, learners, access]);

  const effectiveLearnerGrade = availableGrades.includes(learnerFilterGrade)
    ? learnerFilterGrade
    : availableGrades[0] ?? 'Grade 7';

  const filteredLearners = useMemo(() => {
    const q = learnerSearch.trim().toLowerCase();
    return learners
      .filter((l) => l.grade === effectiveLearnerGrade)
      .filter(
        (l) =>
          !q ||
          l.name.toLowerCase().includes(q) ||
          (l.assessmentNo || '').toLowerCase().includes(q)
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [learners, effectiveLearnerGrade, learnerSearch]);

  const resetLearnerForm = () => {
    setEditingLearnerId(null);
    setLName('');
    setLGrade(learnerFilterGrade.startsWith('Grade') ? learnerFilterGrade : 'Grade 7');
    setLGender('Male');
    setLAssessNo('');
    setLParentPhone('');
    setLResidence('Day');
  };

  const handleEditLearner = (l: Learner) => {
    setEditingLearnerId(l.id);
    setLName(l.name);
    setLGrade(l.grade);
    setLGender(l.gender);
    setLAssessNo(l.assessmentNo);
    setLParentPhone(l.parentPhone);
    setLResidence(l.residence);
  };

  const handleSaveLearner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lName.trim()) return;
    setSaving(true);
    setMessage(null);
    try {
      // If admitting into a Primary grade not yet in primaryGrades, auto-enable it
      if ((PRIMARY_GRADES_CATALOG as readonly string[]).includes(lGrade) && !enabledPrimaryGrades.includes(lGrade)) {
        const nextPrim = PRIMARY_GRADES_CATALOG.filter(
          (g) => g === lGrade || enabledPrimaryGrades.includes(g)
        );
        await updateSchoolConfig({ primaryGrades: nextPrim });
      }

      if (editingLearnerId) {
        await updateLearner(editingLearnerId, {
          name: lName.trim(),
          grade: lGrade,
          gender: lGender,
          assessmentNo: lAssessNo.trim(),
          parentPhone: lParentPhone.trim(),
          residence: lResidence,
        });
        setMessage(`Updated details for ${lName.trim()}.`);
      } else {
        await admitLearner({
          name: lName.trim(),
          grade: lGrade,
          gender: lGender,
          assessmentNo: lAssessNo.trim(),
          parentPhone: lParentPhone.trim(),
          residence: lResidence,
          status: 'active',
        });
        setLearnerFilterGrade(lGrade);
        setMessage(`Admitted ${lName.trim()} to ${lGrade}.`);
      }
      resetLearnerForm();
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveLearnerWithPassword = async (l: Learner, password: string) => {
    setSaving(true);
    setMessage(null);
    try {
      await removeLearner(l.id, password);
      setMessage(`Removed ${l.name} and associated score records.`);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExamWithPassword = async (ex: Exam, password: string) => {
    setSaving(true);
    setMessage(null);
    try {
      await deleteExam(ex.id, password);
      setMessage(`Deleted exam "${ex.name}" and its associated score records.`);
    } finally {
      setSaving(false);
    }
  };

  // Primary Grade Management Handlers
  const togglePrimaryGrade = async (grade: string) => {
    setSaving(true);
    setMessage(null);
    try {
      const current = new Set(enabledPrimaryGrades);
      if (current.has(grade)) {
        current.delete(grade);
      } else {
        current.add(grade);
      }
      const ordered = PRIMARY_GRADES_CATALOG.filter((g) => current.has(g));
      await updateSchoolConfig({ primaryGrades: ordered });
      if (ordered.length > 0 && !(ordered as string[]).includes(selectedPrimaryGrade)) {
        setSelectedPrimaryGrade(ordered[0]);
      } else if (current.has(grade)) {
        setSelectedPrimaryGrade(grade);
      }
      setMessage(`Updated active Primary School grades (${ordered.length} active).`);
    } finally {
      setSaving(false);
    }
  };

  const activePrimaryGradeSubjects = useMemo(
    () => getSubjectsForGrade(selectedPrimaryGrade, schoolConfig),
    [selectedPrimaryGrade, schoolConfig]
  );

  const saveGradeSubjectsList = async (grade: string, nextList: GradeSubjectItem[]) => {
    setSaving(true);
    setMessage(null);
    try {
      const nextMap = {
        ...(schoolConfig.gradeSubjects ?? {}),
        [grade]: nextList,
      };
      await updateSchoolConfig({ gradeSubjects: nextMap });
      setMessage(`Saved learning areas for ${grade}.`);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleOptionalSubject = async (optKey: BuiltInSubjectKey) => {
    const exists = activePrimaryGradeSubjects.some((s) => s.key === optKey);
    let nextList: GradeSubjectItem[];
    if (exists) {
      nextList = activePrimaryGradeSubjects.filter((s) => s.key !== optKey);
    } else {
      const def = OPTIONAL_PRIMARY_SUBJECTS.find((o) => o.key === optKey);
      if (!def) return;
      nextList = [
        ...activePrimaryGradeSubjects,
        {
          key: def.key,
          label: def.label,
          shortLabel: def.shortLabel,
          isOptionalReligion: def.isOptionalReligion,
        },
      ];
    }
    await saveGradeSubjectsList(selectedPrimaryGrade, nextList);
  };

  const handleCreateCombinedSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (combineSelected.length < 2) return;
    const key = makeCombinedSubjectKey(combineSelected);
    const defaultLabel = combineSelected
      .map((k) => OPTIONAL_PRIMARY_SUBJECTS.find((o) => o.key === k)?.shortLabel ?? k)
      .join(' & ');
    const label = combineTitle.trim() || defaultLabel;
    const shortLabel =
      combineShort.trim() ||
      combineSelected
        .map((k) => (OPTIONAL_PRIMARY_SUBJECTS.find((o) => o.key === k)?.shortLabel ?? k).slice(0, 4))
        .join('/');

    // Remove the individual combined subjects from that grade if present, and add combined subject
    const filtered = activePrimaryGradeSubjects.filter(
      (s) => s.key !== key && !combineSelected.includes(s.key as BuiltInSubjectKey)
    );
    const nextList: GradeSubjectItem[] = [
      ...filtered,
      {
        key,
        label,
        shortLabel,
        combinedFrom: combineSelected,
      },
    ];
    await saveGradeSubjectsList(selectedPrimaryGrade, nextList);
    setCombineSelected([]);
    setCombineTitle('');
    setCombineShort('');
  };

  const handleRemoveCombinedSubject = async (key: string) => {
    const nextList = activePrimaryGradeSubjects.filter((s) => s.key !== key);
    await saveGradeSubjectsList(selectedPrimaryGrade, nextList);
  };

  const handleResetPrimarySubjects = async () => {
    await saveGradeSubjectsList(selectedPrimaryGrade, DEFAULT_PRIMARY_SUBJECTS);
  };

  // Exam handlers
  const resetExamForm = () => {
    setEditingExamId(null);
    setEName('');
    setETerm('Term 3');
    setEYear(schoolConfig.academicYear || 2026);
    setEOrder(exams.length + 1);
    setESection('all');
    setEClosing(schoolConfig.termClosingDate || '');
    setEOpening(schoolConfig.nextOpeningDate || '');
    setEDeadline('');
  };

  const handleEditExam = (ex: Exam) => {
    setEditingExamId(ex.id);
    setEName(ex.name);
    setETerm(ex.term);
    setEYear(ex.year);
    setEOrder(ex.order);
    setESection(ex.section ?? 'junior');
    setEClosing(ex.closingDate);
    setEOpening(ex.nextOpeningDate);
    setEDeadline(ex.deadline ?? '');
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eName.trim()) return;
    if (!access.isAdmin && !access.canManageExams) return;
    setSaving(true);
    setMessage(null);
    const primList = enabledPrimaryGrades.length > 0 ? enabledPrimaryGrades : [...PRIMARY_GRADES_CATALOG];
    const grades =
      eSection === 'junior'
        ? [...JUNIOR_GRADES]
        : eSection === 'primary'
        ? primList
        : [...primList, ...JUNIOR_GRADES];
    const existing = editingExamId ? exams.find((x) => x.id === editingExamId) : undefined;
    try {
      await saveExam(
        {
          id: editingExamId ?? '',
          name: eName.trim(),
          term: eTerm,
          year: Number(eYear),
          order: Number(eOrder),
          closingDate: eClosing,
          nextOpeningDate: eOpening,
          deadline: eDeadline || undefined,
          status: existing?.status ?? 'open',
          section: eSection,
          grades: grades.slice(0, 15),
        },
        !editingExamId
      );
      setMessage(editingExamId ? `Updated exam "${eName.trim()}".` : `Created exam "${eName.trim()}".`);
      resetExamForm();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBands = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await updateSchoolConfig({ gradingBands: draftBands });
      setMessage('Updated Junior School KJSEA 8-Band grading rules across merit lists and report cards.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrimaryBands = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await updateSchoolConfig({ primaryGradingBands: draftPrimaryBands });
      setMessage('Updated Primary School KPSEA 2025 4-Band grading rules across primary merit lists and report cards.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const resized = await resizeImageToDataUri(file, 480);
    setLogoUrl(resized);
    e.target.value = '';
  };

  const handlePrimaryLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const resized = await resizeImageToDataUri(file, 480);
    setPrimaryLogoUrl(resized);
    e.target.value = '';
  };

  const handleSaveSchoolProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await updateSchoolConfig({
        name: schoolName.trim(),
        address: schoolAddress.trim(),
        email: schoolEmail.trim(),
        phone: schoolPhone.trim(),
        motto: schoolMotto.trim(),
        logoUrl: logoUrl || '/favicon.ico',
        primaryLogoUrl: primaryLogoUrl || '',
        hoiName: hoiName.trim(),
        academicYear: Number(academicYear),
        termClosingDate: defaultClosing,
        nextOpeningDate: defaultOpening,
      });
      if (access.isPrimaryAdmin && secondaryAdminDraft.trim().toLowerCase() !== (schoolConfig.secondaryAdminEmail || '').toLowerCase()) {
        await updateSecondaryAdmin(secondaryAdminDraft.trim().toLowerCase());
      }
      setMessage('Saved school profile, logos, contact details, and term dates.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDeletePassword = async () => {
    setDeletePwdError(null);
    if (!newDeletePwd || newDeletePwd.trim().length < 4) {
      setDeletePwdError('Deletion password must be at least 4 characters.');
      return;
    }
    if (newDeletePwd !== confirmDeletePwd) {
      setDeletePwdError('Passwords do not match.');
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await setAdminDeletePassword(newDeletePwd);
      if (!res.ok) {
        setDeletePwdError(res.error || 'Could not update deletion password.');
        return;
      }
      setNewDeletePwd('');
      setConfirmDeletePwd('');
      setMessage('Saved Admin Deletion Password. Deleting any learner or exam now requires this password.');
    } finally {
      setSaving(false);
    }
  };

  const transitionCohortOptions = useMemo(() => {
    const base = [...PRIMARY_GRADES_CATALOG, ...JUNIOR_GRADES];
    const graduatedSet = new Set<string>();
    for (const l of learners) {
      if (l.grade && l.grade.startsWith('Graduated')) {
        graduatedSet.add(l.grade);
      }
    }
    return [...base, ...Array.from(graduatedSet).sort()];
  }, [learners]);

  const transitionTarget = useMemo(() => {
    if (transitionFrom === 'Grade 1') return 'Grade 2';
    if (transitionFrom === 'Grade 2') return 'Grade 3';
    if (transitionFrom === 'Grade 3') return 'Grade 4';
    if (transitionFrom === 'Grade 4') return 'Grade 5';
    if (transitionFrom === 'Grade 5') return 'Grade 6';
    if (transitionFrom === 'Grade 6') return 'Grade 7';
    if (transitionFrom === 'Grade 7') return 'Grade 8';
    if (transitionFrom === 'Grade 8') return 'Grade 9';
    if (transitionFrom === 'Grade 9') return `Graduated ${schoolConfig.academicYear}`;
    return null;
  }, [transitionFrom, schoolConfig.academicYear]);

  const revertTarget = useMemo(() => {
    if (transitionFrom.startsWith('Graduated')) return 'Grade 9';
    if (transitionFrom === 'Grade 9') return 'Grade 8';
    if (transitionFrom === 'Grade 8') return 'Grade 7';
    if (transitionFrom === 'Grade 7') return 'Grade 6';
    if (transitionFrom === 'Grade 6') return 'Grade 5';
    if (transitionFrom === 'Grade 5') return 'Grade 4';
    if (transitionFrom === 'Grade 4') return 'Grade 3';
    if (transitionFrom === 'Grade 3') return 'Grade 2';
    if (transitionFrom === 'Grade 2') return 'Grade 1';
    return null;
  }, [transitionFrom]);

  const transitionCandidates = useMemo(
    () =>
      learners
        .filter((l) => l.grade === transitionFrom)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [learners, transitionFrom]
  );

  const selectedCohortCount = transitionCandidates.length - excludedIds.size;

  const handleMoveCohort = async (targetGrade: string | null, direction: 'transition' | 'revert') => {
    if (!targetGrade) return;
    const idsToMove = transitionCandidates
      .filter((l) => !excludedIds.has(l.id))
      .map((l) => l.id);
    if (idsToMove.length === 0) return;
    setSaving(true);
    setMessage(null);
    try {
      if (
        (PRIMARY_GRADES_CATALOG as readonly string[]).includes(targetGrade) &&
        !enabledPrimaryGrades.includes(targetGrade)
      ) {
        const nextPrim = PRIMARY_GRADES_CATALOG.filter(
          (g) => g === targetGrade || enabledPrimaryGrades.includes(g)
        );
        await updateSchoolConfig({ primaryGrades: nextPrim });
      }

      await transitionLearnersGrade(
        idsToMove,
        transitionFrom,
        targetGrade,
        targetGrade.startsWith('Graduated')
      );
      setExcludedIds(new Set());
      setMessage(
        direction === 'revert'
          ? `Reverted ${idsToMove.length} learner(s) from ${transitionFrom} back to ${targetGrade}. All historical exam records remain intact.`
          : `Transitioned ${idsToMove.length} learner(s) from ${transitionFrom} to ${targetGrade}. All historical exam records remain intact.`
      );
    } finally {
      setSaving(false);
    }
  };

  if (!activeTab) {
    return (
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-8 max-w-2xl mx-auto text-center space-y-2">
        <h3 className="text-sm font-bold text-white">General Settings Restricted</h3>
        <p className="text-xs text-slate-300 leading-relaxed">
          General Settings are managed by the School Administrator unless specifically delegated to
          your account under Teachers &amp; Roles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-tabs */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-2 flex flex-wrap gap-1.5">
        {allowedSettingsTabs.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setMessage(null);
            }}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeTab === key ? 'bg-navy-500 text-white' : 'text-slate-300 hover:bg-navy-800 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {message && (
        <div className="bg-navy-900 border border-sky-500/40 rounded-xl px-4 py-3 text-xs text-sky-200 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-sky-400" />
          {message}
        </div>
      )}

      {activeTab === 'learners' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Admission / Edit Form */}
          <div className="lg:col-span-4 bg-navy-850 border border-navy-700 rounded-xl p-5">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-sky-400" />
              {editingLearnerId ? 'Edit Learner Details' : 'Admit New Learner'}
            </h3>
            <form onSubmit={handleSaveLearner} className="mt-4 space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={lName}
                  onChange={(e) => setLName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Grade</label>
                  <select
                    value={lGrade}
                    onChange={(e) => setLGrade(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white"
                  >
                    <optgroup label="Junior School">
                      {JUNIOR_GRADES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Primary School">
                      {PRIMARY_GRADES_CATALOG.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Gender</label>
                  <select
                    value={lGender}
                    onChange={(e) =>
                      setLGender(e.target.value as 'Male' | 'Female' | 'Unspecified')
                    }
                    className="w-full px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Unspecified">Unspecified</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Assessment No (Optional)
                  </label>
                  <input
                    type="text"
                    value={lAssessNo}
                    onChange={(e) => setLAssessNo(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Residence Status
                  </label>
                  <select
                    value={lResidence}
                    onChange={(e) => setLResidence(e.target.value as 'Boarder' | 'Day')}
                    className="w-full px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white"
                  >
                    <option value="Day">Day Scholar</option>
                    <option value="Boarder">Boarder</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Parent Phone Number
                </label>
                <input
                  type="text"
                  value={lParentPhone}
                  onChange={(e) => setLParentPhone(e.target.value)}
                  placeholder="0712 345 678"
                  className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg font-mono-num"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50"
                >
                  {editingLearnerId ? 'Save Details' : 'Admit Learner'}
                </button>
                {editingLearnerId && (
                  <button
                    type="button"
                    onClick={resetLearnerForm}
                    className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Learners List */}
          <div className="lg:col-span-8 bg-navy-850 border border-navy-700 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-navy-700 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {availableGrades.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setLearnerFilterGrade(g)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                      effectiveLearnerGrade === g
                        ? 'bg-navy-500 text-white'
                        : 'bg-navy-900 text-slate-300 border border-navy-700 hover:bg-navy-800'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={learnerSearch}
                  onChange={(e) => setLearnerSearch(e.target.value)}
                  placeholder="Search learner..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg w-48"
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[540px]">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-navy-900 border-b border-navy-700 text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-semibold">#</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Name</th>
                    <th className="py-2.5 px-2 text-left font-semibold">Gender</th>
                    <th className="py-2.5 px-2 text-left font-semibold">Residence</th>
                    <th className="py-2.5 px-2 text-left font-semibold">Assess No</th>
                    <th className="py-2.5 px-2 text-left font-semibold">Parent Phone</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-800">
                  {filteredLearners.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        No learners in {learnerFilterGrade} yet.
                      </td>
                    </tr>
                  ) : (
                    filteredLearners.map((l, idx) => (
                      <tr key={l.id} className="hover:bg-navy-800/60">
                        <td className="py-2 px-3 font-mono-num text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3 font-medium text-white">{l.name}</td>
                        <td className="py-2 px-2 text-slate-300">{l.gender}</td>
                        <td className="py-2 px-2 text-slate-300">{l.residence}</td>
                        <td className="py-2 px-2 font-mono-num text-slate-300">
                          {l.assessmentNo || '—'}
                        </td>
                        <td className="py-2 px-2 font-mono-num text-slate-300">
                          {l.parentPhone || '—'}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEditLearner(l)}
                            className="p-1 text-slate-300 hover:text-white mr-1"
                            title="Edit learner"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteTarget({ type: 'learner', learner: l })}
                            className="p-1 text-rose-400 hover:text-rose-300"
                            title="Remove learner (Admin password required)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'primary' && (
        <div className="space-y-6">
          {/* Enable Primary Grades */}
          <div className="bg-navy-850 border border-navy-700 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Primary School Grades (Grades 1–6)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Enable Primary grades to manage learners, exams, and custom learning areas. Junior School (Grades 7–9) keeps its current 9-subject KJSEA system.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => updateSchoolConfig({ primaryGrades: [...PRIMARY_GRADES_CATALOG] })}
                className="px-3 py-1.5 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50"
              >
                Enable All Grades 1–6
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {PRIMARY_GRADES_CATALOG.map((g) => {
                const active = enabledPrimaryGrades.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    disabled={saving}
                    onClick={() => togglePrimaryGrade(g)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      active
                        ? 'bg-navy-500 text-white border-sky-400'
                        : 'bg-navy-900 text-slate-300 border-navy-700 hover:bg-navy-800'
                    }`}
                  >
                    {active ? `✓ ${g}` : `+ Add ${g}`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Configure Per-Grade Subjects & Combinations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-navy-850 border border-navy-700 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-white">
                    Learning Areas for {selectedPrimaryGrade}
                  </h4>
                  <p className="text-xs text-slate-400">
                    Mathematics, English &amp; Kiswahili are compulsory across all grades. Toggle optional learning areas below.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={selectedPrimaryGrade}
                    onChange={(e) => {
                      setSelectedPrimaryGrade(e.target.value);
                      setCombineSelected([]);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold border border-navy-700 rounded-lg bg-navy-950 text-white"
                  >
                    {PRIMARY_GRADES_CATALOG.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleResetPrimarySubjects}
                    className="px-2.5 py-1.5 text-xs border border-navy-600 bg-navy-900 rounded-lg text-slate-200 hover:bg-navy-800"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {/* Compulsory */}
              <div>
                <div className="text-[11px] font-semibold text-slate-300 uppercase mb-1.5">
                  Compulsory Learning Areas (Always Included)
                </div>
                <div className="flex flex-wrap gap-2">
                  {COMPULSORY_PRIMARY_SUBJECTS.map((c) => (
                    <span
                      key={c.key}
                      className="px-3 py-1.5 text-xs font-semibold bg-navy-900 text-sky-200 border border-sky-500/40 rounded-lg"
                    >
                      {c.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Optional Toggle Grid */}
              <div>
                <div className="text-[11px] font-semibold text-slate-300 uppercase mb-1.5">
                  Optional Learning Areas (Click to Add or Remove for {selectedPrimaryGrade})
                </div>
                <div className="flex flex-wrap gap-2">
                  {OPTIONAL_PRIMARY_SUBJECTS.map((opt) => {
                    const active = activePrimaryGradeSubjects.some((s) => s.key === opt.key);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={saving}
                        onClick={() => handleToggleOptionalSubject(opt.key)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          active
                            ? 'bg-navy-500 text-white border-sky-400'
                            : 'bg-navy-900 text-slate-300 border-navy-700 hover:bg-navy-800'
                        }`}
                      >
                        {active ? `✓ ${opt.label}` : `+ ${opt.label}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Combined Subjects for this Grade */}
              {activePrimaryGradeSubjects.some((s) => s.combinedFrom && s.combinedFrom.length > 0) && (
                <div>
                  <div className="text-[11px] font-semibold text-slate-300 uppercase mb-1.5">
                    Combined Learning Areas in {selectedPrimaryGrade}
                  </div>
                  <div className="space-y-1.5">
                    {activePrimaryGradeSubjects
                      .filter((s) => s.combinedFrom && s.combinedFrom.length > 0)
                      .map((comb) => (
                        <div
                          key={comb.key}
                          className="flex items-center justify-between px-3 py-2 border border-navy-700 rounded-lg bg-navy-900 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-white">{comb.label}</span>
                            <span className="text-slate-400 ml-2">({comb.shortLabel})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveCombinedSubject(comb.key)}
                            className="text-rose-400 hover:text-rose-300 text-xs font-medium"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Combine Optional Subjects Builder */}
            <div className="lg:col-span-5 bg-navy-850 border border-navy-700 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-400" />
                <h4 className="text-sm font-bold text-white">
                  Combine Optional Subjects ({selectedPrimaryGrade})
                </h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Select 2 or more optional subjects to merge into one combined learning area on score sheets, merit lists, and report cards for {selectedPrimaryGrade}.
              </p>

              <form onSubmit={handleCreateCombinedSubject} className="space-y-3">
                <div className="max-h-48 overflow-y-auto border border-navy-700 bg-navy-900/60 rounded-lg p-2.5 space-y-1.5">
                  {OPTIONAL_PRIMARY_SUBJECTS.map((opt) => {
                    const checked = combineSelected.includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer py-0.5"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCombineSelected((prev) =>
                              prev.includes(opt.key)
                                ? prev.filter((k) => k !== opt.key)
                                : [...prev, opt.key]
                            )
                          }
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Combined Subject Name
                  </label>
                  <input
                    type="text"
                    value={combineTitle}
                    onChange={(e) => setCombineTitle(e.target.value)}
                    placeholder="e.g. Kusoma & Reading or Env & Sci Activities"
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Short Code (for Charts / Tables)
                  </label>
                  <input
                    type="text"
                    maxLength={12}
                    value={combineShort}
                    onChange={(e) => setCombineShort(e.target.value)}
                    placeholder="e.g. Env/Sci"
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving || combineSelected.length < 2}
                  className="w-full px-4 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50"
                >
                  Combine {combineSelected.length} Selected Subjects
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'exams' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {(access.isAdmin || access.canManageExams) && (
            <div className="lg:col-span-4 bg-navy-850 border border-navy-700 rounded-xl p-5">
              <h3 className="text-sm font-bold text-white">
                {editingExamId ? 'Edit Exam, Dates & Deadline' : 'Add New Exam (Admin / Delegated)'}
              </h3>
              <form onSubmit={handleSaveExam} className="mt-4 space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Exam Name</label>
                  <input
                    type="text"
                    required
                    value={eName}
                    onChange={(e) => setEName(e.target.value)}
                    placeholder="e.g. Opener Term 1"
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">Term</label>
                    <select
                      value={eTerm}
                      onChange={(e) => setETerm(e.target.value as 'Term 1' | 'Term 2' | 'Term 3')}
                      className="w-full px-2.5 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white"
                    >
                      <option value="Term 1">Term 1</option>
                      <option value="Term 2">Term 2</option>
                      <option value="Term 3">Term 3</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">Year</label>
                    <input
                      type="number"
                      required
                      value={eYear}
                      onChange={(e) => setEYear(Number(e.target.value))}
                      className="w-full px-2.5 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">Order</label>
                    <input
                      type="number"
                      required
                      value={eOrder}
                      onChange={(e) => setEOrder(Number(e.target.value))}
                      className="w-full px-2.5 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg font-mono-num"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    School Section Scope
                  </label>
                  <select
                    value={eSection}
                    onChange={(e) => setESection(e.target.value as 'junior' | 'primary' | 'all')}
                    className="w-full px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white"
                  >
                    <option value="all">All Grades (Primary 1–6 &amp; Junior 7–9)</option>
                    <option value="primary">Primary School Only (Grades 1–6)</option>
                    <option value="junior">Junior School Only (Grades 7–9)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Marks Submission Deadline (Auto-Locks Teacher Entry)
                  </label>
                  <input
                    type="datetime-local"
                    value={eDeadline}
                    onChange={(e) => setEDeadline(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg font-mono-num"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Term Closing Date
                    </label>
                    <input
                      type="date"
                      value={eClosing}
                      onChange={(e) => setEClosing(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Next Term Opening
                    </label>
                    <input
                      type="date"
                      value={eOpening}
                      onChange={(e) => setEOpening(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {editingExamId ? 'Update Exam' : 'Add Exam'}
                  </button>
                  {editingExamId && (
                    <button
                      type="button"
                      onClick={resetExamForm}
                      className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}

          <div className={`${access.isAdmin || access.canManageExams ? 'lg:col-span-8' : 'lg:col-span-12'} bg-navy-850 border border-navy-700 rounded-xl overflow-hidden`}>
            <div className="px-5 py-3.5 border-b border-navy-700">
              <h3 className="text-sm font-bold text-white">
                Examination Schedule, Deadlines &amp; Status ({exams.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-navy-900 border-b border-navy-700 text-slate-300">
                    <th className="py-2.5 px-3 text-left">Order</th>
                    <th className="py-2.5 px-3 text-left">Exam Name</th>
                    <th className="py-2.5 px-3 text-left">Term &amp; Year</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                    <th className="py-2.5 px-3 text-left">Deadline</th>
                    <th className="py-2.5 px-3 text-left">Closing / Opening</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-800">
                  {exams.map((ex) => {
                    const st = getExamStatusLabel(ex);
                    return (
                      <tr key={ex.id} className="hover:bg-navy-800/60">
                        <td className="py-2.5 px-3 font-mono-num text-slate-400">{ex.order}</td>
                        <td className="py-2.5 px-3 font-semibold text-white">
                          {ex.name}
                          <div className="text-[10px] font-normal text-slate-400 capitalize">
                            {ex.section ?? 'junior'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-300">
                          {ex.term} · {ex.year}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 text-[10px] font-semibold rounded border ${
                              st.tone === 'published'
                                ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                                : st.tone === 'open'
                                ? 'bg-sky-950/70 text-sky-300 border-sky-700/60'
                                : 'bg-amber-950/70 text-amber-300 border-amber-700/60'
                            }`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-slate-300">
                          {ex.deadline ? ex.deadline.replace('T', ' ') : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-slate-300">
                          {ex.closingDate || '—'} / {ex.nextOpeningDate || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {(access.isAdmin || access.canPublishExams) && (
                            <button
                              type="button"
                              onClick={() =>
                                setExamStatusAndDeadline(ex.id, {
                                  status: ex.status === 'open' ? 'locked' : 'open',
                                })
                              }
                              title={ex.status === 'open' ? 'Lock exam' : 'Reactivate / Reopen exam'}
                              className="p-1 text-slate-300 hover:text-sky-300 mr-1"
                            >
                              {ex.status === 'open' ? (
                                <Lock className="w-3.5 h-3.5" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          {(access.isAdmin || access.canManageExams) && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleEditExam(ex)}
                                className="p-1 text-slate-300 hover:text-white mr-1"
                                title="Edit exam"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteTarget({ type: 'exam', exam: ex })}
                                className="p-1 text-rose-400 hover:text-rose-300"
                                title="Delete exam (Admin password required)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'grading' && (
        <div className="space-y-6">
          {/* Primary Section: KPSEA 2025 4-Band Guidelines */}
          <div className="bg-navy-850 border border-navy-700 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Primary School Grading Scale — KPSEA 2025 4-Band Guidelines (Grades 1–6)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Customize or reset the 4-band KPSEA performance levels (EE, ME, AE, BE) used for all Primary grades.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraftPrimaryBands(DEFAULT_KPSEA_GRADING_BANDS)}
                  className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset KPSEA 2025 Defaults
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSavePrimaryBands}
                  className="px-4 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Primary Grading
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-navy-900 border-b border-navy-700 text-slate-300">
                    <th className="py-2.5 px-3 text-left">Band Code</th>
                    <th className="py-2.5 px-3 text-left">Performance Description</th>
                    <th className="py-2.5 px-3 text-left">Min Score</th>
                    <th className="py-2.5 px-3 text-left">Max Score</th>
                    <th className="py-2.5 px-3 text-left">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-800">
                  {draftPrimaryBands.map((band, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={band.code}
                          onChange={(e) =>
                            setDraftPrimaryBands((prev) =>
                              prev.map((b, i) => (i === idx ? { ...b, code: e.target.value } : b))
                            )
                          }
                          className="w-20 px-2.5 py-1.5 border border-navy-700 bg-navy-950 text-white rounded font-semibold"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={band.label}
                          onChange={(e) =>
                            setDraftPrimaryBands((prev) =>
                              prev.map((b, i) => (i === idx ? { ...b, label: e.target.value } : b))
                            )
                          }
                          className="w-64 px-2.5 py-1.5 border border-navy-700 bg-navy-950 text-white rounded"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={band.min}
                          onChange={(e) =>
                            setDraftPrimaryBands((prev) =>
                              prev.map((b, i) =>
                                i === idx ? { ...b, min: Number(e.target.value) } : b
                              )
                            )
                          }
                          className="w-20 px-2.5 py-1.5 border border-navy-700 bg-navy-950 text-white rounded font-mono-num"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={band.max}
                          onChange={(e) =>
                            setDraftPrimaryBands((prev) =>
                              prev.map((b, i) =>
                                i === idx ? { ...b, max: Number(e.target.value) } : b
                              )
                            )
                          }
                          className="w-20 px-2.5 py-1.5 border border-navy-700 bg-navy-950 text-white rounded font-mono-num"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={band.points}
                          onChange={(e) =>
                            setDraftPrimaryBands((prev) =>
                              prev.map((b, i) =>
                                i === idx ? { ...b, points: Number(e.target.value) } : b
                              )
                            )
                          }
                          className="w-20 px-2.5 py-1.5 border border-navy-700 bg-navy-950 text-white rounded font-mono-num"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Junior School Section: KJSEA 8-Band Guidelines */}
          <div className="bg-navy-850 border border-navy-700 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Junior School Grading Scale — KJSEA 8-Band System (Grades 7–9)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Customize mark ranges, band labels, and points. Merit lists and report cards update immediately upon saving.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraftBands(DEFAULT_GRADING_BANDS)}
                  className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset KJSEA 2025 Defaults
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveBands}
                  className="px-4 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Junior Grading
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-navy-900 border-b border-navy-700 text-slate-300">
                    <th className="py-2.5 px-3 text-left">Band Code</th>
                    <th className="py-2.5 px-3 text-left">Performance Description</th>
                    <th className="py-2.5 px-3 text-left">Min Score</th>
                    <th className="py-2.5 px-3 text-left">Max Score</th>
                    <th className="py-2.5 px-3 text-left">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-800">
                  {draftBands.map((band, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={band.code}
                          onChange={(e) =>
                            setDraftBands((prev) =>
                              prev.map((b, i) => (i === idx ? { ...b, code: e.target.value } : b))
                            )
                          }
                          className="w-20 px-2.5 py-1.5 border border-navy-700 bg-navy-950 text-white rounded font-semibold"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={band.label}
                          onChange={(e) =>
                            setDraftBands((prev) =>
                              prev.map((b, i) => (i === idx ? { ...b, label: e.target.value } : b))
                            )
                          }
                          className="w-64 px-2.5 py-1.5 border border-navy-700 bg-navy-950 text-white rounded"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={band.min}
                          onChange={(e) =>
                            setDraftBands((prev) =>
                              prev.map((b, i) =>
                                i === idx ? { ...b, min: Number(e.target.value) } : b
                              )
                            )
                          }
                          className="w-20 px-2.5 py-1.5 border border-navy-700 bg-navy-950 text-white rounded font-mono-num"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={band.max}
                          onChange={(e) =>
                            setDraftBands((prev) =>
                              prev.map((b, i) =>
                                i === idx ? { ...b, max: Number(e.target.value) } : b
                              )
                            )
                          }
                          className="w-20 px-2.5 py-1.5 border border-navy-700 bg-navy-950 text-white rounded font-mono-num"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={band.points}
                          onChange={(e) =>
                            setDraftBands((prev) =>
                              prev.map((b, i) =>
                                i === idx ? { ...b, points: Number(e.target.value) } : b
                              )
                            )
                          }
                          className="w-20 px-2.5 py-1.5 border border-navy-700 bg-navy-950 text-white rounded font-mono-num"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'transition' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* School Profile, Logo & Default Term Dates */}
          <div className="lg:col-span-5 bg-navy-850 border border-navy-700 rounded-xl p-5">
            <h3 className="text-sm font-bold text-white">
              School Profile, Logo &amp; Contact Details
            </h3>
            <form onSubmit={handleSaveSchoolProfile} className="mt-4 space-y-3">
              {/* Junior / Main School Logo */}
              <div className="flex items-center gap-4 p-3 border border-navy-700 rounded-lg bg-navy-900">
                <div className="w-16 h-16 rounded-lg border border-navy-600 bg-white flex items-center justify-center overflow-hidden shrink-0 p-1">
                  {logoUrl ? (
                    <img src={logoUrl} alt="School Logo" className="w-full h-full object-contain" />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-200">
                    Junior School / Main Logo (Grades 7–9 &amp; Portal Header)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-2.5 py-1 text-[11px] font-medium border border-navy-600 bg-navy-850 text-slate-200 rounded hover:bg-navy-800 cursor-pointer inline-flex items-center gap-1">
                      <Upload className="w-3 h-3" />
                      Upload Logo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoFileChange}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setLogoUrl('/favicon.ico')}
                      className="px-2.5 py-1 text-[11px] text-slate-400 hover:text-white"
                    >
                      Use Default Crest
                    </button>
                  </div>
                </div>
              </div>

              {/* Primary Section Separate Logo */}
              <div className="flex items-center gap-4 p-3 border border-navy-700 rounded-lg bg-navy-900">
                <div className="w-16 h-16 rounded-lg border border-navy-600 bg-white flex items-center justify-center overflow-hidden shrink-0 p-1">
                  {primaryLogoUrl || logoUrl ? (
                    <img
                      src={primaryLogoUrl || logoUrl}
                      alt="Primary Section Logo"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      Primary Section Logo (Grades 1–6 Report Cards)
                    </span>
                    {!primaryLogoUrl && (
                      <span className="px-1.5 py-0.5 text-[10px] font-medium bg-navy-800 border border-navy-600 text-slate-300 rounded">
                        Using Main Logo
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-2.5 py-1 text-[11px] font-medium border border-navy-600 bg-navy-850 text-slate-200 rounded hover:bg-navy-800 cursor-pointer inline-flex items-center gap-1">
                      <Upload className="w-3 h-3" />
                      Upload Primary Logo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePrimaryLogoFileChange}
                        className="hidden"
                      />
                    </label>
                    {primaryLogoUrl && (
                      <button
                        type="button"
                        onClick={() => setPrimaryLogoUrl('')}
                        className="px-2.5 py-1 text-[11px] text-slate-400 hover:text-white"
                      >
                        Revert to Main Logo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">School Name</label>
                <input
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    School Address
                  </label>
                  <input
                    type="text"
                    value={schoolAddress}
                    onChange={(e) => setSchoolAddress(e.target.value)}
                    placeholder="P.O BOX 57, KWALE"
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Contact Number
                  </label>
                  <input
                    type="text"
                    value={schoolPhone}
                    onChange={(e) => setSchoolPhone(e.target.value)}
                    placeholder="0141689309"
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder:text-slate-500 rounded-lg font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    School Email
                  </label>
                  <input
                    type="email"
                    value={schoolEmail}
                    onChange={(e) => setSchoolEmail(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Motto</label>
                  <input
                    type="text"
                    value={schoolMotto}
                    onChange={(e) => setSchoolMotto(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    HOI Name (Default)
                  </label>
                  <input
                    type="text"
                    value={hoiName}
                    onChange={(e) => setHoiName(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Academic Year
                  </label>
                  <input
                    type="number"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg font-mono-num"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-navy-900 border border-navy-700 space-y-2">
                <div className="text-[11px] font-semibold text-slate-200">
                  Admin Login Accounts
                </div>
                <div className="text-[11px] text-slate-300">
                  Primary Admin: <strong className="font-mono-num text-sky-300">{schoolConfig.adminEmail}</strong>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Secondary Admin Email (Optional — 1 Extra Admin)
                  </label>
                  <input
                    type="email"
                    value={secondaryAdminDraft}
                    disabled={!access.isPrimaryAdmin}
                    onChange={(e) => setSecondaryAdminDraft(e.target.value)}
                    placeholder="secondary.admin@gmail.com"
                    className="w-full px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white placeholder:text-slate-500 disabled:opacity-60"
                  />
                </div>
              </div>

              {access.isAdmin && (
                <div className="p-3.5 rounded-lg bg-navy-900 border border-navy-700 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                      Admin Deletion Password (Learners &amp; Exams)
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${
                        schoolConfig.hasDeletePassword
                          ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                          : 'bg-amber-950/70 text-amber-300 border-amber-700/60'
                      }`}
                    >
                      {schoolConfig.hasDeletePassword ? 'Password Active' : 'Not Set Yet'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Required before anyone can permanently delete a learner or exam.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="relative">
                      <input
                        type={showNewDeletePwd ? 'text' : 'password'}
                        value={newDeletePwd}
                        onChange={(e) => {
                          setNewDeletePwd(e.target.value);
                          if (deletePwdError) setDeletePwdError(null);
                        }}
                        placeholder={
                          schoolConfig.hasDeletePassword ? 'New deletion password' : 'Set deletion password'
                        }
                        className="w-full pl-3 pr-8 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewDeletePwd((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        tabIndex={-1}
                      >
                        {showNewDeletePwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <input
                      type={showNewDeletePwd ? 'text' : 'password'}
                      value={confirmDeletePwd}
                      onChange={(e) => {
                        setConfirmDeletePwd(e.target.value);
                        if (deletePwdError) setDeletePwdError(null);
                      }}
                      placeholder="Confirm deletion password"
                      className="w-full px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white placeholder:text-slate-500"
                    />
                  </div>
                  {deletePwdError && (
                    <div className="text-[11px] text-rose-300 font-medium">{deletePwdError}</div>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveDeletePassword}
                    className="px-3 py-1.5 text-xs font-semibold border border-sky-500/50 bg-navy-800 text-sky-200 rounded-lg hover:bg-navy-700 disabled:opacity-50"
                  >
                    {schoolConfig.hasDeletePassword
                      ? 'Update Deletion Password'
                      : 'Set Deletion Password'}
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Default Term Closing Date
                  </label>
                  <input
                    type="date"
                    value={defaultClosing}
                    onChange={(e) => setDefaultClosing(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Next Term Opening Date
                  </label>
                  <input
                    type="date"
                    value={defaultOpening}
                    onChange={(e) => setDefaultOpening(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50"
              >
                Save School Settings
              </button>
            </form>
          </div>

          {/* Year-End Grade Transition & Revert */}
          <div className="lg:col-span-7 bg-navy-850 border border-navy-700 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-white">
                Grade Transition &amp; Revert to Previous Class (Preserves Saved Data)
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Promote learners forward at year-end or revert selected learners back to their previous class
                if needed. Every historical exam score and progress chart remains permanently saved.
              </p>
            </div>

            <div className="bg-navy-900 border border-navy-700 rounded-lg p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-200">Cohort:</span>
                  <select
                    value={transitionFrom}
                    onChange={(e) => {
                      setTransitionFrom(e.target.value);
                      setExcludedIds(new Set());
                    }}
                    className="px-3 py-1.5 border border-navy-700 rounded-lg bg-navy-950 text-white font-semibold"
                  >
                    {transitionCohortOptions.map((g) => (
                      <option key={g} value={g}>
                        {g} ({learners.filter((l) => l.grade === g).length})
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2 text-[11px] text-slate-300 pl-1">
                    {revertTarget && (
                      <span>
                        Previous: <strong className="text-amber-300">{revertTarget}</strong>
                      </span>
                    )}
                    {revertTarget && transitionTarget && <span aria-hidden="true">·</span>}
                    {transitionTarget && (
                      <span className="inline-flex items-center gap-1">
                        Next: <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                        <strong className="text-sky-300">{transitionTarget}</strong>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || !revertTarget || selectedCohortCount === 0}
                    onClick={() => handleMoveCohort(revertTarget, 'revert')}
                    className="px-3.5 py-2 text-xs font-semibold border border-amber-600/70 bg-amber-950/70 text-amber-200 rounded-lg hover:bg-amber-900/70 disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {revertTarget
                      ? `Revert ${selectedCohortCount} to ${revertTarget}`
                      : 'No Previous Class'}
                  </button>

                  <button
                    type="button"
                    disabled={saving || !transitionTarget || selectedCohortCount === 0}
                    onClick={() => handleMoveCohort(transitionTarget, 'transition')}
                    className="px-3.5 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    {transitionTarget
                      ? `Transition ${selectedCohortCount} to ${transitionTarget}`
                      : 'Already Graduated'}
                  </button>
                </div>
              </div>

              {transitionCandidates.length > 0 && (
                <div className="flex items-center justify-between pt-2 border-t border-navy-700 text-[11px]">
                  <span className="font-medium text-slate-300">
                    {selectedCohortCount} of {transitionCandidates.length} learner(s) selected
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setExcludedIds(new Set())}
                      className="font-semibold text-sky-300 hover:text-sky-200"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setExcludedIds(new Set(transitionCandidates.map((l) => l.id)))}
                      className="font-semibold text-slate-300 hover:text-white"
                    >
                      Clear Selection
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="max-h-72 overflow-y-auto border border-navy-700 bg-navy-900/40 rounded-lg divide-y divide-navy-800">
              {transitionCandidates.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No learners currently in {transitionFrom}.
                </div>
              ) : (
                transitionCandidates.map((l) => {
                  const checked = !excludedIds.has(l.id);
                  return (
                    <label
                      key={l.id}
                      className="px-3 py-2 flex items-center justify-between text-xs hover:bg-navy-800/60 cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setExcludedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(l.id)) next.delete(l.id);
                              else next.add(l.id);
                              return next;
                            })
                          }
                        />
                        <span className="font-medium text-white">{l.name}</span>
                      </span>
                      <span className="text-slate-400">{l.gender}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
      <DeletePasswordModal
        isOpen={Boolean(pendingDeleteTarget)}
        title={
          pendingDeleteTarget?.type === 'exam'
            ? 'Delete Examination Permanently'
            : 'Delete Learner Permanently'
        }
        targetLabel={
          pendingDeleteTarget?.type === 'exam'
            ? `${pendingDeleteTarget.exam.name} (${pendingDeleteTarget.exam.term} ${pendingDeleteTarget.exam.year})`
            : pendingDeleteTarget?.type === 'learner'
            ? `${pendingDeleteTarget.learner.name} (${pendingDeleteTarget.learner.grade})`
            : ''
        }
        warningText={
          pendingDeleteTarget?.type === 'exam'
            ? 'Deleting this exam will also permanently remove all recorded learner scores for this exam.'
            : 'Deleting this learner will permanently remove their profile and all recorded exam scores.'
        }
        hasDeletePassword={Boolean(schoolConfig.hasDeletePassword)}
        onVerifyAndDelete={async (pwd) => {
          if (!pendingDeleteTarget) return;
          if (pendingDeleteTarget.type === 'learner') {
            await handleRemoveLearnerWithPassword(pendingDeleteTarget.learner, pwd);
          } else {
            await handleDeleteExamWithPassword(pendingDeleteTarget.exam, pwd);
          }
        }}
        onClose={() => setPendingDeleteTarget(null)}
      />
    </div>
  );
};
