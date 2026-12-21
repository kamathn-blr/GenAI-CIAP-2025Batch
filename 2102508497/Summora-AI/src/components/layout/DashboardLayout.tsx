'use client';

import * as React from 'react';

/**
 * DashboardLayout has been superseded by app/dashboard/layout.tsx.
 * Retained as a lightweight pass-through wrapper for backward compatibility.
 */
export function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <div className="w-full">{children}</div>;
}
