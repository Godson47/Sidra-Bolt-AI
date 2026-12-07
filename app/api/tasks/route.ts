import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { requireUser } from "@/lib/auth";
export const runtime = "nodejs";
export async function GET() {
  try {
    const user = await requireUser();
    if (!user) return NextResponse.json({ error: "Sign in to view saved guides." }, { status: 401 });
    const db = await getDb();
    const rows = await db.collection("saved_tasks").find({ userId: new ObjectId(user.id) }).sort({ createdAt: -1 }).limit(100).toArray();
    return NextResponse.json({ tasks: rows.map(r => ({ id: r._id.toString(), title: r.title, prompt: r.prompt, guide: r.guide, date: r.createdAt })) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load saved guides." }, { status: 503 }); }
}
export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!user) return NextResponse.json({ error: "Sign in to save guides." }, { status: 401 });
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim().slice(0,240) : "";
    const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0,4000) : "";
    const guide = body.guide;
    if (!title || !prompt || !guide || !Array.isArray(guide.steps) || !guide.steps.length) return NextResponse.json({ error: "A valid guide is required." }, { status: 400 });
    const db = await getDb();
    const now = new Date();
    const result = await db.collection("saved_tasks").insertOne({ userId: new ObjectId(user.id), title, prompt, guide, createdAt: now });
    return NextResponse.json({ task: { id: result.insertedId.toString(), title, prompt, guide, date: now } }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save this guide." }, { status: 503 }); }
}
