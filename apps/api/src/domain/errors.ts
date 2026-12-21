/** An error the user can fix; the controller layer turns it into an HTTP status. */
export class AppError extends Error {
  constructor(public status: number, message: string, public code = "ERROR") {
    super(message);
  }
}

export const badRequest = (msg: string) => new AppError(400, msg, "BAD_REQUEST");
export const unauthorized = (msg = "Please sign in") => new AppError(401, msg, "UNAUTHORIZED");
export const forbidden = (msg = "Not allowed") => new AppError(403, msg, "FORBIDDEN");
export const notFound = (msg = "Not found") => new AppError(404, msg, "NOT_FOUND");
export const conflict = (msg: string) => new AppError(409, msg, "CONFLICT");
