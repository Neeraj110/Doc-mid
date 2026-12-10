import type { UserRole } from "../../models/userModel.js";

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthUserDto { // Data Transfer Object
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthResult extends TokenPair {
  user: AuthUserDto;
}

export interface UserProfileDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  storageUsedBytes: number;
  documentCount: number;
  createdAt: Date;
  updatedAt: Date;
}
