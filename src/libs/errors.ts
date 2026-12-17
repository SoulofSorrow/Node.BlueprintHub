/** Expected failures with a message that is safe to show to the user. */
export class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
export const notFound = () => new AppError('Not found', 404);
export const forbidden = (message = 'You are not allowed to do that.') => new AppError(message, 403);
