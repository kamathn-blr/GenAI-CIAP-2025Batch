# Repository instructions

- Keep all project source, documentation and generated deliverables inside this project directory. Do not modify unrelated projects.
- Read PROJECT_PLAN.md and README.md before implementation. Keep documentation accurate about planned versus implemented behavior.
- Default stack: Next.js App Router, TypeScript, Tailwind CSS and Supabase. Revisit if the college requires another language or framework.
- Deliver P0 workflows first. Avoid introducing paid services or optional features without a concrete need.
- Deadline: 1 December 2026. Follow the first-faculty-review scope in PROJECT_PLAN.md before expanding to the full P0 backlog. Iterate on concrete faculty feedback and preserve a working preview.
- Plan each feature briefly before coding: expected behavior, failure cases, simplest suitable design and acceptance checks. Implement, verify and fix findings; report remaining uncertainty honestly rather than promising perfection.
- Keep code concise, readable and useful. Avoid speculative abstractions and dependencies. Never sacrifice security checks or essential error handling merely to reduce line count.
- Use a deliberate learning-focused visual design without generic filler, fabricated metrics or unnecessary decoration. Do not claim code is human-authored or that authorship can be concealed.
- Be candid: correct false assumptions and explain tradeoffs without flattery or automatic agreement.
- Use package.json and a committed lockfile for application dependencies. requirements.txt is reserved for actual Python tooling and currently contains none.
- Never commit .env files, credentials, database exports containing real people, or privileged keys. Keep .env.example synchronized with required configuration using empty placeholders.
- Check authorization server-side at every protected operation and enforce RLS/storage policies. Public signup always creates a student. Do not trust client roles, ownership, identity or grades.
- Keep secret clients server-only and narrowly scoped. Never use them as the default database client.
- Use reviewed database migrations, explicit grants, constraints and indexes. Do not change production data destructively as a routine setup step.
- Validate input on the server. Keep quiz answers private. Avoid raw HTML and unrestricted remote URL fetching.
- Use fictional seed data and authorized course assets. No default public administrator password.
- Make accessible responsive pages with useful loading, empty and error states.
- Test meaningful permissions, enrollment integrity and grading. Before release run lint, type checks, relevant tests and a production build; report any checks that could not run.
- Keep release checklist evidence current. Never call the app secure, deployed or tested solely because configuration files exist.
- Use the canonical AGENTS.md filename for agent discovery; do not create a duplicate lowercase file on Windows.
- Read PROJECT_GOALS.md for success criteria. Use specialist subagents for independent work when useful (at most three alongside the coordinator in this session); the coordinator reviews and integrates their work. Agent count and consensus do not replace verification.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
