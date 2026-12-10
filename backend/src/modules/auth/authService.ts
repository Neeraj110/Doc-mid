import bcrypt from "bcryptjs";
import type { UserRole } from "../../models/userModel.js";
import { ApiError } from "../../utils/apiError.js";
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../../utils/jwt.js";
import {
  createGoogleUser,
  createStandardUser,
  findUserByEmail,
  findUserByEmailWithAuth,
  findUserByGoogleIdOrEmail,
  findUserByIdWithTokens,
  findUserProfileById,
  linkGoogleAccount,
  revokeUserTokens,
  updateRefreshTokenHash,
} from "./authRepository.js";
import type {
  AuthResult,
  LoginInput,
  RegisterInput,
  TokenPair,
  UserProfileDto,
} from "./authTypes.js";

const BCRYPT_SALT_ROUNDS = 12;

function isMongoDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function issueTokenPair(
  userId: string,
  role: UserRole,
  tokenVersion: number
): TokenPair {
  const accessToken = signAccessToken({ userId, role, tokenVersion });
  const refreshToken = signRefreshToken({ userId, tokenVersion });
  return { accessToken, refreshToken };
}

export async function registerUser(input: RegisterInput): Promise<AuthResult> {
  const existing = await findUserByEmail(input.email);
  if (existing) {
    throw ApiError.conflict("Email is already registered.");
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);

  let user;
  try {
    user = await createStandardUser({
      name: input.name,
      email: input.email,
      passwordHash,
    });
  } catch (error) {
    // Handle race conditions where two concurrent signups pass the initial lookup
    if (isMongoDuplicateKeyError(error)) {
      throw ApiError.conflict("Email is already registered.");
    }
    throw error;
  }

  const userId = user._id.toString();
  const tokens = issueTokenPair(userId, user.role, user.tokenVersion);
  await updateRefreshTokenHash(userId, hashToken(tokens.refreshToken));

  return {
    ...tokens,
    user: {
      id: userId,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}

export async function loginUser(input: LoginInput): Promise<AuthResult> {
  const user = await findUserByEmailWithAuth(input.email);
  if (!user) {
    throw ApiError.unauthorized("Invalid email or password.");
  }

  if (!user.isActive) {
    throw ApiError.forbidden("Your account has been suspended.");
  }

  if (!user.passwordHash) {
    throw ApiError.unauthorized(
      "This account uses Google Sign-In. Please continue with Google."
    );
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw ApiError.unauthorized("Invalid email or password.");
  }

  const userId = user._id.toString();
  const tokens = issueTokenPair(userId, user.role, user.tokenVersion);
  await updateRefreshTokenHash(userId, hashToken(tokens.refreshToken));

  return {
    ...tokens,
    user: {
      id: userId,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}

export async function authenticateGoogleProfile(profile: {
  googleId: string;
  email: string;
  name: string;
  avatarUrl?: string;
}): Promise<{
  userId: string;
  role: UserRole;
  email: string;
  name: string;
}> {
  let user = await findUserByGoogleIdOrEmail(profile.googleId, profile.email);

  if (user) {
    if (!user.isActive) {
      throw ApiError.forbidden("Your account has been suspended.");
    }

    if (!user.googleId) {
      await linkGoogleAccount(
        user._id.toString(),
        profile.googleId,
        profile.avatarUrl
      );
    }
  } else {
    try {
      user = await createGoogleUser(profile);
    } catch (error) {
      if (isMongoDuplicateKeyError(error)) {
        user = await findUserByGoogleIdOrEmail(profile.googleId, profile.email);
      } else {
        throw error;
      }
    }

    if (!user) {
      throw new Error("Failed to create or locate Google user account.");
    }
  }

  return {
    userId: user._id.toString(),
    role: user.role,
    email: user.email,
    name: user.name,
  };
}

export async function issueGoogleSessionTokens(userId: string): Promise<TokenPair> {
  const user = await findUserByIdWithTokens(userId);
  if (!user) {
    throw ApiError.unauthorized("User not found.");
  }
  if (!user.isActive) {
    throw ApiError.forbidden("Your account has been suspended.");
  }

  const tokens = issueTokenPair(userId, user.role, user.tokenVersion);
  await updateRefreshTokenHash(userId, hashToken(tokens.refreshToken));
  return tokens;
}

export async function rotateRefreshToken(
  incomingToken: string
): Promise<TokenPair> {
  let decoded: { userId: string; tokenVersion: number };
  try {
    decoded = verifyRefreshToken(incomingToken);
  } catch {
    throw ApiError.unauthorized("Invalid or expired refresh token.");
  }

  const user = await findUserByIdWithTokens(decoded.userId);
  if (!user) {
    throw ApiError.unauthorized("User not found.");
  }

  if (!user.isActive) {
    await revokeUserTokens(user._id.toString());
    throw ApiError.forbidden("Your account has been suspended.");
  }

  const incomingHash = hashToken(incomingToken);
  const isVersionMatch = user.tokenVersion === decoded.tokenVersion;
  const isHashMatch = user.refreshTokenHash === incomingHash;

  // Reuse or tampering detected: revoke all active sessions immediately.
  if (!isVersionMatch || !isHashMatch) {
    await revokeUserTokens(user._id.toString());
    throw ApiError.unauthorized(
      "Refresh token reuse detected. Please log in again."
    );
  }

  const userId = user._id.toString();
  const tokens = issueTokenPair(userId, user.role, user.tokenVersion);
  await updateRefreshTokenHash(userId, hashToken(tokens.refreshToken));

  return tokens;
}

export async function logoutUser(userId: string): Promise<void> {
  await revokeUserTokens(userId);
}

export async function getUserProfile(userId: string): Promise<UserProfileDto> {
  const user = await findUserProfileById(userId);
  if (!user) {
    throw ApiError.notFound("User not found.");
  }

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    storageUsedBytes: user.storageUsedBytes,
    documentCount: user.documentCount,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
