"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useApp } from "@/context/AppContext";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatsCard } from "@/components/ui/StatsCard";
import { ComplaintCard } from "@/components/complaints/ComplaintCard";
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  Sparkles,
} from "lucide-react";

export default function StudentDashboard() {
  const { currentUser, complaints } = useApp();
  const [filterStatus, setFilterStatus] = useState<string>("all");

  // Strictly show complaints belonging to the authenticated student
  const myComplaints = complaints.filter(
    (c) => c.studentId === currentUser.id
  );

  const totalCount = myComplaints.length;
  const inProgressCount = myComplaints.filter((c) => c.status === "in_progress").length;
  const pendingCount = myComplaints.filter((c) => c.status === "pending").length;
  const resolvedCount = myComplaints.filter(
    (c) => c.status === "resolved" || c.status === "closed"
  ).length;

  const filteredList =
    filterStatus === "all"
      ? myComplaints
      : myComplaints.filter((c) => c.status === filterStatus);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Welcome Banner */}
        <div className="relative overflow-hidden bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 rounded-2xl p-6 text-white shadow-lg shadow-blue-900/10">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/30 text-blue-200 text-xs font-medium mb-2 border border-blue-400/20">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  Student Portal{currentUser.studentId ? ` • USN ${currentUser.studentId}` : ""} • {currentUser.department}
                </span>
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Welcome back, {currentUser.name || "Student"}!
              </h1>
              <p className="mt-1 text-xs text-blue-100 max-w-xl">
                Track your active campus facility complaints, see technician updates, or submit a new maintenance request with AI assisted triage.
              </p>
            </div>

            <Link
              href="/student/new"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-blue-50 text-blue-700 font-bold text-xs rounded-xl shadow-md transition-all shrink-0 hover:scale-[1.02]"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Submit Complaint</span>
            </Link>
          </div>
        </div>

        {/* 4 Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatsCard
            title="Total Submitted"
            value={totalCount}
            subtitle="All time requests"
            icon={FileText}
            colorScheme="blue"
          />
          <StatsCard
            title="In Progress"
            value={inProgressCount}
            subtitle="Technician dispatched"
            icon={Clock}
            colorScheme="amber"
          />
          <StatsCard
            title="Pending Review"
            value={pendingCount}
            subtitle="Awaiting admin dispatch"
            icon={AlertTriangle}
            colorScheme="purple"
          />
          <StatsCard
            title="Resolved"
            value={resolvedCount}
            subtitle="Completed repairs"
            icon={CheckCircle2}
            colorScheme="emerald"
          />
        </div>

        {/* Active Complaints Feed Header */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Recent Submitted Complaints
              </h2>
              <p className="text-xs text-slate-500">
                Status and live updates for your campus maintenance tickets
              </p>
            </div>

            {/* Quick Status Filter Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
              <button
                onClick={() => setFilterStatus("all")}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${filterStatus === "all"
                    ? "bg-white text-slate-900 shadow-sm font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                All ({myComplaints.length})
              </button>
              <button
                onClick={() => setFilterStatus("in_progress")}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${filterStatus === "in_progress"
                    ? "bg-white text-blue-700 shadow-sm font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                In Progress ({inProgressCount})
              </button>
              <button
                onClick={() => setFilterStatus("pending")}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${filterStatus === "pending"
                    ? "bg-white text-amber-700 shadow-sm font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                Pending ({pendingCount})
              </button>
              <button
                onClick={() => setFilterStatus("resolved")}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${filterStatus === "resolved"
                    ? "bg-white text-emerald-700 shadow-sm font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                Resolved ({resolvedCount})
              </button>
            </div>
          </div>

          {/* Grid of Complaint Cards */}
          {filteredList.length > 0 ? (
            <div className="grid md:grid-cols-2 gap-4">
              {filteredList.map((complaint) => (
                <ComplaintCard
                  key={complaint.id}
                  complaint={complaint}
                  baseHref="/student/complaints"
                />
              ))}
            </div>
          ) : (
            <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-700">
                No complaints found in this category
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Have a facility or equipment issue to report?
              </p>
              <Link
                href="/student/new"
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white text-xs font-semibold rounded-lg shadow-sm"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Submit New Complaint</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

