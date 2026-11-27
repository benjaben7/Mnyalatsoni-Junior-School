import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Learner } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedRegisterRow {
  name: string;
  assessmentNo: string;
  gender: 'Male' | 'Female' | 'Unspecified';
  residence: 'Boarder' | 'Day';
  parentPhone: string;
  status: 'active' | 'inactive' | 'dismissed';
  detectedGrade?: string;
}

function normalizeNameKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseGender(val: string): 'Male' | 'Female' | 'Unspecified' {
  const v = val.trim().toLowerCase();
  if (v === 'male' || v === 'm' || v === 'boy' || v === 'boys') return 'Male';
  if (v === 'female' || v === 'f' || v === 'girl' || v === 'girls') return 'Female';
  return 'Unspecified';
}

function parseResidence(val: string): 'Boarder' | 'Day' {
  const v = val.trim().toLowerCase();
  if (v.includes('board')) return 'Boarder';
  return 'Day';
}

function parseStatus(val: string): 'active' | 'inactive' | 'dismissed' {
  const v = val.trim().toLowerCase();
  if (v.includes('dismiss')) return 'dismissed';
  if (v.includes('inact')) return 'inactive';
  return 'active';
}

function cleanDash(val: string): string {
  const t = val.trim();
  if (!t || t === '—' || t === '–' || t === '-' || t === 'N/A' || t === 'n/a') return '';
  return t;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

export function parseLearnersCsv(text: string): ParsedRegisterRow[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCellsRaw = splitCsvLine(lines[0]);
  const firstCells = firstCellsRaw.map((c) => c.toLowerCase());
  const hasHeader = firstCells.some(
    (c) =>
      c.includes('name') ||
      c.includes('learner') ||
      c.includes('assessment') ||
      c.includes('phone') ||
      c.includes('gender') ||
      c === 'sex'
  );

  const findCol = (patterns: string[]): number =>
    firstCells.findIndex((c) => patterns.some((p) => c.includes(p)));

  let nameIdx = 0;
  let assIdx = -1;
  let genderIdx = -1;
  let resIdx = -1;
  let phoneIdx = -1;
  let statusIdx = -1;
  let gradeIdx = -1;

  if (hasHeader) {
    nameIdx = Math.max(0, findCol(['full name', 'learner', 'name']));
    assIdx = findCol(['assessment', 'ass no', 'ass_no', 'knec']);
    genderIdx = findCol(['gender', 'sex']);
    resIdx = findCol(['residence', 'boarder', 'day']);
    phoneIdx = findCol(['phone', 'tel', 'contact', 'mobile']);
    statusIdx = findCol(['status']);
    gradeIdx = findCol(['class', 'grade']);
  } else {
    // Headerless upload: detect 2-column (Name, Gender) vs full register order
    const secondCellGender = parseGender(cleanDash(firstCellsRaw[1] ?? '')) !== 'Unspecified';
    if (firstCellsRaw.length <= 2 || secondCellGender) {
      nameIdx = 0;
      genderIdx = 1;
      assIdx = firstCellsRaw.length > 2 ? 2 : -1;
      resIdx = firstCellsRaw.length > 3 ? 3 : -1;
      phoneIdx = firstCellsRaw.length > 4 ? 4 : -1;
      statusIdx = firstCellsRaw.length > 5 ? 5 : -1;
    } else {
      nameIdx = 0;
      assIdx = 1;
      genderIdx = 2;
      resIdx = 3;
      phoneIdx = 4;
      statusIdx = 5;
    }
  }

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const rows: ParsedRegisterRow[] = [];

  for (const line of dataLines) {
    const cells = splitCsvLine(line);
    const rawName = cleanDash(cells[nameIdx] ?? '');
    if (!rawName || /^\d+$/.test(rawName)) continue;

    rows.push({
      name: rawName,
      assessmentNo: assIdx >= 0 ? cleanDash(cells[assIdx] ?? '') : '',
      gender: genderIdx >= 0 ? parseGender(cleanDash(cells[genderIdx] ?? '')) : 'Unspecified',
      residence: resIdx >= 0 ? parseResidence(cleanDash(cells[resIdx] ?? '')) : 'Day',
      parentPhone: phoneIdx >= 0 ? cleanDash(cells[phoneIdx] ?? '') : '',
      status: statusIdx >= 0 ? parseStatus(cleanDash(cells[statusIdx] ?? '')) : 'active',
      detectedGrade: gradeIdx >= 0 ? cleanDash(cells[gradeIdx] ?? '') || undefined : undefined,
    });
  }

  return rows;
}

interface PdfTextToken {
  str: string;
  x: number;
  y: number;
}

function parsePdfRowTokens(tokens: PdfTextToken[]): ParsedRegisterRow | null {
  const joined = tokens.map((t) => t.str).join(' ').replace(/\s+/g, ' ').trim();
  if (!joined) return null;

  const lower = joined.toLowerCase();
  if (
    lower.includes('mnyalatsoni') ||
    lower.includes('admitted learners register') ||
    lower.includes('p.o box') ||
    lower.includes('assessment no') ||
    lower.includes('full name') ||
    lower.includes('parent phone') ||
    /^page\s+\d+\s+of\s+\d+$/i.test(joined) ||
    /^learners:\s*\d+/i.test(joined)
  ) {
    return null;
  }

  // Split row tokens into cleaned individual segments
  const parts = tokens
    .map((t) => t.str.trim())
    .filter((s) => s.length > 0 && s !== '—' && s !== '–' && s !== '-');

  if (parts.length === 0) return null;

  // Strip leading row serial number (e.g. "1", "23", "1.")
  if (/^\d{1,3}\.?$/.test(parts[0])) {
    parts.shift();
  }
  if (parts.length === 0) return null;

  let assessmentNo = '';
  let gender: 'Male' | 'Female' | 'Unspecified' = 'Unspecified';
  let residence: 'Boarder' | 'Day' = 'Day';
  let parentPhone = '';
  let status: 'active' | 'inactive' | 'dismissed' = 'active';
  let detectedGrade: string | undefined;

  const nameTokens: string[] = [];

  for (const seg of parts) {
    const segTrim = seg.trim();
    const segLow = segTrim.toLowerCase();

    if (/^grade\s*[1-9]$/i.test(segTrim)) {
      const m = segTrim.match(/[1-9]/);
      if (m) detectedGrade = `Grade ${m[0]}`;
      continue;
    }

    if (segLow === 'male' || segLow === 'female') {
      gender = segLow === 'male' ? 'Male' : 'Female';
      continue;
    }

    if (segLow === 'day' || segLow === 'boarder') {
      residence = segLow === 'boarder' ? 'Boarder' : 'Day';
      continue;
    }

    if (segLow === 'active' || segLow === 'inactive' || segLow === 'dismissed') {
      status = segLow as 'active' | 'inactive' | 'dismissed';
      continue;
    }

    // Assessment Number (e.g. B00357238, A002752350, B00169993040)
    if (!assessmentNo && /^[AB]\d{6,14}$/i.test(segTrim)) {
      assessmentNo = segTrim.toUpperCase();
      continue;
    }

    // Phone number (e.g. 0712345678, 0116003861, +254712345678)
    const phoneDigits = segTrim.replace(/[\s\-()]/g, '');
    if (/^(?:\+?254|0)\d{8,10}$/.test(phoneDigits)) {
      if (!parentPhone) parentPhone = phoneDigits;
      continue;
    }

    // Skip standalone small numbers or symbols
    if (/^\d{1,3}$/.test(segTrim)) continue;

    // Collect potential name tokens (only alphabetic/hyphen/apostrophe/space words)
    if (/[a-zA-Z]{2,}/.test(segTrim)) {
      nameTokens.push(segTrim);
    }
  }

  const fullName = nameTokens.join(' ').replace(/\s+/g, ' ').trim();
  if (!fullName || fullName.length < 3) return null;

  return {
    name: fullName,
    assessmentNo,
    gender,
    residence,
    parentPhone,
    status,
    detectedGrade,
  };
}

export async function parseLearnersPdf(file: File): Promise<ParsedRegisterRow[]> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;

  const allRows: ParsedRegisterRow[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    const tokens: PdfTextToken[] = [];
    for (const item of content.items) {
      if ('str' in item && typeof item.str === 'string' && item.str.trim()) {
        const tx = item.transform;
        tokens.push({
          str: item.str,
          x: tx[4],
          y: tx[5],
        });
      }
    }

    // Group tokens into visual rows by y coordinate (within 3.5px tolerance)
    tokens.sort((a, b) => b.y - a.y || a.x - b.x);
    const lineGroups: PdfTextToken[][] = [];
    for (const tok of tokens) {
      const lastGroup = lineGroups[lineGroups.length - 1];
      if (!lastGroup || Math.abs(lastGroup[0].y - tok.y) > 3.5) {
        lineGroups.push([tok]);
      } else {
        lastGroup.push(tok);
      }
    }

    for (const group of lineGroups) {
      group.sort((a, b) => a.x - b.x);
      const parsed = parsePdfRowTokens(group);
      if (parsed) allRows.push(parsed);
    }
  }

  return allRows;
}

export function matchUploadedRowToLearner(
  row: ParsedRegisterRow,
  learners: Learner[],
  preferredGrade?: string
): Learner | undefined {
  const ass = row.assessmentNo.trim().toLowerCase();
  if (ass) {
    const byAss = learners.find(
      (l) => l.assessmentNo && l.assessmentNo.trim().toLowerCase() === ass
    );
    if (byAss) return byAss;
  }

  const targetNorm = normalizeNameKey(row.name);
  if (!targetNorm) return undefined;

  const pool = preferredGrade
    ? [
        ...learners.filter((l) => l.grade === preferredGrade),
        ...learners.filter((l) => l.grade !== preferredGrade),
      ]
    : learners;

  // 1. Exact normalized name match
  const exact = pool.find((l) => normalizeNameKey(l.name) === targetNorm);
  if (exact) return exact;

  // 2. Truncated prefix match (either existing name is prefix of uploaded full name or vice versa)
  return pool.find((l) => {
    const lNorm = normalizeNameKey(l.name);
    if (lNorm.length < 7 || targetNorm.length < 7) return false;
    return targetNorm.startsWith(lNorm) || lNorm.startsWith(targetNorm);
  });
}
