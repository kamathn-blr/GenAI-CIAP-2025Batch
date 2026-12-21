import { z } from "zod";

export const ComplaintCategoryEnum = z.enum([
  "electrical",
  "plumbing",
  "furniture",
  "cleaning",
  "internet",
  "classroom_equipment",
  "other",
]);

export const ComplaintPriorityEnum = z.enum([
  "low",
  "medium",
  "high",
  "critical",
]);

export const ComplaintStatusEnum = z.enum([
  "pending",
  "assigned",
  "in_progress",
  "resolved",
  "closed",
]);

export const CreateComplaintSchema = z.object({
  title: z
    .string({ error: "Field 'title' is required." })
    .trim()
    .min(5, "Field 'title' must have at least 5 characters.")
    .max(200, "Field 'title' cannot exceed 200 characters."),
  description: z
    .string({ error: "Field 'description' is required." })
    .trim()
    .min(10, "Field 'description' must have at least 10 characters.")
    .max(3000, "Field 'description' cannot exceed 3000 characters."),
  category: z.string().optional(),
  priority: z.string().optional(),
  building: z
    .string({ error: "Field 'building' is required." })
    .trim()
    .min(2, "Field 'building' is required."),
  block: z.string().trim().optional().default("Block C"),
  floor: z.string().trim().optional().default("Floor 1"),
  roomNumber: z
    .string({ error: "Field 'roomNumber' is required." })
    .trim()
    .min(1, "Field 'roomNumber' is required."),
  imageUrls: z.array(z.string().url()).optional().default([]),
  studentId: z.string().optional(),
  studentName: z.string().optional(),
  studentEmail: z.string().email().optional(),
  studentPhone: z.string().optional(),
  department: z.string().optional(),
});

export const UpdateStatusSchema = z.object({
  status: z.enum(["pending", "assigned", "in_progress", "resolved", "closed"], {
    message:
      "Invalid status. Allowed values: pending, assigned, in_progress, resolved, closed.",
  }),
  remarks: z.string().trim().optional(),
  isInternal: z.boolean().optional().default(false),
});

export const AssignStaffSchema = z.object({
  staffId: z.string().trim().min(1, "Field 'staffId' is required."),
  staffName: z.string().trim().min(2, "Field 'staffName' is required."),
  staffEmail: z.string().email().optional(),
  staffPhone: z.string().optional(),
  staffDepartment: z.string().optional(),
  notes: z.string().trim().optional(),
});

export const AiAnalyzeSchema = z.object({
  description: z
    .string({ error: "Field 'description' is required." })
    .trim()
    .min(3, "Field 'description' must have at least 3 characters.")
    .max(4000, "Field 'description' cannot exceed 4000 characters."),
  location: z.string().trim().optional(),
});

export const CreateApiKeySchema = z.object({
  name: z
    .string({ error: "Key 'name' is required." })
    .trim()
    .min(3, "API Key name must be at least 3 characters.")
    .max(80, "API Key name cannot exceed 80 characters."),
});

export const WebhookSubscribeSchema = z.object({
  url: z.string({ error: "Field 'url' is required." }).url("Must be a valid URL."),
  eventTypes: z
    .array(
      z.enum([
        "complaint.submitted",
        "complaint.assigned",
        "complaint.status_updated",
        "complaint.resolved",
      ])
    )
    .optional(),
  secret: z.string().min(8).optional(),
});

export const RegisterStudentSchema = z.object({
  usn: z
    .string({ error: "USN is required." })
    .trim()
    .min(5, "Valid USN is required.")
    .max(25, "Invalid USN length."),
  phone: z
    .string({ error: "Phone number is required." })
    .trim()
    .min(7, "Enter a valid phone number.")
    .max(20, "Phone number is too long."),
  email: z
    .string({ error: "Email address is required." })
    .trim()
    .email("Enter a valid email address."),
  password: z
    .string({ error: "Password is required." })
    .min(6, "Password must be at least 6 characters."),
});

export const StrictLoginSchema = z.object({
  role: z.enum(["student", "staff", "admin"]),
  usn: z.string().trim().optional(),
  email: z.string().trim().optional(),
  password: z
    .string({ error: "Password is required." })
    .min(1, "Password is required."),
});

export const ForgotPasswordSchema = z.object({
  role: z.enum(["student", "staff", "admin"]),
  usn: z.string().trim().optional(),
  email: z.string().trim().optional(),
});
