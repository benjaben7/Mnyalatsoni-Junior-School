import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit2,
  FileSpreadsheet,
  FileUp,
  PauseCircle,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { usePortal } from '../context/PortalContext';
import { JUNIOR_GRADES, Learner } from '../types';
import {
  canTeacherManageGradeLearners,
  getAllowedGradesForAccess,
  getAllowedSubjectsForGradeAccess,
} from '../utils/authUtils';
import { getEnabledPrimaryGrades, getSubjectsForGrade } from '../utils/grading';
import { exportLearnerRegisterPdf } from '../utils/pdfExports';
import {
  matchUploadedRowToLearner,
  ParsedRegisterRow,
  parseLearnersCsv,
  parseLearnersPdf,
} from '../utils/registerParser';
import { DeletePasswordModal } from './DeletePasswordModal';

interface Props {
  selectedGrade: string;
}

type StatusFilter = 'all' | 'active' | 'inactive' | 'dismissed';
type ImportMode = 'smart' | 'updateOnly' | 'admitOnly';

interface PreviewUploadRow {
  row: ParsedRegisterRow;
  matchedLearner?: Learner;
  selected: boolean;
}

const STATUS_BADGE: Record<Learner['status'], string> = {
  active: 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60',
  inactive: 'bg-amber-950/70 text-amber-300 border-amber-700/60',
  dismissed: 'bg-rose-950/70 text-rose-300 border-rose-700/60',
  graduated: 'bg-sky-950/70 text-sky-300 border-sky-700/60',
  archived: 'bg-navy-900 text-slate-300 border-navy-700',
};

export const LearnerManagementView: React.FC<Props> = ({ selectedGrade }) => {
  const {
    learners,
    schoolConfig,
    access,
    admitLearner,
    bulkAdmitLearners,
    updateLearner,
    bulkUpdateLearners,
    syncRegisterRecords,
    removeLearner,
  } = usePortal();

  const canManageGrade = canTeacherManageGradeLearners(access, selectedGrade);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteTargetLearner, setDeleteTargetLearner] = useState<Learner | null>(null);

  // Manual Admit / Edit Form state
  const [showManualForm, setShowManualForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fName, setFName] = useState('');
  const [fGrade, setFGrade] = useState(selectedGrade);
  const [fGender, setFGender] = useState<'Male' | 'Female' | 'Unspecified'>('Male');
  const [fAssessNo, setFAssessNo] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fResidence, setFResidence] = useState<'Day' | 'Boarder'>('Day');
  const [fStatus, setFStatus] = useState<'active' | 'inactive' | 'dismissed'>('active');

  // Bulk Upload (CSV / PDF) state
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>('smart');
  const [uploadTargetGrade, setUploadTargetGrade] = useState(selectedGrade);
  const [parsingFile, setParsingFile] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [previewRows, setPreviewRows] = useState<PreviewUploadRow[]>([]);

  const enabledPrimaryGrades = useMemo(
    () => getEnabledPrimaryGrades(schoolConfig, learners),
    [schoolConfig, learners]
  );

  const allGradeOptions = useMemo(() => {
    const set = new Set<string>([...enabledPrimaryGrades, ...JUNIOR_GRADES]);
    for (const l of learners) {
      if (l.grade && !l.grade.startsWith('Graduated')) set.add(l.grade);
    }
    return Array.from(set);
  }, [enabledPrimaryGrades, learners]);

  const allowedGradeOptions = useMemo(
    () => getAllowedGradesForAccess(allGradeOptions, access),
    [allGradeOptions, access]
  );

  const isSubjectOnlyForGrade =
    !access.isAdmin &&
    !access.canManageAllLearners &&
    access.assignedClassGrade !== selectedGrade &&
    canManageGrade;

  const assignedSubjectsInGrade = useMemo(() => {
    if (!isSubjectOnlyForGrade) return [];
    return getAllowedSubjectsForGradeAccess(
      selectedGrade,
      getSubjectsForGrade(selectedGrade, schoolConfig),
      access
    );
  }, [isSubjectOnlyForGrade, selectedGrade, schoolConfig, access]);

  const gradeLearnersAZ = useMemo(
    () =>
      learners
        .filter((l) => l.grade === selectedGrade)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [learners, selectedGrade]
  );

  const counts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let dismissed = 0;
    let withPhone = 0;
    let withAssess = 0;
    for (const l of gradeLearnersAZ) {
      if (l.status === 'active') active++;
      else if (l.status === 'inactive') inactive++;
      else if (l.status === 'dismissed') dismissed++;
      if (l.parentPhone && l.parentPhone.trim()) withPhone++;
      if (l.assessmentNo && l.assessmentNo.trim()) withAssess++;
    }
    return {
      total: gradeLearnersAZ.length,
      active,
      inactive,
      dismissed,
      withPhone,
      withAssess,
    };
  }, [gradeLearnersAZ]);

  const filteredLearners = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gradeLearnersAZ.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (q) {
        const hay = `${l.name} ${l.assessmentNo || ''} ${l.parentPhone || ''} ${l.residence} ${l.gender}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [gradeLearnersAZ, statusFilter, search]);

  const openAddManual = () => {
    setEditingId(null);
    setFName('');
    setFGrade(selectedGrade);
    setFGender('Male');
    setFAssessNo('');
    setFPhone('');
    setFResidence('Day');
    setFStatus('active');
    setShowManualForm(true);
    setShowUploadPanel(false);
  };

  const openEditLearner = (l: Learner) => {
    setEditingId(l.id);
    setFName(l.name);
    setFGrade(l.grade);
    setFGender(l.gender);
    setFAssessNo(l.assessmentNo || '');
    setFPhone(l.parentPhone || '');
    setFResidence(l.residence);
    setFStatus(l.status === 'inactive' || l.status === 'dismissed' ? l.status : 'active');
    setShowManualForm(true);
    setShowUploadPanel(false);
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      if (editingId) {
        await updateLearner(editingId, {
          name: fName.trim(),
          grade: fGrade,
          gender: fGender,
          assessmentNo: fAssessNo.trim(),
          parentPhone: fPhone.trim(),
          residence: fResidence,
          status: fStatus,
        });
        setMessage(`Updated learner details for ${fName.trim()}.`);
      } else {
        await admitLearner({
          name: fName.trim(),
          grade: fGrade,
          gender: fGender,
          assessmentNo: fAssessNo.trim(),
          parentPhone: fPhone.trim(),
          residence: fResidence,
          status: fStatus,
        });
        setMessage(`Admitted ${fName.trim()} to ${fGrade}.`);
      }
      setShowManualForm(false);
      setEditingId(null);
    } finally {
      setBusy(false);
    }
  };

  const handleSetStatus = async (learner: Learner, status: 'active' | 'inactive' | 'dismissed') => {
    setBusy(true);
    setMessage(null);
    try {
      await updateLearner(learner.id, { status });
      setMessage(`${learner.name} marked as ${status}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleBulkStatus = async (status: 'active' | 'inactive' | 'dismissed') => {
    if (selectedIds.size === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const updates = Array.from(selectedIds).map((id) => ({ id, patch: { status } }));
      const count = await bulkUpdateLearners(updates);
      setSelectedIds(new Set());
      setMessage(`Updated ${count} selected learner(s) to ${status}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLearnerWithPassword = async (learner: Learner, password: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await removeLearner(learner.id, password);
      setMessage(`Removed ${learner.name} from the portal.`);
    } finally {
      setBusy(false);
    }
  };

  const handleSyncRegisters = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const count = await syncRegisterRecords();
      setMessage(
        count > 0
          ? `Matched and updated ${count} learner(s) with assessment numbers, parent phones, gender, and residence from the register records.`
          : 'All learners are already up to date with the attached Grade 8 & Grade 9 register records.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsingFile(true);
    setMessage(null);
    setUploadedFileName(file.name);
    try {
      let parsed: ParsedRegisterRow[] = [];
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
        parsed = await parseLearnersPdf(file);
      } else if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const firstSheet = wb.SheetNames[0];
        if (firstSheet) {
          const csvText = XLSX.utils.sheet_to_csv(wb.Sheets[firstSheet]);
          parsed = parseLearnersCsv(csvText);
        }
      } else {
        const text = await file.text();
        parsed = parseLearnersCsv(text);
      }

      if (parsed.length === 0) {
        setPreviewRows([]);
        setMessage(
          `Could not detect learner rows in "${file.name}". Please upload a CSV, Excel, or PDF list containing Full Name and Gender (Male / Female).`
        );
        return;
      }

      const matchPool =
        access.isAdmin || access.canManageAllLearners
          ? learners
          : learners.filter((l) => allowedGradeOptions.includes(l.grade));
      const preview: PreviewUploadRow[] = parsed.map((row) => ({
        row,
        matchedLearner: matchUploadedRowToLearner(row, matchPool, uploadTargetGrade),
        selected: true,
      }));
      setPreviewRows(preview);
    } catch {
      setMessage(`Failed to parse "${file.name}". Please verify the file format and try again.`);
    } finally {
      setParsingFile(false);
      e.target.value = '';
    }
  };

  const handleApplyImport = async () => {
    const chosen = previewRows.filter((p) => p.selected);
    if (chosen.length === 0) return;

    setBusy(true);
    setMessage(null);
    try {
      const toUpdate: { id: string; patch: Partial<Learner> }[] = [];
      const toAdmit: Omit<Learner, 'id' | 'adminEmail' | 'staffEmails' | 'createdAt' | 'updatedAt'>[] = [];
      let skippedMissingGender = 0;

      for (const item of chosen) {
        const { row, matchedLearner } = item;
        if (matchedLearner) {
          if (importMode === 'admitOnly') continue;
          const patch: Partial<Learner> = {};
          if (row.assessmentNo) patch.assessmentNo = row.assessmentNo;
          if (row.parentPhone) patch.parentPhone = row.parentPhone;
          if (row.residence) patch.residence = row.residence;
          if (row.gender !== 'Unspecified') patch.gender = row.gender;
          if (
            row.name.length > matchedLearner.name.length &&
            row.name.toLowerCase().startsWith(matchedLearner.name.toLowerCase())
          ) {
            patch.name = row.name;
          }
          if (Object.keys(patch).length > 0) {
            toUpdate.push({ id: matchedLearner.id, patch });
          }
        } else {
          if (importMode === 'updateOnly') continue;
          if (!row.name.trim() || (row.gender !== 'Male' && row.gender !== 'Female')) {
            skippedMissingGender++;
            continue;
          }
          toAdmit.push({
            name: row.name.trim(),
            grade: uploadTargetGrade,
            gender: row.gender,
            assessmentNo: row.assessmentNo || '',
            parentPhone: row.parentPhone || '',
            residence: row.residence || 'Day',
            status: row.status || 'active',
          });
        }
      }

      if (toAdmit.length === 0 && toUpdate.length === 0 && skippedMissingGender > 0) {
        setMessage(
          `Cannot admit ${skippedMissingGender} learner(s) without Gender. Select Male or Female in the preview table before applying.`
        );
        return;
      }

      const updatedCount = await bulkUpdateLearners(toUpdate);
      const admittedCount = await bulkAdmitLearners(toAdmit);

      setPreviewRows([]);
      setUploadedFileName('');
      setShowUploadPanel(false);
      setMessage(
        `Import complete for ${uploadTargetGrade}: ${admittedCount} new learner(s) admitted, ${updatedCount} existing learner(s) updated.${
          skippedMissingGender > 0
            ? ` (${skippedMissingGender} row(s) skipped because Gender was not specified.)`
            : ''
        }`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const header = 'Full Name,Gender';
    const sample1 = 'Amina Hassan,Female';
    const sample2 = 'Juma Bakari,Male';
    const csv = '\uFEFF' + [header, sample1, sample2].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Learner_Admission_Template_${selectedGrade.replace(/\s+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadClassExcel = () => {
    const list = filteredLearners.length > 0 ? filteredLearners : gradeLearnersAZ;
    const rows = list.map((l, idx) => ({
      '#': idx + 1,
      'Assessment No': l.assessmentNo || '',
      'Full Name': l.name,
      Class: l.grade,
      Gender: l.gender,
      'Day/Boarder': l.residence,
      'Parent Phone': l.parentPhone || '',
      Status: l.status.charAt(0).toUpperCase() + l.status.slice(1),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 16 },
      { wch: 30 },
      { wch: 11 },
      { wch: 10 },
      { wch: 13 },
      { wch: 16 },
      { wch: 12 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, selectedGrade.slice(0, 31));
    const slug = selectedGrade.replace(/\s+/g, '_');
    XLSX.writeFile(wb, `${slug}_Learners_Register.xlsx`);
  };

  const handleDownloadClassPdf = () => {
    const list = filteredLearners.length > 0 ? filteredLearners : gradeLearnersAZ;
    const filterMap: Record<StatusFilter, string> = {
      all: 'All Statuses',
      active: 'Active Only',
      inactive: 'Inactive Only',
      dismissed: 'Dismissed Only',
    };
    exportLearnerRegisterPdf({
      schoolConfig,
      grade: selectedGrade,
      learners: list,
      filterLabel: filterMap[statusFilter],
    });
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (selectedIds.size === filteredLearners.length && filteredLearners.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredLearners.map((l) => l.id)));
    }
  };

  if (!canManageGrade) {
    return (
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-8 max-w-2xl mx-auto text-center space-y-2">
        <h3 className="text-sm font-bold text-white">
          Learner Management Restricted for {selectedGrade}
        </h3>
        <p className="text-xs text-slate-300 leading-relaxed">
          You can only manage learners in your assigned Class in Charge or classes where you teach assigned subjects.
          {access.assignedClassGrade
            ? ` Switch to ${access.assignedClassGrade} to manage your class in charge.`
            : ' Select one of your assigned classes from the grade bar above.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {isSubjectOnlyForGrade && (
        <div className="bg-navy-850 border border-navy-600 rounded-xl px-4 py-2.5 text-xs text-sky-200">
          <strong className="text-white">Subject Teacher Access ({selectedGrade}):</strong> Managing learners for your assigned subjects{' '}
          ({assignedSubjectsInGrade.map((s) => s.label).join(', ') || 'Assigned Subjects'}).
        </div>
      )}
      {/* KPI Summary & Action Toolbar */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="px-3 py-1.5 rounded-lg bg-navy-900 border border-navy-700 text-white font-semibold">
              {selectedGrade}: <span className="font-mono-num text-sky-300">{counts.total}</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-emerald-950/70 border border-emerald-700/60 text-emerald-300">
              Active: <strong className="font-mono-num">{counts.active}</strong>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-amber-950/70 border border-amber-700/60 text-amber-300">
              Inactive: <strong className="font-mono-num">{counts.inactive}</strong>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-rose-950/70 border border-rose-700/60 text-rose-300">
              Dismissed: <strong className="font-mono-num">{counts.dismissed}</strong>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-navy-900 border border-navy-700 text-slate-300 font-mono-num">
              Assess No: <strong className="text-white">{counts.withAssess}</strong> · Phones: <strong className="text-white">{counts.withPhone}</strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddManual}
              className="px-3.5 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Admit Learner (Manual)
            </button>

            <button
              type="button"
              onClick={() => {
                setUploadTargetGrade(selectedGrade);
                setShowUploadPanel((v) => !v);
                setShowManualForm(false);
              }}
              className="px-3.5 py-2 text-xs font-semibold border border-sky-500/50 text-sky-200 bg-navy-800 rounded-lg hover:bg-navy-700 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              Bulk Upload (CSV / Excel / PDF)
            </button>

            {(access.isAdmin || access.canManageAllLearners) && (
              <button
                type="button"
                disabled={busy}
                onClick={handleSyncRegisters}
                className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                Sync Registers
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadClassExcel}
              className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" />
              Download Excel
            </button>

            <button
              type="button"
              onClick={handleDownloadClassPdf}
              className="px-3 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-rose-400" />
              Download PDF (A4)
            </button>
          </div>
        </div>

        {message && (
          <div className="px-3.5 py-2.5 rounded-lg bg-navy-900 border border-sky-500/40 text-xs text-sky-200 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-sky-400" />
              {message}
            </span>
            <button type="button" onClick={() => setMessage(null)} className="text-slate-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Filter & Search Row */}
        <div className="pt-3 border-t border-navy-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, assessment no, phone..."
                className="pl-8 pr-3 py-1.5 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white placeholder-slate-400 w-64 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="inline-flex p-0.5 bg-navy-950 rounded-lg border border-navy-700">
              {(
                [
                  { id: 'all', label: `All (${counts.total})` },
                  { id: 'active', label: `Active (${counts.active})` },
                  { id: 'inactive', label: `Inactive (${counts.inactive})` },
                  { id: 'dismissed', label: `Dismissed (${counts.dismissed})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                    statusFilter === f.id
                      ? 'bg-navy-500 text-white font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-200">
                {selectedIds.size} selected:
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleBulkStatus('active')}
                className="px-2.5 py-1.5 text-[11px] font-semibold bg-navy-500 text-white rounded-md hover:bg-navy-600"
              >
                Activate
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleBulkStatus('inactive')}
                className="px-2.5 py-1.5 text-[11px] font-semibold bg-amber-600 text-white rounded-md hover:bg-amber-700"
              >
                Inactivate
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleBulkStatus('dismissed')}
                className="px-2.5 py-1.5 text-[11px] font-semibold bg-rose-700 text-white rounded-md hover:bg-rose-800"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="px-2 py-1 text-[11px] text-slate-400 hover:text-white"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Manual Admit / Edit Form */}
      {showManualForm && (
        <form
          onSubmit={handleSaveManual}
          className="bg-navy-850 border border-navy-600 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-navy-700 pb-2.5">
            <h3 className="text-sm font-bold text-white">
              {editingId ? 'Edit Learner Details' : `Admit New Learner — ${fGrade}`}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowManualForm(false);
                setEditingId(null);
              }}
              className="p-1 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-300">Full Name *</span>
              <input
                type="text"
                required
                value={fName}
                onChange={(e) => setFName(e.target.value)}
                placeholder="e.g. Ali Masudi Salimu"
                className="w-full px-3 py-2 border border-navy-700 bg-navy-950 text-white placeholder-slate-500 rounded-lg focus:outline-none focus:border-sky-400"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-300">Class / Grade</span>
              <select
                value={fGrade}
                onChange={(e) => setFGrade(e.target.value)}
                className="w-full px-3 py-2 border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
              >
                {allowedGradeOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-300">Gender</span>
              <select
                value={fGender}
                onChange={(e) => setFGender(e.target.value as 'Male' | 'Female' | 'Unspecified')}
                className="w-full px-3 py-2 border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Unspecified">Unspecified</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-300">Assessment No</span>
              <input
                type="text"
                value={fAssessNo}
                onChange={(e) => setFAssessNo(e.target.value)}
                placeholder="e.g. B00357238"
                className="w-full px-3 py-2 border border-navy-700 bg-navy-950 text-white placeholder-slate-500 rounded-lg font-mono-num focus:outline-none focus:border-sky-400"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-300">Parent Phone</span>
              <input
                type="tel"
                value={fPhone}
                onChange={(e) => setFPhone(e.target.value)}
                placeholder="e.g. 0712345678"
                className="w-full px-3 py-2 border border-navy-700 bg-navy-950 text-white placeholder-slate-500 rounded-lg font-mono-num focus:outline-none focus:border-sky-400"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-300">Residence</span>
              <select
                value={fResidence}
                onChange={(e) => setFResidence(e.target.value as 'Day' | 'Boarder')}
                className="w-full px-3 py-2 border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
              >
                <option value="Day">Day</option>
                <option value="Boarder">Boarder</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-300">Status</span>
              <select
                value={fStatus}
                onChange={(e) => setFStatus(e.target.value as 'active' | 'inactive' | 'dismissed')}
                className="w-full px-3 py-2 border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowManualForm(false);
                setEditingId(null);
              }}
              className="px-4 py-2 text-xs font-medium border border-navy-600 bg-navy-900 rounded-lg text-slate-200 hover:bg-navy-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50"
            >
              {editingId ? 'Save Changes' : 'Admit Learner'}
            </button>
          </div>
        </form>
      )}

      {/* Bulk Upload CSV / Excel / PDF Panel */}
      {showUploadPanel && (
        <div className="bg-navy-850 border border-navy-600 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-700 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white">
                Bulk Admit or Update Learners (CSV / Excel / PDF)
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Only <strong className="text-white">Full Name</strong> and <strong className="text-white">Gender (Male / Female)</strong> are mandatory for bulk admission. Assessment No, Residence, and Parent Phone are optional (defaults: Day, Active).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="px-3 py-1.5 text-xs font-medium border border-navy-600 bg-navy-900 rounded-lg text-slate-200 hover:bg-navy-800 inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" />
                Simple CSV Template (Name &amp; Gender)
              </button>
              <button
                type="button"
                onClick={() => setShowUploadPanel(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-300">Target Class (for new admissions)</span>
              <select
                value={uploadTargetGrade}
                onChange={(e) => setUploadTargetGrade(e.target.value)}
                className="w-full px-3 py-2 border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
              >
                {allowedGradeOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-300">Import Mode</span>
              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as ImportMode)}
                className="w-full px-3 py-2 border border-navy-700 rounded-lg bg-navy-950 text-white focus:outline-none focus:border-sky-400"
              >
                <option value="smart">Admit New &amp; Update Matched Learners</option>
                <option value="updateOnly">Update Matched Learners Only</option>
                <option value="admitOnly">Admit New Learners Only</option>
              </select>
            </label>

            <div className="space-y-1">
              <span className="font-medium text-slate-300 block">Choose CSV, Excel, or PDF File</span>
              <label className="flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-sky-500/60 rounded-lg bg-navy-900 text-sky-200 font-semibold cursor-pointer hover:bg-navy-800">
                <FileUp className="w-4 h-4 text-sky-400" />
                {parsingFile ? 'Reading file...' : uploadedFileName || 'Select .csv, .xlsx, or .pdf file'}
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls,.pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {previewRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-semibold text-slate-200">
                  Preview ({previewRows.length} rows detected ·{' '}
                  {previewRows.filter((p) => p.matchedLearner).length} matched ·{' '}
                  {previewRows.filter((p) => !p.matchedLearner).length} new)
                  {previewRows.some(
                    (p) =>
                      p.selected &&
                      !p.matchedLearner &&
                      importMode !== 'updateOnly' &&
                      p.row.gender === 'Unspecified'
                  ) && (
                    <span className="ml-2 text-rose-400 font-medium">
                      · Select Male/Female for rows missing Gender
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewRows([])}
                    className="px-3 py-1.5 border border-navy-600 bg-navy-900 rounded-lg text-slate-200 hover:bg-navy-800"
                  >
                    Discard Preview
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleApplyImport}
                    className="px-4 py-1.5 font-semibold bg-navy-500 text-white rounded-lg hover:bg-navy-600 disabled:opacity-50"
                  >
                    Apply Import ({previewRows.filter((p) => p.selected).length})
                  </button>
                </div>
              </div>

              <div className="max-h-80 overflow-auto border border-navy-700 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-navy-900 text-slate-300 sticky top-0 border-b border-navy-700">
                    <tr>
                      <th className="px-2.5 py-2 text-left">Use</th>
                      <th className="px-2.5 py-2 text-left">Full Name *</th>
                      <th className="px-2.5 py-2 text-left">Gender *</th>
                      <th className="px-2.5 py-2 text-left">Assessment No</th>
                      <th className="px-2.5 py-2 text-left">Residence</th>
                      <th className="px-2.5 py-2 text-left">Parent Phone</th>
                      <th className="px-2.5 py-2 text-left">Match Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-navy-800">
                    {previewRows.map((item, idx) => {
                      const needsGenderFix =
                        !item.matchedLearner &&
                        importMode !== 'updateOnly' &&
                        item.row.gender === 'Unspecified';
                      return (
                        <tr key={idx} className={`hover:bg-navy-800/50 ${needsGenderFix ? 'bg-amber-950/30' : ''}`}>
                          <td className="px-2.5 py-2">
                            <input
                              type="checkbox"
                              checked={item.selected}
                              onChange={() =>
                                setPreviewRows((prev) =>
                                  prev.map((p, i) =>
                                    i === idx ? { ...p, selected: !p.selected } : p
                                  )
                                )
                              }
                            />
                          </td>
                          <td className="px-2.5 py-2 font-medium text-white">{item.row.name}</td>
                          <td className="px-2.5 py-2">
                            <select
                              value={item.row.gender}
                              onChange={(e) => {
                                const nextGender = e.target.value as 'Male' | 'Female' | 'Unspecified';
                                setPreviewRows((prev) =>
                                  prev.map((p, i) =>
                                    i === idx
                                      ? { ...p, row: { ...p.row, gender: nextGender } }
                                      : p
                                  )
                                );
                              }}
                              className={`px-2 py-1 text-xs rounded border bg-navy-950 ${
                                needsGenderFix
                                  ? 'border-rose-500 text-rose-300 font-semibold'
                                  : 'border-navy-700 text-white'
                              }`}
                            >
                              <option value="Unspecified">Select Gender...</option>
                              <option value="Male">Male</option>
                              <option value="Female">Female</option>
                            </select>
                          </td>
                          <td className="px-2.5 py-2 font-mono-num text-slate-300">
                            {item.row.assessmentNo || '—'}
                          </td>
                          <td className="px-2.5 py-2 text-slate-300">{item.row.residence}</td>
                          <td className="px-2.5 py-2 font-mono-num text-slate-300">
                            {item.row.parentPhone || '—'}
                          </td>
                          <td className="px-2.5 py-2">
                            {item.matchedLearner ? (
                              <span className="inline-block px-2 py-0.5 text-[11px] bg-sky-950/70 text-sky-300 border border-sky-700/60 rounded">
                                Update {item.matchedLearner.name} ({item.matchedLearner.grade})
                              </span>
                            ) : needsGenderFix ? (
                              <span className="inline-block px-2 py-0.5 text-[11px] bg-rose-950/70 text-rose-300 border border-rose-700/60 rounded font-medium">
                                Gender required
                              </span>
                            ) : (
                              <span className="inline-block px-2 py-0.5 text-[11px] bg-navy-900 text-sky-200 border border-navy-600 rounded">
                                Admit to {uploadTargetGrade}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Learners Register Table */}
      <div className="bg-navy-850 border border-navy-700 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-navy-900 text-slate-300 border-b border-navy-700">
              <tr>
                <th className="px-3 py-2.5 text-left w-8">
                  <input
                    type="checkbox"
                    checked={
                      filteredLearners.length > 0 && selectedIds.size === filteredLearners.length
                    }
                    onChange={toggleSelectAllFiltered}
                  />
                </th>
                <th className="px-3 py-2.5 text-left w-10">#</th>
                <th className="px-3 py-2.5 text-left">Assessment No</th>
                <th className="px-3 py-2.5 text-left">Full Name</th>
                <th className="px-3 py-2.5 text-left">Gender</th>
                <th className="px-3 py-2.5 text-left">Day / Boarder</th>
                <th className="px-3 py-2.5 text-left">Parent Phone</th>
                <th className="px-3 py-2.5 text-left">Status</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-800">
              {filteredLearners.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    No learners found in {selectedGrade} for this filter.
                  </td>
                </tr>
              ) : (
                filteredLearners.map((learner, idx) => (
                  <tr key={learner.id} className="hover:bg-navy-800/50">
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(learner.id)}
                        onChange={() => toggleSelect(learner.id)}
                      />
                    </td>
                    <td className="px-3 py-2.5 font-mono-num text-slate-400">{idx + 1}</td>
                    <td className="px-3 py-2.5 font-mono-num text-slate-300">
                      {learner.assessmentNo || <span className="text-slate-500">—</span>}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-white">{learner.name}</td>
                    <td className="px-3 py-2.5 text-slate-300">{learner.gender}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 text-[11px] rounded border ${
                          learner.residence === 'Boarder'
                            ? 'bg-indigo-950/70 text-indigo-300 border-indigo-700/60'
                            : 'bg-navy-900 text-slate-300 border-navy-700'
                        }`}
                      >
                        {learner.residence}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono-num text-slate-300">
                      {learner.parentPhone || <span className="text-slate-500">—</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border capitalize ${
                          STATUS_BADGE[learner.status]
                        }`}
                      >
                        {learner.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditLearner(learner)}
                          title="Edit learner"
                          className="px-2 py-1 text-[11px] font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded hover:bg-navy-800 inline-flex items-center gap-1"
                        >
                          <Edit2 className="w-3 h-3" />
                          Edit
                        </button>

                        {learner.status !== 'active' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleSetStatus(learner, 'active')}
                            title="Activate learner"
                            className="px-2 py-1 text-[11px] font-medium border border-emerald-700/60 bg-emerald-950/70 text-emerald-300 rounded hover:bg-emerald-900/60 inline-flex items-center gap-1"
                          >
                            <UserCheck className="w-3 h-3" />
                            Activate
                          </button>
                        )}

                        {learner.status !== 'inactive' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleSetStatus(learner, 'inactive')}
                            title="Mark learner inactive"
                            className="px-2 py-1 text-[11px] font-medium border border-amber-700/60 bg-amber-950/70 text-amber-300 rounded hover:bg-amber-900/60 inline-flex items-center gap-1"
                          >
                            <PauseCircle className="w-3 h-3" />
                            Inactivate
                          </button>
                        )}

                        {learner.status !== 'dismissed' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleSetStatus(learner, 'dismissed')}
                            title="Dismiss learner"
                            className="px-2 py-1 text-[11px] font-medium border border-rose-700/60 bg-rose-950/70 text-rose-300 rounded hover:bg-rose-900/60 inline-flex items-center gap-1"
                          >
                            <UserX className="w-3 h-3" />
                            Dismiss
                          </button>
                        )}

                        {(access.isAdmin || access.canManageAllLearners) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTargetLearner(learner)}
                            title="Delete learner permanently (Admin password required)"
                            className="p-1 text-slate-400 hover:text-rose-400 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

      <DeletePasswordModal
        isOpen={Boolean(deleteTargetLearner)}
        title="Delete Learner Permanently"
        targetLabel={
          deleteTargetLearner ? `${deleteTargetLearner.name} (${deleteTargetLearner.grade})` : ''
        }
        warningText="This permanently removes the learner and all saved examination scores for this learner."
        hasDeletePassword={Boolean(schoolConfig.hasDeletePassword)}
        onVerifyAndDelete={async (pwd) => {
          if (!deleteTargetLearner) return;
          await handleDeleteLearnerWithPassword(deleteTargetLearner, pwd);
        }}
        onClose={() => setDeleteTargetLearner(null)}
      />
    </div>
  );
};
