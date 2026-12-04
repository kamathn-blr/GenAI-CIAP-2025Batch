import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { formatErrorMessage } from '../utils/errorHelper';
import {
  BookOpen,
  Download,
  ThumbsUp,
  Share2,
  Flag,
  ArrowLeft,
  FileText,
  Calendar,
  User,
  ExternalLink,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import LoadingSpinner from '../components/common/LoadingSpinner';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import toast from 'react-hot-toast';

export const ResourceDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [resource, setResource] = useState(null);
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState(false);

  // Report Modal
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('inappropriate_content');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const fetchResource = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/resources/${id}`);
      if (res.data.success) {
        setResource(res.data.resource);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to load document details.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResource();
  }, [id]);

  const handleVote = async () => {
    if (voting || !resource) return;
    const newVoteType = resource.userVote === 1 ? 0 : 1;
    try {
      setVoting(true);
      const res = await api.post(`/resources/${resource.id}/vote`, { vote_type: newVoteType });
      if (res.data.success) {
        setResource((prev) => ({
          ...prev,
          upvotes_count: res.data.upvotes_count,
          userVote: res.data.userVote,
        }));
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to update vote.'));
    } finally {
      setVoting(false);
    }
  };

  const handleDownload = async () => {
    if (!resource) return;
    try {
      const res = await api.post(`/resources/${resource.id}/download`);
      if (res.data.success) {
        setResource((prev) => ({ ...prev, download_count: res.data.download_count }));
        const link = document.createElement('a');
        link.href = res.data.file_url;
        link.download = res.data.file_name || (typeof resource.title === 'string' ? resource.title : 'document');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success('Download started!');
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to download file.'));
    }
  };

  const handleReport = async (e) => {
    e.preventDefault();
    try {
      setSubmittingReport(true);
      const res = await api.post('/reports', {
        target_type: 'resource',
        target_id: resource.id,
        reason: reportReason,
        details: reportDetails,
      });
      if (res.data.success) {
        toast.success('Report submitted to platform moderators.');
        setIsReportOpen(false);
        setReportDetails('');
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to submit report.'));
    } finally {
      setSubmittingReport(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 flex items-center justify-center">
        <LoadingSpinner text="Loading document viewer..." />
      </div>
    );
  }

  if (!resource) {
    return (
      <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
        <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-800">Resource Not Found</h2>
        <p className="text-xs text-slate-500 mt-1 mb-4">
          This document may have been deleted by the owner or removed by moderation.
        </p>
        <Link
          to="/resources"
          className="px-4 py-2 text-xs font-bold bg-indigo-600 text-white rounded-xl hover:bg-indigo-700"
        >
          Return to Notes Repository
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Info Bar */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Link
                to="/resources"
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-600 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> All Resources
              </Link>
              <span className="text-slate-300">&bull;</span>
              <Badge variant="primary">{typeof resource.subject === 'object' ? resource.subject?.message || '' : (resource.subject || '')}</Badge>
              <Badge variant="neutral">Sem {typeof resource.semester === 'object' ? resource.semester?.message || '' : (resource.semester || '')}</Badge>
              <Badge variant="success">{(typeof resource.resource_type === 'string' ? resource.resource_type : 'notes').toUpperCase()}</Badge>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {typeof resource.title === 'object' ? resource.title?.message || '' : (resource.title || '')}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <span className="flex items-center gap-1.5 font-medium">
                <User className="w-3.5 h-3.5 text-slate-400" />
                Uploaded by <strong className="text-slate-700">{typeof resource.author_name === 'object' ? resource.author_name?.message || 'Classmate' : (resource.author_name || 'Classmate')}</strong>
              </span>
              <span>&bull;</span>
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                {new Date(resource.created_at).toLocaleDateString()}
              </span>
              <span>&bull;</span>
              <span>{typeof resource.download_count === 'number' ? resource.download_count : 0} downloads</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleVote}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm border transition-all cursor-pointer ${
                resource.userVote === 1
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700 shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              <ThumbsUp className={`w-4 h-4 ${resource.userVote === 1 ? 'fill-indigo-600 text-indigo-600' : ''}`} />
              <span>Upvote ({resource.upvotes_count || 0})</span>
            </button>

            <button
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download PDF
            </button>

            <button
              onClick={() => setIsReportOpen(true)}
              title="Report Content"
              className="p-2.5 rounded-xl border border-slate-200 hover:border-rose-300 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
            >
              <Flag className="w-4 h-4" />
            </button>
          </div>
        </div>

        {resource.description && (
          <div className="mt-6 pt-4 border-t border-slate-100">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Description & Summary
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {typeof resource.description === 'object' ? resource.description?.message || '' : String(resource.description)}
            </p>
          </div>
        )}
      </div>

      {/* Embedded Document Previewer */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            {resource.file_name}
          </span>
          <a
            href={resource.file_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800"
          >
            Open in new window <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="w-full h-[75vh] bg-slate-100 flex items-center justify-center">
          {resource.file_mime_type?.includes('image') ? (
            <img
              src={resource.file_url}
              alt={resource.title}
              className="max-h-full max-w-full object-contain p-4"
            />
          ) : (
            <iframe
              src={`${resource.file_url}#toolbar=1`}
              title={resource.title}
              className="w-full h-full border-none"
            />
          )}
        </div>
      </div>

      {/* Moderation Report Modal */}
      <Modal
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        title="Report Content to Moderators"
      >
        <form onSubmit={handleReport} className="space-y-4">
          <p className="text-xs text-slate-500">
            BrainSync ensures verified and respectful academic sharing. If this file violates academic integrity or copyright, let our admins know.
          </p>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Reason for Report
            </label>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full p-2.5 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="inappropriate_content">Inappropriate / Offensive Content</option>
              <option value="copyright_infringement">Copyright / Plagiarism Concern</option>
              <option value="spam">Spam / Low Quality / Irrelevant</option>
              <option value="incorrect_information">Misleading or Wrong Material</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Additional Details (Optional)
            </label>
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Describe the issue with this document..."
              rows={3}
              className="w-full p-3 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsReportOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingReport}
              className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-all shadow-sm disabled:opacity-50 cursor-pointer"
            >
              Submit Report
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ResourceDetailPage;
