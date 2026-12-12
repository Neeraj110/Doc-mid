import type { ApiErrorShape } from "./types";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1"
).replace(/\/$/, "");

// Access token kept strictly in memory (never localStorage).
let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly fields?: Record<string, string>;

  constructor(status: number, error: ApiErrorShape) {
    super(error.message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = error.code;
    this.fields = error.fields;
  }
}

const USE_SAME_ORIGIN_AUTH_PROXY =
  process.env.NEXT_PUBLIC_USE_AUTH_PROXY === "true";

export function getApiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (USE_SAME_ORIGIN_AUTH_PROXY && normalized.startsWith("/auth")) {
    return `/api/v1${normalized}`;
  }
  return `${API_BASE_URL}${normalized}`;
}

async function parseErrorResponse(res: Response): Promise<ApiErrorShape> {
  try {
    const json = (await res.json()) as Record<string, unknown>;

    if (json && typeof json.error === "object" && json.error !== null) {
      const errObj = json.error as Record<string, unknown>;
      return {
        code: typeof errObj.code === "string" ? errObj.code : `HTTP_${res.status}`,
        message:
          typeof errObj.message === "string"
            ? errObj.message
            : res.statusText || "Request failed",
        fields:
          typeof errObj.fields === "object" && errObj.fields !== null
            ? (errObj.fields as Record<string, string>)
            : undefined,
      };
    }

    const rawErrors = json.errors as Record<string, string[] | string> | undefined;
    const fields = rawErrors
      ? Object.fromEntries(
          Object.entries(rawErrors).map(([key, val]) => [
            key,
            Array.isArray(val) ? val[0] || "Invalid value" : String(val),
          ])
        )
      : undefined;

    return {
      code: `HTTP_${res.status}`,
      message:
        typeof json.message === "string"
          ? json.message
          : res.statusText || "Request failed",
      fields,
    };
  } catch {
    return {
      code: `HTTP_${res.status}`,
      message: res.statusText || "Request failed",
    };
  }
}

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch(getApiUrl("/auth/refresh"), {
        method: "POST",
        credentials: "include",
      });

      if (!res.ok) {
        setAccessToken(null);
        return null;
      }

      const body = (await res.json()) as Record<string, unknown>;
      const data =
        typeof body.data === "object" && body.data !== null
          ? (body.data as Record<string, unknown>)
          : body;

      const token =
        typeof data.accessToken === "string" ? data.accessToken : null;
      setAccessToken(token);
      return token;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiFetchOptions extends RequestInit {
  skipAuth?: boolean;
  skipRefresh?: boolean;
}

async function performAuthorizedFetch(
  path: string,
  options: ApiFetchOptions = {}
): Promise<Response> {
  const { skipAuth = false, skipRefresh = false, headers, body, ...rest } = options;

  // On initial page load, silently exchange HttpOnly refresh cookie before calling protected endpoints
  if (!skipAuth && !skipRefresh && !inMemoryAccessToken) {
    await refreshAccessToken();
  }

  const requestHeaders = new Headers(headers);
  if (!skipAuth && inMemoryAccessToken) {
    requestHeaders.set("Authorization", `Bearer ${inMemoryAccessToken}`);
  }
  if (body && !(body instanceof FormData) && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  let res = await fetch(getApiUrl(path), {
    ...rest,
    headers: requestHeaders,
    body,
    credentials: "include",
  });

  if (res.status === 401 && !skipRefresh && !path.startsWith("/auth/refresh")) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      requestHeaders.set("Authorization", `Bearer ${newToken}`);
      res = await fetch(getApiUrl(path), {
        ...rest,
        headers: requestHeaders,
        body,
        credentials: "include",
      });
    } else if (typeof window !== "undefined" && !path.startsWith("/auth/")) {
      window.dispatchEvent(new CustomEvent("docmind:unauthorized"));
    }
  }

  return res;
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const res = await performAuthorizedFetch(path, options);

  if (!res.ok) {
    const parsedError = await parseErrorResponse(res);
    throw new ApiClientError(res.status, parsedError);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const json = (await res.json()) as Record<string, unknown>;
  if (
    json &&
    typeof json === "object" &&
    "success" in json &&
    "data" in json
  ) {
    return json.data as T;
  }

  return json as unknown as T;
}

export async function apiFetchWithMeta<T, M = Record<string, unknown>>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<{ data: T; meta?: M }> {
  const res = await performAuthorizedFetch(path, options);

  if (!res.ok) {
    const parsedError = await parseErrorResponse(res);
    throw new ApiClientError(res.status, parsedError);
  }

  const json = (await res.json()) as Record<string, unknown>;
  if (
    json &&
    typeof json === "object" &&
    "success" in json &&
    "data" in json
  ) {
    return {
      data: json.data as T,
      meta: json.meta as M | undefined,
    };
  }

  return { data: json as unknown as T };
}

export async function apiFetchAllowStatuses<T>(
  path: string,
  allowedErrorStatuses: number[],
  options: ApiFetchOptions = {}
): Promise<T> {
  const res = await performAuthorizedFetch(path, options);

  if (!res.ok && !allowedErrorStatuses.includes(res.status)) {
    const parsedError = await parseErrorResponse(res);
    throw new ApiClientError(res.status, parsedError);
  }

  const json = (await res.json()) as Record<string, unknown>;
  if (
    json &&
    typeof json === "object" &&
    "data" in json
  ) {
    return json.data as T;
  }

  return json as unknown as T;
}
