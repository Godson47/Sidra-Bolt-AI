import { MongoClient, type Db } from "mongodb";

const uri = process.env.MONGODB_URI;
declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}
let clientPromise: Promise<MongoClient> | undefined;
let indexesReady: Promise<void> | undefined;

export async function getDb(): Promise<Db> {
  if (!uri) throw new Error("MongoDB is not configured. Add MONGODB_URI in Vercel.");
  if (process.env.NODE_ENV === "development") {
    if (!global._mongoClientPromise) global._mongoClientPromise = new MongoClient(uri).connect();
    clientPromise = global._mongoClientPromise;
  } else if (!clientPromise) {
    clientPromise = new MongoClient(uri).connect();
  }
  const client = await clientPromise!;
  const db = client.db(process.env.MONGODB_DB_NAME || "sidra_bolt");
  if (!indexesReady) {
    indexesReady = Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true, name: "users_email_unique" }),
      db.collection("saved_tasks").createIndex({ userId: 1, createdAt: -1 }, { name: "saved_tasks_user_created" }),
      db.collection("users").createIndex({ resetTokenHash: 1 }, { sparse: true, name: "users_reset_token" }),
      db.collection("api_rate_limits").createIndex({ key: 1, windowStart: 1 }, { unique: true, name: "api_rate_limit_bucket_unique" }),
      db.collection("api_rate_limits").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "api_rate_limit_ttl" })
    ]).then(() => undefined);
  }
  await indexesReady;
  return db;
}
