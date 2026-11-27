import {
  ALL_CATALOG_SUBJECTS,
  BUILT_IN_SUBJECT_KEYS,
  BuiltInSubjectKey,
  COMPULSORY_PRIMARY_SUBJECTS,
  ComputedMeritEntry,
  ComputedSubjectScore,
  CORE_SUBJECTS,
  DEFAULT_GRADING_BANDS,
  DEFAULT_KPSEA_GRADING_BANDS,
  DEFAULT_PRIMARY_SUBJECTS,
  Exam,
  GradeSubjectItem,
  GradingBand,
  JUNIOR_GRADES,
  Learner,
  LearnerExamTrendPoint,
  LearnerProgressSummary,
  PRIMARY_GRADES_CATALOG,
  ProgressDirection,
  SchoolConfig,
  ScoreRecord,
  SubjectClassSummary,
  SubjectRankEntry,
  SUBJECTS,
  SubjectTimeSeries,
  Teacher,
} from '../types';

export function isJuniorGrade(grade: string): boolean {
  return (JUNIOR_GRADES as readonly string[]).includes(grade);
}

export function isPrimaryGrade(grade: string): boolean {
  return (PRIMARY_GRADES_CATALOG as readonly string[]).includes(grade);
}

export function getSchoolDisplayName(grade: string, configuredName?: string): string {
  const base = (configuredName || 'Mnyalatsoni Junior School').trim();
  if (isPrimaryGrade(grade)) {
    if (/junior\s+school/i.test(base)) {
      return base.replace(/junior\s+school/i, 'Primary School');
    }
    if (/junior/i.test(base)) {
      return base.replace(/junior/i, 'Primary');
    }
    if (/primary/i.test(base)) {
      return base;
    }
    if (/mnyalatsoni/i.test(base)) {
      return 'Mnyalatsoni Primary School';
    }
    return `${base} Primary School`;
  }
  return base;
}

export function getReportLogoUrl(grade: string, schoolConfig?: Partial<SchoolConfig>): string {
  if (isPrimaryGrade(grade) && schoolConfig?.primaryLogoUrl) {
    return schoolConfig.primaryLogoUrl;
  }
  return schoolConfig?.logoUrl || '/favicon.ico';
}

export function getEnabledPrimaryGrades(
  schoolConfig?: Partial<SchoolConfig>,
  learners: Learner[] = []
): string[] {
  const configured = new Set<string>(schoolConfig?.primaryGrades ?? []);
  for (const l of learners) {
    if (isPrimaryGrade(l.grade)) configured.add(l.grade);
  }
  return PRIMARY_GRADES_CATALOG.filter((g) => configured.has(g));
}

export function getSubjectsForGrade(
  grade: string,
  schoolConfig?: Partial<SchoolConfig>
): GradeSubjectItem[] {
  // Junior School (Grades 7, 8, 9) strictly keeps current subjects and grading rules
  if (isJuniorGrade(grade)) {
    return SUBJECTS.map((s) => ({
      key: s.key,
      label: s.label,
      shortLabel: s.shortLabel,
      compulsory: !s.isOptionalReligion,
      isOptionalReligion: s.isOptionalReligion,
    }));
  }

  if (isPrimaryGrade(grade)) {
    const custom = schoolConfig?.gradeSubjects?.[grade];
    if (custom && custom.length > 0) {
      // Always ensure compulsory subjects (mat, eng, kis) exist unless combined (they can't be combined)
      const existingKeys = new Set(custom.map((s) => s.key));
      const missingCompulsory = COMPULSORY_PRIMARY_SUBJECTS.filter((c) => !existingKeys.has(c.key)).map(
        (c) => ({
          key: c.key,
          label: c.label,
          shortLabel: c.shortLabel,
          compulsory: true,
        })
      );
      return [...missingCompulsory, ...custom];
    }
    return DEFAULT_PRIMARY_SUBJECTS;
  }

  return SUBJECTS.map((s) => ({
    key: s.key,
    label: s.label,
    shortLabel: s.shortLabel,
    compulsory: !s.isOptionalReligion,
    isOptionalReligion: s.isOptionalReligion,
  }));
}

export function getScoreValue(record: ScoreRecord | null | undefined, subjectKey: string): number | null {
  if (!record) return null;
  let raw: unknown;
  if ((BUILT_IN_SUBJECT_KEYS as readonly string[]).includes(subjectKey)) {
    raw = (record as unknown as Record<string, unknown>)[subjectKey];
  } else {
    raw = record.customScores?.[subjectKey];
  }
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  return Number.isNaN(num) ? null : num;
}

export function getGradingBandsForGrade(
  grade: string,
  schoolConfig?: Partial<SchoolConfig>
): GradingBand[] {
  if (isPrimaryGrade(grade)) {
    const primary = schoolConfig?.primaryGradingBands;
    return primary && primary.length === 4 ? primary : DEFAULT_KPSEA_GRADING_BANDS;
  }
  const junior = schoolConfig?.gradingBands;
  return junior && junior.length === 8 ? junior : DEFAULT_GRADING_BANDS;
}

export function getMaxBandPoints(bands: GradingBand[] = DEFAULT_GRADING_BANDS): number {
  return Math.max(1, ...bands.map((b) => Number(b.points) || 0));
}

export function resolveBand(score: number, bands: GradingBand[] = DEFAULT_GRADING_BANDS): GradingBand {
  const rounded = Math.round(score);
  const sorted = [...bands].sort((a, b) => b.min - a.min);
  for (const band of sorted) {
    if (rounded >= band.min && rounded <= band.max) {
      return band;
    }
  }
  if (rounded > (sorted[0]?.max ?? 100)) {
    return sorted[0] ?? DEFAULT_GRADING_BANDS[0];
  }
  return sorted[sorted.length - 1] ?? DEFAULT_GRADING_BANDS[DEFAULT_GRADING_BANDS.length - 1];
}

export function resolveActiveReligion(
  record: ScoreRecord | null,
  gradeSubjects?: GradeSubjectItem[]
): 'cre' | 'ire' | null {
  if (!record) return null;
  const hasCreEnabled = !gradeSubjects || gradeSubjects.some((s) => s.key === 'cre');
  const hasIreEnabled = !gradeSubjects || gradeSubjects.some((s) => s.key === 'ire');
  if (!hasCreEnabled && !hasIreEnabled) return null;

  const cre = hasCreEnabled ? record.cre : null;
  const ire = hasIreEnabled ? record.ire : null;
  const hasCre = cre !== null && cre !== undefined;
  const hasIre = ire !== null && ire !== undefined;

  if (hasCre && !hasIre) return 'cre';
  if (hasIre && !hasCre) return 'ire';
  if (hasCre && hasIre) {
    if ((ire ?? 0) > 0 && (cre ?? 0) === 0) return 'ire';
    if ((cre ?? 0) > 0 && (ire ?? 0) === 0) return 'cre';
    return (cre ?? 0) >= (ire ?? 0) ? 'cre' : 'ire';
  }
  return null;
}

export function computeLearnerMerit(
  learner: Learner,
  record: ScoreRecord | null,
  bands: GradingBand[] = DEFAULT_GRADING_BANDS,
  gradeSubjects?: GradeSubjectItem[]
): Omit<ComputedMeritEntry, 'rank'> {
  const effectiveSubjects: GradeSubjectItem[] =
    gradeSubjects ??
    SUBJECTS.map((s) => ({
      key: s.key,
      label: s.label,
      shortLabel: s.shortLabel,
      compulsory: !s.isOptionalReligion,
      isOptionalReligion: s.isOptionalReligion,
    }));

  const hasCreOption = effectiveSubjects.some((s) => s.key === 'cre');
  const hasIreOption = effectiveSubjects.some((s) => s.key === 'ire');
  const hasReligionPair = hasCreOption && hasIreOption;

  const activeReligion = hasReligionPair
    ? resolveActiveReligion(record, effectiveSubjects)
    : hasCreOption
    ? 'cre'
    : hasIreOption
    ? 'ire'
    : null;

  const effectiveReligion = hasReligionPair ? activeReligion ?? 'cre' : activeReligion;

  let reportSubjects: GradeSubjectItem[];
  if (!gradeSubjects && isJuniorGrade(learner.grade)) {
    reportSubjects = CORE_SUBJECTS.map((s) => ({ ...s, compulsory: true }));
    if (effectiveReligion === 'cre') {
      const creDef = SUBJECTS.find((s) => s.key === 'cre')!;
      reportSubjects.push(creDef);
    } else if (effectiveReligion === 'ire') {
      const ireDef = SUBJECTS.find((s) => s.key === 'ire')!;
      reportSubjects.push(ireDef);
    }
  } else if (hasReligionPair) {
    reportSubjects = effectiveSubjects.filter((s) => {
      if (s.key === 'cre') return effectiveReligion === 'cre';
      if (s.key === 'ire') return effectiveReligion === 'ire';
      return true;
    });
  } else {
    reportSubjects = effectiveSubjects;
  }

  const maxSubjectSlots = hasReligionPair
    ? Math.max(1, effectiveSubjects.length - 1)
    : Math.max(1, effectiveSubjects.length);

  const maxMarks = maxSubjectSlots * 100;
  const maxPoints = maxSubjectSlots * getMaxBandPoints(bands);

  let totalMarks = 0;
  let totalPoints = 0;
  let assessedCount = 0;

  const computedSubjects: ComputedSubjectScore[] = reportSubjects.map((sub) => {
    const score = getScoreValue(record, sub.key);
    if (score !== null) {
      const band = resolveBand(score, bands);
      totalMarks += score;
      totalPoints += band.points;
      assessedCount += 1;
      return {
        key: sub.key,
        label: sub.label,
        shortLabel: sub.shortLabel,
        score,
        points: band.points,
        bandCode: band.code,
        bandLabel: band.label,
      };
    }
    return {
      key: sub.key,
      label: sub.label,
      shortLabel: sub.shortLabel,
      score: null,
      points: 0,
      bandCode: '—',
      bandLabel: 'Not Assessed',
    };
  });

  const meanScore = assessedCount > 0 ? Number(((totalMarks / maxMarks) * 100).toFixed(2)) : 0;
  const overallBand = assessedCount > 0 ? resolveBand(meanScore, bands) : null;

  return {
    learner,
    scoreRecord: record,
    activeReligion,
    subjects: computedSubjects,
    assessedCount,
    maxMarks,
    maxPoints,
    totalMarks,
    totalPoints,
    meanScore,
    overallBand,
  };
}

export function computeMeritList(
  learners: Learner[],
  scores: ScoreRecord[],
  examId: string,
  bands: GradingBand[] = DEFAULT_GRADING_BANDS,
  gradeSubjects?: GradeSubjectItem[]
): ComputedMeritEntry[] {
  const scoreByLearner = new Map<string, ScoreRecord>();
  for (const s of scores) {
    if (s.examId === examId) {
      scoreByLearner.set(s.learnerId, s);
    }
  }

  const rawEntries = learners.map((learner) =>
    computeLearnerMerit(learner, scoreByLearner.get(learner.id) ?? null, bands, gradeSubjects)
  );

  // Rank from learner with highest Total Points (tie-breaker: Total Marks, then A-Z name)
  rawEntries.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.totalMarks !== a.totalMarks) return b.totalMarks - a.totalMarks;
    return a.learner.name.localeCompare(b.learner.name);
  });

  let currentRank = 1;
  return rawEntries.map((entry, idx) => {
    if (idx > 0) {
      const prev = rawEntries[idx - 1];
      if (entry.totalPoints === prev.totalPoints && entry.totalMarks === prev.totalMarks) {
        return { ...entry, rank: currentRank };
      }
      currentRank = idx + 1;
    }
    return { ...entry, rank: currentRank };
  });
}

export function computeSubjectSummaries(
  learners: Learner[],
  scores: ScoreRecord[],
  examId: string,
  bands: GradingBand[] = DEFAULT_GRADING_BANDS,
  gradeSubjects?: GradeSubjectItem[]
): SubjectClassSummary[] {
  const learnerIds = new Set(learners.map((l) => l.id));
  const examScores = scores.filter((s) => s.examId === examId && learnerIds.has(s.learnerId));
  const subjectsToUse: GradeSubjectItem[] =
    gradeSubjects ??
    SUBJECTS.map((s) => ({
      key: s.key,
      label: s.label,
      shortLabel: s.shortLabel,
      compulsory: !s.isOptionalReligion,
      isOptionalReligion: s.isOptionalReligion,
    }));

  return subjectsToUse.map((sub) => {
    const vals: number[] = [];
    for (const s of examScores) {
      const v = getScoreValue(s, sub.key);
      if (v !== null) {
        vals.push(v);
      }
    }
    const count = vals.length;
    const mean = count > 0 ? Number((vals.reduce((acc, n) => acc + n, 0) / count).toFixed(2)) : 0;
    return {
      key: sub.key,
      label: sub.label,
      learnersCount: count,
      meanMark: mean,
      band: count > 0 ? resolveBand(mean, bands) : null,
    };
  });
}

export function sortExamsChronologically(exams: Exam[]): Exam[] {
  const termNum = (t: string) => (t === 'Term 1' ? 1 : t === 'Term 2' ? 2 : 3);
  return [...exams].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    if (a.order !== b.order) return a.order - b.order;
    if (termNum(a.term) !== termNum(b.term)) return termNum(a.term) - termNum(b.term);
    return a.name.localeCompare(b.name);
  });
}

export function filterExamsForGrade(exams: Exam[], grade: string): Exam[] {
  const isPrim = isPrimaryGrade(grade);
  return exams.filter((ex) => {
    if (ex.grades && ex.grades.includes(grade)) return true;
    if (ex.section === 'all') return true;
    if (isPrim && ex.section === 'primary') return true;
    if (!isPrim && ex.section === 'junior') return true;
    return false;
  });
}

export function computeLearnerProgress(
  learner: Learner,
  allLearners: Learner[],
  exams: Exam[],
  scores: ScoreRecord[],
  bands: GradingBand[] = DEFAULT_GRADING_BANDS,
  schoolConfig?: Partial<SchoolConfig>
): LearnerProgressSummary {
  const sortedExams = sortExamsChronologically(exams);
  const points: LearnerExamTrendPoint[] = [];

  for (const exam of sortedExams) {
    const examScores = scores.filter((s) => s.examId === exam.id);
    const record = examScores.find((s) => s.learnerId === learner.id);
    if (!record) continue;

    const targetGrade = record.gradeAtExam || learner.grade;
    const gradeSubs = getSubjectsForGrade(targetGrade, schoolConfig);
    const gradeBands = schoolConfig ? getGradingBandsForGrade(targetGrade, schoolConfig) : bands;
    const scoreByLearnerId = new Map(examScores.map((s) => [s.learnerId, s]));
    const peers = allLearners.filter((l) => {
      const peerRec = scoreByLearnerId.get(l.id);
      return peerRec ? (peerRec.gradeAtExam || l.grade) === targetGrade : l.grade === targetGrade;
    });
    const meritList = computeMeritList(peers, examScores, exam.id, gradeBands, gradeSubs);
    const merit = meritList.find((m) => m.learner.id === learner.id);
    if (merit && merit.assessedCount > 0) {
      points.push({
        exam,
        merit,
        classSize: meritList.filter((m) => m.assessedCount > 0).length,
      });
    }
  }

  if (points.length === 0) {
    return {
      points: [],
      direction: 'Insufficient Data',
      marksDelta: 0,
      pointsDelta: 0,
      meanDelta: 0,
      rankDelta: 0,
      subjectDeltas: [],
    };
  }

  if (points.length === 1) {
    const only = points[0];
    return {
      points,
      direction: 'Insufficient Data',
      marksDelta: 0,
      pointsDelta: 0,
      meanDelta: 0,
      rankDelta: 0,
      subjectDeltas: only.merit.subjects.map((sub) => ({
        key: sub.key,
        label: sub.label,
        previous: null,
        latest: sub.score,
        delta: null,
      })),
    };
  }

  const prev = points[points.length - 2];
  const latest = points[points.length - 1];

  const marksDelta = latest.merit.totalMarks - prev.merit.totalMarks;
  const pointsDelta = latest.merit.totalPoints - prev.merit.totalPoints;
  const meanDelta = Number((latest.merit.meanScore - prev.merit.meanScore).toFixed(2));
  const rankDelta = prev.merit.rank - latest.merit.rank;

  let direction: ProgressDirection = 'Stable';
  if (marksDelta > 5 || pointsDelta > 0) {
    direction = 'Improved';
  } else if (marksDelta < -5 || pointsDelta < 0) {
    direction = 'Declining';
  }

  const subjectDeltas = latest.merit.subjects.map((sub) => {
    const prevSub = prev.merit.subjects.find((p) => p.key === sub.key);
    const prevScore = prevSub?.score ?? null;
    const latestScore = sub.score;
    return {
      key: sub.key,
      label: sub.label,
      previous: prevScore,
      latest: latestScore,
      delta: prevScore !== null && latestScore !== null ? latestScore - prevScore : null,
    };
  });

  return {
    points,
    direction,
    marksDelta,
    pointsDelta,
    meanDelta,
    rankDelta,
    subjectDeltas,
  };
}

export function generateSubjectRemark(score: number | null, bandCode: string): string {
  if (score === null) return 'Did not sit for the exam in the learning area';
  const code = bandCode.toUpperCase();
  if (code.startsWith('EE')) return 'Exceeding expectations';
  if (code.startsWith('ME')) return 'Meeting expectations';
  if (code.startsWith('AE')) return 'Approaching expectations';
  return 'Below expectations';
}

export function generateClassTeacherRemark(
  entry: ComputedMeritEntry,
  progress: LearnerProgressSummary
): string {
  const firstName = entry.learner.name.split(' ')[0];
  const scored = entry.subjects.filter((s) => s.score !== null);
  if (scored.length === 0) {
    return `${firstName} has no marks recorded for this exam. Please meet the class teacher.`;
  }
  const sorted = [...scored].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const strongest = sorted[0];
  const weakest = sorted[sorted.length - 1];

  const levelCode = entry.overallBand?.code ?? 'BE2';
  const baseTone =
    levelCode.startsWith('EE')
      ? `${firstName} did very well (Rank #${entry.rank}).`
      : levelCode.startsWith('ME')
      ? `${firstName} did well (${entry.totalMarks}/${entry.maxMarks}, ${entry.totalPoints}/${entry.maxPoints} pts).`
      : levelCode.startsWith('AE')
      ? `${firstName} is trying well (${entry.totalMarks}/${entry.maxMarks}) and can do better.`
      : `${firstName} needs extra support to improve.`;

  const focusNote =
    strongest.key !== weakest.key
      ? `Strong in ${strongest.label} (${strongest.score}%); practice more in ${weakest.label} (${weakest.score}%).`
      : `Keep practicing daily.`;

  let trendNote = '';
  if (progress.direction === 'Improved') {
    trendNote = ` Improved by +${progress.marksDelta} marks.`;
  } else if (progress.direction === 'Declining') {
    trendNote = ` Dropped by ${Math.abs(progress.marksDelta)} marks; work harder next term.`;
  }

  return `${baseTone} ${focusNote}${trendNote}`;
}

export function generateHoiRemark(
  entry: ComputedMeritEntry,
  progress: LearnerProgressSummary,
  schoolName = 'Mnyalatsoni Junior School'
): string {
  const code = (entry.overallBand?.code ?? 'BE').toUpperCase();
  if (code.startsWith('EE')) {
    return `Excellent work. Keep making ${schoolName} proud.`;
  }
  if (code.startsWith('ME')) {
    return progress.direction === 'Improved'
      ? 'Good improvement. Aim for Exceeding Expectations next term.'
      : 'Good effort. Daily revision will raise your points next term.';
  }
  if (code.startsWith('AE')) {
    return 'Fair effort. Work closely with teachers and parents to improve.';
  }
  return 'Needs close support from teachers and parents to improve next term.';
}

export function getAssignedTeacherForSubject(
  teachers: Teacher[],
  grade: string,
  subjectKey: string
): Teacher | undefined {
  const token = `${grade}:${subjectKey}`;
  return teachers.find((t) => t.subjectAssignments.includes(token));
}

export function getClassTeacherForGrade(teachers: Teacher[], grade: string): Teacher | undefined {
  return teachers.find((t) => t.assignedClassGrade === grade && (t.role === 'Class Teacher' || t.assignedClassGrade === grade));
}

export function getHoiName(teachers: Teacher[], fallbackHoiName: string): string {
  const hoi = teachers.find((t) => t.role === 'HOI');
  return hoi?.name || fallbackHoiName || 'Head of Institution';
}

export function bandBadgeClass(code: string): string {
  if (code.startsWith('EE')) return 'text-emerald-300 bg-emerald-950/70 border-emerald-700/60';
  if (code.startsWith('ME')) return 'text-sky-300 bg-sky-950/70 border-sky-700/60';
  if (code.startsWith('AE')) return 'text-amber-300 bg-amber-950/70 border-amber-700/60';
  if (code.startsWith('BE')) return 'text-rose-300 bg-rose-950/70 border-rose-700/60';
  return 'text-slate-300 bg-navy-800/80 border-navy-700';
}

export interface ReportClassStats {
  subjectAverages: Record<string, number>;
  classAveragePercent: number;
  classSize: number;
}

export function computeReportClassStats(
  allLearners: Learner[],
  scores: ScoreRecord[],
  examId: string,
  grade: string,
  bands: GradingBand[] = DEFAULT_GRADING_BANDS,
  schoolConfig?: Partial<SchoolConfig>
): ReportClassStats {
  const examScores = scores.filter((s) => s.examId === examId);
  const scoreByLearnerId = new Map(examScores.map((s) => [s.learnerId, s]));
  const cohort = allLearners.filter((l) => {
    const rec = scoreByLearnerId.get(l.id);
    return rec ? (rec.gradeAtExam || l.grade) === grade : l.grade === grade;
  });

  const gradeSubs = getSubjectsForGrade(grade, schoolConfig);
  const gradeBands = schoolConfig ? getGradingBandsForGrade(grade, schoolConfig) : bands;
  const meritList = computeMeritList(cohort, examScores, examId, gradeBands, gradeSubs);
  const assessed = meritList.filter((m) => m.assessedCount > 0);
  const classSize = assessed.length || cohort.length;
  const classAveragePercent =
    assessed.length > 0
      ? Number((assessed.reduce((acc, e) => acc + e.meanScore, 0) / assessed.length).toFixed(1))
      : 0;

  const summaries = computeSubjectSummaries(cohort, examScores, examId, gradeBands, gradeSubs);
  const subjectAverages: Record<string, number> = {};
  for (const s of summaries) {
    if (s.learnersCount > 0) {
      subjectAverages[s.key] = s.meanMark;
    }
  }

  return {
    subjectAverages,
    classAveragePercent,
    classSize,
  };
}

export function computeSubjectAnalysis(
  allLearners: Learner[],
  exams: Exam[],
  scores: ScoreRecord[],
  grade: string,
  selectedExamId: string,
  bands: GradingBand[] = DEFAULT_GRADING_BANDS,
  schoolConfig?: Partial<SchoolConfig>
): {
  gradeSubjects: GradeSubjectItem[];
  relevantExams: Exam[];
  rankedSubjects: SubjectRankEntry[];
  timeSeries: SubjectTimeSeries[];
  previousExam: Exam | null;
} {
  const gradeSubjects = getSubjectsForGrade(grade, schoolConfig);
  const sortedExams = sortExamsChronologically(exams);

  // Determine cohort per exam
  const getCohortForExam = (examId: string) => {
    const examScores = scores.filter((s) => s.examId === examId);
    const byLearner = new Map(examScores.map((s) => [s.learnerId, s]));
    const cohort = allLearners.filter((l) => {
      const rec = byLearner.get(l.id);
      return rec ? (rec.gradeAtExam || l.grade) === grade : l.grade === grade;
    });
    return { cohort, examScores };
  };

  const relevantExams = sortedExams.filter((ex) => {
    const { examScores, cohort } = getCohortForExam(ex.id);
    const cohortIds = new Set(cohort.map((l) => l.id));
    const hasScores = examScores.some((s) => cohortIds.has(s.learnerId));
    return hasScores || ex.grades.includes(grade);
  });

  const activeIndex = relevantExams.findIndex((e) => e.id === selectedExamId);
  const previousExam = activeIndex > 0 ? relevantExams[activeIndex - 1] : null;

  // Compute time series across relevant exams
  const timeSeries: SubjectTimeSeries[] = gradeSubjects.map((sub) => {
    const pts = relevantExams.map((ex) => {
      const { cohort, examScores } = getCohortForExam(ex.id);
      const cohortIds = new Set(cohort.map((l) => l.id));
      const vals: number[] = [];
      for (const s of examScores) {
        if (!cohortIds.has(s.learnerId)) continue;
        const v = getScoreValue(s, sub.key);
        if (v !== null) vals.push(v);
      }
      const meanMark = vals.length > 0 ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : null;
      return {
        examId: ex.id,
        examName: ex.name,
        term: ex.term,
        year: ex.year,
        meanMark,
        learnersCount: vals.length,
      };
    });
    return {
      key: sub.key,
      label: sub.label,
      shortLabel: sub.shortLabel,
      points: pts,
    };
  });

  const { cohort: activeCohort, examScores: activeExamScores } = getCohortForExam(selectedExamId);
  const activeLearnerById = new Map(activeCohort.map((l) => [l.id, l]));

  const prevMeanByKey = new Map<string, number>();
  if (previousExam) {
    const { cohort: prevCohort, examScores: prevScores } = getCohortForExam(previousExam.id);
    const prevSummaries = computeSubjectSummaries(prevCohort, prevScores, previousExam.id, bands, gradeSubjects);
    for (const ps of prevSummaries) {
      if (ps.learnersCount > 0) prevMeanByKey.set(ps.key, ps.meanMark);
    }
  }

  const rawEntries: Omit<SubjectRankEntry, 'rank'>[] = gradeSubjects.map((sub) => {
    const scoredPairs: { learner: Learner; score: number }[] = [];
    for (const rec of activeExamScores) {
      const learner = activeLearnerById.get(rec.learnerId);
      if (!learner) continue;
      const v = getScoreValue(rec, sub.key);
      if (v !== null) scoredPairs.push({ learner, score: v });
    }
    scoredPairs.sort((a, b) => b.score - a.score || a.learner.name.localeCompare(b.learner.name));
    const count = scoredPairs.length;
    const meanMark =
      count > 0 ? Number((scoredPairs.reduce((acc, p) => acc + p.score, 0) / count).toFixed(2)) : 0;
    const topScore = scoredPairs[0]?.score;
    const bestLearners =
      topScore !== undefined ? scoredPairs.filter((p) => p.score === topScore) : [];

    const prevMeanMark = prevMeanByKey.has(sub.key) ? prevMeanByKey.get(sub.key)! : null;
    const meanDelta =
      count > 0 && prevMeanMark !== null ? Number((meanMark - prevMeanMark).toFixed(2)) : null;

    let trend: SubjectRankEntry['trend'] = 'First Exam';
    if (meanDelta !== null) {
      if (meanDelta > 0.5) trend = 'Improved';
      else if (meanDelta < -0.5) trend = 'Declining';
      else trend = 'Stable';
    }

    return {
      key: sub.key,
      label: sub.label,
      shortLabel: sub.shortLabel,
      learnersCount: count,
      meanMark,
      prevMeanMark,
      meanDelta,
      trend,
      band: count > 0 ? resolveBand(meanMark, bands) : null,
      bestLearners,
    };
  });

  rawEntries.sort((a, b) => {
    if (a.learnersCount === 0 && b.learnersCount > 0) return 1;
    if (b.learnersCount === 0 && a.learnersCount > 0) return -1;
    if (b.meanMark !== a.meanMark) return b.meanMark - a.meanMark;
    return a.label.localeCompare(b.label);
  });

  let currentRank = 1;
  const rankedSubjects: SubjectRankEntry[] = rawEntries.map((entry, idx) => {
    if (entry.learnersCount === 0) {
      return { ...entry, rank: 0 };
    }
    if (idx > 0 && rawEntries[idx - 1].learnersCount > 0) {
      if (entry.meanMark === rawEntries[idx - 1].meanMark) {
        return { ...entry, rank: currentRank };
      }
      currentRank = idx + 1;
    } else {
      currentRank = idx + 1;
    }
    return { ...entry, rank: currentRank };
  });

  return {
    gradeSubjects,
    relevantExams,
    rankedSubjects,
    timeSeries,
    previousExam,
  };
}

export function getSubjectLabelByKey(key: string): string {
  return ALL_CATALOG_SUBJECTS.find((s) => s.key === key)?.label ?? key;
}

export function makeCombinedSubjectKey(keys: BuiltInSubjectKey[]): string {
  return `comb_${keys.join('_')}`.slice(0, 60);
}
