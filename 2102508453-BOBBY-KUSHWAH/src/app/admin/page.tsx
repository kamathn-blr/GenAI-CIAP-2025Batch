"use client";

import React from "react";
import Link from "next/link";
import { useApp } from "@/context/AppContext";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatsCard } from "@/components/ui/StatsCard";
import { StatusBadge, PriorityBadge, CategoryBadge } from "@/components/ui/Badge";
import { formatDate } from "@/lib/utils";
import {
  ShieldCheck,
  FileText,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Users,
  BarChart3,
  ArrowRight,
  TrendingUp,
  Cpu,
  Layers,
  Sparkles,
} from "lucide-react";

export default function AdminDashboard() {
  const { currentUser, complaints, users } = useApp();

  const totalComplaints = complaints.length;
  const pendingCount = complaints.filter((c) => c.status === "pending").length;
  const inProgressCount = complaints.filter((c) => c.status === "in_progress").length;
  const resolvedCount = complaints.filter(
    (c) => c.status === "resolved" || c.status === "closed"
  ).length;
  const criticalCount = complaints.filter(
    (c) => c.priority === "critical"
  ).length;

  // Breakdown by Category
  const categoriesList = [
    "electrical",
    "plumbing",
    "furniture",
    "cleaning",
    "internet",
    "classroom_equipment",
  ];

  const categoryCounts = categoriesList.map((cat) => ({
    name: cat.replace("_", " ").toUpperCase(),
    count: complaints.filter((c) => c.category === cat).length,
    percentage: Math.round(
      (complaints.filter((c) => c.category === cat).length / (totalComplaints || 1)) * 100
    ),
  }));

  // Breakdown by Priority
  const priorityCounts = [
    { name: "Critical", count: complaints.filter((c) => c.priority === "critical").length, color: "bg-red-500" },
    { name: "High", count: complaints.filter((c) => c.priority === "high").length, color: "bg-orange-500" },
    { name: "Medium", count: complaints.filter((c) => c.priority === "medium").length, color: "bg-amber-500" },
    { name: "Low", count: complaints.filter((c) => c.priority === "low").length, color: "bg-emerald-500" },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Admin Header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 rounded-2xl p-6 text-white shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-xs font-medium mb-2 border border-blue-400/20">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
                <span>Central Campus Estate & Facilities Console</span>
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Executive Control Hub • {currentUser.name}
              </h1>
              <p className="mt-1 text-xs text-slate-300 max-w-xl">
                Campus-wide infrastructure tracking, technician SLA monitoring, real-time Gemini AI triage, and work order dispatch.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                href="/admin/complaints"
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-md transition-all"
              >
                Dispatch Board
              </Link>
              <Link
                href="/admin/reports"
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl transition-all"
              >
                View Analytics
              </Link>
            </div>
          </div>
        </div>

        {/* 4 Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatsCard
            title="Total Complaints"
            value={totalComplaints}
            subtitle="Campus wide log"
            icon={FileText}
            colorScheme="blue"
            trend={{ value: "+12%", isPositive: true }}
          />
          <StatsCard
            title="Unassigned / Pending"
            value={pendingCount}
            subtitle="Needs technician"
            icon={AlertTriangle}
            colorScheme="amber"
          />
          <StatsCard
            title="In Progress"
            value={inProgressCount}
            subtitle="Technicians on site"
            icon={Clock}
            colorScheme="purple"
          />
          <StatsCard
            title="Resolved Tickets"
            value={resolvedCount}
            subtitle="Resolution rate 88%"
            icon={CheckCircle2}
            colorScheme="emerald"
            trend={{ value: "+9%", isPositive: true }}
          />
        </div>

        {/* Charts and Distribution Grid */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Complaints by Category Chart */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-blue-600" />
                  <span>Complaints by Infrastructure Category</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Distribution of facility complaints across campus domains
                </p>
              </div>
              <span className="text-xs text-slate-400 font-medium">Live Metrics</span>
            </div>

            <div className="space-y-3.5 pt-1">
              {categoryCounts.map((item) => (
                <div key={item.name} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-slate-700">
                    <span>{item.name}</span>
                    <span className="text-slate-500 font-medium">
                      {item.count} tickets ({item.percentage}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(item.percentage, 8)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Priority Breakdown Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-indigo-600" />
                  <span>Severity Distribution</span>
                </h3>
              </div>

              <div className="mt-4 space-y-3">
                {priorityCounts.map((prio) => (
                  <div
                    key={prio.name}
                    className="p-3 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded-full ${prio.color}`} />
                      <span className="text-xs font-bold text-slate-800">
                        {prio.name} Priority
                      </span>
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                      {prio.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 bg-indigo-50/70 border border-indigo-100 rounded-xl text-xs space-y-1 mt-4">
              <div className="flex items-center gap-1.5 font-bold text-indigo-900">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>AI SLA Automation:</span>
              </div>
              <p className="text-[11px] text-indigo-800">
                Critical priority tickets auto-alert technicians within 15 minutes of student report.
              </p>
            </div>
          </div>
        </div>

        {/* Recent Urgent Complaints Table */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Recent Facility Reports Requiring Attention
              </h3>
              <p className="text-xs text-slate-500">
                Click any ticket to assign technicians or review AI recommendations
              </p>
            </div>

            <Link
              href="/admin/complaints"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
            >
              <span>View All ({totalComplaints})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-3">Ticket</th>
                  <th className="py-2.5 px-3">Issue Title</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Location</th>
                  <th className="py-2.5 px-3">Priority</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Assigned Staff</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {complaints.slice(0, 5).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-blue-600">
                      {c.ticketNumber}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900 max-w-[200px] truncate">
                      {c.title}
                    </td>
                    <td className="py-2.5 px-3">
                      <CategoryBadge category={c.category} />
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 truncate max-w-[140px]">
                      {c.building} ({c.roomNumber})
                    </td>
                    <td className="py-2.5 px-3">
                      <PriorityBadge priority={c.priority} />
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {c.assignedTo?.name || (
                        <span className="text-amber-600 font-semibold bg-amber-50 px-2 py-0.5 rounded text-[10px]">
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <Link
                        href={`/student/complaints/${c.id}`}
                        className="font-semibold text-blue-600 hover:text-blue-700"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

