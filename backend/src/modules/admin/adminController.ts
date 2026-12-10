import type { Request, Response } from "express";
import { ApiError } from "../../utils/apiError.js";
import { ApiResponse } from "../../utils/apiResponse.js";
import {
  deleteAdminDocument,
  getAdminAiAnalytics,
  getAdminCostAnalytics,
  getAdminDashboard,
  getAdminDocuments,
  getAdminJobs,
  getAdminSystemHealth,
  getAdminUsers,
  retryAdminFailedJob,
  setAdminUserStatus,
} from "./adminService.js";
import {
  adminDocIdParamSchema,
  adminDocumentsQuerySchema,
  adminJobIdParamSchema,
  adminJobsQuerySchema,
  adminUserIdParamSchema,
  adminUsersQuerySchema,
  analyticsQuerySchema,
  updateUserStatusSchema,
} from "./adminValidation.js";

export async function dashboard(_req: Request, res: Response): Promise<void> {
  const data = await getAdminDashboard();
  ApiResponse.send(res, 200, data, "Admin dashboard metrics fetched.");
}

export async function listUsers(req: Request, res: Response): Promise<void> {
  const query = adminUsersQuerySchema.parse(req.query);
  const { users, pagination } = await getAdminUsers(query);
  ApiResponse.send(res, 200, { users }, "Users fetched.", { pagination });
}

export async function updateUserStatus(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) throw ApiError.unauthorized("Authentication required.");
  const { id } = adminUserIdParamSchema.parse(req.params);
  const input = updateUserStatusSchema.parse(req.body);
  const user = await setAdminUserStatus(req.user.userId, id, input);
  ApiResponse.send(
    res,
    200,
    { user },
    input.isActive ? "User activated." : "User blocked."
  );
}

export async function listDocuments(
  req: Request,
  res: Response
): Promise<void> {
  const query = adminDocumentsQuerySchema.parse(req.query);
  const { documents, pagination } = await getAdminDocuments(query);
  ApiResponse.send(res, 200, { documents }, "Documents fetched.", {
    pagination,
  });
}

export async function deleteDocument(
  req: Request,
  res: Response
): Promise<void> {
  const { id } = adminDocIdParamSchema.parse(req.params);
  await deleteAdminDocument(id);
  ApiResponse.send(res, 200, null, "Document deleted by admin.");
}

export async function listJobs(req: Request, res: Response): Promise<void> {
  const query = adminJobsQuerySchema.parse(req.query);
  const data = await getAdminJobs(query);
  ApiResponse.send(res, 200, data, "BullMQ jobs fetched.");
}

export async function retryJob(req: Request, res: Response): Promise<void> {
  const { jobId } = adminJobIdParamSchema.parse(req.params);
  const data = await retryAdminFailedJob(jobId);
  ApiResponse.send(res, 200, data, "Failed job queued for retry.");
}

export async function aiAnalytics(req: Request, res: Response): Promise<void> {
  const { days } = analyticsQuerySchema.parse(req.query);
  const data = await getAdminAiAnalytics(days);
  ApiResponse.send(res, 200, data, "AI analytics fetched.");
}

export async function costAnalytics(
  req: Request,
  res: Response
): Promise<void> {
  const { days } = analyticsQuerySchema.parse(req.query);
  const data = await getAdminCostAnalytics(days);
  ApiResponse.send(res, 200, data, "Cost analytics fetched.");
}

export async function systemHealth(_req: Request, res: Response): Promise<void> {
  const data = await getAdminSystemHealth();
  const statusCode = data.status === "healthy" ? 200 : 503;
  ApiResponse.send(res, statusCode, data, "System health checked.");
}
