import crypto from "node:crypto";
import jwt, { type SignOptions } from "jsonwebtoken";
import type { UserRole } from "../models/userModel.js";

export interface AccessTokenPayload {
  userId: string;
  role: UserRole;
  tokenVersion: number;
}

export interface RefreshTokenPayload {
  userId: string;
  tokenVersion: number;
}

function getRequiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`${key} is not defined in environment variables.`);
  }
  return value;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const secret = getRequiredEnv("JWT_ACCESS_SECRET");
  const expiresIn = (process.env.JWT_ACCESS_EXPIRES_IN ||
    "15m") as SignOptions["expiresIn"];

  return jwt.sign(payload, secret, { expiresIn });
}

export function signRefreshToken(payload: RefreshTokenPayload): string {
  const secret = getRequiredEnv("JWT_REFRESH_SECRET");
  const expiresIn = (process.env.JWT_REFRESH_EXPIRES_IN ||
    "7d") as SignOptions["expiresIn"];

  return jwt.sign(payload, secret, { expiresIn });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const secret = getRequiredEnv("JWT_ACCESS_SECRET");
  return jwt.verify(token, secret) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const secret = getRequiredEnv("JWT_REFRESH_SECRET");
  return jwt.verify(token, secret) as RefreshTokenPayload;
}

/**
 * SHA-256 hashes a JWT refresh token before storing in MongoDB.
 * Avoids bcrypt's 72-byte input limit while keeping lookup & rotation fast.
 */
export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
