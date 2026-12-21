import React from "react";
import { ComplaintUpdate } from "@/types";
import { formatDate } from "@/lib/utils";
import { CheckCircle2, Clock, AlertCircle, Wrench, UserCheck, Shield } from "lucide-react";

interface ComplaintTimelineProps {
  updates: ComplaintUpdate[];
}

export function ComplaintTimeline({ updates }: ComplaintTimelineProps) {
  const sortedUpdates = [...updates].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const getRoleIcon = (role: string) => {
    switch (role) {
      case "admin":
        return <Shield className="w-3.5 h-3.5 text-indigo-600" />;
      case "staff":
        return <Wrench className="w-3.5 h-3.5 text-amber-600" />;
      default:
        return <UserCheck className="w-3.5 h-3.5 text-blue-600" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "resolved":
        return "bg-emerald-500 ring-emerald-100 text-white";
      case "in_progress":
        return "bg-blue-500 ring-blue-100 text-white";
      case "assigned":
        return "bg-purple-500 ring-purple-100 text-white";
      default:
        return "bg-amber-500 ring-amber-100 text-white";
    }
  };

  return (
    <div className="flow-root">
      <ul className="-mb-8">
        {sortedUpdates.map((update, idx) => {
          const isLast = idx === sortedUpdates.length - 1;

          return (
            <li key={update.id} className="relative pb-8">
              {!isLast && (
                <span
                  className="absolute top-5 left-4 -ml-px h-full w-0.5 bg-slate-200"
                  aria-hidden="true"
                />
              )}
              <div className="relative flex items-start space-x-3">
                <div
                  className={`relative flex h-8 w-8 items-center justify-center rounded-full ring-4 ring-white ${getStatusColor(
                    update.newStatus
                  )} shadow-sm`}
                >
                  {update.newStatus === "resolved" ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : update.newStatus === "in_progress" ? (
                    <Wrench className="w-4 h-4" />
                  ) : (
                    <Clock className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1 bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {update.userName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 bg-white border border-slate-200 rounded text-slate-600">
                        {getRoleIcon(update.userRole)}
                        <span className="capitalize">{update.userRole}</span>
                      </span>
                    </div>
                    <time className="text-[11px] text-slate-400">
                      {formatDate(update.createdAt)}
                    </time>
                  </div>

                  <div className="mt-2 text-xs text-slate-700 leading-relaxed font-normal">
                    {update.remarks}
                  </div>

                  <div className="mt-2 flex items-center gap-2 text-[11px]">
                    <span className="text-slate-400">Transitioned to:</span>
                    <span className="font-semibold capitalize text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                      {update.newStatus.replace("_", " ")}
                    </span>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

