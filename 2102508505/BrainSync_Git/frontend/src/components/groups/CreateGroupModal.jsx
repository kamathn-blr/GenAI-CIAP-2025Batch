import React, { useState } from 'react';
import Modal from '../common/Modal';
import api from '../../services/api';
import { formatErrorMessage } from '../../utils/errorHelper';
import toast from 'react-hot-toast';

export const CreateGroupModal = ({ isOpen, onClose, onCreated }) => {
  const [formData, setFormData] = useState({
    name: '',
    subject: '',
    description: '',
    is_private: false,
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.subject.trim()) {
      return toast.error('Please provide a group name and subject.');
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/groups', formData);
      if (data && data.success) {
        toast.success(data.message || 'Group created successfully!');
        onCreated(data.group);
        onClose();
        setFormData({ name: '', subject: '', description: '', is_private: false });
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to create group.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create a Study Group">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Group Name *
          </label>
          <input
            type="text"
            required
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Subject / Course *
          </label>
          <input
            type="text"
            required
            value={formData.subject}
            onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
            className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Description
          </label>
          <textarea
            rows={3}
            placeholder="What will this group focus on? (Exams, project assignments, notes sharing)"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 resize-none"
          />
        </div>

        <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
          <input
            type="checkbox"
            id="is_private"
            checked={formData.is_private}
            onChange={(e) => setFormData({ ...formData, is_private: e.target.checked })}
            className="w-4 h-4 text-indigo-600 rounded-sm border-slate-300 focus:ring-indigo-500"
          />
          <label htmlFor="is_private" className="text-xs text-slate-700 cursor-pointer">
            <span className="font-bold block">Private Group</span>
            <span className="text-[11px] text-slate-400">
              Only students with an invite code or approved request can join.
            </span>
          </label>
        </div>

        <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-sm disabled:opacity-50"
          >
            {submitting ? 'Creating...' : 'Create Group'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default CreateGroupModal;
