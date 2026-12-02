"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useApp } from "@/context/AppContext";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { ComplaintFilterBar } from "@/components/complaints/ComplaintFilterBar";
import { StatusBadge, PriorityBadge, CategoryBadge } from "@/components/ui/Badge";
import { ComplaintPriority, ComplaintStatus } from "@/types";
import { formatDate } from "@/lib/utils";
import {
  FileText,
  UserCheck,
  AlertTriangle,
  ArrowRight,
  Filter,
  Check,
  SlidersHorizontal,
  Wrench,
  CheckCircle2,
} from "lucide-react";

export default function ManageComplaintsPage() {
  const { complaints, users, assignComplaint, updatePriority, updateComplaintStatus } =
    useApp();

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedPriority, setSelectedPriority] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  // Assignment Modal State
  const [assignTicketId, setAssignTicketId] = useState<string | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState("");

  // Priority Modal State
  const [priorityTicketId, setPriorityTicketId] = useState<string | null>(null);
  const [newPriority, setNewPriority] = useState<ComplaintPriority>("high");

  // Toast message
  const [toast, setToast] = useState<string | null>(null);

  const staffMembers = users.filter((u) => u.role === "staff");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const filtered = complaints
    .filter((c) => {
      const matchesSearch =
        c.ticketNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.building.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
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

  const handleConfirmAssign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTicketId || !selectedStaffId) return;
    assignComplaint(assignTicketId, selectedStaffId);
    showToast("Technician assigned and work order dispatched!");
    setAssignTicketId(null);
  };

  const handleConfirmPriority = (e: React.FormEvent) => {
    e.preventDefault();
    if (!priorityTicketId) return;
    updatePriority(priorityTicketId, newPriority);
    showToast(`Priority adjusted to ${newPriority.toUpperCase()}!`);
    setPriorityTicketId(null);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Campus Complaints Dispatch Board
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitor, assign field technicians, override priorities, and track resolutions across all college facilities
          </p>
        </div>

        {toast && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{toast}</span>
          </div>
        )}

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

        {/* Master Table */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Ticket</th>
                  <th className="py-3 px-4">Subject & Details</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Assigned Staff</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-blue-600 whitespace-nowrap">
                      {c.ticketNumber}
                    </td>
                    <td className="py-3 px-4 max-w-[200px]">
                      <p className="font-bold text-slate-900 truncate">{c.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        By {c.studentName} ({c.department})
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <CategoryBadge category={c.category} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="text-slate-800">{c.building}</p>
                      <p className="text-[11px] text-slate-400">
                        {c.block}, {c.roomNumber}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        onClick={() => {
                          setPriorityTicketId(c.id);
                          setNewPriority(c.priority);
                        }}
                        title="Click to change priority"
                        className="hover:opacity-80 transition-opacity"
                      >
                        <PriorityBadge priority={c.priority} />
                      </button>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {c.assignedTo ? (
                        <div>
                          <p className="font-bold text-slate-800">{c.assignedTo.name}</p>
                          <p className="text-[10px] text-slate-400">
                            {c.assignedTo.department}
                          </p>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setAssignTicketId(c.id);
                            setSelectedStaffId(staffMembers[0]?.id || "");
                          }}
                          className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded font-semibold text-[11px] transition-colors"
                        >
                          + Assign Staff
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            setAssignTicketId(c.id);
                            setSelectedStaffId(c.assignedTo?.id || staffMembers[0]?.id || "");
                          }}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold transition-colors"
                          title="Reassign technician"
                        >
                          Dispatch
                        </button>
                        <Link
                          href={`/student/complaints/${c.id}`}
                          className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-xs font-semibold transition-colors"
                        >
                          Timeline
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Assign Technician Modal */}
        {assignTicketId && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-blue-600" />
                  <span>Dispatch Maintenance Technician</span>
                </h3>
                <button
                  onClick={() => setAssignTicketId(null)}
                  className="text-slate-400 hover:text-slate-700 text-xs font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleConfirmAssign} className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Select Staff Member
                  </label>
                  <select
                    value={selectedStaffId}
                    onChange={(e) => setSelectedStaffId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {staffMembers.map((staff) => (
                      <option key={staff.id} value={staff.id}>
                        {staff.name} — {staff.department} ({staff.employeeId})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg text-blue-900 text-[11px]">
                  Dispatching a technician will notify the student and automatically update the ticket status to <strong>Assigned</strong>.
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAssignTicketId(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold"
                  >
                    Confirm Dispatch
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Override Priority Modal */}
        {priorityTicketId && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  Override Complaint Priority
                </h3>
                <button
                  onClick={() => setPriorityTicketId(null)}
                  className="text-slate-400 hover:text-slate-700 text-xs font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleConfirmPriority} className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Select New Priority
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) =>
                      setNewPriority(e.target.value as ComplaintPriority)
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPriorityTicketId(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold"
                  >
                    Save Priority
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

