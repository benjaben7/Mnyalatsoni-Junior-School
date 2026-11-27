import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  MessageSquare,
  Trophy,
  Users,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { JUNIOR_GRADES, Learner, SchoolSection } from '../types';
import {
  canTeacherManageGradeLearners,
  getAllowedGradesForAccess,
  getAllowedSubjectsForGradeAccess,
} from '../utils/authUtils';
import {
  bandBadgeClass,
  computeMeritList,
  computeSubjectAnalysis,
  filterExamsForGrade,
  getAssignedTeacherForSubject,
  getClassTeacherForGrade,
  getEnabledPrimaryGrades,
  getGradingBandsForGrade,
  getSubjectsForGrade,
  isJuniorGrade,
  isPrimaryGrade,
  resolveBand,
  sortExamsChronologically,
} from '../utils/grading';
import {
  GenderRatioPieChart,
  RecentExamMeanPoint,
  RecentExamPerformanceChart,
} from './PerformanceChart';

export type DashboardTargetTab =
  | 'dashboard'
  | 'merit'
  | 'subjects'
  | 'progress'
  | 'learners'
  | 'upload'
  | 'publish'
  | 'reports'
  | 'sms'
  | 'teachers'
  | 'settings';

interface Props {
  selectedGrade: string;
  onNavigate: (tab: DashboardTargetTab, grade?: string, nextSection?: SchoolSection) => void;
  onSelectLearner: (learner: Learner) => void;
}

export const DashboardView: React.FC<Props> = ({
  selectedGrade,
  onNavigate,
  onSelectLearner,
}) => {
  const { learners, exams, scores, teachers, schoolConfig, access } = usePortal();
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [gradeBoardFilter, setGradeBoardFilter] = useState<'all' | 'junior' | 'primary'>('all');
  const [subjectRankGradeOverride, setSubjectRankGradeOverride] = useState<string>('');

  const enabledPrimaryGrades = useMemo(
    () => getEnabledPrimaryGrades(schoolConfig, learners),
    [schoolConfig, learners]
  );

  const allActiveGrades = useMemo(() => {
    const set = new Set<string>([...enabledPrimaryGrades, ...JUNIOR_GRADES]);
    for (const l of learners) {
      if (l.grade && !l.grade.startsWith('Graduated') && l.status === 'active') {
        set.add(l.grade);
      }
    }
    return getAllowedGradesForAccess(Array.from(set), access);
  }, [enabledPrimaryGrades, learners, access]);

  const canManageLearners = canTeacherManageGradeLearners(access, selectedGrade);

  // Active school-wide enrollment & section distribution
  const allActiveLearners = useMemo(
    () => learners.filter((l) => l.status === 'active'),
    [learners]
  );

  const juniorActiveLearners = useMemo(
    () => allActiveLearners.filter((l) => isJuniorGrade(l.grade)),
    [allActiveLearners]
  );

  const primaryActiveLearners = useMemo(
    () => allActiveLearners.filter((l) => isPrimaryGrade(l.grade)),
    [allActiveLearners]
  );

  const schoolGenderStats = useMemo(() => {
    const countStats = (list: Learner[]) => {
      let boys = 0;
      let girls = 0;
      let unspecified = 0;
      let day = 0;
      let boarder = 0;
      for (const l of list) {
        if (l.gender === 'Male') boys++;
        else if (l.gender === 'Female') girls++;
        else unspecified++;
        if (l.residence === 'Boarder') boarder++;
        else day++;
      }
      return { total: list.length, boys, girls, unspecified, day, boarder };
    };
    return {
      whole: countStats(allActiveLearners),
      junior: countStats(juniorActiveLearners),
      primary: countStats(primaryActiveLearners),
    };
  }, [allActiveLearners, juniorActiveLearners, primaryActiveLearners]);

  const juniorSharePct =
    schoolGenderStats.whole.total > 0
      ? Math.round((schoolGenderStats.junior.total / schoolGenderStats.whole.total) * 100)
      : 0;
  const primarySharePct =
    schoolGenderStats.whole.total > 0 ? 100 - juniorSharePct : 0;

  // Selected Grade focus calculations
  const gradeLearners = useMemo(
    () => learners.filter((l) => l.grade === selectedGrade),
    [learners, selectedGrade]
  );

  const activeGradeLearners = useMemo(
    () => gradeLearners.filter((l) => l.status === 'active'),
    [gradeLearners]
  );

  const gradeExams = useMemo(() => {
    const matched = filterExamsForGrade(exams, selectedGrade);
    return sortExamsChronologically(matched.length > 0 ? matched : exams);
  }, [exams, selectedGrade]);

  const effectiveExamId = useMemo(() => {
    if (selectedExamId && gradeExams.some((e) => e.id === selectedExamId)) {
      return selectedExamId;
    }
    const gradeLearnerIds = new Set(gradeLearners.map((l) => l.id));
    const examsWithScores = gradeExams.filter((ex) =>
      scores.some((s) => s.examId === ex.id && gradeLearnerIds.has(s.learnerId))
    );
    return examsWithScores[examsWithScores.length - 1]?.id ?? gradeExams[gradeExams.length - 1]?.id ?? '';
  }, [selectedExamId, gradeExams, gradeLearners, scores]);

  const currentExam = useMemo(
    () => gradeExams.find((e) => e.id === effectiveExamId) ?? null,
    [gradeExams, effectiveExamId]
  );

  const gradeSubjects = useMemo(
    () => getSubjectsForGrade(selectedGrade, schoolConfig),
    [selectedGrade, schoolConfig]
  );

  const allowedSubjects = useMemo(
    () => getAllowedSubjectsForGradeAccess(selectedGrade, gradeSubjects, access),
    [selectedGrade, gradeSubjects, access]
  );

  const activeBands = useMemo(
    () => getGradingBandsForGrade(selectedGrade, schoolConfig),
    [selectedGrade, schoolConfig]
  );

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

  const assessedMerit = useMemo(
    () => meritList.filter((m) => m.assessedCount > 0),
    [meritList]
  );

  const gradeMeanScore = useMemo(() => {
    if (assessedMerit.length === 0) return 0;
    return Number(
      (assessedMerit.reduce((sum, e) => sum + e.meanScore, 0) / assessedMerit.length).toFixed(2)
    );
  }, [assessedMerit]);

  const gradeMeanBand = useMemo(
    () => (assessedMerit.length > 0 ? resolveBand(gradeMeanScore, activeBands) : null),
    [assessedMerit.length, gradeMeanScore, activeBands]
  );

  // Recent Exam Performance: last 3 published exams for the current grade
  const recentPublishedPoints = useMemo<RecentExamMeanPoint[]>(() => {
    const published = gradeExams.filter((e) => e.status === 'published').slice(-3);
    return published.map((ex) => {
      const mList = computeMeritList(
        gradeLearners,
        scores,
        ex.id,
        activeBands,
        gradeSubjects
      ).filter((m) => m.assessedCount > 0);
      const meanScore =
        mList.length > 0
          ? Number((mList.reduce((acc, item) => acc + item.meanScore, 0) / mList.length).toFixed(2))
          : null;
      const band = meanScore !== null ? resolveBand(meanScore, activeBands) : null;
      return {
        examId: ex.id,
        examName: ex.name,
        term: ex.term,
        year: ex.year,
        meanScore,
        assessedCount: mList.length,
        totalCount: activeGradeLearners.length,
        bandCode: band?.code,
      };
    });
  }, [gradeExams, gradeLearners, scores, activeBands, gradeSubjects, activeGradeLearners.length]);

  const publishedGrowthDelta = useMemo(() => {
    const valid = recentPublishedPoints.filter((p) => p.meanScore !== null);
    if (valid.length < 2) return null;
    const first = valid[0].meanScore!;
    const last = valid[valid.length - 1].meanScore!;
    return Number((last - first).toFixed(2));
  }, [recentPublishedPoints]);

  const submittedInCurrentExam = useMemo(() => {
    if (!currentExam) return 0;
    return allowedSubjects.filter(
      (sub) => Boolean(currentExam.submissions?.[`${selectedGrade}::${sub.key}`])
    ).length;
  }, [currentExam, allowedSubjects, selectedGrade]);

  const showTopPerformersPanel = access.canViewMerit || access.canViewLearnerProgress;

  // Auto-updating Class Means & Top Performers in EACH Grade (Latest Examination)
  const gradeInsights = useMemo(() => {
    return allActiveGrades.map((grade) => {
      const gLearners = learners.filter((l) => l.grade === grade);
      const gActive = gLearners.filter((l) => l.status === 'active');
      const gSection: SchoolSection = isPrimaryGrade(grade) ? 'primary' : 'junior';
      const gExams = sortExamsChronologically(filterExamsForGrade(exams, grade));
      const examPool = gExams.length > 0 ? gExams : sortExamsChronologically(exams);
      const gIds = new Set(gLearners.map((l) => l.id));
      const withScores = examPool.filter((ex) =>
        scores.some((s) => s.examId === ex.id && gIds.has(s.learnerId))
      );
      const latestEx = withScores[withScores.length - 1] ?? examPool[examPool.length - 1] ?? null;
      const gSubs = getSubjectsForGrade(grade, schoolConfig);
      const gBands = getGradingBandsForGrade(grade, schoolConfig);
      const gMerit = latestEx
        ? computeMeritList(gLearners, scores, latestEx.id, gBands, gSubs).filter(
            (m) => m.assessedCount > 0
          )
        : [];
      const mean =
        gMerit.length > 0
          ? Number((gMerit.reduce((acc, m) => acc + m.meanScore, 0) / gMerit.length).toFixed(1))
          : 0;
      const band = gMerit.length > 0 ? resolveBand(mean, gBands) : null;
      const classTeacher = getClassTeacherForGrade(teachers, grade);

      return {
        grade,
        section: gSection,
        activeCount: gActive.length,
        boys: gActive.filter((l) => l.gender === 'Male').length,
        girls: gActive.filter((l) => l.gender === 'Female').length,
        latestExam: latestEx,
        assessedCount: gMerit.length,
        mean,
        band,
        topPerformers: gMerit.slice(0, 3),
        classTeacherName: classTeacher?.name ?? 'Unassigned',
      };
    });
  }, [allActiveGrades, learners, exams, scores, schoolConfig, teachers]);

  const filteredGradeInsights = useMemo(() => {
    if (gradeBoardFilter === 'all') return gradeInsights;
    return gradeInsights.filter((g) => g.section === gradeBoardFilter);
  }, [gradeInsights, gradeBoardFilter]);

  // Section mean summaries (weighted by assessed grades)
  const sectionMeanStats = useMemo(() => {
    const calcAvg = (sec: SchoolSection) => {
      const items = gradeInsights.filter((g) => g.section === sec && g.assessedCount > 0);
      if (items.length === 0) return null;
      return Number((items.reduce((acc, i) => acc + i.mean, 0) / items.length).toFixed(1));
    };
    return {
      juniorMean: calcAvg('junior'),
      primaryMean: calcAvg('primary'),
    };
  }, [gradeInsights]);

  // Latest Exam Subject Ranks (for selectedGrade or quick-switched grade)
  const subjectRankGrade = useMemo(() => {
    if (subjectRankGradeOverride && allActiveGrades.includes(subjectRankGradeOverride)) {
      return subjectRankGradeOverride;
    }
    return selectedGrade;
  }, [subjectRankGradeOverride, allActiveGrades, selectedGrade]);

  const subjectRankLatestExam = useMemo(() => {
    const matched = sortExamsChronologically(filterExamsForGrade(exams, subjectRankGrade));
    const pool = matched.length > 0 ? matched : sortExamsChronologically(exams);
    const gIds = new Set(learners.filter((l) => l.grade === subjectRankGrade).map((l) => l.id));
    const withScores = pool.filter((ex) =>
      scores.some((s) => s.examId === ex.id && gIds.has(s.learnerId))
    );
    return withScores[withScores.length - 1] ?? pool[pool.length - 1] ?? null;
  }, [exams, learners, scores, subjectRankGrade]);

  const subjectRankAnalysis = useMemo(() => {
    if (!subjectRankLatestExam) return [];
    const gExams = sortExamsChronologically(filterExamsForGrade(exams, subjectRankGrade));
    const bands = getGradingBandsForGrade(subjectRankGrade, schoolConfig);
    const raw = computeSubjectAnalysis(
      learners,
      gExams.length > 0 ? gExams : exams,
      scores,
      subjectRankGrade,
      subjectRankLatestExam.id,
      bands,
      schoolConfig
    );
    const allSubs = getSubjectsForGrade(subjectRankGrade, schoolConfig);
    const allowedKeys = new Set(
      getAllowedSubjectsForGradeAccess(subjectRankGrade, allSubs, access).map((s) => s.key)
    );
    const restricted =
      !access.isAdmin &&
      !access.canManageAllLearners &&
      access.assignedClassGrade !== subjectRankGrade;

    const list = restricted
      ? raw.rankedSubjects.filter((s) => allowedKeys.has(s.key))
      : raw.rankedSubjects;
    return list.filter((s) => s.learnersCount > 0);
  }, [subjectRankLatestExam, exams, subjectRankGrade, schoolConfig, learners, scores, access]);

  const hasJuniorGrades = gradeInsights.some((g) => g.section === 'junior');
  const hasPrimaryGrades = gradeInsights.some((g) => g.section === 'primary');

  return (
    <div className="space-y-5">
      {/* Compact Workspace Toolbar */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-white">{selectedGrade}</span>
            <span className="text-navy-600" aria-hidden="true">·</span>
            <span className="text-xs text-slate-400">
              {isPrimaryGrade(selectedGrade) ? 'Primary (KPSEA 4-Band)' : 'Junior School (KJSEA 8-Band)'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="dash-exam-select" className="text-xs font-medium text-slate-300 whitespace-nowrap">
              Exam:
            </label>
            <select
              id="dash-exam-select"
              value={effectiveExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-medium border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
            >
              {gradeExams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.term} {ex.year})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('upload', selectedGrade)}
            className="px-3 py-1.5 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Enter Marks
          </button>
          {(access.isAdmin || access.canPublishExams || access.canManageExams) && (
            <button
              type="button"
              onClick={() => onNavigate('publish', selectedGrade)}
              className="px-3 py-1.5 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800 whitespace-nowrap"
            >
              Publish Exams
            </button>
          )}
          {access.canViewReports && (
            <button
              type="button"
              onClick={() => onNavigate('reports', selectedGrade)}
              className="px-3 py-1.5 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-sky-400" />
              Reports
            </button>
          )}
          {access.canSendSms && (
            <button
              type="button"
              onClick={() => onNavigate('sms', selectedGrade)}
              className="px-3 py-1.5 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
              SMS Parents
            </button>
          )}
        </div>
      </div>

      {/* School & Section Distribution KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* KPI 1: Whole School Enrollment */}
        <div className="bg-navy-850 border border-navy-700 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400">Total Learners Enrolled</span>
              <Users className="w-4 h-4 text-sky-400 shrink-0" />
            </div>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-2xl font-bold font-mono-num text-white">
                {schoolGenderStats.whole.total}
              </span>
              <span className="text-[11px] text-slate-400 font-mono-num">
                {schoolGenderStats.whole.boys} Boys · {schoolGenderStats.whole.girls} Girls
              </span>
            </div>
            <div className="mt-2.5 space-y-1">
              <div className="h-2 bg-navy-950 rounded-full overflow-hidden flex">
                <div
                  className="bg-navy-500 h-full"
                  style={{ width: `${juniorSharePct}%` }}
                  title={`Junior School: ${juniorSharePct}%`}
                />
                <div
                  className="bg-sky-400 h-full"
                  style={{ width: `${primarySharePct}%` }}
                  title={`Primary School: ${primarySharePct}%`}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300 font-mono-num">
                <span>JS {juniorSharePct}%</span>
                <span>PRI {primarySharePct}%</span>
              </div>
            </div>
          </div>
          {canManageLearners && (
            <button
              type="button"
              onClick={() => onNavigate('learners', selectedGrade)}
              className="mt-3 pt-2 border-t border-navy-700 text-[11px] font-semibold text-sky-300 hover:text-sky-200 inline-flex items-center justify-between w-full"
            >
              <span>Manage Register</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* KPI 2: Junior School Distribution */}
        <div className="bg-navy-850 border border-navy-700 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400">Junior School (Grades 7–9)</span>
              <GraduationCap className="w-4 h-4 text-sky-400 shrink-0" />
            </div>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-2xl font-bold font-mono-num text-white">
                {schoolGenderStats.junior.total}
              </span>
              <span className="text-[11px] text-slate-400 font-mono-num">
                {schoolGenderStats.junior.boys}B / {schoolGenderStats.junior.girls}G
              </span>
            </div>
            <div className="text-[11px] text-slate-300 mt-1.5 font-mono-num">
              {schoolGenderStats.junior.day} Day · {schoolGenderStats.junior.boarder} Boarders
            </div>
            <div className="text-[11px] text-slate-300 mt-0.5 font-mono-num">
              Latest JS Mean:{' '}
              <strong className="text-white">
                {sectionMeanStats.juniorMean !== null ? `${sectionMeanStats.juniorMean}%` : '—'}
              </strong>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('merit', 'Grade 7', 'junior')}
            className="mt-3 pt-2 border-t border-navy-700 text-[11px] font-semibold text-sky-300 hover:text-sky-200 inline-flex items-center justify-between w-full"
          >
            <span>Open Junior School</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {/* KPI 3: Primary School Distribution */}
        <div className="bg-navy-850 border border-navy-700 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400">Primary School (Grades 1–6)</span>
              <BookOpen className="w-4 h-4 text-sky-400 shrink-0" />
            </div>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-2xl font-bold font-mono-num text-white">
                {schoolGenderStats.primary.total}
              </span>
              <span className="text-[11px] text-slate-400 font-mono-num">
                {schoolGenderStats.primary.boys}B / {schoolGenderStats.primary.girls}G
              </span>
            </div>
            <div className="text-[11px] text-slate-300 mt-1.5 font-mono-num">
              {enabledPrimaryGrades.length} enabled grades · {schoolGenderStats.primary.day} Day
            </div>
            <div className="text-[11px] text-slate-300 mt-0.5 font-mono-num">
              Latest Primary Mean:{' '}
              <strong className="text-white">
                {sectionMeanStats.primaryMean !== null ? `${sectionMeanStats.primaryMean}%` : '—'}
              </strong>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onNavigate(
                enabledPrimaryGrades.length > 0 ? 'merit' : 'settings',
                enabledPrimaryGrades[0] || undefined,
                enabledPrimaryGrades.length > 0 ? 'primary' : undefined
              )
            }
            className="mt-3 pt-2 border-t border-navy-700 text-[11px] font-semibold text-sky-300 hover:text-sky-200 inline-flex items-center justify-between w-full"
          >
            <span>{enabledPrimaryGrades.length > 0 ? 'Open Primary School' : 'Configure Primary Grades'}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {/* KPI 4: Selected Grade Mean & Mark Submissions */}
        <div className="bg-navy-850 border border-navy-700 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400">{selectedGrade} Exam Summary</span>
              <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
            </div>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-2xl font-bold font-mono-num text-white">
                {assessedMerit.length > 0 ? `${gradeMeanScore}%` : '—'}
              </span>
              {gradeMeanBand && (
                <span className="text-xs font-bold text-sky-300 font-mono-num">
                  {gradeMeanBand.code}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-300 mt-1.5 font-mono-num">
              {activeGradeLearners.length} learners · {assessedMerit.length} assessed
            </div>
            <div className="text-[11px] text-slate-300 mt-0.5 font-mono-num">
              {submittedInCurrentExam}/{allowedSubjects.length} subject mark lists submitted
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(access.canViewMerit ? 'merit' : 'upload', selectedGrade)}
            className="mt-3 pt-2 border-t border-navy-700 text-[11px] font-semibold text-sky-300 hover:text-sky-200 inline-flex items-center justify-between w-full"
          >
            <span>{access.canViewMerit ? 'Open Merit List' : 'Open Marks Sheet'}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Analytics Row 1: Boys vs Girls Pie Charts (Whole School, JS, Primary) + Recent Exam Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left 7 Cols: Boys vs Girls Ratio Pie Charts */}
        <div className="lg:col-span-7 bg-navy-850 border border-navy-700 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-navy-700">
            <div>
              <h2 className="text-sm font-bold text-white">
                Boys vs Girls Enrollment Ratio
              </h2>
              <p className="text-[11px] text-slate-400">
                Gender balance across Whole School, Junior School (7–9), and Primary School (1–6)
              </p>
            </div>
            <span className="text-[11px] font-mono-num font-semibold text-sky-300">
              Total Active: {schoolGenderStats.whole.total}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-navy-700 pt-2">
            <GenderRatioPieChart
              title="Whole School"
              subtitle="All Enrolled Grades"
              boys={schoolGenderStats.whole.boys}
              girls={schoolGenderStats.whole.girls}
              unspecified={schoolGenderStats.whole.unspecified}
            />
            <GenderRatioPieChart
              title="Junior School (JS)"
              subtitle="Grades 7–9"
              boys={schoolGenderStats.junior.boys}
              girls={schoolGenderStats.junior.girls}
              unspecified={schoolGenderStats.junior.unspecified}
            />
            <GenderRatioPieChart
              title="Primary School (PRI)"
              subtitle="Grades 1–6"
              boys={schoolGenderStats.primary.boys}
              girls={schoolGenderStats.primary.girls}
              unspecified={schoolGenderStats.primary.unspecified}
            />
          </div>
        </div>

        {/* Right 5 Cols: Recent Exam Performance (Last 3 Published Exams) */}
        <div className="lg:col-span-5 bg-navy-850 border border-navy-700 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <h2 className="text-sm font-bold text-white">
                Recent Exam Performance — {selectedGrade}
              </h2>
              <p className="text-[11px] text-slate-400">
                Mean across last 3 published exams ({recentPublishedPoints.length} published)
              </p>
            </div>
            <div className="flex items-center gap-2">
              {recentPublishedPoints.length === 0 && (access.isAdmin || access.canPublishExams) && (
                <button
                  type="button"
                  onClick={() => onNavigate('publish', selectedGrade)}
                  className="text-[11px] font-semibold text-sky-300 hover:underline whitespace-nowrap"
                >
                  Publish Exams →
                </button>
              )}
              {publishedGrowthDelta !== null && (
                <span
                  className={`px-2 py-0.5 rounded border text-[11px] font-semibold font-mono-num inline-flex items-center gap-1 ${
                    publishedGrowthDelta >= 0
                      ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                      : 'bg-rose-950/70 text-rose-300 border-rose-700/60'
                  }`}
                >
                  {publishedGrowthDelta >= 0 ? (
                    <ArrowUpRight className="w-3 h-3" />
                  ) : (
                    <ArrowDownRight className="w-3 h-3" />
                  )}
                  {publishedGrowthDelta > 0 ? `+${publishedGrowthDelta}%` : `${publishedGrowthDelta}%`}
                </span>
              )}
            </div>
          </div>

          <RecentExamPerformanceChart points={recentPublishedPoints} gradeLabel={selectedGrade} />
        </div>
      </div>

      {/* Analytics Row 2: Top Performers in Each Grade & Class Means (Auto-updated on Latest Exam) */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-navy-700 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              Class Means &amp; Top Performers by Grade (Latest Examination)
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Live auto-updated class mean, band level, and leading learners per grade based on the latest recorded examination
            </p>
          </div>

          {hasJuniorGrades && hasPrimaryGrades && (
            <div className="flex items-center p-0.5 bg-navy-950 rounded-lg border border-navy-700">
              {(
                [
                  { id: 'all', label: 'All Grades' },
                  { id: 'junior', label: 'Junior (7–9)' },
                  { id: 'primary', label: 'Primary (1–6)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGradeBoardFilter(tab.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                    gradeBoardFilter === tab.id
                      ? 'bg-navy-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-navy-900 border-b border-navy-700 text-slate-300 text-[11px]">
                <th className="text-left font-semibold px-4 py-2.5">Grade &amp; Section</th>
                <th className="text-right font-semibold px-3 py-2.5">Enrolled (B/G)</th>
                <th className="text-left font-semibold px-3 py-2.5">Latest Exam</th>
                <th className="text-right font-semibold px-3 py-2.5">Class Mean</th>
                {showTopPerformersPanel && (
                  <th className="text-left font-semibold px-4 py-2.5">Top Performers (Auto-Updated)</th>
                )}
                <th className="text-left font-semibold px-3 py-2.5">Class Teacher</th>
                <th className="text-right font-semibold px-4 py-2.5">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-800">
              {filteredGradeInsights.length === 0 ? (
                <tr>
                  <td colSpan={showTopPerformersPanel ? 7 : 6} className="px-4 py-8 text-center text-slate-400">
                    No active grades available for this filter.
                  </td>
                </tr>
              ) : (
                filteredGradeInsights.map((row) => (
                  <tr
                    key={row.grade}
                    className={`hover:bg-navy-800/50 transition-colors ${
                      row.grade === selectedGrade ? 'bg-navy-800/70' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(access.canViewMerit ? 'merit' : 'upload', row.grade, row.section)
                        }
                        className="font-bold text-white hover:text-sky-300 text-left block"
                      >
                        {row.grade}
                      </button>
                      <span className="text-[11px] text-slate-400">
                        {row.section === 'primary' ? 'Primary (KPSEA)' : 'Junior (KJSEA)'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num whitespace-nowrap">
                      <span className="font-semibold text-white">{row.activeCount}</span>
                      <span className="text-[11px] text-slate-400 ml-1">
                        ({row.boys}/{row.girls})
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {row.latestExam ? (
                        <div>
                          <div className="font-medium text-slate-100">{row.latestExam.name}</div>
                          <div className="text-[11px] text-slate-400 font-mono-num">
                            {row.latestExam.term} {row.latestExam.year} · {row.assessedCount}/{row.activeCount} assessed
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num whitespace-nowrap">
                      {row.band ? (
                        <div className="inline-flex items-center gap-1.5">
                          <span className="text-sm font-bold text-white">{row.mean}%</span>
                          <span className={`px-1.5 py-0.5 text-[10.5px] font-bold rounded border ${bandBadgeClass(row.band.code)}`}>
                            {row.band.code}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500">No marks</span>
                      )}
                    </td>
                    {showTopPerformersPanel && (
                      <td className="px-4 py-2.5 min-w-[260px]">
                        {row.topPerformers.length === 0 ? (
                          <span className="text-[11px] text-slate-500">Awaiting marks entry</span>
                        ) : (
                          <div className="space-y-1">
                            {row.topPerformers.map((entry) => (
                              <div
                                key={entry.learner.id}
                                className="flex items-center justify-between gap-2 text-[11px]"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`font-mono-num font-bold shrink-0 ${
                                      entry.rank === 1 ? 'text-amber-400' : 'text-slate-400'
                                    }`}
                                  >
                                    #{entry.rank}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onSelectLearner(entry.learner)}
                                    className="font-semibold text-slate-100 hover:text-sky-300 hover:underline truncate text-left"
                                  >
                                    {entry.learner.name}
                                  </button>
                                </div>
                                <span className="font-mono-num text-slate-400 shrink-0">
                                  {entry.totalMarks}/{entry.maxMarks} ·{' '}
                                  <strong className="text-sky-300">
                                    {entry.overallBand?.code ?? '—'}
                                  </strong>
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-slate-300 whitespace-nowrap">
                      {row.classTeacherName}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2 text-[11px]">
                        {access.canViewMerit && (
                          <button
                            type="button"
                            onClick={() => onNavigate('merit', row.grade, row.section)}
                            className="text-sky-300 hover:text-sky-200 hover:underline font-semibold"
                          >
                            Merit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigate('upload', row.grade, row.section)}
                          className="text-slate-300 hover:text-sky-300 hover:underline font-medium"
                        >
                          Marks
                        </button>
                        {access.canViewReports && (
                          <button
                            type="button"
                            onClick={() => onNavigate('reports', row.grade, row.section)}
                            className="text-slate-300 hover:text-sky-300 hover:underline font-medium"
                          >
                            Reports
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Analytics Row 3: Subject Ranks as per Latest Examination */}
      {access.canViewSubjectAnalysis && (
        <div className="bg-navy-850 border border-navy-700 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-navy-700 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-sky-400" />
                Subject Ranks — {subjectRankGrade} (
                {subjectRankLatestExam
                  ? `${subjectRankLatestExam.name} ${subjectRankLatestExam.year}`
                  : 'Latest Examination'}
                )
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Learning areas ranked from highest to lowest class mean in the latest examination
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {allActiveGrades.length > 1 && (
                <div className="flex flex-wrap items-center p-0.5 bg-navy-950 rounded-lg border border-navy-700">
                  {allActiveGrades.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setSubjectRankGradeOverride(g)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                        subjectRankGrade === g
                          ? 'bg-navy-500 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    'subjects',
                    subjectRankGrade,
                    isPrimaryGrade(subjectRankGrade) ? 'primary' : 'junior'
                  )
                }
                className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Full Subject Analysis →
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-navy-900 border-b border-navy-700 text-slate-300 text-[11px]">
                  <th className="text-left font-semibold px-4 py-2 w-14">Rank</th>
                  <th className="text-left font-semibold px-3 py-2">Learning Area</th>
                  <th className="text-left font-semibold px-3 py-2 min-w-[170px]">Class Mean</th>
                  <th className="text-center font-semibold px-3 py-2">Level</th>
                  <th className="text-right font-semibold px-3 py-2">Assessed</th>
                  <th className="text-right font-semibold px-3 py-2">Top Score</th>
                  <th className="text-left font-semibold px-4 py-2">Subject Teacher</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-800">
                {subjectRankAnalysis.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                      No subject marks recorded yet for {subjectRankGrade}.
                    </td>
                  </tr>
                ) : (
                  subjectRankAnalysis.map((sub, idx) => {
                    const teacher = getAssignedTeacherForSubject(
                      teachers,
                      subjectRankGrade,
                      sub.key
                    );
                    const delta = sub.meanDelta;
                    const topScore = sub.bestLearners[0]?.score ?? null;
                    return (
                      <tr key={sub.key} className="hover:bg-navy-800/50 transition-colors">
                        <td className="px-4 py-2 font-mono-num font-bold text-sky-300">
                          {sub.rank > 0 ? `#${sub.rank}` : `#${idx + 1}`}
                        </td>
                        <td className="px-3 py-2 font-semibold text-white whitespace-nowrap">
                          {sub.label}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2.5">
                            <div className="flex-1 h-2 bg-navy-950 rounded-full overflow-hidden max-w-[140px]">
                              <div
                                className="h-full bg-sky-400 rounded-full"
                                style={{ width: `${Math.min(100, sub.meanMark)}%` }}
                              />
                            </div>
                            <span className="font-mono-num font-bold text-white w-12 text-right">
                              {sub.learnersCount > 0 ? `${sub.meanMark.toFixed(1)}%` : '—'}
                            </span>
                            {delta !== null && (
                              <span
                                className={`font-mono-num text-[11px] font-semibold ${
                                  delta > 0
                                    ? 'text-emerald-400'
                                    : delta < 0
                                    ? 'text-rose-400'
                                    : 'text-slate-500'
                                }`}
                              >
                                {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-center">
                          {sub.band ? (
                            <span
                              className={`inline-block px-2 py-0.5 text-[10.5px] font-bold rounded border font-mono-num ${bandBadgeClass(
                                sub.band.code
                              )}`}
                            >
                              {sub.band.code}
                            </span>
                          ) : (
                            <span className="text-slate-500 font-mono-num">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num text-slate-300">
                          {sub.learnersCount}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num font-semibold text-sky-300">
                          {topScore !== null ? `${topScore}%` : '—'}
                        </td>
                        <td className="px-4 py-2 text-slate-300 whitespace-nowrap">
                          {teacher?.name || <span className="text-slate-500">Unassigned</span>}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
