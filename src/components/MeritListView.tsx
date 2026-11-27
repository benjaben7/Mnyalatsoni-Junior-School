import React, { useMemo, useState } from 'react';
import { Download, FileText, Printer, Search } from 'lucide-react';
import * as XLSX from 'xlsx';
import { usePortal } from '../context/PortalContext';
import { Learner } from '../types';
import { getExamStatusLabel } from '../utils/authUtils';
import {
  computeMeritList,
  computeSubjectSummaries,
  filterExamsForGrade,
  getGradingBandsForGrade,
  getMaxBandPoints,
  getSchoolDisplayName,
  getScoreValue,
  getSubjectsForGrade,
  isPrimaryGrade,
  resolveBand,
} from '../utils/grading';
import { exportMeritListPdf } from '../utils/pdfExports';
import { ClassBandDistributionChart } from './PerformanceChart';

interface Props {
  selectedGrade: string;
  onSelectLearner: (learner: Learner) => void;
  onOpenReportCard: (learner: Learner, examId: string) => void;
}

export const MeritListView: React.FC<Props> = ({
  selectedGrade,
  onSelectLearner,
  onOpenReportCard,
}) => {
  const { learners, exams, scores, schoolConfig } = usePortal();
  const [search, setSearch] = useState('');
  const [residenceFilter, setResidenceFilter] = useState<'All' | 'Boarder' | 'Day'>('All');
  const [includeAnalysis, setIncludeAnalysis] = useState<boolean>(false);

  const gradeLearners = useMemo(
    () => learners.filter((l) => l.grade === selectedGrade),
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

  const activeBands = useMemo(
    () => getGradingBandsForGrade(selectedGrade, schoolConfig),
    [selectedGrade, schoolConfig]
  );

  const hasReligionPair =
    gradeSubjects.some((s) => s.key === 'cre') && gradeSubjects.some((s) => s.key === 'ire');
  const effectiveSubjectCount = hasReligionPair
    ? Math.max(1, gradeSubjects.length - 1)
    : Math.max(1, gradeSubjects.length);
  const maxMarks = effectiveSubjectCount * 100;
  const maxPoints = effectiveSubjectCount * getMaxBandPoints(activeBands);

  // Pick default exam that has scores for this grade, preferring latest chronological exam
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const effectiveExamId = useMemo(() => {
    if (selectedExamId && gradeExams.some((e) => e.id === selectedExamId)) {
      return selectedExamId;
    }
    const gradeLearnerIds = new Set(gradeLearners.map((l) => l.id));
    const examsWithScores = gradeExams.filter((ex) =>
      scores.some((s) => s.examId === ex.id && gradeLearnerIds.has(s.learnerId))
    );
    return examsWithScores[examsWithScores.length - 1]?.id ?? gradeExams[0]?.id ?? '';
  }, [selectedExamId, gradeExams, gradeLearners, scores]);

  const currentExam = gradeExams.find((e) => e.id === effectiveExamId);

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

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return meritList.filter((m) => {
      if (residenceFilter !== 'All' && m.learner.residence !== residenceFilter) return false;
      if (!q) return true;
      return (
        m.learner.name.toLowerCase().includes(q) ||
        (m.learner.assessmentNo || '').toLowerCase().includes(q)
      );
    });
  }, [meritList, search, residenceFilter]);

  const assessedEntries = useMemo(() => meritList.filter((m) => m.assessedCount > 0), [meritList]);

  const classMeanScore = useMemo(() => {
    if (assessedEntries.length === 0) return 0;
    const sum = assessedEntries.reduce((acc, e) => acc + e.meanScore, 0);
    return Number((sum / assessedEntries.length).toFixed(2));
  }, [assessedEntries]);

  const bandCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const b of activeBands) counts[b.code] = 0;
    for (const entry of assessedEntries) {
      if (entry.overallBand) {
        counts[entry.overallBand.code] = (counts[entry.overallBand.code] ?? 0) + 1;
      }
    }
    return counts;
  }, [assessedEntries, activeBands]);

  const topLearner = assessedEntries[0];

  const handleExportExcel = () => {
    if (!currentExam) return;
    const rows = filteredList.map((m) => {
      const row: Record<string, string | number> = {
        Rank: m.rank,
        Name: m.learner.name,
        'Assessment No': m.learner.assessmentNo || '',
      };
      for (const sub of gradeSubjects) {
        const val = getScoreValue(m.scoreRecord, sub.key);
        const band = val !== null ? resolveBand(val, activeBands) : null;
        row[sub.shortLabel] = val !== null && band ? `${val} ${band.code}` : val !== null ? val : '';
      }
      row[`Total Marks (/${maxMarks})`] = m.totalMarks;
      row['Overall Performance'] = m.overallBand?.code ?? '';
      row[`Total Points (/${maxPoints})`] = m.totalPoints;
      return row;
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Merit List');

    if (includeAnalysis) {
      const analysisRows = [
        {
          Section: 'Class Summary',
          Metric: 'Learners Assessed',
          Value: `${assessedEntries.length} of ${gradeLearners.length}`,
          Detail: `Class Mean: ${classMeanScore.toFixed(2)}%`,
        },
        {
          Section: 'Class Summary',
          Metric: 'Top Learner',
          Value: topLearner ? topLearner.learner.name : '—',
          Detail: topLearner
            ? `${topLearner.totalMarks}/${maxMarks} marks · ${topLearner.totalPoints}/${maxPoints} pts`
            : '',
        },
        ...subjectSummaries.map((sub) => ({
          Section: 'Subject Analysis',
          Metric: sub.label,
          Value: sub.learnersCount > 0 ? `${sub.meanMark.toFixed(2)}%` : '—',
          Detail: sub.band
            ? `${sub.band.code} (${sub.band.label}) · ${sub.learnersCount} assessed`
            : `${sub.learnersCount} assessed`,
        })),
        ...activeBands.map((b) => ({
          Section: 'Band Distribution',
          Metric: `${b.code} (${b.min}-${b.max})`,
          Value: bandCounts[b.code] ?? 0,
          Detail: b.label,
        })),
      ];
      const analysisWs = XLSX.utils.json_to_sheet(analysisRows);
      XLSX.utils.book_append_sheet(wb, analysisWs, 'Analysis');
    }

    const suffix = includeAnalysis ? 'Merit_List_With_Analysis' : 'Merit_List_Only';
    XLSX.writeFile(
      wb,
      `${selectedGrade.replace(/\s+/g, '_')}_${currentExam.name.replace(/\s+/g, '_')}_${suffix}.xlsx`
    );
  };

  const handleExportPdf = (withAnalysis: boolean) => {
    if (!currentExam) return;
    exportMeritListPdf({
      schoolConfig,
      grade: selectedGrade,
      exam: currentExam,
      gradeSubjects,
      meritList: filteredList,
      subjectSummaries,
      classMeanScore,
      maxMarks,
      maxPoints,
      includeAnalysis: withAnalysis,
    });
  };

  const displaySchoolName = useMemo(
    () => getSchoolDisplayName(selectedGrade, schoolConfig.name),
    [selectedGrade, schoolConfig.name]
  );

  const examStatusMeta = getExamStatusLabel(currentExam);
  const subCount = Math.max(1, gradeSubjects.length);
  const subjectWidthPct = `${(56.3 / subCount).toFixed(2)}%`;

  return (
    <div className="space-y-6">
      {/* Force A4 Landscape printing exclusively while Merit List view is active */}
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 5mm 6mm;
          }
          .merit-print-table {
            table-layout: fixed !important;
            width: 100% !important;
            border-collapse: collapse !important;
          }
          .merit-print-table th,
          .merit-print-table td {
            color: #000000 !important;
            border-color: #000000 !important;
            font-weight: 800 !important;
          }
        }
      `}</style>

      {/* Exam Selector & Toolbar */}
      <div className="no-print bg-navy-850 border border-navy-700 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {gradeExams.map((ex) => {
              const active = ex.id === effectiveExamId;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => setSelectedExamId(ex.id)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-navy-500 text-white'
                      : 'bg-navy-900 border border-navy-700 text-slate-300 hover:bg-navy-800 hover:text-white'
                  }`}
                >
                  {ex.name} ({ex.year})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or assessment no..."
                className="pl-8 pr-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white placeholder-slate-400 w-52 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="flex items-center p-0.5 bg-navy-950 border border-navy-700 rounded-lg">
              {(['All', 'Boarder', 'Day'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setResidenceFilter(mode)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    residenceFilter === mode
                      ? 'bg-navy-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Download & Landscape Print Bar */}
        <div className="pt-2.5 border-t border-navy-700 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-300">Print / Excel Scope:</span>
            <div className="flex items-center p-0.5 bg-navy-950 rounded-lg border border-navy-700">
              <button
                type="button"
                onClick={() => setIncludeAnalysis(false)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  !includeAnalysis
                    ? 'bg-navy-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Merit List Only
              </button>
              <button
                type="button"
                onClick={() => setIncludeAnalysis(true)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  includeAnalysis
                    ? 'bg-navy-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                With Analysis
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportPdf(false)}
              className="px-3 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF (Merit Only)
            </button>

            <button
              type="button"
              onClick={() => handleExportPdf(true)}
              className="px-3 py-2 text-xs font-semibold bg-navy-800 border border-navy-600 text-white rounded-lg hover:bg-navy-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF (+ Analysis)
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-2 text-xs font-semibold border border-navy-600 bg-navy-900 text-slate-100 rounded-lg hover:bg-navy-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 text-xs font-semibold border border-sky-500/60 bg-navy-900 text-sky-200 rounded-lg hover:bg-navy-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4 Landscape ({includeAnalysis ? 'With Analysis' : 'Merit Only'})
            </button>
          </div>
        </div>
      </div>

      {/* Print Header (Strictly Black Bold for A4 Landscape) */}
      <div className="hidden print:block border-b-2 border-black pb-1.5 mb-2 text-black">
        <div className="flex items-baseline justify-between gap-4">
          <div className="text-[16px] font-black text-black uppercase tracking-wide">
            {displaySchoolName}
          </div>
          <div className="text-[11px] font-extrabold text-black">
            Assessed: {assessedEntries.length}/{meritList.length} · Class Mean:{' '}
            {classMeanScore.toFixed(1)}% · Max Marks: {maxMarks} · Max Pts: {maxPoints}
          </div>
        </div>
        <div className="text-[12px] font-black text-black uppercase mt-0.5">
          {selectedGrade} MERIT LIST — {currentExam?.name} ({currentExam?.term} {currentExam?.year})
        </div>
      </div>

      {/* Full Merit List Table (Dark Navy on Screen, Strictly Black Bold on A4 Landscape Print) */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl overflow-hidden print:bg-white print:rounded-none print:border-0">
        <div className="no-print px-5 py-3.5 border-b border-navy-700 bg-navy-900 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              {displaySchoolName}
            </div>
            <h3 className="text-base font-black text-white uppercase tracking-tight">
              {selectedGrade} Merit List — {currentExam?.name ?? 'Exam'} ({currentExam?.term}{' '}
              {currentExam?.year}) · {examStatusMeta.label}
            </h3>
            <p className="text-xs font-medium text-slate-300 mt-0.5">
              Ranked by Total Points (/{maxPoints}) · Click any learner name to view progress
            </p>
          </div>
          <span className="text-xs font-bold text-sky-300 font-mono-num">
            Showing {filteredList.length} of {meritList.length} learners
          </span>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table className="merit-print-table w-full min-w-[1120px] print:min-w-0 border-collapse text-slate-100 print:text-black font-bold">
            <thead>
              <tr className="bg-navy-900 print:bg-slate-100 text-slate-100 print:text-black border-b-2 border-navy-600 print:border-black">
                <th
                  style={{ width: '3.2%' }}
                  className="border border-navy-700 print:border-black py-2.5 px-2 text-center text-[13px] font-black uppercase text-slate-100 print:text-black print:py-1 print:px-0.5 print:text-[10px]"
                >
                  Rank
                </th>
                <th
                  style={{ width: '15.8%' }}
                  className="border border-navy-700 print:border-black py-2.5 px-2.5 text-left text-[13px] font-black uppercase text-slate-100 print:text-black print:py-1 print:px-1 print:text-[10px]"
                >
                  Name
                </th>
                <th
                  style={{ width: '8.1%' }}
                  className="border border-navy-700 print:border-black py-2.5 px-2 text-center text-[13px] font-black uppercase text-slate-100 print:text-black whitespace-nowrap print:py-1 print:px-1 print:text-[9.5px]"
                >
                  Ass. No
                </th>
                {gradeSubjects.map((s) => (
                  <th
                    key={s.key}
                    style={{ width: subjectWidthPct }}
                    title={s.label}
                    className="border border-navy-700 print:border-black py-2 px-1.5 text-center text-[12px] font-black uppercase text-slate-100 print:text-black whitespace-nowrap print:py-1 print:px-0.5 print:text-[9.5px]"
                  >
                    {s.shortLabel}
                  </th>
                ))}
                <th
                  style={{ width: '6.0%' }}
                  className="border border-navy-700 print:border-black py-2 px-1.5 text-center text-[12px] font-black uppercase text-slate-100 print:text-black whitespace-nowrap print:py-1 print:px-0.5 print:text-[9px]"
                >
                  Total
                  <div className="text-[10px] font-extrabold text-slate-300 print:text-black print:text-[8px]">/{maxMarks}</div>
                </th>
                <th
                  style={{ width: '5.3%' }}
                  className="border border-navy-700 print:border-black py-2 px-1.5 text-center text-[12px] font-black uppercase text-slate-100 print:text-black whitespace-nowrap print:py-1 print:px-0.5 print:text-[9px]"
                >
                  Overall
                  <div className="text-[10px] font-extrabold text-slate-300 print:text-black print:text-[8px]">Perf.</div>
                </th>
                <th
                  style={{ width: '5.3%' }}
                  className="border border-navy-700 print:border-black py-2 px-1.5 text-center text-[12px] font-black uppercase text-slate-100 print:text-black whitespace-nowrap print:py-1 print:px-0.5 print:text-[9px]"
                >
                  Points
                  <div className="text-[10px] font-extrabold text-slate-300 print:text-black print:text-[8px]">/{maxPoints}</div>
                </th>
                <th className="no-print border border-navy-700 py-2.5 px-2 text-center text-[12px] font-black uppercase text-slate-100">
                  Report
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredList.length === 0 ? (
                <tr>
                  <td
                    colSpan={gradeSubjects.length + 7}
                    className="border border-navy-700 print:border-black py-10 text-center text-sm font-bold text-slate-300 print:text-black"
                  >
                    No learners match the current filter in {selectedGrade}.
                  </td>
                </tr>
              ) : (
                filteredList.map((entry, idx) => {
                  const rawRec = entry.scoreRecord;
                  return (
                    <tr
                      key={entry.learner.id}
                      className={
                        idx % 2 === 0
                          ? 'bg-navy-850 hover:bg-navy-800/70 print:bg-white'
                          : 'bg-navy-900/60 hover:bg-navy-800/70 print:bg-white'
                      }
                    >
                      <td className="border border-navy-700 print:border-black py-2 px-1.5 text-center font-mono-num text-[14px] font-black text-sky-300 print:text-black print:py-1 print:px-0.5 print:text-[10.5px]">
                        {entry.rank}
                      </td>
                      <td className="border border-navy-700 print:border-black py-2 px-2.5 text-left print:py-1 print:px-1">
                        <button
                          type="button"
                          onClick={() => onSelectLearner(entry.learner)}
                          className="text-left text-[14px] font-black text-white print:text-black uppercase hover:text-sky-300 hover:underline focus-visible:outline-none focus-visible:underline leading-tight print:text-[10px] print:no-underline"
                        >
                          {entry.learner.name}
                        </button>
                      </td>
                      <td className="border border-navy-700 print:border-black py-2 px-1.5 text-center font-mono-num text-[13.5px] font-bold text-slate-300 print:text-black whitespace-nowrap print:py-1 print:px-0.5 print:text-[10px]">
                        {entry.learner.assessmentNo || '—'}
                      </td>
                      {gradeSubjects.map((s) => {
                        const val = getScoreValue(rawRec, s.key);
                        const isScored = val !== null;
                        const band = isScored ? resolveBand(val, activeBands) : null;
                        return (
                          <td
                            key={s.key}
                            className="border border-navy-700 print:border-black py-2 px-1 text-center font-mono-num font-black text-white print:text-black whitespace-nowrap print:py-1 print:px-0.5"
                            title={band ? `${s.label}: ${val} (${band.code})` : undefined}
                          >
                            {isScored ? (
                              <div className="inline-flex items-baseline justify-center gap-1 print:gap-0.5">
                                <span className="text-[14px] font-black text-white print:text-black print:text-[10.5px]">
                                  {val}
                                </span>
                                <span className="text-[11px] font-extrabold text-sky-300 bg-navy-950 border border-navy-600 px-1 py-0.5 rounded leading-none print:text-black print:bg-transparent print:border-0 print:p-0 print:text-[8.5px]">
                                  {band?.code}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[13px] font-black text-slate-500 print:text-black print:text-[10px]">
                                —
                              </span>
                            )}
                          </td>
                        );
                      })}
                      <td className="border border-navy-700 print:border-black py-2 px-2 text-right font-mono-num text-[14px] font-black text-white print:text-black print:py-1 print:px-1 print:text-[10.5px]">
                        {entry.totalMarks}
                      </td>
                      <td className="border border-navy-700 print:border-black py-2 px-1.5 text-center text-[14px] font-black text-sky-300 print:text-black print:py-1 print:px-0.5 print:text-[10.5px]">
                        {entry.overallBand?.code ?? '—'}
                      </td>
                      <td className="border border-navy-700 print:border-black py-2 px-2 text-right font-mono-num text-[14px] font-black text-white print:text-black print:py-1 print:px-1 print:text-[10.5px]">
                        {entry.totalPoints}
                      </td>
                      <td className="no-print border border-navy-700 py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => onOpenReportCard(entry.learner, effectiveExamId)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-sky-300 hover:text-sky-200 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Card
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Analysis Section at Bottom of Merit List */}
      <div className={`space-y-6 ${includeAnalysis ? 'print:mt-4' : 'print:hidden'}`}>
        {/* KPI Summary Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-4 print-break-avoid">
          <div className="bg-navy-850 border border-navy-700 print:bg-white print:border-black rounded-xl print:rounded-none p-4 print:p-2.5">
            <div className="text-xs font-semibold text-slate-400 print:text-black">Learners Assessed</div>
            <div className="text-2xl print:text-lg font-bold font-mono-num text-white print:text-black mt-1">
              {assessedEntries.length}{' '}
              <span className="text-sm print:text-xs font-normal text-slate-400 print:text-black">
                of {gradeLearners.length}
              </span>
            </div>
            <div className="text-xs text-slate-400 print:text-black mt-1">
              {gradeLearners.filter((l) => l.residence === 'Boarder').length} Boarders ·{' '}
              {gradeLearners.filter((l) => l.residence === 'Day').length} Day Scholars
            </div>
          </div>

          <div className="bg-navy-850 border border-navy-700 print:bg-white print:border-black rounded-xl print:rounded-none p-4 print:p-2.5">
            <div className="text-xs font-semibold text-slate-400 print:text-black">Class Mean Score</div>
            <div className="text-2xl print:text-lg font-bold font-mono-num text-sky-300 print:text-black mt-1">
              {classMeanScore.toFixed(2)}%
            </div>
            <div className="text-xs text-slate-300 print:text-black mt-1">
              {assessedEntries.length > 0
                ? `${resolveBand(classMeanScore, activeBands).code} — ${
                    resolveBand(classMeanScore, activeBands).label
                  }`
                : 'No scores recorded'}
            </div>
          </div>

          <div className="bg-navy-850 border border-navy-700 print:bg-white print:border-black rounded-xl print:rounded-none p-4 print:p-2.5">
            <div className="text-xs font-semibold text-slate-400 print:text-black">Top Learner</div>
            <div className="text-base print:text-sm font-bold text-white print:text-black mt-1 truncate">
              {topLearner ? topLearner.learner.name : '—'}
            </div>
            <div className="text-xs font-mono-num text-sky-300 print:text-black mt-1">
              {topLearner
                ? `${topLearner.totalMarks}/${topLearner.maxMarks} marks · ${topLearner.totalPoints}/${topLearner.maxPoints} pts`
                : 'Awaiting scores'}
            </div>
          </div>

          <div className="bg-navy-850 border border-navy-700 print:bg-white print:border-black rounded-xl print:rounded-none p-4 print:p-2.5">
            <div className="text-xs font-semibold text-slate-400 print:text-black">Grading Standard</div>
            <div className="text-base print:text-sm font-bold text-white print:text-black mt-1">
              {isPrimaryGrade(selectedGrade) ? 'KPSEA 2025 4-Band Scale' : 'KJSEA 8-Band Scale'}
            </div>
            <div className="text-xs text-slate-400 print:text-black mt-1">
              {effectiveSubjectCount} Subjects · Max {maxMarks} Marks · Max {maxPoints} Points
            </div>
          </div>
        </div>

        {/* Subject Analysis & Band Distribution */}
        <div className="grid grid-cols-1 lg:grid-cols-12 print:grid-cols-12 gap-6 print-break-avoid">
          <div className="lg:col-span-7 print:col-span-7 bg-navy-850 border border-navy-700 print:bg-white print:border-black rounded-xl print:rounded-none p-5 print:p-3">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white print:text-black">
                Subject Mean Marks Analysis ({selectedGrade})
              </h3>
              {hasReligionPair && (
                <span className="text-xs text-slate-400 print:text-black">CRE / IRE computed separately</span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs print:text-[10.5px] print:font-bold print:text-black">
                <thead>
                  <tr className="border-b border-navy-700 print:border-black text-slate-400 print:text-black">
                    <th className="py-2 pr-3 text-left font-semibold print:font-black">Subject</th>
                    <th className="py-2 px-3 text-right font-semibold print:font-black">Learners</th>
                    <th className="py-2 px-3 text-right font-semibold print:font-black">Mean Mark</th>
                    <th className="py-2 pl-3 text-left font-semibold print:font-black">Performance Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-800 print:divide-black">
                  {subjectSummaries.map((sub) => (
                    <tr key={sub.key} className="hover:bg-navy-800/50">
                      <td className="py-2 pr-3 font-medium text-white print:text-black print:font-bold">
                        {sub.label}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num text-slate-300 print:text-black">
                        {sub.learnersCount}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num font-semibold text-white print:text-black print:font-black">
                        {sub.learnersCount > 0 ? `${sub.meanMark.toFixed(2)}%` : '—'}
                      </td>
                      <td className="py-2 pl-3">
                        {sub.band ? (
                          <span className="text-slate-300 print:text-black">
                            <strong className="text-sky-300 print:text-black">{sub.band.code}</strong> —{' '}
                            {sub.band.label}
                          </span>
                        ) : (
                          <span className="text-slate-500 print:text-black">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 print:col-span-5 bg-navy-850 border border-navy-700 print:bg-white print:border-black rounded-xl print:rounded-none p-5 print:p-3">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white print:text-black">
                Class Band Distribution
              </h3>
              <span className="text-xs text-slate-400 print:text-black font-mono-num">
                {assessedEntries.length} Assessed
              </span>
            </div>
            <ClassBandDistributionChart
              bands={activeBands}
              counts={bandCounts}
              total={assessedEntries.length}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
