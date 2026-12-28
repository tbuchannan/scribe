"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useUnsaved } from "@/lib/use-unsaved";
import { applicationSchema, statuses, type ApplicationInput } from "./schema";
import type { ApplicationView } from "@/server/applications/store";

export function ApplicationsList() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [duplicates, setDuplicates] = useState<
    Pick<ApplicationView, "id" | "company" | "position">[]
  >([]);
  const query = useQuery({
    queryKey: ["applications", search, status],
    queryFn: () =>
      api<ApplicationView[]>(
        `/api/applications?search=${encodeURIComponent(search)}&status=${status}`,
      ),
  });
  const form = useForm<ApplicationInput>({
    defaultValues: { company: "", position: "", jobDescription: "" },
  });
  useUnsaved(creating && form.formState.isDirty);
  async function create(content: ApplicationInput, allowDuplicate = false) {
    const parsed = applicationSchema.safeParse(content);
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        form.setError(issue.path[0] as keyof ApplicationInput, {
          message: issue.message,
        });
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await api<{
        application: ApplicationView | null;
        duplicates: typeof duplicates;
      }>("/api/applications", "POST", { content: parsed.data, allowDuplicate });
      if (!result.application) setDuplicates(result.duplicates);
      else {
        form.reset();
        setCreating(false);
        router.push(`/applications/${result.application.id}`);
      }
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <div className="heading-row">
        <div className="page-heading compact">
          <span className="eyebrow">MAKE ROOM FOR WHAT’S NEXT</span>
          <h1>Your applications.</h1>
          <p>A calm place to prepare each next step.</p>
        </div>
        <Button
          onClick={() => {
            setCreating(true);
            setDuplicates([]);
          }}
        >
          <Plus size={17} />
          New application
        </Button>
      </div>
      {creating && (
        <section className="editor-panel">
          <h2 className="section-heading">Start an application</h2>
          <form onSubmit={form.handleSubmit((content) => create(content))}>
            <fieldset disabled={pending}>
              <div className="form-grid">
                {(
                  [
                    ["company", "Company"],
                    ["position", "Position"],
                  ] as const
                ).map(([key, label]) => (
                  <label className="field" key={key}>
                    <span>{label}</span>
                    <input
                      {...form.register(key)}
                      aria-invalid={!!form.formState.errors[key]}
                      aria-describedby={
                        form.formState.errors[key] ? `${key}-error` : undefined
                      }
                    />
                    <span className="field-error" id={`${key}-error`}>
                      {form.formState.errors[key]?.message}
                    </span>
                  </label>
                ))}
              </div>
              <label className="field">
                <span>Job description</span>
                <textarea
                  rows={7}
                  {...form.register("jobDescription")}
                  aria-invalid={!!form.formState.errors.jobDescription}
                  aria-describedby="jd-error"
                />
                <span className="field-error" id="jd-error">
                  {form.formState.errors.jobDescription?.message}
                </span>
              </label>
              {error && (
                <p role="alert" className="error-box">
                  {error}
                </p>
              )}
              {duplicates.length > 0 && (
                <div className="duplicate-warning" role="status">
                  <strong>A similar application already exists.</strong>
                  <p>
                    Reopen it or create a separate record for this application.
                  </p>
                  {duplicates.map((application) => (
                    <p key={application.id}>
                      <Link
                        href={`/applications/${application.id}`}
                        className="text-link"
                        onClick={() => form.reset()}
                      >
                        Reopen existing application
                      </Link>{" "}
                      · {application.company} / {application.position}
                    </p>
                  ))}
                  <Button
                    variant="outline"
                    onClick={() => void create(form.getValues(), true)}
                  >
                    Create distinct application
                  </Button>
                </div>
              )}
              <div className="form-actions">
                <Button type="submit">
                  {pending ? "Creating…" : "Create application"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (
                      !form.formState.isDirty ||
                      window.confirm("Discard this unsaved application?")
                    ) {
                      setCreating(false);
                      form.reset();
                    }
                  }}
                >
                  Cancel
                </Button>
              </div>
            </fieldset>
          </form>
        </section>
      )}
      <div className="collection-toolbar">
        <label className="search-field">
          <span className="sr-only">Search applications</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search company or position…"
          />
        </label>
        <label className="filter-field">
          Status{" "}
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="all">All applications</option>
            {statuses.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
      </div>
      {query.isPending && <p role="status">Loading applications…</p>}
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
            {search || status !== "all"
              ? "No matching applications."
              : "Your next opportunity starts with a draft."}
          </h2>
          <p>
            Paste a job description and prepare your materials at your pace.
          </p>
        </div>
      )}
      <div className="source-list">
        {query.data?.map((application) => (
          <Link
            href={`/applications/${application.id}`}
            className="source-card application-card"
            key={application.id}
          >
            <div>
              <span className="source-kind">{application.company}</span>
              <h2>{application.position}</h2>
              <span className="muted">
                Created {new Date(application.createdAt).toLocaleDateString()}
              </span>
            </div>
            <span className="badge">{application.status}</span>
            <ArrowUpRight size={20} />
          </Link>
        ))}
      </div>
    </>
  );
}
