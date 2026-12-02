import React from "react";
import { cn, getStatusBadgeClass, getPriorityBadgeClass, getCategoryBadgeClass } from "@/lib/utils";
import { ComplaintCategory, ComplaintPriority, ComplaintStatus } from "@/types";

interface StatusBadgeProps {
  status: ComplaintStatus;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const labels: Record<ComplaintStatus, string> = {
    pending: "Pending Review",
    assigned: "Assigned",
    in_progress: "In Progress",
    resolved: "Resolved",
    closed: "Closed",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize",
        getStatusBadgeClass(status),
        className
      )}
    >
      <span className="w-1.5 h-1.5 mr-1.5 rounded-full bg-current opacity-70" />
      {labels[status] || status}
    </span>
  );
}

interface PriorityBadgeProps {
  priority: ComplaintPriority;
  className?: string;
}

export function PriorityBadge({ priority, className }: PriorityBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold uppercase tracking-wider border",
        getPriorityBadgeClass(priority),
        className
      )}
    >
      {priority}
    </span>
  );
}

interface CategoryBadgeProps {
  category: ComplaintCategory;
  className?: string;
}

export function CategoryBadge({ category, className }: CategoryBadgeProps) {
  const formatCategory = (cat: string) => {
    return cat.replace("_", " ").replace(/\b\w/g, (l) => l.toUpperCase());
  };

  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium",
        getCategoryBadgeClass(category),
        className
      )}
    >
      {formatCategory(category)}
    </span>
  );
}

