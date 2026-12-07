import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { requireUser } from "@/lib/auth";
export const runtime = "nodejs";
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    if (!user) return NextResponse.json({ error: "Sign in to manage saved guides." }, { status: 401 });
    const { id } = await context.params;
    if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid guide id." }, { status: 400 });
    const db = await getDb();
    const result = await db.collection("saved_tasks").deleteOne({ _id: new ObjectId(id), userId: new ObjectId(user.id) });
    return NextResponse.json({ deleted: result.deletedCount === 1 });
  } catch { return NextResponse.json({ error: "Could not delete the saved guide." }, { status: 503 }); }
}
