export type AppErrorStatusCode = 400 | 401 | 403 | 404 | 409 | 500;

export class AppError extends Error {
  public readonly statusCode: AppErrorStatusCode;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    statusCode: AppErrorStatusCode,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
