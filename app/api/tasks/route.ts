import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { requireUser } from "@/lib/auth";
import { hasTrustedOrigin, rateLimit, readJsonLimited } from "@/lib/security";
export const runtime = "nodejs";
export async function GET() {
  try {
    const user = await requireUser();
    if (!user) return NextResponse.json({ error: "Sign in to view saved guides." }, { status: 401 });
    const db = await getDb();
    const rows = await db.collection("saved_tasks").find({ userId: new ObjectId(user.id) }).sort({ createdAt: -1 }).limit(100).toArray();
    return NextResponse.json({ tasks: rows.map(r => ({ id: r._id.toString(), title: r.title, prompt: r.prompt, guide: r.guide, date: r.createdAt })) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Could not load saved guides." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
export async function POST(request: Request) {
  try {
    if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
    const quota = await rateLimit(request, "save-guide", 30);
    if (!quota.allowed) return NextResponse.json({ error: "Too many save requests. Please wait and try again." }, { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds), "Cache-Control": "no-store" } });
    const contentLength = Number(request.headers.get("content-length") || "0");
    if (Number.isFinite(contentLength) && contentLength > 256_000) return NextResponse.json({ error: "Guide payload is too large." }, { status: 413 });
    const user = await requireUser();
    if (!user) return NextResponse.json({ error: "Sign in to save guides." }, { status: 401 });
    const parsed = await readJsonLimited(request, 256_000);
    if (!parsed.ok) return NextResponse.json({ error: parsed.status === 413 ? "Guide payload is too large." : "Please submit a valid guide." }, { status: parsed.status, headers: { "Cache-Control": "no-store" } });
    const body = parsed.value;
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Please submit a valid guide." }, { status: 400 });
    const data = body as Record<string, unknown>;
    const title = typeof data.title === "string" ? data.title.trim().slice(0,240) : "";
    const prompt = typeof data.prompt === "string" ? data.prompt.trim().slice(0,4000) : "";
    const guide = data.guide;
    if (!title || !prompt || !guide || typeof guide !== "object" || Array.isArray(guide)) {
      return NextResponse.json({ error: "A valid guide is required." }, { status: 400 });
    }
    const guideData = guide as Record<string, unknown>;
    const steps = guideData.steps;
    const validSteps = Array.isArray(steps) && steps.length >= 1 && steps.length <= 30 &&
      steps.every((step) => !!step && typeof step === "object" && !Array.isArray(step) &&
        typeof (step as Record<string, unknown>).title === "string" &&
        (step as Record<string, unknown>).title !== "" &&
        typeof (step as Record<string, unknown>).detail === "string" &&
        (step as Record<string, unknown>).detail !== "" &&
        ((step as Record<string, unknown>).tip === undefined || typeof (step as Record<string, unknown>).tip === "string"));
    const validList = (value: unknown) => value === undefined ||
      (Array.isArray(value) && value.length <= 30 && value.every((item) => typeof item === "string" && item.length <= 1000));
    if (typeof guideData.title !== "string" || !guideData.title.trim() || guideData.title.length > 240 ||
        !validSteps || !validList(guideData.materials) || !validList(guideData.safety)) {
      return NextResponse.json({ error: "The guide format is invalid. Generate it again and retry." }, { status: 400 });
    }
    const db = await getDb();
    const now = new Date();
    const result = await db.collection("saved_tasks").insertOne({ userId: new ObjectId(user.id), title, prompt, guide, createdAt: now });
    return NextResponse.json({ task: { id: result.insertedId.toString(), title, prompt, guide, date: now } }, { status: 201 });
  } catch { return NextResponse.json({ error: "Could not save this guide." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
