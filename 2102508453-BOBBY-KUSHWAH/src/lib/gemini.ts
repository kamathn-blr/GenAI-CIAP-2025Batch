import { GoogleGenAI } from "@google/genai";

export interface AiComplaintAnalysis {
  category:
    | "Electrical"
    | "Plumbing"
    | "Furniture"
    | "Cleaning"
    | "Internet"
    | "Classroom Equipment"
    | "Other";
  priority: "Low" | "Medium" | "High" | "Critical";
  summary: string;
  suggested_action: string;
  recommended_actions: string[];
  urgency_rationale?: string;
  confidence?: number;
  source?: "gemini_api" | "heuristic_fallback";
}

/**
 * Server-side function to analyze maintenance complaint descriptions using Google Gemini.
 * The API key is read strictly on the server from process.env.GEMINI_API_KEY.
 */
export async function analyzeComplaintWithGemini(
  description: string,
  location?: string
): Promise<AiComplaintAnalysis> {
  const apiKey = process.env.GEMINI_API_KEY;

  // If a valid Gemini API key is configured, invoke the official Google Gen AI SDK
  if (apiKey && !apiKey.includes("your-gemini-api-key") && apiKey.length > 10) {
    const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 12000 } });
    const prompt = `
You are a senior facility manager and maintenance engineer at a large university college.
Analyze the following maintenance complaint reported by a student or faculty member and provide an accurate triage assessment.

COMPLAINT DESCRIPTION:
"${description}"

${location ? `LOCATION: ${location}` : ""}

Analyze the issue and respond ONLY with a valid JSON object matching this schema:
{
  "category": "Electrical" | "Plumbing" | "Furniture" | "Cleaning" | "Internet" | "Classroom Equipment" | "Other",
  "priority": "Low" | "Medium" | "High" | "Critical",
  "summary": "Short 1-sentence summary of the core issue (under 15 words)",
  "suggested_action": "Primary immediate solution or instruction for maintenance staff",
  "recommended_actions": [
    "Step 1: First immediate response or safety measure",
    "Step 2: Technical diagnostic or repair step",
    "Step 3: Verification or testing step"
  ],
  "urgency_rationale": "Brief reason for this priority rating, highlighting safety or academic impact"
}

Prioritization Rules:
- Critical: Active hazards (sparks, open flames, severe flooding, exposed high voltage, gas leak, server room damage).
- High: Impairs active lectures, seminars, exams, or major water supply outage.
- Medium: Functional issues (broken chair, projector flickering, slow WiFi).
- Low: Cosmetic or non-urgent issues (overflowing trash bin, scuffed paint, loose door handle).
`;

    const candidateModels = [
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
    ];

    for (const modelName of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        });

        const responseText = response.text?.trim() || "";
        if (responseText) {
          const parsed = JSON.parse(responseText);
          return {
            category: parsed.category || "Other",
            priority: parsed.priority || "Medium",
            summary: parsed.summary || description.slice(0, 60),
            suggested_action:
              parsed.suggested_action ||
              "Dispatch maintenance technician to inspect the reported area.",
            recommended_actions:
              parsed.recommended_actions || [parsed.suggested_action],
            urgency_rationale: parsed.urgency_rationale,
            confidence: 0.96,
            source: "gemini_api",
          };
        }
      } catch (err: any) {
        console.warn(
          `Gemini model ${modelName} unavailable (${err.message}); trying next fallback...`
        );
      }
    }
  }

  // Graceful rule-based engine when API key is pending or temporarily unavailable
  return fallbackRuleEngine(description);
}

/**
 * Intelligent fallback classifier ensuring zero downtime when API keys are being set up.
 */
function fallbackRuleEngine(description: string): AiComplaintAnalysis {
  const lower = description.toLowerCase();

  if (
    lower.includes("spark") ||
    lower.includes("shock") ||
    lower.includes("fire") ||
    lower.includes("wire") ||
    lower.includes("switch") ||
    lower.includes("short circuit") ||
    lower.includes("electric") ||
    lower.includes("breaker")
  ) {
    const isCritical =
      lower.includes("spark") || lower.includes("shock") || lower.includes("fire");
    return {
      category: "Electrical",
      priority: isCritical ? "Critical" : "High",
      summary: "Electrical wiring or switchboard hazard reported.",
      suggested_action:
        "Isolate sub-distribution circuit breaker and dispatch electrician with multimeter.",
      recommended_actions: [
        "Trip corresponding sub-distribution breaker MCB immediately.",
        "Post physical high-voltage caution sign around hazard zone.",
        "Inspect busbars and terminal connections for thermal oxidation.",
      ],
      urgency_rationale:
        "High voltage exposure poses immediate electrocution and building fire risks.",
      confidence: 0.95,
      source: "heuristic_fallback",
    };
  }

  if (
    lower.includes("water") ||
    lower.includes("leak") ||
    lower.includes("pipe") ||
    lower.includes("flood") ||
    lower.includes("drain") ||
    lower.includes("tap") ||
    lower.includes("washroom") ||
    lower.includes("toilet")
  ) {
    const isHigh = lower.includes("flood") || lower.includes("rupture") || lower.includes("burst");
    return {
      category: "Plumbing",
      priority: isHigh ? "High" : "Medium",
      summary: "Plumbing leak or washroom drainage malfunction.",
      suggested_action:
        "Shut off primary floor isolation valve and deploy wet vacuum extractor.",
      recommended_actions: [
        "Isolate main water supply gate valve on affected floor header.",
        "Clear standing water to prevent slip hazards and seepage.",
        "Replace damaged PVC compression coupling or worn valve packing.",
      ],
      urgency_rationale:
        "Uncontrolled water leakage causes floor slipping hazards and potential ceiling seepage.",
      confidence: 0.93,
      source: "heuristic_fallback",
    };
  }

  if (
    lower.includes("projector") ||
    lower.includes("hdmi") ||
    lower.includes("screen") ||
    lower.includes("mic") ||
    lower.includes("speaker") ||
    lower.includes("podium") ||
    lower.includes("audio")
  ) {
    return {
      category: "Classroom Equipment",
      priority: "High",
      summary: "Classroom audiovisual equipment fault impairing lectures.",
      suggested_action:
        "Inspect HDMI cabling, projector lamp ballast, and audio amplifier input.",
      recommended_actions: [
        "Test display input using certified high-speed optical HDMI cable.",
        "Check projector lamp hours and clean thermal intake air filters.",
        "Verify clean AC UPS power supply to podium rack.",
      ],
      urgency_rationale:
        "Classroom equipment failures directly disrupt lectures and academic presentations.",
      confidence: 0.94,
      source: "heuristic_fallback",
    };
  }

  if (
    lower.includes("wifi") ||
    lower.includes("internet") ||
    lower.includes("network") ||
    lower.includes("lan") ||
    lower.includes("ethernet") ||
    lower.includes("router")
  ) {
    return {
      category: "Internet",
      priority: "Medium",
      summary: "Campus network or wireless access point connectivity disruption.",
      suggested_action:
        "Verify PoE switch port link status and DHCP IP lease allocation.",
      recommended_actions: [
        "Check PoE power budget and port status on network rack switch.",
        "Re-terminate RJ45 patch cable connector at ceiling drop point.",
        "Verify radius authentication server and departmental VLAN gateway.",
      ],
      urgency_rationale:
        "Impairs access to online learning management systems and research databases.",
      confidence: 0.92,
      source: "heuristic_fallback",
    };
  }

  if (
    lower.includes("bench") ||
    lower.includes("desk") ||
    lower.includes("chair") ||
    lower.includes("table") ||
    lower.includes("door") ||
    lower.includes("window") ||
    lower.includes("lock")
  ) {
    return {
      category: "Furniture",
      priority: "Medium",
      summary: "Classroom furniture or door fixture damaged.",
      suggested_action:
        "Remove damaged item from circulation and weld or replace structural brackets.",
      recommended_actions: [
        "Place caution tape around damaged furniture piece.",
        "Tighten and replace stripped structural fasteners.",
        "Sand rough edges and apply protective sealant.",
      ],
      urgency_rationale:
        "Protruding screws or fractured timber can tear clothing or cause lacerations.",
      confidence: 0.9,
      source: "heuristic_fallback",
    };
  }

  if (
    lower.includes("clean") ||
    lower.includes("trash") ||
    lower.includes("dust") ||
    lower.includes("garbage") ||
    lower.includes("smell") ||
    lower.includes("bin")
  ) {
    return {
      category: "Cleaning",
      priority: "Low",
      summary: "Sanitation or waste clearance required in campus area.",
      suggested_action:
        "Dispatch janitorial team with industrial disinfection supplies.",
      recommended_actions: [
        "Empty overflowing containers and replace liner bags.",
        "Disinfect affected floor surfaces with multi-surface sanitizer.",
        "Verify ventilation exhaust fans are operating properly.",
      ],
      urgency_rationale:
        "Routine sanitation requirement to maintain campus hygiene standards.",
      confidence: 0.91,
      source: "heuristic_fallback",
    };
  }

  return {
    category: "Other",
    priority: "Medium",
    summary: "General facility maintenance report.",
    suggested_action:
      "Dispatch maintenance supervisor to perform preliminary on-site assessment.",
    recommended_actions: [
      "Survey site to confirm exact equipment and tooling requirements.",
      "Assign appropriate departmental technician based on fault type.",
      "Log updated diagnostic notes to student tracking timeline.",
    ],
    urgency_rationale: "Standard facility maintenance triage workflow.",
    confidence: 0.85,
    source: "heuristic_fallback",
  };
}

