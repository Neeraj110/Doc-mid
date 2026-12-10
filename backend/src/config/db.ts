import mongoose, { type ClientSession } from "mongoose";

export interface MongoHealthStatus {
  status: "up" | "down";
  readyState: number;
  latencyMs?: number;
  error?: string;
}

let isConnected = false;

/**
 * Connects Mongoose to MongoDB with production pool settings.
 * Safe to call multiple times; reuses an existing active connection.
 */
export async function connectDB(): Promise<typeof mongoose> {
  if (isConnected && mongoose.connection.readyState === 1) {
    return mongoose;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not defined in environment variables.");
  }

  mongoose.set("strictQuery", true);

  mongoose.connection.on("connected", () => {
    isConnected = true;
    console.info("[MongoDB] Connected successfully");
  });

  mongoose.connection.on("disconnected", () => {
    isConnected = false;
    console.warn("[MongoDB] Disconnected");
  });

  mongoose.connection.on("error", (err) => {
    console.error("[MongoDB] Connection error:", err);
  });

  const conn = await mongoose.connect(uri, {
    maxPoolSize: 20,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });

  isConnected = true;
  return conn;
}

/**
 * Gracefully closes the MongoDB connection.
 */
export async function disconnectDB(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    isConnected = false;
    console.info("[MongoDB] Connection closed");
  }
}

/**
 * Pings MongoDB and returns connection health + latency for monitoring.
 */
export async function checkMongoHealth(): Promise<MongoHealthStatus> {
  const readyState = mongoose.connection.readyState;
  if (readyState !== 1 || !mongoose.connection.db) {
    return { status: "down", readyState };
  }

  const start = performance.now();
  try {
    await mongoose.connection.db.admin().ping();
    return {
      status: "up",
      readyState,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (error) {
    return {
      status: "down",
      readyState,
      error: error instanceof Error ? error.message : "Unknown MongoDB error",
    };
  }
}

function isUnsupportedTransactionError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes("Transaction numbers are only allowed on a replica set") ||
    message.includes("transactions are not supported") ||
    message.includes("Standalone")
  );
}

/**
 * Executes a callback inside a MongoDB transaction when supported (Atlas / replica set).
 * Falls back to non-transactional execution on standalone local `mongod`.
 */
export async function withMongoTransaction<T>(
  fn: (session?: ClientSession) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (error) {
    if (isUnsupportedTransactionError(error)) {
      return fn(undefined);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
