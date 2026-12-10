import { Router, type Router as ExpressRouter } from "express";
import { authenticate, requireAdmin } from "../../middlewares/authMiddleware.js";
import {
  aiAnalytics,
  costAnalytics,
  dashboard,
  deleteDocument,
  listDocuments,
  listJobs,
  listUsers,
  retryJob,
  systemHealth,
  updateUserStatus,
} from "./adminController.js";

const adminRouter: ExpressRouter = Router();

adminRouter.use(authenticate, requireAdmin);

adminRouter.get("/dashboard", dashboard);
adminRouter.get("/users", listUsers);
adminRouter.patch("/users/:id/status", updateUserStatus);
adminRouter.get("/documents", listDocuments);
adminRouter.delete("/documents/:id", deleteDocument);
adminRouter.get("/jobs", listJobs);
adminRouter.post("/jobs/:jobId/retry", retryJob);
adminRouter.get("/analytics/ai", aiAnalytics);
adminRouter.get("/analytics/costs", costAnalytics);
adminRouter.get("/health", systemHealth);

export default adminRouter;
