"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import {
  Complaint,
  ComplaintAiAnalysis,
  UserProfile,
  UserRole,
  ComplaintStatus,
  ComplaintPriority,
  ComplaintCategory,
  ComplaintUpdate,
  AppNotification,
} from "@/types";
import { createClient } from "@/lib/supabase/client";
import {
  createComplaintInDb,
  updateComplaintStatusInDb,
  assignStaffInDb,
  fetchComplaintsFromDb,
  updatePriorityInDb,
  updateCategoryInDb,
  saveAiAnalysisInDb,
  fetchNotificationsFromDb,
  markNotificationReadInDb,
  markAllNotificationsReadInDb,
  fetchProfilesFromDb,
  toggleProfileActiveInDb,
} from "@/lib/supabase/complaints";

interface AppContextType {
  currentUser: UserProfile;
  currentRole: UserRole;
  isSupabaseAuthenticated: boolean;
  isAuthLoading: boolean;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
  users: UserProfile[];
  toggleUserStatus: (userId: string) => void;
  complaints: Complaint[];
  addComplaint: (newComplaint: {
    title: string;
    description: string;
    category: ComplaintCategory;
    priority: ComplaintPriority;
    building: string;
    block: string;
    floor: string;
    roomNumber: string;
    imageUrls?: string[];
    aiAnalysis?: ComplaintAiAnalysis;
  }) => Promise<string>;
  updateComplaintStatus: (
    id: string,
    newStatus: ComplaintStatus,
    remarks: string,
    isInternal?: boolean
  ) => void;
  assignComplaint: (id: string, staffId: string, notes?: string) => void;
  updatePriority: (id: string, newPriority: ComplaintPriority) => void;
  updateCategory: (id: string, newCategory: ComplaintCategory) => void;
  setComplaintAiAnalysis: (id: string, analysis: ComplaintAiAnalysis) => void;
  getComplaintById: (id: string) => Complaint | undefined;
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
}

const GUEST_USER: UserProfile = {
  id: "",
  name: "",
  email: "",
  role: "student",
  department: "",
  isActive: false,
  createdAt: "",
};

const ADMIN_EMAIL = "ujwalm.guttedar@intellipaat.com";
const STAFF_EMAIL = "navaneeth.kamath@intellipaat.com";

const AppContext = createContext<AppContextType | undefined>(undefined);

async function syncWithServerApi(payload: {
  action: "create" | "assign" | "status_update" | "priority_update";
  complaint: Complaint;
}) {
  try {
    await fetch("/api/internal/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // non-blocking webhook sync
  }
}

function mapDbComplaintRow(row: any): Complaint {
  return {
    id: row.id,
    ticketNumber: row.ticket_number,
    studentId: row.student_id,
    studentName: row.student?.full_name || row.student_name || "Registered Student",
    studentEmail: row.student?.email || row.student_email || "",
    studentPhone: row.student?.phone || row.student_phone,
    department: row.student?.department || row.department || "IST-2025",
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
          urgencyReason: "Analyzed via Google Gemini AI",
          recommendedActions: row.ai_suggested_actions || [],
        }
      : undefined,
    updates: (row.updates || []).map((u: any) => ({
      id: u.id,
      complaintId: row.id,
      userId: u.user_id || "",
      userName: u.updater?.full_name || "CampusFix System",
      userRole: u.updater?.role || "staff",
      previousStatus: u.previous_status,
      newStatus: u.new_status,
      remarks: u.remarks,
      isInternal: u.is_internal,
      createdAt: u.created_at,
    })),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: row.resolved_at,
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [authUser, setAuthUser] = useState<UserProfile | null>(null);
  const [isSupabaseAuthenticated, setIsSupabaseAuthenticated] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const clearClientSessionState = useCallback(() => {
    setAuthUser(null);
    setIsSupabaseAuthenticated(false);
    setUsers([]);
    setComplaints([]);
    setNotifications([]);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!url || url.includes("your-project")) {
        clearClientSessionState();
        setIsAuthLoading(false);
        return;
      }

      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || !user.email) {
        clearClientSessionState();
        setIsAuthLoading(false);
        return;
      }

      // Fetch verified profile row from Supabase (enforces allowlist & canonical full_name)
      const { data: ownProfile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (!ownProfile || ownProfile.is_active === false) {
        await supabase.auth.signOut();
        clearClientSessionState();
        setIsAuthLoading(false);
        return;
      }

      const emailLower = ownProfile.email.trim().toLowerCase();
      const role = ownProfile.role as UserRole;

      const allowlisted =
        (role === "admin" && emailLower === ADMIN_EMAIL) ||
        (role === "staff" && emailLower === STAFF_EMAIL) ||
        (role === "student" && Boolean(ownProfile.student_id));

      if (!allowlisted) {
        await supabase.auth.signOut();
        clearClientSessionState();
        setIsAuthLoading(false);
        return;
      }

      const resolvedUser: UserProfile = {
        id: ownProfile.id,
        name: ownProfile.full_name,
        email: ownProfile.email,
        role,
        department: ownProfile.department || "IST-2025",
        phone: ownProfile.phone,
        studentId: ownProfile.student_id,
        employeeId: ownProfile.employee_id,
        isActive: ownProfile.is_active !== false,
        createdAt: ownProfile.created_at,
      };

      setAuthUser(resolvedUser);
      setIsSupabaseAuthenticated(true);

      const [dbComplaints, dbProfiles, dbNotifs] = await Promise.all([
        fetchComplaintsFromDb().catch(() => []),
        fetchProfilesFromDb().catch(() => []),
        fetchNotificationsFromDb().catch(() => []),
      ]);

      setComplaints((dbComplaints || []).map(mapDbComplaintRow));
      setUsers(
        (dbProfiles || []).map((p: any) => ({
          id: p.id,
          name: p.full_name,
          email: p.email,
          role: p.role,
          department: p.department || "IST-2025",
          phone: p.phone,
          studentId: p.student_id,
          employeeId: p.employee_id,
          isActive: p.is_active !== false,
          createdAt: p.created_at,
        }))
      );
      setNotifications(
        (dbNotifs || []).map((n: any) => ({
          id: n.id,
          userId: n.user_id,
          targetRole: role,
          complaintId: n.complaint_id,
          ticketNumber: n.complaint?.ticket_number || "",
          title: n.title,
          message: n.message,
          isRead: n.is_read,
          createdAt: n.created_at,
        }))
      );
    } catch {
      clearClientSessionState();
    } finally {
      setIsAuthLoading(false);
    }
  }, [clearClientSessionState]);

  useEffect(() => {
    // Purge legacy demo storage keys so mock users/complaints never persist
    try {
      localStorage.removeItem("demo_role");
      localStorage.removeItem("demo_users");
      localStorage.removeItem("demo_complaints");
      localStorage.removeItem("demo_notifications");
    } catch {
      // ignore
    }

    refreshSession();

    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        clearClientSessionState();
        setIsAuthLoading(false);
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
        refreshSession();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [refreshSession, clearClientSessionState]);

  const signOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // ignore
    } finally {
      clearClientSessionState();
    }
  };

  const currentUser = authUser || GUEST_USER;
  const currentRole: UserRole = currentUser.role || "student";

  const toggleUserStatus = (userId: string) => {
    if (currentRole !== "admin") return;
    const target = users.find((u) => u.id === userId);
    if (!target || target.email.toLowerCase() === ADMIN_EMAIL) return;
    const nextActive = target.isActive === false;

    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, isActive: nextActive } : u))
    );
    toggleProfileActiveInDb(userId, nextActive).catch(() => {});
  };

  const addComplaint = async (data: {
    title: string;
    description: string;
    category: ComplaintCategory;
    priority: ComplaintPriority;
    building: string;
    block: string;
    floor: string;
    roomNumber: string;
    imageUrls?: string[];
    aiAnalysis?: ComplaintAiAnalysis;
  }): Promise<string> => {
    if (!isSupabaseAuthenticated || !authUser) {
      throw new Error("You must sign in with an authorized account to submit a complaint.");
    }

    const row = await createComplaintInDb({
      ...data,
      aiSuggestedCategory: data.aiAnalysis?.suggestedCategory,
      aiSuggestedPriority: data.aiAnalysis?.suggestedPriority,
      aiSummary: data.aiAnalysis?.summary,
      aiSuggestedActions: data.aiAnalysis?.recommendedActions,
    });

    const now = row.created_at || new Date().toISOString();
    const mapped: Complaint = {
      id: row.id,
      ticketNumber: row.ticket_number,
      studentId: authUser.id,
      studentName: authUser.name,
      studentEmail: authUser.email,
      studentPhone: authUser.phone,
      department: authUser.department,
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
      aiAnalysis: data.aiAnalysis,
      updates: [
        {
          id: `upd-${Date.now()}`,
          complaintId: row.id,
          userId: authUser.id,
          userName: authUser.name,
          userRole: authUser.role,
          previousStatus: "pending",
          newStatus: "pending",
          remarks: "Complaint submitted via student portal.",
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: row.updated_at || now,
    };

    setComplaints((prev) => [mapped, ...prev]);
    syncWithServerApi({ action: "create", complaint: mapped });

    return mapped.ticketNumber;
  };

  const updateComplaintStatus = (
    id: string,
    newStatus: ComplaintStatus,
    remarks: string,
    isInternal: boolean = false
  ) => {
    if (!isSupabaseAuthenticated || !authUser) return;
    let targetComplaint: Complaint | undefined;
    const now = new Date().toISOString();

    setComplaints((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const newUpdate: ComplaintUpdate = {
          id: `upd-${Date.now()}`,
          complaintId: id,
          userId: authUser.id,
          userName: authUser.name,
          userRole: authUser.role,
          previousStatus: c.status,
          newStatus,
          remarks: remarks || `Status transitioned to ${newStatus}.`,
          isInternal,
          createdAt: now,
        };
        targetComplaint = {
          ...c,
          status: newStatus,
          updatedAt: now,
          resolvedAt: newStatus === "resolved" ? now : c.resolvedAt,
          updates: [newUpdate, ...c.updates],
        };
        return targetComplaint;
      })
    );

    updateComplaintStatusInDb(id, newStatus, remarks, isInternal)
      .then(() => {
        if (targetComplaint) {
          syncWithServerApi({ action: "status_update", complaint: targetComplaint });
        }
      })
      .catch(() => {});
  };

  const assignComplaint = (id: string, staffId: string, notes?: string) => {
    if (!isSupabaseAuthenticated || !authUser || authUser.role !== "admin") return;
    const staff = users.find((u) => u.id === staffId && u.role === "staff");
    if (!staff) return;

    let targetComplaint: Complaint | undefined;
    const now = new Date().toISOString();

    setComplaints((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const newUpdate: ComplaintUpdate = {
          id: `upd-${Date.now()}`,
          complaintId: id,
          userId: authUser.id,
          userName: authUser.name,
          userRole: authUser.role,
          previousStatus: c.status,
          newStatus: "assigned",
          remarks:
            notes ||
            `Assigned to technician ${staff.name} (${staff.department}).`,
          createdAt: now,
        };
        targetComplaint = {
          ...c,
          status: "assigned",
          assignedTo: {
            id: staff.id,
            name: staff.name,
            email: staff.email,
            phone: staff.phone,
            department: staff.department,
          },
          updatedAt: now,
          updates: [newUpdate, ...c.updates],
        };
        return targetComplaint;
      })
    );

    assignStaffInDb(id, staffId, notes)
      .then(() => {
        if (targetComplaint) {
          syncWithServerApi({ action: "assign", complaint: targetComplaint });
        }
      })
      .catch(() => {});
  };

  const updatePriority = (id: string, newPriority: ComplaintPriority) => {
    if (!isSupabaseAuthenticated || authUser?.role !== "admin") return;
    let targetComplaint: Complaint | undefined;
    setComplaints((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        targetComplaint = {
          ...c,
          priority: newPriority,
          updatedAt: new Date().toISOString(),
        };
        return targetComplaint;
      })
    );
    updatePriorityInDb(id, newPriority)
      .then(() => {
        if (targetComplaint) {
          syncWithServerApi({ action: "priority_update", complaint: targetComplaint });
        }
      })
      .catch(() => {});
  };

  const updateCategory = (id: string, newCategory: ComplaintCategory) => {
    if (!isSupabaseAuthenticated || authUser?.role !== "admin") return;
    let targetComplaint: Complaint | undefined;
    setComplaints((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        targetComplaint = {
          ...c,
          category: newCategory,
          updatedAt: new Date().toISOString(),
        };
        return targetComplaint;
      })
    );
    updateCategoryInDb(id, newCategory)
      .then(() => {
        if (targetComplaint) {
          syncWithServerApi({ action: "priority_update", complaint: targetComplaint });
        }
      })
      .catch(() => {});
  };

  const setComplaintAiAnalysis = (id: string, analysis: ComplaintAiAnalysis) => {
    if (!isSupabaseAuthenticated) return;
    let targetComplaint: Complaint | undefined;
    setComplaints((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        targetComplaint = {
          ...c,
          aiAnalysis: analysis,
          updatedAt: new Date().toISOString(),
        };
        return targetComplaint;
      })
    );
    saveAiAnalysisInDb(id, analysis)
      .then(() => {
        if (targetComplaint) {
          syncWithServerApi({ action: "priority_update", complaint: targetComplaint });
        }
      })
      .catch(() => {});
  };

  const getComplaintById = (id: string) => {
    return complaints.find((c) => c.id === id || c.ticketNumber === id);
  };

  const roleNotifications = notifications.filter(
    (n) => !authUser || n.userId === authUser.id
  );

  const unreadNotificationsCount = roleNotifications.filter((n) => !n.isRead).length;

  const markNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    if (isSupabaseAuthenticated) {
      markNotificationReadInDb(id).catch(() => {});
    }
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    if (isSupabaseAuthenticated) {
      markAllNotificationsReadInDb().catch(() => {});
    }
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        currentRole,
        isSupabaseAuthenticated,
        isAuthLoading,
        refreshSession,
        signOut,
        users,
        toggleUserStatus,
        complaints,
        addComplaint,
        updateComplaintStatus,
        assignComplaint,
        updatePriority,
        updateCategory,
        setComplaintAiAnalysis,
        getComplaintById,
        notifications: roleNotifications,
        unreadNotificationsCount,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
}
