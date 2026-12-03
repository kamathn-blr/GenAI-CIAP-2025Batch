import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { formatErrorMessage } from '../utils/errorHelper';
import {
  BookOpen,
  Search,
  Filter,
  Plus,
  FileText,
  SlidersHorizontal,
  ArrowUpDown,
} from 'lucide-react';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ResourceCard from '../components/resources/ResourceCard';
import PDFViewerModal from '../components/resources/PDFViewerModal';
import toast from 'react-hot-toast';

const TYPES = ['All Types', 'notes', 'cheatsheet', 'exam_paper', 'assignment', 'book'];
const SUBJECTS = [
  'All Subjects',
  'Operating Systems',
  'Machine Learning',
  'Distributed Systems',
  'Database Management Systems',
  'Computer Networks',
  'Algorithms & Data Structures',
];

export const ResourcesExplorePage = () => {
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState('All Types');
  const [selectedSubject, setSelectedSubject] = useState('All Subjects');
  const [selectedSemester, setSelectedSemester] = useState('All Semesters');
  const [sortBy, setSortBy] = useState('upvotes');

  // Preview
  const [previewResource, setPreviewResource] = useState(null);

  const fetchResources = async () => {
    try {
      setLoading(true);
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (selectedType !== 'All Types') params.resource_type = selectedType;
      if (selectedSubject !== 'All Subjects') params.subject = selectedSubject;
      if (selectedSemester !== 'All Semesters') params.semester = selectedSemester;
      if (sortBy) params.sort = sortBy;

      const res = await api.get('/resources', { params });
      if (res.data.success) {
        setResources(res.data.resources || []);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to load academic resources.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      fetchResources();
    }, 250);
    return () => clearTimeout(delayDebounce);
  }, [search, selectedType, selectedSubject, selectedSemester, sortBy]);

  return (
    <div className="space-y-6">
      {/* Title & Upload Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <BookOpen className="w-7 h-7 text-indigo-600" />
            Academic Notes Repository
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Community-verified lecture slides, exam summaries, and PDF cheatsheets with instant preview.
          </p>
        </div>

        <Link
          to="/resources/upload"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-600/20 transition-all shrink-0"
        >
          <Plus className="w-4 h-4" /> Upload Document
        </Link>
      </div>

      {/* Filter and Search Container */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-4">
        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes by title, topic, subject, or keywords..."
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
          />
        </div>

        {/* Dropdown Filters Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Resource Type
            </label>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full p-2 border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t === 'All Types' ? 'All Document Types' : t.replace('_', ' ').toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Subject
            </label>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full p-2 border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Semester
            </label>
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
              className="w-full p-2 border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="All Semesters">All Semesters</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={String(s)}>
                  Semester {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Sort By
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full p-2 border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="upvotes">Highest Upvotes</option>
              <option value="downloads">Most Downloaded</option>
              <option value="newest">Recently Uploaded</option>
            </select>
          </div>
        </div>
      </div>

      {/* Grid of Results */}
      {loading ? (
        <div className="py-20 flex items-center justify-center">
          <LoadingSpinner text="Searching academic repository..." />
        </div>
      ) : resources.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
          <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No resources found</h3>
          <p className="text-xs text-slate-500 mt-1 mb-5">
            Try adjusting your search query, type, or subject filters.
          </p>
          <Link
            to="/resources/upload"
            className="px-5 py-2.5 text-xs font-bold bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 shadow-md shadow-indigo-600/20 inline-block"
          >
            Upload Notes Now
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {resources.map((resource) => (
            <ResourceCard
              key={resource.id}
              resource={resource}
              onPreview={(r) => setPreviewResource(r)}
            />
          ))}
        </div>
      )}

      {/* In-Browser PDF Preview Modal */}
      <PDFViewerModal
        isOpen={Boolean(previewResource)}
        onClose={() => setPreviewResource(null)}
        resource={previewResource}
      />
    </div>
  );
};

export default ResourcesExplorePage;
