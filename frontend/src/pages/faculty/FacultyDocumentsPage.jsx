import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Trash2, Upload } from 'lucide-react';
import Layout from '../../components/Layout';
import ConfirmDialog from '../../components/ConfirmDialog';
import EmptyState from '../../components/EmptyState';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { academicsApi, authApi, documentsApi, extractErrorMessage } from '../../services/api';

export default function FacultyDocumentsPage() {
  const [docs, setDocs] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState('lecture_notes');
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [accessScope, setAccessScope] = useState('all_students');
  const [targetGroupId, setTargetGroupId] = useState('');

  const toast = useToast();

  const loadData = () => {
    setLoading(true);
    Promise.all([
      documentsApi.list({ domain_category: 'academic' }),
      academicsApi.listSubjects(),
      authApi.listGroups(),
    ])
      .then(([dRes, sRes, gRes]) => {
        setDocs(dRes.data || []);
        setSubjects(sRes.data || []);
        setGroups(gRes.data || []);
      })
      .catch((err) => toast.error(extractErrorMessage(err, 'Failed to load academic documents.')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedSubject = subjects.find((s) => String(s.id) === String(subjectId));
  const availableTopics = selectedSubject?.topics || [];

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      toast.error('Please select a PDF file.');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', title);
      formData.append('doc_type', docType);
      formData.append('access_scope', accessScope);
      if (subjectId) formData.append('subject_id', subjectId);
      if (topicId) formData.append('topic_id', topicId);
      if (accessScope === 'group_specific' && targetGroupId) {
        formData.append('target_group_id', targetGroupId);
      }

      await documentsApi.upload(formData);
      toast.success('Document extracted with Docling and indexed in ChromaDB!');
      setFile(null);
      setTitle('');
      setTopicId('');
      e.target.reset();
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Document upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await documentsApi.delete(deleteTarget.id);
      toast.success('Document and vector embeddings deleted.');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Delete failed.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Layout title="Academic Documents (Docling + RAG)">
      <div className="space-y-6">
        {/* Upload Form */}
        <form onSubmit={handleUpload} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Upload className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Upload Lecture Notes or Syllabus PDF</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Document Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. DBMS Unit 2 - Normalization"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Document Type *</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
              >
                <option value="lecture_notes">Lecture Notes</option>
                <option value="syllabus">Syllabus</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">PDF File (Max 25MB) *</label>
              <input
                type="file"
                accept=".pdf,application/pdf"
                required
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setTopicId('');
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
              >
                <option value="">-- Select Subject --</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} - {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Topic / Unit</label>
              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                disabled={!subjectId}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500 disabled:bg-slate-100"
              >
                <option value="">-- Select Topic --</option>
                {availableTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.unit_number ? `Unit ${t.unit_number}: ` : ''}
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Access Scope</label>
              <select
                value={accessScope}
                onChange={(e) => setAccessScope(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
              >
                <option value="all_students">All Students</option>
                <option value="group_specific">Specific Student Group</option>
                <option value="faculty_only">Faculty Only</option>
              </select>
            </div>

            {accessScope === 'group_specific' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Target Student Group *</label>
                <select
                  required
                  value={targetGroupId}
                  onChange={(e) => setTargetGroupId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
                >
                  <option value="">-- Choose Group --</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={uploading}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60 transition"
            >
              {uploading ? 'Extracting & Indexing via Docling...' : 'Upload & Index PDF'}
            </button>
          </div>
        </form>

        {/* Document List */}
        {loading ? (
          <LoadingSpinner label="Loading academic documents..." />
        ) : docs.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No academic PDFs uploaded yet"
            description="Upload lecture notes or syllabi above to make them searchable by the Student AI Assistant."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3.5 px-4">Title</th>
                  <th className="py-3.5 px-4">Subject / Topic</th>
                  <th className="py-3.5 px-4">Access</th>
                  <th className="py-3.5 px-4">Docling Extraction</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900">{doc.title}</p>
                      <p className="text-xs text-slate-500">{doc.filename}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      <p className="font-medium text-slate-800">{doc.subject_name || '—'}</p>
                      <p>{doc.topic_name || ''}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-medium">
                        {doc.access_scope === 'group_specific'
                          ? doc.target_group_name
                          : doc.access_scope.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {doc.page_count} pages &middot; {doc.chunk_count} chunks
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                          doc.processing_status === 'indexed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {doc.processing_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => setDeleteTarget(doc)}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                        title="Delete document"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Document?"
        message={`Delete "${deleteTarget?.title}"? This will also remove its vector embeddings from ChromaDB.`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Layout>
  );
}
