import React, { useState } from 'react';
import { GradingBand, LearnerExamTrendPoint, SubjectTimeSeries } from '../types';

interface TrajectoryProps {
  points: LearnerExamTrendPoint[];
  height?: number;
}

export const LearnerTrajectoryChart: React.FC<TrajectoryProps> = ({ points, height = 240 }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 border border-dashed border-navy-700 rounded-lg text-sm text-slate-400">
        No exam scores recorded yet for trajectory analysis.
      </div>
    );
  }

  const width = 640;
  const padL = 46;
  const padR = 24;
  const padT = 22;
  const padB = 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const scaleMax = Math.max(...points.map((p) => p.merit.maxMarks || 900), 100);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => Math.round(scaleMax * frac));
  const getX = (idx: number) =>
    points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
  const getY = (marks: number) =>
    padT + plotH - (Math.min(scaleMax, Math.max(0, marks)) / scaleMax) * plotH;

  const polylinePts = points.map((p, i) => `${getX(i)},${getY(p.merit.totalMarks)}`).join(' ');
  const areaPath =
    points.length > 1
      ? `M ${getX(0)},${padT + plotH} ` +
        points.map((p, i) => `L ${getX(i)},${getY(p.merit.totalMarks)}`).join(' ') +
        ` L ${getX(points.length - 1)},${padT + plotH} Z`
      : '';

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-slate-300">
        <span>Total Marks Trajectory (out of {activePoint?.merit.maxMarks ?? scaleMax})</span>
        {activePoint && (
          <span className="font-mono-num text-sky-200 font-medium">
            {activePoint.exam.name} ({activePoint.exam.year}) · {activePoint.merit.totalMarks}/
            {activePoint.merit.maxMarks} · {activePoint.merit.totalPoints}/{activePoint.merit.maxPoints} pts ·
            Rank #{activePoint.merit.rank}/{activePoint.classSize}
          </span>
        )}
      </div>
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[440px] h-auto select-none">
          <defs>
            <linearGradient id="scoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {yTicks.map((t) => {
            const y = getY(t);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1E3A5F" strokeDasharray="3 3" />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono-num"
                >
                  {t}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#scoreAreaGrad)" />}

          {points.length > 1 && (
            <polyline
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polylinePts}
            />
          )}

          {points.map((p, idx) => {
            const cx = getX(idx);
            const cy = getY(p.merit.totalMarks);
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={p.exam.id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <circle cx={cx} cy={cy} r={isHovered ? 7 : 5} fill="#38BDF8" stroke="#0B1C36" strokeWidth="2" />
                <text
                  x={cx}
                  y={cy - 11}
                  textAnchor="middle"
                  className="fill-slate-100 text-[11px] font-semibold font-mono-num"
                >
                  {p.merit.totalMarks}
                </text>
                <text
                  x={cx}
                  y={height - 20}
                  textAnchor="middle"
                  className="fill-slate-300 text-[10px] font-medium"
                >
                  {p.exam.name.length > 14 ? `${p.exam.name.slice(0, 13)}…` : p.exam.name}
                </text>
                <text
                  x={cx}
                  y={height - 7}
                  textAnchor="middle"
                  className="fill-slate-400 text-[9px] font-mono-num"
                >
                  {p.exam.term} · {p.merit.overallBand?.code ?? '—'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

interface LearnerSubjectVsClassProps {
  subjects: { key: string; label: string; shortLabel: string; score: number | null; bandCode: string }[];
  classAverages: Record<string, number>;
  examLabel: string;
}

export const LearnerSubjectVsClassChart: React.FC<LearnerSubjectVsClassProps> = ({
  subjects,
  classAverages,
  examLabel,
}) => {
  if (subjects.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pb-1 border-b border-navy-700/70">
        <span className="font-semibold text-slate-100">Learning Area Scores vs Class Mean ({examLabel})</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-400 inline-block" />
            Learner
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-2.5 h-2.5 rounded-xs bg-navy-600 inline-block" />
            Class Average
          </span>
        </div>
      </div>

      {subjects.map((sub) => {
        const lVal = sub.score ?? 0;
        const cVal = classAverages[sub.key] ?? 0;
        return (
          <div key={sub.key} className="grid grid-cols-12 items-center gap-2 text-xs">
            <div className="col-span-4 sm:col-span-3 truncate font-medium text-slate-200" title={sub.label}>
              {sub.label}
            </div>
            <div className="col-span-6 sm:col-span-7 space-y-1">
              <div className="h-2 bg-navy-950 rounded-xs overflow-hidden">
                <div className="h-full bg-sky-400" style={{ width: `${Math.min(100, lVal)}%` }} />
              </div>
              <div className="h-1.5 bg-navy-950 rounded-xs overflow-hidden">
                <div className="h-full bg-navy-600" style={{ width: `${Math.min(100, cVal)}%` }} />
              </div>
            </div>
            <div className="col-span-2 text-right font-mono-num">
              <span className="font-semibold text-slate-100">{sub.score !== null ? `${sub.score}%` : '—'}</span>
              <span className="text-[10px] text-slate-400 ml-1">
                {sub.score !== null ? sub.bandCode : ''}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

interface SubjectDeltaProps {
  deltas: {
    key: string;
    label: string;
    previous: number | null;
    latest: number | null;
    delta: number | null;
  }[];
  prevLabel: string;
  latestLabel: string;
}

export const SubjectComparisonChart: React.FC<SubjectDeltaProps> = ({
  deltas,
  prevLabel,
  latestLabel,
}) => {
  if (deltas.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs text-slate-400 pb-1 border-b border-navy-700/70">
        <span className="font-semibold text-slate-100">Subject Comparison (Previous vs Latest Exam)</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-2.5 h-2.5 rounded-xs bg-navy-600 inline-block" />
            {prevLabel}
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-400 inline-block" />
            {latestLabel}
          </span>
        </div>
      </div>

      {deltas.map((row) => {
        const prevW = row.previous !== null ? Math.max(2, row.previous) : 0;
        const latestW = row.latest !== null ? Math.max(2, row.latest) : 0;
        return (
          <div key={row.key} className="grid grid-cols-12 items-center gap-2 text-xs">
            <div className="col-span-4 sm:col-span-3 truncate font-medium text-slate-200" title={row.label}>
              {row.label}
            </div>
            <div className="col-span-6 sm:col-span-7 space-y-1">
              <div className="h-2 bg-navy-950 rounded-xs overflow-hidden">
                <div className="h-full bg-navy-600" style={{ width: `${prevW}%` }} />
              </div>
              <div className="h-2 bg-navy-950 rounded-xs overflow-hidden">
                <div className="h-full bg-sky-400" style={{ width: `${latestW}%` }} />
              </div>
            </div>
            <div className="col-span-2 text-right font-mono-num">
              <span className="text-slate-100 font-semibold">{row.latest ?? '—'}</span>
              {row.delta !== null && (
                <span
                  className={`ml-1 text-[11px] ${
                    row.delta > 0 ? 'text-emerald-400' : row.delta < 0 ? 'text-rose-400' : 'text-slate-400'
                  }`}
                >
                  ({row.delta > 0 ? `+${row.delta}` : row.delta})
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const SERIES_COLORS = [
  '#38BDF8',
  '#60A5FA',
  '#F59E0B',
  '#FB7185',
  '#818CF8',
  '#2DD4BF',
  '#FB923C',
  '#34D399',
  '#A78BFA',
  '#F472B6',
  '#94A3B8',
];

export const MultiSubjectTrendChart: React.FC<{
  series: SubjectTimeSeries[];
  highlightedKey: string | null;
  onSelectKey?: (key: string | null) => void;
  height?: number;
}> = ({ series, highlightedKey, onSelectKey, height = 270 }) => {
  const examsMeta = series[0]?.points ?? [];
  if (examsMeta.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 border border-dashed border-navy-700 rounded-lg text-xs text-slate-400">
        No multi-exam subject trend data recorded yet for this grade.
      </div>
    );
  }

  const width = 740;
  const padL = 42;
  const padR = 24;
  const padT = 18;
  const padB = 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const n = examsMeta.length;

  const getX = (idx: number) => (n === 1 ? padL + plotW / 2 : padL + (idx / (n - 1)) * plotW);
  const getY = (val: number) => padT + plotH - (Math.min(100, Math.max(0, val)) / 100) * plotH;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelectKey?.(null)}
          className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors ${
            highlightedKey === null
              ? 'bg-sky-500 text-navy-950 border-sky-400 font-semibold'
              : 'bg-navy-900 text-slate-300 border-navy-700 hover:bg-navy-800'
          }`}
        >
          All Subjects
        </button>
        {series.map((s, idx) => {
          const color = SERIES_COLORS[idx % SERIES_COLORS.length];
          const active = highlightedKey === s.key;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => onSelectKey?.(active ? null : s.key)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded border inline-flex items-center gap-1.5 transition-colors ${
                active
                  ? 'bg-sky-500 text-navy-950 border-sky-400 font-semibold'
                  : 'bg-navy-900 text-slate-200 border-navy-700 hover:bg-navy-800'
              }`}
            >
              <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: color }} />
              {s.shortLabel}
            </button>
          );
        })}
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[500px] h-auto select-none">
          {[0, 20, 40, 60, 80, 100].map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke={tick === 0 ? '#3B649F' : '#1E3A5F'}
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono-num"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {series.map((s, sIdx) => {
            const color = SERIES_COLORS[sIdx % SERIES_COLORS.length];
            const isDimmed = highlightedKey !== null && highlightedKey !== s.key;
            const validPts = s.points
              .map((pt, i) => (pt.meanMark !== null ? { x: getX(i), y: getY(pt.meanMark), val: pt.meanMark } : null))
              .filter((p): p is { x: number; y: number; val: number } => p !== null);

            if (validPts.length === 0) return null;

            return (
              <g key={s.key} opacity={isDimmed ? 0.14 : 1}>
                {validPts.length > 1 && (
                  <polyline
                    fill="none"
                    stroke={color}
                    strokeWidth={highlightedKey === s.key ? 3 : 2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={validPts.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                )}
                {validPts.map((p, idx) => (
                  <g key={idx}>
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={highlightedKey === s.key ? 4.5 : 3.5}
                      fill={color}
                      stroke="#0B1C36"
                      strokeWidth="1.2"
                    />
                    {highlightedKey === s.key && (
                      <text
                        x={p.x}
                        y={p.y - 8}
                        textAnchor="middle"
                        className="fill-slate-100 text-[10px] font-bold font-mono-num"
                      >
                        {p.val.toFixed(1)}%
                      </text>
                    )}
                  </g>
                ))}
              </g>
            );
          })}

          {examsMeta.map((pt, idx) => (
            <g key={pt.examId}>
              <text
                x={getX(idx)}
                y={height - 20}
                textAnchor="middle"
                className="fill-slate-200 text-[10px] font-semibold"
              >
                {pt.examName.length > 16 ? `${pt.examName.slice(0, 15)}…` : pt.examName}
              </text>
              <text
                x={getX(idx)}
                y={height - 7}
                textAnchor="middle"
                className="fill-slate-400 text-[9px] font-mono-num"
              >
                {pt.term} {pt.year}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
};

export const ClassBandDistributionChart: React.FC<{
  bands: GradingBand[];
  counts: Record<string, number>;
  total: number;
}> = ({ bands, counts, total }) => {
  const ordered = [...bands].sort((a, b) => a.min - b.min);
  const maxCount = Math.max(1, ...ordered.map((b) => counts[b.code] ?? 0));

  return (
    <div className="space-y-2">
      {ordered.map((band) => {
        const count = counts[band.code] ?? 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        const barW = Math.round((count / maxCount) * 100);
        const barColor = band.code.startsWith('EE')
          ? 'bg-emerald-500 print:bg-black'
          : band.code.startsWith('ME')
          ? 'bg-sky-400 print:bg-black'
          : band.code.startsWith('AE')
          ? 'bg-amber-400 print:bg-black'
          : 'bg-rose-500 print:bg-black';

        return (
          <div key={band.code} className="grid grid-cols-12 items-center gap-3 text-xs">
            <div className="col-span-5 sm:col-span-4 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-100 print:text-black">{band.code}</span>
              <span className="text-slate-400 print:text-black font-mono-num">
                {band.min}–{band.max}
              </span>
            </div>
            <div className="col-span-5 sm:col-span-6 h-2.5 bg-navy-950 print:bg-slate-200 rounded-xs overflow-hidden">
              <div className={`h-full ${barColor} transition-all duration-300`} style={{ width: `${barW}%` }} />
            </div>
            <div className="col-span-2 text-right font-mono-num text-slate-200 print:text-black">
              {count} <span className="text-slate-400 print:text-black">({pct}%)</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export interface RecentExamMeanPoint {
  examId: string;
  examName: string;
  term: string;
  year: number;
  meanScore: number | null;
  assessedCount: number;
  totalCount: number;
  bandCode?: string;
}

export const RecentExamPerformanceChart: React.FC<{
  points: RecentExamMeanPoint[];
  gradeLabel: string;
}> = ({ points, gradeLabel }) => {
  if (points.length === 0) {
    return (
      <div className="flex items-center justify-center h-36 border border-dashed border-navy-700 rounded-lg text-xs text-slate-400 px-4 text-center">
        No published exams for {gradeLabel} yet. Publish exams in Exam Publishing to compare class growth across the last 3 published exams.
      </div>
    );
  }

  const width = 460;
  const height = 165;
  const padL = 36;
  const padR = 18;
  const padT = 22;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const slotW = plotW / points.length;
  const barW = Math.min(54, Math.max(28, slotW * 0.44));

  const getY = (val: number) =>
    padT + plotH - (Math.min(100, Math.max(0, val)) / 100) * plotH;

  const validLinePts = points
    .map((p, idx) =>
      p.meanScore !== null
        ? { x: padL + slotW * idx + slotW / 2, y: getY(p.meanScore) }
        : null
    )
    .filter((pt): pt is { x: number; y: number } => pt !== null);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto select-none">
      {[0, 25, 50, 75, 100].map((tick) => {
        const y = getY(tick);
        return (
          <g key={tick}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke={tick === 0 ? '#3B649F' : '#1E3A5F'}
              strokeDasharray={tick === 0 ? undefined : '3 3'}
            />
            <text
              x={padL - 6}
              y={y + 3}
              textAnchor="end"
              className="fill-slate-400 text-[9px] font-mono-num"
            >
              {tick}%
            </text>
          </g>
        );
      })}

      {points.map((p, idx) => {
        const cx = padL + slotW * idx + slotW / 2;
        const val = p.meanScore ?? 0;
        const barTop = getY(val);
        const barH = Math.max(2, padT + plotH - barTop);
        const isLatest = idx === points.length - 1;
        return (
          <g key={p.examId}>
            <rect
              x={cx - barW / 2}
              y={p.meanScore !== null ? barTop : padT + plotH - 2}
              width={barW}
              height={p.meanScore !== null ? barH : 2}
              rx={4}
              fill={isLatest ? '#38BDF8' : '#2563EB'}
              fillOpacity={p.meanScore !== null ? (isLatest ? 0.92 : 0.72) : 0.25}
            />
            <text
              x={cx}
              y={Math.max(12, (p.meanScore !== null ? barTop : padT + plotH) - 6)}
              textAnchor="middle"
              className="fill-slate-100 text-[10px] font-bold font-mono-num"
            >
              {p.meanScore !== null
                ? `${p.meanScore.toFixed(1)}%${p.bandCode ? ` (${p.bandCode})` : ''}`
                : 'No marks'}
            </text>
            <text
              x={cx}
              y={height - 17}
              textAnchor="middle"
              className="fill-slate-200 text-[9.5px] font-semibold"
            >
              {p.examName.length > 16 ? `${p.examName.slice(0, 15)}…` : p.examName}
            </text>
            <text
              x={cx}
              y={height - 5}
              textAnchor="middle"
              className="fill-slate-400 text-[8.5px] font-mono-num"
            >
              {p.term} {p.year} · {p.assessedCount}/{p.totalCount}
            </text>
          </g>
        );
      })}

      {validLinePts.length > 1 && (
        <>
          <polyline
            fill="none"
            stroke="#F59E0B"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={validLinePts.map((pt) => `${pt.x},${pt.y}`).join(' ')}
          />
          {validLinePts.map((pt, i) => (
            <circle
              key={i}
              cx={pt.x}
              cy={pt.y}
              r={3}
              fill="#0B1C36"
              stroke="#F59E0B"
              strokeWidth="1.75"
            />
          ))}
        </>
      )}
    </svg>
  );
};

export interface GenderRatioPieProps {
  title: string;
  subtitle?: string;
  boys: number;
  girls: number;
  unspecified?: number;
}

export const GenderRatioPieChart: React.FC<GenderRatioPieProps> = ({
  title,
  subtitle,
  boys,
  girls,
  unspecified = 0,
}) => {
  const knownTotal = boys + girls;
  const total = knownTotal + unspecified;
  const boysPct = knownTotal > 0 ? Math.round((boys / knownTotal) * 100) : 0;
  const girlsPct = knownTotal > 0 ? 100 - boysPct : 0;

  const ratioLabel =
    boys === 0 && girls === 0
      ? '—'
      : girls === 0
      ? `${boys} : 0`
      : boys === 0
      ? `0 : ${girls}`
      : `${(boys / girls).toFixed(2)} : 1`;

  const size = 96;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;

  const boysFrac = knownTotal > 0 ? boys / knownTotal : 0;
  const girlsFrac = knownTotal > 0 ? girls / knownTotal : 0;
  const boysLen = boysFrac * circumference;
  const girlsLen = girlsFrac * circumference;

  return (
    <div className="flex flex-col items-center text-center px-3 py-2">
      <div className="text-xs font-bold text-slate-100">{title}</div>
      {subtitle && <div className="text-[11px] text-slate-400 mb-2">{subtitle}</div>}

      <div className="relative w-24 h-24 flex items-center justify-center">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-24 h-24 -rotate-90">
          {/* Base Track */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="transparent"
            stroke="#15315B"
            strokeWidth="16"
          />
          {knownTotal > 0 && girls > 0 && (
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="transparent"
              stroke="#F59E0B"
              strokeWidth="16"
              strokeDasharray={`${girlsLen} ${circumference}`}
              strokeDashoffset={-boysLen}
            />
          )}
          {knownTotal > 0 && boys > 0 && (
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="transparent"
              stroke="#38BDF8"
              strokeWidth="16"
              strokeDasharray={`${boysLen} ${circumference}`}
              strokeDashoffset={0}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-sm font-bold font-mono-num text-white leading-none">{total}</span>
          <span className="text-[9px] text-slate-400 mt-0.5">learners</span>
        </div>
      </div>

      <div className="mt-2.5 w-full space-y-1 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#38BDF8] inline-block shrink-0" />
            Boys
          </span>
          <span className="font-mono-num font-semibold text-slate-100">
            {boys} ({boysPct}%)
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#F59E0B] inline-block shrink-0" />
            Girls
          </span>
          <span className="font-mono-num font-semibold text-slate-100">
            {girls} ({girlsPct}%)
          </span>
        </div>
        <div className="pt-1 border-t border-navy-700/70 flex items-center justify-between gap-2 text-[10.5px] text-slate-400">
          <span>B:G Ratio</span>
          <span className="font-mono-num font-bold text-sky-300">{ratioLabel}</span>
        </div>
      </div>
    </div>
  );
};
