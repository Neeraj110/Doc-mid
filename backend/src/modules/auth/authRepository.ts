import { UserModel, type UserDocument } from "../../models/userModel.js";

export async function findUserByEmail(email: string) {
  return UserModel.findOne({ email }).lean();
}

export async function findUserByEmailWithAuth(
  email: string
): Promise<UserDocument | null> {
  return UserModel.findOne({ email }).select("+passwordHash +tokenVersion");
}

export async function findUserByIdWithTokens(
  userId: string
): Promise<UserDocument | null> {
  return UserModel.findById(userId).select("+refreshTokenHash +tokenVersion");
}

export async function findUserByGoogleIdOrEmail(
  googleId: string,
  email: string
): Promise<UserDocument | null> {
  return UserModel.findOne({
    $or: [{ googleId }, { email }],
  }).select("+tokenVersion");
}

export async function findUserProfileById(
  userId: string
): Promise<UserDocument | null> {
  return UserModel.findById(userId).select(
    "name email role authProvider avatarUrl storageUsedBytes documentCount createdAt updatedAt"
  );
}

export async function createStandardUser(data: {
  name: string;
  email: string;
  passwordHash: string;
}): Promise<UserDocument> {
  return UserModel.create({
    name: data.name,
    email: data.email,
    passwordHash: data.passwordHash,
    authProvider: "local",
    role: "user",
    tokenVersion: 0,
  });
}

export async function createGoogleUser(data: {
  name: string;
  email: string;
  googleId: string;
  avatarUrl?: string;
}): Promise<UserDocument> {
  return UserModel.create({
    name: data.name,
    email: data.email,
    authProvider: "google",
    googleId: data.googleId,
    avatarUrl: data.avatarUrl,
    role: "user",
    tokenVersion: 0,
  });
}

export async function linkGoogleAccount(
  userId: string,
  googleId: string,
  avatarUrl?: string
): Promise<void> {
  await UserModel.updateOne(
    { _id: userId },
    {
      $set: {
        googleId,
        ...(avatarUrl ? { avatarUrl } : {}),
      },
    }
  );
}

export async function updateRefreshTokenHash(
  userId: string,
  refreshTokenHash: string
): Promise<void> {
  await UserModel.findByIdAndUpdate(userId, { refreshTokenHash });
}

export async function revokeUserTokens(userId: string): Promise<void> {
  await UserModel.findByIdAndUpdate(userId, {
    $unset: { refreshTokenHash: 1 },
    $inc: { tokenVersion: 1 },
  });
}
