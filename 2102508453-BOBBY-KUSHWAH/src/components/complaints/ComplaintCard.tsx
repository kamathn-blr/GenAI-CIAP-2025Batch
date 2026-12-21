import React from "react";
import Link from "next/link";
import { Complaint } from "@/types";
import { StatusBadge, PriorityBadge, CategoryBadge } from "../ui/Badge";
import { formatDate } from "@/lib/utils";
import { MapPin, Clock, ArrowRight, UserCheck, Sparkles } from "lucide-react";

interface ComplaintCardProps {
  complaint: Complaint;
  baseHref?: string;
}

export function ComplaintCard({
  complaint,
  baseHref = "/student/complaints",
}: ComplaintCardProps) {
  const detailLink = `${baseHref}/${complaint.id}`;

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm hover:shadow-md transition-all duration-200 p-5 flex flex-col justify-between">
      <div>
        {/* Top Header: Ticket Number & Badges */}
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
              {complaint.ticketNumber}
            </span>
            <CategoryBadge category={complaint.category} />
          </div>
          <div className="flex items-center gap-1.5">
            <PriorityBadge priority={complaint.priority} />
            <StatusBadge status={complaint.status} />
          </div>
        </div>

        {/* Title */}
        <h4 className="text-sm font-bold text-slate-900 line-clamp-1 hover:text-blue-600 transition-colors">
          <Link href={detailLink}>{complaint.title}</Link>
        </h4>

        {/* Description */}
        <p className="mt-1.5 text-xs text-slate-600 line-clamp-2 leading-relaxed font-normal">
          {complaint.description}
        </p>

        {/* Location Badge */}
        <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">
            {complaint.building} • {complaint.block}, {complaint.roomNumber}
          </span>
        </div>

        {/* AI summary badge if present */}
        {complaint.aiAnalysis && (
          <div className="mt-2.5 p-2 bg-indigo-50/70 border border-indigo-100/80 rounded-lg flex items-start gap-2 text-[11px] text-indigo-900">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
            <p className="line-clamp-1 font-medium">
              <span className="font-semibold text-indigo-700">AI Insight:</span>{" "}
              {complaint.aiAnalysis.summary}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Footer: Meta info & Action */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>{formatDate(complaint.createdAt).split(",")[0]}</span>
          </div>

          {complaint.assignedTo && (
            <div className="hidden sm:flex items-center gap-1 text-slate-600 font-medium">
              <UserCheck className="w-3.5 h-3.5 text-blue-500" />
              <span className="truncate max-w-[120px]">
                {complaint.assignedTo.name}
              </span>
            </div>
          )}
        </div>

        <Link
          href={detailLink}
          className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-semibold hover:underline"
        >
          <span>Track</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}

