import "server-only";
import type { Usage } from "./policy";

export type AiRequest = {
  operationId: string;
  purpose: string;
  model: string;
  input: string;
  maxOutputTokens: number;
  dimensions?: number;
};
export type Adapter = {
  send(
    request: AiRequest,
    signal?: AbortSignal,
  ): Promise<{ value: unknown; usage?: Usage }>;
};
export class ProviderError extends Error {
  constructor(public usage?: Usage) {
    super("AI provider request failed. No automatic retry was made.");
  }
}
