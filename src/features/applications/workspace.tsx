"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import type {
  ApplicationView,
  SubmissionView,
} from "@/server/applications/store";
import type { ApplicationInput, ApplicationStatus } from "./schema";
import { api } from "@/lib/api";
import { useAutosave } from "@/lib/use-autosave";
import { AutosaveScope, useAutosaveScope } from "@/lib/autosave-scope";
import { SaveFeedback } from "@/components/save-feedback";
import { Button } from "@/components/ui/button";
import { QuestionCollection } from "@/features/questions/editor";
import { MasterForm } from "@/features/resume/editor";

export function ApplicationWorkspace({ id }: { id: string }) {
  const query = useQuery({
    queryKey: ["application", id],
    gcTime: 0,
    queryFn: () => api<ApplicationView>(`/api/applications/${id}`),
  });
  return (
    <>
      <Link href="/applications" className="text-link">
        ← All applications
      </Link>
      {query.isPending && <p role="status">Opening application…</p>}
      {query.isError && (
        <div className="error-box" role="alert">
          {query.error.message}
          <Button variant="outline" onClick={() => query.refetch()}>
            Retry loading
          </Button>
        </div>
      )}
      {query.data && (
        <AutosaveScope key={id}>
          <WorkspaceContent initial={query.data} />
        </AutosaveScope>
      )}
    </>
  );
}
function WorkspaceContent({ initial }: { initial: ApplicationView }) {
  const client = useQueryClient();
  const scope = useAutosaveScope()!;
  const [content, setContent] = useState<ApplicationInput>({
    company: initial.company,
    position: initial.position,
    jobDescription: initial.jobDescription,
  });
  const [baseline] = useState(content);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState(initial.status);
  const [error, setError] = useState("");
  const autosave = useAutosave(
    baseline,
    initial.revision,
    content,
    (content, expectedRevision) =>
      api<ApplicationView>(`/api/applications/${initial.id}`, "PUT", {
        content,
        expectedRevision,
      }),
  );
  const submissions = useQuery({
    queryKey: ["submissions", initial.id],
    queryFn: () =>
      api<SubmissionView[]>(`/api/applications/${initial.id}/submissions`),
  });
  const reload = async () => {
    try {
      const fresh = await api<ApplicationView>(
        `/api/applications/${initial.id}`,
      );
      const value = {
        company: fresh.company,
        position: fresh.position,
        jobDescription: fresh.jobDescription,
      };
      autosave.reset(value, fresh.revision);
      setContent(value);
      setStatus(fresh.status);
    } catch (error) {
      setError((error as Error).message);
    }
  };
  async function transition(nextStatus: ApplicationStatus) {
    setPending(true);
    setError("");
    scope.setLocked(true);
    try {
      if (
        !(
          await Promise.all([...scope.savers].map((saver) => saver.flush()))
        ).every(Boolean)
      ) {
        setError(
          "Some drafts could not be saved. Resolve the save errors before changing status.",
        );
        return;
      }
      // A status update does not replace mounted draft editors or discard their inputs.
      const saved = await api<ApplicationView>(
        `/api/applications/${initial.id}/status`,
        "POST",
        { expectedRevision: autosave.current().revision, status: nextStatus },
      );
      setStatus(saved.status);
      autosave.advanceRevision(saved.revision);
      await client.invalidateQueries({ queryKey: ["submissions", initial.id] });
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setPending(false);
      scope.setLocked(false);
    }
  }
  return (
    <>
      <div className="heading-row">
        <div className="page-heading compact">
          <span className="eyebrow">APPLICATION WORKSPACE</span>
          <h1>{content.position}</h1>
          <p>
            {content.company} · Created{" "}
            {new Date(initial.createdAt).toLocaleDateString()}
          </p>
        </div>
        <span className="badge">{status}</span>
      </div>
      <section className="editor-panel">
        <div className="panel-heading">
          <h2>Application details</h2>
          <SaveFeedback
            state={autosave}
            retry={autosave.retry}
            reload={reload}
          />
        </div>
        <fieldset disabled={pending}>
          <div className="form-grid">
            <label className="field">
              <span>Company</span>
              <input
                value={content.company}
                maxLength={200}
                onChange={(event) =>
                  setContent({ ...content, company: event.target.value })
                }
              />
            </label>
            <label className="field">
              <span>Position</span>
              <input
                value={content.position}
                maxLength={200}
                onChange={(event) =>
                  setContent({ ...content, position: event.target.value })
                }
              />
            </label>
          </div>
          <label className="field">
            <span>Job description</span>
            <textarea
              rows={7}
              value={content.jobDescription}
              maxLength={80000}
              onChange={(event) =>
                setContent({ ...content, jobDescription: event.target.value })
              }
            />
          </label>
          <div className="form-actions">
            <Button variant="outline" onClick={() => void autosave.save()}>
              Save details now
            </Button>
            {status === "Draft" && (
              <Button
                disabled={pending}
                onClick={() => transition("Submitted")}
              >
                Mark Submitted
              </Button>
            )}
            {status !== "Draft" && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => transition("Draft")}
              >
                Reopen as Draft
              </Button>
            )}
            {status !== "Archived" && (
              <Button
                variant="ghost"
                disabled={pending}
                onClick={() => transition("Archived")}
              >
                Archive application
              </Button>
            )}
          </div>
        </fieldset>
        <p className="muted">
          Mark Submitted manually after submitting externally. History preserves
          saved résumé content and approved answers; save all drafts before
          recording submission.
        </p>
        {error && (
          <p className="error-box" role="alert">
            {error}
          </p>
        )}
      </section>
      <details className="editor-panel">
        <summary>Application résumé draft · separate from master</summary>
        <p className="muted">
          Started from master revision {initial.masterRevision}. Changes here
          never modify your master résumé. Tailoring, templates and PDF export
          are not connected yet.
        </p>
        <MasterForm
          initial={{
            revision: initial.resumeRevision,
            content: initial.resumeDraft,
          }}
          applicationId={initial.id}
        />
      </details>
      <QuestionCollection applicationId={initial.id} />
      {(submissions.data?.length ?? 0) > 0 && (
        <section className="editor-panel">
          <h2 className="section-heading">Submission history</h2>
          {submissions.data?.map((submission) => (
            <details className="submission-entry" key={submission.id}>
              <summary>
                {new Date(submission.submittedAt).toLocaleString()} ·{" "}
                {submission.content.company}
              </summary>
              <h3>{submission.content.position}</h3>
              <p className="answer-text">{submission.content.jobDescription}</p>
              <h4>Saved résumé content</h4>
              <p>{submission.content.resume.name}</p>
              {submission.content.resume.sections.map((section) => (
                <div key={section.id}>
                  <h4>{section.title}</h4>
                  {section.items.map((item) => (
                    <div key={item.id}>
                      <strong>{item.title}</strong> · {item.subtitle}
                      <ul>
                        {item.bullets.map((bullet) => (
                          <li key={bullet.id}>{bullet.text}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ))}
              <h4>Approved answers</h4>
              {submission.content.answers.map((answer) => (
                <div key={answer.id}>
                  <strong>{answer.questionText}</strong>
                  <p className="answer-text">{answer.answer}</p>
                </div>
              ))}
            </details>
          ))}
        </section>
      )}
      {submissions.isError && (
        <p className="error-box" role="alert">
          Submission history could not load.{" "}
          <Button variant="outline" onClick={() => submissions.refetch()}>
            Retry history
          </Button>
        </p>
      )}
    </>
  );
}
