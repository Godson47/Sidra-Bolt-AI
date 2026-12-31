import { NextResponse } from "next/server";
import { hasTrustedOrigin, readJsonLimited } from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 20;

type SearchResult = { title: string; url: string; snippet: string };

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 10;
const requestBuckets = new Map<string, { count: number; resetAt: number }>();

function checkLocalRateLimit(request: Request) {
  const now = Date.now();
  const ip = request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  for (const [key, bucket] of requestBuckets) {
    if (bucket.resetAt <= now) requestBuckets.delete(key);
  }
  const bucket = requestBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    requestBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 60 };
  }
  bucket.count += 1;
  return {
    allowed: bucket.count <= RATE_LIMIT,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

function decodeHtml(value: string) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
function stripTags(value: string) {
  return decodeHtml(value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")).trim();
}
function unwrapDuckDuckGoUrl(raw: string) {
  try {
    const parsed = new URL(decodeHtml(raw), "https://html.duckduckgo.com");
    const target = parsed.searchParams.get("uddg");
    const url = target ? decodeURIComponent(target) : parsed.toString();
    const valid = new URL(url);
    return valid.protocol === "https:" || valid.protocol === "http:" ? valid.toString() : "";
  } catch { return ""; }
}
async function searchWeb(query: string): Promise<SearchResult[]> {
  const response = await fetch("https://html.duckduckgo.com/html/?q=" + encodeURIComponent(query), {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; SidraBolt/1.0; +https://github.com/Godson47/Sidra-Bolt-AI)" },
    signal: AbortSignal.timeout(12_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Search provider unavailable");
  const html = await response.text();
  const results: SearchResult[] = [];
  const blocks = html.match(/<div class="result[^"]*"[^>]*>[\s\S]*?<\/div>\s*(?=<div class="result|$)/gi) || [];
  for (const block of blocks) {
    const link = block.match(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    const snippetMatch = block.match(/<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/div>/i);
    if (!link) continue;
    const url = unwrapDuckDuckGoUrl(link[1]);
    const title = stripTags(link[2]);
    const snippet = stripTags(snippetMatch?.[1] || snippetMatch?.[2] || "");
    if (!url || !title || !snippet || !/^https?:\/\//i.test(url)) continue;
    if (!results.some((item) => item.url === url)) results.push({ title, url, snippet });
    if (results.length >= 6) break;
  }
  return results;
}

export async function POST(request: Request) {
  try {
    if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    // Guest web search must work without MongoDB/auth configuration.
    // This per-instance limiter is best-effort on serverless deployments.
    const quota = checkLocalRateLimit(request);
    if (!quota.allowed) return NextResponse.json({ error: "You've reached the search limit. Please wait before trying again." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(quota.retryAfterSeconds) } });
    const parsed = await readJsonLimited(request, 6_000_000);
    if (!parsed.ok) return NextResponse.json({ error: parsed.status === 413 ? "Request is too large." : "Please submit a valid request and try again." }, { status: parsed.status, headers: { "Cache-Control": "no-store" } });
    const body: unknown = parsed.value;
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Please submit a valid request." }, { status: 400 });
    const prompt = typeof (body as { prompt?: unknown }).prompt === "string" ? (body as { prompt: string }).prompt.trim().slice(0, 4000) : "";
    if (!prompt) return NextResponse.json({ error: "Tell SIDRA what you need help with." }, { status: 400 });

    const results = await searchWeb(prompt);
    if (!results.length) return NextResponse.json({ error: "I couldn't find useful web results for that request. Try different keywords or try again shortly." }, { status: 502, headers: { "Cache-Control": "no-store" } });

    const steps = results.map((result, index) => ({
      title: result.title,
      detail: result.snippet,
      tip: "Read the original source for full context, dates, and any important conditions.",
    }));
    const guide = {
      title: "Web results for " + prompt.slice(0, 72) + (prompt.length > 72 ? "…" : ""),
      summary: "SIDRA searched the web and organized " + results.length + " relevant results. These are source-based search snippets, not AI-generated or independently verified advice. Check the original pages before acting, especially for safety-critical topics.",
      duration: "A few minutes to review",
      difficulty: "Research",
      materials: [],
      steps,
      safety: ["Search snippets can be incomplete or outdated. Verify important details on the original source.", "For medical, legal, financial, electrical, gas, or emergency situations, consult qualified local professionals or official guidance."],
      followUp: "Try a more specific search to narrow the results.",
      sources: results,
    };
    return NextResponse.json({ guide }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) return NextResponse.json({ error: "Web search took too long. Please try again." }, { status: 504, headers: { "Cache-Control": "no-store" } });
    console.error("SIDRA web search failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Web search is temporarily unavailable. Please try again shortly." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
