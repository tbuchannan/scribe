"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

type Attempt = {
  id: string;
  purpose: string;
  model: string;
  month: string;
  status: string;
  reservedMicros: number;
  costMicros: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  createdAt: string;
};
type Summary = {
  enabled: boolean;
  monthlyBudgetMicros: number;
  liveReady: boolean;
  month: string;
  spentMicros: number;
  heldMicros: number;
  attempts: Attempt[];
};
const dollars = (micros: number) => `$${(micros / 1000000).toFixed(6)}`;
function parseDollars(value: string) {
  if (!/^\d+(\.\d{1,6})?$/.test(value))
    throw new Error("Enter USD with up to six decimal places.");
  const amount = Math.round(Number(value) * 1000000);
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 1000000000)
    throw new Error("Enter an amount between $0 and $1,000.");
  return amount;
}
export function UsageSettings() {
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["ai-settings"],
    queryFn: () => api<Summary>("/api/settings"),
    refetchOnWindowFocus: false,
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [period, setPeriod] = useState<"daily" | "monthly">("daily");
  const summary = query.data;
  const groups = new Map<
    string,
    { requests: number; tokens: number; cost: number; held: number }
  >();
  for (const attempt of summary?.attempts ?? []) {
    const key = `${period === "daily" ? attempt.createdAt.slice(0, 10) : attempt.month} · ${attempt.model} · ${attempt.purpose}`;
    const group = groups.get(key) ?? {
      requests: 0,
      tokens: 0,
      cost: 0,
      held: 0,
    };
    group.requests++;
    group.tokens += (attempt.inputTokens ?? 0) + (attempt.outputTokens ?? 0);
    group.cost += attempt.costMicros ?? 0;
    if (["reserved", "dispatched", "uncertain"].includes(attempt.status))
      group.held += attempt.reservedMicros;
    groups.set(key, group);
  }
  return (
    <>
      <div className="page-heading compact">
        <span className="eyebrow">YOUR WORKSPACE, YOUR LIMITS</span>
        <h1>Settings &amp; usage.</h1>
        <p>Keep paid AI requests deliberate, bounded and visible.</p>
      </div>
      {query.isPending && <p role="status">Loading settings…</p>}
      {query.isError && (
        <div className="error-box" role="alert">
          {query.error.message}
          <Button onClick={() => query.refetch()}>Retry loading</Button>
        </div>
      )}
      {summary && (
        <>
          <section className="editor-panel">
            <h2>AI preferences</h2>
            <p>
              {summary.liveReady
                ? "Live AI is configured. Saved preferences also control access."
                : "Live AI is not configured. Add OPENAI_API_KEY and AI_ENABLED=true to your local .env and restart to enable paid requests."}
            </p>
            <p className="muted">
              OpenAI · GPT-6 Luna for generation · text-embedding-3-small for
              embeddings. Standard pricing checked December 28, 2026.
              Credentials stay on the server.
            </p>
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                setSaving(true);
                setError("");
                setMessage("");
                try {
                  const monthlyBudgetMicros = parseDollars(
                    String(form.get("budget")),
                  );
                  if (!monthlyBudgetMicros)
                    throw new Error(
                      "Monthly budget must be greater than zero. Disable AI to block paid requests.",
                    );
                  await api("/api/settings", "PATCH", {
                    enabled: form.get("enabled") === "on",
                    monthlyBudgetMicros,
                  });
                  await cache.invalidateQueries({ queryKey: ["ai-settings"] });
                  setMessage(
                    "Settings saved. Existing reservations remain accounted for.",
                  );
                } catch (error) {
                  setError((error as Error).message);
                } finally {
                  setSaving(false);
                }
              }}
            >
              <label className="field">
                <span>Monthly budget (USD)</span>
                <input
                  name="budget"
                  type="number"
                  min="0.000001"
                  max="1000"
                  step="0.000001"
                  defaultValue={summary.monthlyBudgetMicros / 1000000}
                  required
                />
              </label>
              <label className="checkbox-field">
                <input
                  name="enabled"
                  type="checkbox"
                  defaultChecked={summary.enabled}
                />
                Allow paid AI requests
              </label>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save AI settings"}
              </Button>
            </form>
            {message && <p role="status">{message}</p>}
            {error && (
              <p role="alert" className="error-box">
                {error}
              </p>
            )}
          </section>
          <section className="editor-panel">
            <h2>{summary.month} · UTC monthly usage</h2>
            <p>
              Recorded estimate: <strong>{dollars(summary.spentMicros)}</strong>{" "}
              · Outstanding reservations:{" "}
              <strong>{dollars(summary.heldMicros)}</strong> · Budget:{" "}
              <strong>{dollars(summary.monthlyBudgetMicros)}</strong>
            </p>
            <p className="muted">
              Budget checks include all outstanding reservations, including
              prior months. Lowering your budget preserves those holds.
              Estimates use conservative token bounds and rates; external
              billing may differ. Local reads, edits, text search and copying
              remain free.
            </p>
            <Button variant="outline" onClick={() => query.refetch()}>
              Refresh usage
            </Button>
            <label className="field">
              <span>Group usage by</span>
              <select
                value={period}
                onChange={(event) =>
                  setPeriod(event.target.value as "daily" | "monthly")
                }
              >
                <option value="daily">Daily</option>
                <option value="monthly">Monthly</option>
              </select>
            </label>
            {!summary.attempts.length && <p>No paid requests recorded.</p>}
            {!!groups.size && (
              <div className="table-scroll">
                <table className="usage-table">
                  <caption>
                    {period === "daily" ? "Daily" : "Monthly"} usage by model
                    and purpose
                  </caption>
                  <thead>
                    <tr>
                      <th>UTC period · model · purpose</th>
                      <th>Requests</th>
                      <th>Known tokens</th>
                      <th>Cost estimate</th>
                      <th>Reserved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(groups, ([key, group]) => (
                      <tr key={key}>
                        <td>{key}</td>
                        <td>{group.requests}</td>
                        <td>{group.tokens}</td>
                        <td>{dollars(group.cost)}</td>
                        <td>{dollars(group.held)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section className="editor-panel">
            <h2>Operations</h2>
            <p className="muted">
              Unknown outcomes are never retried automatically. Check OpenAI
              billing before releasing an uncertain reservation. A retry is a
              separate potentially billable attempt.
            </p>
            {summary.attempts.map((attempt) => (
              <article key={attempt.id} className="source-card">
                <h3>
                  {attempt.purpose} · {attempt.model}
                </h3>
                <p>
                  {attempt.status} · {attempt.createdAt} ·{" "}
                  {attempt.costMicros === null
                    ? `Reserved ${dollars(attempt.reservedMicros)}`
                    : `Estimate ${dollars(attempt.costMicros)}`}
                </p>
                {attempt.status === "uncertain" && (
                  <Reconcile
                    attempt={attempt}
                    onSaved={() => query.refetch()}
                  />
                )}
              </article>
            ))}
          </section>
          <section className="editor-panel">
            <h2>Retrieval readiness</h2>
            <p>
              Career search requires pgvector and embeddings of verified,
              shareable sources. Semantic answer ranking awaits reviewed
              relevance fixtures; free local text search is available in Answer
              Bank. Tailoring and answer generation workflows arrive in P4 and
              P5.
            </p>
          </section>
        </>
      )}
    </>
  );
}
function Reconcile({
  attempt,
  onSaved,
}: {
  attempt: Attempt;
  onSaved: () => Promise<unknown>;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setSaving(true);
        setError("");
        try {
          await api("/api/usage/reconcile", "POST", {
            attemptId: attempt.id,
            costMicros: parseDollars(String(form.get("cost"))),
            confirmation: "checked-provider-billing",
          });
          await onSaved();
        } catch (error) {
          setError((error as Error).message);
        } finally {
          setSaving(false);
        }
      }}
    >
      <label className="field">
        <span>Verified charge (USD)</span>
        <input
          name="cost"
          type="number"
          min="0"
          max="1000"
          step="0.000001"
          required
        />
      </label>
      <label className="checkbox-field">
        <input type="checkbox" required />I checked the completed request in
        provider billing.
      </label>
      <Button variant="outline" type="submit" disabled={saving}>
        Reconcile uncertain charge
      </Button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
