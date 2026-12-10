import { Router, type Router as ExpressRouter } from "express";
import { authenticate } from "../../middlewares/authMiddleware.js";
import { createRateLimiter } from "../../middlewares/rateLimitMiddleware.js";
import {
  getMe,
  googleAuthCallback,
  googleAuthStart,
  login,
  logout,
  refresh,
  register,
} from "./authController.js";

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

const registerRateLimiter = createRateLimiter({
  keyPrefix: "auth:register",
  windowMs: FIFTEEN_MINUTES_MS,
  maxRequests: 5,
  message: "Too many registration attempts. Please try again later.",
});

const loginRateLimiter = createRateLimiter({
  keyPrefix: "auth:login",
  windowMs: FIFTEEN_MINUTES_MS,
  maxRequests: 10,
  message: "Too many login attempts. Please try again later.",
});

const refreshRateLimiter = createRateLimiter({
  keyPrefix: "auth:refresh",
  windowMs: FIFTEEN_MINUTES_MS,
  maxRequests: 30,
  message: "Too many token refresh requests. Please try again later.",
});

const googleRateLimiter = createRateLimiter({
  keyPrefix: "auth:google",
  windowMs: FIFTEEN_MINUTES_MS,
  maxRequests: 20,
  message: "Too many Google login attempts. Please try again later.",
});

const authRouter: ExpressRouter = Router();

authRouter.post("/register", registerRateLimiter, register);
authRouter.post("/login", loginRateLimiter, login);
authRouter.get("/google", googleRateLimiter, googleAuthStart);
authRouter.get("/google/callback", googleRateLimiter, googleAuthCallback);
authRouter.post("/refresh", refreshRateLimiter, refresh);
authRouter.post("/logout", authenticate, logout);
authRouter.get("/me", authenticate, getMe);

export default authRouter;
