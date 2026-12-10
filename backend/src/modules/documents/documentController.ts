import type { Request, Response } from "express";
import { ApiError } from "../../utils/apiError.js";
import { ApiResponse } from "../../utils/apiResponse.js";
import {
  abortDocumentUpload,
  cancelDocumentProcessing,
  completeDocumentUpload,
  deleteUserDocument,
  getDocumentById,
  getDocumentUploadStatus,
  getUserDocuments,
  initiateDocumentUpload,
  presignDocumentParts,
  recordDocumentParts,
  retryDocumentProcessing,
} from "./documentService.js";
import {
  completeUploadSchema,
  documentIdParamSchema,
  getInitiateUploadSchema,
  listDocumentsQuerySchema,
  presignPartsSchema,
  recordPartsSchema,
} from "./documentValidation.js";

function getAuthenticatedUserId(req: Request): string {
  if (!req.user) {
    throw ApiError.unauthorized("Authentication required.");
  }
  return req.user.userId;
}

/**
 * POST /api/v1/documents/upload/initiate
 */
export async function initiateUpload(
  req: Request,
  res: Response
): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const input = getInitiateUploadSchema().parse(req.body);
  const data = await initiateDocumentUpload(userId, input);

  ApiResponse.send(res, 201, data, "Multipart upload initiated.");
}

/**
 * POST /api/v1/documents/:id/parts/presign
 */
export async function presignParts(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = documentIdParamSchema.parse(req.params);
  const input = presignPartsSchema.parse(req.body);
  const data = await presignDocumentParts(userId, id, input);

  ApiResponse.send(res, 200, data, "Presigned part URLs generated.");
}

/**
 * POST /api/v1/documents/:id/parts/complete
 */
export async function recordParts(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = documentIdParamSchema.parse(req.params);
  const input = recordPartsSchema.parse(req.body);
  const data = await recordDocumentParts(userId, id, input);

  ApiResponse.send(res, 200, data, "Uploaded parts recorded.");
}

/**
 * GET /api/v1/documents/:id/upload-status
 */
export async function getUploadStatus(
  req: Request,
  res: Response
): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = documentIdParamSchema.parse(req.params);
  const data = await getDocumentUploadStatus(userId, id);

  ApiResponse.send(res, 200, data, "Upload status fetched.");
}

/**
 * POST /api/v1/documents/:id/complete
 */
export async function completeUpload(
  req: Request,
  res: Response
): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = documentIdParamSchema.parse(req.params);
  const input = completeUploadSchema.parse(req.body ?? {});
  const document = await completeDocumentUpload(userId, id, input);

  ApiResponse.send(
    res,
    200,
    { document },
    "Upload completed and document queued for processing."
  );
}

/**
 * POST /api/v1/documents/:id/abort
 */
export async function abortUpload(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = documentIdParamSchema.parse(req.params);
  await abortDocumentUpload(userId, id);

  ApiResponse.send(res, 200, null, "Multipart upload aborted.");
}

/**
 * GET /api/v1/documents
 */
export async function listDocuments(
  req: Request,
  res: Response
): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const query = listDocumentsQuerySchema.parse(req.query);
  const { items, pagination } = await getUserDocuments(userId, query);

  ApiResponse.send(
    res,
    200,
    { documents: items },
    "Documents fetched successfully.",
    { pagination }
  );
}

/**
 * GET /api/v1/documents/:id
 */
export async function getDocument(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = documentIdParamSchema.parse(req.params);
  const data = await getDocumentById(userId, id);

  ApiResponse.send(res, 200, data, "Document fetched successfully.");
}

/**
 * DELETE /api/v1/documents/:id
 */
export async function deleteDocument(
  req: Request,
  res: Response
): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = documentIdParamSchema.parse(req.params);
  await deleteUserDocument(userId, id);

  ApiResponse.send(res, 200, null, "Document deleted successfully.");
}

/**
 * POST /api/v1/documents/:id/retry
 */
export async function retryDocument(req: Request, res: Response): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = documentIdParamSchema.parse(req.params);
  const document = await retryDocumentProcessing(userId, id);

  ApiResponse.send(res, 200, { document }, "Document re-queued for processing.");
}

/**
 * POST /api/v1/documents/:id/cancel
 */
export async function cancelDocument(
  req: Request,
  res: Response
): Promise<void> {
  const userId = getAuthenticatedUserId(req);
  const { id } = documentIdParamSchema.parse(req.params);
  const document = await cancelDocumentProcessing(userId, id);

  ApiResponse.send(res, 200, { document }, "Document processing cancelled.");
}
