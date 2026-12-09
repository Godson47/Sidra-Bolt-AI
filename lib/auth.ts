import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb";

const COOKIE = "sidra_session";
const secret = () => {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters.");
  return new TextEncoder().encode(value);
};
export type SessionUser = { id: string; email: string; user_metadata: { full_name: string } };
export async function createSession(user: { _id: ObjectId; email: string; fullName: string; sessionVersion?: number }) {
  const token = await new SignJWT({ email: user.email, fullName: user.fullName, sv: user.sessionVersion ?? 0 })
    .setProtectedHeader({ alg: "HS256" }).setSubject(user._id.toString())
    .setIssuedAt().setExpirationTime("7d").sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
}
export async function clearSession() {
  const jar = await cookies();
  jar.set(COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const token = (await cookies()).get(COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub || typeof payload.email !== "string" || !ObjectId.isValid(payload.sub)) return null;
    const tokenVersion = typeof payload.sv === "number" && Number.isSafeInteger(payload.sv) ? payload.sv : 0;
    const db = await getDb();
    const record = await db.collection("users").findOne(
      { _id: new ObjectId(payload.sub), email: payload.email },
      { projection: { sessionVersion: 1 } },
    );
    if (!record || (typeof record.sessionVersion === "number" ? record.sessionVersion : 0) !== tokenVersion) return null;
    return { id: payload.sub, email: payload.email, user_metadata: { full_name: typeof payload.fullName === "string" ? payload.fullName : "" } };
  } catch { return null; }
}
export async function requireUser() {
  const user = await getSessionUser();
  if (!user || !ObjectId.isValid(user.id)) return null;
  const db = await getDb();
  const record = await db.collection("users").findOne({ _id: new ObjectId(user.id), email: user.email }, { projection: { passwordHash: 0, resetTokenHash: 0 } });
  if (!record) return null;
  return { ...user, id: record._id.toString(), user_metadata: { full_name: String(record.fullName || "") } };
}
