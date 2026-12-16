export class AppError extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}
export const badRequest = (message: string, fields?: Record<string, string>) => new AppError(400, message, fields);
export const forbidden = (message = "You do not have permission to do this") => new AppError(403, message);
export const notFound = (what = "Record") => new AppError(404, `${what} not found`);
export const conflict = (message: string, fields?: Record<string, string>) => new AppError(409, message, fields);
