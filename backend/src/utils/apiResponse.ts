import type { Response } from "express";

export class ApiResponse<T = unknown> {
  public readonly statusCode: number;
  public readonly success: boolean;
  public readonly message: string;
  public readonly data: T;
  public readonly meta?: Record<string, unknown>;

  constructor(
    statusCode: number,
    data: T,
    message = "Success",
    meta?: Record<string, unknown>
  ) {
    this.statusCode = statusCode;
    this.success = statusCode < 400;
    this.message = message;
    this.data = data;
    if (meta !== undefined) {
      this.meta = meta;
    }
  }

  static send<T>(
    res: Response,
    statusCode: number,
    data: T,
    message = "Success",
    meta?: Record<string, unknown>
  ): Response {
    const payload = new ApiResponse(statusCode, data, message, meta);
    return res.status(statusCode).json(payload);
  }
}
