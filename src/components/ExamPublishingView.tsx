import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  Unlock,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { getExamStatusLabel, isExamDeadlineReached } from '../utils/authUtils';
import {
  computeMeritList,
  computeSubjectSummaries,
  filterExamsForGrade,
  getAssignedTeacherForSubject,
  getGradingBandsForGrade,
  getSubjectsForGrade,
  resolveBand,
} from '../utils/grading';

interface Props {
  selectedGrade: string;
  onNavigateSection: (tab: 'merit' | 'reports' | 'sms') => void;
}

export const ExamPublishingView: React.FC<Props> = ({ selectedGrade, onNavigateSection }) => {
  const {
    learners,
    exams,
    scores,
    teachers,
    schoolConfig,
    access,
    setExamStatusAndDeadline,
    publishExamResults,
  } = usePortal();

  const gradeExams = useMemo(() => {
    const matched = filterExamsForGrade(exams, selectedGrade);
    return matched.length > 0 ? matched : exams;
  }, [exams, selectedGrade]);

  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const effectiveExamId = useMemo(() => {
    if (selectedExamId && gradeExams.some((e) => e.id === selectedExamId)) return selectedExamId;
    return gradeExams[gradeExams.length - 1]?.id ?? '';
  }, [selectedExamId, gradeExams]);

  const activeExam = useMemo(
    () => gradeExams.find((e) => e.id === effectiveExamId) ?? null,
    [gradeExams, effectiveExamId]
  );

  const [deadlineInput, setDeadlineInput] = useState('');
  const [closingInput, setClosingInput] = useState('');
  const [openingInput, setOpeningInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setDeadlineInput(activeExam?.deadline ?? '');
    setClosingInput(activeExam?.closingDate ?? schoolConfig.termClosingDate ?? '');
    setOpeningInput(activeExam?.nextOpeningDate ?? schoolConfig.nextOpeningDate ?? '');
  }, [activeExam, schoolConfig.termClosingDate, schoolConfig.nextOpeningDate]);

  const gradeLearners = useMemo(
    () => learners.filter((l) => l.grade === selectedGrade && l.status === 'active'),
    [learners, selectedGrade]
  );

  const gradeSubjects = useMemo(
    () => getSubjectsForGrade(selectedGrade, schoolConfig),
    [selectedGrade, schoolConfig]
  );

  const activeBands = useMemo(
    () => getGradingBandsForGrade(selectedGrade, schoolConfig),
    [selectedGrade, schoolConfig]
  );

  const subjectSummaries = useMemo(() => {
    if (!effectiveExamId) return [];
    return computeSubjectSummaries(
      gradeLearners,
      scores,
      effectiveExamId,
      activeBands,
      gradeSubjects
    );
  }, [gradeLearners, scores, effectiveExamId, activeBands, gradeSubjects]);

  const meritList = useMemo(() => {
    if (!effectiveExamId) return [];
    return computeMeritList(
      gradeLearners,
      scores,
      effectiveExamId,
      activeBands,
      gradeSubjects
    );
  }, [gradeLearners, scores, effectiveExamId, activeBands, gradeSubjects]);

  const assessedLearners = useMemo(
    () => meritList.filter((m) => m.assessedCount > 0),
    [meritList]
  );

  const classMean = useMemo(() => {
    if (assessedLearners.length === 0) return 0;
    return Number(
      (assessedLearners.reduce((s, e) => s + e.meanScore, 0) / assessedLearners.length).toFixed(2)
    );
  }, [assessedLearners]);

  const classBand =
    assessedLearners.length > 0 ? resolveBand(classMean, activeBands) : null;

  const canPublishOrManage = access.isAdmin || access.canPublishExams || access.canManageExams;

  if (!canPublishOrManage) {
    return (
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-10 text-center space-y-2">
        <div className="text-sm font-bold text-white">
          Administrator or Delegated Access Required
        </div>
        <p className="text-xs text-slate-300 max-w-md mx-auto">
          Only the school Administrator (or a staff member delegated Exam Publishing rights) can set submission deadlines, publish results, or reopen closed exams.
        </p>
      </div>
    );
  }

  if (!activeExam) {
    return (
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-10 text-center text-sm text-slate-400">
        No examinations configured for {selectedGrade} yet.
      </div>
    );
  }

  const statusMeta = getExamStatusLabel(activeExam);
  const deadlineExpired = isExamDeadlineReached(activeExam);

  const handleSaveDates = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await setExamStatusAndDeadline(activeExam.id, {
        deadline: deadlineInput.trim(),
        closingDate: closingInput.trim(),
        nextOpeningDate: openingInput.trim(),
      });
      setMessage(`Updated submission deadline and term dates for ${activeExam.name}.`);
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await publishExamResults(activeExam.id);
      setMessage(
        `Analyzed and published "${activeExam.name}" (${activeExam.year}). Merit lists, report cards, and parent SMS are ready; teacher mark editing is now locked.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleChangeStatus = async (status: 'open' | 'locked') => {
    setBusy(true);
    setMessage(null);
    try {
      await setExamStatusAndDeadline(activeExam.id, {
        status,
        ...(status === 'open' && deadlineExpired ? { deadline: '' } : {}),
      });
      setMessage(
        status === 'open'
          ? `Unpublished / reopened "${activeExam.name}". Teachers and Admin can now edit results again.`
          : `Locked "${activeExam.name}" from teacher mark edits.`
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Exam Selector & Status Banner */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white">
              Exam Deadlines, Analysis &amp; Publishing — {selectedGrade}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Review teacher upload progress, set marks submission deadlines, publish analyzed results, or reactivate closed exams.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={effectiveExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="px-3 py-2 text-xs font-semibold border border-navy-700 rounded-lg bg-navy-950 text-white"
            >
              {gradeExams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.term} {ex.year})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Status Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-3 border-t border-navy-700">
          <div>
            <div className="text-xs text-slate-400">Publishing State</div>
            <div className="text-sm font-bold text-white mt-1 flex items-center gap-1.5">
              {statusMeta.tone === 'open' ? (
                <Unlock className="w-4 h-4 text-emerald-400" />
              ) : (
                <Lock className="w-4 h-4 text-amber-400" />
              )}
              {statusMeta.label}
            </div>
            {activeExam.publishedAt && activeExam.status === 'published' && (
              <div className="text-[11px] text-slate-400 mt-0.5 font-mono-num">
                By {activeExam.publishedBy || 'Admin'} · {activeExam.publishedAt.replace('T', ' ')}
              </div>
            )}
          </div>

          <div>
            <div className="text-xs text-slate-400">Learners Assessed ({selectedGrade})</div>
            <div className="text-sm font-bold font-mono-num text-white mt-1">
              {assessedLearners.length} / {gradeLearners.length}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {gradeLearners.length > 0
                ? `${Math.round((assessedLearners.length / gradeLearners.length) * 100)}% cohort completion`
                : 'No active learners'}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">Analyzed Class Mean</div>
            <div className="text-sm font-bold font-mono-num text-sky-300 mt-1">
              {assessedLearners.length > 0 ? `${classMean}% (${classBand?.code ?? '—'})` : '—'}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {assessedLearners[0]
                ? `Top: ${assessedLearners[0].learner.name} (${assessedLearners[0].totalMarks}/${assessedLearners[0].maxMarks})`
                : 'Awaiting scores'}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2">
            {activeExam.status !== 'published' ? (
              <button
                type="button"
                disabled={busy}
                onClick={handlePublish}
                className="px-4 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Analyze &amp; Publish
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleChangeStatus('open')}
                className="px-3.5 py-2 text-xs font-semibold bg-amber-600 text-white rounded-lg hover:bg-amber-700 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Unpublish Exam
              </button>
            )}
            {activeExam.status === 'open' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleChangeStatus('locked')}
                className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" />
                Lock Marks
              </button>
            )}
            {activeExam.status === 'locked' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleChangeStatus('open')}
                className="px-3 py-2 text-xs font-medium border border-sky-500/60 bg-navy-900 text-sky-300 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Unlock className="w-3.5 h-3.5" />
                Activate Marks
              </button>
            )}
          </div>
        </div>
        {activeExam.status === 'published' && (
          <div className="px-3.5 py-2.5 rounded-lg bg-rose-950/60 border border-rose-700/60 text-xs text-rose-200 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0 text-rose-400" />
            <span>
              <strong>Results Locked:</strong> This exam is published. Nobody (including Admin) can edit marks unless you click <strong>Unpublish Exam</strong> above.
            </span>
          </div>
        )}
      </div>

      {message && (
        <div className="bg-navy-900 border border-sky-500/40 rounded-xl px-4 py-3 text-xs text-sky-200 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-sky-400" />
          {message}
        </div>
      )}

      {/* Deadline & Term Dates Control + Quick Distribution Links */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveDates}
          className="lg:col-span-5 bg-navy-850 border border-navy-700 rounded-xl p-5 space-y-4"
        >
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-400" />
              Deadline &amp; Exam Dates
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Once the submission deadline passes, mark entry locks automatically for teachers until Admin reactivates.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-medium text-slate-300">Marks Submission Deadline</span>
              <input
                type="datetime-local"
                value={deadlineInput}
                onChange={(e) => setDeadlineInput(e.target.value)}
                className="w-full px-3 py-2 border border-navy-700 bg-navy-950 text-white rounded-lg font-mono-num"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-medium text-slate-300">Closing Date</span>
                <input
                  type="date"
                  value={closingInput}
                  onChange={(e) => setClosingInput(e.target.value)}
                  className="w-full px-3 py-2 border border-navy-700 bg-navy-950 text-white rounded-lg font-mono-num"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-slate-300">Next Opening Date</span>
                <input
                  type="date"
                  value={openingInput}
                  onChange={(e) => setOpeningInput(e.target.value)}
                  className="w-full px-3 py-2 border border-navy-700 bg-navy-950 text-white rounded-lg font-mono-num"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Calendar className="w-3.5 h-3.5" />
              Save Deadline &amp; Dates
            </button>
            {deadlineInput && (
              <button
                type="button"
                onClick={() => setDeadlineInput('')}
                className="px-3 py-2 text-xs border border-navy-600 bg-navy-900 rounded-lg text-slate-200 hover:bg-navy-800"
              >
                Clear Deadline
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-navy-700 space-y-2">
            <div className="text-xs font-semibold text-slate-200">Post-Publication Actions</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigateSection('merit')}
                className="px-3 py-1.5 text-xs font-medium border border-navy-600 bg-navy-900 rounded-lg text-slate-200 hover:bg-navy-800 inline-flex items-center gap-1.5"
              >
                <BarChart3 className="w-3.5 h-3.5 text-sky-400" />
                Merit List (PDF / Excel)
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('reports')}
                className="px-3 py-1.5 text-xs font-medium border border-navy-600 bg-navy-900 rounded-lg text-slate-200 hover:bg-navy-800 inline-flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5 text-sky-400" />
                Report Cards
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('sms')}
                className="px-3 py-1.5 text-xs font-medium border border-navy-600 bg-navy-900 rounded-lg text-slate-200 hover:bg-navy-800 inline-flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                Parent SMS
              </button>
            </div>
          </div>
        </form>

        {/* Subject Submission Readiness Table */}
        <div className="lg:col-span-7 bg-navy-850 border border-navy-700 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-navy-700 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-white">
                Subject Upload Progress — {selectedGrade}
              </h4>
              <p className="text-xs text-slate-400">
                Verify marks entered per learning area before publishing results
              </p>
            </div>
            <span className="text-xs font-mono-num text-slate-300">
              {gradeSubjects.length} subjects
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-navy-900 border-b border-navy-700 text-slate-300">
                  <th className="py-2.5 px-4 text-left font-semibold">Learning Area</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Subject Teacher</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Mark List Status</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Scores</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Mean %</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Level</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-800">
                {subjectSummaries.map((sub) => {
                  const teacher = getAssignedTeacherForSubject(teachers, selectedGrade, sub.key);
                  const subRec = activeExam.submissions?.[`${selectedGrade}::${sub.key}`];
                  return (
                    <tr key={sub.key} className="hover:bg-navy-800/60">
                      <td className="py-2.5 px-4 font-semibold text-slate-100">{sub.label}</td>
                      <td className="py-2.5 px-3 text-slate-300">
                        {teacher?.name ?? <span className="text-slate-500">Unassigned</span>}
                      </td>
                      <td className="py-2.5 px-3">
                        {subRec ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border bg-emerald-950/70 text-emerald-300 border-emerald-700/60">
                            <CheckCircle2 className="w-3 h-3" />
                            Submitted ({subRec.submittedBy})
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 text-[11px] font-medium rounded border bg-navy-900 text-slate-400 border-navy-700">
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-slate-300">
                        {sub.learnersCount}/{gradeLearners.length}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-white">
                        {sub.learnersCount > 0 ? `${sub.meanMark.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-sky-300">
                        {sub.band ? `${sub.band.code}` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
