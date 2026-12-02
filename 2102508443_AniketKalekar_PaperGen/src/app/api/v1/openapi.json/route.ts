import { NextResponse } from "next/server";

const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "PaperGen API",
    version: "1.0.0",
    description:
      "REST API for analyzing study notes, generating structured student question papers, exporting PDFs, and managing webhooks.",
  },
  servers: [{ url: "/api/v1", description: "Version 1 API" }],
  security: [{ ApiKeyAuth: [] }],
  components: {
    securitySchemes: {
      ApiKeyAuth: {
        type: "apiKey",
        in: "header",
        name: "x-api-key",
        description: "API key in format pgk_live_<random>.",
      },
    },
    schemas: {
      ApiResponse: {
        type: "object",
        properties: {
          success: { type: "boolean" },
          data: { nullable: true },
          error: { type: "string", nullable: true },
        },
      },
      PaperConfig: {
        type: "object",
        required: ["totalMarks", "difficulty"],
        properties: {
          totalMarks: { type: "integer", example: 30 },
          difficulty: { type: "string", enum: ["easy", "medium", "hard"], example: "medium" },
          distribution: {
            type: "array",
            items: {
              type: "object",
              required: ["marks", "count"],
              properties: {
                marks: { type: "integer", example: 3 },
                count: { type: "integer", example: 5 },
              },
            },
            example: [
              { marks: 3, count: 5 },
              { marks: 5, count: 3 },
            ],
          },
        },
      },
    },
  },
  paths: {
    "/analyze": {
      post: {
        summary: "Analyze study notes",
        description: "Extracts important topics with importance scores (1-10).",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["notes"],
                properties: { notes: { type: "string" } },
              },
            },
          },
        },
        responses: {
          "200": { description: "Topics extracted successfully" },
          "400": { description: "Invalid input" },
          "401": { description: "Missing or invalid API key" },
          "403": { description: "Revoked API key" },
          "429": { description: "Rate limit exceeded" },
          "500": { description: "Server error" },
        },
      },
    },
    "/papers": {
      get: {
        summary: "List generated papers",
        responses: {
          "200": { description: "List of papers" },
          "401": { description: "Missing or invalid API key" },
          "429": { description: "Rate limit exceeded" },
        },
      },
      post: {
        summary: "Generate a question paper",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["notes", "config"],
                properties: {
                  title: { type: "string" },
                  notes: { type: "string" },
                  config: { $ref: "#/components/schemas/PaperConfig" },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Question paper created" },
          "400": { description: "Validation error" },
          "401": { description: "Missing or invalid API key" },
          "429": { description: "Rate limit exceeded" },
        },
      },
    },
    "/papers/{id}": {
      get: {
        summary: "Get a single paper",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
        ],
        responses: {
          "200": { description: "Paper found" },
          "404": { description: "Paper not found" },
        },
      },
      delete: {
        summary: "Delete a paper",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
        ],
        responses: {
          "200": { description: "Paper deleted" },
          "404": { description: "Paper not found" },
        },
      },
    },
    "/papers/{id}/pdf": {
      get: {
        summary: "Download paper as PDF",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          {
            name: "answers",
            in: "query",
            required: false,
            schema: { type: "boolean" },
            description: "Set to true to include an Answer Key page.",
          },
        ],
        responses: {
          "200": {
            description: "PDF binary",
            content: { "application/pdf": {} },
          },
          "404": { description: "Paper not found" },
        },
      },
    },
    "/webhooks": {
      get: { summary: "List webhooks for this API key", responses: { "200": { description: "OK" } } },
      post: {
        summary: "Register a webhook",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["url", "events"],
                properties: {
                  url: { type: "string", format: "uri" },
                  events: {
                    type: "array",
                    items: { type: "string", enum: ["paper.generated", "paper.deleted"] },
                  },
                },
              },
            },
          },
        },
        responses: { "201": { description: "Webhook registered" }, "400": { description: "Invalid input" } },
      },
      delete: {
        summary: "Delete a webhook",
        parameters: [{ name: "id", in: "query", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Deleted" }, "404": { description: "Not found" } },
      },
    },
    "/webhooks/test": {
      post: {
        summary: "Send a sample webhook event",
        responses: { "200": { description: "Test event dispatched" } },
      },
    },
  },
};

export async function GET() {
  return NextResponse.json(openApiSpec);
}
