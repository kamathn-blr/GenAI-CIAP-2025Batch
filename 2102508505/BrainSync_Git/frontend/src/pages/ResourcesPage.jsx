import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { resourceApi } from '../services/api';
import { BookOpen, Search, Upload, ThumbsUp, Download, FileText } from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';

export default function ResourcesPage() {
  const { isAuthenticated } = useAuth();
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedSemester, setSelectedSemester] = useState('all');

  // Upload modal
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    title: '',
    subject: 'Computer Science',
    semester: '1',
    resource_type: 'notes',
    description: '',
  });
  const [selectedFile, setSelectedFile] = useState(null);

  const fetchResources = async () => {
    try {
      setLoading(true);
      const res = await resourceApi.list();
      if (res.success) setResources(res.resources || []);
    } catch (err) {
      toast.error('Failed to load resources');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResources();
  }, []);

  const handleVote = async (id) => {
    if (!isAuthenticated) {
      toast.error('Please log in to upvote resources');
      return;
    }

    try {
      const res = await resourceApi.vote(id);
      if (res.success) {
        setResources((prev) =>
          prev.map((r) => (r.id === id ? { ...r, upvotes_count: res.upvotes_count, has_voted: res.has_voted } : r))
        );
        toast.success(res.has_voted ? 'Upvoted!' : 'Upvote removed');
      }
    } catch (err) {
      toast.error('Vote failed');
    }
  };

  const handleDownload = async (id) => {
    if (!isAuthenticated) {
      toast.error('Please log in with your student account to download resources');
      return;
    }
    try {
      await resourceApi.download(id);
    } catch (err) {
      toast.error(err.message || 'Download failed');
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.subject.trim()) {
      toast.error('Title and subject are required');
      return;
    }
    if (!selectedFile) {
      toast.error('Please select a file to upload');
      return;
    }

    try {
      setUploading(true);
      const fd = new FormData();
      fd.append('title', form.title.trim());
      fd.append('subject', form.subject.trim());
      fd.append('semester', form.semester);
      fd.append('resource_type', form.resource_type);
      fd.append('description', form.description.trim());
      if (selectedFile) fd.append('file', selectedFile);

      const res = await resourceApi.upload(fd);
      if (res.success) {
        toast.success('Resource uploaded successfully!');
        setUploadModalOpen(false);
        setForm({ title: '', subject: 'Computer Science', semester: '1', resource_type: 'notes', description: '' });
        setSelectedFile(null);
        fetchResources();
      }
    } catch (err) {
      toast.error(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const filtered = resources.filter((r) => {
    const matchesSearch =
      r.title.toLowerCase().includes(search.toLowerCase()) ||
      r.subject?.toLowerCase().includes(search.toLowerCase()) ||
      r.description?.toLowerCase().includes(search.toLowerCase());
    const matchesType = selectedType === 'all' || r.resource_type === selectedType;
    const matchesSem = selectedSemester === 'all' || String(r.semester) === String(selectedSemester);
    return matchesSearch && matchesType && matchesSem;
  });

  const types = [
    { label: 'All', value: 'all' },
    { label: 'Lecture Notes', value: 'notes' },
    { label: 'Past Papers', value: 'past_paper' },
    { label: 'Cheatsheets', value: 'cheatsheet' },
    { label: 'Assignments', value: 'assignment' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Academic Resource Library
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Access and contribute peer-reviewed notes, examination papers, and formula cheatsheets.
          </p>
        </div>

        {isAuthenticated && (
          <button
            onClick={() => setUploadModalOpen(true)}
            className="px-4 py-2.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md shadow-lime-400/20 transition-all flex items-center gap-2 self-start md:self-auto"
          >
            <Upload className="w-4 h-4" />
            Upload Study Material
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800/80 mb-8 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes, subjects, exam topics..."
            className="w-full pl-10 pr-4 py-1.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {types.map((t) => (
            <button
              key={t.value}
              onClick={() => setSelectedType(t.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                selectedType === t.value
                  ? 'bg-lime-400 text-black'
                  : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <LoadingSpinner text="Searching academic repository..." />
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-zinc-950 rounded-3xl border border-zinc-800 p-8">
          <BookOpen className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-white">No academic resources found</h3>
          <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto">
            Upload notes or cheatsheets for your course to help peers prepare for exams.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((res) => (
            <div
              key={res.id}
              className="bg-zinc-950 rounded-3xl border border-zinc-800/80 p-6 flex flex-col justify-between hover:border-lime-400/40 transition-all"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <Badge variant="lime" size="xs">{res.subject}</Badge>
                  <span className="text-[11px] font-bold text-zinc-400 uppercase">
                    Sem {res.semester} • {res.resource_type.replace('_', ' ')}
                  </span>
                </div>

                <h3 className="text-base font-bold text-white mb-1.5 line-clamp-1">{res.title}</h3>
                <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed mb-4">
                  {res.description || 'Comprehensive revision material and examination study notes.'}
                </p>

                <div className="text-[11px] text-zinc-500 mb-4 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span className="truncate">{res.file_name}</span>
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-800/80 flex items-center justify-between">
                <button
                  onClick={() => handleVote(res.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors ${
                    res.has_voted
                      ? 'bg-lime-400/10 border-lime-400/30 text-lime-400'
                      : 'border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-white'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>{res.upvotes_count || 0}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownload(res.id)}
                  className="px-4 py-1.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload Modal */}
      <Modal isOpen={uploadModalOpen} onClose={() => setUploadModalOpen(false)} title="Upload Study Material">
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-4 py-2.5 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Subject *</label>
              <input
                type="text"
                required
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="w-full px-4 py-2.5 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Semester</label>
              <select
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: e.target.value })}
                className="w-full px-3 py-2.5 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={s}>Semester {s}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Material Type</label>
            <select
              value={form.resource_type}
              onChange={(e) => setForm({ ...form, resource_type: e.target.value })}
              className="w-full px-3 py-2.5 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white"
            >
              <option value="notes">Lecture Notes</option>
              <option value="past_paper">Past Exam Paper</option>
              <option value="cheatsheet">Formula Sheet / Cheatsheet</option>
              <option value="assignment">Assignment Solution</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What chapters or syllabus units are covered?"
              className="w-full px-4 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Upload File</label>
            <input
              type="file"
              required
              onChange={(e) => setSelectedFile(e.target.files[0])}
              className="w-full text-xs text-zinc-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-zinc-800 file:text-lime-400 hover:file:bg-zinc-700"
            />
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="w-full py-3 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            {uploading ? 'Uploading File...' : 'Publish Academic Resource'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
