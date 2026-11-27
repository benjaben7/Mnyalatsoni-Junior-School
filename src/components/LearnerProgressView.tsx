import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus, Search } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { Learner } from '../types';
import { bandBadgeClass, computeLearnerProgress, getGradingBandsForGrade } from '../utils/grading';

interface Props {
  selectedGrade: string;
  onSelectLearner: (learner: Learner) => void;
}

export const LearnerProgressView: React.FC<Props> = ({ selectedGrade, onSelectLearner }) => {
  const { learners, exams, scores, schoolConfig } = usePortal();
  const [search, setSearch] = useState('');
  const [trendFilter, setTrendFilter] = useState<'All' | 'Improved' | 'Declining' | 'Stable'>('All');

  const gradeLearners = useMemo(
    () =>
      learners
        .filter((l) => l.grade === selectedGrade)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [learners, selectedGrade]
  );

  const activeBands = useMemo(
    () => getGradingBandsForGrade(selectedGrade, schoolConfig),
    [selectedGrade, schoolConfig]
  );

  const progressRows = useMemo(() => {
    return gradeLearners.map((learner) => ({
      learner,
      progress: computeLearnerProgress(
        learner,
        learners,
        exams,
        scores,
        activeBands,
        schoolConfig
      ),
    }));
  }, [gradeLearners, learners, exams, scores, activeBands, schoolConfig]);

  const counts = useMemo(() => {
    let improved = 0;
    let declining = 0;
    let stable = 0;
    for (const r of progressRows) {
      if (r.progress.direction === 'Improved') improved++;
      else if (r.progress.direction === 'Declining') declining++;
      else if (r.progress.direction === 'Stable') stable++;
    }
    return { improved, declining, stable };
  }, [progressRows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return progressRows.filter((r) => {
      if (trendFilter !== 'All' && r.progress.direction !== trendFilter) return false;
      if (!q) return true;
      return (
        r.learner.name.toLowerCase().includes(q) ||
        (r.learner.assessmentNo || '').toLowerCase().includes(q)
      );
    });
  }, [progressRows, search, trendFilter]);

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-navy-850 border border-navy-700 rounded-xl p-4">
          <div className="text-xs text-slate-400">Total Learners ({selectedGrade})</div>
          <div className="text-2xl font-bold font-mono-num text-white mt-1">
            {gradeLearners.length}
          </div>
          <div className="text-xs text-slate-400 mt-1">Sorted alphabetically A–Z</div>
        </div>
        <div className="bg-navy-850 border border-navy-700 rounded-xl p-4">
          <div className="text-xs text-slate-400">Improved (Latest vs Prev)</div>
          <div className="text-2xl font-bold font-mono-num text-emerald-400 mt-1">
            {counts.improved}
          </div>
          <div className="text-xs text-emerald-300/80 mt-1">Positive marks or points gain</div>
        </div>
        <div className="bg-navy-850 border border-navy-700 rounded-xl p-4">
          <div className="text-xs text-slate-400">Declining</div>
          <div className="text-2xl font-bold font-mono-num text-rose-400 mt-1">
            {counts.declining}
          </div>
          <div className="text-xs text-rose-300/80 mt-1">Needs targeted follow-up</div>
        </div>
        <div className="bg-navy-850 border border-navy-700 rounded-xl p-4">
          <div className="text-xs text-slate-400">Stable</div>
          <div className="text-2xl font-bold font-mono-num text-sky-300 mt-1">
            {counts.stable}
          </div>
          <div className="text-xs text-slate-400 mt-1">Consistent within ±5 marks</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search learner name..."
            className="pl-8 pr-3 py-2 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white placeholder-slate-500 w-56 focus:outline-none focus:ring-2 focus:ring-sky-400/20 focus:border-sky-400"
          />
        </div>

        <div className="flex items-center p-0.5 bg-navy-950 border border-navy-700 rounded-lg">
          {(['All', 'Improved', 'Declining', 'Stable'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setTrendFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                trendFilter === tab
                  ? 'bg-navy-500 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-navy-700 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">
            Learner Progress Tracker — {selectedGrade}
          </h3>
          <span className="text-xs text-slate-400">
            Click any learner name to open full performance graphs &amp; report card
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-navy-900 border-b border-navy-700 text-slate-300">
                <th className="py-2.5 px-4 text-left font-semibold">#</th>
                <th className="py-2.5 px-4 text-left font-semibold">Learner Name (A–Z)</th>
                <th className="py-2.5 px-3 text-left font-semibold">Gender</th>
                <th className="py-2.5 px-3 text-right font-semibold">Exams Taken</th>
                <th className="py-2.5 px-3 text-right font-semibold">Latest Total</th>
                <th className="py-2.5 px-3 text-right font-semibold">Latest Pts</th>
                <th className="py-2.5 px-3 text-left font-semibold">Level</th>
                <th className="py-2.5 px-4 text-left font-semibold">Progress Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No learners match the selected filter.
                  </td>
                </tr>
              ) : (
                filtered.map(({ learner, progress }, idx) => {
                  const latest = progress.points[progress.points.length - 1];
                  return (
                    <tr key={learner.id} className="hover:bg-navy-800/60 transition-colors">
                      <td className="py-2.5 px-4 font-mono-num text-slate-400">{idx + 1}</td>
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectLearner(learner)}
                          className="font-semibold text-sky-300 hover:text-sky-200 hover:underline text-left"
                        >
                          {learner.name}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">{learner.gender}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-slate-200">
                        {progress.points.length}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-white">
                        {latest ? `${latest.merit.totalMarks}/${latest.merit.maxMarks}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-sky-300">
                        {latest ? `${latest.merit.totalPoints}/${latest.merit.maxPoints}` : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block px-1.5 py-0.5 text-[11px] font-semibold border rounded ${bandBadgeClass(
                            latest?.merit.overallBand?.code ?? ''
                          )}`}
                        >
                          {latest?.merit.overallBand?.code ?? '—'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        {progress.direction === 'Improved' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            Improved (+{progress.marksDelta} marks)
                          </span>
                        ) : progress.direction === 'Declining' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-rose-400">
                            <ArrowDownRight className="w-3.5 h-3.5" />
                            Declining ({progress.marksDelta} marks)
                          </span>
                        ) : progress.direction === 'Stable' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-300">
                            <Minus className="w-3.5 h-3.5" />
                            Stable ({progress.marksDelta >= 0 ? `+${progress.marksDelta}` : progress.marksDelta})
                          </span>
                        ) : (
                          <span className="text-slate-500">Needs 2+ exams</span>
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
