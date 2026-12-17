import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Trash2, Upload } from 'lucide-react';
import Layout from '../../components/Layout';
import ConfirmDialog from '../../components/ConfirmDialog';
import EmptyState from '../../components/EmptyState';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { authApi, documentsApi, extractErrorMessage } from '../../services/api';

export default function StaffDocumentsPage() {
  const [docs, setDocs] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState('circular');
  const [accessScope, setAccessScope] = useState('all_students');
  const [targetGroupId, setTargetGroupId] = useState('');

  const toast = useToast();

  const loadData = () => {
    setLoading(true);
    Promise.all([documentsApi.list({ domain_category: 'administrative' }), authApi.listGroups()])
      .then(([dRes, gRes]) => {
        setDocs(dRes.data || []);
        setGroups(gRes.data || []);
      })
      .catch((err) => toast.error(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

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
      if (accessScope === 'group_specific' && targetGroupId) {
        formData.append('target_group_id', targetGroupId);
      }

      await documentsApi.upload(formData);
      toast.success('Official document extracted with Docling and indexed in ChromaDB!');
      setFile(null);
      setTitle('');
      e.target.reset();
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await documentsApi.delete(deleteTarget.id);
      toast.success('Document deleted.');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Layout title="Official Circulars & Notices">
      <div className="space-y-6">
        <form onSubmit={handleUpload} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Upload className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Upload Official Circular, Exam, or Fee Notice PDF</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Notice Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Internal Exam Timetable - Nov 2026"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Notice Category *</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
              >
                <option value="circular">College Circular</option>
                <option value="exam_notice">Examination Notice</option>
                <option value="fee_notice">Fee Notice</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Audience *</label>
              <select
                value={accessScope}
                onChange={(e) => setAccessScope(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:border-blue-500"
              >
                <option value="all_students">All Students</option>
                <option value="group_specific">Specific Student Group</option>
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

            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">PDF File *</label>
              <input
                type="file"
                accept=".pdf,application/pdf"
                required
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={uploading}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
            >
              {uploading ? 'Processing with Docling...' : 'Upload & Publish Notice'}
            </button>
          </div>
        </form>

        {loading ? (
          <LoadingSpinner label="Loading official notices..." />
        ) : docs.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No official circulars uploaded"
            description="Upload official college circulars, exam schedules, or fee notices to index them for student AI Q&A."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3.5 px-4">Title</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4">Audience</th>
                  <th className="py-3.5 px-4">Pages / Chunks</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((doc) => (
                  <tr key={doc.id}>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900">{doc.title}</p>
                      <p className="text-xs text-slate-500">{doc.filename}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs capitalize">{doc.doc_type.replace('_', ' ')}</td>
                    <td className="py-3.5 px-4 text-xs">
                      {doc.access_scope === 'group_specific' ? doc.target_group_name : 'All Students'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {doc.page_count} pages &middot; {doc.chunk_count} chunks
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {doc.processing_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => setDeleteTarget(doc)}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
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
        title="Delete Official Notice?"
        message={`Delete "${deleteTarget?.title}"? Students will no longer see or search this document.`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Layout>
  );
}
