import { z } from "zod";

export const chatRequestSchema = z.object({
  question: z.string().trim().min(2).max(4000),
  history: z.array(z.object({ role: z.enum(["user", "model"]), text: z.string().max(2000) })).max(6).optional().default([]),
});

export const ticketCreateSchema = z.object({
  subject: z.string().trim().min(4).max(160),
  description: z.string().trim().min(10).max(5000),
  category: z.enum(["ACADEMIC", "FEES", "HOSTEL", "IT", "EXAMINATION", "GENERAL"]).optional(),
});

export const faqQuerySchema = z.object({
  q: z.string().max(200).optional(), category: z.string().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const ticketListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional(),
  category: z.enum(["ACADEMIC", "FEES", "HOSTEL", "IT", "EXAMINATION", "GENERAL"]).optional(),
});

export const ticketUpdateSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional(),
  assigneeId: z.string().nullable().optional(), response: z.string().max(5000).nullable().optional(),
  category: z.enum(["ACADEMIC", "FEES", "HOSTEL", "IT", "EXAMINATION", "GENERAL"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
}).refine((value) => Object.keys(value).length > 0);
