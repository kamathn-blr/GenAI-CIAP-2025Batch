import React, { useState } from 'react';
import Modal from '../common/Modal';
import api from '../../services/api';
import { formatErrorMessage } from '../../utils/errorHelper';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';

export const JoinByCodeModal = ({ isOpen, onClose, onJoined }) => {
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleJoin = async (e) => {
    e.preventDefault();
    if (!inviteCode.trim()) {
      return toast.error('Please enter an invite code.');
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/groups/join-code', { inviteCode });
      if (data && data.success) {
        toast.success(data.message || 'Successfully joined group!');
        if (onJoined) onJoined(data.groupId);
        onClose();
        navigate(`/groups/${data.groupId}`);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Invalid or expired invite code.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Join with Invite Code">
      <form onSubmit={handleJoin} className="space-y-4">
        <div className="text-center py-2">
          <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-2">
            <KeyRound className="w-6 h-6" />
          </div>
          <p className="text-xs text-slate-500">
            Enter the 8-character code shared by your study group admin or classmate.
          </p>
        </div>

        <div>
          <input
            type="text"
            required
            maxLength={16}
            placeholder="e.g., OSDEEP301"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            className="w-full text-center font-mono font-bold tracking-widest text-lg px-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 uppercase placeholder:normal-case placeholder:font-sans placeholder:tracking-normal placeholder:text-xs"
          />
        </div>

        <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-sm disabled:opacity-50"
          >
            {submitting ? 'Verifying...' : 'Join Study Group'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default JoinByCodeModal;
