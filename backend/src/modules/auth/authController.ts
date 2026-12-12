import type { CookieOptions, NextFunction, Request, Response } from "express";
import passport from "passport";
import { isGoogleAuthConfigured } from "../../config/passport.js";
import { ApiError } from "../../utils/apiError.js";
import { ApiResponse } from "../../utils/apiResponse.js";
import {
  getUserProfile,
  issueGoogleSessionTokens,
  loginUser,
  logoutUser,
  registerUser,
  rotateRefreshToken,
} from "./authService.js";
import { loginSchema, registerSchema } from "./authValidation.js";

const REFRESH_COOKIE_NAME = "refreshToken";
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function getPrimaryClientOrigin(): string {
  const raw = process.env.CLIENT_URL || "http://localhost:3000";
  return raw.split(",")[0]?.trim() || "http://localhost:3000";
}

function getRefreshCookieOptions(): CookieOptions {
  const isCrossSiteHttps =
    process.env.NODE_ENV === "production" ||
    getPrimaryClientOrigin().startsWith("https://");
  return {
    httpOnly: true,
    secure: isCrossSiteHttps,
    // Cross-origin frontend (Vercel) -> backend (Render) requires SameSite=None over HTTPS.
    sameSite: isCrossSiteHttps ? "none" : "lax",
    path: "/api/v1/auth",
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
  };
}

/**
 * POST /api/v1/auth/register
 */
export async function register(req: Request, res: Response): Promise<void> {
  const input = registerSchema.parse(req.body);
  const { accessToken, refreshToken, user } = await registerUser(input);

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  ApiResponse.send(
    res,
    201,
    { accessToken, user },
    "User registered successfully."
  );
}

/**
 * POST /api/v1/auth/login
 */
export async function login(req: Request, res: Response): Promise<void> {
  const input = loginSchema.parse(req.body);
  const { accessToken, refreshToken, user } = await loginUser(input);

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  ApiResponse.send(res, 200, { accessToken, user }, "Login successful.");
}

/**
 * GET /api/v1/auth/google
 * Starts the Passport Google OAuth 2.0 flow.
 */
export function googleAuthStart(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!isGoogleAuthConfigured()) {
    const clientOrigin = getPrimaryClientOrigin();
    res.redirect(
      `${clientOrigin}/login?error=${encodeURIComponent(
        "Google Sign-In is not configured on the server."
      )}`
    );
    return;
  }

  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
    prompt: "select_account",
  })(req, res, next);
}

/**
 * GET /api/v1/auth/google/callback
 * Sets the HttpOnly refreshToken cookie and redirects to /chat without exposing tokens in the URL.
 */
export function googleAuthCallback(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const clientOrigin = getPrimaryClientOrigin();

  if (!isGoogleAuthConfigured()) {
    res.redirect(
      `${clientOrigin}/login?error=${encodeURIComponent(
        "Google Sign-In is not configured on the server."
      )}`
    );
    return;
  }

  passport.authenticate(
    "google",
    { session: false },
    async (err: unknown, oauthUser: Express.User | false) => {
      if (err || !oauthUser) {
        const message =
          err instanceof Error
            ? err.message
            : "Google authentication failed. Please try again.";
        res.redirect(
          `${clientOrigin}/login?error=${encodeURIComponent(message)}`
        );
        return;
      }

      try {
        const { refreshToken } = await issueGoogleSessionTokens(
          oauthUser.userId
        );
        res.cookie(
          REFRESH_COOKIE_NAME,
          refreshToken,
          getRefreshCookieOptions()
        );
        const targetPath = oauthUser.role === "admin" ? "/admin" : "/chat";
        res.redirect(`${clientOrigin}${targetPath}`);
      } catch (sessionError) {
        const message =
          sessionError instanceof Error
            ? sessionError.message
            : "Failed to start session.";
        res.redirect(
          `${clientOrigin}/login?error=${encodeURIComponent(message)}`
        );
      }
    }
  )(req, res, next);
}

/**
 * POST /api/v1/auth/refresh
 * Reads the refresh token exclusively from the HttpOnly cookie.
 */
export async function refresh(req: Request, res: Response): Promise<void> {
  const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] as
    | string
    | undefined;

  if (!incomingToken) {
    throw ApiError.unauthorized("Refresh token cookie is required.");
  }

  try {
    const { accessToken, refreshToken } =
      await rotateRefreshToken(incomingToken);
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
    ApiResponse.send(res, 200, { accessToken }, "Token refreshed.");
  } catch (error) {
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    throw error;
  }
}

/**
 * POST /api/v1/auth/logout
 */
export async function logout(req: Request, res: Response): Promise<void> {
  if (req.user) {
    await logoutUser(req.user.userId);
  }

  res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
  ApiResponse.send(res, 200, null, "Logged out successfully.");
}

/**
 * GET /api/v1/auth/me
 */
export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw ApiError.unauthorized("Authentication required.");
  }

  const user = await getUserProfile(req.user.userId);
  ApiResponse.send(res, 200, { user }, "Profile fetched successfully.");
}
