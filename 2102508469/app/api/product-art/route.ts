import { NextRequest, NextResponse } from "next/server";

const CATEGORY_COLORS: Record<string, { bg: string; stroke: string; accent: string; fg: string }> = {
  smartphones: { bg: "#F8FAFC", stroke: "#E2E8F0", accent: "#059669", fg: "#111827" },
  laptops: { bg: "#F8FAFC", stroke: "#E2E8F0", accent: "#059669", fg: "#111827" },
  headphones: { bg: "#F8FAFC", stroke: "#E2E8F0", accent: "#059669", fg: "#111827" },
  tablets: { bg: "#F8FAFC", stroke: "#E2E8F0", accent: "#059669", fg: "#111827" },
  smartwatches: { bg: "#F8FAFC", stroke: "#E2E8F0", accent: "#059669", fg: "#111827" },
  monitors: { bg: "#F8FAFC", stroke: "#E2E8F0", accent: "#059669", fg: "#111827" },
  cameras: { bg: "#F8FAFC", stroke: "#E2E8F0", accent: "#059669", fg: "#111827" },
  appliances: { bg: "#F8FAFC", stroke: "#E2E8F0", accent: "#059669", fg: "#111827" },
  general: { bg: "#F8FAFC", stroke: "#E2E8F0", accent: "#059669", fg: "#111827" },
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function renderDeviceIcon(category: string, accent: string): string {
  switch (category) {
    case "smartphones":
      return `<rect x="168" y="60" width="64" height="116" rx="12" fill="#FFFFFF" stroke="${accent}" stroke-width="3.5"/>
              <line x1="190" y1="70" x2="210" y2="70" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/>
              <circle cx="200" cy="162" r="3.5" fill="${accent}"/>`;
    case "laptops":
      return `<rect x="132" y="68" width="136" height="84" rx="8" fill="#FFFFFF" stroke="${accent}" stroke-width="3.5"/>
              <path d="M116 160 H284 L292 170 H108 Z" fill="#FFFFFF" stroke="${accent}" stroke-width="3.5" stroke-linejoin="round"/>`;
    case "headphones":
      return `<path d="M150 128 V110 A50 50 0 0 1 250 110 V128" fill="none" stroke="${accent}" stroke-width="4.5"/>
              <rect x="140" y="122" width="20" height="40" rx="8" fill="#ECFDF5" stroke="${accent}" stroke-width="3"/>
              <rect x="240" y="122" width="20" height="40" rx="8" fill="#ECFDF5" stroke="${accent}" stroke-width="3"/>`;
    case "monitors":
      return `<rect x="128" y="64" width="144" height="88" rx="6" fill="#FFFFFF" stroke="${accent}" stroke-width="3.5"/>
              <line x1="200" y1="152" x2="200" y2="172" stroke="${accent}" stroke-width="3.5"/>
              <line x1="170" y1="172" x2="230" y2="172" stroke="${accent}" stroke-width="3.5" stroke-linecap="round"/>`;
    case "smartwatches":
      return `<rect x="178" y="54" width="44" height="22" rx="4" fill="#FFFFFF" stroke="${accent}" stroke-width="2.5"/>
              <rect x="168" y="76" width="64" height="72" rx="14" fill="#FFFFFF" stroke="${accent}" stroke-width="3.5"/>
              <rect x="178" y="148" width="44" height="22" rx="4" fill="#FFFFFF" stroke="${accent}" stroke-width="2.5"/>`;
    default:
      return `<circle cx="200" cy="116" r="44" fill="#FFFFFF" stroke="${accent}" stroke-width="3.5"/>
              <circle cx="200" cy="116" r="16" fill="#ECFDF5" stroke="${accent}" stroke-width="3"/>`;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const brand = (searchParams.get("brand") || "PriceWise").slice(0, 24);
  const label = (searchParams.get("label") || "Product").slice(0, 36);
  const category = (searchParams.get("category") || "general").toLowerCase();
  const palette = CATEGORY_COLORS[category] ?? CATEGORY_COLORS.general;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280" width="400" height="280">
  <rect width="400" height="280" rx="16" fill="${palette.bg}" stroke="${palette.stroke}" stroke-width="1"/>
  ${renderDeviceIcon(category, palette.accent)}
  <text x="200" y="216" text-anchor="middle" fill="${palette.accent}" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700" letter-spacing="1.5">${escapeXml(brand.toUpperCase())}</text>
  <text x="200" y="240" text-anchor="middle" fill="${palette.fg}" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="600">${escapeXml(label)}</text>
</svg>`;

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400, immutable",
    },
  });
}
