import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ComputedMeritEntry,
  Exam,
  GradeSubjectItem,
  Learner,
  SchoolConfig,
  SubjectClassSummary,
} from '../types';
import { getGradingBandsForGrade, getSchoolDisplayName, getScoreValue, resolveBand } from './grading';

export function exportMeritListPdf(params: {
  schoolConfig: SchoolConfig;
  grade: string;
  exam: Exam;
  gradeSubjects: GradeSubjectItem[];
  meritList: ComputedMeritEntry[];
  subjectSummaries: SubjectClassSummary[];
  classMeanScore: number;
  maxMarks: number;
  maxPoints: number;
  includeAnalysis?: boolean;
}): void {
  const {
    schoolConfig,
    grade,
    exam,
    gradeSubjects,
    meritList,
    subjectSummaries,
    classMeanScore,
    maxMarks,
    maxPoints,
    includeAnalysis = false,
  } = params;

  // Landscape A4 (297mm x 210mm) with 6mm side margins -> 285mm printable width
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 6;
  const usableWidth = pageWidth - marginX * 2; // 285mm

  const displaySchoolName = getSchoolDisplayName(grade, schoolConfig.name);

  // Strictly black bold header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(0, 0, 0);
  doc.text(displaySchoolName.toUpperCase(), marginX, 11);

  const activeBands = getGradingBandsForGrade(grade, schoolConfig);
  const assessed = meritList.filter((m) => m.assessedCount > 0);
  const meanBand = assessed.length > 0 ? resolveBand(classMeanScore, activeBands) : null;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(0, 0, 0);
  doc.text(
    `${grade.toUpperCase()} MERIT LIST — ${exam.name.toUpperCase()} (${exam.term.toUpperCase()} ${exam.year})`,
    marginX,
    16.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text(
    `Assessed: ${assessed.length}/${meritList.length}  |  Class Mean: ${classMeanScore.toFixed(1)}% (${
      meanBand?.code ?? '—'
    })  |  Max Marks: ${maxMarks}  |  Max Points: ${maxPoints}`,
    pageWidth - marginX,
    16.5,
    { align: 'right' }
  );

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.line(marginX, 18.5, pageWidth - marginX, 18.5);

  const subCount = Math.max(1, gradeSubjects.length);

  // Exact requested columns: Rank, Name, Assessment No, Subjects (Merged Score + Level), Total Marks, Overall Performance, Total Points
  const headRow = [
    '#',
    'LEARNER NAME',
    'ASS. NO',
    ...gradeSubjects.map((s) => s.shortLabel.toUpperCase()),
    `TOTAL\n(/${maxMarks})`,
    'OVERALL\nPERF.',
    `TOTAL PTS\n(/${maxPoints})`,
  ];

  const bodyRows = meritList.map((entry) => {
    const rec = entry.scoreRecord;
    const subjectCells = gradeSubjects.map((s) => {
      const val = getScoreValue(rec, s.key);
      if (val === null) return '—';
      const band = resolveBand(val, activeBands);
      return `${val}|${band.code}`;
    });
    return [
      String(entry.rank),
      entry.learner.name.toUpperCase(),
      entry.learner.assessmentNo || '—',
      ...subjectCells,
      String(entry.totalMarks),
      entry.overallBand?.code ?? '—',
      String(entry.totalPoints),
    ];
  });

  const rankW = 9;
  const nameW = 45;
  const assNoW = 23;
  const totW = 17;
  const perfW = 15;
  const ptsW = 15;
  const fixedW = rankW + nameW + assNoW + totW + perfW + ptsW; // 124mm
  const subjectColW = Number(((usableWidth - fixedW) / subCount).toFixed(2));

  const bodyFontSize = subCount <= 8 ? 9.5 : subCount <= 10 ? 8.8 : 7.8;
  const headFontSize = subCount <= 8 ? 8.5 : subCount <= 10 ? 7.8 : 7.0;

  const columnStyles: Record<number, Record<string, unknown>> = {
    0: { halign: 'center', cellWidth: rankW, fontStyle: 'bold' },
    1: { halign: 'left', cellWidth: nameW, fontStyle: 'bold' },
    2: { halign: 'center', cellWidth: assNoW, fontStyle: 'bold' },
    [3 + subCount]: { halign: 'right', cellWidth: totW, fontStyle: 'bold' },
    [4 + subCount]: { halign: 'center', cellWidth: perfW, fontStyle: 'bold' },
    [5 + subCount]: { halign: 'right', cellWidth: ptsW, fontStyle: 'bold' },
  };
  for (let i = 0; i < subCount; i++) {
    columnStyles[3 + i] = {
      halign: 'center',
      cellWidth: subjectColW,
      fontStyle: 'bold',
    };
  }

  autoTable(doc, {
    startY: 20.5,
    head: [headRow],
    body: bodyRows,
    margin: { left: marginX, right: marginX, top: 10, bottom: 11 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontStyle: 'bold',
      fontSize: bodyFontSize,
      cellPadding: { top: 1.5, bottom: 1.5, left: 1.0, right: 1.0 },
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      fontSize: headFontSize,
      halign: 'center',
      valign: 'middle',
      lineColor: [0, 0, 0],
      lineWidth: 0.35,
    },
    columnStyles,
    willDrawCell: (data) => {
      if (
        data.section === 'body' &&
        data.column.index >= 3 &&
        data.column.index < 3 + subCount
      ) {
        // Suppress default text drawing so we can cleanly align Mark (left) and Level (right)
        data.cell.text = [''];
      }
    },
    didDrawCell: (data) => {
      if (
        data.section === 'body' &&
        data.column.index >= 3 &&
        data.column.index < 3 + subCount
      ) {
        const rawVal = String(data.cell.raw ?? '—');
        const yMid = data.cell.y + data.cell.height / 2;
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0, 0, 0);

        if (rawVal.includes('|')) {
          const [markStr, bandStr] = rawVal.split('|');
          const markSize = bodyFontSize;
          const bandSize = Math.max(7.2, bodyFontSize - 1.1);
          doc.setFontSize(markSize);
          const markW = doc.getTextWidth(markStr);
          doc.setFontSize(bandSize);
          const bandW = doc.getTextWidth(bandStr);
          const gap = 0.9;
          const totalW = markW + gap + bandW;
          const startX = data.cell.x + (data.cell.width - totalW) / 2;

          doc.setFontSize(markSize);
          doc.text(markStr, startX, yMid, { align: 'left', baseline: 'middle' });
          doc.setFontSize(bandSize);
          doc.text(bandStr, startX + markW + gap, yMid, { align: 'left', baseline: 'middle' });
        } else {
          doc.setFontSize(bodyFontSize);
          doc.text(rawVal, data.cell.x + data.cell.width / 2, yMid, {
            align: 'center',
            baseline: 'middle',
          });
        }
      }
    },
    didDrawPage: (data) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(0, 0, 0);
      doc.text(
        `${displaySchoolName} — ${grade} Merit List (${exam.name} ${exam.year})`,
        marginX,
        pageHeight - 5
      );
      doc.text(`Page ${data.pageNumber}`, pageWidth - marginX, pageHeight - 5, {
        align: 'right',
      });
    },
  });

  if (includeAnalysis) {
    const finalY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;
    const neededHeight = 52;
    const nextStartY = finalY + neededHeight > pageHeight - 10 ? (doc.addPage(), 14) : finalY + 7;

    const topLearner = assessed[0];

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 0, 0);
    doc.text(`PERFORMANCE ANALYSIS (${grade.toUpperCase()} — ${exam.name.toUpperCase()})`, marginX, nextStartY);

    doc.setFontSize(9);
    doc.text(
      `Assessed: ${assessed.length} of ${meritList.length}  |  Class Mean: ${classMeanScore.toFixed(
        2
      )}% (${meanBand?.code ?? '—'})  |  Top Learner: ${
        topLearner ? `${topLearner.learner.name} (${topLearner.totalMarks}/${maxMarks}, ${topLearner.totalPoints}/${maxPoints} pts)` : '—'
      }`,
      marginX,
      nextStartY + 5
    );

    autoTable(doc, {
      startY: nextStartY + 7.5,
      head: [['LEARNING AREA', 'LEARNERS ASSESSED', 'CLASS MEAN (%)', 'PERFORMANCE LEVEL']],
      body: subjectSummaries.map((s) => [
        s.label.toUpperCase(),
        String(s.learnersCount),
        s.learnersCount > 0 ? `${s.meanMark.toFixed(2)}%` : '—',
        s.band ? `${s.band.code} — ${s.band.label}` : '—',
      ]),
      margin: { left: marginX, right: marginX, bottom: 11 },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontStyle: 'bold',
        fontSize: 8.5,
        cellPadding: 1.8,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        lineColor: [0, 0, 0],
        lineWidth: 0.35,
      },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
      },
    });
  }

  const suffix = includeAnalysis ? 'Merit_List_With_Analysis' : 'Merit_List_Only';
  const slug = `${grade}_${exam.name}_${exam.year}_${suffix}`.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`${slug}.pdf`);
}

export function exportLearnerRegisterPdf(params: {
  schoolConfig: SchoolConfig;
  grade: string;
  learners: Learner[];
  filterLabel?: string;
}): void {
  const { schoolConfig, grade, learners, filterLabel = 'All Statuses' } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;

  const displaySchoolName = getSchoolDisplayName(grade, schoolConfig.name);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(6, 78, 59);
  doc.text(displaySchoolName.toUpperCase(), marginX, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const contactLine = [schoolConfig.address, schoolConfig.phone, schoolConfig.email]
    .filter(Boolean)
    .join('  ·  ');
  if (contactLine) {
    doc.text(contactLine, marginX, 19);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Admission & Learner Register — ${grade}`, marginX, 26);

  const boys = learners.filter((l) => l.gender === 'Male').length;
  const girls = learners.filter((l) => l.gender === 'Female').length;
  const day = learners.filter((l) => l.residence === 'Day').length;
  const boarders = learners.filter((l) => l.residence === 'Boarder').length;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Filter: ${filterLabel}  ·  Total: ${learners.length} (${boys} Boys, ${girls} Girls · ${day} Day, ${boarders} Boarders)`,
    marginX,
    31
  );

  autoTable(doc, {
    startY: 34,
    head: [['#', 'Assessment No', 'Full Name', 'Gender', 'Residence', 'Parent Phone', 'Status']],
    body: learners.map((l, idx) => [
      String(idx + 1),
      l.assessmentNo || '—',
      l.name,
      l.gender,
      l.residence,
      l.parentPhone || '—',
      l.status.charAt(0).toUpperCase() + l.status.slice(1),
    ]),
    margin: { left: marginX, right: marginX, top: 14, bottom: 14 },
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [6, 78, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 26 },
      2: { fontStyle: 'bold', cellWidth: 58 },
      3: { cellWidth: 18 },
      4: { cellWidth: 20 },
      5: { cellWidth: 32 },
      6: { cellWidth: 22 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didDrawPage: (data) => {
      const pageH = doc.internal.pageSize.getHeight();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Generated ${new Date().toLocaleDateString()} · ${displaySchoolName}`,
        marginX,
        pageH - 7
      );
      doc.text(`Page ${data.pageNumber}`, pageWidth - marginX, pageH - 7, { align: 'right' });
    },
  });

  const slug = `${grade}_Learner_Register`.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`${slug}.pdf`);
}
