import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    try {
      if (req.method !== "POST") {
        return Response.json(
          { error: "Only POST requests are allowed" },
          { status: 405 }
        );
      }

      let body: { prompt?: unknown };
      try {
        body = await req.json();
      } catch {
        return Response.json(
          { error: "Invalid JSON request body" },
          { status: 400 }
        );
      }

      const prompt = body?.prompt;
      if (
        typeof prompt !== "string" ||
        prompt.trim().length === 0 ||
        prompt.length > 10000
      ) {
        return Response.json(
          { error: "Please provide a valid prompt" },
          { status: 400 }
        );
      }

      const apiKey = Deno.env.get("GEMINI_API_KEY");
      if (!apiKey) {
        console.error("Gemini configuration error: GEMINI_API_KEY secret is not set");
        return Response.json(
          { error: "AI service configuration error: GEMINI_API_KEY is missing in Supabase Secrets." },
          { status: 500 }
        );
      }

      const configuredModel = Deno.env.get("GEMINI_MODEL") || "gemini-3.8-flash";
      const modelsToTry = [configuredModel];
      if (configuredModel !== "gemini-flash-lite-latest") {
        modelsToTry.push("gemini-flash-lite-latest");
      }

      let lastErrorStatus = 502;
      let lastErrorMessage = "Gemini request failed";

      for (const model of modelsToTry) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 20000);

        try {
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
          const response = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              contents: [
                {
                  parts: [{ text: prompt.trim() }],
                },
              ],
            }),
            signal: controller.signal,
          });

          clearTimeout(timeoutId);

          if (response.ok) {
            const data = await response.json();
            const reply =
              data.candidates?.[0]?.content?.parts
                ?.map((part: { text?: string }) => part.text ?? "")
                .join("") ?? "";

            if (!reply) {
              return Response.json(
                { error: "Gemini returned an empty response. Please try rephrasing your question." },
                { status: 502 }
              );
            }

            return Response.json({ reply });
          }

          lastErrorStatus = response.status;
          const errorData = await response.json().catch(() => ({}));
          console.error(
            `Gemini API returned status ${response.status} for model '${model}'. Reason: ${errorData?.error?.message || "Unknown"}`
          );

          if (response.status === 404) {
            lastErrorMessage = `Gemini model '${model}' is unavailable.`;
            continue;
          } else if (response.status === 429) {
            lastErrorMessage = "Gemini rate limit or quota exceeded. Please wait a few moments and try again.";
            break;
          } else if (response.status === 401 || response.status === 403) {
            lastErrorMessage = "Gemini API key is invalid or unauthorized. Check GEMINI_API_KEY in Supabase Secrets.";
            break;
          } else if (response.status === 400) {
            lastErrorMessage = errorData?.error?.message || "Invalid request to Gemini API.";
            break;
          } else {
            lastErrorMessage = `Gemini server error (HTTP ${response.status}).`;
          }
        } catch (fetchErr) {
          clearTimeout(timeoutId);
          if ((fetchErr as Error)?.name === "AbortError") {
            console.error(`Gemini request timed out for model '${model}'`);
            lastErrorMessage = `Gemini request timed out for model '${model}'.`;
            continue;
          }
          console.error("Network error connecting to Gemini API:", (fetchErr as Error)?.message);
          lastErrorMessage = "Network error connecting to Gemini API.";
          break;
        }
      }

      return Response.json(
        { error: lastErrorMessage },
        { status: lastErrorStatus === 429 ? 429 : 502 }
      );
    } catch (error) {
      console.error("Function unexpected error:", (error as Error)?.message);
      return Response.json(
        { error: "An unexpected error occurred in Aura assistant." },
        { status: 500 }
      );
    }
  }),
};
