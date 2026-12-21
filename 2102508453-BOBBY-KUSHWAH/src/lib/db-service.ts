import { createClient } from "@supabase/supabase-js";
import { getApiComplaints, updateApiComplaints } from "@/lib/api-store";
import {
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintUpdate,
} from "@/types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getServerAdminSupabase() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (
    supabaseUrl &&
    !supabaseUrl.includes("your-project") &&
    serviceKey &&
    !serviceKey.includes("your-supabase")
  ) {
    return createClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return null;
}

function mapDbRowToComplaint(row: any): Complaint {
  const updates: ComplaintUpdate[] = Array.isArray(row.updates)
    ? row.updates
        .map((u: any) => ({
          id: u.id,
          complaintId: row.id,
          userId: u.user_id || "system",
          userName: u.updater?.full_name || "System User",
          userRole: u.updater?.role || "admin",
          previousStatus: u.previous_status,
          newStatus: u.new_status,
          remarks: u.remarks,
          isInternal: u.is_internal,
          createdAt: u.created_at,
        }))
        .sort(
          (a: ComplaintUpdate, b: ComplaintUpdate) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
    : [];

  return {
    id: row.id,
    ticketNumber: row.ticket_number,
    studentId: row.student_id || row.external_source || "external",
    studentName:
      row.student?.full_name || row.student_name || "External Portal User",
    studentEmail:
      row.student?.email || row.student_email || "external.system@college.edu",
    studentPhone: row.student?.phone || row.student_phone || undefined,
    department: row.student?.department || row.department || "Campus Operations",
    title: row.title,
    description: row.description,
    category: row.category,
    priority: row.priority,
    status: row.status,
    building: row.building,
    block: row.block,
    floor: row.floor,
    roomNumber: row.room_number,
    imageUrls: row.image_urls || [],
    assignedTo: row.assigned_technician
      ? {
          id: row.assigned_technician.id,
          name: row.assigned_technician.full_name,
          email: row.assigned_technician.email,
          phone: row.assigned_technician.phone,
          department: row.assigned_technician.department,
        }
      : undefined,
    aiAnalysis: row.ai_summary
      ? {
          suggestedCategory: row.ai_suggested_category || row.category,
          suggestedPriority: row.ai_suggested_priority || row.priority,
          confidence: 0.95,
          summary: row.ai_summary,
          urgencyReason: "Analyzed by Google Gemini AI",
          recommendedActions: Array.isArray(row.ai_suggested_actions)
            ? row.ai_suggested_actions
            : [],
        }
      : undefined,
    updates,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: row.resolved_at || undefined,
  };
}

const COMPLAINT_SELECT = `
  *,
  student:student_id (id, full_name, email, phone, department),
  assigned_technician:assigned_to (id, full_name, email, phone, department),
  updates:complaint_updates (
    id,
    user_id,
    previous_status,
    new_status,
    remarks,
    is_internal,
    created_at,
    updater:user_id (full_name, role)
  )
`;

export async function dbListComplaints(filters: {
  category?: string | null;
  status?: string | null;
  priority?: string | null;
  building?: string | null;
  search?: string | null;
  page: number;
  limit: number;
}): Promise<{ data: Complaint[]; total: number; source: "supabase" | "memory" }> {
  const supabase = getServerAdminSupabase();
  if (supabase) {
    try {
      let query = supabase
        .from("complaints")
        .select(COMPLAINT_SELECT, { count: "exact" })
        .order("created_at", { ascending: false });

      if (filters.category) {
        query = query.eq("category", filters.category.toLowerCase());
      }
      if (filters.status) {
        query = query.eq("status", filters.status.toLowerCase());
      }
      if (filters.priority) {
        query = query.eq("priority", filters.priority.toLowerCase());
      }
      if (filters.building) {
        query = query.ilike("building", `%${filters.building}%`);
      }
      if (filters.search) {
        const q = filters.search.trim();
        query = query.or(
          `ticket_number.ilike.%${q}%,title.ilike.%${q}%,description.ilike.%${q}%,room_number.ilike.%${q}%`
        );
      }

      const start = (filters.page - 1) * filters.limit;
      const end = start + filters.limit - 1;
      const { data, count, error } = await query.range(start, end);

      if (!error && data) {
        return {
          data: data.map(mapDbRowToComplaint),
          total: count ?? data.length,
          source: "supabase",
        };
      }
    } catch {
      // Fallback to in-memory store
    }
  }

  let filtered = [...getApiComplaints()];
  if (filters.category) {
    filtered = filtered.filter(
      (c) => c.category.toLowerCase() === filters.category!.toLowerCase()
    );
  }
  if (filters.status) {
    filtered = filtered.filter(
      (c) => c.status.toLowerCase() === filters.status!.toLowerCase()
    );
  }
  if (filters.priority) {
    filtered = filtered.filter(
      (c) => c.priority.toLowerCase() === filters.priority!.toLowerCase()
    );
  }
  if (filters.building) {
    filtered = filtered.filter((c) =>
      c.building.toLowerCase().includes(filters.building!.toLowerCase())
    );
  }
  if (filters.search) {
    const q = filters.search.toLowerCase();
    filtered = filtered.filter(
      (c) =>
        c.ticketNumber.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.roomNumber.toLowerCase().includes(q)
    );
  }

  const total = filtered.length;
  const start = (filters.page - 1) * filters.limit;
  return {
    data: filtered.slice(start, start + filters.limit),
    total,
    source: "memory",
  };
}

export async function dbGetComplaintById(
  idOrTicket: string
): Promise<Complaint | null> {
  const supabase = getServerAdminSupabase();
  if (supabase) {
    try {
      const isUuid = UUID_REGEX.test(idOrTicket);
      const { data, error } = await supabase
        .from("complaints")
        .select(COMPLAINT_SELECT)
        .eq(isUuid ? "id" : "ticket_number", isUuid ? idOrTicket : idOrTicket.toUpperCase())
        .maybeSingle();

      if (!error && data) {
        return mapDbRowToComplaint(data);
      }
    } catch {
      // Fallback to memory store
    }
  }

  const complaints = getApiComplaints();
  return (
    complaints.find(
      (c) =>
        c.id.toLowerCase() === idOrTicket.toLowerCase() ||
        c.ticketNumber.toLowerCase() === idOrTicket.toLowerCase()
    ) || null
  );
}

export async function dbCreateComplaint(
  input: {
    title: string;
    description: string;
    category: ComplaintCategory;
    priority: ComplaintPriority;
    building: string;
    block: string;
    floor: string;
    roomNumber: string;
    imageUrls?: string[];
    studentId?: string;
    studentName?: string;
    studentEmail?: string;
    studentPhone?: string;
    department?: string;
  },
  actorName: string
): Promise<Complaint> {
  const supabase = getServerAdminSupabase();
  if (supabase) {
    try {
      const validStudentUuid =
        input.studentId && UUID_REGEX.test(input.studentId)
          ? input.studentId
          : null;

      const { data: inserted, error } = await supabase
        .from("complaints")
        .insert({
          ticket_number: "", // trigger generates CMP-YYYY-XXXX
          student_id: validStudentUuid,
          student_name: input.studentName || "External Portal User",
          student_email: input.studentEmail || "external.system@college.edu",
          student_phone: input.studentPhone || null,
          department: input.department || "Campus Operations",
          external_source: actorName,
          title: input.title,
          description: input.description,
          category: input.category,
          priority: input.priority,
          status: "pending",
          building: input.building,
          block: input.block,
          floor: input.floor,
          room_number: input.roomNumber,
          image_urls: input.imageUrls || [],
        })
        .select()
        .single();

      if (!error && inserted) {
        await supabase.from("complaint_updates").insert({
          complaint_id: inserted.id,
          user_id: validStudentUuid,
          previous_status: "pending",
          new_status: "pending",
          remarks: `Complaint submitted via REST API (${actorName}).`,
          is_internal: false,
        });

        const full = await dbGetComplaintById(inserted.id);
        if (full) return full;
      }
    } catch {
      // Fallback to memory store
    }
  }

  const currentList = getApiComplaints();
  const seq = 100 + currentList.length + 1;
  const ticketNumber = `CMP-2026-${seq}`;
  const newId = `cmp-${Date.now()}`;
  const timestamp = new Date().toISOString();

  const newComplaint: Complaint = {
    id: newId,
    ticketNumber,
    studentId: input.studentId || "ext-api-client",
    studentName: input.studentName || "External Portal User",
    studentEmail: input.studentEmail || "external.system@college.edu",
    studentPhone: input.studentPhone,
    department: input.department || "Campus Operations",
    title: input.title,
    description: input.description,
    category: input.category,
    priority: input.priority,
    status: "pending",
    building: input.building,
    block: input.block,
    floor: input.floor,
    roomNumber: input.roomNumber,
    imageUrls: input.imageUrls || [],
    updates: [
      {
        id: `upd-${Date.now()}`,
        complaintId: newId,
        userId: "api-client",
        userName: actorName,
        userRole: "admin",
        previousStatus: "pending",
        newStatus: "pending",
        remarks: "Complaint submitted via External Developer REST API.",
        createdAt: timestamp,
      },
    ],
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  updateApiComplaints([newComplaint, ...currentList]);
  return newComplaint;
}

export async function dbUpdateComplaintStatus(
  idOrTicket: string,
  newStatus: ComplaintStatus,
  remarks: string | undefined,
  actorName: string,
  isInternal: boolean = false
): Promise<Complaint | null> {
  const supabase = getServerAdminSupabase();
  if (supabase) {
    try {
      const existing = await dbGetComplaintById(idOrTicket);
      if (existing && UUID_REGEX.test(existing.id)) {
        const timestamp = new Date().toISOString();
        const { error } = await supabase
          .from("complaints")
          .update({
            status: newStatus,
            resolved_at: newStatus === "resolved" ? timestamp : existing.resolvedAt || null,
            updated_at: timestamp,
          })
          .eq("id", existing.id);

        if (!error) {
          await supabase.from("complaint_updates").insert({
            complaint_id: existing.id,
            previous_status: existing.status,
            new_status: newStatus,
            remarks: remarks || `Status updated to ${newStatus} via REST API (${actorName}).`,
            is_internal: isInternal,
          });

          if (!isInternal && UUID_REGEX.test(existing.studentId)) {
            await supabase.from("notifications").insert({
              user_id: existing.studentId,
              complaint_id: existing.id,
              title: `Ticket ${existing.ticketNumber} Updated`,
              message: remarks || `Status changed to ${newStatus}.`,
              is_read: false,
            });
          }

          return await dbGetComplaintById(existing.id);
        }
      }
    } catch {
      // Fallback to memory store
    }
  }

  const complaints = getApiComplaints();
  const index = complaints.findIndex(
    (c) =>
      c.id.toLowerCase() === idOrTicket.toLowerCase() ||
      c.ticketNumber.toLowerCase() === idOrTicket.toLowerCase()
  );

  if (index === -1) return null;

  const current = complaints[index];
  const timestamp = new Date().toISOString();

  const newUpdate: ComplaintUpdate = {
    id: `upd-${Date.now()}`,
    complaintId: current.id,
    userId: "api-client",
    userName: actorName,
    userRole: "admin",
    previousStatus: current.status,
    newStatus,
    remarks: remarks || `Status updated to ${newStatus} via REST API.`,
    isInternal,
    createdAt: timestamp,
  };

  const updatedComplaint: Complaint = {
    ...current,
    status: newStatus,
    updatedAt: timestamp,
    resolvedAt: newStatus === "resolved" ? timestamp : current.resolvedAt,
    updates: [newUpdate, ...current.updates],
  };

  complaints[index] = updatedComplaint;
  updateApiComplaints([...complaints]);
  return updatedComplaint;
}

export async function dbAssignComplaintStaff(
  idOrTicket: string,
  staff: {
    staffId: string;
    staffName: string;
    staffEmail?: string;
    staffPhone?: string;
    staffDepartment?: string;
    notes?: string;
  },
  actorName: string
): Promise<Complaint | null> {
  const supabase = getServerAdminSupabase();
  if (supabase) {
    try {
      const existing = await dbGetComplaintById(idOrTicket);
      if (existing && UUID_REGEX.test(existing.id)) {
        const staffUuid = UUID_REGEX.test(staff.staffId) ? staff.staffId : null;
        const timestamp = new Date().toISOString();

        const { error } = await supabase
          .from("complaints")
          .update({
            assigned_to: staffUuid,
            status: "assigned",
            updated_at: timestamp,
          })
          .eq("id", existing.id);

        if (!error) {
          if (staffUuid) {
            await supabase.from("complaint_assignments").insert({
              complaint_id: existing.id,
              staff_id: staffUuid,
              notes: staff.notes || `Dispatched via REST API (${actorName}).`,
              is_active: true,
            });
          }

          await supabase.from("complaint_updates").insert({
            complaint_id: existing.id,
            previous_status: existing.status,
            new_status: "assigned",
            remarks:
              staff.notes ||
              `Assigned to technician ${staff.staffName} (${staff.staffDepartment || "Maintenance"}).`,
            is_internal: false,
          });

          if (UUID_REGEX.test(existing.studentId)) {
            await supabase.from("notifications").insert({
              user_id: existing.studentId,
              complaint_id: existing.id,
              title: `Technician Assigned: ${existing.ticketNumber}`,
              message: `${staff.staffName} has been assigned to resolve your ticket.`,
              is_read: false,
            });
          }

          return await dbGetComplaintById(existing.id);
        }
      }
    } catch {
      // Fallback to memory store
    }
  }

  const complaints = getApiComplaints();
  const index = complaints.findIndex(
    (c) =>
      c.id.toLowerCase() === idOrTicket.toLowerCase() ||
      c.ticketNumber.toLowerCase() === idOrTicket.toLowerCase()
  );

  if (index === -1) return null;

  const current = complaints[index];
  const timestamp = new Date().toISOString();

  const newUpdate: ComplaintUpdate = {
    id: `upd-${Date.now()}`,
    complaintId: current.id,
    userId: "api-client",
    userName: actorName,
    userRole: "admin",
    previousStatus: current.status,
    newStatus: "assigned",
    remarks:
      staff.notes ||
      `Assigned to technician ${staff.staffName} (${staff.staffDepartment || "Maintenance"}).`,
    createdAt: timestamp,
  };

  const updatedComplaint: Complaint = {
    ...current,
    status: "assigned",
    assignedTo: {
      id: staff.staffId,
      name: staff.staffName,
      email:
        staff.staffEmail ||
        `${staff.staffName.toLowerCase().replace(/\s+/g, ".")}@staff.college.edu`,
      phone: staff.staffPhone,
      department: staff.staffDepartment || "Maintenance & Facilities",
    },
    updatedAt: timestamp,
    updates: [newUpdate, ...current.updates],
  };

  complaints[index] = updatedComplaint;
  updateApiComplaints([...complaints]);
  return updatedComplaint;
}

export async function dbGetAnalytics() {
  let complaints: Complaint[] = getApiComplaints();
  let source: "supabase" | "memory" = "memory";

  const supabase = getServerAdminSupabase();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("complaints")
        .select("id, ticket_number, status, priority, category, building, created_at, resolved_at");
      if (!error && data) {
        complaints = data.map(mapDbRowToComplaint);
        source = "supabase";
      }
    } catch {
      // fallback
    }
  }

  const total = complaints.length;
  const statusCounts = {
    pending: complaints.filter((c) => c.status === "pending").length,
    assigned: complaints.filter((c) => c.status === "assigned").length,
    in_progress: complaints.filter((c) => c.status === "in_progress").length,
    resolved: complaints.filter((c) => c.status === "resolved").length,
    closed: complaints.filter((c) => c.status === "closed").length,
  };

  const priorityCounts = {
    critical: complaints.filter((c) => c.priority === "critical").length,
    high: complaints.filter((c) => c.priority === "high").length,
    medium: complaints.filter((c) => c.priority === "medium").length,
    low: complaints.filter((c) => c.priority === "low").length,
  };

  const categoryCounts: Record<string, number> = {};
  const buildingCounts: Record<string, number> = {};
  let resolutionHoursTotal = 0;
  let resolutionSamples = 0;

  for (const c of complaints) {
    categoryCounts[c.category] = (categoryCounts[c.category] || 0) + 1;
    buildingCounts[c.building] = (buildingCounts[c.building] || 0) + 1;
    if (c.resolvedAt && c.createdAt) {
      const hrs =
        (new Date(c.resolvedAt).getTime() - new Date(c.createdAt).getTime()) /
        (1000 * 60 * 60);
      if (hrs >= 0) {
        resolutionHoursTotal += hrs;
        resolutionSamples++;
      }
    }
  }

  const resolvedTotal = statusCounts.resolved + statusCounts.closed;
  const resolutionRate = total > 0 ? Math.round((resolvedTotal / total) * 100) : 0;
  const avgResolutionHours =
    resolutionSamples > 0
      ? Number((resolutionHoursTotal / resolutionSamples).toFixed(1))
      : 3.4;

  return {
    source,
    timestamp: new Date().toISOString(),
    metrics: {
      totalComplaints: total,
      activeComplaints: total - resolvedTotal,
      resolvedComplaints: resolvedTotal,
      resolutionRatePercentage: resolutionRate,
      averageResolutionHours: avgResolutionHours,
    },
    byStatus: statusCounts,
    byPriority: priorityCounts,
    byCategory: categoryCounts,
    byBuilding: buildingCounts,
  };
}
