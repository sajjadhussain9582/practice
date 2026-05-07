import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, FolderOpen, Upload, X } from "lucide-react";
import { Modal, PageHeader, PageWrapper } from "../components/ui";
import { useToast } from "../components/Toast";
import { documents, employees, type EmployeeRecord } from "../lib/api";
import type { DocumentRecord } from "../lib/api";

type DocumentRow = DocumentRecord & {
  employee?: {
    id: string;
    name: string;
  } | null;
};

type DocumentCategory = DocumentRecord["category"];

type FolderGroup = {
  id: string;
  name: string;
  email: string;
  fileCount: number;
};

type DocumentFormState = {
  name: string;
  category: DocumentCategory;
  employeeId: string;
  file: File | null;
};

const categoryOptions: Array<{ value: DocumentCategory; label: string }> = [
  { value: "CONTRACTS", label: "Contracts" },
  { value: "TAX_FORMS", label: "Tax Forms" },
  { value: "IDENTITY", label: "Identity" },
  { value: "LEGAL", label: "Legal" },
  { value: "REVIEWS", label: "Reviews" },
  { value: "POLICIES", label: "Policies" },
];

const initialFormState: DocumentFormState = {
  name: "",
  category: "CONTRACTS",
  employeeId: "",
  file: null,
};

function formatFileSize(size: string | number | null | undefined): string {
  const bytes = typeof size === "number" ? size : Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function useImagePreview(file: File | null) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return previewUrl;
}

function FilePickerCard({
  file,
  previewUrl,
  onPick,
  onClear,
  helper,
  actionLabel,
}: {
  file: File | null;
  previewUrl: string | null;
  onPick: () => void;
  onClear: () => void;
  helper: string;
  actionLabel: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
      {file ? (
        <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={file.name}
              className="h-14 w-14 rounded-lg border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-500">
              <FileText size={18} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-700">
              {file.name}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              {formatFileSize(file.size)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClear}
            className="rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Remove selected file"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <div className="text-center">
          <Upload size={22} className="mx-auto mb-2 text-slate-400" />
          <p className="text-sm font-medium text-slate-600">
            Choose a file to upload
          </p>
          <p className="mt-1 text-xs text-slate-400">{helper}</p>
        </div>
      )}

      <div className="mt-3 flex justify-center">
        <button
          type="button"
          onClick={onPick}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-teal-300 hover:text-teal-700"
        >
          <Upload size={14} />
          {actionLabel}
        </button>
      </div>
    </div>
  );
}

export default function Documents() {
  const navigate = useNavigate();
  const toast = useToast();
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [employeeList, setEmployeeList] = useState<EmployeeRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [uploadForm, setUploadForm] =
    useState<DocumentFormState>(initialFormState);

  const uploadPreviewUrl = useImagePreview(uploadForm.file);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [docData, employeeData] = await Promise.all([
        documents.list(),
        employees.list(),
      ]);
      setDocs(docData as DocumentRow[]);
      setEmployeeList(employeeData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const folderGroups = useMemo<FolderGroup[]>(() => {
    const query = search.trim().toLowerCase();
    const countedByEmployee = docs.reduce<Record<string, number>>(
      (acc, doc) => {
        if (doc.employeeId) {
          acc[doc.employeeId] = (acc[doc.employeeId] ?? 0) + 1;
        }
        return acc;
      },
      {},
    );

    return employeeList
      .map((employee) => ({
        id: employee.id,
        name: employee.name,
        email: employee.email,
        fileCount: countedByEmployee[employee.id] ?? 0,
      }))
      .filter((folder) => {
        if (!query) return true;
        return (
          folder.name.toLowerCase().includes(query) ||
          folder.email.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [docs, employeeList, search]);

  function resetUploadForm() {
    setUploadForm(initialFormState);
    if (uploadInputRef.current) {
      uploadInputRef.current.value = "";
    }
  }

  async function handleUpload() {
    if (!uploadForm.name.trim() || !uploadForm.file) {
      toast("Document name and file are required.", "error");
      return;
    }

    try {
      setSaving(true);
      await documents.upload({
        name: uploadForm.name.trim(),
        category: uploadForm.category,
        employeeId: uploadForm.employeeId || undefined,
        file: uploadForm.file,
      });
      toast("Document uploaded.", "success");
      setShowUpload(false);
      resetUploadForm();
      await loadData();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to upload document",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageWrapper>
      <PageHeader
        title="Document Vault"
        subtitle="Open employee folders to manage their documents"
        searchPlaceholder="Search folder by employee name or email..."
        searchValue={search}
        onSearch={setSearch}
      >
        <button
          onClick={() => {
            resetUploadForm();
            setShowUpload(true);
          }}
          className="flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-white hover:bg-teal-600"
        >
          <Upload size={14} /> Upload Document
        </button>
      </PageHeader>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {loading ? (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-400 shadow-sm">
            Loading documents...
          </div>
        ) : folderGroups.length === 0 ? (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white py-12 text-center shadow-sm">
            <FileText size={28} className="mx-auto mb-2 text-slate-300" />
            <p className="text-sm text-slate-400">No employee folders found.</p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {folderGroups.map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() =>
                  navigate(`/employees/${folder.id}/history?tab=documents`)
                }
                className="h-24 w-40 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 hover:border-teal-300 hover:bg-teal-50"
              >
                <div className="mb-2 inline-flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-slate-600">
                  <FolderOpen size={14} />
                </div>
                <p className="font-medium truncate">{folder.name}</p>

                <p className="mt-1 text-xs text-slate-400">
                  {folder.fileCount} file{folder.fileCount === 1 ? "" : "s"}
                </p>
              </button>
            ))}
            {folderGroups.length === 0 && (
              <div className="w-full rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400">
                No employee folders match your search.
              </div>
            )}
          </div>
        )}
      </div>

      <Modal
        isOpen={showUpload}
        onClose={() => setShowUpload(false)}
        title="Upload Document"
      >
        <div className="space-y-4">
          <input
            ref={uploadInputRef}
            type="file"
            className="hidden"
            onChange={(event) => {
              const nextFile = event.target.files?.[0] ?? null;
              setUploadForm((current) => ({
                ...current,
                file: nextFile,
                name:
                  current.name || nextFile?.name.replace(/\.[^.]+$/, "") || "",
              }));
            }}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                Document Name
              </label>
              <input
                value={uploadForm.name}
                onChange={(event) =>
                  setUploadForm((current) => ({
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
                value={uploadForm.category}
                onChange={(event) =>
                  setUploadForm((current) => ({
                    ...current,
                    category: event.target.value as DocumentCategory,
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              >
                {categoryOptions.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-500">
              Assign to Employee
            </label>
            <select
              value={uploadForm.employeeId}
              onChange={(event) =>
                setUploadForm((current) => ({
                  ...current,
                  employeeId: event.target.value,
                }))
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            >
              <option value="">Shared / org-wide document</option>
              {employeeList.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.name}
                </option>
              ))}
            </select>
          </div>

          <FilePickerCard
            file={uploadForm.file}
            previewUrl={uploadPreviewUrl}
            onPick={() => uploadInputRef.current?.click()}
            onClear={() => {
              setUploadForm((current) => ({ ...current, file: null }));
              if (uploadInputRef.current) {
                uploadInputRef.current.value = "";
              }
            }}
            helper="Images, PDF, DOC, and other files up to 25MB"
            actionLabel={
              uploadForm.file ? "Choose different file" : "Choose file"
            }
          />
        </div>

        <div className="mt-5 flex justify-end gap-3">
          <button
            onClick={() => setShowUpload(false)}
            className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700"
          >
            Cancel
          </button>
          <button
            onClick={() => void handleUpload()}
            disabled={saving}
            className="rounded-lg bg-teal-500 px-5 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:opacity-60"
          >
            {saving ? "Uploading..." : "Upload"}
          </button>
        </div>
      </Modal>
    </PageWrapper>
  );
}
