import { Router, type Router as ExpressRouter } from "express";
import { authenticate } from "../../middlewares/authMiddleware.js";
import {
  abortUpload,
  cancelDocument,
  completeUpload,
  deleteDocument,
  getDocument,
  getUploadStatus,
  initiateUpload,
  listDocuments,
  presignParts,
  recordParts,
  retryDocument,
} from "./documentController.js";

const documentRouter: ExpressRouter = Router();

documentRouter.use(authenticate);

// Multipart upload lifecycle
documentRouter.post("/upload/initiate", initiateUpload);
documentRouter.post("/:id/parts/presign", presignParts);
documentRouter.post("/:id/parts/complete", recordParts);
documentRouter.get("/:id/upload-status", getUploadStatus);
documentRouter.post("/:id/complete", completeUpload);
documentRouter.post("/:id/abort", abortUpload);

// Document management
documentRouter.get("/", listDocuments);
documentRouter.get("/:id", getDocument);
documentRouter.delete("/:id", deleteDocument);
documentRouter.post("/:id/retry", retryDocument);
documentRouter.post("/:id/cancel", cancelDocument);

export default documentRouter;
