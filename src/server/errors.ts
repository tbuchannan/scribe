export class AppError extends Error {
  constructor(
    public code:
      "conflict" | "validation" | "not_found" | "forbidden" | "unavailable",
    message: string,
  ) {
    super(message);
  }
}
