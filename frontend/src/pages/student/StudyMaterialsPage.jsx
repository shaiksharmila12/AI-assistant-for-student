import React, { useEffect, useState } from 'react';
import { BookOpen, Download, FileText, Search } from 'lucide-react';
import Layout from '../../components/Layout';
import EmptyState from '../../components/EmptyState';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { documentsApi, extractErrorMessage } from '../../services/api';

export default function StudyMaterialsPage() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [domainFilter, setDomainFilter] = useState('all');
  const [search, setSearch] = useState('');
  const toast = useToast();

  useEffect(() => {
    setLoading(true);
    const params = domainFilter === 'all' ? {} : { domain_category: domainFilter };
    documentsApi
      .list(params)
      .then((res) => setDocs(res.data || []))
      .catch((err) => toast.error(extractErrorMessage(err, 'Failed to load materials.')))
      .finally(() => setLoading(false));
  }, [domainFilter]);

  const handleDownload = async (doc) => {
    try {
      const res = await documentsApi.downloadBlob(doc.id);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', doc.filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Download failed.'));
    }
  };

  const filtered = docs.filter(
    (d) =>
      d.title.toLowerCase().includes(search.toLowerCase()) ||
      (d.subject_name || '').toLowerCase().includes(search.toLowerCase()) ||
      d.doc_type.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Layout title="Study Materials & Circulars">
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex gap-2">
            {['all', 'academic', 'administrative'].map((d) => (
              <button
                key={d}
                onClick={() => setDomainFilter(d)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold capitalize transition ${
                  domainFilter === d
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {d === 'all' ? 'All Documents' : d === 'academic' ? 'Academic Notes' : 'Official Circulars'}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or subject..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading authorized documents..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No study materials available"
            description="Uploaded lecture notes, syllabi, and official college circulars authorized for your group will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((doc) => (
              <div
                key={doc.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between shadow-sm hover:border-blue-300 transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize ${
                        doc.domain_category === 'academic'
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {doc.doc_type.replace('_', ' ')}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-4 line-clamp-2">{doc.title}</h3>
                  {doc.subject_name && (
                    <p className="text-xs font-medium text-blue-600 mt-1">{doc.subject_name}</p>
                  )}
                  {doc.topic_name && (
                    <p className="text-xs text-slate-500 mt-0.5">Topic: {doc.topic_name}</p>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {doc.page_count} pages &middot; {(doc.file_size / 1024).toFixed(0)} KB
                  </span>
                  <button
                    onClick={() => handleDownload(doc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-blue-600 text-white font-semibold transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
