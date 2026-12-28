"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import type { QuestionView } from "@/server/applications/store";
import {
  approvalViolations,
  type QuestionInput,
} from "@/features/applications/schema";
import { useAutosave } from "@/lib/use-autosave";
import { useAutosaveScope } from "@/lib/autosave-scope";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { SaveFeedback } from "@/components/save-feedback";

export function QuestionCollection({
  applicationId,
}: {
  applicationId: string | null;
}) {
  const client = useQueryClient();
  const key = ["questions", applicationId];
  const query = useQuery({
    queryKey: key,
    gcTime: 0,
    queryFn: () =>
      api<QuestionView[]>(
        `/api/questions${applicationId ? `?applicationId=${applicationId}` : ""}`,
      ),
  });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  async function add() {
    setCreating(true);
    setError("");
    try {
      const question = await api<QuestionView>("/api/questions", "POST", {
        applicationId,
      });
      client.setQueryData<QuestionView[]>(key, (old) => [
        ...(old ?? []),
        question,
      ]);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setCreating(false);
    }
  }
  return (
    <section>
      <div className="heading-row">
        <h2 className="section-heading">
          {applicationId ? "Application questions" : "Standalone preparation"}
        </h2>
        <Button
          variant="outline"
          onClick={add}
          disabled={creating || query.isPending}
        >
          <Plus size={16} />
          Add question
        </Button>
      </div>
      <p className="muted">
        Write and approve answers manually. Each question saves independently.
        AI search and generation arrive in later phases.
      </p>
      {(error || query.isError) && (
        <div role="alert" className="error-box">
          {error || query.error?.message}
          <Button variant="outline" onClick={() => query.refetch()}>
            Retry loading
          </Button>
        </div>
      )}
      {query.isPending && <p role="status">Loading questions…</p>}
      {!query.isPending && !query.isError && query.data?.length === 0 && (
        <div className="empty-state">
          <h2>A place to think it through.</h2>
          <p>Add a question and prepare an answer at your own pace.</p>
        </div>
      )}
      {query.data?.map((question) => (
        <QuestionEditor key={question.id} initial={question} />
      ))}
    </section>
  );
}
function QuestionEditor({ initial }: { initial: QuestionView }) {
  const client = useQueryClient();
  const scope = useAutosaveScope();
  const [content, setContent] = useState<QuestionInput>({
    text: initial.text,
    answer: initial.answer,
    constraints: initial.constraints,
    useJobDescription: initial.useJobDescription,
  });
  const [baseline] = useState(content);
  const [message, setMessage] = useState("");
  const [approving, setApproving] = useState(false);
  const autosave = useAutosave(
    baseline,
    initial.revision,
    content,
    (content, expectedRevision) =>
      api<QuestionView>(`/api/questions/${initial.id}`, "PUT", {
        content,
        expectedRevision,
      }),
  );
  const violations = approvalViolations(content);
  async function reload() {
    try {
      const fresh = await api<QuestionView>(`/api/questions/${initial.id}`);
      const content = {
        text: fresh.text,
        answer: fresh.answer,
        constraints: fresh.constraints,
        useJobDescription: fresh.useJobDescription,
      };
      autosave.reset(content, fresh.revision);
      setContent(content);
    } catch (error) {
      setMessage((error as Error).message);
    }
  }
  async function approve() {
    setApproving(true);
    setMessage("");
    try {
      if (!(await autosave.flush())) return;
      await api(`/api/questions/${initial.id}/approve`, "POST", {
        expectedRevision: autosave.current().revision,
      });
      setMessage("Approved version saved. Later edits will not change it.");
      await client.invalidateQueries({ queryKey: ["approved-answers"] });
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setApproving(false);
    }
  }
  return (
    <article
      className="editor-panel question-editor"
      aria-label="Question draft"
    >
      <fieldset disabled={approving || scope?.locked}>
        <label className="field">
          <span>Question</span>
          <textarea
            aria-label="Question"
            rows={2}
            value={content.text}
            onChange={(event) => {
              setContent({ ...content, text: event.target.value });
              setMessage("");
            }}
          />
        </label>
        <div className="form-grid constraint-grid">
          {(
            [
              ["words", "Word limit"],
              ["characters", "Character limit"],
              ["sentences", "Sentence limit"],
            ] as const
          ).map(([key, label]) => (
            <label className="field" key={key}>
              <span>{label}</span>
              <input
                type="number"
                min={1}
                max={key === "sentences" ? 10000 : 100000}
                value={content.constraints[key] ?? ""}
                onChange={(event) =>
                  setContent({
                    ...content,
                    constraints: {
                      ...content.constraints,
                      [key]:
                        event.target.value === ""
                          ? undefined
                          : Number(event.target.value),
                    },
                  })
                }
              />
            </label>
          ))}
          <label className="field">
            <span>Tone</span>
            <input
              value={content.constraints.tone ?? ""}
              maxLength={200}
              onChange={(event) =>
                setContent({
                  ...content,
                  constraints: {
                    ...content.constraints,
                    tone: event.target.value,
                  },
                })
              }
            />
          </label>
        </div>
        {initial.applicationId && (
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={content.useJobDescription}
              onChange={(event) =>
                setContent({
                  ...content,
                  useJobDescription: event.target.checked,
                })
              }
            />
            Use this application’s job description in future generation
          </label>
        )}
        <label className="field">
          <span>Draft answer</span>
          <textarea
            aria-label="Draft answer"
            rows={5}
            value={content.answer}
            onChange={(event) => {
              setContent({ ...content, answer: event.target.value });
              setMessage("");
            }}
          />
        </label>
        <SaveFeedback state={autosave} retry={autosave.retry} reload={reload} />
        {!!content.answer.trim() && violations.length > 0 && (
          <p className="field-error">{violations.join(" ")}</p>
        )}
        <div className="form-actions">
          <Button variant="outline" onClick={() => void autosave.save()}>
            Save question now
          </Button>
          <Button
            onClick={approve}
            disabled={approving || violations.length > 0}
          >
            Approve answer
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(content.answer);
                setMessage("Copied draft answer.");
              } catch {
                setMessage(
                  "Copy unavailable. Select the answer text and copy it manually.",
                );
              }
            }}
          >
            Copy draft
          </Button>
        </div>
        {message && (
          <p role="status" className="muted">
            {message}
          </p>
        )}
      </fieldset>
    </article>
  );
}
