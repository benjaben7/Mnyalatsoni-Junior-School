import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Send,
  Unlock,
  Upload,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { usePortal } from '../context/PortalContext';
import { JUNIOR_GRADES, PRIMARY_GRADES_CATALOG } from '../types';
import {
  getAllowedSubjectsForGradeAccess,
  getExamStatusLabel,
  isExamLockedForTeachers,
} from '../utils/authUtils';
import {
  bandBadgeClass,
  filterExamsForGrade,
  getEnabledPrimaryGrades,
  getGradingBandsForGrade,
  getScoreValue,
  getSubjectsForGrade,
  isPrimaryGrade,
  resolveBand,
} from '../utils/grading';

interface Props {
  selectedGrade: string;
}

interface ParsedRowPreview {
  learnerId: string;
  learnerName: string;
  marks: Record<string, number | null>;
}

const BUILT_IN_ALIASES: Record<string, string[]> = {
  eng: ['English', 'Eng', 'english'],
  kis: ['Kiswahili', 'Kis', 'kiswahili'],
  mat: ['Mathematics', 'Mat', 'Math', 'mathematics', 'Maths'],
  intSci: ['Integrated Science', 'Int Sci', 'Science', 'integrated science'],
  soc: ['Social Studies', 'Soc', 'social studies'],
  agri: ['Agriculture and Nutrition', 'Agri', 'Agriculture', 'agriculture and nutrition'],
  preTech: ['Pre-Technical Studies', 'Pre-Tech', 'PreTech', 'pre-technical studies'],
  arts: ['Creative Arts and Sports', 'Arts', 'Creative Arts', 'creative arts and sports'],
  cre: ['CRE', 'cre'],
  ire: ['IRE', 'ire'],
  kusoma: ['Kusoma', 'Kus', 'kusoma'],
  reading: ['Reading', 'Read', 'reading'],
  env: ['Environmental Activities', 'Env', 'Environmental', 'environmental activities'],
  sciTech: ['Science and Technology', 'Sci & Tech', 'SciTech', 'science and technology'],
};

export const MarksUploadView: React.FC<Props> = ({ selectedGrade }) => {
  const {
    learners,
    exams,
    scores,
    schoolConfig,
    access,
    saveExam,
    setExamStatusAndDeadline,
    submitSubjectMarkList,
    saveExamMarksBatch,
  } = usePortal();

  const [mode, setMode] = useState<'manual' | 'excel'>('manual');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [draftMarks, setDraftMarks] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'pending' | 'saving' | 'saved'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const pendingUpdatesRef = useRef<Map<string, number | null>>(new Map());
  const debounceTimerRef = useRef<number | null>(null);

  // Create New Exam inline form (Admin / delegated Exam Manager only)
  const [showNewExam, setShowNewExam] = useState(false);
  const [newExamName, setNewExamName] = useState('');
  const [newExamTerm, setNewExamTerm] = useState<'Term 1' | 'Term 2' | 'Term 3'>('Term 3');
  const [newExamYear, setNewExamYear] = useState(schoolConfig.academicYear || 2026);
  const [newExamScope, setNewExamScope] = useState<'section' | 'all'>('section');
  const [newClosingDate, setNewClosingDate] = useState(schoolConfig.termClosingDate || '');
  const [newDeadline, setNewDeadline] = useState('');
  const [newOpeningDate] = useState(schoolConfig.nextOpeningDate || '');

  // Bulk Excel upload preview
  const [excelPreview, setExcelPreview] = useState<ParsedRowPreview[]>([]);
  const [excelUnmatched, setExcelUnmatched] = useState<string[]>([]);

  const gradeExams = useMemo(() => {
    const matched = filterExamsForGrade(exams, selectedGrade);
    return matched.length > 0 ? matched : exams;
  }, [exams, selectedGrade]);

  const allGradeSubjects = useMemo(
    () => getSubjectsForGrade(selectedGrade, schoolConfig),
    [selectedGrade, schoolConfig]
  );

  const visibleSubjects = useMemo(
    () => getAllowedSubjectsForGradeAccess(selectedGrade, allGradeSubjects, access),
    [selectedGrade, allGradeSubjects, access]
  );

  const [selectedSubject, setSelectedSubject] = useState<string>(visibleSubjects[0]?.key ?? '');

  useEffect(() => {
    if (visibleSubjects.length === 0) {
      setSelectedSubject((prev) => (prev === '' ? prev : ''));
      return;
    }
    if (!visibleSubjects.some((s) => s.key === selectedSubject)) {
      setSelectedSubject(visibleSubjects[0].key);
    }
  }, [visibleSubjects, selectedSubject]);

  const effectiveExamId = useMemo(() => {
    if (selectedExamId && gradeExams.some((e) => e.id === selectedExamId)) return selectedExamId;
    return gradeExams[0]?.id ?? '';
  }, [selectedExamId, gradeExams]);

  const activeExam = useMemo(
    () => gradeExams.find((e) => e.id === effectiveExamId) ?? null,
    [gradeExams, effectiveExamId]
  );

  const examLockMeta = useMemo(() => getExamStatusLabel(activeExam), [activeExam]);
  const isPublished = activeExam?.status === 'published';
  const lockedForTeachers = useMemo(() => isExamLockedForTeachers(activeExam), [activeExam]);
  const canEditActiveExam =
    !isPublished && (access.isAdmin || access.canManageExams || !lockedForTeachers);

  const gradeLearnersAZ = useMemo(
    () =>
      learners
        .filter((l) => l.grade === selectedGrade && l.status === 'active')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [learners, selectedGrade]
  );

  // Populate draftMarks whenever exam, grade, or subject changes
  useEffect(() => {
    pendingUpdatesRef.current.clear();
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const next: Record<string, string> = {};
    for (const learner of gradeLearnersAZ) {
      if (!selectedSubject) continue;
      const rec = scores.find((s) => s.examId === effectiveExamId && s.learnerId === learner.id);
      const val = getScoreValue(rec, selectedSubject);
      next[learner.id] = val !== null ? String(val) : '';
    }
    setDraftMarks(next);
    setAutoSaveState('idle');
  }, [gradeLearnersAZ, scores, effectiveExamId, selectedSubject]);

  const flushAutoSave = useCallback(async () => {
    if (!effectiveExamId || !selectedSubject || !canEditActiveExam) return;
    if (pendingUpdatesRef.current.size === 0) return;

    const entries = Array.from(pendingUpdatesRef.current.entries()).map(([learnerId, val]) => ({
      learnerId,
      marks: { [selectedSubject]: val } as Record<string, number | null>,
    }));
    pendingUpdatesRef.current.clear();

    setAutoSaveState('saving');
    try {
      await saveExamMarksBatch(effectiveExamId, selectedGrade, entries);
      setAutoSaveState('saved');
      setLastSavedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    } catch {
      setAutoSaveState('idle');
    }
  }, [effectiveExamId, selectedSubject, selectedGrade, canEditActiveExam, saveExamMarksBatch]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const parseInputScore = (raw: string): { valid: boolean; value: number | null } => {
    const trimmed = raw.trim();
    if (trimmed === '') return { valid: true, value: null };
    const n = Number(trimmed);
    if (Number.isNaN(n) || n < 0 || n > 100) {
      return { valid: false, value: null };
    }
    return { valid: true, value: Math.round(n) };
  };

  const handleMarkChange = (learnerId: string, raw: string) => {
    if (!canEditActiveExam) return;
    setDraftMarks((prev) => ({ ...prev, [learnerId]: raw }));

    const parsed = parseInputScore(raw);
    if (!parsed.valid) return;

    pendingUpdatesRef.current.set(learnerId, parsed.value);
    setAutoSaveState('pending');

    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      flushAutoSave();
    }, 600);
  };

  const handleMarkBlur = () => {
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (pendingUpdatesRef.current.size > 0) {
      flushAutoSave();
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExamName.trim() || !(access.isAdmin || access.canManageExams)) return;
    setSaving(true);
    try {
      const maxOrder = exams.reduce((max, ex) => Math.max(max, ex.order), 0);
      const isPrim = isPrimaryGrade(selectedGrade);
      const enabledPrim = getEnabledPrimaryGrades(schoolConfig, learners);
      const primGrades = enabledPrim.length > 0 ? enabledPrim : [...PRIMARY_GRADES_CATALOG];
      const targetGrades =
        newExamScope === 'all'
          ? [...primGrades, ...JUNIOR_GRADES]
          : isPrim
          ? Array.from(new Set([selectedGrade, ...primGrades]))
          : [...JUNIOR_GRADES];
      const section =
        newExamScope === 'all' ? 'all' : isPrim ? 'primary' : 'junior';

      await saveExam(
        {
          id: '',
          name: newExamName.trim(),
          term: newExamTerm,
          year: Number(newExamYear),
          order: maxOrder + 1,
          closingDate: newClosingDate,
          nextOpeningDate: newOpeningDate,
          deadline: newDeadline,
          status: 'open',
          section,
          grades: targetGrades.slice(0, 15),
        },
        true
      );
      setNewExamName('');
      setNewDeadline('');
      setShowNewExam(false);
      setFeedback('New exam created and arranged in exam sequence.');
    } finally {
      setSaving(false);
    }
  };

  const handleReactivateExam = async () => {
    if (!activeExam || !(access.isAdmin || access.canManageExams || access.canPublishExams)) return;
    setSaving(true);
    try {
      await setExamStatusAndDeadline(activeExam.id, { status: 'open', deadline: '' });
      setFeedback(`Reactivated "${activeExam.name}" for marks entry and cleared past deadline lock.`);
    } finally {
      setSaving(false);
    }
  };

  const handleUnpublishExam = async () => {
    if (!activeExam || !(access.isAdmin || access.canPublishExams)) return;
    setSaving(true);
    try {
      await setExamStatusAndDeadline(activeExam.id, { status: 'open' });
      setFeedback(`Unpublished "${activeExam.name}". Results can now be edited again until republished.`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveManualSubject = async () => {
    if (!effectiveExamId || !selectedSubject || !canEditActiveExam) return;
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingUpdatesRef.current.clear();
    setSaving(true);
    setFeedback(null);
    try {
      const updates = gradeLearnersAZ.map((learner) => {
        const parsed = parseInputScore(draftMarks[learner.id] ?? '');
        return {
          learnerId: learner.id,
          marks: { [selectedSubject]: parsed.valid ? parsed.value : null } as Record<string, number | null>,
        };
      });
      await saveExamMarksBatch(effectiveExamId, selectedGrade, updates);
      const subjLabel = visibleSubjects.find((s) => s.key === selectedSubject)?.label ?? selectedSubject;
      setAutoSaveState('saved');
      setLastSavedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
      setFeedback(`Saved ${subjLabel} marks for ${gradeLearnersAZ.length} learners and updated merit & progress.`);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitMarkList = async () => {
    if (!effectiveExamId || !selectedSubject || !canEditActiveExam) return;
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingUpdatesRef.current.clear();
    setSaving(true);
    setFeedback(null);
    try {
      let enteredCount = 0;
      const updates = gradeLearnersAZ.map((learner) => {
        const parsed = parseInputScore(draftMarks[learner.id] ?? '');
        const val = parsed.valid ? parsed.value : null;
        if (val !== null) enteredCount++;
        return {
          learnerId: learner.id,
          marks: { [selectedSubject]: val } as Record<string, number | null>,
        };
      });
      await saveExamMarksBatch(effectiveExamId, selectedGrade, updates);
      await submitSubjectMarkList(effectiveExamId, selectedGrade, selectedSubject, enteredCount);
      const subjLabel = visibleSubjects.find((s) => s.key === selectedSubject)?.label ?? selectedSubject;
      setAutoSaveState('saved');
      setLastSavedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
      setFeedback(
        `Submitted ${subjLabel} mark list (${enteredCount}/${gradeLearnersAZ.length} scores) for ${selectedGrade}. Admin can now analyze & publish.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadTemplate = () => {
    const examObj = gradeExams.find((e) => e.id === effectiveExamId);
    const rows = gradeLearnersAZ.map((learner, idx) => {
      const rec = scores.find((s) => s.examId === effectiveExamId && s.learnerId === learner.id);
      const row: Record<string, string | number> = {
        '#': idx + 1,
        'Learner Name': learner.name,
        Gender: learner.gender,
        Residence: learner.residence,
      };
      for (const sub of visibleSubjects) {
        const v = getScoreValue(rec, sub.key);
        row[sub.label] = v !== null ? v : '';
      }
      return row;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Marks Template');
    const examSlug = (examObj?.name || 'Exam').replace(/\s+/g, '_');
    XLSX.writeFile(wb, `${selectedGrade.replace(/\s+/g, '_')}_${examSlug}_Template_AZ.xlsx`);
  };

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !canEditActiveExam) return;
    setFeedback(null);
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

    const byName = new Map(gradeLearnersAZ.map((l) => [l.name.trim().toLowerCase(), l]));
    const parsed: ParsedRowPreview[] = [];
    const unmatched: string[] = [];

    const parseCell = (v: unknown): number | null => {
      const s = String(v ?? '').trim();
      if (!s || s === '—' || s === '-') return null;
      const n = Number(s);
      if (Number.isNaN(n)) return null;
      return Math.max(0, Math.min(100, Math.round(n)));
    };

    for (const row of jsonRows) {
      const rawName = String(row['Learner Name'] ?? row['Name'] ?? row['name'] ?? '').trim();
      if (!rawName) continue;
      const match = byName.get(rawName.toLowerCase());
      if (!match) {
        unmatched.push(rawName);
        continue;
      }
      const marks: Record<string, number | null> = {};
      for (const sub of visibleSubjects) {
        const candidates = [
          sub.label,
          sub.shortLabel,
          sub.key,
          ...(BUILT_IN_ALIASES[sub.key] ?? []),
        ];
        for (const key of candidates) {
          if (key in row) {
            marks[sub.key] = parseCell(row[key]);
            break;
          }
        }
      }
      parsed.push({ learnerId: match.id, learnerName: match.name, marks });
    }

    setExcelPreview(parsed);
    setExcelUnmatched(unmatched);
    e.target.value = '';
  };

  const handleCommitExcel = async () => {
    if (!effectiveExamId || excelPreview.length === 0 || !canEditActiveExam) return;
    setSaving(true);
    try {
      await saveExamMarksBatch(
        effectiveExamId,
        selectedGrade,
        excelPreview.map((p) => ({ learnerId: p.learnerId, marks: p.marks }))
      );
      setFeedback(`Uploaded marks for ${excelPreview.length} learners and updated class progress.`);
      setExcelPreview([]);
      setExcelUnmatched([]);
    } finally {
      setSaving(false);
    }
  };

  const activeSubjectMeta = visibleSubjects.find((s) => s.key === selectedSubject) ?? visibleSubjects[0];
  const currentSubmission =
    activeExam && activeSubjectMeta
      ? activeExam.submissions?.[`${selectedGrade}::${activeSubjectMeta.key}`]
      : undefined;

  if (visibleSubjects.length === 0) {
    return (
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-10 text-center space-y-2">
        <div className="text-sm font-bold text-white">
          No Subjects Assigned in {selectedGrade}
        </div>
        <p className="text-xs text-slate-300 max-w-md mx-auto">
          You can only enter and manage marks for learning areas assigned to your account. Contact the school administrator to assign subjects in {selectedGrade}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Exam Selection & Status Strip */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white">
              Score Sheet &amp; Bulk Upload — {selectedGrade}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Single alphabetical list (A–Z) · Scores auto-submit as you enter them and immediately update merit lists &amp; learner progress
            </p>
          </div>
          {(access.isAdmin || access.canManageExams) && (
            <button
              type="button"
              onClick={() => setShowNewExam((v) => !v)}
              className="px-3 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New Exam
            </button>
          )}
        </div>

        {showNewExam && (access.isAdmin || access.canManageExams) && (
          <form
            onSubmit={handleCreateExam}
            className="grid grid-cols-1 sm:grid-cols-8 gap-3 pt-4 border-t border-navy-700"
          >
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Exam Name</label>
              <input
                type="text"
                required
                value={newExamName}
                onChange={(e) => setNewExamName(e.target.value)}
                placeholder="e.g. Mid Term 3"
                className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white placeholder-slate-500 rounded-lg focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Term</label>
              <select
                value={newExamTerm}
                onChange={(e) => setNewExamTerm(e.target.value as 'Term 1' | 'Term 2' | 'Term 3')}
                className="w-full px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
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
                value={newExamYear}
                onChange={(e) => setNewExamYear(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg font-mono-num focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Section</label>
              <select
                value={newExamScope}
                onChange={(e) => setNewExamScope(e.target.value as 'section' | 'all')}
                className="w-full px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
              >
                <option value="section">
                  {isPrimaryGrade(selectedGrade) ? 'Primary (1–6)' : 'Junior (7–9)'}
                </option>
                <option value="all">All Grades (1–9)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Deadline</label>
              <input
                type="datetime-local"
                value={newDeadline}
                onChange={(e) => setNewDeadline(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Closing Date</label>
              <input
                type="date"
                value={newClosingDate}
                onChange={(e) => setNewClosingDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-navy-700 bg-navy-950 text-white rounded-lg focus:outline-none focus:border-sky-400"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={saving}
                className="w-full px-3 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50"
              >
                Create Exam
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-navy-700">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium text-slate-300">
              Active Exam:
              <select
                value={effectiveExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="ml-2 px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 font-medium text-white focus:outline-none focus:border-sky-400"
              >
                {gradeExams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} — {ex.term} {ex.year}
                  </option>
                ))}
              </select>
            </label>

            {mode === 'manual' && activeSubjectMeta && (
              <label className="text-xs font-medium text-slate-300">
                Learning Area:
                <select
                  value={activeSubjectMeta.key}
                  onChange={async (e) => {
                    await flushAutoSave();
                    setSelectedSubject(e.target.value);
                  }}
                  className="ml-2 px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 font-semibold text-sky-300 focus:outline-none focus:border-sky-400"
                >
                  {visibleSubjects.map((sub) => (
                    <option key={sub.key} value={sub.key}>
                      {sub.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex items-center p-0.5 bg-navy-950 border border-navy-700 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                mode === 'manual' ? 'bg-navy-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Subject Score Sheet (A–Z)
            </button>
            <button
              type="button"
              onClick={() => setMode('excel')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                mode === 'excel' ? 'bg-navy-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Excel Template &amp; Bulk Upload
            </button>
          </div>
        </div>

        {/* Exam Lock / Deadline & Auto-save Bar */}
        {activeExam && (
          <div
            className={`rounded-lg px-4 py-2.5 border flex flex-wrap items-center justify-between gap-3 text-xs ${
              isPublished
                ? 'bg-rose-950/60 border-rose-700/60 text-rose-200'
                : lockedForTeachers
                ? 'bg-amber-950/60 border-amber-700/60 text-amber-200'
                : 'bg-navy-900 border-navy-700 text-slate-300'
            }`}
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                {isPublished || lockedForTeachers ? (
                  <Lock className={`w-3.5 h-3.5 ${isPublished ? 'text-rose-400' : 'text-amber-400'}`} />
                ) : (
                  <Unlock className="w-3.5 h-3.5 text-sky-400" />
                )}
                Status: {examLockMeta.label}
              </span>
              {activeExam.deadline && (
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <Clock className="w-3.5 h-3.5" />
                  Deadline: {activeExam.deadline.replace('T', ' ')}
                </span>
              )}
              {isPublished ? (
                <span>
                  Exam results are published and locked for everyone. No one can edit marks unless Admin unpublishes this exam.
                </span>
              ) : lockedForTeachers && !canEditActiveExam ? (
                <span>
                  Marks editing is closed. Only the Admin (or delegated exam manager) can reactivate this exam.
                </span>
              ) : lockedForTeachers && canEditActiveExam ? (
                <span>
                  Locked for regular teachers. As Admin/Exam Manager you can reactivate editing if needed.
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-3">
              {isPublished && (access.isAdmin || access.canPublishExams) && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleUnpublishExam}
                  className="px-3 py-1 text-[11px] font-semibold bg-amber-600 text-white rounded-md hover:bg-amber-700 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3" />
                  Unpublish Exam to Edit
                </button>
              )}
              {!isPublished && lockedForTeachers && (access.isAdmin || access.canManageExams || access.canPublishExams) && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleReactivateExam}
                  className="px-3 py-1 text-[11px] font-semibold bg-navy-500 text-white rounded-md hover:bg-navy-600 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3" />
                  Reactivate / Reopen Marks
                </button>
              )}
              {canEditActiveExam && (
                <span className="font-mono-num text-[11px] text-sky-300">
                  {autoSaveState === 'saving'
                    ? 'Auto-saving marks...'
                    : autoSaveState === 'pending'
                    ? 'Saving shortly...'
                    : autoSaveState === 'saved'
                    ? `Auto-saved at ${lastSavedAt}`
                    : 'Auto-save active'}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {feedback && (
        <div className="bg-navy-900 border border-sky-500/40 rounded-xl px-4 py-3 text-xs text-sky-200 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-sky-400" />
          {feedback}
        </div>
      )}

      {mode === 'manual' ? (
        <div className="bg-navy-850 border border-navy-700 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-navy-700 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {visibleSubjects.map((sub) => (
                <button
                  key={sub.key}
                  type="button"
                  onClick={async () => {
                    await flushAutoSave();
                    setSelectedSubject(sub.key);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    activeSubjectMeta?.key === sub.key
                      ? 'bg-navy-500 text-white'
                      : 'bg-navy-900 border border-navy-700 text-slate-300 hover:bg-navy-800 hover:text-white'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentSubmission && (
                <span className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-emerald-950/70 border border-emerald-700/60 text-emerald-300 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Submitted by {currentSubmission.submittedBy} ({currentSubmission.learnersCount} marks ·{' '}
                  {currentSubmission.submittedAt.replace('T', ' ')})
                </span>
              )}

              <button
                type="button"
                disabled={saving || gradeLearnersAZ.length === 0 || !canEditActiveExam}
                onClick={handleSaveManualSubject}
                className="px-3.5 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-100 rounded-lg hover:bg-navy-800 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : `Save ${activeSubjectMeta?.shortLabel ?? 'Subject'}`}
              </button>

              <button
                type="button"
                disabled={saving || gradeLearnersAZ.length === 0 || !canEditActiveExam || isPublished}
                onClick={handleSubmitMarkList}
                className="px-4 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {currentSubmission ? 'Re-submit Mark List' : 'Submit Mark List'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-navy-900 border-b border-navy-700 text-slate-300">
                  <th className="py-2.5 px-4 text-left font-semibold w-12">#</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Learner Name (A–Z)</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Gender</th>
                  <th className="py-2.5 px-4 text-left font-semibold">
                    {activeSubjectMeta?.label ?? 'Subject'} Score (0–100)
                  </th>
                  <th className="py-2.5 px-4 text-left font-semibold">
                    {isPrimaryGrade(selectedGrade) ? 'KPSEA Band & Points' : 'KJSEA Band & Points'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-800">
                {gradeLearnersAZ.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      No active learners in {selectedGrade} yet.
                    </td>
                  </tr>
                ) : (
                  gradeLearnersAZ.map((learner, idx) => {
                    const valStr = draftMarks[learner.id] ?? '';
                    const num = valStr.trim() === '' ? null : Number(valStr);
                    const valid = num !== null && !Number.isNaN(num) && num >= 0 && num <= 100;
                    const gradeBands = getGradingBandsForGrade(selectedGrade, schoolConfig);
                    const band = valid ? resolveBand(num, gradeBands) : null;
                    return (
                      <tr key={learner.id} className="hover:bg-navy-800/50">
                        <td className="py-2 px-4 font-mono-num text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-4 font-medium text-white">{learner.name}</td>
                        <td className="py-2 px-3 text-slate-400">{learner.gender}</td>
                        <td className="py-2 px-4">
                          <input
                            ref={(el) => {
                              inputRefs.current[idx] = el;
                            }}
                            type="number"
                            min={0}
                            max={100}
                            disabled={!canEditActiveExam}
                            value={valStr}
                            onChange={(e) => handleMarkChange(learner.id, e.target.value)}
                            onBlur={handleMarkBlur}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleMarkBlur();
                                const next = inputRefs.current[idx + 1];
                                if (next) {
                                  next.focus();
                                  next.select();
                                }
                              }
                            }}
                            placeholder="—"
                            className="w-24 px-2.5 py-1.5 text-xs font-mono-num border border-navy-700 bg-navy-950 text-white placeholder-slate-500 rounded-md focus:outline-none focus:border-sky-400 disabled:bg-navy-900 disabled:text-slate-500"
                          />
                        </td>
                        <td className="py-2 px-4">
                          {band ? (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold border rounded ${bandBadgeClass(
                                band.code
                              )}`}
                            >
                              {band.code} · {band.points} pts
                            </span>
                          ) : (
                            <span className="text-slate-500">Blank / Not Taken</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-navy-850 border border-navy-700 rounded-xl p-6 space-y-4">
            <h4 className="text-sm font-bold text-white">1. Download Prefilled Excel Template</h4>
            <p className="text-xs text-slate-300 leading-relaxed">
              Download an `.xlsx` spreadsheet prefilled with all {gradeLearnersAZ.length} active learners in{' '}
              {selectedGrade} sorted alphabetically (A–Z) with your {visibleSubjects.length} assigned subject(s).
            </p>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-4 py-2.5 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-100 rounded-lg hover:bg-navy-800 inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4 text-sky-400" />
              Download {selectedGrade} A–Z Template (.xlsx)
            </button>
          </div>

          <div className="bg-navy-850 border border-navy-700 rounded-xl p-6 space-y-4">
            <h4 className="text-sm font-bold text-white">2. Upload Completed Spreadsheet</h4>
            <p className="text-xs text-slate-300 leading-relaxed">
              Upload your completed `.xlsx`, `.xls`, or `.csv` file. You will see a verification preview
              before saving to the cloud database.
            </p>
            {canEditActiveExam ? (
              <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 cursor-pointer">
                <Upload className="w-4 h-4" />
                Choose Excel / CSV File
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelFile}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="text-xs text-amber-300 font-medium">
                Bulk upload is locked because this exam has been published or passed its deadline.
              </div>
            )}
          </div>

          {excelPreview.length > 0 && (
            <div className="lg:col-span-2 bg-navy-850 border border-navy-700 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-white">
                    Upload Preview ({excelPreview.length} matched learners)
                  </h4>
                  {excelUnmatched.length > 0 && (
                    <p className="text-xs text-amber-300 mt-0.5">
                      Unmatched names skipped: {excelUnmatched.join(', ')}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={saving || !canEditActiveExam}
                  onClick={handleCommitExcel}
                  className="px-4 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50"
                >
                  {saving ? 'Committing Marks...' : 'Confirm & Save All Marks'}
                </button>
              </div>
              <div className="overflow-x-auto max-h-80 border border-navy-700 rounded-lg">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-navy-900 border-b border-navy-700 text-slate-300">
                      <th className="py-2 px-3 text-left">Learner</th>
                      {visibleSubjects.map((s) => (
                        <th key={s.key} className="py-2 px-2 text-right">
                          {s.shortLabel}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-navy-800">
                    {excelPreview.map((r) => (
                      <tr key={r.learnerId} className="hover:bg-navy-800/50">
                        <td className="py-1.5 px-3 font-medium text-white">{r.learnerName}</td>
                        {visibleSubjects.map((s) => (
                          <td key={s.key} className="py-1.5 px-2 text-right font-mono-num text-slate-300">
                            {r.marks[s.key] ?? '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
