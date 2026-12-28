"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

export function EmbeddingAction({
  kind,
  id,
}: {
  kind: "source" | "approved";
  id: string;
}) {
  const [preview, setPreview] = useState<{
    text: string;
    revision?: number;
  } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(false);
  return (
    <div className="embedding-action">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError("");
          setMessage("");
          setConfirmed(false);
          try {
            setPreview(await api(`/api/ai/embeddings?kind=${kind}&id=${id}`));
          } catch (error) {
            setError((error as Error).message);
          } finally {
            setPending(false);
          }
        }}
      >
        Prepare search embedding
      </Button>
      {preview && (
        <div className="embedding-preview">
          <p>
            Review the exact text below. Remove private or confidential details
            before sharing. An unchanged compatible embedding is reused for
            free; otherwise this sends text to OpenAI and uses your AI budget.
          </p>
          <pre>{preview.text}</pre>
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            I allow this text to be sent to OpenAI.
          </label>
          {retry && (
            <p className="muted">
              This retry can incur another charge. An earlier uncertain charge
              remains reserved.
            </p>
          )}
          <Button
            size="sm"
            disabled={!confirmed || pending}
            onClick={async () => {
              setPending(true);
              setError("");
              setMessage("");
              try {
                const result = await api<{ current?: boolean }>(
                  "/api/ai/embeddings",
                  "POST",
                  {
                    kind,
                    id,
                    operationId: crypto.randomUUID(),
                    allowExternal: true,
                    ...(preview.revision
                      ? { expectedRevision: preview.revision }
                      : {}),
                    retry,
                  },
                );
                setMessage(
                  result.current === false
                    ? "Source changed during embedding. The old text is excluded from current search."
                    : "Search embedding ready. Semantic answer results await relevance evaluation.",
                );
                setPreview(null);
                setRetry(false);
              } catch (error) {
                setError((error as Error).message);
                setRetry(true);
              } finally {
                setPending(false);
              }
            }}
          >
            {pending
              ? "Preparing…"
              : retry
                ? "Retry embedding request"
                : "Prepare with AI budget"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => setPreview(null)}
          >
            Close preview
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="error-box">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
