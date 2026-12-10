import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { ApiError } from "../utils/apiError.js";

/**
 * Catches unmatched routes and forwards a 404 ApiError to the global error handler.
 */
export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Global Express error-handling middleware.
 * Normalizes ApiError, ZodError, Mongoose, and JWT errors into a consistent JSON response.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  let statusCode = 500;
  let message = "Internal server error.";
  let errors: unknown;

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    errors = err.errors;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = "Validation failed.";
    errors = err.flatten().fieldErrors;
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = "Database validation failed.";
    errors = Object.fromEntries(
      Object.entries(err.errors).map(([field, val]) => [field, val.message])
    );
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid ${err.path}: ${String(err.value)}`;
  } else if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  ) {
    statusCode = 409;
    const keyValue = (err as { keyValue?: Record<string, unknown> }).keyValue;
    const fields = keyValue ? Object.keys(keyValue).join(", ") : "field";
    message = `Duplicate value for ${fields}.`;
  } else if (
    err instanceof jwt.JsonWebTokenError ||
    err instanceof jwt.TokenExpiredError
  ) {
    statusCode = 401;
    message = "Invalid or expired token.";
  } else if (err instanceof Error) {
    message = err.message || message;
  }

  if (statusCode >= 500) {
    console.error("[Error]", err);
  }

  const isDev = process.env.NODE_ENV === "development";

  res.status(statusCode).json({
    statusCode,
    success: false,
    message,
    ...(errors !== undefined ? { errors } : {}),
    ...(isDev && err instanceof Error ? { stack: err.stack } : {}),
  });
}
