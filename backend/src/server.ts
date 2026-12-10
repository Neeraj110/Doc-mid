import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import passport from "passport";
import { checkMongoHealth, connectDB, disconnectDB } from "./config/db.js";
import { getAppConfig } from "./config/env.js";
import { configurePassport } from "./config/passport.js";
import { disconnectRedis, getRedisClient } from "./config/redis.js";
import { ensureVectorIndexes } from "./config/vectorDb.js";
import { closeDocumentIngestionQueue } from "./infrastructure/queue/documentQueue.js";
import { checkRedisHealth } from "./infrastructure/queue/redisConnection.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorMiddleware.js";
import adminRouter from "./modules/admin/adminRoutes.js";
import authRouter from "./modules/auth/authRoutes.js";
import chatRouter from "./modules/chat/chatRoutes.js";
import documentRouter from "./modules/documents/documentRoutes.js";
import { ApiResponse } from "./utils/apiResponse.js";
import {
  getWorkerHealth,
  startDocumentWorker,
  stopDocumentWorker,
} from "./workers/documentWorker.js";
import { startOutboxRelay, stopOutboxRelay } from "./workers/outboxRelay.js";

const app = express();
const PORT = Number(process.env.PORT || 5000);

app.set("trust proxy", 1);

const allowedOrigins = (
  process.env.CLIENT_URL || "http://localhost:3000,http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
configurePassport();
app.use(passport.initialize());

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/documents", documentRouter);
app.use("/api/v1/chats", chatRouter);
app.use("/api/v1/admin", adminRouter);

app.get("/health", async (_req, res) => {
  const [mongodb, redis] = await Promise.all([
    checkMongoHealth(),
    checkRedisHealth(),
  ]);
  const worker = getWorkerHealth();
  const isHealthy = mongodb.status === "up" && redis.status === "up";
  const statusCode = mongodb.status === "up" ? 200 : 503;

  ApiResponse.send(
    res,
    statusCode,
    { services: { mongodb, redis, worker } },
    isHealthy ? "Service healthy" : "Service degraded"
  );
});

app.use(notFoundHandler);
app.use(errorHandler);

async function bootstrap(): Promise<void> {
  getAppConfig();
  await connectDB();
  await ensureVectorIndexes();
  getRedisClient();
  startDocumentWorker();
  startOutboxRelay();

  const server = app.listen(PORT, () => {
    console.info(`[Server] Listening on port ${PORT}`);
  });

  const shutdown = async () => {
    console.info("[Server] Shutting down gracefully...");
    stopOutboxRelay();
    server.close(async () => {
      await Promise.all([
        stopDocumentWorker(),
        closeDocumentIngestionQueue(),
        disconnectDB(),
        disconnectRedis(),
      ]);
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  console.error("[Server] Failed to start:", err);
  process.exit(1);
});
