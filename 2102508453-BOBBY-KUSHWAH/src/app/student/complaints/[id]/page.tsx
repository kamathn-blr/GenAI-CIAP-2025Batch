"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useApp } from "@/context/AppContext";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatusBadge, PriorityBadge, CategoryBadge } from "@/components/ui/Badge";
import { ComplaintTimeline } from "@/components/complaints/ComplaintTimeline";
import {
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintAiAnalysis,
} from "@/types";
import { formatDate } from "@/lib/utils";
import {
  ArrowLeft,
  Sparkles,
  Wrench,
  Phone,
  Mail,
  CheckCircle2,
  AlertTriangle,
  ImageIcon,
  Send,
  Loader2,
  Cpu,
} from "lucide-react";

export default function ComplaintDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const {
    complaints,
    currentRole,
    updateComplaintStatus,
    updatePriority,
    updateCategory,
    setComplaintAiAnalysis,
    currentUser,
  } = useApp();

  const complaintId = params.id as string;
  const complaint = complaints.find(
    (c) => c.id === complaintId || c.ticketNumber === complaintId
  );

  // Status transition form state
  const [newStatus, setNewStatus] = useState<ComplaintStatus>(
    complaint?.status || "in_progress"
  );
  useEffect(() => {
    if (complaint?.status) {
      setNewStatus(complaint.status);
    }
  }, [complaint?.status]);
  const [remarks, setRemarks] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateSuccess, setUpdateSuccess] = useState(false);

  // Student close ticket state
  const [closeFeedback, setCloseFeedback] = useState("");

  // On-demand Gemini AI analysis state
  const [runningAi, setRunningAi] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiAcceptedBanner, setAiAcceptedBanner] = useState("");

  if (!complaint) {
    return (
      <DashboardLayout>
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h2 className="text-base font-bold text-slate-800">Complaint Not Found</h2>
          <p className="text-xs text-slate-500 mt-1">
            The requested ticket does not exist or may have been removed.
          </p>
          <Link
            href={`/${currentRole}`}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white font-semibold text-xs rounded-xl shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  const visibleUpdates =
    currentRole === "student"
      ? complaint.updates.filter((u) => !u.isInternal)
      : complaint.updates;

  const handleStatusUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remarks.trim()) {
      alert("Please provide a remark or diagnostic note explaining this update.");
      return;
    }

    setIsUpdating(true);
    setTimeout(() => {
      updateComplaintStatus(complaint.id, newStatus, remarks, isInternal);
      setIsUpdating(false);
      setUpdateSuccess(true);
      setRemarks("");
      setIsInternal(false);
      setTimeout(() => setUpdateSuccess(false), 3000);
    }, 300);
  };

  const handleStudentCloseTicket = (e: React.FormEvent) => {
    e.preventDefault();
    updateComplaintStatus(
      complaint.id,
      "closed",
      closeFeedback.trim() || "Student confirmed repair completion and closed ticket."
    );
    setCloseFeedback("");
    setUpdateSuccess(true);
    setTimeout(() => setUpdateSuccess(false), 3000);
  };

  const handleRunOnDemandAi = async () => {
    setRunningAi(true);
    setAiError("");
    try {
      const res = await fetch("/api/ai/analyze-complaint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: `${complaint.title}. ${complaint.description}`,
          location: `${complaint.building}, ${complaint.block}, ${complaint.floor}, ${complaint.roomNumber}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiError(data?.error || "Gemini AI analysis failed. Please try again.");
        return;
      }

      const catMap: Record<string, ComplaintCategory> = {
        electrical: "electrical",
        plumbing: "plumbing",
        furniture: "furniture",
        cleaning: "cleaning",
        internet: "internet",
        "classroom equipment": "classroom_equipment",
        classroom_equipment: "classroom_equipment",
        other: "other",
      };
      const prioMap: Record<string, ComplaintPriority> = {
        low: "low",
        medium: "medium",
        high: "high",
        critical: "critical",
      };
      const structured: ComplaintAiAnalysis = {
        suggestedCategory:
          catMap[data.category?.toLowerCase()?.trim()] || complaint.category,
        suggestedPriority:
          prioMap[data.priority?.toLowerCase()?.trim()] || complaint.priority,
        confidence: data.confidence || 0.95,
        summary: data.summary || complaint.title,
        urgencyReason:
          data.urgency_rationale || "Analyzed by Google Gemini Triage.",
        recommendedActions:
          Array.isArray(data.recommended_actions) && data.recommended_actions.length > 0
            ? data.recommended_actions
            : [data.suggested_action || "Inspect reported area."],
      };
      setComplaintAiAnalysis(complaint.id, structured);
    } catch (err: any) {
      setAiError(err?.message || "Unable to reach Gemini AI service.");
    } finally {
      setRunningAi(false);
    }
  };

  const handleInsertAiRemark = () => {
    if (!complaint.aiAnalysis) return;
    const actionsText = complaint.aiAnalysis.recommendedActions.join(" ");
    setRemarks(actionsText || complaint.aiAnalysis.summary);
  };

  const handleAcceptAiSuggestions = () => {
    if (!complaint.aiAnalysis) return;
    updatePriority(complaint.id, complaint.aiAnalysis.suggestedPriority);
    updateCategory(complaint.id, complaint.aiAnalysis.suggestedCategory);
    setAiAcceptedBanner(
      `Applied AI suggestion: ${complaint.aiAnalysis.suggestedCategory.replace(
        "_",
        " "
      )} (${complaint.aiAnalysis.suggestedPriority.toUpperCase()} Priority)`
    );
    setTimeout(() => setAiAcceptedBanner(""), 4000);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-5xl mx-auto">
        {/* Back Link & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors w-fit"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Created:</span>
            <span className="text-xs font-medium text-slate-700">
              {formatDate(complaint.createdAt)}
            </span>
          </div>
        </div>

        {/* Ticket Header Banner */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-sm font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-lg border border-blue-200">
                {complaint.ticketNumber}
              </span>
              <CategoryBadge category={complaint.category} />
            </div>

            <div className="flex items-center gap-2">
              <PriorityBadge priority={complaint.priority} />
              <StatusBadge status={complaint.status} />
            </div>
          </div>

          <div>
            <h1 className="text-xl font-bold text-slate-900">{complaint.title}</h1>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed font-normal whitespace-pre-wrap">
              {complaint.description}
            </p>
          </div>

          {/* Location & Reported By bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-0.5">
                Location
              </span>
              <p className="font-bold text-slate-800">{complaint.building}</p>
              <p className="text-[11px] text-slate-500">
                {complaint.block}, {complaint.floor} • {complaint.roomNumber}
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-0.5">
                Reported By
              </span>
              <p className="font-bold text-slate-800">{complaint.studentName}</p>
              <p className="text-[11px] text-slate-500">{complaint.department}</p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-0.5">
                Assigned Technician
              </span>
              <p className="font-bold text-slate-800">
                {complaint.assignedTo?.name || "Pending Assignment"}
              </p>
              <p className="text-[11px] text-slate-500">
                {complaint.assignedTo?.department || "Campus Maintenance Pool"}
              </p>
              {complaint.assignedTo?.phone && (
                <p className="text-[10px] text-blue-600 mt-1 flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  <span>{complaint.assignedTo.phone}</span>
                </p>
              )}
            </div>

            <div className="p-3 bg-slate-50 rounded-xl">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-0.5">
                Last Activity
              </span>
              <p className="font-bold text-slate-800">
                {formatDate(complaint.updatedAt).split(",")[0]}
              </p>
              <p className="text-[11px] text-slate-500">
                {formatDate(complaint.updatedAt).split(",")[1]}
              </p>
            </div>
          </div>
        </div>

        {/* Gemini AI Triage Card OR On-Demand Analyzer for Staff/Admin */}
        {complaint.aiAnalysis ? (
          <div className="bg-gradient-to-br from-indigo-50/80 via-blue-50/50 to-white rounded-2xl p-5 border border-indigo-200/90 shadow-sm space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                    <span>Google Gemini AI Triage Analysis</span>
                    <span className="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-semibold">
                      {(complaint.aiAnalysis.confidence * 100).toFixed(0)}% Confidence
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Suggested Category:{" "}
                    <strong className="capitalize text-indigo-800">
                      {complaint.aiAnalysis.suggestedCategory.replace("_", " ")}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 text-xs">
                <span className="text-slate-500 font-medium">Predicted Priority:</span>
                <span className="font-bold uppercase text-indigo-700 bg-white px-2 py-0.5 rounded border border-indigo-200 text-[11px]">
                  {complaint.aiAnalysis.suggestedPriority}
                </span>
              </div>
            </div>

            {aiAcceptedBanner && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{aiAcceptedBanner}</span>
              </div>
            )}

            <div className="bg-white p-3.5 rounded-xl border border-indigo-100 space-y-2 text-xs">
              <p className="text-slate-700">
                <strong className="text-slate-900">Executive Summary:</strong>{" "}
                {complaint.aiAnalysis.summary}
              </p>
              <p className="text-slate-700">
                <strong className="text-slate-900">Risk Assessment:</strong>{" "}
                {complaint.aiAnalysis.urgencyReason}
              </p>
              <div>
                <strong className="text-slate-900 block mb-1">
                  AI Recommended Action Workflow:
                </strong>
                <ol className="list-decimal list-inside space-y-1 text-slate-600">
                  {complaint.aiAnalysis.recommendedActions.map((action, i) => (
                    <li key={i}>{action}</li>
                  ))}
                </ol>
              </div>

              {(currentRole === "staff" || currentRole === "admin") && (
                <div className="pt-2 border-t border-indigo-100 flex items-center justify-between flex-wrap gap-2">
                  <span className="text-[11px] text-indigo-900 font-medium">
                    Review Status: AI suggestions are advisory and can be adopted or overridden.
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleRunOnDemandAi}
                      disabled={runningAi}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      {runningAi ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{runningAi ? "Analyzing..." : "Re-Analyze with Gemini"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAcceptAiSuggestions}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        Accept AI Category &amp; Priority (
                        {complaint.aiAnalysis.suggestedPriority.toUpperCase()})
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
            {aiError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs">
                {aiError}
              </div>
            )}
          </div>
        ) : (currentRole === "staff" || currentRole === "admin") ? (
          <div className="bg-indigo-50/70 rounded-2xl p-4 border border-indigo-200 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-indigo-950">
                    AI Triage Not Yet Run on This Ticket
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Analyze the student description using Google Gemini to get suggested category, priority, and repair instructions.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRunOnDemandAi}
                disabled={runningAi}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-sm shrink-0"
              >
                {runningAi ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Run Gemini AI Analysis</span>
                  </>
                )}
              </button>
            </div>
            {aiError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs">
                {aiError}
              </div>
            )}
          </div>
        ) : null}

        {/* Complaint Evidence Photos */}
        {complaint.imageUrls && complaint.imageUrls.length > 0 && (
          <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-sm space-y-3">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-blue-600" />
              <span>Photographic Evidence</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {complaint.imageUrls.map((url, i) => (
                <div
                  key={i}
                  className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 max-h-60"
                >
                  <img
                    src={url}
                    alt={`Evidence ${i + 1}`}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Live Complaint Tracking Timeline */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Complaint Resolution Timeline
              </h3>
              <p className="text-xs text-slate-500">
                Audit trail of status transitions, arrival notes, and diagnostic remarks
              </p>
            </div>
            <span className="text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg font-medium">
              {visibleUpdates.length} Updates Recorded
            </span>
          </div>

          <ComplaintTimeline updates={visibleUpdates} />
        </div>

        {/* Student Confirm Resolution & Close Box */}
        {currentRole === "student" && complaint.status === "resolved" && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <div>
                <h3 className="text-sm font-bold text-emerald-950">
                  Repair Marked as Resolved — Confirm &amp; Close Ticket
                </h3>
                <p className="text-xs text-emerald-800">
                  Verify the facility issue has been resolved satisfactorily and close this complaint.
                </p>
              </div>
            </div>
            <form onSubmit={handleStudentCloseTicket} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Optional feedback (e.g. Verified fixed, thank you!)"
                value={closeFeedback}
                onChange={(e) => setCloseFeedback(e.target.value)}
                className="flex-1 px-3.5 py-2 bg-white border border-emerald-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm"
              >
                Confirm &amp; Close Ticket
              </button>
            </form>
          </div>
        )}

        {/* Interactive Update Box (Strictly for Staff & Admin) */}
        {(currentRole === "staff" || currentRole === "admin") && (
          <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
                  <Wrench className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">
                    Technician &amp; Administrator Action Panel
                  </h3>
                  <p className="text-xs text-slate-400">
                    Update task status, run Gemini AI diagnostics, or mark ticket as resolved
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunOnDemandAi}
                  disabled={runningAi}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors"
                >
                  {runningAi ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Asking Gemini...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {complaint.aiAnalysis ? "Re-Analyze with Gemini" : "Analyze with Gemini"}
                      </span>
                    </>
                  )}
                </button>
                <span className="text-[11px] bg-slate-800 text-slate-300 px-2.5 py-1 rounded border border-slate-700 capitalize">
                  Role: {currentRole}
                </span>
              </div>
            </div>

            {aiError && (
              <div className="p-3 bg-rose-500/20 border border-rose-500/40 rounded-xl text-rose-200 text-xs">
                {aiError}
              </div>
            )}

            {aiAcceptedBanner && (
              <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{aiAcceptedBanner}</span>
              </div>
            )}

            {complaint.aiAnalysis && (
              <div className="p-4 rounded-xl bg-slate-800/80 border border-indigo-500/30 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-400" />
                    <span className="font-bold text-indigo-200">
                      Gemini AI Diagnostic Assistant
                    </span>
                    <span className="text-[10px] uppercase bg-indigo-500/20 text-indigo-200 px-2 py-0.5 rounded border border-indigo-400/30 font-semibold">
                      {complaint.aiAnalysis.suggestedCategory.replace("_", " ")} •{" "}
                      {complaint.aiAnalysis.suggestedPriority}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleInsertAiRemark}
                      className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-[11px] font-semibold transition-colors"
                    >
                      Insert Fix into Remark
                    </button>
                    <button
                      type="button"
                      onClick={handleAcceptAiSuggestions}
                      className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg text-[11px] font-semibold transition-colors"
                    >
                      Accept Priority &amp; Category
                    </button>
                  </div>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  <strong className="text-white">Summary:</strong> {complaint.aiAnalysis.summary}
                </p>
                <p className="text-slate-300 leading-relaxed">
                  <strong className="text-white">Suggested Action:</strong>{" "}
                  {complaint.aiAnalysis.recommendedActions.join(" • ")}
                </p>
              </div>
            )}

            {updateSuccess && (
              <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Status updated, timeline logged, and student notification sent!
                </span>
              </div>
            )}

            <form onSubmit={handleStatusUpdate} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Change Status To:
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as ComplaintStatus)}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="pending">Pending Review</option>
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Updating As:
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`${currentUser.name} (${currentUser.role})`}
                    className="w-full px-3 py-2 bg-slate-800/60 border border-slate-700/80 rounded-xl text-xs text-slate-400"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-300">
                    Diagnostic Remark / Resolution Note *
                  </label>
                  {complaint.aiAnalysis && (
                    <button
                      type="button"
                      onClick={handleInsertAiRemark}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-300 hover:text-indigo-200"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Use Gemini Suggested Note</span>
                    </button>
                  )}
                </div>
                <textarea
                  required
                  rows={2}
                  placeholder="e.g. Arrived on site with replacement capacitor. Tested circuit under 20A load, verified safe..."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full p-3 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isInternal}
                    onChange={(e) => setIsInternal(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-800 text-blue-500"
                  />
                  <span>Internal staff-only note (hidden from student)</span>
                </label>

                <button
                  type="submit"
                  disabled={isUpdating}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-md transition-all flex items-center gap-2"
                >
                  <span>{isUpdating ? "Saving Update..." : "Post Progress Update"}</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
