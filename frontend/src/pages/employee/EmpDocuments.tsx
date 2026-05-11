import { useCallback, useEffect, useState } from "react";
import { FileText, Download, Eye, Search, Upload, X } from "lucide-react";
import { PageWrapper, PageHeader, Modal } from "../../components/ui";
import { useAuth } from "../../context/useAuth";
import { documents, type DocumentRecord } from "../../lib/api";
import { downloadFromUrl } from "../../lib/download";
import { docCategoryLabel } from "../../lib/employeeAdapters";
import { useToast } from "../../components/Toast";

const categoryColors: Record<string, string> = {
  Contracts: "bg-teal-50 text-teal-700 border-teal-200",
  "Tax Forms": "bg-blue-50 text-blue-700 border-blue-200",
  Identity: "bg-purple-50 text-purple-700 border-purple-200",
  Legal: "bg-amber-50 text-amber-700 border-amber-200",
  Reviews: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Policies: "bg-slate-100 text-slate-700 border-slate-200",
};

type ApiDoc = {
  id: string;
  name: string;
  category: string;
  size: string | null;
  type: string;
  createdAt: string;
  fileUrl: string | null;
};

const employeeUploadCategories: Array<{
  value: DocumentRecord["category"];
  label: string;
}> = [
  { value: "IDENTITY", label: "Identity" },
  { value: "TAX_FORMS", label: "Tax Forms" },
  { value: "LEGAL", label: "Legal" },
];

function getDocumentType(name: string) {
  const extension = name.split(".").pop()?.toUpperCase();
  return extension || "FILE";
}

export default function EmpDocuments() {
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const [list, setList] = useState<ApiDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadForm, setUploadForm] = useState<{
    name: string;
    category: DocumentRecord["category"];
    file: File | null;
  }>({
    name: "",
    category: "IDENTITY",
    file: null,
  });

  const load = useCallback(async () => {
    if (!isAuthenticated || user?.role !== "EMPLOYEE") {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const data = await documents.list();
      setList(
        data.map((doc: DocumentRecord) => ({
          id: doc.id,
          name: doc.name,
          category: doc.category,
          size: doc.size ?? null,
          type: doc.type ?? getDocumentType(doc.name),
          createdAt: doc.createdAt ?? new Date().toISOString(),
          fileUrl: doc.url ?? null,
        })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = list.filter((d) => {
    const cat = docCategoryLabel(d.category);
    const q = search.toLowerCase();
    return d.name.toLowerCase().includes(q) || cat.toLowerCase().includes(q);
  });

  function resetUploadForm() {
    setUploadForm({
      name: "",
      category: "IDENTITY",
      file: null,
    });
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
        file: uploadForm.file,
      });
      toast("Document uploaded successfully.", "success");
      setShowUpload(false);
      resetUploadForm();
      await load();
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Failed to upload document",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDownload(document: ApiDoc) {
    if (!document.fileUrl) {
      toast("No file URL is available for this document.", "error");
      return;
    }

    try {
      await downloadFromUrl(document.fileUrl, document.name);
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Failed to download document",
        "error",
      );
    }
  }

  if (!isAuthenticated || user?.role !== "EMPLOYEE") {
    return (
      <PageWrapper>
        <PageHeader
          title="My Documents"
          subtitle="Sign in as an employee to view documents."
        />
      </PageWrapper>
    );
  }

  return (
    <PageWrapper>
      <PageHeader
        title="My Documents"
        subtitle="Access your contracts, payslips, and HR documents"
        searchPlaceholder="Search documents..."
        searchValue={search}
        onSearch={setSearch}
      >
        <button
          type="button"
          onClick={() => setShowUpload(true)}
          className="flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-600"
        >
          <Upload size={14} />
          Upload Document
        </button>
      </PageHeader>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm text-slate-400 text-sm">
          Loading…
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm">
          <FileText size={32} className="mx-auto mb-2 text-slate-300" />
          <p className="text-slate-400 text-sm">No documents found</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5  lg:grid-cols-6 gap-4">
          {filtered.map((doc) => {
            const cat = docCategoryLabel(doc.category);
            const dateStr = new Date(doc.createdAt).toLocaleDateString();
            return (
              <div
                key={doc.id}
                className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:border-teal-300 transition-colors group"
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                    <FileText size={18} className="text-slate-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-800 text-sm font-medium truncate leading-snug">
                      {doc.name}
                    </p>
                    <p className="text-slate-400 text-xs mt-0.5">
                      {doc.size ?? "—"} &middot; {doc.type}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-medium border px-2 py-0.5 rounded-md ${
                      categoryColors[cat] ??
                      "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                  >
                    {cat}
                  </span>
                  <p className="text-slate-400 text-xs">{dateStr}</p>
                </div>
                <div
                  className="flex gap-2 mt-3 pt-3 border-t border-slate-100 
                 transition-opacity"
                >
                  <a
                    href={doc.fileUrl ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs rounded-lg transition-colors border border-slate-200 ${
                      doc.fileUrl
                        ? "text-slate-600 bg-slate-50 hover:bg-slate-100 cursor-pointer"
                        : "text-slate-300 cursor-not-allowed pointer-events-none"
                    }`}
                  >
                    <Eye size={13} /> View
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDownload(doc)}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs rounded-lg transition-colors border border-teal-200 ${
                      doc.fileUrl
                        ? "text-teal-600 bg-teal-50 hover:bg-teal-100 cursor-pointer"
                        : "text-slate-300 cursor-not-allowed pointer-events-none"
                    }`}
                  >
                    <Download size={13} /> Download
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="mt-4 flex items-center gap-2 text-slate-400 text-xs">
          <Search size={12} />
          Showing {filtered.length} document{filtered.length !== 1 ? "s" : ""}
        </div>
      )}

      <Modal
        isOpen={showUpload}
        onClose={() => {
          setShowUpload(false);
          resetUploadForm();
        }}
        title="Upload Document"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">
              Document Name
            </label>
            <input
              value={uploadForm.name}
              onChange={(event) =>
                setUploadForm((prev) => ({ ...prev, name: event.target.value }))
              }
              placeholder="Enter document name"
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            />
          </div>

          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">
              Category
            </label>
            <select
              value={uploadForm.category}
              onChange={(event) =>
                setUploadForm((prev) => ({
                  ...prev,
                  category: event.target.value as DocumentRecord["category"],
                }))
              }
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-400"
            >
              {employeeUploadCategories.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-400">
              Allowed categories: Identity, Tax Forms, and Legal.
            </p>
          </div>

          <div>
            <label className="block text-slate-600 text-sm font-medium mb-1.5">
              File
            </label>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 cursor-pointer hover:border-teal-300">
              <span className="text-sm text-slate-600 truncate">
                {uploadForm.file?.name ?? "Choose a file"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600">
                <Upload size={12} />
                Browse
              </span>
              <input
                type="file"
                className="hidden"
                onChange={(event) =>
                  setUploadForm((prev) => ({
                    ...prev,
                    file: event.target.files?.[0] ?? null,
                  }))
                }
              />
            </label>
            {uploadForm.file && (
              <button
                type="button"
                onClick={() =>
                  setUploadForm((prev) => ({ ...prev, file: null }))
                }
                className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700"
              >
                <X size={12} /> Remove file
              </button>
            )}
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowUpload(false);
                resetUploadForm();
              }}
              className="flex-1 py-2.5 border border-slate-200 text-slate-600 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleUpload()}
              disabled={saving}
              className="flex-1 py-2.5 bg-teal-500 hover:bg-teal-600 text-white text-sm font-semibold rounded-lg disabled:opacity-60"
            >
              {saving ? "Uploading..." : "Upload"}
            </button>
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
