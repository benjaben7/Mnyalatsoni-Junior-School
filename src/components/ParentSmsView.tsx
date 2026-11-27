import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  Edit2,
  MessageSquare,
  Phone,
  Search,
  Send,
  X,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { ComputedMeritEntry, Exam } from '../types';
import {
  computeMeritList,
  filterExamsForGrade,
  getClassTeacherForGrade,
  getGradingBandsForGrade,
  getSubjectsForGrade,
} from '../utils/grading';

interface Props {
  selectedGrade: string;
}

function normalizeSmsPhone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

function buildSmsHref(phone: string, message: string): string {
  const clean = normalizeSmsPhone(phone);
  return `sms:${clean}?body=${encodeURIComponent(message)}`;
}

export function buildParentResultSms(params: {
  schoolName: string;
  exam: Exam;
  entry: ComputedMeritEntry;
  classSize: number;
  classTeacherName: string;
  useFullSubjectNames?: boolean;
  optionalNote?: string;
}): string {
  const {
    schoolName,
    exam,
    entry,
    classSize,
    classTeacherName,
    useFullSubjectNames = false,
    optionalNote,
  } = params;

  const assessedSubs = entry.subjects.filter((s) => s.score !== null);
  const scoresText =
    assessedSubs.length > 0
      ? assessedSubs
          .map(
            (s) =>
              `${useFullSubjectNames ? s.label : s.shortLabel}: ${s.score}(${s.bandCode})`
          )
          .join(', ')
      : 'No marks recorded';

  const lines: string[] = [
    schoolName.toUpperCase(),
    `${exam.name} (${exam.year}) - ${entry.learner.grade}`,
    `Learner: ${entry.learner.name}`,
    `Assessment No: ${entry.learner.assessmentNo || 'N/A'}`,
    `Scores: ${scoresText}`,
    `Position: #${entry.rank} of ${classSize}`,
    `Total Marks: ${entry.totalMarks}/${entry.maxMarks} | Total Points: ${entry.totalPoints}/${entry.maxPoints} (${entry.overallBand?.code ?? '-'})`,
  ];

  if (optionalNote && optionalNote.trim()) {
    lines.push(optionalNote.trim());
  }

  lines.push(`Class Teacher: ${classTeacherName}`);
  return lines.join('\n');
}

export const ParentSmsView: React.FC<Props> = ({ selectedGrade }) => {
  const { learners, exams, scores, teachers, schoolConfig, updateLearner } = usePortal();

  const gradeLearnersAZ = useMemo(
    () =>
      learners
        .filter((l) => l.grade === selectedGrade && l.status === 'active')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [learners, selectedGrade]
  );

  const gradeExams = useMemo(() => {
    const matched = filterExamsForGrade(exams, selectedGrade);
    return matched.length > 0 ? matched : exams;
  }, [exams, selectedGrade]);

  const gradeSubjects = useMemo(
    () => getSubjectsForGrade(selectedGrade, schoolConfig),
    [selectedGrade, schoolConfig]
  );

  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'hasPhone' | 'missingPhone' | 'assessed'>('all');
  const [useFullSubjectNames, setUseFullSubjectNames] = useState(false);
  const [optionalNote, setOptionalNote] = useState('');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewLearnerId, setPreviewLearnerId] = useState<string | null>(null);

  // Guided SMS Queue state
  const [queueIds, setQueueIds] = useState<string[] | null>(null);
  const [queueIndex, setQueueIndex] = useState(0);

  // Inline parent phone editing
  const [editingPhoneId, setEditingPhoneId] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);

  const effectiveExamId = useMemo(() => {
    if (selectedExamId && gradeExams.some((e) => e.id === selectedExamId)) return selectedExamId;
    const ids = new Set(gradeLearnersAZ.map((l) => l.id));
    const withData = gradeExams.filter((ex) =>
      scores.some((s) => s.examId === ex.id && ids.has(s.learnerId))
    );
    return withData[withData.length - 1]?.id ?? gradeExams[0]?.id ?? '';
  }, [selectedExamId, gradeExams, gradeLearnersAZ, scores]);

  const activeExam = gradeExams.find((e) => e.id === effectiveExamId);

  // Restore sent status from localStorage for this exam
  useEffect(() => {
    if (!effectiveExamId) return;
    try {
      const raw = localStorage.getItem(`mnyalatsoni_sms_sent_${effectiveExamId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSentIds(new Set(parsed.filter((x): x is string => typeof x === 'string')));
          return;
        }
      }
    } catch {
      // Ignore storage access errors
    }
    setSentIds(new Set());
  }, [effectiveExamId]);

  // Clear queue/selection on grade or exam switch
  useEffect(() => {
    setSelectedIds(new Set());
    setQueueIds(null);
    setQueueIndex(0);
  }, [selectedGrade, effectiveExamId]);

  const markLearnerSent = (learnerId: string) => {
    setSentIds((prev) => {
      const next = new Set(prev);
      next.add(learnerId);
      if (effectiveExamId) {
        try {
          localStorage.setItem(
            `mnyalatsoni_sms_sent_${effectiveExamId}`,
            JSON.stringify(Array.from(next))
          );
        } catch {
          // Ignore storage errors
        }
      }
      return next;
    });
  };

  const activeBands = useMemo(
    () => getGradingBandsForGrade(selectedGrade, schoolConfig),
    [selectedGrade, schoolConfig]
  );

  const meritList = useMemo(() => {
    if (!effectiveExamId) return [];
    return computeMeritList(
      gradeLearnersAZ,
      scores,
      effectiveExamId,
      activeBands,
      gradeSubjects
    );
  }, [gradeLearnersAZ, scores, effectiveExamId, activeBands, gradeSubjects]);

  const assessedCount = meritList.filter((m) => m.assessedCount > 0).length || meritList.length;

  const classTeacherName = useMemo(() => {
    const ct = getClassTeacherForGrade(teachers, selectedGrade);
    return ct?.name || 'Class Teacher';
  }, [teachers, selectedGrade]);

  // Sort rows alphabetically A-Z for messaging table
  const meritAZ = useMemo(
    () => [...meritList].sort((a, b) => a.learner.name.localeCompare(b.learner.name)),
    [meritList]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return meritAZ.filter((entry) => {
      const hasPhone = normalizeSmsPhone(entry.learner.parentPhone).length >= 7;
      if (filterMode === 'hasPhone' && !hasPhone) return false;
      if (filterMode === 'missingPhone' && hasPhone) return false;
      if (filterMode === 'assessed' && entry.assessedCount === 0) return false;
      if (q) {
        const hay = `${entry.learner.name} ${entry.learner.assessmentNo || ''} ${
          entry.learner.parentPhone || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [meritAZ, filterMode, search]);

  const readyCount = useMemo(
    () =>
      meritAZ.filter(
        (m) => normalizeSmsPhone(m.learner.parentPhone).length >= 7 && m.assessedCount > 0
      ).length,
    [meritAZ]
  );

  const withPhoneCount = useMemo(
    () => meritAZ.filter((m) => normalizeSmsPhone(m.learner.parentPhone).length >= 7).length,
    [meritAZ]
  );

  const messageByLearnerId = useMemo(() => {
    const map = new Map<string, string>();
    if (!activeExam) return map;
    for (const entry of meritAZ) {
      map.set(
        entry.learner.id,
        buildParentResultSms({
          schoolName: schoolConfig.name,
          exam: activeExam,
          entry,
          classSize: assessedCount,
          classTeacherName,
          useFullSubjectNames,
          optionalNote,
        })
      );
    }
    return map;
  }, [
    activeExam,
    meritAZ,
    schoolConfig.name,
    assessedCount,
    classTeacherName,
    useFullSubjectNames,
    optionalNote,
  ]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAllReady = () => {
    const ids = filteredRows
      .filter((e) => normalizeSmsPhone(e.learner.parentPhone).length >= 7 && e.assessedCount > 0)
      .map((e) => e.learner.id);
    setSelectedIds(new Set(ids));
  };

  const handleCopySms = async (learnerId: string) => {
    const msg = messageByLearnerId.get(learnerId);
    if (!msg) return;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(learnerId);
      setTimeout(() => setCopiedId((cur) => (cur === learnerId ? null : cur)), 1800);
    } catch {
      // Fallback ignored if clipboard denied
    }
  };

  const handleSavePhone = async (learnerId: string) => {
    setSavingPhone(true);
    try {
      await updateLearner(learnerId, { parentPhone: phoneDraft.trim() });
      setEditingPhoneId(null);
    } finally {
      setSavingPhone(false);
    }
  };

  const handleStartQueue = () => {
    const targetList =
      selectedIds.size > 0
        ? filteredRows.filter(
            (e) =>
              selectedIds.has(e.learner.id) &&
              normalizeSmsPhone(e.learner.parentPhone).length >= 7
          )
        : filteredRows.filter(
            (e) => normalizeSmsPhone(e.learner.parentPhone).length >= 7 && e.assessedCount > 0
          );
    if (targetList.length === 0) return;
    setQueueIds(targetList.map((e) => e.learner.id));
    setQueueIndex(0);
  };

  const handleExportCsv = () => {
    if (!activeExam) return;
    const rowsToExport =
      selectedIds.size > 0
        ? meritAZ.filter((e) => selectedIds.has(e.learner.id))
        : filteredRows.filter((e) => normalizeSmsPhone(e.learner.parentPhone).length >= 7);

    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const header = [
      'ParentPhone',
      'LearnerName',
      'AssessmentNo',
      'Grade',
      'Exam',
      'Position',
      'TotalMarks',
      'TotalPoints',
      'Message',
    ].join(',');

    const lines = rowsToExport.map((e) => {
      const msg = messageByLearnerId.get(e.learner.id) ?? '';
      return [
        escapeCsv(normalizeSmsPhone(e.learner.parentPhone) || e.learner.parentPhone || ''),
        escapeCsv(e.learner.name),
        escapeCsv(e.learner.assessmentNo || ''),
        escapeCsv(e.learner.grade),
        escapeCsv(`${activeExam.name} ${activeExam.year}`),
        escapeCsv(`#${e.rank} of ${assessedCount}`),
        escapeCsv(`${e.totalMarks}/${e.maxMarks}`),
        escapeCsv(`${e.totalPoints}/${e.maxPoints}`),
        escapeCsv(msg.replace(/\n/g, ' | ')),
      ].join(',');
    });

    const csv = '\uFEFF' + [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Parent_SMS_${selectedGrade.replace(/\s+/g, '_')}_${activeExam.name.replace(
      /\s+/g,
      '_'
    )}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewEntry = previewLearnerId
    ? meritAZ.find((e) => e.learner.id === previewLearnerId) ?? null
    : meritAZ.find((e) => e.assessedCount > 0) ?? meritAZ[0] ?? null;

  const activeQueueEntry =
    queueIds && queueIds[queueIndex]
      ? meritAZ.find((e) => e.learner.id === queueIds[queueIndex]) ?? null
      : null;

  if (!activeExam || gradeLearnersAZ.length === 0) {
    return (
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-10 text-center text-sm text-slate-400">
        No learners or exams available in {selectedGrade} yet.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Controls & Summary */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium text-slate-300">
              Select Exam:
              <select
                value={effectiveExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="ml-2 px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white"
              >
                {gradeExams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.term} {ex.year})
                  </option>
                ))}
              </select>
            </label>

            <div className="text-xs text-slate-300 bg-navy-900 border border-navy-700 rounded-lg px-3 py-2">
              Class Teacher: <strong className="text-white">{classTeacherName}</strong>
            </div>

            <div className="text-xs text-slate-300 bg-navy-900 border border-navy-700 rounded-lg px-3 py-2 font-mono-num">
              Saved Phones: <strong className="text-sky-300">{withPhoneCount}</strong> /{' '}
              {meritAZ.length} · Sent: <strong className="text-emerald-300">{sentIds.size}</strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleStartQueue}
              disabled={readyCount === 0 && selectedIds.size === 0}
              className="px-3.5 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              {selectedIds.size > 0
                ? `Send Selected via Phone SMS (${selectedIds.size})`
                : `Quick Phone SMS Queue (${readyCount})`}
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export SMS CSV
            </button>
          </div>
        </div>

        {/* Filter & Message Format Options */}
        <div className="pt-3 border-t border-navy-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search learner, assessment no, or phone..."
                className="pl-8 pr-3 py-1.5 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white placeholder:text-slate-500 w-64"
              />
            </div>

            <div className="inline-flex p-0.5 bg-navy-950 rounded-lg border border-navy-700">
              {(
                [
                  { id: 'all', label: `All (${meritAZ.length})` },
                  { id: 'hasPhone', label: `Has Phone (${withPhoneCount})` },
                  { id: 'missingPhone', label: `Missing Phone (${meritAZ.length - withPhoneCount})` },
                  { id: 'assessed', label: 'Assessed Only' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                    filterMode === f.id
                      ? 'bg-navy-500 text-white font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={useFullSubjectNames}
                onChange={(e) => setUseFullSubjectNames(e.target.checked)}
              />
              Full Subject Names in SMS
            </label>

            <input
              type="text"
              value={optionalNote}
              onChange={(e) => setOptionalNote(e.target.value)}
              placeholder="Optional note (e.g. Closing date...)"
              className="px-3 py-1.5 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white placeholder:text-slate-500 w-56"
            />
          </div>
        </div>
      </div>

      {/* Guided Sequential Phone SMS Queue */}
      {queueIds && activeQueueEntry && (
        <div className="bg-navy-900 text-white rounded-xl p-4 border-2 border-sky-500/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
              <MessageSquare className="w-4 h-4" />
              Guided Phone SMS Sender — Recipient {queueIndex + 1} of {queueIds.length}
            </div>
            <button
              type="button"
              onClick={() => setQueueIds(null)}
              className="p-1 text-slate-400 hover:text-white rounded"
              aria-label="Close SMS Queue"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-7 bg-navy-950 border border-navy-700 rounded-lg p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-bold text-white">
                  {activeQueueEntry.learner.name}
                </span>
                <span className="text-xs font-mono-num text-sky-300 inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  {activeQueueEntry.learner.parentPhone}
                </span>
              </div>
              <pre className="text-[11px] text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                {messageByLearnerId.get(activeQueueEntry.learner.id)}
              </pre>
            </div>

            <div className="lg:col-span-5 flex flex-wrap items-center gap-2">
              <a
                href={buildSmsHref(
                  activeQueueEntry.learner.parentPhone,
                  messageByLearnerId.get(activeQueueEntry.learner.id) ?? ''
                )}
                onClick={() => markLearnerSent(activeQueueEntry.learner.id)}
                className="px-4 py-2.5 text-xs font-bold bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center gap-1.5"
              >
                <MessageSquare className="w-4 h-4" />
                Open in Phone SMS App
              </a>

              <button
                type="button"
                onClick={() => {
                  markLearnerSent(activeQueueEntry.learner.id);
                  if (queueIndex + 1 < queueIds.length) {
                    setQueueIndex(queueIndex + 1);
                  } else {
                    setQueueIds(null);
                  }
                }}
                className="px-3.5 py-2.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg inline-flex items-center gap-1"
              >
                {queueIndex + 1 < queueIds.length ? (
                  <>
                    Mark Sent &amp; Next
                    <ChevronRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Finish Queue
                  </>
                )}
              </button>

              {queueIndex + 1 < queueIds.length && (
                <button
                  type="button"
                  onClick={() => setQueueIndex(queueIndex + 1)}
                  className="px-3 py-2.5 text-xs font-medium border border-navy-600 bg-navy-850 text-slate-200 rounded-lg hover:bg-navy-800"
                >
                  Skip
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Split: Learner SMS Table + Live SMS Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 bg-navy-850 border border-navy-700 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-navy-700 flex flex-wrap items-center justify-between gap-2 bg-navy-900">
            <div className="text-xs font-bold text-white">
              {selectedGrade} — {activeExam.name} ({activeExam.year}) Parent SMS List
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAllReady}
                className="px-2.5 py-1 text-[11px] font-medium border border-navy-600 bg-navy-850 text-slate-200 rounded-md hover:bg-navy-800"
              >
                Select All With Phone
              </button>
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
                >
                  Clear ({selectedIds.size})
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-navy-900 text-slate-300 border-b border-navy-700">
                <tr>
                  <th className="px-3 py-2.5 text-left w-8">Sel</th>
                  <th className="px-3 py-2.5 text-left">Learner &amp; Assessment No</th>
                  <th className="px-3 py-2.5 text-left">Parent Phone</th>
                  <th className="px-3 py-2.5 text-left">Result Summary</th>
                  <th className="px-3 py-2.5 text-left">Status</th>
                  <th className="px-3 py-2.5 text-right">SMS Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-800">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No learners match the selected filter.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((entry) => {
                    const cleanPhone = normalizeSmsPhone(entry.learner.parentPhone);
                    const hasPhone = cleanPhone.length >= 7;
                    const smsText = messageByLearnerId.get(entry.learner.id) ?? '';
                    const isSent = sentIds.has(entry.learner.id);
                    const isPreview = previewEntry?.learner.id === entry.learner.id;
                    const isEditingPhone = editingPhoneId === entry.learner.id;

                    return (
                      <tr
                        key={entry.learner.id}
                        className={`hover:bg-navy-800/60 ${isPreview ? 'bg-navy-800/50' : ''}`}
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            disabled={!hasPhone}
                            checked={selectedIds.has(entry.learner.id)}
                            onChange={() => toggleSelect(entry.learner.id)}
                          />
                        </td>

                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => setPreviewLearnerId(entry.learner.id)}
                            className="text-left group"
                          >
                            <div className="font-semibold text-white group-hover:text-sky-300">
                              {entry.learner.name}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono-num">
                              Ass No: {entry.learner.assessmentNo || 'N/A'}
                            </div>
                          </button>
                        </td>

                        <td className="px-3 py-2.5">
                          {isEditingPhone ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="tel"
                                value={phoneDraft}
                                onChange={(e) => setPhoneDraft(e.target.value)}
                                placeholder="e.g. 0712345678"
                                className="px-2 py-1 text-xs border border-sky-500 bg-navy-950 text-white rounded w-28 font-mono-num"
                                autoFocus
                              />
                              <button
                                type="button"
                                disabled={savingPhone}
                                onClick={() => handleSavePhone(entry.learner.id)}
                                className="px-2 py-1 text-[11px] font-semibold bg-navy-500 text-white rounded hover:bg-navy-600"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPhoneId(null)}
                                className="p-1 text-slate-400 hover:text-white"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              {hasPhone ? (
                                <span className="font-mono-num text-slate-200 font-medium">
                                  {entry.learner.parentPhone}
                                </span>
                              ) : (
                                <span className="text-[11px] text-amber-300 bg-amber-950/70 border border-amber-700/60 px-2 py-0.5 rounded">
                                  No phone
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPhoneId(entry.learner.id);
                                  setPhoneDraft(entry.learner.parentPhone || '');
                                }}
                                title="Edit parent phone number"
                                className="p-1 text-slate-400 hover:text-white rounded"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-2.5 font-mono-num">
                          {entry.assessedCount > 0 ? (
                            <div>
                              <span className="font-semibold text-white">
                                {entry.totalMarks}/{entry.maxMarks}
                              </span>{' '}
                              <span className="text-slate-400">
                                · {entry.totalPoints}/{entry.maxPoints} pts
                              </span>
                              <div className="text-[11px] text-sky-300 font-semibold">
                                Pos #{entry.rank} of {assessedCount} (
                                {entry.overallBand?.code ?? '-'})
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500">Not assessed</span>
                          )}
                        </td>

                        <td className="px-3 py-2.5">
                          {isSent ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-700/60 rounded">
                              <CheckCircle2 className="w-3 h-3" />
                              Sent
                            </span>
                          ) : (
                            <span className="inline-block px-2 py-0.5 text-[11px] text-slate-400 bg-navy-900 border border-navy-700 rounded">
                              Pending
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewLearnerId(entry.learner.id)}
                              className="px-2 py-1 text-[11px] font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded hover:bg-navy-800"
                            >
                              Preview
                            </button>

                            <button
                              type="button"
                              onClick={() => handleCopySms(entry.learner.id)}
                              className="px-2 py-1 text-[11px] font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded hover:bg-navy-800 inline-flex items-center gap-1"
                            >
                              {copiedId === entry.learner.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy
                                </>
                              )}
                            </button>

                            {hasPhone ? (
                              <a
                                href={buildSmsHref(entry.learner.parentPhone, smsText)}
                                onClick={() => markLearnerSent(entry.learner.id)}
                                className="px-2.5 py-1 text-[11px] font-semibold bg-navy-500 text-white rounded hover:bg-navy-600 inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <MessageSquare className="w-3 h-3" />
                                Send SMS
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPhoneId(entry.learner.id);
                                  setPhoneDraft('');
                                }}
                                className="px-2.5 py-1 text-[11px] font-medium border border-amber-700/60 bg-amber-950/70 text-amber-300 rounded hover:bg-amber-900/70 whitespace-nowrap"
                              >
                                Add Phone
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live SMS Message Preview Card */}
        <div className="xl:col-span-4 bg-navy-850 border border-navy-700 rounded-xl p-4 space-y-3 xl:sticky xl:top-4">
          <div className="flex items-center justify-between border-b border-navy-700 pb-2.5">
            <div>
              <h3 className="text-xs font-bold text-white uppercase tracking-wide">
                SMS Message Preview
              </h3>
              <p className="text-[11px] text-slate-400">
                Click any learner row to inspect or send
              </p>
            </div>
            <MessageSquare className="w-4 h-4 text-sky-400" />
          </div>

          {previewEntry ? (
            <>
              <div className="text-xs flex items-center justify-between bg-navy-900 border border-navy-700 rounded-lg px-3 py-2">
                <div>
                  <div className="font-bold text-white">{previewEntry.learner.name}</div>
                  <div className="text-[11px] text-slate-400 font-mono-num">
                    To: {previewEntry.learner.parentPhone || 'No phone number saved'}
                  </div>
                </div>
                <span className="text-[11px] font-mono-num text-slate-400">
                  {(messageByLearnerId.get(previewEntry.learner.id) ?? '').length} chars
                </span>
              </div>

              <div className="bg-navy-950 text-slate-100 rounded-xl p-3.5 text-xs font-sans whitespace-pre-wrap leading-relaxed border border-navy-700">
                {messageByLearnerId.get(previewEntry.learner.id)}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {normalizeSmsPhone(previewEntry.learner.parentPhone).length >= 7 ? (
                  <a
                    href={buildSmsHref(
                      previewEntry.learner.parentPhone,
                      messageByLearnerId.get(previewEntry.learner.id) ?? ''
                    )}
                    onClick={() => markLearnerSent(previewEntry.learner.id)}
                    className="flex-1 px-3.5 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send via Phone SMS
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPhoneId(previewEntry.learner.id);
                      setPhoneDraft('');
                    }}
                    className="flex-1 px-3.5 py-2 text-xs font-semibold border border-amber-700/60 bg-amber-950/70 text-amber-300 rounded-lg hover:bg-amber-900/70"
                  >
                    Add Parent Phone First
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleCopySms(previewEntry.learner.id)}
                  className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5"
                >
                  {copiedId === previewEntry.learner.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-400 py-6 text-center">
              Select a learner to preview their parent SMS.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
