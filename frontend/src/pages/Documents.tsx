import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileText,
  FolderOpen,
  Pencil,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import { Modal, PageHeader, PageWrapper } from '../components/ui';
import { useToast } from '../components/Toast';
import {
  documents,
  employees,
  type DocumentRecord,
  type EmployeeRecord,
} from '../lib/api';
import { docCategoryLabel } from '../lib/employeeAdapters';

type DocumentRow = DocumentRecord & {
  employee?: {
    id: string;
    name: string;
  } | null;
};

type DocumentCategory = DocumentRecord['category'];

type DocumentFormState = {
  name: string;
  category: DocumentCategory;
  employeeId: string;
  file: File | null;
};

const categoryOptions: Array<{ value: DocumentCategory; label: string }> = [
  { value: 'CONTRACTS', label: 'Contracts' },
  { value: 'TAX_FORMS', label: 'Tax Forms' },
  { value: 'IDENTITY', label: 'Identity' },
  { value: 'LEGAL', label: 'Legal' },
  { value: 'REVIEWS', label: 'Reviews' },
  { value: 'POLICIES', label: 'Policies' },
];

const catColors: Record<string, string> = {
  Contracts: 'text-teal-600',
  'Tax Forms': 'text-blue-600',
  Identity: 'text-violet-600',
  Legal: 'text-green-600',
  Reviews: 'text-amber-600',
  Policies: 'text-orange-600',
};

const catBg: Record<string, string> = {
  Contracts: 'bg-teal-50',
  'Tax Forms': 'bg-blue-50',
  Identity: 'bg-violet-50',
  Legal: 'bg-green-50',
  Reviews: 'bg-amber-50',
  Policies: 'bg-orange-50',
};

const initialFormState: DocumentFormState = {
  name: '',
  category: 'CONTRACTS',
  employeeId: '',
  file: null,
};

function formatFileSize(size: string | number | null | undefined): string {
  const bytes = typeof size === 'number' ? size : Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function useImagePreview(file: File | null) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) {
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
            <p className="truncate text-sm font-medium text-slate-700">{file.name}</p>
            <p className="mt-0.5 text-xs text-slate-400">{formatFileSize(file.size)}</p>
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
          <p className="text-sm font-medium text-slate-600">Choose a file to upload</p>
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
  const toast = useToast();
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const editInputRef = useRef<HTMLInputElement | null>(null);

  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [employeeList, setEmployeeList] = useState<EmployeeRecord[]>([]);
  const [activeCategory, setActiveCategory] = useState<'ALL' | DocumentCategory>('ALL');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentRow | null>(null);
  const [uploadForm, setUploadForm] = useState<DocumentFormState>(initialFormState);
  const [editForm, setEditForm] = useState<DocumentFormState>(initialFormState);

  const uploadPreviewUrl = useImagePreview(uploadForm.file);
  const editPreviewUrl = useImagePreview(editForm.file);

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
      setError(err instanceof Error ? err.message : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    return categoryOptions.reduce<Record<DocumentCategory, number>>((acc, category) => {
      acc[category.value] = docs.filter(doc => doc.category === category.value).length;
      return acc;
    }, {
      CONTRACTS: 0,
      TAX_FORMS: 0,
      IDENTITY: 0,
      LEGAL: 0,
      REVIEWS: 0,
      POLICIES: 0,
    });
  }, [docs]);

  const filtered = useMemo(() => {
    return activeCategory === 'ALL'
      ? docs
      : docs.filter(doc => doc.category === activeCategory);
  }, [activeCategory, docs]);

  function resetUploadForm() {
    setUploadForm(initialFormState);
    if (uploadInputRef.current) {
      uploadInputRef.current.value = '';
    }
  }

  function resetEditForm(document?: DocumentRow | null) {
    if (!document) {
      setEditForm(initialFormState);
    } else {
      setEditForm({
        name: document.name,
        category: document.category,
        employeeId: document.employeeId ?? '',
        file: null,
      });
    }

    if (editInputRef.current) {
      editInputRef.current.value = '';
    }
  }

  async function handleUpload() {
    if (!uploadForm.name.trim() || !uploadForm.file) {
      toast('Document name and file are required.', 'error');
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
      toast('Document uploaded.', 'success');
      setShowUpload(false);
      resetUploadForm();
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to upload document', 'error');
    } finally {
      setSaving(false);
    }
  }

  function openEdit(document: DocumentRow) {
    setEditingDoc(document);
    resetEditForm(document);
  }

  async function handleUpdate() {
    if (!editingDoc || !editForm.name.trim()) {
      toast('Document name is required.', 'error');
      return;
    }

    try {
      setSaving(true);
      await documents.update(editingDoc.id, {
        name: editForm.name.trim(),
        category: editForm.category,
        employeeId: editForm.employeeId || null,
        file: editForm.file ?? undefined,
      });
      toast('Document updated.', 'success');
      setEditingDoc(null);
      resetEditForm();
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update document', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(document: DocumentRow) {
    const confirmed = window.confirm(`Delete ${document.name}? This also removes the uploaded file.`);
    if (!confirmed) return;

    try {
      setSaving(true);
      await documents.delete(document.id);
      toast('Document deleted.', 'success');
      if (editingDoc?.id === document.id) {
        setEditingDoc(null);
        resetEditForm();
      }
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete document', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageWrapper>
      <PageHeader title="Document Vault" subtitle="Upload and manage employee documents from one place">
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

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {categoryOptions.map(({ value, label }) => (
          <button
            key={value}
            onClick={() => setActiveCategory(value === activeCategory ? 'ALL' : value)}
            className={clsx(
              'rounded-xl border bg-white p-4 text-left shadow-sm',
              activeCategory === value
                ? 'border-teal-400 ring-1 ring-teal-400/30'
                : 'border-slate-200 hover:border-slate-300'
            )}
          >
            <div className={clsx('mb-2 flex h-8 w-8 items-center justify-center rounded-lg', catBg[label])}>
              <FolderOpen size={16} className={catColors[label]} />
            </div>
            <p className="text-sm font-medium text-slate-700">{label}</p>
            <p className="text-xs text-slate-400">{counts[value]} files</p>
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">Loading documents...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center">
            <FileText size={28} className="mx-auto mb-2 text-slate-300" />
            <p className="text-sm text-slate-400">No documents found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-190">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  {['Document', 'Category', 'Employee', 'Size', 'Uploaded By', 'Date', 'Actions'].map(header => (
                    <th key={header} className="px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(doc => {
                  const categoryLabel = docCategoryLabel(doc.category);
                  const employeeName = doc.employee?.name
                    ?? employeeList.find(employee => employee.id === doc.employeeId)?.name
                    ?? 'Shared';

                  return (
                    <tr key={doc.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className={clsx('flex h-9 w-9 items-center justify-center rounded-lg', catBg[categoryLabel])}>
                            <FolderOpen size={15} className={catColors[categoryLabel]} />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-slate-700">{doc.name}</p>
                            <p className="text-xs text-slate-400">{doc.type ?? 'FILE'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={clsx('text-xs font-semibold', catColors[categoryLabel])}>{categoryLabel}</span>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <UserRound size={13} className="text-slate-400" />
                          {employeeName}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-slate-500">{formatFileSize(doc.size)}</td>
                      <td className="px-5 py-3.5 text-sm text-slate-500">{doc.uploadedBy ?? '—'}</td>
                      <td className="px-5 py-3.5 text-sm text-slate-500">
                        {doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <a
                            href={doc.url ?? doc.fileUrl ?? '#'}
                            target="_blank"
                            rel="noreferrer"
                            className={clsx(
                              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition',
                              doc.url || doc.fileUrl
                                ? 'border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100'
                                : 'pointer-events-none border-slate-200 text-slate-300'
                            )}
                          >
                            <Download size={13} /> Download
                          </a>
                          <button
                            type="button"
                            onClick={() => openEdit(doc)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-100"
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(doc)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-50"
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={showUpload} onClose={() => setShowUpload(false)} title="Upload Document">
        <div className="space-y-4">
          <input
            ref={uploadInputRef}
            type="file"
            className="hidden"
            onChange={event => {
              const nextFile = event.target.files?.[0] ?? null;
              setUploadForm(current => ({
                ...current,
                file: nextFile,
                name: current.name || nextFile?.name.replace(/\.[^.]+$/, '') || '',
              }));
            }}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-500">Document Name</label>
              <input
                value={uploadForm.name}
                onChange={event => setUploadForm(current => ({ ...current, name: event.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Category</label>
              <select
                value={uploadForm.category}
                onChange={event => setUploadForm(current => ({ ...current, category: event.target.value as DocumentCategory }))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              >
                {categoryOptions.map(category => (
                  <option key={category.value} value={category.value}>{category.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-500">Assign to Employee</label>
            <select
              value={uploadForm.employeeId}
              onChange={event => setUploadForm(current => ({ ...current, employeeId: event.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            >
              <option value="">Shared / org-wide document</option>
              {employeeList.map(employee => (
                <option key={employee.id} value={employee.id}>{employee.name}</option>
              ))}
            </select>
          </div>

          <FilePickerCard
            file={uploadForm.file}
            previewUrl={uploadPreviewUrl}
            onPick={() => uploadInputRef.current?.click()}
            onClear={() => {
              setUploadForm(current => ({ ...current, file: null }));
              if (uploadInputRef.current) {
                uploadInputRef.current.value = '';
              }
            }}
            helper="Images, PDF, DOC, and other files up to 25MB"
            actionLabel={uploadForm.file ? 'Choose different file' : 'Choose file'}
          />
        </div>

        <div className="mt-5 flex justify-end gap-3">
          <button onClick={() => setShowUpload(false)} className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700">
            Cancel
          </button>
          <button
            onClick={() => void handleUpload()}
            disabled={saving}
            className="rounded-lg bg-teal-500 px-5 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:opacity-60"
          >
            {saving ? 'Uploading...' : 'Upload'}
          </button>
        </div>
      </Modal>

      <Modal isOpen={Boolean(editingDoc)} onClose={() => setEditingDoc(null)} title="Update Document">
        {editingDoc && (
          <div className="space-y-4">
            <input
              ref={editInputRef}
              type="file"
              className="hidden"
              onChange={event => {
                const nextFile = event.target.files?.[0] ?? null;
                setEditForm(current => ({ ...current, file: nextFile }));
              }}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-500">Document Name</label>
                <input
                  value={editForm.name}
                  onChange={event => setEditForm(current => ({ ...current, name: event.target.value }))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Category</label>
                <select
                  value={editForm.category}
                  onChange={event => setEditForm(current => ({ ...current, category: event.target.value as DocumentCategory }))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                >
                  {categoryOptions.map(category => (
                    <option key={category.value} value={category.value}>{category.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">Assign to Employee</label>
              <select
                value={editForm.employeeId}
                onChange={event => setEditForm(current => ({ ...current, employeeId: event.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              >
                <option value="">Shared / org-wide document</option>
                {employeeList.map(employee => (
                  <option key={employee.id} value={employee.id}>{employee.name}</option>
                ))}
              </select>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
              <p className="font-medium text-slate-700">Current file</p>
              <div className="mt-2 flex items-center justify-between gap-3">
                <div>
                  <p>{editingDoc.name}</p>
                  <p className="text-xs text-slate-400">{editingDoc.type ?? 'FILE'} • {formatFileSize(editingDoc.size)}</p>
                </div>
                {(editingDoc.url || editingDoc.fileUrl) && (
                  <a
                    href={editingDoc.url ?? editingDoc.fileUrl ?? '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-medium text-teal-600 hover:text-teal-700"
                  >
                    Open
                  </a>
                )}
              </div>
            </div>

            <FilePickerCard
              file={editForm.file}
              previewUrl={editPreviewUrl}
              onPick={() => editInputRef.current?.click()}
              onClear={() => {
                setEditForm(current => ({ ...current, file: null }));
                if (editInputRef.current) {
                  editInputRef.current.value = '';
                }
              }}
              helper="Leave empty to keep the current file, or choose a replacement"
              actionLabel={editForm.file ? 'Change selected file' : 'Change file'}
            />
          </div>
        )}

        <div className="mt-5 flex justify-end gap-3">
          <button
            onClick={() => {
              setEditingDoc(null);
              resetEditForm();
            }}
            className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700"
          >
            Cancel
          </button>
          <button
            onClick={() => void handleUpdate()}
            disabled={saving || !editingDoc}
            className="rounded-lg bg-teal-500 px-5 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </Modal>
    </PageWrapper>
  );
}
