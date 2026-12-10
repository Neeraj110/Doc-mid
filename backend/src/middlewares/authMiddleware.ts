import type { NextFunction, Request, Response } from "express";
import { UserModel, type UserRole } from "../models/userModel.js";
import { ApiError } from "../utils/apiError.js";
import { verifyAccessToken } from "../utils/jwt.js";

export interface AuthenticatedUser {
  userId: string;
  role: UserRole;
  email: string;
  name: string;
}

declare global {
  namespace Express {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface User extends AuthenticatedUser {}
  }
}

/**
 * Verifies the Bearer access token and ensures the user's tokenVersion is still valid.
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : undefined;

  const token = bearerToken || (req.cookies?.accessToken as string | undefined);

  if (!token) {
    return next(ApiError.unauthorized("Authentication required."));
  }

  try {
    const decoded = verifyAccessToken(token);
    const user = await UserModel.findById(decoded.userId).select(
      "+tokenVersion name email role isActive"
    );

    if (!user || user.tokenVersion !== decoded.tokenVersion) {
      return next(ApiError.unauthorized("Invalid or revoked access token."));
    }

    if (!user.isActive) {
      return next(ApiError.forbidden("Your account has been suspended."));
    }

    req.user = {
      userId: user._id.toString(),
      role: user.role,
      email: user.email,
      name: user.name,
    };

    next();
  } catch {
    next(ApiError.unauthorized("Invalid or expired access token."));
  }
}

/**
 * Restricts route access to users with the `admin` role.
 * Must be used after `authenticate`.
 */
export function requireAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    return next(ApiError.unauthorized("Authentication required."));
  }

  if (req.user.role !== "admin") {
    return next(ApiError.forbidden("Admin access required."));
  }

  next();
}
