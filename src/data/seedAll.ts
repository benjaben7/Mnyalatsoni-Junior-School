import { ADMIN_EMAIL, SCHOOL_CONFIG_ID } from '../firebase';
import {
  DEFAULT_GRADING_BANDS,
  DEFAULT_KPSEA_GRADING_BANDS,
  Exam,
  Learner,
  SchoolConfig,
  ScoreRecord,
} from '../types';
import {
  CompactScoreRow,
  GRADE7_ET1_ROWS,
  GRADE7_ET2_ROWS,
  GRADE7_KNEC_ROWS,
  GRADE7_LEARNERS,
  GRADE7_MT2_ROWS,
  GRADE7_T3_ROWS,
} from './seedGrade7';
import {
  GRADE8_KNEC_ROWS,
  GRADE8_LEARNERS,
  GRADE8_MT2_ROWS,
  GRADE8_T3_ROWS,
} from './seedGrade8';
import {
  GRADE9_ET2_ROWS,
  GRADE9_LEARNERS,
  GRADE9_MT2_ROWS,
  GRADE9_T3_ROWS,
} from './seedGrade9';
import { REGISTER_METADATA_BY_ID } from './seedRegisterMetadata';

export const SEED_SCHOOL_CONFIG: Omit<SchoolConfig, 'updatedAt'> = {
  id: SCHOOL_CONFIG_ID,
  name: 'Mnyalatsoni Junior School',
  address: 'P.O BOX 57, KWALE',
  email: 'mnyalatsonijuniorschool@gmail.com',
  phone: '0141689309',
  motto: 'EDUCATION FOR EXCELLENCE',
  academicYear: 2026,
  termClosingDate: '2026-10-30',
  nextOpeningDate: '2027-01-05',
  hoiName: 'Head of Institution',
  gradingBands: DEFAULT_GRADING_BANDS,
  primaryGradingBands: DEFAULT_KPSEA_GRADING_BANDS,
  adminEmail: ADMIN_EMAIL,
  staffEmails: [],
  seeded: true,
};

export const SEED_EXAMS: Omit<Exam, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'exam_et1_2026',
    name: 'End Term 1',
    term: 'Term 1',
    year: 2026,
    order: 1,
    closingDate: '2026-04-03',
    nextOpeningDate: '2026-04-27',
    grades: ['Grade 7', 'Grade 8', 'Grade 9'],
    adminEmail: ADMIN_EMAIL,
    staffEmails: [],
  },
  {
    id: 'exam_mt2_2026',
    name: 'Mid Term 2',
    term: 'Term 2',
    year: 2026,
    order: 2,
    closingDate: '2026-06-26',
    nextOpeningDate: '2026-07-06',
    grades: ['Grade 7', 'Grade 8', 'Grade 9'],
    adminEmail: ADMIN_EMAIL,
    staffEmails: [],
  },
  {
    id: 'exam_et2_2026',
    name: 'End Term 2',
    term: 'Term 2',
    year: 2026,
    order: 3,
    closingDate: '2026-08-07',
    nextOpeningDate: '2026-08-31',
    grades: ['Grade 7', 'Grade 8', 'Grade 9'],
    adminEmail: ADMIN_EMAIL,
    staffEmails: [],
  },
  {
    id: 'exam_t3_2026',
    name: 'Opener Term 3',
    term: 'Term 3',
    year: 2026,
    order: 4,
    closingDate: '2026-10-30',
    nextOpeningDate: '2027-01-05',
    grades: ['Grade 7', 'Grade 8', 'Grade 9'],
    adminEmail: ADMIN_EMAIL,
    staffEmails: [],
  },
  {
    id: 'exam_knec_2026',
    name: 'KNEC SBA End of Year',
    term: 'Term 3',
    year: 2026,
    order: 5,
    closingDate: '2026-11-25',
    nextOpeningDate: '2027-01-05',
    grades: ['Grade 7', 'Grade 8', 'Grade 9'],
    adminEmail: ADMIN_EMAIL,
    staffEmails: [],
  },
];

export const SEED_LEARNERS: Omit<Learner, 'createdAt' | 'updatedAt'>[] = [
  ...GRADE7_LEARNERS.map((l) => {
    const meta = REGISTER_METADATA_BY_ID.get(l.id);
    return {
      id: l.id,
      name: meta?.fullName ?? l.name,
      grade: 'Grade 7',
      gender: meta?.gender ?? ('Unspecified' as const),
      assessmentNo: meta?.assessmentNo ?? '',
      parentPhone: meta?.parentPhone ?? '',
      residence: meta?.residence ?? ('Day' as const),
      status: 'active' as const,
      adminEmail: ADMIN_EMAIL,
      staffEmails: [],
    };
  }),
  ...GRADE8_LEARNERS.map((l) => {
    const meta = REGISTER_METADATA_BY_ID.get(l.id);
    return {
      id: l.id,
      name: meta?.fullName ?? l.name,
      grade: 'Grade 8',
      gender: meta?.gender ?? ('Unspecified' as const),
      assessmentNo: meta?.assessmentNo ?? '',
      parentPhone: meta?.parentPhone ?? '',
      residence: meta?.residence ?? ('Day' as const),
      status: 'active' as const,
      adminEmail: ADMIN_EMAIL,
      staffEmails: [],
    };
  }),
  ...GRADE9_LEARNERS.map((l) => ({
    id: l.id,
    name: l.name,
    grade: 'Grade 9',
    gender: l.gender ?? ('Unspecified' as const),
    assessmentNo: l.assessmentNo ?? '',
    parentPhone: '',
    residence: l.residence ?? ('Day' as const),
    status: 'active' as const,
    adminEmail: ADMIN_EMAIL,
    staffEmails: [],
  })),
];

function buildScoresForExam(
  rows: CompactScoreRow[],
  learnerLookup: Map<string, string>,
  examId: string,
  gradeAtExam: string
): Omit<ScoreRecord, 'updatedAt'>[] {
  return rows.map((row) => {
    const [name, eng, kis, mat, intSci, soc, agri, preTech, arts, cre, ire] = row;
    const learnerId = learnerLookup.get(name);
    if (!learnerId) {
      throw new Error(`Missing learner ID for ${name} in ${gradeAtExam} (${examId})`);
    }
    return {
      id: `${examId}_${learnerId}`,
      learnerId,
      examId,
      gradeAtExam,
      eng,
      kis,
      mat,
      intSci,
      soc,
      agri,
      preTech,
      arts,
      cre,
      ire,
      adminEmail: ADMIN_EMAIL,
      staffEmails: [],
    };
  });
}

const g7Lookup = new Map(GRADE7_LEARNERS.map((l) => [l.name, l.id]));
const g8Lookup = new Map(GRADE8_LEARNERS.map((l) => [l.name, l.id]));
const g9Lookup = new Map(GRADE9_LEARNERS.map((l) => [l.name, l.id]));

export const SEED_SCORES: Omit<ScoreRecord, 'updatedAt'>[] = [
  ...buildScoresForExam(GRADE7_ET1_ROWS, g7Lookup, 'exam_et1_2026', 'Grade 7'),
  ...buildScoresForExam(GRADE7_MT2_ROWS, g7Lookup, 'exam_mt2_2026', 'Grade 7'),
  ...buildScoresForExam(GRADE7_ET2_ROWS, g7Lookup, 'exam_et2_2026', 'Grade 7'),
  ...buildScoresForExam(GRADE7_T3_ROWS, g7Lookup, 'exam_t3_2026', 'Grade 7'),
  ...buildScoresForExam(GRADE7_KNEC_ROWS, g7Lookup, 'exam_knec_2026', 'Grade 7'),

  ...buildScoresForExam(GRADE8_MT2_ROWS, g8Lookup, 'exam_mt2_2026', 'Grade 8'),
  ...buildScoresForExam(GRADE8_T3_ROWS, g8Lookup, 'exam_t3_2026', 'Grade 8'),
  ...buildScoresForExam(GRADE8_KNEC_ROWS, g8Lookup, 'exam_knec_2026', 'Grade 8'),

  ...buildScoresForExam(GRADE9_MT2_ROWS, g9Lookup, 'exam_mt2_2026', 'Grade 9'),
  ...buildScoresForExam(GRADE9_ET2_ROWS, g9Lookup, 'exam_et2_2026', 'Grade 9'),
  ...buildScoresForExam(GRADE9_T3_ROWS, g9Lookup, 'exam_t3_2026', 'Grade 9'),
];
