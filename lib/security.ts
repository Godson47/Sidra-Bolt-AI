import { createHmac } from "node:crypto";
import type { NextRequest } from "next/server";
import { getDb } from "@/lib/mongodb";

export function hasTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const expected = new URL(request.url).origin;
    return new URL(origin).origin === expected;
  } catch {
    return false;
  }
}

export async function rateLimit(
  request: Request,
  scope: string,
  limit: number,
  windowMs = 60_000,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const headers = request.headers;
  const rawIp = headers.get("x-real-ip") ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    // Fail closed rather than expose expensive endpoints without a limiter.
    return { allowed: false, retryAfterSeconds: 60 };
  }

  const key = createHmac("sha256", secret)
    .update(scope + ":" + rawIp)
    .digest("hex");
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
  const expiresAt = new Date(windowStart.getTime() + windowMs * 2);
  const db = await getDb();
  const collection = db.collection("api_rate_limits");

  try {
    const row = await collection.findOneAndUpdate(
      { key, windowStart },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, returnDocument: "after", projection: { count: 1 } },
    );
    const count = typeof row?.count === "number" ? row.count : limit + 1;
    return {
      allowed: count <= limit,
      retryAfterSeconds: Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now) / 1000)),
    };
  } catch (error) {
    // Concurrent first requests may race on the unique bucket index.
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      const row = await collection.findOneAndUpdate(
        { key, windowStart },
        { $inc: { count: 1 } },
        { returnDocument: "after", projection: { count: 1 } },
      );
      const count = typeof row?.count === "number" ? row.count : limit + 1;
      return {
        allowed: count <= limit,
        retryAfterSeconds: Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now) / 1000)),
      };
    }
    throw error;
  }
}

export async function readJsonLimited(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413 }> {
  if (!request.body) return { ok: false, status: 400 };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400 };
  } finally {
    reader.releaseLock();
  }
  try {
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) as unknown };
  } catch {
    return { ok: false, status: 400 };
  }
}
