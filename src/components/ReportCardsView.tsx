import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer, SlidersHorizontal } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { ComputedMeritEntry, Exam, ReportExamColumn } from '../types';
import {
  computeLearnerProgress,
  computeMeritList,
  computeReportClassStats,
  filterExamsForGrade,
  getGradingBandsForGrade,
  getReportLogoUrl,
  getSubjectsForGrade,
} from '../utils/grading';
import {
  buildStandaloneReportHtml,
  ReportCardSheet,
  resolveLogoForDownload,
} from './ReportCardSheet';

interface Props {
  selectedGrade: string;
  initialLearnerId?: string;
  initialExamId?: string;
}

export const ReportCardsView: React.FC<Props> = ({
  selectedGrade,
  initialLearnerId,
  initialExamId,
}) => {
  const { learners, exams, scores, teachers, schoolConfig, updateSchoolConfig } = usePortal();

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

  const [selectedExamId, setSelectedExamId] = useState<string>(initialExamId || '');
  const [selectedLearnerId, setSelectedLearnerId] = useState<string>(initialLearnerId || '');
  const [printAllMode, setPrintAllMode] = useState(false);

  // Report Card Section Settings: 1, 2, or 3 exams + optional custom column selection
  const [examCount, setExamCount] = useState<1 | 2 | 3>(schoolConfig.reportExamCount ?? 2);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);
  const [columnMode, setColumnMode] = useState<'auto' | 'custom'>('auto');
  const [customColIds, setCustomColIds] = useState<[string, string, string]>(['', '', '']);

  useEffect(() => {
    if (schoolConfig.reportExamCount) {
      setExamCount(schoolConfig.reportExamCount);
    }
  }, [schoolConfig.reportExamCount]);

  useEffect(() => {
    if (initialExamId) setSelectedExamId(initialExamId);
  }, [initialExamId]);

  useEffect(() => {
    if (initialLearnerId) setSelectedLearnerId(initialLearnerId);
  }, [initialLearnerId]);

  const examsWithGradeData = useMemo(() => {
    const ids = new Set(gradeLearnersAZ.map((l) => l.id));
    return gradeExams.filter((ex) =>
      scores.some((s) => s.examId === ex.id && ids.has(s.learnerId))
    );
  }, [gradeExams, gradeLearnersAZ, scores]);

  const effectiveExamId = useMemo(() => {
    if (selectedExamId && gradeExams.some((e) => e.id === selectedExamId)) return selectedExamId;
    return (
      examsWithGradeData[examsWithGradeData.length - 1]?.id ?? gradeExams[0]?.id ?? ''
    );
  }, [selectedExamId, gradeExams, examsWithGradeData]);

  const effectiveLearnerId = useMemo(() => {
    if (selectedLearnerId && gradeLearnersAZ.some((l) => l.id === selectedLearnerId)) {
      return selectedLearnerId;
    }
    return gradeLearnersAZ[0]?.id ?? '';
  }, [selectedLearnerId, gradeLearnersAZ]);

  const exam = gradeExams.find((e) => e.id === effectiveExamId);

  // Auto mode: chronological exams with scores in this grade up to effectiveExamId
  const autoColumnExams: Exam[] = useMemo(() => {
    if (!exam) return [];
    const basePool = examsWithGradeData.some((e) => e.id === exam.id)
      ? examsWithGradeData
      : gradeExams;
    const idx = basePool.findIndex((e) => e.id === exam.id);
    if (idx >= 0) {
      const start = Math.max(0, idx + 1 - examCount);
      return basePool.slice(start, idx + 1);
    }
    return [exam];
  }, [exam, examCount, gradeExams, examsWithGradeData]);

  // Determine the 1, 2, or 3 exams to display as columns on the report card
  const selectedColumnExams: Exam[] = useMemo(() => {
    if (!exam) return [];
    if (columnMode === 'custom') {
      const picked: Exam[] = [];
      for (let i = 0; i < examCount; i++) {
        const id = customColIds[i];
        const found = gradeExams.find((e) => e.id === id);
        if (found && !picked.some((p) => p.id === found.id)) {
          picked.push(found);
        }
      }
      if (picked.length > 0) return picked;
    }
    return autoColumnExams;
  }, [exam, columnMode, examCount, customColIds, gradeExams, autoColumnExams]);

  // Keep custom dropdown defaults synchronized when in auto mode without causing re-render loops
  useEffect(() => {
    if (columnMode === 'auto' && autoColumnExams.length > 0) {
      const padded: [string, string, string] = [
        autoColumnExams[0]?.id ?? '',
        autoColumnExams[1]?.id ?? autoColumnExams[0]?.id ?? '',
        autoColumnExams[2]?.id ??
          autoColumnExams[autoColumnExams.length - 1]?.id ??
          '',
      ];
      setCustomColIds((prev) =>
        prev[0] === padded[0] && prev[1] === padded[1] && prev[2] === padded[2]
          ? prev
          : padded
      );
    }
  }, [columnMode, autoColumnExams]);

  const primaryReportExam =
    selectedColumnExams[selectedColumnExams.length - 1] ?? exam;

  const activeBands = useMemo(
    () => getGradingBandsForGrade(selectedGrade, schoolConfig),
    [selectedGrade, schoolConfig]
  );

  const meritByExamId = useMemo(() => {
    const map = new Map<string, { list: ComputedMeritEntry[]; classSize: number }>();
    for (const colExam of selectedColumnExams) {
      const list = computeMeritList(
        gradeLearnersAZ,
        scores,
        colExam.id,
        activeBands,
        gradeSubjects
      );
      const classSize = list.filter((m) => m.assessedCount > 0).length || list.length;
      map.set(colExam.id, { list, classSize });
    }
    return map;
  }, [selectedColumnExams, gradeLearnersAZ, scores, activeBands, gradeSubjects]);

  const primaryMeritData = primaryReportExam ? meritByExamId.get(primaryReportExam.id) : undefined;
  const meritList = primaryMeritData?.list ?? [];
  const assessedCount = primaryMeritData?.classSize ?? meritList.length;
  const activeEntry = meritList.find((m) => m.learner.id === effectiveLearnerId);

  const buildColumnsForLearner = (learnerId: string): ReportExamColumn[] =>
    selectedColumnExams.map((colExam) => {
      const bundle = meritByExamId.get(colExam.id);
      const found = bundle?.list.find((m) => m.learner.id === learnerId) ?? null;
      return {
        exam: colExam,
        entry: found,
        classSize: bundle?.classSize ?? 0,
      };
    });

  const activeExamColumns = useMemo(
    () => (effectiveLearnerId ? buildColumnsForLearner(effectiveLearnerId) : []),
    [effectiveLearnerId, selectedColumnExams, meritByExamId]
  );

  const activeProgress = useMemo(() => {
    if (!activeEntry) return null;
    return computeLearnerProgress(
      activeEntry.learner,
      learners,
      exams,
      scores,
      activeBands,
      schoolConfig
    );
  }, [activeEntry, learners, exams, scores, activeBands, schoolConfig]);

  const classStats = useMemo(() => {
    if (!primaryReportExam) return undefined;
    return computeReportClassStats(
      learners,
      scores,
      primaryReportExam.id,
      selectedGrade,
      activeBands,
      schoolConfig
    );
  }, [learners, scores, primaryReportExam, selectedGrade, activeBands, schoolConfig]);

  const handleChangeExamCount = async (count: 1 | 2 | 3) => {
    setExamCount(count);
    await updateSchoolConfig({ reportExamCount: count });
  };

  const handleDownloadIndividual = async () => {
    if (!activeEntry || !primaryReportExam || !activeProgress) return;
    const embeddedLogo = await resolveLogoForDownload(
      getReportLogoUrl(activeEntry.learner.grade, schoolConfig)
    );
    const html = buildStandaloneReportHtml(
      schoolConfig,
      primaryReportExam,
      activeEntry,
      assessedCount,
      activeProgress,
      teachers,
      classStats,
      embeddedLogo,
      examCount,
      activeExamColumns
    );
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ReportCard_${activeEntry.learner.name.replace(/\s+/g, '_')}_${primaryReportExam.name.replace(
      /\s+/g,
      '_'
    )}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintSingle = () => {
    setPrintAllMode(false);
    setTimeout(() => window.print(), 120);
  };

  const handlePrintAll = () => {
    setPrintAllMode(true);
    setTimeout(() => window.print(), 180);
  };

  if (!exam || !primaryReportExam || gradeLearnersAZ.length === 0) {
    return (
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-10 text-center text-sm text-slate-400">
        No learners or exams available in {selectedGrade} yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="no-print bg-navy-850 border border-navy-700 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium text-slate-300">
              Current Exam:
              <select
                value={effectiveExamId}
                onChange={(e) => {
                  setSelectedExamId(e.target.value);
                  if (columnMode === 'custom') setColumnMode('auto');
                }}
                className="ml-2 px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
              >
                {gradeExams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.term} {ex.year})
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-medium text-slate-300">
              Learner (A–Z):
              <select
                value={effectiveLearnerId}
                onChange={(e) => {
                  setSelectedLearnerId(e.target.value);
                  setPrintAllMode(false);
                }}
                className="ml-2 px-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white min-w-[200px] focus:outline-none focus:border-sky-400"
              >
                {gradeLearnersAZ.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.gender})
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-1.5 pl-1">
              <span className="text-xs font-medium text-slate-300">Exams on Report:</span>
              <div className="inline-flex p-0.5 bg-navy-950 border border-navy-700 rounded-lg">
                {([1, 2, 3] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => handleChangeExamCount(cnt)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                      examCount === cnt
                        ? 'bg-navy-500 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {cnt} {cnt === 1 ? 'Exam' : 'Exams'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowSettingsPanel((v) => !v)}
              className={`px-2.5 py-1.5 text-xs font-medium border rounded-lg inline-flex items-center gap-1.5 ${
                showSettingsPanel
                  ? 'bg-navy-800 border-sky-400 text-sky-200'
                  : 'border-navy-600 bg-navy-900 text-slate-200 hover:bg-navy-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Report Columns
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadIndividual}
              className="px-3.5 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-100 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download Report Card
            </button>

            <button
              type="button"
              onClick={handlePrintSingle}
              className="px-3.5 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Report Card
            </button>

            <button
              type="button"
              onClick={handlePrintAll}
              className="px-3.5 py-2 text-xs font-medium border border-sky-500/50 text-sky-200 bg-navy-800 rounded-lg hover:bg-navy-700 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Entire Class ({meritList.length})
            </button>
          </div>
        </div>

        {showSettingsPanel && (
          <div className="pt-3 border-t border-navy-700 flex flex-wrap items-center justify-between gap-3 bg-navy-900/80 -mx-4 px-4 -mb-4 pb-3 rounded-b-xl">
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-xs font-semibold text-slate-200">Column Selection:</div>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="reportColMode"
                  checked={columnMode === 'auto'}
                  onChange={() => setColumnMode('auto')}
                />
                Auto (Latest {examCount} up to {exam.name})
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="reportColMode"
                  checked={columnMode === 'custom'}
                  onChange={() => setColumnMode('custom')}
                />
                Choose Specific Exams
              </label>
            </div>

            {columnMode === 'custom' ? (
              <div className="flex flex-wrap items-center gap-2">
                {Array.from({ length: examCount }).map((_, idx) => (
                  <label key={idx} className="text-xs text-slate-300 flex items-center gap-1.5">
                    <span>Exam {idx + 1}:</span>
                    <select
                      value={customColIds[idx] || effectiveExamId}
                      onChange={(e) => {
                        const next: [string, string, string] = [...customColIds] as [
                          string,
                          string,
                          string
                        ];
                        next[idx] = e.target.value;
                        setCustomColIds(next);
                      }}
                      className="px-2.5 py-1.5 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
                    >
                      {gradeExams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name} ({ex.year})
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-slate-400">
                Showing: {selectedColumnExams.map((c) => c.name).join(' → ')}
              </div>
            )}
          </div>
        )}
      </div>

      {printAllMode ? (
        <div className="space-y-8 print:space-y-0">
          {meritList.map((entry) => {
            const prog = computeLearnerProgress(
              entry.learner,
              learners,
              exams,
              scores,
              activeBands,
              schoolConfig
            );
            return (
              <div key={entry.learner.id} className="break-after-page last:break-after-auto">
                <ReportCardSheet
                  schoolConfig={schoolConfig}
                  exam={primaryReportExam}
                  entry={entry}
                  classSize={assessedCount}
                  progress={prog}
                  teachers={teachers}
                  classStats={classStats}
                  examCount={examCount}
                  examColumns={buildColumnsForLearner(entry.learner.id)}
                />
              </div>
            );
          })}
        </div>
      ) : (
        activeEntry &&
        activeProgress && (
          <ReportCardSheet
            schoolConfig={schoolConfig}
            exam={primaryReportExam}
            entry={activeEntry}
            classSize={assessedCount}
            progress={activeProgress}
            teachers={teachers}
            classStats={classStats}
            examCount={examCount}
            examColumns={activeExamColumns}
          />
        )
      )}
    </div>
  );
};
