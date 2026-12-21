"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useApp } from "@/context/AppContext";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatsCard } from "@/components/ui/StatsCard";
import { StatusBadge, PriorityBadge, CategoryBadge } from "@/components/ui/Badge";
import { formatDate } from "@/lib/utils";
import {
  Wrench,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ArrowRight,
  MapPin,
  Sparkles,
  Check,
  History,
} from "lucide-react";

export default function StaffDashboard() {
  const { currentUser, complaints, updateComplaintStatus } = useApp();
  const [filterTab, setFilterTab] = useState<string>("active");

  // Resolution modal state
  const [resolvingTicketId, setResolvingTicketId] = useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState("");

  // Strictly show complaints assigned to the authenticated maintenance staff user
  const assignedComplaints = complaints.filter(
    (c) => c.assignedTo?.id === currentUser.id
  );

  const activeCount = assignedComplaints.filter(
    (c) => c.status === "assigned" || c.status === "in_progress"
  ).length;
  const criticalCount = assignedComplaints.filter(
    (c) =>
      (c.priority === "critical" || c.priority === "high") &&
      c.status !== "resolved" &&
      c.status !== "closed"
  ).length;
  const inProgressCount = assignedComplaints.filter(
    (c) => c.status === "in_progress"
  ).length;
  const resolvedCount = assignedComplaints.filter(
    (c) => c.status === "resolved" || c.status === "closed"
  ).length;

  const displayList = assignedComplaints.filter((c) => {
    if (filterTab === "active")
      return c.status !== "resolved" && c.status !== "closed";
    if (filterTab === "in_progress") return c.status === "in_progress";
    if (filterTab === "critical")
      return (
        (c.priority === "critical" || c.priority === "high") &&
        c.status !== "resolved" &&
        c.status !== "closed"
      );
    if (filterTab === "history")
      return c.status === "resolved" || c.status === "closed";
    return true;
  });

  const handleQuickAccept = (complaintId: string) => {
    updateComplaintStatus(
      complaintId,
      "in_progress",
      `Technician ${currentUser.name} accepted the work order and is on-site.`
    );
  };

  const handleConfirmResolve = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingTicketId) return;
    updateComplaintStatus(
      resolvingTicketId,
      "resolved",
      resolutionNotes.trim() ||
        `Technician ${currentUser.name} completed repairs and verified system operation.`
    );
    setResolvingTicketId(null);
    setResolutionNotes("");
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Welcome Header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-amber-600 via-amber-700 to-amber-900 rounded-2xl p-6 text-white shadow-lg shadow-amber-900/10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/30 text-amber-100 text-xs font-medium mb-2 border border-amber-400/20">
                <Wrench className="w-3.5 h-3.5" />
                <span>Field Service &amp; Facility Operations</span>
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Maintenance Console • {currentUser.name}
              </h1>
              <p className="mt-1 text-xs text-amber-100 max-w-xl">
                Assigned Unit: <strong>{currentUser.department}</strong>. Review your open work orders, accept tasks, log resolution remarks, and review completed history.
              </p>
            </div>

            <Link
              href="/staff/assigned"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-amber-50 text-amber-900 font-bold text-xs rounded-xl shadow-md transition-all shrink-0 hover:scale-[1.02]"
            >
              <Wrench className="w-4 h-4 text-amber-600" />
              <span>Filter &amp; Search Queue</span>
            </Link>
          </div>
        </div>

        {/* 4 Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatsCard
            title="Active Work Orders"
            value={activeCount}
            subtitle="Needs action"
            icon={Wrench}
            colorScheme="amber"
          />
          <StatsCard
            title="High / Critical"
            value={criticalCount}
            subtitle="Urgent safety SLA"
            icon={AlertTriangle}
            colorScheme="rose"
          />
          <StatsCard
            title="In Progress"
            value={inProgressCount}
            subtitle="Currently under repair"
            icon={Clock}
            colorScheme="blue"
          />
          <StatsCard
            title="Completed History"
            value={resolvedCount}
            subtitle="Resolved & closed"
            icon={CheckCircle2}
            colorScheme="emerald"
          />
        </div>

        {/* Work Order Feed */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Field Work Orders &amp; History
              </h2>
              <p className="text-xs text-slate-500">
                Accept tickets, record resolution notes, and view Gemini repair guides
              </p>
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
              <button
                onClick={() => setFilterTab("active")}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  filterTab === "active"
                    ? "bg-white text-slate-900 shadow-sm font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Active ({activeCount})
              </button>
              <button
                onClick={() => setFilterTab("critical")}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  filterTab === "critical"
                    ? "bg-white text-red-700 shadow-sm font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Urgent ({criticalCount})
              </button>
              <button
                onClick={() => setFilterTab("history")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
                  filterTab === "history"
                    ? "bg-white text-emerald-700 shadow-sm font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <History className="w-3 h-3" />
                <span>History ({resolvedCount})</span>
              </button>
              <button
                onClick={() => setFilterTab("all")}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  filterTab === "all"
                    ? "bg-white text-blue-700 shadow-sm font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All
              </button>
            </div>
          </div>

          {/* List of Work Orders */}
          <div className="space-y-4">
            {displayList.length > 0 ? (
              displayList.map((complaint) => (
                <div
                  key={complaint.id}
                  className="bg-slate-50/70 border border-slate-200/90 rounded-xl p-5 hover:border-slate-300 transition-all space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-blue-700 bg-blue-100/80 px-2.5 py-0.5 rounded border border-blue-200">
                        {complaint.ticketNumber}
                      </span>
                      <CategoryBadge category={complaint.category} />
                      <PriorityBadge priority={complaint.priority} />
                    </div>
                    <StatusBadge status={complaint.status} />
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {complaint.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed font-normal">
                      {complaint.description}
                    </p>
                  </div>

                  {/* Location and student snippet */}
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                    <div className="flex items-center gap-1 text-slate-700 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {complaint.building} • {complaint.block}, {complaint.roomNumber}
                      </span>
                    </div>
                    <span>
                      Reported by: <strong>{complaint.studentName}</strong>
                    </span>
                    <span>{formatDate(complaint.createdAt)}</span>
                  </div>

                  {/* AI suggested actions if available */}
                  {complaint.aiAnalysis && (
                    <div className="p-3 bg-amber-50/70 border border-amber-200/70 rounded-lg text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-amber-900">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                        <span>Gemini Action Guide:</span>
                      </div>
                      <p className="text-[11px] text-amber-800">
                        {complaint.aiAnalysis.recommendedActions[0]}
                      </p>
                    </div>
                  )}

                  {/* Action buttons bar */}
                  <div className="pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {complaint.status === "assigned" && (
                        <button
                          onClick={() => handleQuickAccept(complaint.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-all"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Accept &amp; Start Work</span>
                        </button>
                      )}

                      {complaint.status === "in_progress" && (
                        <button
                          onClick={() => {
                            setResolvingTicketId(complaint.id);
                            setResolutionNotes("");
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-all"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Mark as Resolved</span>
                        </button>
                      )}
                    </div>

                    <Link
                      href={`/student/complaints/${complaint.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                    >
                      <span>Open Full Ticket &amp; Notes</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-10 text-xs text-slate-500">
                No complaints match this view.
              </div>
            )}
          </div>
        </div>

        {/* Resolution Remarks Modal */}
        {resolvingTicketId && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Complete Work Order &amp; Log Resolution Notes</span>
                </h3>
                <button
                  onClick={() => setResolvingTicketId(null)}
                  className="text-slate-400 hover:text-slate-700 text-xs font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleConfirmResolve} className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Resolution Summary &amp; Parts Replaced *
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="e.g. Replaced ruptured PVC union joint with brass coupling. Pressurized and verified leak-free."
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setResolvingTicketId(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold"
                  >
                    Confirm Resolved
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
