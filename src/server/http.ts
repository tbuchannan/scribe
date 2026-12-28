import { ZodError } from "zod";
import { AppError } from "./errors";

export function assertLocalMutation(request: Request): void {
  const internal = new URL(request.url);
  const authority = request.headers.get("host") ?? internal.host;
  let expected: URL;
  try {
    expected = new URL(`${internal.protocol}//${authority}`);
  } catch {
    throw new AppError("forbidden", "Request origin is not allowed.");
  }
  const origin = request.headers.get("origin");
  if (
    expected.host !== authority ||
    !["127.0.0.1", "localhost", "[::1]"].includes(expected.hostname) ||
    origin !== expected.origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    throw new AppError("forbidden", "Request origin is not allowed.");
  }
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new AppError("validation", "Send JSON content.");
}
export async function parseJsonBody(request: Request): Promise<unknown> {
  const limit = 300000;
  if (Number(request.headers.get("content-length")) > limit)
    throw new AppError("validation", "Input is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new AppError("validation", "JSON input is required.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      throw new AppError("validation", "Input is too large.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new AppError("validation", "Input must be valid JSON.");
  }
}
export async function handle(
  action: () => Promise<unknown>,
  status = 200,
): Promise<Response> {
  try {
    return Response.json(
      { data: await action() },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof ZodError)
      return Response.json(
        {
          code: "validation",
          error: error.issues
            .map(
              (issue) => `${issue.path.join(".") || "input"}: ${issue.message}`,
            )
            .join("; "),
        },
        { status: 400 },
      );
    if (error instanceof AppError) {
      const statuses = {
        validation: 400,
        conflict: 409,
        not_found: 404,
        forbidden: 403,
        unavailable: 503,
      };
      return Response.json(
        { code: error.code, error: error.message },
        { status: statuses[error.code] },
      );
    }
    return Response.json(
      {
        code: "unavailable",
        error:
          "Database unavailable. Your input has not been saved. Check the database and migrations, then retry.",
      },
      { status: 503 },
    );
  }
}
