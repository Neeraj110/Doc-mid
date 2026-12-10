import mongoose, { type Document, type Model, Schema } from "mongoose";

export type UserRole = "user" | "admin";
export type AuthProvider = "local" | "google";

export interface IUser {
  name: string;
  email: string;
  passwordHash?: string;
  authProvider: AuthProvider;
  googleId?: string;
  avatarUrl?: string;
  role: UserRole;
  isActive: boolean;
  blockedAt?: Date;
  blockedReason?: string;
  refreshTokenHash?: string;
  tokenVersion: number;
  storageUsedBytes: number;
  reservedStorageBytes: number;
  documentCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = IUser & Document;

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: false,
      select: false,
    },
    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local",
    },
    googleId: {
      type: String,
      trim: true,
    },
    avatarUrl: {
      type: String,
      trim: true,
    },
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
      // Never expose `role` to public signup DTOs; promote admins only via a secure CLI/seed script
      immutable: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    blockedAt: {
      type: Date,
    },
    blockedReason: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    refreshTokenHash: {
      type: String,
      select: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      select: false,
    },
    storageUsedBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    reservedStorageBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    documentCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false, 
  }
);

userSchema.index({ role: 1 });
userSchema.index({ googleId: 1 }, { unique: true, sparse: true });

export const UserModel: Model<IUser> =
  mongoose.models.User ?? mongoose.model<IUser>("User", userSchema);
