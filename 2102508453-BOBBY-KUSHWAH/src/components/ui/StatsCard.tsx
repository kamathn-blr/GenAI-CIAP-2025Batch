import React from "react";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatsCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: {
    value: string;
    isPositive: boolean;
  };
  colorScheme?: "blue" | "amber" | "emerald" | "purple" | "rose";
}

export function StatsCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  colorScheme = "blue",
}: StatsCardProps) {
  const schemeStyles = {
    blue: {
      bg: "bg-blue-50",
      text: "text-blue-600",
      border: "border-blue-100",
      ring: "group-hover:border-blue-300",
    },
    amber: {
      bg: "bg-amber-50",
      text: "text-amber-600",
      border: "border-amber-100",
      ring: "group-hover:border-amber-300",
    },
    emerald: {
      bg: "bg-emerald-50",
      text: "text-emerald-600",
      border: "border-emerald-100",
      ring: "group-hover:border-emerald-300",
    },
    purple: {
      bg: "bg-purple-50",
      text: "text-purple-600",
      border: "border-purple-100",
      ring: "group-hover:border-purple-300",
    },
    rose: {
      bg: "bg-rose-50",
      text: "text-rose-600",
      border: "border-rose-100",
      ring: "group-hover:border-rose-300",
    },
  }[colorScheme];

  return (
    <div
      className={cn(
        "group relative bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm transition-all duration-200 hover:shadow-md",
        schemeStyles.ring
      )}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <h3 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </h3>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500 font-normal">{subtitle}</p>
          )}
        </div>
        <div
          className={cn(
            "p-3 rounded-xl border flex items-center justify-center transition-transform group-hover:scale-105",
            schemeStyles.bg,
            schemeStyles.text,
            schemeStyles.border
          )}
        >
          <Icon className="w-6 h-6" />
        </div>
      </div>

      {trend && (
        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center text-xs">
          <span
            className={cn(
              "font-medium",
              trend.isPositive ? "text-emerald-600" : "text-rose-600"
            )}
          >
            {trend.value}
          </span>
          <span className="ml-1.5 text-slate-400">vs last week</span>
        </div>
      )}
    </div>
  );
}

