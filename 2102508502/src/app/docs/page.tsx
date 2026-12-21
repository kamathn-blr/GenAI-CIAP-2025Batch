"use client";
import SwaggerUI from "swagger-ui-react";
import "swagger-ui-react/swagger-ui.css";

export default function DocsPage() {
  return <main className="min-h-screen bg-white p-5"><h1 className="mx-auto mb-4 max-w-6xl text-3xl font-bold">Northstar API</h1><div className="mx-auto max-w-6xl"><SwaggerUI url="/api/v1/openapi.json" /></div></main>;
}
