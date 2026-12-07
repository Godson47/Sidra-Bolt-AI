import { MongoClient, type Db } from "mongodb";

const uri = process.env.MONGODB_URI;
if (!uri) {
  // Keep module import safe during build; routes return a clear configuration error.
}
declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}
let clientPromise: Promise<MongoClient> | undefined;
export async function getDb(): Promise<Db> {
  if (!uri) throw new Error("MongoDB is not configured. Add MONGODB_URI in Vercel.");
  if (process.env.NODE_ENV === "development") {
    if (!global._mongoClientPromise) global._mongoClientPromise = new MongoClient(uri).connect();
    clientPromise = global._mongoClientPromise;
  } else if (!clientPromise) {
    clientPromise = new MongoClient(uri).connect();
  }
  const client = await clientPromise!;
  return client.db(process.env.MONGODB_DB_NAME || "sidra_bolt");
}
