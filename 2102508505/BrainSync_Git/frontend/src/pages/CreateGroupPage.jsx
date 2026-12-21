import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { groupApi } from '../services/api';
import { Users, Lock, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';

export default function CreateGroupPage() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: '',
    subject: 'Computer Science',
    description: '',
    is_private: false,
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.subject.trim()) {
      toast.error('Group name and subject are required');
      return;
    }

    try {
      setSubmitting(true);
      const res = await groupApi.create(formData);
      if (res.success && res.group) {
        toast.success(`Group "${res.group.name}" created!`);
        navigate(`/groups/${res.group.id}`);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to create group');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6 pb-6 border-b border-zinc-800">
          <div className="w-10 h-10 rounded-xl bg-lime-400 text-black flex items-center justify-center font-black">
            <Users className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white">Create Study Group</h1>
            <p className="text-xs text-zinc-400">Establish a dedicated collaboration circle for your course</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Group Name *</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400 focus:ring-1 focus:ring-lime-400"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Subject / Course *</label>
            <input
              type="text"
              required
              value={formData.subject}
              onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
              className="w-full px-4 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400 focus:ring-1 focus:ring-lime-400"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Description & Goals</label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Outline exam syllabus, project details, and weekly review goals..."
              className="w-full px-4 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400 focus:ring-1 focus:ring-lime-400"
            />
          </div>

          <div className="p-4 bg-zinc-900/60 border border-zinc-800 rounded-xl flex items-center gap-3">
            <input
              type="checkbox"
              id="is_private"
              checked={formData.is_private}
              onChange={(e) => setFormData({ ...formData, is_private: e.target.checked })}
              className="rounded bg-zinc-800 border-zinc-700 text-lime-400 focus:ring-lime-400 h-4 w-4"
            />
            <label htmlFor="is_private" className="text-xs text-zinc-300 font-semibold cursor-pointer">
              Private Group (Students can only join using the generated 6-character code)
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 mt-4 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-lg shadow-lime-400/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {submitting ? 'Creating Group...' : 'Create & Open Workspace'}
            <ArrowRight className="w-4 h-4 stroke-[3]" />
          </button>
        </form>
      </div>
    </div>
  );
}
