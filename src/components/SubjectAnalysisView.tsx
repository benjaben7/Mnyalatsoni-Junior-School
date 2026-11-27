import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Award, Minus } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { Learner } from '../types';
import { getAllowedSubjectsForGradeAccess } from '../utils/authUtils';
import {
  bandBadgeClass,
  computeSubjectAnalysis,
  filterExamsForGrade,
  getAssignedTeacherForSubject,
  getGradingBandsForGrade,
  getSubjectsForGrade,
} from '../utils/grading';
import { MultiSubjectTrendChart } from './PerformanceChart';

interface Props {
  selectedGrade: string;
  onSelectLearner: (learner: Learner) => void;
}

export const SubjectAnalysisView: React.FC<Props> = ({ selectedGrade, onSelectLearner }) => {
  const { learners, exams, scores, teachers, schoolConfig, access } = usePortal();
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [highlightedSubject, setHighlightedSubject] = useState<string | null>(null);

  const gradeExams = useMemo(() => {
    const matched = filterExamsForGrade(exams, selectedGrade);
    return matched.length > 0 ? matched : exams;
  }, [exams, selectedGrade]);

  const effectiveExamId = useMemo(() => {
    if (selectedExamId && gradeExams.some((e) => e.id === selectedExamId)) {
      return selectedExamId;
    }
    const gradeLearnerIds = new Set(learners.filter((l) => l.grade === selectedGrade).map((l) => l.id));
    const withScores = gradeExams.filter((ex) =>
      scores.some((s) => s.examId === ex.id && gradeLearnerIds.has(s.learnerId))
    );
    return withScores[withScores.length - 1]?.id ?? gradeExams[0]?.id ?? '';
  }, [selectedExamId, gradeExams, learners, selectedGrade, scores]);

  const currentExam = gradeExams.find((e) => e.id === effectiveExamId);

  const allowedSubjectKeys = useMemo(() => {
    const allSubs = getSubjectsForGrade(selectedGrade, schoolConfig);
    const allowed = getAllowedSubjectsForGradeAccess(selectedGrade, allSubs, access);
    return new Set(allowed.map((s) => s.key));
  }, [selectedGrade, schoolConfig, access]);

  const isSubjectRestricted =
    !access.isAdmin && !access.canManageAllLearners && access.assignedClassGrade !== selectedGrade;

  const activeBands = useMemo(
    () => getGradingBandsForGrade(selectedGrade, schoolConfig),
    [selectedGrade, schoolConfig]
  );

  const rawAnalysis = useMemo(() => {
    if (!effectiveExamId) {
      return {
        gradeSubjects: [],
        relevantExams: [],
        rankedSubjects: [],
        timeSeries: [],
        previousExam: null,
      };
    }
    return computeSubjectAnalysis(
      learners,
      gradeExams,
      scores,
      selectedGrade,
      effectiveExamId,
      activeBands,
      schoolConfig
    );
  }, [learners, gradeExams, scores, selectedGrade, effectiveExamId, activeBands, schoolConfig]);

  const analysis = useMemo(() => {
    if (!isSubjectRestricted) return rawAnalysis;
    return {
      ...rawAnalysis,
      gradeSubjects: rawAnalysis.gradeSubjects.filter((s) => allowedSubjectKeys.has(s.key)),
      rankedSubjects: rawAnalysis.rankedSubjects.filter((s) => allowedSubjectKeys.has(s.key)),
      timeSeries: rawAnalysis.timeSeries.filter((s) => allowedSubjectKeys.has(s.key)),
    };
  }, [rawAnalysis, isSubjectRestricted, allowedSubjectKeys]);

  const assessedSubjects = analysis.rankedSubjects.filter((s) => s.learnersCount > 0);
  const topSubject = assessedSubjects[0] ?? null;
  const mostImprovedSubject =
    assessedSubjects
      .filter((s) => s.meanDelta !== null)
      .sort((a, b) => (b.meanDelta ?? -999) - (a.meanDelta ?? -999))[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Exam Filter Bar */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white">
            Subject Performance &amp; Ranking — {selectedGrade}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Track subject progress over time, mean improvement or decline, and best learners per subject
          </p>
        </div>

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
                    : 'bg-navy-900 text-slate-300 border border-navy-700 hover:bg-navy-800 hover:text-white'
                }`}
              >
                {ex.name} ({ex.year})
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-navy-850 border border-navy-700 rounded-xl p-4">
          <div className="text-xs text-slate-400">Top Ranked Subject ({currentExam?.name ?? 'Exam'})</div>
          <div className="text-base font-bold text-white mt-1 truncate">
            {topSubject ? topSubject.label : '—'}
          </div>
          <div className="text-xs font-mono-num text-sky-300 mt-1">
            {topSubject
              ? `Mean ${topSubject.meanMark.toFixed(2)}% · ${topSubject.band?.code ?? ''}`
              : 'No scores recorded'}
          </div>
        </div>

        <div className="bg-navy-850 border border-navy-700 rounded-xl p-4">
          <div className="text-xs text-slate-400">
            Most Improved Subject {analysis.previousExam ? `vs ${analysis.previousExam.name}` : ''}
          </div>
          <div className="text-base font-bold text-white mt-1 truncate">
            {mostImprovedSubject ? mostImprovedSubject.label : '—'}
          </div>
          <div className="text-xs font-mono-num mt-1">
            {mostImprovedSubject && mostImprovedSubject.meanDelta !== null ? (
              <span className={mostImprovedSubject.meanDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                {mostImprovedSubject.meanDelta >= 0 ? '+' : ''}
                {mostImprovedSubject.meanDelta.toFixed(2)}% mean change
              </span>
            ) : (
              <span className="text-slate-400">Needs 2+ exams for comparison</span>
            )}
          </div>
        </div>

        <div className="bg-navy-850 border border-navy-700 rounded-xl p-4">
          <div className="text-xs text-slate-400">Configured Learning Areas</div>
          <div className="text-2xl font-bold font-mono-num text-white mt-1">
            {analysis.gradeSubjects.length}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {assessedSubjects.length} assessed in {currentExam?.name ?? 'selected exam'}
          </div>
        </div>
      </div>

      {/* Multi-Exam Subject Progress Over Time Chart */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white">
              Subject Mean Score Progress Over Time ({selectedGrade})
            </h4>
            <p className="text-xs text-slate-400">
              Click any subject button to isolate its trend line across exams
            </p>
          </div>
        </div>
        <MultiSubjectTrendChart
          series={analysis.timeSeries}
          highlightedKey={highlightedSubject}
          onSelectKey={setHighlightedSubject}
        />
      </div>

      {/* Subject Ranking & Best Learner Table */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-navy-700 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white">
              Subject Ranking &amp; Best Learner — {selectedGrade} ({currentExam?.name ?? 'Exam'})
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Ranked from highest subject mean (%) to lowest · Click any best learner name to inspect full progress charts
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-navy-900 border-b border-navy-700 text-slate-200">
                <th className="py-2.5 px-3 text-left font-semibold w-12">Rank</th>
                <th className="py-2.5 px-3 text-left font-semibold">Learning Area</th>
                <th className="py-2.5 px-3 text-left font-semibold">Subject Teacher</th>
                <th className="py-2.5 px-3 text-right font-semibold">Learners</th>
                <th className="py-2.5 px-3 text-right font-semibold">Mean Mark</th>
                <th className="py-2.5 px-3 text-right font-semibold">Prev Mean</th>
                <th className="py-2.5 px-3 text-left font-semibold">Progress</th>
                <th className="py-2.5 px-3 text-left font-semibold">Level</th>
                <th className="py-2.5 px-4 text-left font-semibold">Best Learner (Top Score)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-800">
              {analysis.rankedSubjects.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    No subject data available for {selectedGrade} yet.
                  </td>
                </tr>
              ) : (
                analysis.rankedSubjects.map((sub, idx) => {
                  const assignedTeacher = getAssignedTeacherForSubject(teachers, selectedGrade, sub.key);
                  return (
                    <tr
                      key={sub.key}
                      className={idx % 2 === 0 ? 'bg-navy-850 hover:bg-navy-800/70' : 'bg-navy-900/50 hover:bg-navy-800/70'}
                    >
                      <td className="py-2.5 px-3 font-mono-num font-bold text-sky-300">
                        {sub.rank > 0 ? `#${sub.rank}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-white">{sub.label}</td>
                      <td className="py-2.5 px-3 text-slate-300">
                        {assignedTeacher ? assignedTeacher.name : <span className="text-slate-500">Unassigned</span>}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-slate-300">
                        {sub.learnersCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-white">
                        {sub.learnersCount > 0 ? `${sub.meanMark.toFixed(2)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-slate-400">
                        {sub.prevMeanMark !== null ? `${sub.prevMeanMark.toFixed(2)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        {sub.trend === 'Improved' && sub.meanDelta !== null ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-400 font-mono-num">
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            +{sub.meanDelta.toFixed(2)}% Improved
                          </span>
                        ) : sub.trend === 'Declining' && sub.meanDelta !== null ? (
                          <span className="inline-flex items-center gap-1 font-medium text-rose-400 font-mono-num">
                            <ArrowDownRight className="w-3.5 h-3.5" />
                            {sub.meanDelta.toFixed(2)}% Declining
                          </span>
                        ) : sub.trend === 'Stable' && sub.meanDelta !== null ? (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-300 font-mono-num">
                            <Minus className="w-3.5 h-3.5" />
                            Stable ({sub.meanDelta >= 0 ? `+${sub.meanDelta.toFixed(2)}` : sub.meanDelta.toFixed(2)}%)
                          </span>
                        ) : (
                          <span className="text-slate-500">First exam</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {sub.band ? (
                          <span
                            className={`inline-block px-1.5 py-0.5 text-[11px] font-semibold border rounded ${bandBadgeClass(
                              sub.band.code
                            )}`}
                          >
                            {sub.band.code}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        {sub.bestLearners.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            {sub.bestLearners.slice(0, 2).map((b, bIdx) => (
                              <span key={b.learner.id}>
                                <button
                                  type="button"
                                  onClick={() => onSelectLearner(b.learner)}
                                  className="font-semibold text-sky-300 hover:text-sky-200 hover:underline text-left"
                                >
                                  {b.learner.name}
                                </button>
                                <span className="font-mono-num text-slate-200 ml-1 font-semibold">
                                  ({b.score}%)
                                </span>
                                {bIdx < Math.min(sub.bestLearners.length, 2) - 1 ? ', ' : ''}
                              </span>
                            ))}
                            {sub.bestLearners.length > 2 && (
                              <span className="text-[11px] text-slate-400">
                                +{sub.bestLearners.length - 2} tied
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500">—</span>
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
    </div>
  );
};
