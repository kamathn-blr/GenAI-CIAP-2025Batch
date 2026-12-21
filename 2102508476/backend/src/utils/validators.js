import { z } from 'zod';
import { env } from '../config/env.js';

export const DOMAINS = [
  'Electronics',
  'IoT',
  'Robotics',
  'Mechanical',
  'Civil',
  'Computer Science',
  'Electrical',
  'Other',
];

export const COMPLEXITIES = ['Beginner', 'Intermediate', 'Advanced'];

export const estimateInputSchema = z.object({
  projectName: z
    .string()
    .trim()
    .min(2, 'Project name must be at least 2 characters')
    .max(120, 'Project name must be under 120 characters'),
  projectDescription: z
    .string()
    .trim()
    .min(10, 'Project description must be at least 10 characters')
    .max(3000, 'Project description is too long'),
  domain: z.enum(DOMAINS, {
    errorMap: () => ({ message: `Domain must be one of: ${DOMAINS.join(', ')}` }),
  }),
  complexity: z.enum(COMPLEXITIES, {
    errorMap: () => ({ message: `Complexity must be one of: ${COMPLEXITIES.join(', ')}` }),
  }),
  budgetInr: z.coerce
    .number()
    .min(100, 'Budget must be at least ₹100')
    .max(100000000, 'Budget exceeds maximum allowed limit'),
  requirements: z
    .string()
    .trim()
    .min(3, 'Please specify project requirements')
    .max(3000),
  expectedFeatures: z
    .string()
    .trim()
    .min(3, 'Please specify expected features')
    .max(3000),
  saveProject: z.boolean().optional().default(true),
});

export const componentItemSchema = z.object({
  id: z.string().optional(),
  category: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(160),
  quantity: z.coerce.number().int().min(1).max(10000),
  estimatedUnitPriceInr: z.coerce.number().min(0).max(10000000),
  purpose: z.string().trim().min(1).max(500),
  alternatives: z.array(z.string().trim().max(160)).optional().default([]),
});

export const toolItemSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80).optional().default('Tools & Consumables'),
  quantity: z.coerce.number().int().min(1).max(1000).optional().default(1),
  estimatedUnitPriceInr: z.coerce.number().min(0).max(10000000),
  purpose: z.string().trim().max(500).optional().default('Assembly and testing'),
});

export const projectSaveSchema = z.object({
  id: z.string().optional(),
  projectName: z.string().trim().min(2).max(120),
  projectDescription: z.string().trim().min(5).max(3000),
  domain: z.enum(DOMAINS),
  complexity: z.enum(COMPLEXITIES),
  budgetInr: z.coerce.number().min(0).max(100000000),
  requirements: z.string().trim().max(3000).optional().default(''),
  expectedFeatures: z.string().trim().max(3000).optional().default(''),
  estimate: z.object({
    projectOverview: z.string().optional().default(''),
    components: z.array(componentItemSchema).min(0),
    toolsAndMaterials: z.array(toolItemSchema).optional().default([]),
    estimatedDevelopmentCostInr: z.coerce.number().min(0).max(10000000).optional().default(0),
    contingencyPercentage: z.coerce.number().min(0).max(35).optional().default(10),
    costReductionSuggestions: z
      .array(
        z.object({
          title: z.string(),
          description: z.string(),
          estimatedSavingsInr: z.coerce.number().min(0).optional().default(0),
        })
      )
      .optional()
      .default([]),
    implementationPhases: z.array(z.string()).optional().default([]),
    riskFactors: z.array(z.string()).optional().default([]),
  }),
});

export const projectUpdateSchema = projectSaveSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one field is required for update' }
);

export const aiChatSchema = z.object({
  projectId: z.string().trim().optional(),
  question: z
    .string()
    .trim()
    .min(2, 'Question must be at least 2 characters')
    .max(1500, 'Question is too long'),
  projectContext: z.any().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(3000),
      })
    )
    .max(20)
    .optional()
    .default([]),
});

function isPrivateOrLocalHostname(hostname) {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (['localhost', '::1', '0.0.0.0'].includes(normalized)) return true;

  const octets = normalized.split('.').map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false;
  }

  const [a, b] = octets;
  return (
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}

function validateWebhookUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return 'Webhook URL must be a valid URL';
  }

  if (env.nodeEnv === 'production' && parsed.protocol !== 'https:') {
    return false;
  }
  if (env.nodeEnv !== 'test' && isPrivateOrLocalHostname(parsed.hostname)) {
    return false;
  }
  return true;
}

const webhookUrlSchema = z
  .string()
  .trim()
  .url('Webhook URL must be a valid URL')
  .refine(validateWebhookUrl, 'Webhook URL must use HTTPS in production and must not target localhost, loopback, private, or link-local addresses');

export const webhookRegisterSchema = z.object({
  url: webhookUrlSchema,
  events: z
    .array(z.string().trim().min(1))
    .min(1)
    .optional()
    .default(['estimate.completed']),
  secret: z.string().trim().max(256).optional().default(''),
});

export const webhookTestSchema = z.object({
  webhookId: z.string().trim().optional(),
  url: webhookUrlSchema.optional(),
});

export const webhookEstimateCompletedSchema = z.object({
  estimateId: z.string().trim().optional(),
  projectName: z.string().trim().min(1),
  estimatedCost: z.coerce.number().min(0),
  currency: z.string().trim().default('INR'),
  status: z.string().trim().default('completed'),
});

export const createApiKeySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Key name must be at least 2 characters')
    .max(80, 'Key name must be under 80 characters'),
});
