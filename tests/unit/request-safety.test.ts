import { describe, expect, it } from "vitest";
import { assertTestDatabase } from "@/server/config";
import { assertLocalMutation, parseJsonBody } from "@/server/http";
import { spawnSync } from "node:child_process";

describe("request and test database boundaries", () => {
  it("rejects remote or production test targets", () => {
    expect(() =>
      assertTestDatabase("postgresql://u:p@127.0.0.1:54329/scribe"),
    ).toThrow();
    expect(() =>
      assertTestDatabase("postgresql://u:p@example.com/scribe_test"),
    ).toThrow();
    expect(() =>
      assertTestDatabase("postgresql://u:p@127.0.0.1:54329/scribe_test"),
    ).not.toThrow();
  });
  it("rejects cross-origin, missing-origin and non-JSON mutations", () => {
    const request = (headers: Record<string, string>) =>
      new Request("http://127.0.0.1:3000/api/career", {
        method: "POST",
        headers,
      });
    expect(() =>
      assertLocalMutation(
        request({
          origin: "https://example.com",
          "content-type": "application/json",
        }),
      ),
    ).toThrow();
    expect(() =>
      assertLocalMutation(request({ "content-type": "application/json" })),
    ).toThrow();
    expect(() =>
      assertLocalMutation(
        request({
          origin: "http://127.0.0.1:3000",
          "content-type": "text/plain",
        }),
      ),
    ).toThrow();
    expect(() =>
      assertLocalMutation(
        request({
          origin: "http://127.0.0.1:3000",
          "content-type": "application/json",
        }),
      ),
    ).not.toThrow();
  });
  it("bounds body size and rejects malformed JSON", async () => {
    await expect(
      parseJsonBody(
        new Request("http://localhost", { method: "POST", body: "{" }),
      ),
    ).rejects.toMatchObject({ code: "validation" });
    await expect(
      parseJsonBody(
        new Request("http://localhost", {
          method: "POST",
          body: "x".repeat(300001),
        }),
      ),
    ).rejects.toMatchObject({ code: "validation" });
  });
  it("uses the validated local Host authority when Next normalizes the internal URL", () => {
    const request = new Request("http://localhost:3100/api/career", {
      method: "POST",
      headers: {
        host: "127.0.0.1:3100",
        origin: "http://127.0.0.1:3100",
        "content-type": "application/json",
      },
    });
    expect(() => assertLocalMutation(request)).not.toThrow();
    const rebound = new Request("http://localhost:3100/api/career", {
      method: "POST",
      headers: {
        host: "evil.example",
        origin: "http://evil.example",
        "content-type": "application/json",
      },
    });
    expect(() => assertLocalMutation(rebound)).toThrow();
  });
  it("never prints credentials when a malformed database URL fails at process startup", () => {
    const child = spawnSync(
      process.execPath,
      [
        "--experimental-strip-types",
        "--input-type=module",
        "-e",
        "import { databaseUrl } from './src/server/config.ts'; databaseUrl();",
      ],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          DATABASE_URL: "postgresql://demo:synthetic-secret@",
        },
      },
    );
    expect(child.status).not.toBe(0);
    expect(child.stderr).not.toContain("synthetic-secret");
    expect(child.stderr).toContain("database");
  });
});
