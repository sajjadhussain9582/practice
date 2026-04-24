import { useCallback, useEffect, useState } from 'react';
import { FileText, Download, Eye, Search } from 'lucide-react';
import { PageWrapper, PageHeader } from '../../components/ui';
import { useAuth } from '../../context/useAuth';
import { documents, type DocumentRecord } from '../../lib/api';
import { docCategoryLabel } from '../../lib/employeeAdapters';

const categoryColors: Record<string, string> = {
  Contracts: 'bg-teal-50 text-teal-700 border-teal-200',
  'Tax Forms': 'bg-blue-50 text-blue-700 border-blue-200',
  Identity: 'bg-purple-50 text-purple-700 border-purple-200',
  Legal: 'bg-amber-50 text-amber-700 border-amber-200',
  Reviews: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Policies: 'bg-slate-100 text-slate-700 border-slate-200',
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

function getDocumentType(name: string) {
  const extension = name.split('.').pop()?.toUpperCase();
  return extension || 'FILE';
}

export default function EmpDocuments() {
  const { user, isAuthenticated } = useAuth();
  const [list, setList] = useState<ApiDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    if (!isAuthenticated || user?.role !== 'EMPLOYEE') {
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
          size: null,
          type: getDocumentType(doc.name),
          createdAt: doc.createdAt ?? new Date().toISOString(),
          fileUrl: doc.url ?? null,
        }))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = list.filter(d => {
    const cat = docCategoryLabel(d.category);
    const q = search.toLowerCase();
    return d.name.toLowerCase().includes(q) || cat.toLowerCase().includes(q);
  });

  if (!isAuthenticated || user?.role !== 'EMPLOYEE') {
    return (
      <PageWrapper>
        <PageHeader title="My Documents" subtitle="Sign in as an employee to view documents." />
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
      />

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm text-slate-400 text-sm">Loading…</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm">
          <FileText size={32} className="mx-auto mb-2 text-slate-300" />
          <p className="text-slate-400 text-sm">No documents found</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(doc => {
            const cat = docCategoryLabel(doc.category);
            const dateStr = new Date(doc.createdAt).toLocaleDateString();
            return (
              <div
                key={doc.id}
                className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:border-teal-300 transition-colors group"
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center flex-shrink-0">
                    <FileText size={18} className="text-slate-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-800 text-sm font-medium truncate leading-snug">{doc.name}</p>
                    <p className="text-slate-400 text-xs mt-0.5">
                      {doc.size ?? '—'} &middot; {doc.type}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-medium border px-2 py-0.5 rounded-md ${
                      categoryColors[cat] ?? 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {cat}
                  </span>
                  <p className="text-slate-400 text-xs">{dateStr}</p>
                </div>
                <div className="flex gap-2 mt-3 pt-3 border-t border-slate-100 opacity-0 group-hover:opacity-100 transition-opacity">
                  <a
                    href={doc.fileUrl ?? '#'}
                    target="_blank"
                    rel="noreferrer"
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs rounded-lg transition-colors border border-slate-200 ${
                      doc.fileUrl
                        ? 'text-slate-600 bg-slate-50 hover:bg-slate-100 cursor-pointer'
                        : 'text-slate-300 cursor-not-allowed pointer-events-none'
                    }`}
                  >
                    <Eye size={13} /> View
                  </a>
                  <a
                    href={doc.fileUrl ?? '#'}
                    download
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs rounded-lg transition-colors border border-teal-200 ${
                      doc.fileUrl
                        ? 'text-teal-600 bg-teal-50 hover:bg-teal-100 cursor-pointer'
                        : 'text-slate-300 cursor-not-allowed pointer-events-none'
                    }`}
                  >
                    <Download size={13} /> Download
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="mt-4 flex items-center gap-2 text-slate-400 text-xs">
          <Search size={12} />
          Showing {filtered.length} document{filtered.length !== 1 ? 's' : ''}
        </div>
      )}
    </PageWrapper>
  );
}
