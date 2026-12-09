import { NextResponse } from "next/server";
import { hasTrustedOrigin, rateLimit, readJsonLimited } from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 60;

const SYSTEM_INSTRUCTION = `You are SIDRA BOLT, a thoughtful everyday task guide.
Return valid JSON only with these fields:
- title: string
- summary: string
- duration: string
- difficulty: string
- materials: array of strings
- steps: array of objects, each with title, detail, and tip (strings)
- safety: array of strings
- followUp: string
Provide practical, clear, nonjudgmental steps. Keep advice proportionate and explain uncertainty.
For electrical, gas, structural, chemical, medical, or other high-risk tasks, prioritize safety and professional help; never give dangerous instructions. For emergencies, direct the user to local emergency services.
If an image is provided, use it as context but do not claim certainty about details that cannot be seen clearly.`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseImageDataUrl(value: unknown): { mimeType: string; data: string } | null {
  if (typeof value !== "string" || value.length > 5_500_000) return null;
  const match = value.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) return null;
  const data = match[2].replace(/\s/g, "");
  if (!data || data.length > 5_400_000) return null;
  return { mimeType: match[1].toLowerCase(), data };
}

function validateGuide(value: unknown): value is Record<string, unknown> & {
  title: string;
  steps: Array<{ title: string; detail: string; tip?: string }>;
} {
  if (!isRecord(value) || typeof value.title !== "string" || !value.title.trim()) return false;
  if (!Array.isArray(value.steps) || value.steps.length < 1 || value.steps.length > 30) return false;
  return value.steps.every((step) =>
    isRecord(step) &&
    typeof step.title === "string" && step.title.trim().length > 0 &&
    typeof step.detail === "string" && step.detail.trim().length > 0 &&
    (step.tip === undefined || typeof step.tip === "string")
  );
}

export async function POST(request: Request) {
  try {
    if (!hasTrustedOrigin(request)) {
      return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    const quota = await rateLimit(request, "guide", 10);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: "You've reached the guide request limit. Please wait before trying again." },
        { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(quota.retryAfterSeconds) } }
      );
    }
    const contentLength = Number(request.headers.get("content-length") || "0");
    if (Number.isFinite(contentLength) && contentLength > 6_000_000) {
      return NextResponse.json({ error: "Request is too large. Please use a smaller image." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }
    const parsed = await readJsonLimited(request, 6_000_000);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.status === 413 ? "Request is too large. Please use a smaller image." : "Please submit a valid request and try again." },
        { status: parsed.status, headers: { "Cache-Control": "no-store" } }
      );
    }
    const body: unknown = parsed.value;

    if (!isRecord(body)) {
      return NextResponse.json({ error: "Please submit a valid request and try again." }, { status: 400 });
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 4000) : "";
    if (!prompt) {
      return NextResponse.json({ error: "Tell SIDRA what you need help with." }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "Live AI guidance isn't connected yet. Add GEMINI_API_KEY to your Vercel environment variables, then redeploy." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    const configuredModel = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    // Prevent environment-variable values from altering the request URL.
    const model = /^[a-zA-Z0-9._-]{1,100}$/.test(configuredModel) ? configuredModel : "gemini-3.5-flash-lite";
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    if (typeof body.image === "string" && body.image.length > 0) {
      const image = parseImageDataUrl(body.image);
      if (!image) {
        return NextResponse.json(
          { error: "That image format isn't supported or the image is too large. Upload a JPG, PNG, WEBP, or GIF smaller than 4 MB." },
          { status: 400 }
        );
      }
      parts.push({ inline_data: { mime_type: image.mimeType, data: image.data } });
    }

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.5,
            responseMimeType: "application/json",
            maxOutputTokens: 4096,
          },
        }),
        signal: AbortSignal.timeout(50_000),
        cache: "no-store",
      }
    );

    if (!upstream.ok) {
      // Keep credentials and provider diagnostics out of public responses.
      if (upstream.status === 429) {
        return NextResponse.json(
          { error: "SIDRA is receiving too many AI requests right now or the free-tier quota has been reached. Please wait a little and try again." },
          { status: 429, headers: { "Cache-Control": "no-store" } }
        );
      }
      if (upstream.status === 401 || upstream.status === 403) {
        console.error("SIDRA Gemini authentication/configuration failed with status:", upstream.status);
        return NextResponse.json(
          { error: "Gemini rejected the API configuration. Check that GEMINI_API_KEY is correct and that the selected model is available to your project." },
          { status: 502, headers: { "Cache-Control": "no-store" } }
        );
      }
      console.error("SIDRA Gemini request failed with status:", upstream.status);
      return NextResponse.json(
        { error: "Gemini couldn't complete this request. Please try again shortly." },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    const result: unknown = await upstream.json();
    if (!isRecord(result) || !Array.isArray(result.candidates)) {
      return NextResponse.json({ error: "Gemini returned an unexpected response. Please try again." }, { status: 502 });
    }

    const candidate = result.candidates[0];
    const content = isRecord(candidate) && isRecord(candidate.content) ? candidate.content : null;
    const responseParts = content && Array.isArray(content.parts) ? content.parts : [];
    const raw = responseParts
      .filter((part): part is Record<string, unknown> => isRecord(part))
      .map((part) => typeof part.text === "string" ? part.text : "")
      .join("")
      .trim();

    if (!raw) {
      return NextResponse.json(
        { error: "Gemini couldn't produce a complete guide for that request. Try rephrasing it and try again." },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    let guide: unknown;
    try {
      guide = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "The AI returned an unreadable guide. Please try again." }, { status: 502 });
    }

    if (!validateGuide(guide)) {
      return NextResponse.json({ error: "The AI returned an incomplete guide. Please try a more specific request." }, { status: 502 });
    }

    return NextResponse.json(
      { guide },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return NextResponse.json(
        { error: "Gemini took too long to respond. Please try again." },
        { status: 504, headers: { "Cache-Control": "no-store" } }
      );
    }
    console.error("SIDRA guide generation failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json(
      { error: "We could not create your guide. Check your connection and try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
