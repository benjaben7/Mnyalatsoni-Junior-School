import React from 'react';
import {
  ComputedMeritEntry,
  ComputedSubjectScore,
  Exam,
  LearnerProgressSummary,
  ReportExamColumn,
  SchoolConfig,
  Teacher,
} from '../types';
import {
  generateClassTeacherRemark,
  generateHoiRemark,
  generateSubjectRemark,
  getAssignedTeacherForSubject,
  getClassTeacherForGrade,
  getGradingBandsForGrade,
  getHoiName,
  getReportLogoUrl,
  getSchoolDisplayName,
  ReportClassStats,
} from '../utils/grading';

interface ReportCardSheetProps {
  schoolConfig: SchoolConfig;
  exam: Exam;
  entry: ComputedMeritEntry;
  classSize: number;
  progress: LearnerProgressSummary;
  teachers: Teacher[];
  classStats?: ReportClassStats;
  examCount?: 1 | 2 | 3;
  examColumns?: ReportExamColumn[];
}

const REPORT_SUBJECT_ORDER: string[] = [
  'eng',
  'kis',
  'mat',
  'kusoma',
  'reading',
  'env',
  'sciTech',
  'intSci',
  'agri',
  'soc',
  'cre',
  'ire',
  'arts',
  'preTech',
];

const CHART_SHORT_CODE: Record<string, string> = {
  eng: 'ENG',
  kis: 'KIS',
  mat: 'MAT',
  intSci: 'ISC',
  agri: 'AGR',
  soc: 'SST',
  cre: 'CRE',
  ire: 'IRE',
  arts: 'CRT',
  preTech: 'PRT',
  kusoma: 'KUS',
  reading: 'RDG',
  env: 'ENV',
  sciTech: 'SCT',
};

const DISPLAY_LABEL_OVERRIDE: Record<string, string> = {
  agri: 'Agriculture',
  cre: 'Christian Religious Education',
  ire: 'Islamic Religious Education',
  arts: 'Creative Arts & Sports',
};

function orderReportSubjects(subjects: ComputedSubjectScore[]): ComputedSubjectScore[] {
  const rankMap = new Map(REPORT_SUBJECT_ORDER.map((k, idx) => [k, idx]));
  return [...subjects].sort((a, b) => (rankMap.get(a.key) ?? 99) - (rankMap.get(b.key) ?? 99));
}

function getShortChartCode(sub: ComputedSubjectScore): string {
  return CHART_SHORT_CODE[sub.key] ?? sub.shortLabel.toUpperCase().replace(/\s+/g, '').slice(0, 6);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function resolveLogoForDownload(logoUrl?: string): Promise<string> {
  const src = logoUrl || '/favicon.ico';
  if (src.startsWith('data:')) return src;
  try {
    const res = await fetch(src);
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : src);
      reader.onerror = () => resolve(src);
      reader.readAsDataURL(blob);
    });
  } catch {
    return src;
  }
}

interface PreparedColumn extends ReportExamColumn {
  subjectMap: Map<string, ComputedSubjectScore>;
}

interface PreparedReportData {
  orderedSubjects: ComputedSubjectScore[];
  displayColumns: PreparedColumn[];
  previousExam: Exam | null;
  previousEntry: ComputedMeritEntry | null;
  prevSubjectMap: Map<string, ComputedSubjectScore>;
  bestSubject: ComputedSubjectScore | null;
  learnerMean: number;
  improvementDelta: number | null;
  mostImproved: { label: string; delta: number } | null;
  sortedBandsDesc: SchoolConfig['gradingBands'];
  classTeacherName: string;
  hoiName: string;
  classRemark: string;
  hoiRemark: string;
  closingDate: string;
  nextOpeningDate: string;
  displaySchoolName: string;
  logoSrc: string;
  chartPoints: {
    key: string;
    code: string;
    learnerScore: number | null;
    classAvg: number | null;
  }[];
}

function prepareReportData(
  schoolConfig: SchoolConfig,
  exam: Exam,
  entry: ComputedMeritEntry,
  classSize: number,
  progress: LearnerProgressSummary,
  teachers: Teacher[],
  classStats?: ReportClassStats,
  overrideLogoSrc?: string,
  examCount?: 1 | 2 | 3,
  examColumns?: ReportExamColumn[]
): PreparedReportData {
  const orderedSubjects = orderReportSubjects(entry.subjects);

  const count = examCount ?? schoolConfig.reportExamCount ?? 2;
  let resolvedCols: ReportExamColumn[];

  if (examColumns && examColumns.length > 0) {
    resolvedCols = examColumns.slice(0, 3);
  } else {
    const examIdx = progress.points.findIndex((p) => p.exam.id === exam.id);
    if (examIdx >= 0) {
      const sliceStart = Math.max(0, examIdx + 1 - count);
      resolvedCols = progress.points.slice(sliceStart, examIdx + 1).map((p) => ({
        exam: p.exam,
        entry: p.merit,
        classSize: p.classSize,
      }));
    } else {
      const prior = progress.points.slice(-Math.max(0, count - 1)).map((p) => ({
        exam: p.exam,
        entry: p.merit,
        classSize: p.classSize,
      }));
      resolvedCols = [...prior, { exam, entry, classSize }];
    }
  }

  const displayColumns: PreparedColumn[] = resolvedCols.map((col) => ({
    ...col,
    subjectMap: new Map<string, ComputedSubjectScore>(
      (col.entry?.subjects ?? []).map((s) => [s.key, s])
    ),
  }));

  // Comparison exam for KPI delta boxes (uses prior displayed column if >=2, else chronological previous)
  const examIdx = progress.points.findIndex((p) => p.exam.id === exam.id);
  const fallbackPrevPoint =
    examIdx > 0
      ? progress.points[examIdx - 1]
      : examIdx === -1 &&
        progress.points.length > 0 &&
        progress.points[progress.points.length - 1].exam.id !== exam.id
      ? progress.points[progress.points.length - 1]
      : null;

  const prevCol = displayColumns.length >= 2 ? displayColumns[displayColumns.length - 2] : null;
  const previousExam = prevCol?.exam ?? fallbackPrevPoint?.exam ?? null;
  const previousEntry = prevCol?.entry ?? fallbackPrevPoint?.merit ?? null;

  const prevSubjectMap = new Map<string, ComputedSubjectScore>(
    (previousEntry?.subjects ?? []).map((s) => [s.key, s])
  );

  const scoredSubjects = orderedSubjects.filter((s) => s.score !== null);
  let bestSubject: ComputedSubjectScore | null = null;
  if (scoredSubjects.length > 0) {
    bestSubject = [...scoredSubjects].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  }

  const learnerMean = Number(entry.meanScore.toFixed(1));

  const improvementDelta =
    previousEntry !== null
      ? Number((entry.meanScore - previousEntry.meanScore).toFixed(1))
      : null;

  let mostImproved: { label: string; delta: number } | null = null;
  if (previousEntry !== null) {
    for (const sub of orderedSubjects) {
      const prevSub = prevSubjectMap.get(sub.key);
      if (sub.score !== null && prevSub && prevSub.score !== null) {
        const diff = sub.score - prevSub.score;
        if (!mostImproved || diff > mostImproved.delta) {
          mostImproved = {
            label: DISPLAY_LABEL_OVERRIDE[sub.key] ?? sub.label,
            delta: diff,
          };
        }
      }
    }
  }

  const gradeBands = getGradingBandsForGrade(entry.learner.grade, schoolConfig);
  const sortedBandsDesc = [...gradeBands].sort((a, b) => b.min - a.min);
  const classTeacher = getClassTeacherForGrade(teachers, entry.learner.grade);
  const hoiName = getHoiName(teachers, schoolConfig.hoiName);
  const displaySchoolName = getSchoolDisplayName(entry.learner.grade, schoolConfig.name);
  const classRemark = generateClassTeacherRemark(entry, progress);
  const hoiRemark = generateHoiRemark(entry, progress, displaySchoolName);

  const closingDate = exam.closingDate || schoolConfig.termClosingDate || '';
  const nextOpeningDate = exam.nextOpeningDate || schoolConfig.nextOpeningDate || '';
  const logoSrc = overrideLogoSrc || getReportLogoUrl(entry.learner.grade, schoolConfig);

  const chartPoints = orderedSubjects.map((sub) => ({
    key: sub.key,
    code: getShortChartCode(sub),
    learnerScore: sub.score,
    classAvg:
      classStats?.subjectAverages[sub.key] !== undefined
        ? Number(classStats.subjectAverages[sub.key]!.toFixed(1))
        : null,
  }));

  return {
    orderedSubjects,
    displayColumns,
    previousExam,
    previousEntry,
    prevSubjectMap,
    bestSubject,
    learnerMean,
    improvementDelta,
    mostImproved,
    sortedBandsDesc,
    classTeacherName: classTeacher?.name ?? 'Assigned Class Teacher',
    hoiName,
    classRemark,
    hoiRemark,
    closingDate,
    nextOpeningDate,
    displaySchoolName,
    logoSrc,
    chartPoints,
  };
}

function buildLineChartSvg(data: PreparedReportData): string {
  const w = 740;
  const h = 165;
  const padL = 42;
  const padR = 20;
  const padT = 12;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const n = Math.max(data.chartPoints.length, 1);

  const xFor = (i: number) => (n === 1 ? padL + innerW / 2 : padL + (i / (n - 1)) * innerW);
  const yFor = (val: number) => padT + innerH - (Math.max(0, Math.min(100, val)) / 100) * innerH;

  const gridLines = [0, 20, 40, 60, 80, 100]
    .map((tick) => {
      const y = yFor(tick);
      return `
        <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="${tick === 0 ? '#334155' : '#cbd5e1'}" stroke-width="${tick === 0 ? '1.5' : '1'}" />
        <text x="${padL - 7}" y="${y + 3.5}" text-anchor="end" font-size="10.5" font-weight="700" fill="#1e293b">${tick}</text>
      `;
    })
    .join('');

  const classCoords = data.chartPoints
    .map((pt, i) => (pt.classAvg !== null ? `${xFor(i)},${yFor(pt.classAvg)}` : null))
    .filter((v): v is string => v !== null);

  const learnerCoords = data.chartPoints
    .map((pt, i) => (pt.learnerScore !== null ? `${xFor(i)},${yFor(pt.learnerScore)}` : null))
    .filter((v): v is string => v !== null);

  const classMarkers = data.chartPoints
    .map((pt, i) =>
      pt.classAvg !== null
        ? `<rect x="${xFor(i) - 3.5}" y="${yFor(pt.classAvg) - 3.5}" width="7" height="7" fill="#475569" />`
        : ''
    )
    .join('');

  const learnerMarkers = data.chartPoints
    .map((pt, i) =>
      pt.learnerScore !== null
        ? `<circle cx="${xFor(i)}" cy="${yFor(pt.learnerScore)}" r="4.2" fill="#1b3b2b" stroke="#ffffff" stroke-width="1.2" />`
        : ''
    )
    .join('');

  const xLabels = data.chartPoints
    .map(
      (pt, i) =>
        `<text x="${xFor(i)}" y="${h - 14}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#0f172a">${escapeHtml(pt.code)}</text>`
    )
    .join('');

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style="font-family: 'DM Sans', Arial, sans-serif;">
    ${gridLines}
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + innerH}" stroke="#334155" stroke-width="1.5" />
    <text x="12" y="${padT + innerH / 2}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#1e293b" transform="rotate(-90 12 ${padT + innerH / 2})">Score</text>
    ${classCoords.length > 1 ? `<polyline fill="none" stroke="#475569" stroke-width="2.2" stroke-dasharray="6 4" points="${classCoords.join(' ')}" />` : ''}
    ${learnerCoords.length > 1 ? `<polyline fill="none" stroke="#1b3b2b" stroke-width="3" points="${learnerCoords.join(' ')}" />` : ''}
    ${classMarkers}
    ${learnerMarkers}
    ${xLabels}
    <text x="${padL + innerW / 2}" y="${h - 2}" text-anchor="middle" font-size="10" font-weight="700" fill="#334155">Learning areas</text>
  </svg>`;
}

export function buildStandaloneReportHtml(
  schoolConfig: SchoolConfig,
  exam: Exam,
  entry: ComputedMeritEntry,
  classSize: number,
  progress: LearnerProgressSummary,
  teachers: Teacher[],
  classStats?: ReportClassStats,
  overrideLogoSrc?: string,
  examCount?: 1 | 2 | 3,
  examColumns?: ReportExamColumn[]
): string {
  const data = prepareReportData(
    schoolConfig,
    exam,
    entry,
    classSize,
    progress,
    teachers,
    classStats,
    overrideLogoSrc,
    examCount,
    examColumns
  );
  const lineChartSvg = buildLineChartSvg(data);

  const colCount = data.displayColumns.length;
  const subjectColWidth = colCount === 1 ? '44%' : colCount === 2 ? '33%' : '26%';
  const remarksColWidth = colCount === 1 ? '32%' : colCount === 2 ? '24%' : '20%';

  const examGroupHeaders = data.displayColumns
    .map((col) => `<th colspan="2">${escapeHtml(col.exam.name.toUpperCase())}</th>`)
    .join('');

  const examSubHeaders = data.displayColumns
    .map(() => `<th>MARKS</th><th>LEVEL</th>`)
    .join('');

  const subjectRows = data.orderedSubjects
    .map((sub) => {
      const subTeacher = getAssignedTeacherForSubject(teachers, entry.learner.grade, sub.key);
      const label = DISPLAY_LABEL_OVERRIDE[sub.key] ?? sub.label;
      const teacherHint = subTeacher ? ` <span class="teacher-hint">(${escapeHtml(subTeacher.name)})</span>` : '';
      const scoreCells = data.displayColumns
        .map((col, idx) => {
          const isLast = idx === data.displayColumns.length - 1;
          const colSub = col.subjectMap.get(sub.key);
          const hasScore = colSub && colSub.score !== null;
          return `
            <td class="num${isLast ? ' curr-cell' : ''}">${hasScore ? colSub!.score : '-'}</td>
            <td class="${isLast ? 'curr-cell' : ''}">${hasScore ? escapeHtml(colSub!.bandCode) : '-'}</td>
          `;
        })
        .join('');
      return `
        <tr>
          <td class="subject-name">${escapeHtml(label)}${teacherHint}</td>
          ${scoreCells}
          <td class="remark-col">${escapeHtml(generateSubjectRemark(sub.score, sub.bandCode))}</td>
        </tr>
      `;
    })
    .join('');

  const keyHtml = data.sortedBandsDesc
    .map((b) => `<span class="key-item"><strong>${escapeHtml(b.code)}</strong> ${b.min}-${b.max}</span>`)
    .join('');

  const improvementTitle =
    data.improvementDelta === null
      ? '—'
      : `${data.improvementDelta >= 0 ? '+' : ''}${data.improvementDelta.toFixed(1)}%`;
  const improvementSub =
    data.improvementDelta === null
      ? 'first exam recorded'
      : data.improvementDelta >= 0
      ? 'up from previous exam'
      : 'down from previous exam';

  const mostImprovedName = data.mostImproved ? data.mostImproved.label : '—';
  const mostImprovedSub = data.mostImproved
    ? `${data.mostImproved.delta >= 0 ? '+' : ''}${data.mostImproved.delta} from previous exam`
    : 'awaiting comparison exam';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(entry.learner.name)} - ${escapeHtml(exam.name)} Report Card</title>
  <style>
    @page { size: A4 portrait; margin: 5mm 8mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #020617; margin: 0; padding: 10px; background: #fff; font-size: 11px; font-weight: 600; }
    .sheet { max-width: 800px; margin: 0 auto; background: #fff; }
    .header { display: flex; align-items: center; justify-content: center; gap: 18px; border-bottom: 2.5px solid #0f172a; padding-bottom: 6px; margin-bottom: 6px; }
    .header-logo { width: 100px; height: 100px; object-fit: contain; flex-shrink: 0; }
    .header-text { text-align: center; }
    .school { font-size: 20px; font-weight: 900; letter-spacing: 0.4px; color: #020617; line-height: 1.1; }
    .subtitle { font-size: 12px; font-weight: 800; color: #0f172a; margin-top: 2px; letter-spacing: 0.3px; }
    .contact { font-size: 10px; font-weight: 700; color: #334155; margin-top: 2px; }
    .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
    .meta-table td { border: 1.5px solid #1e293b; padding: 4px 8px; font-size: 11.5px; font-weight: 700; width: 50%; color: #020617; }
    .meta-lbl { font-weight: 800; color: #020617; }
    .learner-name-val { font-size: 14.5px; font-weight: 900; color: #020617; letter-spacing: 0.25px; }
    .marks-table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
    .marks-table th, .marks-table td { border: 1.25px solid #334155; padding: 3px 6px; font-size: ${colCount === 3 ? '10.5px' : '11.5px'}; line-height: 1.22; font-weight: 700; color: #020617; }
    .marks-table thead th { background: #e2e8f0; font-weight: 800; color: #020617; text-align: left; font-size: 11px; }
    .marks-table .subject-name { font-weight: 800; color: #020617; }
    .marks-table .num { font-variant-numeric: tabular-nums; font-family: Consolas, monospace; font-weight: 800; font-size: 12px; }
    .marks-table .curr-cell { font-weight: 900; color: #020617; font-size: 12px; }
    .teacher-hint { color: #334155; font-size: 9.5px; font-weight: 700; }
    .remark-col { font-size: 10.5px; font-weight: 700; color: #0f172a; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 6px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 6px; }
    .kpi-box { border: 1.5px solid #1e293b; padding: 5px 8px; }
    .kpi-head { font-size: 10px; font-weight: 800; color: #0f172a; letter-spacing: 0.25px; }
    .kpi-val { font-size: 15px; font-weight: 900; color: #020617; margin-top: 2px; font-variant-numeric: tabular-nums; line-height: 1.15; }
    .kpi-val-lg { font-size: 18px; font-weight: 900; color: #020617; margin-top: 2px; font-variant-numeric: tabular-nums; line-height: 1.1; }
    .kpi-sub { font-size: 10.5px; font-weight: 700; color: #1e293b; margin-top: 2px; }
    .points-val { font-size: 12px; font-weight: 900; color: #020617; font-variant-numeric: tabular-nums; }
    .chart-box { border: 1.5px solid #1e293b; padding: 5px 9px; margin-bottom: 6px; }
    .chart-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 2px; }
    .chart-title { font-size: 11.5px; font-weight: 800; color: #020617; }
    .legend { font-size: 10px; font-weight: 700; color: #1e293b; }
    .remarks-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 6px; }
    .remark-box { border: 1.5px solid #1e293b; padding: 5px 8px; font-size: 11px; font-weight: 700; line-height: 1.28; color: #020617; }
    .remark-title { font-weight: 800; color: #020617; margin-bottom: 2px; font-size: 10.5px; }
    .dates-row { display: flex; justify-content: space-between; align-items: flex-end; font-size: 11px; font-weight: 800; color: #020617; padding: 3px 0 5px 0; }
    .date-line { display: inline-block; min-width: 130px; border-bottom: 1.5px solid #0f172a; text-align: center; padding: 0 6px 1px 6px; font-weight: 800; color: #020617; font-size: 11.5px; }
    .key-bar { text-align: center; font-size: 10.5px; font-weight: 700; color: #020617; padding-top: 4px; border-top: 1.5px solid #1e293b; }
    .key-item { margin-left: 8px; }
    @media print { body { padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      ${data.logoSrc ? `<img class="header-logo" src="${escapeHtml(data.logoSrc)}" alt="School Logo" />` : ''}
      <div class="header-text">
        <div class="school">${escapeHtml(data.displaySchoolName.toUpperCase())}</div>
        <div class="subtitle">ASSESSMENT REPORT ${escapeHtml(exam.name.toUpperCase())}, ${exam.year}</div>
        <div class="contact">${escapeHtml(schoolConfig.address)} · ${escapeHtml(schoolConfig.email)} · ${escapeHtml(schoolConfig.phone)}</div>
      </div>
    </div>

    <table class="meta-table">
      <tr>
        <td><span class="meta-lbl">NAME:</span> <span class="learner-name-val">${escapeHtml(entry.learner.name.toUpperCase())}</span></td>
        <td><span class="meta-lbl">GRADE:</span> ${escapeHtml(entry.learner.grade)}</td>
      </tr>
      <tr>
        <td><span class="meta-lbl">GENDER:</span> ${escapeHtml(entry.learner.gender)}</td>
        <td><span class="meta-lbl">ASSESSMENT NO:</span> ${escapeHtml(entry.learner.assessmentNo || '—')}</td>
      </tr>
    </table>

    <table class="marks-table">
      <thead>
        <tr>
          <th rowspan="2" style="width: ${subjectColWidth};">LEARNING AREA</th>
          ${examGroupHeaders}
          <th rowspan="2" style="width: ${remarksColWidth};">REMARKS</th>
        </tr>
        <tr>
          ${examSubHeaders}
        </tr>
      </thead>
      <tbody>
        ${subjectRows}
      </tbody>
    </table>

    <div class="grid-4">
      <div class="kpi-box">
        <div class="kpi-head">PERFORMANCE LEVEL</div>
        <div class="kpi-val-lg">${escapeHtml(entry.overallBand?.code ?? '—')}</div>
        <div class="kpi-sub">Total CBC points <span class="points-val">${entry.totalPoints} / ${entry.maxPoints}</span></div>
      </div>
      <div class="kpi-box">
        <div class="kpi-head">BEST SCORE</div>
        <div class="kpi-val">${data.bestSubject && data.bestSubject.score !== null ? `${data.bestSubject.score}%` : '—'}</div>
        <div class="kpi-sub">${data.bestSubject ? escapeHtml(DISPLAY_LABEL_OVERRIDE[data.bestSubject.key] ?? data.bestSubject.label) : 'No scores'}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-head">OVERALL RANK</div>
        <div class="kpi-val-lg">${entry.assessedCount > 0 ? `#${entry.rank} of ${classSize}` : '—'}</div>
        <div class="kpi-sub">Mean Score: <span class="points-val">${entry.assessedCount > 0 ? `${entry.meanScore.toFixed(1)}%` : '—'}</span></div>
      </div>
      <div class="kpi-box">
        <div class="kpi-head">OVERALL SCORE</div>
        <div class="kpi-val-lg">${entry.totalMarks} / ${entry.maxMarks}</div>
        <div class="kpi-sub">${entry.assessedCount} of ${data.orderedSubjects.length} sat · ${data.orderedSubjects.length} subjects</div>
      </div>
    </div>

    <div class="chart-box">
      <div class="chart-header">
        <div class="chart-title">Learner Score vs Class Average</div>
        <div class="legend">
          <span style="color:#1b3b2b;font-weight:900;">━━</span> Learner &nbsp;&nbsp;
          <span style="color:#475569;font-weight:900;">- - -</span> Class average
        </div>
      </div>
      <div style="height: 102px;">${lineChartSvg}</div>
    </div>

    <div class="grid-3">
      <div class="kpi-box">
        <div class="kpi-head">IMPROVEMENT</div>
        <div class="kpi-val">${improvementTitle}</div>
        <div class="kpi-sub">${improvementSub}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-head">MOST IMPROVEMENT</div>
        <div class="kpi-val" style="font-size: 13px;">${escapeHtml(mostImprovedName)}</div>
        <div class="kpi-sub">${escapeHtml(mostImprovedSub)}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-head">CLASS TEACHER</div>
        <div class="kpi-val" style="font-size: 13px;">${escapeHtml(data.classTeacherName)}</div>
        <div class="kpi-sub">${escapeHtml(entry.learner.grade)} · ${schoolConfig.academicYear}</div>
      </div>
    </div>

    <div class="remarks-grid">
      <div class="remark-box">
        <div class="remark-title">CLASS TEACHER REMARK</div>
        <div>${escapeHtml(data.classRemark)}</div>
      </div>
      <div class="remark-box">
        <div class="remark-title">HEAD OF INSTITUTION (${escapeHtml(data.hoiName)})</div>
        <div>${escapeHtml(data.hoiRemark)}</div>
      </div>
    </div>

    <div class="dates-row">
      <div>CLOSING DATE <span class="date-line">${escapeHtml(data.closingDate || '')}</span></div>
      <div>OPENING DATE <span class="date-line">${escapeHtml(data.nextOpeningDate || '')}</span></div>
    </div>

    <div class="key-bar">
      <strong>KEY</strong>${keyHtml}
    </div>
  </div>
</body>
</html>`;
}

export const ReportCardSheet: React.FC<ReportCardSheetProps> = ({
  schoolConfig,
  exam,
  entry,
  classSize,
  progress,
  teachers,
  classStats,
  examCount,
  examColumns,
}) => {
  const data = prepareReportData(
    schoolConfig,
    exam,
    entry,
    classSize,
    progress,
    teachers,
    classStats,
    undefined,
    examCount,
    examColumns
  );
  const colCount = data.displayColumns.length;
  const subjectColWidth = colCount === 1 ? '44%' : colCount === 2 ? '33%' : '26%';
  const remarksColWidth = colCount === 1 ? '32%' : colCount === 2 ? '24%' : '20%';

  // Full-width Line Chart coordinates
  const lw = 740;
  const lh = 165;
  const lPadL = 42;
  const lPadR = 20;
  const lPadT = 12;
  const lPadB = 34;
  const lInnerW = lw - lPadL - lPadR;
  const lInnerH = lh - lPadT - lPadB;
  const count = Math.max(data.chartPoints.length, 1);
  const lxFor = (i: number) => (count === 1 ? lPadL + lInnerW / 2 : lPadL + (i / (count - 1)) * lInnerW);
  const lyFor = (val: number) =>
    lPadT + lInnerH - (Math.max(0, Math.min(100, val)) / 100) * lInnerH;

  const learnerLinePoints = data.chartPoints
    .map((pt, i) => (pt.learnerScore !== null ? `${lxFor(i)},${lyFor(pt.learnerScore)}` : null))
    .filter((v): v is string => v !== null)
    .join(' ');

  const classLinePoints = data.chartPoints
    .map((pt, i) => (pt.classAvg !== null ? `${lxFor(i)},${lyFor(pt.classAvg)}` : null))
    .filter((v): v is string => v !== null)
    .join(' ');

  const improvementTitle =
    data.improvementDelta === null
      ? '—'
      : `${data.improvementDelta >= 0 ? '+' : ''}${data.improvementDelta.toFixed(1)}%`;

  return (
    <div className="bg-white border border-slate-500 rounded-lg p-3.5 sm:p-4 max-w-[820px] mx-auto text-slate-950 font-semibold print-only-container print-break-avoid">
      {/* Header with School Logo */}
      <div className="flex items-center justify-center gap-4 sm:gap-5 border-b-[2.5px] border-slate-900 pb-2 mb-1.5">
        {data.logoSrc && (
          <img
            src={data.logoSrc}
            alt="School Crest"
            className="w-24 h-24 sm:w-[104px] sm:h-[104px] print:w-[98px] print:h-[98px] object-contain shrink-0"
          />
        )}
        <div className="text-center">
          <h2 className="text-lg sm:text-xl font-black tracking-wide text-slate-950 uppercase leading-tight">
            {data.displaySchoolName}
          </h2>
          <div className="text-xs font-extrabold tracking-wide text-slate-900 uppercase mt-0.5">
            ASSESSMENT REPORT {exam.name.toUpperCase()}, {exam.year}
          </div>
          <div className="text-[10.5px] font-bold text-slate-700 mt-0.5">
            {schoolConfig.address} · {schoolConfig.email} · {schoolConfig.phone}
          </div>
        </div>
      </div>

      {/* Learner Info Grid */}
      <table className="w-full border-collapse mb-1.5 text-[11.5px] font-bold">
        <tbody>
          <tr>
            <td className="border-[1.5px] border-slate-800 px-2.5 py-1 w-1/2">
              <span className="font-extrabold text-slate-950">NAME: </span>
              <span className="text-[14.5px] font-black uppercase text-slate-950 tracking-wide">
                {entry.learner.name}
              </span>
            </td>
            <td className="border-[1.5px] border-slate-800 px-2.5 py-1 w-1/2">
              <span className="font-extrabold text-slate-950">GRADE: </span>
              <span className="font-extrabold text-slate-950">{entry.learner.grade}</span>
            </td>
          </tr>
          <tr>
            <td className="border-[1.5px] border-slate-800 px-2.5 py-1 w-1/2">
              <span className="font-extrabold text-slate-950">GENDER: </span>
              <span className="font-bold text-slate-950">{entry.learner.gender}</span>
            </td>
            <td className="border-[1.5px] border-slate-800 px-2.5 py-1 w-1/2">
              <span className="font-extrabold text-slate-950">ASSESSMENT NO: </span>
              <span className="font-mono-num font-extrabold text-slate-950">
                {entry.learner.assessmentNo || '—'}
              </span>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Learning Areas Table */}
      <div className="overflow-x-auto mb-1.5">
        <table className={`w-full border-collapse ${colCount === 3 ? 'text-[10.5px]' : 'text-[11.5px]'}`}>
          <thead>
            <tr className="bg-slate-200 text-slate-950">
              <th
                rowSpan={2}
                style={{ width: subjectColWidth }}
                className="border-[1.25px] border-slate-700 px-2 py-1 text-left font-extrabold uppercase text-[11px]"
              >
                Learning Area
              </th>
              {data.displayColumns.map((col) => (
                <th
                  key={col.exam.id}
                  colSpan={2}
                  className="border-[1.25px] border-slate-700 px-2 py-1 text-left font-extrabold uppercase text-[11px]"
                >
                  {col.exam.name}
                </th>
              ))}
              <th
                rowSpan={2}
                style={{ width: remarksColWidth }}
                className="border-[1.25px] border-slate-700 px-2 py-1 text-left font-extrabold uppercase text-[11px]"
              >
                Remarks
              </th>
            </tr>
            <tr className="bg-slate-200 text-slate-950">
              {data.displayColumns.map((col) => (
                <React.Fragment key={`${col.exam.id}_sub`}>
                  <th className="border-[1.25px] border-slate-700 px-2 py-0.5 text-left font-extrabold uppercase text-[10.5px]">
                    Marks
                  </th>
                  <th className="border-[1.25px] border-slate-700 px-2 py-0.5 text-left font-extrabold uppercase text-[10.5px]">
                    Level
                  </th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.orderedSubjects.map((sub) => {
              const subTeacher = getAssignedTeacherForSubject(
                teachers,
                entry.learner.grade,
                sub.key
              );
              const displayLabel = DISPLAY_LABEL_OVERRIDE[sub.key] ?? sub.label;
              const remark = generateSubjectRemark(sub.score, sub.bandCode);
              return (
                <tr key={sub.key} className="bg-white">
                  <td className="border-[1.25px] border-slate-700 px-2 py-[3px] text-slate-950 leading-snug">
                    <span className="font-extrabold">{displayLabel}</span>
                    {subTeacher && (
                      <span className="text-[9.5px] font-bold text-slate-700 ml-1">
                        ({subTeacher.name})
                      </span>
                    )}
                  </td>
                  {data.displayColumns.map((col, idx) => {
                    const isLast = idx === data.displayColumns.length - 1;
                    const colSub = col.subjectMap.get(sub.key);
                    const hasScore = colSub && colSub.score !== null;
                    return (
                      <React.Fragment key={`${col.exam.id}_${sub.key}`}>
                        <td
                          className={`border-[1.25px] border-slate-700 px-2 py-[3px] font-mono-num text-[12px] leading-snug ${
                            isLast ? 'font-black text-slate-950' : 'font-extrabold text-slate-900'
                          }`}
                        >
                          {hasScore ? colSub!.score : '-'}
                        </td>
                        <td
                          className={`border-[1.25px] border-slate-700 px-2 py-[3px] text-[12px] leading-snug ${
                            isLast ? 'font-black text-slate-950' : 'font-extrabold text-slate-900'
                          }`}
                        >
                          {hasScore ? colSub!.bandCode : '-'}
                        </td>
                      </React.Fragment>
                    );
                  })}
                  <td className="border-[1.25px] border-slate-700 px-2 py-[3px] text-[10.5px] font-bold text-slate-900 leading-snug">
                    {remark}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 4 Summary KPI Rectangles (Lowest Score removed; Overall Rank placed in 3rd box) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-1.5 mb-1.5">
        <div className="border-[1.5px] border-slate-800 px-2.5 py-1.5">
          <div className="text-[10px] font-extrabold tracking-wide text-slate-900 uppercase">
            Performance Level
          </div>
          <div className="text-lg font-black text-slate-950 font-mono-num leading-tight mt-0.5">
            {entry.overallBand?.code ?? '—'}
          </div>
          <div className="text-[10.5px] font-bold text-slate-800 font-mono-num mt-0.5">
            Total CBC points{' '}
            <span className="text-[12px] font-black text-slate-950">
              {entry.totalPoints} / {entry.maxPoints}
            </span>
          </div>
        </div>

        <div className="border-[1.5px] border-slate-800 px-2.5 py-1.5">
          <div className="text-[10px] font-extrabold tracking-wide text-slate-900 uppercase">
            Best Score
          </div>
          <div className="text-base font-black text-slate-950 font-mono-num leading-tight mt-0.5">
            {data.bestSubject && data.bestSubject.score !== null ? `${data.bestSubject.score}%` : '—'}
          </div>
          <div className="text-[10.5px] font-bold text-slate-800 truncate mt-0.5">
            {data.bestSubject
              ? DISPLAY_LABEL_OVERRIDE[data.bestSubject.key] ?? data.bestSubject.label
              : 'No scores'}
          </div>
        </div>

        <div className="border-[1.5px] border-slate-800 px-2.5 py-1.5">
          <div className="text-[10px] font-extrabold tracking-wide text-slate-900 uppercase">
            Overall Rank
          </div>
          <div className="text-lg font-black text-slate-950 font-mono-num leading-tight mt-0.5">
            {entry.assessedCount > 0 ? `#${entry.rank} of ${classSize}` : '—'}
          </div>
          <div className="text-[10.5px] font-bold text-slate-800 font-mono-num mt-0.5">
            Mean Score:{' '}
            <span className="text-[12px] font-black text-slate-950">
              {entry.assessedCount > 0 ? `${entry.meanScore.toFixed(1)}%` : '—'}
            </span>
          </div>
        </div>

        <div className="border-[1.5px] border-slate-800 px-2.5 py-1.5">
          <div className="text-[10px] font-extrabold tracking-wide text-slate-900 uppercase">
            Overall Score
          </div>
          <div className="text-lg font-black text-slate-950 font-mono-num leading-tight mt-0.5">
            {entry.totalMarks} / {entry.maxMarks}
          </div>
          <div className="text-[10.5px] font-bold text-slate-800 font-mono-num mt-0.5">
            {entry.assessedCount} of {data.orderedSubjects.length} sat · {data.orderedSubjects.length} subjects
          </div>
        </div>
      </div>

      {/* Full-width Learner Score vs Class Average Line Chart (Average Snapshot Bar Chart removed) */}
      <div className="border-[1.5px] border-slate-800 px-2.5 py-1.5 mb-1.5">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          <div className="text-[11.5px] font-extrabold text-slate-950">
            Learner Score vs Class Average
          </div>
          <div className="flex items-center gap-3 text-[10px] font-bold text-slate-800">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3.5 h-[2.5px] bg-[#1b3b2b]" />
              Learner
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3.5 border-t-2 border-dashed border-slate-600" />
              Class average
            </span>
          </div>
        </div>
        <div className="h-[114px] print:h-[100px] w-full">
          <svg viewBox={`0 0 ${lw} ${lh}`} className="w-full h-full">
            {[0, 20, 40, 60, 80, 100].map((tick) => {
              const y = lyFor(tick);
              return (
                <g key={tick}>
                  <line
                    x1={lPadL}
                    y1={y}
                    x2={lw - lPadR}
                    y2={y}
                    stroke={tick === 0 ? '#334155' : '#cbd5e1'}
                    strokeWidth={tick === 0 ? 1.5 : 1}
                  />
                  <text
                    x={lPadL - 7}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-slate-800 text-[10.5px] font-bold font-mono-num"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}
            <line
              x1={lPadL}
              y1={lPadT}
              x2={lPadL}
              y2={lPadT + lInnerH}
              stroke="#334155"
              strokeWidth={1.5}
            />
            <text
              x={12}
              y={lPadT + lInnerH / 2}
              textAnchor="middle"
              transform={`rotate(-90 12 ${lPadT + lInnerH / 2})`}
              className="fill-slate-800 text-[10.5px] font-bold"
            >
              Score
            </text>

            {classLinePoints && (
              <polyline
                fill="none"
                stroke="#475569"
                strokeWidth={2.2}
                strokeDasharray="6 4"
                points={classLinePoints}
              />
            )}
            {learnerLinePoints && (
              <polyline
                fill="none"
                stroke="#1b3b2b"
                strokeWidth={3}
                points={learnerLinePoints}
              />
            )}

            {data.chartPoints.map((pt, i) => (
              <g key={pt.key}>
                {pt.classAvg !== null && (
                  <rect
                    x={lxFor(i) - 3.5}
                    y={lyFor(pt.classAvg) - 3.5}
                    width={7}
                    height={7}
                    fill="#475569"
                  />
                )}
                {pt.learnerScore !== null && (
                  <circle
                    cx={lxFor(i)}
                    cy={lyFor(pt.learnerScore)}
                    r={4.2}
                    fill="#1b3b2b"
                    stroke="#ffffff"
                    strokeWidth={1.2}
                  />
                )}
                <text
                  x={lxFor(i)}
                  y={lh - 14}
                  textAnchor="middle"
                  className="fill-slate-950 text-[10.5px] font-extrabold"
                >
                  {pt.code}
                </text>
              </g>
            ))}
            <text
              x={lPadL + lInnerW / 2}
              y={lh - 2}
              textAnchor="middle"
              className="fill-slate-800 text-[10px] font-bold"
            >
              Learning areas
            </text>
          </svg>
        </div>
      </div>

      {/* Bottom 3 Analytics Boxes */}
      <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-1.5 mb-1.5">
        <div className="border-[1.5px] border-slate-800 px-2.5 py-1.5">
          <div className="text-[10px] font-extrabold tracking-wide text-slate-900 uppercase">
            Improvement
          </div>
          <div className="text-base font-black text-slate-950 font-mono-num leading-tight mt-0.5">
            {improvementTitle}
          </div>
          <div className="text-[10.5px] font-bold text-slate-800 mt-0.5">
            {data.improvementDelta === null
              ? 'first exam recorded'
              : data.improvementDelta >= 0
              ? 'up from previous exam'
              : 'down from previous exam'}
          </div>
        </div>

        <div className="border-[1.5px] border-slate-800 px-2.5 py-1.5">
          <div className="text-[10px] font-extrabold tracking-wide text-slate-900 uppercase">
            Most Improvement
          </div>
          <div className="text-[13px] font-black text-slate-950 truncate leading-tight mt-0.5">
            {data.mostImproved ? data.mostImproved.label : '—'}
          </div>
          <div className="text-[10.5px] font-bold text-slate-800 font-mono-num mt-0.5">
            {data.mostImproved
              ? `${data.mostImproved.delta >= 0 ? '+' : ''}${data.mostImproved.delta} from previous exam`
              : 'awaiting comparison exam'}
          </div>
        </div>

        <div className="border-[1.5px] border-slate-800 px-2.5 py-1.5">
          <div className="text-[10px] font-extrabold tracking-wide text-slate-900 uppercase">
            Class Teacher
          </div>
          <div className="text-[13px] font-black text-slate-950 truncate leading-tight mt-0.5">
            {data.classTeacherName}
          </div>
          <div className="text-[10.5px] font-bold text-slate-800 font-mono-num mt-0.5">
            {entry.learner.grade} · {schoolConfig.academicYear}
          </div>
        </div>
      </div>

      {/* Remarks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-1.5 mb-1.5">
        <div className="border-[1.5px] border-slate-800 px-2.5 py-1.5 text-[11px] leading-snug">
          <div className="font-extrabold text-slate-950 uppercase text-[10.5px] mb-0.5">
            Class Teacher Remark
          </div>
          <div className="font-bold text-slate-900">{data.classRemark}</div>
        </div>
        <div className="border-[1.5px] border-slate-800 px-2.5 py-1.5 text-[11px] leading-snug">
          <div className="font-extrabold text-slate-950 uppercase text-[10.5px] mb-0.5">
            Head of Institution ({data.hoiName})
          </div>
          <div className="font-bold text-slate-900">{data.hoiRemark}</div>
        </div>
      </div>

      {/* Closing & Opening Dates */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-[11px] font-extrabold text-slate-950 pb-1.5 pt-0.5">
        <div>
          CLOSING DATE{' '}
          <span className="inline-block min-w-[130px] border-b-[1.5px] border-slate-800 px-2 text-center font-extrabold text-slate-950 font-mono-num text-[11.5px]">
            {data.closingDate || '\u00A0'}
          </span>
        </div>
        <div>
          OPENING DATE{' '}
          <span className="inline-block min-w-[130px] border-b-[1.5px] border-slate-800 px-2 text-center font-extrabold text-slate-950 font-mono-num text-[11.5px]">
            {data.nextOpeningDate || '\u00A0'}
          </span>
        </div>
      </div>

      {/* KEY Legend at Bottom */}
      <div className="text-center text-[10.5px] font-bold text-slate-950 pt-1.5 border-t-[1.5px] border-slate-800 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5">
        <span className="font-black text-slate-950">KEY</span>
        {data.sortedBandsDesc.map((b) => (
          <span key={b.code} className="font-mono-num">
            <strong className="font-black text-slate-950">{b.code}</strong> {b.min}-{b.max}
          </span>
        ))}
      </div>
    </div>
  );
};
