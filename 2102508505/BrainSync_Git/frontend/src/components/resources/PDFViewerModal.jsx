import React from 'react';
import Modal from '../common/Modal';
import { Download, ExternalLink, FileText } from 'lucide-react';

export const PDFViewerModal = ({ isOpen, onClose, resource }) => {
  if (!resource) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={resource.title} maxWidth="max-w-4xl">
      <div className="space-y-4">
        {/* Info Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl text-xs text-slate-600 border border-slate-100">
          <div>
            <span className="font-bold text-slate-800">{resource.file_name}</span> •{' '}
            <span>{resource.subject}</span> • Sem {resource.semester}
          </div>
          <div className="flex items-center gap-2">
            <a
              href={resource.file_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
            >
              Open in new tab <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Embedded Document Viewer */}
        <div className="w-full h-[65vh] bg-slate-100 rounded-xl overflow-hidden border border-slate-200 flex items-center justify-center">
          {resource.file_mime_type?.includes('image') ? (
            <img
              src={resource.file_url}
              alt={resource.title}
              className="max-h-full max-w-full object-contain p-2"
            />
          ) : (
            <iframe
              src={`${resource.file_url}#toolbar=0`}
              title={resource.title}
              className="w-full h-full border-none"
            />
          )}
        </div>

        {/* Description & Footer */}
        {resource.description && (
          <p className="text-xs text-slate-500 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
            {resource.description}
          </p>
        )}
      </div>
    </Modal>
  );
};

export default PDFViewerModal;
