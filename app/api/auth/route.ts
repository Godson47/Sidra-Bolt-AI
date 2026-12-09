import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { getDb } from "@/lib/mongodb";
import { clearSession, createSession, getSessionUser } from "@/lib/auth";
import { hasTrustedOrigin, rateLimit, readJsonLimited } from "@/lib/security";

export const runtime = "nodejs";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const normalizeEmail = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : "";

export async function GET() {
  try {
    return NextResponse.json({ user: await getSessionUser() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Authentication service unavailable." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    if (!hasTrustedOrigin(request)) {
      return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    const quota = await rateLimit(request, "auth", 20);
    if (!quota.allowed) {
      return NextResponse.json({ error: "Too many authentication requests. Please wait and try again." }, {
        status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(quota.retryAfterSeconds) }
      });
    }
    const contentLength = Number(request.headers.get("content-length") || "0");
    if (Number.isFinite(contentLength) && contentLength > 16_384) {
      return NextResponse.json({ error: "Request is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }
    const parsed = await readJsonLimited(request, 16_384);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.status === 413 ? "Request is too large." : "Please submit a valid request." }, { status: parsed.status, headers: { "Cache-Control": "no-store" } });
    }
    const body: unknown = parsed.value;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Please submit a valid request." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const data = body as Record<string, unknown>;
    const action = String(data.action || "");
    if (action === "forgot") {
      const recoveryQuota = await rateLimit(request, "password-recovery", 3);
      if (!recoveryQuota.allowed) return NextResponse.json(
        { message: "If an account exists for that email, a password reset link is on its way." },
        { status: 200, headers: { "Cache-Control": "no-store", "Retry-After": String(recoveryQuota.retryAfterSeconds) } }
      );
    }

    if (action === "signout") {
      await clearSession();
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "forgot" && (!process.env.RESEND_API_KEY || !process.env.RESET_EMAIL_FROM)) {
      // Return the same response for every email address; never reveal whether an account exists.
      return NextResponse.json({ error: "Password recovery is temporarily unavailable. Please try again later." }, { status: 503 });
    }

    const db = await getDb();
    const users = db.collection("users");

    if (action === "signup") {
      const email = normalizeEmail(data.email);
      const password = typeof data.password === "string" ? data.password : "";
      const fullName = typeof data.fullName === "string" ? data.fullName.trim().slice(0, 100) : "";
      if (!email.includes("@") || password.length < 8 || !fullName) {
        return NextResponse.json({ error: "Enter your name, a valid email, and a password of at least 8 characters." }, { status: 400 });
      }
      if (await users.findOne({ email })) {
        return NextResponse.json({ error: "An account with this email already exists. Sign in instead." }, { status: 409 });
      }
      const now = new Date();
      const doc = { email, fullName, passwordHash: await bcrypt.hash(password, 12), createdAt: now, updatedAt: now };
      const result = await users.insertOne(doc);
      await createSession({ _id: result.insertedId, email, fullName });
      return NextResponse.json({ user: { id: result.insertedId.toString(), email, user_metadata: { full_name: fullName } } }, { status: 201, headers: { "Cache-Control": "no-store" } });
    }

    if (action === "signin") {
      const email = normalizeEmail(data.email);
      const password = typeof data.password === "string" ? data.password : "";
      const record = await users.findOne({ email });
      if (!record || typeof record.passwordHash !== "string" || !(await bcrypt.compare(password, record.passwordHash))) {
        return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
      }
      await createSession({ _id: record._id, email: record.email, fullName: record.fullName || "", sessionVersion: typeof record.sessionVersion === "number" ? record.sessionVersion : 0 });
      return NextResponse.json({ user: { id: record._id.toString(), email, user_metadata: { full_name: record.fullName || "" } } }, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "forgot") {
      const email = normalizeEmail(data.email);
      const record = await users.findOne({ email });
      // The public response is identical whether the account exists or email delivery succeeds.
      if (record) {
        const token = randomBytes(32).toString("hex");
        await users.updateOne(
          { _id: record._id },
          { $set: { resetTokenHash: hash(token), resetTokenExpires: new Date(Date.now() + 30 * 60 * 1000) } }
        );
        const appUrl = process.env.APP_URL || new URL(request.url).origin;
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: process.env.RESET_EMAIL_FROM,
            to: [email],
            subject: "Reset your SIDRA BOLT password",
            html: '<p>We received a request to reset your SIDRA BOLT password.</p><p><a href="' + appUrl + '/?reset=' + token + '">Choose a new password</a></p><p>This link expires in 30 minutes. If you did not request this, you can ignore this email.</p>'
          }),
          signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) {
          await users.updateOne({ _id: record._id }, { $unset: { resetTokenHash: "", resetTokenExpires: "" } });
          console.error("SIDRA password recovery email delivery failed.");
        }
      }
      return NextResponse.json(
        { message: "If an account exists for that email, a password reset link is on its way." },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (action === "reset") {
      const token = typeof data.token === "string" ? data.token : "";
      const password = typeof data.password === "string" ? data.password : "";
      if (token.length < 32 || password.length < 8) {
        return NextResponse.json({ error: "Use a valid reset link and a password of at least 8 characters." }, { status: 400 });
      }
      const record = await users.findOne({ resetTokenHash: hash(token), resetTokenExpires: { $gt: new Date() } });
      if (!record) {
        return NextResponse.json({ error: "This password reset link is invalid or has expired. Request a new one." }, { status: 400 });
      }
      const resetResult = await users.updateOne(
        { _id: record._id, resetTokenHash: hash(token), resetTokenExpires: { $gt: new Date() } },
        {
          $set: { passwordHash: await bcrypt.hash(password, 12), updatedAt: new Date() },
          $inc: { sessionVersion: 1 },
          $unset: { resetTokenHash: "", resetTokenExpires: "" },
        }
      );
      if (resetResult.modifiedCount !== 1) {
        return NextResponse.json({ error: "This password reset link is invalid or has expired. Request a new one." }, { status: 400 });
      }
      await clearSession();
      return NextResponse.json({ message: "Your password has been updated. You can now sign in." }, { headers: { "Cache-Control": "no-store" } });
    }

    return NextResponse.json({ error: "Unknown authentication action." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.error("SIDRA authentication request failed:", message.includes("MongoDB") || message.includes("AUTH_SECRET") ? message : "unexpected authentication error");
    return NextResponse.json({ error: "We couldn't complete that request. Please try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
