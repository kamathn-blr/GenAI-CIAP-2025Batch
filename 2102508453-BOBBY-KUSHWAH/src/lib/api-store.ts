import { Complaint } from "@/types";

declare global {
  // eslint-disable-next-line no-var
  var __globalApiComplaints: Complaint[] | undefined;
}

if (!globalThis.__globalApiComplaints) {
  globalThis.__globalApiComplaints = [];
}

export function getApiComplaints(): Complaint[] {
  if (!globalThis.__globalApiComplaints) {
    globalThis.__globalApiComplaints = [];
  }
  return globalThis.__globalApiComplaints;
}

export function updateApiComplaints(updated: Complaint[]): void {
  globalThis.__globalApiComplaints = updated;
}
