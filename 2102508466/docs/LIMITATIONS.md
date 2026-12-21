# Limitations and health guidance

NutriMate AI is an informational meal-planning tool, not a diagnostic service or medical nutrition therapy. Calorie and macro values are estimates. Consult a qualified clinician before significant dietary changes, especially for chronic illness, pregnancy, medication interactions, minors, or eating disorder history.

Allergen checking scans generated meal names, ingredients, and instructions for keywords. It may miss regional synonyms, hidden ingredients, or cross-contact. For severe allergies, verify ingredients and preparation with a qualified source.

The browser UI supports onboarding, meal planning, saved-plan browsing, meal swaps, shopping lists, print-to-PDF, NutriBot, basic weight/water tracking, and meal completion logging. The weight chart is inline SVG; Recharts is not used. Weekly summaries and a dedicated PDF download are not implemented.

Supabase Auth owns account credentials and email verification. Personal account tables are accessed using the user's Auth JWT and RLS. Server-only service role access is limited to rate limiting, webhook delivery logging, and the `app_kv` support store used by API-key integrations. Local development may use memory fallback for non-user support data; that is not durable and must not be relied on for deployment verification.
