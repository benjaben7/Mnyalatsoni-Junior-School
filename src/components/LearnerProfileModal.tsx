import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Download, FileText, Minus, Printer, X } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { Learner, SubjectTimeSeries } from '../types';
import {
  bandBadgeClass,
  computeLearnerProgress,
  computeReportClassStats,
  getGradingBandsForGrade,
  getMaxBandPoints,
  getReportLogoUrl,
  getScoreValue,
  getSubjectsForGrade,
} from '../utils/grading';
import {
  LearnerSubjectVsClassChart,
  LearnerTrajectoryChart,
  MultiSubjectTrendChart,
  SubjectComparisonChart,
} from './PerformanceChart';
import {
  buildStandaloneReportHtml,
  ReportCardSheet,
  resolveLogoForDownload,
} from './ReportCardSheet';

interface Props {
  learner: Learner;
  onClose: () => void;
}

export const LearnerProfileModal: React.FC<Props> = ({ learner, onClose }) => {
  const { learners, exams, scores, teachers, schoolConfig } = usePortal();
  const [showReportPreview, setShowReportPreview] = useState(false);
  const [highlightedSubject, setHighlightedSubject] = useState<string | null>(null);

  const learnerBands = useMemo(
    () => getGradingBandsForGrade(learner.grade, schoolConfig),
    [learner.grade, schoolConfig]
  );

  const fallbackSubjectSlots = useMemo(() => {
    const subs = getSubjectsForGrade(learner.grade, schoolConfig);
    const hasReligionPair = subs.some((s) => s.key === 'cre') && subs.some((s) => s.key === 'ire');
    return hasReligionPair ? Math.max(1, subs.length - 1) : Math.max(1, subs.length);
  }, [learner.grade, schoolConfig]);

  const fallbackMaxMarks = fallbackSubjectSlots * 100;
  const fallbackMaxPoints = fallbackSubjectSlots * getMaxBandPoints(learnerBands);

  const progress = useMemo(
    () =>
      computeLearnerProgress(
        learner,
        learners,
        exams,
        scores,
        learnerBands,
        schoolConfig
      ),
    [learner, learners, exams, scores, learnerBands, schoolConfig]
  );

  const [selectedExamId, setSelectedExamId] = useState<string>(() => {
    const last = progress.points[progress.points.length - 1];
    return last?.exam.id ?? exams[0]?.id ?? '';
  });

  const activePoint =
    progress.points.find((p) => p.exam.id === selectedExamId) ??
    progress.points[progress.points.length - 1];

  const activeClassStats = useMemo(() => {
    if (!activePoint) return undefined;
    const targetGrade = activePoint.merit.scoreRecord?.gradeAtExam || learner.grade;
    return computeReportClassStats(
      learners,
      scores,
      activePoint.exam.id,
      targetGrade,
      getGradingBandsForGrade(targetGrade, schoolConfig),
      schoolConfig
    );
  }, [activePoint, learners, scores, learner.grade, schoolConfig]);

  const learnerSubjectSeries: SubjectTimeSeries[] = useMemo(() => {
    if (progress.points.length === 0) return [];
    const latestSubjects = progress.points[progress.points.length - 1].merit.subjects;
    return latestSubjects.map((sub) => ({
      key: sub.key,
      label: sub.label,
      shortLabel: sub.shortLabel,
      points: progress.points.map((pt) => ({
        examId: pt.exam.id,
        examName: pt.exam.name,
        term: pt.exam.term,
        year: pt.exam.year,
        meanMark: getScoreValue(pt.merit.scoreRecord, sub.key),
        learnersCount: 1,
      })),
    }));
  }, [progress.points]);

  const handleDownloadReport = async () => {
    if (!activePoint) return;
    const embeddedLogo = await resolveLogoForDownload(
      getReportLogoUrl(activePoint.merit.learner.grade, schoolConfig)
    );
    const html = buildStandaloneReportHtml(
      schoolConfig,
      activePoint.exam,
      activePoint.merit,
      activePoint.classSize,
      progress,
      teachers,
      activeClassStats,
      embeddedLogo
    );
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ReportCard_${learner.name.replace(/\s+/g, '_')}_${activePoint.exam.name.replace(
      /\s+/g,
      '_'
    )}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    setShowReportPreview(true);
    setTimeout(() => window.print(), 120);
  };

  const trendBadge =
    progress.direction === 'Improved' ? (
      <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
        <ArrowUpRight className="w-4 h-4" />
        Improved (+{progress.marksDelta} marks ·{' '}
        {progress.pointsDelta >= 0 ? `+${progress.pointsDelta}` : progress.pointsDelta} pts)
      </span>
    ) : progress.direction === 'Declining' ? (
      <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
        <ArrowDownRight className="w-4 h-4" />
        Declining ({progress.marksDelta} marks · {progress.pointsDelta} pts)
      </span>
    ) : progress.direction === 'Stable' ? (
      <span className="inline-flex items-center gap-1 text-slate-300 font-semibold">
        <Minus className="w-4 h-4" />
        Stable ({progress.marksDelta >= 0 ? `+${progress.marksDelta}` : progress.marksDelta} marks)
      </span>
    ) : (
      <span className="text-slate-400 font-medium">Single Assessment Recorded</span>
    );

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-start justify-center overflow-y-auto p-3 sm:p-6 print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible">
      <div className="bg-navy-850 border border-navy-700 rounded-xl w-full max-w-5xl my-4 overflow-hidden print:bg-white print:border-0 print:rounded-none print:my-0 print:max-w-none">
        {/* Top Modal Header */}
        <div className="no-print flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-navy-700 bg-navy-900">
          <div>
            <h2 className="text-lg font-bold text-white">{learner.name}</h2>
            <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
              <span className="text-sky-300 font-semibold">{learner.grade}</span>
              <span aria-hidden="true">·</span>
              <span>{learner.residence} Scholar</span>
              <span aria-hidden="true">·</span>
              <span>{learner.gender}</span>
              {learner.assessmentNo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-slate-300">Assess No: {learner.assessmentNo}</span>
                </>
              )}
              {learner.parentPhone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-slate-300">Parent: {learner.parentPhone}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activePoint && (
              <>
                <button
                  type="button"
                  onClick={() => setShowReportPreview((v) => !v)}
                  className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-800 text-slate-100 rounded-lg hover:bg-navy-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-400" />
                  {showReportPreview ? 'Back to Progress Charts' : 'Report Card'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadReport}
                  className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-800 text-slate-100 rounded-lg hover:bg-navy-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-3 py-2 text-xs font-medium bg-navy-500 text-white rounded-lg hover:bg-navy-600 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close learner profile"
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-navy-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {showReportPreview && activePoint ? (
            <div className="space-y-4">
              <div className="no-print flex items-center justify-between gap-3">
                <label className="text-xs font-medium text-slate-300">
                  Select Exam for Report Card:
                  <select
                    value={activePoint.exam.id}
                    onChange={(e) => setSelectedExamId(e.target.value)}
                    className="ml-2 px-3 py-1.5 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
                  >
                    {progress.points.map((p) => (
                      <option key={p.exam.id} value={p.exam.id}>
                        {p.exam.name} ({p.exam.term} {p.exam.year})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <ReportCardSheet
                schoolConfig={schoolConfig}
                exam={activePoint.exam}
                entry={activePoint.merit}
                classSize={activePoint.classSize}
                progress={progress}
                teachers={teachers}
                classStats={activeClassStats}
              />
            </div>
          ) : (
            <>
              {/* Progress Summary Banner */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2 border border-navy-700 rounded-lg p-4 bg-navy-900/70">
                  <div className="text-xs text-slate-400">Overall Academic Trajectory</div>
                  <div className="mt-1 text-sm">{trendBadge}</div>
                  {progress.points.length >= 2 && (
                    <div className="mt-1 text-xs text-slate-400 font-mono-num">
                      Rank Change:{' '}
                      {progress.rankDelta > 0
                        ? `Up ${progress.rankDelta} places`
                        : progress.rankDelta < 0
                        ? `Down ${Math.abs(progress.rankDelta)} places`
                        : 'Unchanged'}{' '}
                      ({progress.points[progress.points.length - 2].exam.name} →{' '}
                      {progress.points[progress.points.length - 1].exam.name})
                    </div>
                  )}
                </div>

                <div className="border border-navy-700 bg-navy-900/70 rounded-lg p-4">
                  <div className="text-xs text-slate-400">Latest Total Marks</div>
                  <div className="mt-1 text-xl font-bold font-mono-num text-white">
                    {activePoint ? activePoint.merit.totalMarks : 0}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      / {activePoint ? activePoint.merit.maxMarks : fallbackMaxMarks}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
                    Mean: {activePoint ? `${activePoint.merit.meanScore.toFixed(2)}%` : '—'}
                  </div>
                </div>

                <div className="border border-navy-700 bg-navy-900/70 rounded-lg p-4">
                  <div className="text-xs text-slate-400">Latest Points &amp; Level</div>
                  <div className="mt-1 text-xl font-bold font-mono-num text-sky-300">
                    {activePoint ? activePoint.merit.totalPoints : 0}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      / {activePoint ? activePoint.merit.maxPoints : fallbackMaxPoints}
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5">
                    {activePoint?.merit.overallBand
                      ? `${activePoint.merit.overallBand.code} · Rank #${activePoint.merit.rank}/${activePoint.classSize}`
                      : 'No active scores'}
                  </div>
                </div>
              </div>

              {/* Trajectory Line Chart */}
              <div className="border border-navy-700 bg-navy-900/40 rounded-lg p-4">
                <LearnerTrajectoryChart points={progress.points} />
              </div>

              {/* Multi-Exam Subject Progress Graph (all exams) */}
              {progress.points.length >= 2 && learnerSubjectSeries.length > 0 && (
                <div className="border border-navy-700 bg-navy-900/40 rounded-lg p-4 space-y-2">
                  <div className="text-xs font-semibold text-white">
                    Subject-by-Subject Progress Across Exams
                  </div>
                  <MultiSubjectTrendChart
                    series={learnerSubjectSeries}
                    highlightedKey={highlightedSubject}
                    onSelectKey={setHighlightedSubject}
                    height={230}
                  />
                </div>
              )}

              {/* Current Exam Learning Area Breakdown vs Class Average + Previous vs Latest Comparison */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {activePoint && activeClassStats && (
                  <div className="border border-navy-700 bg-navy-900/40 rounded-lg p-4">
                    <LearnerSubjectVsClassChart
                      subjects={activePoint.merit.subjects}
                      classAverages={activeClassStats.subjectAverages}
                      examLabel={activePoint.exam.name}
                    />
                  </div>
                )}

                {progress.points.length >= 2 && (
                  <div className="border border-navy-700 bg-navy-900/40 rounded-lg p-4">
                    <SubjectComparisonChart
                      deltas={progress.subjectDeltas}
                      prevLabel={progress.points[progress.points.length - 2].exam.name}
                      latestLabel={progress.points[progress.points.length - 1].exam.name}
                    />
                  </div>
                )}
              </div>

              {/* Exam History Table */}
              <div>
                <h3 className="text-sm font-semibold text-white mb-2">
                  Examination Record Across Terms
                </h3>
                {progress.points.length === 0 ? (
                  <div className="text-xs text-slate-400 border border-dashed border-navy-700 rounded-lg p-6 text-center">
                    No exam marks have been recorded for this learner yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-navy-700 rounded-lg">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-navy-900 text-slate-300 border-b border-navy-700">
                          <th className="py-2.5 px-3 text-left font-semibold">Exam</th>
                          {activePoint?.merit.subjects.map((s) => (
                            <th key={s.key} className="py-2.5 px-2 text-right font-semibold">
                              {s.shortLabel}
                            </th>
                          ))}
                          <th className="py-2.5 px-3 text-right font-semibold">Total</th>
                          <th className="py-2.5 px-3 text-right font-semibold">Pts</th>
                          <th className="py-2.5 px-3 text-left font-semibold">Level</th>
                          <th className="py-2.5 px-3 text-right font-semibold">Rank</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-navy-800">
                        {progress.points.map((pt) => (
                          <tr key={pt.exam.id} className="hover:bg-navy-800/50">
                            <td className="py-2.5 px-3 font-medium text-white whitespace-nowrap">
                              {pt.exam.name}{' '}
                              <span className="text-slate-400 font-normal">
                                ({pt.exam.term} {pt.exam.year})
                              </span>
                            </td>
                            {activePoint?.merit.subjects.map((colSub) => {
                              const found = pt.merit.subjects.find((x) => x.key === colSub.key);
                              return (
                                <td
                                  key={colSub.key}
                                  className="py-2.5 px-2 text-right font-mono-num text-slate-300"
                                >
                                  {found?.score ?? '—'}
                                </td>
                              );
                            })}
                            <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-white">
                              {pt.merit.totalMarks}/{pt.merit.maxMarks}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-sky-300">
                              {pt.merit.totalPoints}/{pt.merit.maxPoints}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-block px-1.5 py-0.5 text-[11px] font-semibold border rounded ${bandBadgeClass(
                                  pt.merit.overallBand?.code ?? ''
                                )}`}
                              >
                                {pt.merit.overallBand?.code ?? '—'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num text-slate-300">
                              #{pt.merit.rank}/{pt.classSize}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
