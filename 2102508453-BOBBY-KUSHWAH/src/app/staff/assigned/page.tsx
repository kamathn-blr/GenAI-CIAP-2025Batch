"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useApp } from "@/context/AppContext";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { ComplaintFilterBar } from "@/components/complaints/ComplaintFilterBar";
import { StatusBadge, PriorityBadge, CategoryBadge } from "@/components/ui/Badge";
import { ComplaintStatus } from "@/types";
import { formatDate } from "@/lib/utils";
import {
  Wrench,
  CheckCircle2,
  Clock,
  ArrowRight,
  Filter,
  Check,
  Phone,
  Send,
} from "lucide-react";

export default function AssignedComplaintsPage() {
  const { currentUser, complaints, updateComplaintStatus } = useApp();

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedPriority, setSelectedPriority] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  // Quick remarks dialog state
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [dialogStatus, setDialogStatus] = useState<ComplaintStatus>("in_progress");
  const [dialogRemarks, setDialogRemarks] = useState("");

  const filtered = complaints
    .filter((c) => {
      const matchesSearch =
        c.ticketNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.building.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.roomNumber.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesCategory =
        selectedCategory === "all" || c.category === selectedCategory;
      const matchesStatus =
        selectedStatus === "all" || c.status === selectedStatus;
      const matchesPriority =
        selectedPriority === "all" || c.priority === selectedPriority;

      return matchesSearch && matchesCategory && matchesStatus && matchesPriority;
    })
    .sort((a, b) => {
      if (sortBy === "newest") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === "oldest") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortBy === "priority_desc") {
        const order = { critical: 4, high: 3, medium: 2, low: 1 };
        return order[b.priority] - order[a.priority];
      }
      return 0;
    });

  const handleOpenDialog = (ticketId: string, defaultStatus: ComplaintStatus) => {
    setSelectedTicketId(ticketId);
    setDialogStatus(defaultStatus);
    setDialogRemarks("");
  };

  const handleSaveDialogUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketId) return;
    updateComplaintStatus(
      selectedTicketId,
      dialogStatus,
      dialogRemarks || `Status updated to ${dialogStatus} by ${currentUser.name}`
    );
    setSelectedTicketId(null);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Assigned Work Orders & Maintenance Queue
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Filter by urgency, accept new tasks, and record diagnostic remarks
          </p>
        </div>

        {/* Filter Bar */}
        <ComplaintFilterBar
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          selectedStatus={selectedStatus}
          onStatusChange={setSelectedStatus}
          selectedPriority={selectedPriority}
          onPriorityChange={setSelectedPriority}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onReset={() => {
            setSearchTerm("");
            setSelectedCategory("all");
            setSelectedStatus("all");
            setSelectedPriority("all");
            setSortBy("newest");
          }}
        />

        {/* Dense Table View */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Ticket</th>
                  <th className="py-3 px-4">Subject & Description</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4 text-right">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-blue-600 whitespace-nowrap">
                      {c.ticketNumber}
                    </td>
                    <td className="py-3 px-4 max-w-[220px]">
                      <p className="font-bold text-slate-900 truncate">{c.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{c.description}</p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <CategoryBadge category={c.category} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-medium text-slate-800">{c.building}</p>
                      <p className="text-[11px] text-slate-400">
                        {c.block}, {c.roomNumber}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <PriorityBadge priority={c.priority} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="text-slate-800 font-medium">{c.studentName}</p>
                      <p className="text-[10px] text-slate-400">{c.studentPhone}</p>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenDialog(c.id, c.status === "assigned" ? "in_progress" : "resolved")}
                          className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded text-xs font-semibold transition-colors"
                        >
                          Update
                        </button>
                        <Link
                          href={`/student/complaints/${c.id}`}
                          className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-xs font-semibold transition-colors"
                        >
                          Details
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quick Update Modal */}
        {selectedTicketId && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  Update Task Status
                </h3>
                <button
                  onClick={() => setSelectedTicketId(null)}
                  className="text-slate-400 hover:text-slate-700 text-xs font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveDialogUpdate} className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Select New Status
                  </label>
                  <select
                    value={dialogStatus}
                    onChange={(e) => setDialogStatus(e.target.value as ComplaintStatus)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="pending">Pending</option>
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Remarks / Work Completed *
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Describe diagnostic tests, replaced components, or cause of issue..."
                    value={dialogRemarks}
                    onChange={(e) => setDialogRemarks(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTicketId(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold"
                  >
                    Save Status & Remarks
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

