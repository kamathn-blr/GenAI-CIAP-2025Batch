import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function getStatusBadgeClass(status: string) {
  switch (status) {
    case "pending":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "assigned":
      return "bg-purple-50 text-purple-700 border-purple-200";
    case "in_progress":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "resolved":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "closed":
      return "bg-slate-100 text-slate-700 border-slate-200";
    default:
      return "bg-gray-100 text-gray-700 border-gray-200";
  }
}

export function getPriorityBadgeClass(priority: string) {
  switch (priority) {
    case "critical":
      return "bg-red-50 text-red-700 border-red-200 font-semibold";
    case "high":
      return "bg-orange-50 text-orange-700 border-orange-200";
    case "medium":
      return "bg-yellow-50 text-yellow-700 border-yellow-200";
    case "low":
      return "bg-green-50 text-green-700 border-green-200";
    default:
      return "bg-gray-100 text-gray-700 border-gray-200";
  }
}

export function getCategoryBadgeClass(category: string) {
  switch (category) {
    case "electrical":
      return "bg-amber-100 text-amber-800";
    case "plumbing":
      return "bg-cyan-100 text-cyan-800";
    case "furniture":
      return "bg-orange-100 text-orange-800";
    case "cleaning":
      return "bg-teal-100 text-teal-800";
    case "internet":
      return "bg-indigo-100 text-indigo-800";
    case "classroom_equipment":
      return "bg-purple-100 text-purple-800";
    default:
      return "bg-slate-100 text-slate-800";
  }
}

