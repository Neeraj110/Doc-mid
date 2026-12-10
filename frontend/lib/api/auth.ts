import { apiFetch, setAccessToken } from "./client";
import type { AuthResponse, User } from "./types";

export async function login(
  email: string,
  password: string
): Promise<AuthResponse> {
  const result = await apiFetch<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
    skipAuth: true,
    skipRefresh: true,
  });

  setAccessToken(result.accessToken);
  return result;
}

export async function register(
  name: string,
  email: string,
  password: string
): Promise<AuthResponse> {
  const result = await apiFetch<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
    skipAuth: true,
    skipRefresh: true,
  });

  setAccessToken(result.accessToken);
  return result;
}

export async function logout(): Promise<void> {
  try {
    await apiFetch<null>("/auth/logout", {
      method: "POST",
      skipRefresh: true,
    });
  } finally {
    setAccessToken(null);
  }
}

export async function getMe(): Promise<User> {
  const res = await apiFetch<{ user?: User & { _id?: string } } & User & { _id?: string }>(
    "/auth/me",
    {
      method: "GET",
    }
  );
  const rawUser = res.user ?? res;
  return {
    id: rawUser.id || rawUser._id || "",
    name: rawUser.name,
    email: rawUser.email,
    role: rawUser.role,
  };
}
