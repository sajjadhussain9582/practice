import { useEffect, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Download,
  FileText,
  Paperclip,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import {
  attendance as attendanceApi,
  employees as employeeApi,
  documents,
  type DocumentRecord,
  type EmployeeHistoryResponse,
} from "../lib/api";
import { Badge, Modal, PageWrapper } from "../components/ui";
import { useAuth } from "../context/useAuth";
import { useToast } from "../components/Toast";
import { docCategoryLabel, formatDurationHMS } from "../lib/employeeAdapters";
import { downloadFromUrl } from "../lib/download";

type Tab = "monthly" | "attendance" | "leave" | "payroll" | "documents";

const documentCategoryOptions: Array<{
  value: DocumentRecord["category"];
  label: string;
}> = [
  { value: "CONTRACTS", label: "Contracts" },
  { value: "TAX_FORMS", label: "Tax Forms" },
  { value: "IDENTITY", label: "Identity" },
  { value: "LEGAL", label: "Legal" },
  { value: "REVIEWS", label: "Reviews" },
  { value: "POLICIES", label: "Policies" },
];

const statusLabel: Record<
  "ACTIVE" | "INACTIVE" | "ON_LEAVE",
  "Active" | "Inactive" | "On Leave"
> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  ON_LEAVE: "On Leave",
};

const attendanceStatusColor: Record<string, string> = {
  PRESENT: "text-teal-700 bg-teal-50",
  LATE: "text-amber-700 bg-amber-50",
  ABSENT: "text-red-700 bg-red-50",
  HALF_DAY: "text-violet-700 bg-violet-50",
};

const leaveStatusColor: Record<string, string> = {
  PENDING: "text-amber-700 bg-amber-50",
  APPROVED: "text-teal-700 bg-teal-50",
  REJECTED: "text-red-700 bg-red-50",
};

const payrollStatusColor: Record<string, string> = {
  PENDING: "text-amber-700 bg-amber-50",
  PROCESSED: "text-teal-700 bg-teal-50",
  FAILED: "text-red-700 bg-red-50",
};

function fmt(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = iso.match(/^(\d{4}-\d{2}-\d{2})(T00:00:00|$)/);
  const d = m ? new Date(`${m[1]}T00:00:00`) : new Date(iso);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function fmtLeaveType(type: string): string {
  return type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function toDateKey(iso: string): string {
  const m = iso.match(/^(\d{4}-\d{2}-\d{2})(T00:00:00|$)/);
  const d = m ? new Date(`${m[1]}T00:00:00`) : new Date(iso);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fmtRangeDate(key: string): string {
  const d = new Date(`${key}T00:00:00`);

  // d.setDate(d.getDate() + 1);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatFileSize(size: string | number | null | undefined): string {
  const bytes = typeof size === "number" ? size : Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildDateRange(fromDate: string, toDate: string): string[] {
  const keys: string[] = [];
  const current = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  while (current <= end) {
    const year = current.getFullYear();
    const month = String(current.getMonth() + 1).padStart(2, "0");
    const day = String(current.getDate()).padStart(2, "0");
    keys.push(`${year}-${month}-${day}`);
    current.setDate(current.getDate() + 1);
  }
  return keys;
}

function StatusPill({
  label,
  colorClass,
}: {
  label: string;
  colorClass: string;
}) {
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${colorClass}`}
    >
      {label}
    </span>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
        active
          ? "bg-teal-500 text-white shadow-sm"
          : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
      }`}
    >
      {children}
    </button>
  );
}

const CARDS_PER_PAGE = 12;

export default function EmployeeHistory() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const toast = useToast();
  const canManageDocuments = user?.role === "HR_ADMIN";

  const [data, setData] = useState<EmployeeHistoryResponse | null>(null);
  const [employeeDocs, setEmployeeDocs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("monthly");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Statuses");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [cardPage, setCardPage] = useState(1);
  const [docSaving, setDocSaving] = useState(false);
  const [savingOtId, setSavingOtId] = useState<string | null>(null);
  const [showUploadDoc, setShowUploadDoc] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentRecord | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<DocumentRecord | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [docUploadForm, setDocUploadForm] = useState<{
    name: string;
    category: DocumentRecord["category"];
    file: File | null;
  }>({
    name: "",
    category: "CONTRACTS",
    file: null,
  });
  const [docEditForm, setDocEditForm] = useState<{
    name: string;
    category: DocumentRecord["category"];
    file: File | null;
  }>({
    name: "",
    category: "CONTRACTS",
    file: null,
  });

  useEffect(() => {
    const requestedTab = searchParams.get("tab");
    if (requestedTab === "documents" && canManageDocuments) {
      setTab("documents");
    }
  }, [canManageDocuments, searchParams]);

  async function decideOvertime(
    recordId: string,
    decision: "APPROVED" | "REJECTED",
  ) {
    setSavingOtId(recordId);
    try {
      await attendanceApi.update(recordId, { overtimeStatus: decision });
      if (data) {
        setData({
          ...data,
          attendance: data.attendance.map((r) =>
            r.id === recordId ? { ...r, overtimeStatus: decision } : r,
          ),
        });
      }
    } catch {
      // silent — a toast system can be wired here if needed
    } finally {
      setSavingOtId(null);
    }
  }

  async function refreshDocuments(employeeId: string) {
    const docs = await documents.list({ employeeId });
    setEmployeeDocs(docs);
  }

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError("");
    Promise.all([
      employeeApi.history(id),
      canManageDocuments
        ? documents.list({ employeeId: id })
        : Promise.resolve([]),
    ])
      .then(([historyData, docs]) => {
        setData(historyData);
        setEmployeeDocs(docs as DocumentRecord[]);
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Failed to load"),
      )
      .finally(() => setLoading(false));
  }, [canManageDocuments, id]);

  useEffect(() => {
    setStatusFilter("All Statuses");
  }, [tab]);

  useEffect(() => { setCardPage(1); }, [fromDate, toDate, tab]);

  if (loading) {
    return (
      <PageWrapper>
        <div className="flex items-center justify-center py-24 text-slate-400 text-sm">
          Loading employee history...
        </div>
      </PageWrapper>
    );
  }

  if (error) {
    return (
      <PageWrapper>
        <div className="rounded-xl bg-red-50 border border-red-200 px-5 py-4 text-red-700 text-sm">
          {error}
        </div>
      </PageWrapper>
    );
  }

  const employee = data?.employee ?? null;
  const attendance = data?.attendance ?? [];
  const leave = data?.leave ?? [];
  const payroll = data?.payroll ?? [];
  const leaveBalance = data?.leaveBalance ?? null;
  const policyLeaveBalances = data?.policyLeaveBalances ?? [];
  const query = search.trim().toLowerCase();

  const filteredAttendance = attendance.filter((record) => {
    const matchSearch =
      query.length === 0 ||
      fmtDate(record.clockIn ?? record.clockOut ?? record.date).toLowerCase().includes(query) ||
      record.status.toLowerCase().includes(query) ||
      String(record.notes ?? "")
        .toLowerCase()
        .includes(query);
    const matchStatus =
      statusFilter === "All Statuses" || record.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const filteredLeave = leave.filter((record) => {
    const leaveType = fmtLeaveType(record.type);
    const matchSearch =
      query.length === 0 ||
      leaveType.toLowerCase().includes(query) ||
      String(record.reason ?? "")
        .toLowerCase()
        .includes(query) ||
      fmtDate(record.startDate).toLowerCase().includes(query) ||
      fmtDate(record.endDate).toLowerCase().includes(query);
    const matchStatus =
      statusFilter === "All Statuses" || record.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const filteredPayroll = payroll.filter((record) => {
    const matchSearch =
      query.length === 0 ||
      record.month.toLowerCase().includes(query) ||
      String(record.baseSalary).toLowerCase().includes(query) ||
      String(record.netPay).toLowerCase().includes(query);
    const matchStatus =
      statusFilter === "All Statuses" || record.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const filteredDocuments = employeeDocs.filter((doc) => {
    const category = docCategoryLabel(doc.category);
    return (
      query.length === 0 ||
      doc.name.toLowerCase().includes(query) ||
      category.toLowerCase().includes(query) ||
      String(doc.uploadedBy ?? "")
        .toLowerCase()
        .includes(query)
    );
  });

  const attendanceByDate = attendance.reduce<
    Record<string, (typeof attendance)[number]>
  >((acc, row) => {
    acc[toDateKey(row.clockIn ?? row.clockOut ?? row.date)] = row;
    return acc;
  }, {});

  const allDateKeys = Object.keys(attendanceByDate).sort();
  const minDateKey = allDateKeys[0] ?? "";
  const maxDateKey = allDateKeys[allDateKeys.length - 1] ?? "";
  const effectiveFrom = fromDate || minDateKey;
  const effectiveTo = toDate || maxDateKey;
  const isInvalidRange = Boolean(
    effectiveFrom && effectiveTo && effectiveFrom > effectiveTo,
  );

  const dayRows =
    isInvalidRange || !effectiveFrom || !effectiveTo
      ? []
      : buildDateRange(effectiveFrom, effectiveTo).map((dateKey) => {
          const record = attendanceByDate[dateKey];
          const netHours = record?.hours ?? 0;
          const progress = Math.max(
            0,
            Math.min(100, Math.round((netHours / 8) * 100)),
          );
          return {
            dateKey,
            record,
            netHours,
            progress,
          };
        });

  const pageCount = Math.ceil(dayRows.length / CARDS_PER_PAGE);
  const visibleDayRows = dayRows.slice((cardPage - 1) * CARDS_PER_PAGE, cardPage * CARDS_PER_PAGE);

  const currentStatusOptions =
    tab === "attendance"
      ? ["All Statuses", "PRESENT", "LATE", "ABSENT", "HALF_DAY"]
      : tab === "leave"
        ? ["All Statuses", "PENDING", "APPROVED", "REJECTED"]
        : ["All Statuses", "PENDING", "PROCESSED", "FAILED"];

  const showStatusFilter =
    tab === "attendance" || tab === "leave" || tab === "payroll";

  const activeCount =
    tab === "monthly"
      ? dayRows.length
      : tab === "attendance"
        ? filteredAttendance.length
        : tab === "leave"
          ? filteredLeave.length
          : tab === "payroll"
            ? filteredPayroll.length
            : filteredDocuments.length;

  function resetUploadDocumentForm() {
    setDocUploadForm({
      name: "",
      category: "CONTRACTS",
      file: null,
    });
  }

  function openEditDocument(doc: DocumentRecord) {
    setEditingDoc(doc);
    setDocEditForm({
      name: doc.name,
      category: doc.category,
      file: null,
    });
  }

  async function handleUploadDocument() {
    if (!id || !docUploadForm.name.trim() || !docUploadForm.file) {
      toast("Document name and file are required.", "error");
      return;
    }

    try {
      setDocSaving(true);
      await documents.upload({
        name: docUploadForm.name.trim(),
        category: docUploadForm.category,
        employeeId: id,
        file: docUploadForm.file,
      });
      await refreshDocuments(id);
      setShowUploadDoc(false);
      resetUploadDocumentForm();
      toast("Document uploaded.", "success");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to upload document",
        "error",
      );
    } finally {
      setDocSaving(false);
    }
  }

  async function handleUpdateDocument() {
    if (!id || !editingDoc || !docEditForm.name.trim()) {
      toast("Document name is required.", "error");
      return;
    }

    try {
      setDocSaving(true);
      await documents.update(editingDoc.id, {
        name: docEditForm.name.trim(),
        category: docEditForm.category,
        file: docEditForm.file ?? undefined,
      });
      await refreshDocuments(id);
      setEditingDoc(null);
      toast("Document updated.", "success");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to update document",
        "error",
      );
    } finally {
      setDocSaving(false);
    }
  }

  async function handleDeleteDocument(doc: DocumentRecord) {
    if (!id) return;

    try {
      setDocSaving(true);
      await documents.delete(doc.id);
      await refreshDocuments(id);
      if (editingDoc?.id === doc.id) {
        setEditingDoc(null);
      }
      setDeletingDoc(null);
      setDeleteConfirmText("");
      toast("Document deleted.", "success");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to delete document",
        "error",
      );
    } finally {
      setDocSaving(false);
    }
  }

  async function handleDownloadDocument(doc: DocumentRecord) {
    const sourceUrl = doc.url ?? doc.fileUrl;
    if (!sourceUrl) {
      toast("No file URL is available for this document.", "error");
      return;
    }

    try {
      await downloadFromUrl(sourceUrl, doc.name);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to download document",
        "error",
      );
    }
  }

  if (!data || !employee) return null;

  return (
    <PageWrapper>
      {/* Back button */}
      <button
        onClick={() => navigate(-1)}
        className="mb-5 flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft size={14} /> Back
      </button>

      {/* Header card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 mb-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          {employee.avatarUrl ? (
            <img
              src={employee.avatarUrl}
              alt={employee.name}
              className="w-14 h-14 rounded-full object-cover border-2 border-teal-200 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-teal-100 flex items-center justify-center shrink-0 text-teal-700 text-xl font-bold">
              {employee.name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-xl font-bold text-slate-900">
                {employee.name}
              </h1>
              <Badge status={statusLabel[employee.status]} />
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              {employee.role} &middot; {employee.department}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Joined {fmtDate(employee.joinDate)} &middot; {employee.email}
            </p>
          </div>
        </div>
      </div>

      {/* Leave balance summary — policy-based (primary) with legacy fallback */}
      {(policyLeaveBalances.length > 0 || leaveBalance) && (
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-slate-700 mb-3">
            Leave Balance
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {policyLeaveBalances.length > 0
              ? policyLeaveBalances.map(({ policyId, name, used, total, remaining }) => (
                  <div key={policyId} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                    <p className="text-slate-500 text-xs mb-1 truncate" title={name}>{name}</p>
                    <p className="text-slate-900 text-2xl font-bold mb-1">
                      {remaining}{" "}
                      <span className="text-slate-400 text-sm font-normal">days left</span>
                    </p>
                    <p className="text-slate-400 text-xs">{used} used of {total}</p>
                  </div>
                ))
              : leaveBalance
              ? (
                  [
                    { label: "Annual", used: leaveBalance.annualLeaveUsed, total: leaveBalance.annualLeaveTotal },
                    { label: "Sick", used: leaveBalance.sickLeaveUsed, total: leaveBalance.sickLeaveTotal },
                    { label: "Personal", used: leaveBalance.personalLeaveUsed, total: leaveBalance.personalLeaveTotal },
                    { label: "Maternity / Paternity", used: leaveBalance.maternityLeaveUsed, total: leaveBalance.maternityLeaveTotal },
                  ] as const
                ).map(({ label, used, total }) => (
                  <div key={label} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                    <p className="text-slate-500 text-xs mb-1">{label}</p>
                    <p className="text-slate-900 text-2xl font-bold mb-1">
                      {Math.max(0, total - used)}{" "}
                      <span className="text-slate-400 text-sm font-normal">days left</span>
                    </p>
                    <p className="text-slate-400 text-xs">{used} used of {total}</p>
                  </div>
                ))
              : null}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-4 flex-wrap">
        <TabButton active={tab === "monthly"} onClick={() => setTab("monthly")}>
          Monthly Summary
        </TabButton>
        <TabButton
          active={tab === "attendance"}
          onClick={() => setTab("attendance")}
        >
          Attendance ({attendance.length})
        </TabButton>
        <TabButton active={tab === "leave"} onClick={() => setTab("leave")}>
          Leave ({leave.length})
        </TabButton>
        <TabButton active={tab === "payroll"} onClick={() => setTab("payroll")}>
          Payroll ({payroll.length})
        </TabButton>
        {canManageDocuments && (
          <TabButton
            active={tab === "documents"}
            onClick={() => setTab("documents")}
          >
            Documents ({employeeDocs.length})
          </TabButton>
        )}
      </div>

      {tab !== "monthly" && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="whitespace-nowrap text-xs text-slate-500">
            {activeCount} records in view
          </span>
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
            <div className="relative">
              <input
                type="text"
                placeholder={
                  tab === "attendance"
                    ? "Search date, status, or notes..."
                    : tab === "leave"
                      ? "Search leave type, reason, or dates..."
                      : tab === "payroll"
                        ? "Search month or payroll values..."
                        : "Search document name, category, or uploader..."
                }
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="bg-white border border-slate-200 text-slate-700 placeholder-slate-400 text-sm rounded-lg px-4 py-2 w-64 pr-8 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 shadow-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-base leading-none"
                >
                  ×
                </button>
              )}
            </div>
            {showStatusFilter && (
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none shadow-sm"
              >
                {currentStatusOptions.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            )}
            {tab === "documents" && canManageDocuments && (
              <button
                type="button"
                onClick={() => setShowUploadDoc(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-3 py-2 text-sm font-medium text-white hover:bg-teal-600"
              >
                <Upload size={14} /> Upload Document
              </button>
            )}
          </div>
        </div>
      )}

      {tab === "monthly" && (
        <div className="space-y-4 mb-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex flex-wrap items-end gap-3">
              <span className="text-xs text-slate-500">
                {activeCount} days in view
              </span>
              <div className="ml-auto flex flex-wrap items-end gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(event) => setFromDate(event.target.value)}
                    className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 shadow-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(event) => setToDate(event.target.value)}
                    className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400 shadow-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFromDate("");
                    setToDate("");
                  }}
                  className="text-xs text-slate-500 hover:text-slate-700 font-medium px-3 py-2"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          {isInvalidRange ? (
            <div className="bg-white border border-red-200 rounded-xl p-5 text-red-700 text-sm shadow-sm">
              Invalid range: From date must be before To date.
            </div>
          ) : dayRows.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-400 text-sm shadow-sm">
              No attendance records found for the selected date range.
            </div>
          ) : (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleDayRows.map(({ dateKey, record, progress }) => (
                <div
                  key={dateKey}
                  className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <h3 className="font-semibold text-slate-900 text-sm">
                      {fmtRangeDate(dateKey)}
                    </h3>
                    <div
                      className="relative h-12 w-12 rounded-full"
                      style={{
                        background: `conic-gradient(#14b8a6 ${progress}%, #e2e8f0 ${progress}% 100%)`,
                      }}
                    >
                      <div className="absolute inset-1.25 rounded-full bg-white flex items-center justify-center text-[10px] font-semibold text-slate-700">
                        {progress}%
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Status</span>
                      <StatusPill
                        label={record?.status ?? "NO_RECORD"}
                        colorClass={
                          record
                            ? (attendanceStatusColor[record.status] ??
                              "text-slate-600 bg-slate-100")
                            : "text-slate-600 bg-slate-100"
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Clock In</span>
                      <span className="font-medium text-slate-700">
                        {fmt(record?.clockIn)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Clock Out</span>
                      <span className="font-medium text-slate-700">
                        {fmt(record?.clockOut)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2 font-semibold">
                      <span className="text-slate-700">Net Hours</span>
                      <span className="text-slate-800">
                        {record?.clockIn && record?.clockOut
                          ? formatDurationHMS((new Date(record.clockOut).getTime() - new Date(record.clockIn).getTime()) / 3600000)
                          : record?.hours != null
                            ? formatDurationHMS(record.hours)
                            : "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Target Completion</span>
                      <span className="font-medium text-teal-700">
                        {progress}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Overtime</span>
                      <span className="font-medium text-slate-700">
                        {record?.overtime ? `${record.overtime}h` : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {pageCount > 1 && (
              <div className="flex items-center justify-center gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setCardPage((p) => p - 1)}
                  disabled={cardPage === 1}
                  className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <span className="text-sm text-slate-500">
                  Page {cardPage} of {pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setCardPage((p) => p + 1)}
                  disabled={cardPage === pageCount}
                  className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            )}
            </>
          )}
        </div>
      )}

      {/* Attendance tab */}
      {tab === "attendance" && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          {attendance.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              No attendance records found.
            </div>
          ) : filteredAttendance.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              No attendance records match your current search/filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-225">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    {[
                      "Date",
                      "Clock In",
                      "Clock Out",
                      "Gross",
                      "Break",
                      "Net",
                      "Status",
                      "Overtime",
                      "Notes",
                      "HR Edited",
                      "OT Action",
                    ].map((h) => (
                      <th
                        key={h}
                        className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-4 py-3"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredAttendance.map((r) => (
                    <tr
                      key={r.id}
                      className="border-b border-slate-100 hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 text-sm text-slate-700">
                        {fmtDate(r.clockIn ?? r.clockOut ?? r.date)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {fmt(r.clockIn)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {fmt(r.clockOut)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {r.grossHours != null ? `${r.grossHours}h` : "—"}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500">
                        {r.breakHours > 0 ? `${r.breakHours}h` : "—"}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-700">
                        {r.hours != null ? `${r.hours}h` : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill
                          label={r.status}
                          colorClass={
                            attendanceStatusColor[r.status] ??
                            "text-slate-600 bg-slate-100"
                          }
                        />
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {r.overtime > 0 ? (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded ${
                              r.overtimeStatus === "APPROVED"
                                ? "bg-emerald-50 text-emerald-700"
                                : r.overtimeStatus === "REJECTED"
                                  ? "bg-red-50 text-red-600"
                                  : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {r.overtime}h
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500 max-w-45 truncate">
                        {r.notes ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {r.editedByHr ? (
                          <span className="text-amber-600 font-medium text-xs">
                            Yes
                          </span>
                        ) : (
                          <span className="text-slate-400 text-xs">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {(r.overtime > 0 && !r.overtimeStatus) ||
                        r.overtimeStatus === "PENDING" ? (
                          <div className="flex gap-1.5">
                            <button
                              onClick={() =>
                                void decideOvertime(r.id, "REJECTED")
                              }
                              disabled={savingOtId === r.id}
                              className="px-2 py-1 text-[11px] font-medium rounded border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              Reject
                            </button>
                            <button
                              onClick={() =>
                                void decideOvertime(r.id, "APPROVED")
                              }
                              disabled={savingOtId === r.id}
                              className="px-2 py-1 text-[11px] font-medium rounded bg-emerald-500 hover:bg-emerald-600 text-white disabled:opacity-50"
                            >
                              {savingOtId === r.id ? "…" : "Approve"}
                            </button>
                          </div>
                        ) : r.overtime > 0 ? (
                          <span
                            className={`text-[11px] font-medium ${
                              r.overtimeStatus === "APPROVED"
                                ? "text-emerald-600"
                                : "text-red-500"
                            }`}
                          >
                            {r.overtimeStatus === "APPROVED"
                              ? "Approved"
                              : "Rejected"}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Leave tab */}
      {tab === "leave" && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          {leave.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              No leave requests found.
            </div>
          ) : filteredLeave.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              No leave records match your current search/filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-175">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    {[
                      "Type",
                      "From",
                      "To",
                      "Days",
                      "Status",
                      "Reason",
                      "Attachment",
                      "Review Note",
                    ].map((h) => (
                      <th
                        key={h}
                        className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-4 py-3"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredLeave.map((l) => (
                    <tr
                      key={l.id}
                      className="border-b border-slate-100 hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 text-sm text-slate-700">
                        {fmtLeaveType(l.type)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {fmtDate(l.startDate)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {fmtDate(l.endDate)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {l.days}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill
                          label={l.status}
                          colorClass={
                            leaveStatusColor[l.status] ??
                            "text-slate-600 bg-slate-100"
                          }
                        />
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500 max-w-45 truncate">
                        {l.reason ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {l.attachmentUrl ? (
                          <a
                            href={l.attachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-teal-600 hover:underline whitespace-nowrap"
                          >
                            <Paperclip size={13} />
                            View
                          </a>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500 max-w-45 truncate">
                        {l.reviewNote ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Payroll tab */}
      {tab === "payroll" && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          {payroll.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              No payroll records found.
            </div>
          ) : filteredPayroll.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              No payroll records match your current search/filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-120">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    {["Month", "Base Salary", "Net Pay", "Status"].map((h) => (
                      <th
                        key={h}
                        className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-4 py-3"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredPayroll.map((p) => (
                    <tr
                      key={p.id}
                      className="border-b border-slate-100 hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 text-sm text-slate-700">
                        {p.month}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        ${Number(p.baseSalary).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-800">
                        ${Number(p.netPay).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill
                          label={p.status}
                          colorClass={
                            payrollStatusColor[p.status] ??
                            "text-slate-600 bg-slate-100"
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "documents" && canManageDocuments && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          {employeeDocs.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              No documents found for this employee.
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              No documents match your search.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-170">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    {[
                      "Document",
                      "Category",
                      "Type",
                      "Size",
                      "Uploaded By",
                      "Date",
                      "Actions",
                    ].map((h) => (
                      <th
                        key={h}
                        className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-4 py-3"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredDocuments.map((doc) => (
                    <tr
                      key={doc.id}
                      className="border-b border-slate-100 hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 text-sm text-slate-700 font-medium">
                        {doc.name}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {docCategoryLabel(doc.category)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500">
                        {doc.type ?? "FILE"}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500">
                        {formatFileSize(doc.size)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500">
                        {doc.uploadedBy ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500">
                        {doc.createdAt ? fmtDate(doc.createdAt) : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDownloadDocument(doc)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-sm font-medium text-teal-700 hover:bg-teal-100"
                          >
                            <Download size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDocument(doc)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={docSaving}
                            onClick={() => {
                              setDeletingDoc(doc);
                              setDeleteConfirmText("");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        isOpen={showUploadDoc}
        onClose={() => {
          if (docSaving) return;
          setShowUploadDoc(false);
          resetUploadDocumentForm();
        }}
        title="Upload Document"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              Document Name
            </label>
            <input
              value={docUploadForm.name}
              onChange={(event) =>
                setDocUploadForm((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              Category
            </label>
            <select
              value={docUploadForm.category}
              onChange={(event) =>
                setDocUploadForm((current) => ({
                  ...current,
                  category: event.target.value as DocumentRecord["category"],
                }))
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            >
              {documentCategoryOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">File</label>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 cursor-pointer hover:border-teal-300">
              <span className="text-sm text-slate-600 truncate">
                {docUploadForm.file?.name ?? "Choose a file"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600">
                <Upload size={12} /> Browse
              </span>
              <input
                type="file"
                className="hidden"
                onChange={(event) =>
                  setDocUploadForm((current) => ({
                    ...current,
                    file: event.target.files?.[0] ?? null,
                  }))
                }
              />
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowUploadDoc(false);
                resetUploadDocumentForm();
              }}
              className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleUploadDocument()}
              disabled={docSaving}
              className="rounded-lg bg-teal-500 px-5 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:opacity-60"
            >
              {docSaving ? "Uploading..." : "Upload"}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(editingDoc)}
        onClose={() => {
          if (docSaving) return;
          setEditingDoc(null);
        }}
        title="Edit Document"
      >
        {editingDoc ? (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                Document Name
              </label>
              <input
                value={docEditForm.name}
                onChange={(event) =>
                  setDocEditForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                Category
              </label>
              <select
                value={docEditForm.category}
                onChange={(event) =>
                  setDocEditForm((current) => ({
                    ...current,
                    category: event.target.value as DocumentRecord["category"],
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              >
                {documentCategoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                Replace File (optional)
              </label>
              <label className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 cursor-pointer hover:border-teal-300">
                <span className="text-sm text-slate-600 truncate">
                  {docEditForm.file?.name ?? "Keep current file"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600">
                  <Upload size={12} /> Browse
                </span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(event) =>
                    setDocEditForm((current) => ({
                      ...current,
                      file: event.target.files?.[0] ?? null,
                    }))
                  }
                />
              </label>
            </div>
            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleUpdateDocument()}
                disabled={docSaving}
                className="rounded-lg bg-teal-500 px-5 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:opacity-60"
              >
                {docSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center text-sm text-slate-400">
            <FileText size={20} className="mx-auto mb-2" />
            No document selected.
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(deletingDoc)}
        onClose={() => {
          if (docSaving) return;
          setDeletingDoc(null);
          setDeleteConfirmText("");
        }}
        title="Delete Document"
      >
        {deletingDoc ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              This action is permanent and cannot be undone.
            </div>
            <div className="text-sm text-slate-700">
              You are deleting{" "}
              <span className="font-semibold">{deletingDoc.name}</span>.
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                Type <span className="font-semibold text-red-600">delete</span>{" "}
                to confirm
              </label>
              <input
                value={deleteConfirmText}
                onChange={(event) => setDeleteConfirmText(event.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-300"
                placeholder="delete"
              />
            </div>
            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDeletingDoc(null);
                  setDeleteConfirmText("");
                }}
                disabled={docSaving}
                className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteDocument(deletingDoc)}
                disabled={docSaving || deleteConfirmText.trim() !== "delete"}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-100 disabled:opacity-60"
              >
                <Trash2 size={14} /> Delete Document
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </PageWrapper>
  );
}
