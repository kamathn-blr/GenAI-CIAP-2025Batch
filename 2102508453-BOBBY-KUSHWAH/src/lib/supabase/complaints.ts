import { createClient } from "./client";
import {
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintAiAnalysis,
} from "@/types";

export interface CreateComplaintInput {
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  building: string;
  block: string;
  floor: string;
  roomNumber: string;
  imageUrls?: string[];
  aiSuggestedCategory?: string;
  aiSuggestedPriority?: string;
  aiSummary?: string;
  aiSuggestedActions?: string[];
}

/**
 * Creates a new complaint in Supabase database.
 */
export async function createComplaintInDb(input: CreateComplaintInput) {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const studentId = user?.id;
  if (!studentId) {
    throw new Error("User must be signed in to insert complaint into Supabase.");
  }

  const { data: complaint, error } = await supabase
    .from("complaints")
    .insert({
      ticket_number: "", // trigger auto-generates CMP-YYYY-XXXX
      student_id: studentId,
      student_name: user.user_metadata?.full_name || user.email,
      student_email: user.email,
      student_phone: user.user_metadata?.phone || null,
      department: user.user_metadata?.department || "General",
      title: input.title,
      description: input.description,
      category: input.category,
      priority: input.priority,
      status: "pending" as ComplaintStatus,
      building: input.building,
      block: input.block,
      floor: input.floor,
      room_number: input.roomNumber,
      image_urls: input.imageUrls || [],
      ai_suggested_category: input.aiSuggestedCategory,
      ai_suggested_priority: input.aiSuggestedPriority,
      ai_summary: input.aiSummary,
      ai_suggested_actions: input.aiSuggestedActions || [],
    })
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  await supabase.from("complaint_updates").insert({
    complaint_id: complaint.id,
    user_id: studentId,
    previous_status: "pending",
    new_status: "pending",
    remarks: "Complaint submitted via student portal.",
    is_internal: false,
  });

  return complaint;
}

/**
 * Fetches complaints respecting Supabase RLS policies.
 */
export async function fetchComplaintsFromDb() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("complaints")
    .select(`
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
    `)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }
  return data;
}

/**
 * Updates complaint status, appends audit entry, and creates student notification.
 */
export async function updateComplaintStatusInDb(
  complaintId: string,
  newStatus: ComplaintStatus,
  remarks: string,
  isInternal: boolean = false
) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: current } = await supabase
    .from("complaints")
    .select("status, student_id, ticket_number")
    .eq("id", complaintId)
    .single();

  const previousStatus = current?.status || "pending";

  const { error: updateError } = await supabase
    .from("complaints")
    .update({
      status: newStatus,
      resolved_at: newStatus === "resolved" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", complaintId);

  if (updateError) {
    throw new Error(updateError.message);
  }

  await supabase.from("complaint_updates").insert({
    complaint_id: complaintId,
    user_id: user?.id,
    previous_status: previousStatus,
    new_status: newStatus,
    remarks: remarks || `Status changed to ${newStatus}.`,
    is_internal: isInternal,
  });

  if (!isInternal && current?.student_id) {
    await supabase.from("notifications").insert({
      user_id: current.student_id,
      complaint_id: complaintId,
      title: `Ticket ${current.ticket_number} Updated`,
      message: `Your maintenance ticket status has been changed to ${newStatus}.`,
      is_read: false,
    });
  }
}

/**
 * Assigns maintenance staff to a complaint and notifies student & staff.
 */
export async function assignStaffInDb(
  complaintId: string,
  staffId: string,
  notes?: string
) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: current } = await supabase
    .from("complaints")
    .select("status, student_id, ticket_number, title")
    .eq("id", complaintId)
    .single();

  const { error } = await supabase
    .from("complaints")
    .update({
      assigned_to: staffId,
      status: "assigned" as ComplaintStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", complaintId);

  if (error) {
    throw new Error(error.message);
  }

  await supabase.from("complaint_assignments").insert({
    complaint_id: complaintId,
    staff_id: staffId,
    assigned_by: user?.id,
    notes: notes || "Assigned via administrative dispatch board.",
    is_active: true,
  });

  await supabase.from("complaint_updates").insert({
    complaint_id: complaintId,
    user_id: user?.id,
    previous_status: current?.status || "pending",
    new_status: "assigned",
    remarks: notes || "Dispatched to maintenance technician.",
    is_internal: false,
  });

  if (current?.student_id) {
    await supabase.from("notifications").insert({
      user_id: current.student_id,
      complaint_id: complaintId,
      title: `Technician Assigned: ${current.ticket_number}`,
      message: `A maintenance technician has been dispatched to your ticket.`,
      is_read: false,
    });
  }

  await supabase.from("notifications").insert({
    user_id: staffId,
    complaint_id: complaintId,
    title: `New Work Order: ${current?.ticket_number || ""}`,
    message: current?.title || "You have been assigned a new maintenance complaint.",
    is_read: false,
  });
}

export async function updatePriorityInDb(
  complaintId: string,
  priority: ComplaintPriority
) {
  const supabase = createClient();
  const { error } = await supabase
    .from("complaints")
    .update({ priority, updated_at: new Date().toISOString() })
    .eq("id", complaintId);
  if (error) throw new Error(error.message);
}

export async function updateCategoryInDb(
  complaintId: string,
  category: ComplaintCategory
) {
  const supabase = createClient();
  const { error } = await supabase
    .from("complaints")
    .update({ category, updated_at: new Date().toISOString() })
    .eq("id", complaintId);
  if (error) throw new Error(error.message);
}

export async function saveAiAnalysisInDb(
  complaintId: string,
  analysis: ComplaintAiAnalysis
) {
  const supabase = createClient();
  const { error } = await supabase
    .from("complaints")
    .update({
      ai_suggested_category: analysis.suggestedCategory,
      ai_suggested_priority: analysis.suggestedPriority,
      ai_summary: analysis.summary,
      ai_suggested_actions: analysis.recommendedActions,
      updated_at: new Date().toISOString(),
    })
    .eq("id", complaintId);
  if (error) throw new Error(error.message);
}

export async function fetchNotificationsFromDb() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select(`
      *,
      complaint:complaint_id (ticket_number)
    `)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  return data;
}

export async function markNotificationReadInDb(notificationId: string) {
  const supabase = createClient();
  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", notificationId);
}

export async function markAllNotificationsReadInDb() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("user_id", user.id)
    .eq("is_read", false);
}

export async function fetchProfilesFromDb() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function toggleProfileActiveInDb(userId: string, isActive: boolean) {
  const supabase = createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) throw new Error(error.message);
}
