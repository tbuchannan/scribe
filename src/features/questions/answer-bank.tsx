"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/api";
import type { ApprovedView } from "@/server/applications/store";
import { Button } from "@/components/ui/button";
import { EmbeddingAction } from "@/features/usage/embedding-action";

export function AnswerBank() {
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState("");
  const query = useQuery({
    queryKey: ["approved-answers", search],
    queryFn: () =>
      api<ApprovedView[]>(`/api/answers?search=${encodeURIComponent(search)}`),
  });
  return (
    <>
      <div className="heading-row">
        <div className="page-heading compact">
          <span className="eyebrow">WORDS WORTH KEEPING</span>
          <h1>Your answer bank.</h1>
          <p>Approved answers, preserved as you reviewed them.</p>
        </div>
        <Button asChild variant="outline">
          <Link href="/questions">Prepare a standalone answer</Link>
        </Button>
      </div>
      <label className="field">
        <span>Search approved answers</span>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Find a question or answer…"
        />
      </label>
      <p className="muted">
        Local text search is free. Search embeddings are optional; semantic
        answer ranking awaits relevance evaluation. Adaptation arrives in P5.
      </p>
      {query.isPending && <p role="status">Loading answers…</p>}
      {query.isError && (
        <div role="alert" className="error-box">
          {query.error.message}
          <Button variant="outline" onClick={() => query.refetch()}>
            Retry loading
          </Button>
        </div>
      )}
      {query.data?.length === 0 && (
        <div className="empty-state">
          <h2>
            {search
              ? "No matching approved answers."
              : "Make your next answer a little easier."}
          </h2>
          <p>Approve a manual answer to add its reviewed version here.</p>
        </div>
      )}
      {query.data?.map((answer) => (
        <article className="source-card" key={answer.id}>
          <span className="badge verified">Approved</span>
          <h2>{answer.questionText}</h2>
          <p className="answer-text">{answer.answer}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(answer.answer);
                setCopied(answer.id);
              } catch {
                setCopied("unavailable");
              }
            }}
          >
            Copy approved answer
          </Button>
          {copied === answer.id && <p role="status">Copied.</p>}
          <EmbeddingAction kind="approved" id={answer.id} />
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              if (
                !window.confirm(
                  "Hide this approved answer from retrieval? Historical submission material remains intact.",
                )
              )
                return;
              try {
                await api(`/api/answers/${answer.id}/hide`, "POST", {
                  hide: true,
                });
                await query.refetch();
              } catch {
                setCopied("hide-failed");
              }
            }}
          >
            Hide from answer bank
          </Button>
        </article>
      ))}
      {copied === "hide-failed" && (
        <p role="alert">
          Could not hide this answer. Check the connection and retry.
        </p>
      )}
      {copied === "unavailable" && (
        <p role="alert">
          Copy unavailable. Select the text and copy it manually.
        </p>
      )}
    </>
  );
}
