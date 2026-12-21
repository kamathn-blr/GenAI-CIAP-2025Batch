export type UserRole = "student" | "staff" | "admin";

export type ComplaintCategory =
  | "electrical"
  | "plumbing"
  | "furniture"
  | "cleaning"
  | "internet"
  | "classroom_equipment"
  | "other";

export type ComplaintPriority = "low" | "medium" | "high" | "critical";

export type ComplaintStatus =
  | "pending"
  | "assigned"
  | "in_progress"
  | "resolved"
  | "closed";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  phone?: string;
  studentId?: string;
  employeeId?: string;
  avatar?: string;
  isActive?: boolean;
  createdAt: string;
}

export interface ComplaintUpdate {
  id: string;
  complaintId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  previousStatus: ComplaintStatus;
  newStatus: ComplaintStatus;
  remarks: string;
  isInternal?: boolean;
  createdAt: string;
}

export interface ComplaintAiAnalysis {
  suggestedCategory: ComplaintCategory;
  suggestedPriority: ComplaintPriority;
  confidence: number;
  summary: string;
  urgencyReason: string;
  recommendedActions: string[];
}

export interface Complaint {
  id: string;
  ticketNumber: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentPhone?: string;
  department: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  building: string;
  block: string;
  floor: string;
  roomNumber: string;
  imageUrls: string[];
  assignedTo?: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    department?: string;
  };
  aiAnalysis?: ComplaintAiAnalysis;
  updates: ComplaintUpdate[];
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export interface AppNotification {
  id: string;
  userId: string; // target userId or role ('all' | 'student' | 'staff' | 'admin' | user id)
  targetRole?: UserRole;
  complaintId: string;
  ticketNumber: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardStats {
  totalComplaints: number;
  pendingComplaints: number;
  inProgressComplaints: number;
  resolvedComplaints: number;
  criticalComplaints: number;
  avgResolutionHours: number;
}
