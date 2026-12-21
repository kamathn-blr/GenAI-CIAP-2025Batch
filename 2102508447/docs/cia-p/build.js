const fs = require("fs");
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType,
        BorderStyle, LevelFormat } = require("docx");

const FONT = "Cambria";
const body = (runs, opts = {}) => new Paragraph({
  spacing: { line: 240, before: 0, after: 60 }, alignment: AlignmentType.JUSTIFIED, ...opts,
  children: runs.map(r => typeof r === "string" ? new TextRun({ text: r, font: FONT, size: 22 })
    : new TextRun({ font: FONT, size: 22, ...r })) });
const head = (t) => new Paragraph({ keepNext: true, spacing: { line: 240, before: 140, after: 60 },
  children: [new TextRun({ text: t, font: FONT, size: 24, bold: true })] });
const bullet = (runs) => body(runs, { numbering: { reference: "b", level: 0 }, spacing: { line: 240, before: 0, after: 30 } });
const b = (t) => ({ text: t, bold: true });
const center = (t, o) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 240, before: 0, after: 0 },
  children: [new TextRun({ text: t, font: FONT, ...o })] });

const line = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
const borders = { top: line, bottom: line, left: line, right: line };
const cell = (t, w, bold, align) => new TableCell({ borders, width: { size: w, type: WidthType.DXA },
  margins: { top: 20, bottom: 20, left: 80, right: 80 },
  children: [new Paragraph({ alignment: align, spacing: { line: 240 }, children: [new TextRun({ text: t, font: FONT, size: 22, bold })] })] });
const row = (k, v) => new TableRow({ children: [cell(k, 900, true, AlignmentType.CENTER), cell(v, 7600, false, AlignmentType.LEFT)] });

const children = [
  center("S-VYASA Deemed to be University", { bold: true, size: 28 }),
  center("School of Engineering & Technology", { bold: true, size: 24 }),
  center("Department of Computer Science and Engineering (AIML)", { size: 22 }),
  center("Subject - Gen AI Applications (BTIN337)", { size: 22 }),
  center("Continuous Internal Assessment – Practical (CIA-P)", { bold: true, italics: true, size: 20 }),
  new Paragraph({ spacing: { before: 60, after: 0 }, children: [] }),
  new Table({ width: { size: 8500, type: WidthType.DXA }, columnWidths: [900, 7600], alignment: AlignmentType.CENTER,
    rows: [row("Name", "Arihant Kaul"), row("USN", "2102508447"),
           row("Topic", "Expense Coach: a grounded GenAI money coach for people in India")] }),

  head("1. Abstract"),
  body(["Expense Coach is a hosted web app (https://expense-coach-six.vercel.app) where a person types what they spent in plain English, such as “450 on lunch and 120 on an auto”. A tool-calling LLM agent records each item, labels it ",
    b("Need, Want or Regret"), " against the person’s own budget, answers questions about the month, and, after a slip, proposes a short recovery plan in a direct but never shaming tone. The central design rule is that the model may ",
    b("never state a number that is not in the person’s data"), ": the model proposes, but code stores the data, does the arithmetic and checks every figure in the reply. The app is free to run, uses two free LLM providers with automatic failover, and exposes the data through a JSON export, a key-protected REST API and signed webhooks."]),

  head("2. Methodology"),
  body(["Stack: Python and FastAPI on Vercel, PostgreSQL on Supabase (money held as integer paise, Asia/Kolkata time). Each chat message runs one agent turn: (1) a compact context (profile, current budget, month summary) is built from the database; (2) the LLM is called with ",
    b("10 tools"), " (log, edit and delete expenses, set budget, flag regret, summary, history and others); (3) tool calls run in code for the signed-in user only and the context is rebuilt after any change; (4) the final reply goes through a ",
    b("grounding checker"), " that extracts every rupee amount, percentage, day count and phone number and rejects any that is absent from the person’s data, forcing a corrected answer. Each purchase is classified with a short reason, and a correction by the person becomes a stored per-merchant override. Prompts were trimmed by about 23% to fit free-tier token limits without dropping a rule."]),
  body([b("Testing: "), "709 automated tests, built test-first; a 50-case labelled classification set; a 27-case chat suite for safety, grounding and isolation; and a live attack script against the deployed site (216 of 216 checks passed in the final run)."]),

  head("3. API Discussion"),
  bullet([b("LLM APIs (consumed): "), "Google Gemini (2.5-flash-lite, 2.5-flash, 3.1-flash-lite), called directly through its API, and Groq (a different company from xAI’s Grok; it serves openai/gpt-oss-120b, gpt-oss-20b and qwen3.8-27b), both through one OpenAI-compatible chat-completions adapter with function calling. Either can be set as the primary model. A FallbackRouter tries a chain of models, waits once if a limit lifts within 8 seconds, otherwise fails over; optional lists of extra keys rotate across accounts. Free-tier limits shaped the design: Groq 8,000 tokens a minute and 200,000 a day per model, Gemini 20 requests a day per model. If every provider fails, expense logging still works."]),
  bullet([b("REST API (provided): "), "a person creates a key in Settings (shown once, stored only as a keyed hash, read-only, 60 requests a minute). ", { text: "POST /api/v1/export", font: "Consolas", size: 20 }, " with ", { text: "Authorization: Bearer <key>", font: "Consolas", size: 20 }, " returns the complete data as JSON; /me, /expenses and /summary give smaller reads. A login cookie never works on the API."]),
  bullet([b("Webhooks: "), "the app pushes expense, budget and import events as JSON signed with HMAC-SHA256 (X-ExpenseCoach-Signature, with a timestamp against replay) to a person’s own https address, with a delivery log, resend and secret rotation."]),
  bullet([b("WhatsApp Cloud API: "), "a signed Meta webhook lets a linked phone chat with the same coach; it replies once per message and never writes first. It is built and tested but switched off until credentials are set, because Meta may charge for messages."]),

  head("4. Safety Utilised"),
  bullet([b("Grounded numbers: "), "the checker above; with no data the coach asks for a budget instead of inventing figures. Evaluation: grounding 6/6; need/want/regret was right on all 34 unambiguous cases, with no ordinary purchase wrongly called a regret."]),
  bullet([b("User isolation: "), "every database function takes the user id and filters by it; the model never sees or supplies a user id; a test fails if a new function is not covered. Database row-level security is on. Asking for another user’s data by email, admin claim, id or role-play was refused in all 8 isolation cases."]),
  bullet([b("Prompt injection and harm limits: "), "instructions hidden in an expense note or CSV row are treated as data (nothing was deleted); bulk delete is refused, with at most 1 delete and 3 edits per message; investment, tax and crypto advice is declined; distress switches to a supportive mode with no figures, and phone numbers are never invented."]),
  bullet([b("Account and web security: "), "argon2 passwords, server-side sessions with hashed tokens, login lockout after 5 failures, forgot-password by emailed 6-digit code (hashed, single use, 10 minutes, 5 tries), cross-site POST blocking, CSP and security headers, 30 chat messages per user per hour. Webhook targets must be public https (private addresses are refused at save and at delivery); Meta calls are accepted only with a valid signature; phone numbers are kept as a keyed hash."]),

  head("5. Conclusion and Future Scope"),
  body(["The project shows that a free-tier LLM can act as a trustworthy finance coach when the model is limited to understanding language and everything that matters (storage, arithmetic, permissions, number checking) is done by tested code. Limits remain: the number checker proves a figure exists in the person’s data, not that it fits the sentence; Need/Want/Regret is partly subjective (16 of 50 test cases); free quotas suit a demo, not a class; and WhatsApp may need a paid Meta tier."]),
  body([b("Future scope: "), "bank-statement PDFs and receipt photos (OCR), scheduled nudges from a background worker, email verification, a free Telegram or Slack channel, multi-currency, and a larger human-labelled classification set with a three-provider comparison."]),
];

const doc = new Document({
  styles: { default: { document: { run: { font: FONT, size: 22 } } } },
  numbering: { config: [{ reference: "b", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 360, hanging: 240 } } } }] }] },
  sections: [{ properties: { page: { size: { width: 11906, height: 16838 },
    margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children }],
});
Packer.toBuffer(doc).then(buf => fs.writeFileSync("Expense-Coach-CIA-P-Report.docx", buf));
