import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import bcrypt from "bcryptjs";
import { getDb } from "@/lib/mongodb";
import { clearSession, createSession, getSessionUser } from "@/lib/auth";

export const runtime = "nodejs";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const normalizeEmail = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : "";
export async function GET() {
  try { return NextResponse.json({ user: await getSessionUser() }, { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Authentication service unavailable." }, { status: 503 }); }
}
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = String(body.action || "");
    const db = await getDb();
    const users = db.collection("users");
    if (action === "signout") { await clearSession(); return NextResponse.json({ ok: true }); }
    if (action === "signup") {
      const email = normalizeEmail(body.email), password = typeof body.password === "string" ? body.password : "", fullName = typeof body.fullName === "string" ? body.fullName.trim().slice(0,100) : "";
      if (!email.includes("@") || password.length < 8 || !fullName) return NextResponse.json({ error: "Enter your name, a valid email, and a password of at least 8 characters." }, { status: 400 });
      if (await users.findOne({ email })) return NextResponse.json({ error: "An account with this email already exists. Sign in instead." }, { status: 409 });
      const now = new Date();
      const doc = { email, fullName, passwordHash: await bcrypt.hash(password, 12), createdAt: now, updatedAt: now };
      const result = await users.insertOne(doc);
      await createSession({ _id: result.insertedId, email, fullName });
      return NextResponse.json({ user: { id: result.insertedId.toString(), email, user_metadata: { full_name: fullName } } }, { status: 201 });
    }
    if (action === "signin") {
      const email = normalizeEmail(body.email), password = typeof body.password === "string" ? body.password : "";
      const record = await users.findOne({ email });
      if (!record || typeof record.passwordHash !== "string" || !(await bcrypt.compare(password, record.passwordHash))) return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
      await createSession({ _id: record._id, email: record.email, fullName: record.fullName || "" });
      return NextResponse.json({ user: { id: record._id.toString(), email, user_metadata: { full_name: record.fullName || "" } } });
    }
    if (action === "forgot") {
      const email = normalizeEmail(body.email), record = await users.findOne({ email });
      // Always return the same message to avoid exposing whether an account exists.
      if (record) {
        const token = randomBytes(32).toString("hex");
        await users.updateOne({ _id: record._id }, { $set: { resetTokenHash: hash(token), resetTokenExpires: new Date(Date.now() + 30 * 60 * 1000) } });
        const appUrl = process.env.APP_URL || new URL(request.url).origin;
        const resendKey = process.env.RESEND_API_KEY;
        const from = process.env.RESET_EMAIL_FROM;
        if (!resendKey || !from) return NextResponse.json({ error: "Password recovery email is not configured yet. Set RESEND_API_KEY and RESET_EMAIL_FROM in Vercel." }, { status: 503 });
        const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + resendKey, "Content-Type": "application/json" }, body: JSON.stringify({ from, to: [email], subject: "Reset your SIDRA BOLT password", html: '<p>We received a request to reset your SIDRA BOLT password.</p><p><a href="' + appUrl + '/?reset=' + token + '">Choose a new password</a></p><p>This link expires in 30 minutes. If you did not request this, you can ignore this email.</p>' }) });
        if (!response.ok) return NextResponse.json({ error: "We couldn't send the recovery email. Check your email service settings and try again." }, { status: 502 });
      }
      return NextResponse.json({ message: "If an account exists for that email, a password reset link is on its way." });
    }
    if (action === "reset") {
      const token = typeof body.token === "string" ? body.token : "", password = typeof body.password === "string" ? body.password : "";
      if (token.length < 32 || password.length < 8) return NextResponse.json({ error: "Use a valid reset link and a password of at least 8 characters." }, { status: 400 });
      const record = await users.findOne({ resetTokenHash: hash(token), resetTokenExpires: { $gt: new Date() } });
      if (!record) return NextResponse.json({ error: "This password reset link is invalid or has expired. Request a new one." }, { status: 400 });
      await users.updateOne({ _id: record._id }, { $set: { passwordHash: await bcrypt.hash(password, 12), updatedAt: new Date() }, $unset: { resetTokenHash: "", resetTokenExpires: "" } });
      await clearSession();
      return NextResponse.json({ message: "Your password has been updated. You can now sign in." });
    }
    return NextResponse.json({ error: "Unknown authentication action." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Authentication service unavailable.";
    return NextResponse.json({ error: message.includes("MongoDB") || message.includes("AUTH_SECRET") ? message : "We couldn't complete that request. Please try again." }, { status: 503 });
  }
}
