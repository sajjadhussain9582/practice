import { useState } from 'react';
import { Upload, Download, FolderOpen } from 'lucide-react';
import { documents as initialDocs, documentCounts } from '../data/mockData';
import type { Document } from '../types';
import { PageHeader, Modal, PageWrapper } from '../components/ui';
import { clsx } from 'clsx';

const categories = Object.keys(documentCounts) as Document['category'][];
const catColors: Record<string, string> = {
  Contracts: 'text-teal-600',
  'Tax Forms': 'text-blue-600',
  Identity: 'text-purple-600',
  Legal: 'text-green-600',
  Reviews: 'text-amber-600',
  Policies: 'text-orange-600',
};
const catBg: Record<string, string> = {
  Contracts: 'bg-teal-50',
  'Tax Forms': 'bg-blue-50',
  Identity: 'bg-purple-50',
  Legal: 'bg-green-50',
  Reviews: 'bg-amber-50',
  Policies: 'bg-orange-50',
};

export default function Documents() {
  const [docs, setDocs] = useState(initialDocs);
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [showUpload, setShowUpload] = useState(false);
  const [form, setForm] = useState({ name: '', category: 'Contracts' as Document['category'] });

  const filtered = activeCategory === 'All' ? docs : docs.filter(d => d.category === activeCategory);

  function handleUpload() {
    if (!form.name) return;
    setDocs(prev => [...prev, {
      id: `d${Date.now()}`, name: form.name, category: form.category,
      size: '100 KB', uploadedBy: 'HR Admin',
      date: new Date().toLocaleDateString('en-US'), type: 'PDF',
    }]);
    setForm({ name: '', category: 'Contracts' });
    setShowUpload(false);
  }

  return (
    <PageWrapper>
      <PageHeader title="Document Vault" subtitle="Secure document storage indexed by employee">
        <button onClick={() => setShowUpload(true)} className="flex items-center gap-2 bg-teal-500 hover:bg-teal-600 text-white text-sm font-medium px-4 py-2 rounded-lg">
          <Upload size={14} /> Upload Document
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-5">
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat === activeCategory ? 'All' : cat)}
            className={clsx(
              'bg-white border rounded-xl p-4 text-left shadow-sm',
              activeCategory === cat ? 'border-teal-400 ring-1 ring-teal-400/30' : 'border-slate-200 hover:border-slate-300'
            )}
          >
            <div className={clsx('w-8 h-8 rounded-lg flex items-center justify-center mb-2', catBg[cat])}>
              <FolderOpen size={16} className={catColors[cat]} />
            </div>
            <p className="text-slate-700 text-sm font-medium">{cat}</p>
            <p className="text-slate-400 text-xs">{documentCounts[cat as keyof typeof documentCounts]} files</p>
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {['Document', 'Category', 'Size', 'Uploaded By', 'Date', 'Action'].map(h => (
                  <th key={h} className="text-left text-slate-500 text-xs font-semibold uppercase tracking-wider px-5 py-3.5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(doc => (
                <tr key={doc.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className={clsx('w-8 h-8 rounded-lg flex items-center justify-center', catBg[doc.category])}>
                        <FolderOpen size={14} className={catColors[doc.category]} />
                      </div>
                      <div>
                        <p className="text-slate-700 text-sm font-medium">{doc.name}</p>
                        <p className="text-slate-400 text-xs">{doc.type}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={clsx('text-xs font-semibold', catColors[doc.category])}>{doc.category}</span>
                  </td>
                  <td className="px-5 py-3.5 text-slate-500 text-sm">{doc.size}</td>
                  <td className="px-5 py-3.5 text-slate-500 text-sm">{doc.uploadedBy}</td>
                  <td className="px-5 py-3.5 text-slate-500 text-sm">{doc.date}</td>
                  <td className="px-5 py-3.5">
                    <button className="flex items-center gap-1.5 text-teal-600 hover:text-teal-700 text-sm font-medium">
                      <Download size={13} /> Download
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={showUpload} onClose={() => setShowUpload(false)} title="Upload Document">
        <div className="space-y-4">
          <div>
            <label className="text-slate-500 text-xs mb-1 block">Document Name</label>
            <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500/30" />
          </div>
          <div>
            <label className="text-slate-500 text-xs mb-1 block">Category</label>
            <select value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value as Document['category'] }))}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2.5 focus:outline-none">
              {categories.map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="border-2 border-dashed border-slate-200 rounded-lg p-8 text-center bg-slate-50">
            <Upload size={24} className="mx-auto text-slate-400 mb-2" />
            <p className="text-slate-500 text-sm">Click to upload or drag and drop</p>
            <p className="text-slate-400 text-xs mt-1">PDF, DOC, Image up to 10MB</p>
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-5">
          <button onClick={() => setShowUpload(false)} className="px-4 py-2 text-sm text-slate-500 hover:text-slate-700">Cancel</button>
          <button onClick={handleUpload} className="px-5 py-2 bg-teal-500 hover:bg-teal-600 text-white text-sm font-medium rounded-lg">Upload</button>
        </div>
      </Modal>
    </PageWrapper>
  );
}
