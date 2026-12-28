"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  BookOpen,
  ShieldCheck,
  Pencil,
  Trash2,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { useUnsaved } from "@/lib/use-unsaved";
import {
  careerContentSchema,
  careerKinds,
  type CareerContent,
} from "@/features/content/schema";
import type { SourceView } from "@/server/content/store";
import { EmbeddingAction } from "@/features/usage/embedding-action";

const labels = {
  role: "Role",
  project: "Project",
  skill: "Skill",
  accomplishment: "Accomplishment",
};
const defaults = () =>
  careerContentSchema.parse({ kind: "accomplishment", title: "Untitled" });

export function CareerEditor() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["career"],
    queryFn: () => api<SourceView[]>("/api/career"),
  });
  const [editing, setEditing] = useState<SourceView | "new" | null>(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [pending, setPending] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const form = useForm<CareerContent>({ defaultValues: defaults() });
  const kind = useWatch({ control: form.control, name: "kind" });
  useUnsaved(editing !== null && form.formState.isDirty);

  function open(source: SourceView | "new") {
    if (
      editing &&
      form.formState.isDirty &&
      !window.confirm("Discard your unsaved source changes?")
    )
      return;
    setEditing(source);
    setError("");
    setConflict(false);
    form.reset(
      source === "new"
        ? { ...defaults(), title: "" }
        : { ...source.content, parentId: source.parentId },
    );
  }
  async function save(content: CareerContent) {
    const result = careerContentSchema.safeParse(content);
    if (!result.success) {
      for (const issue of result.error.issues)
        form.setError(issue.path[0] as keyof CareerContent, {
          message: issue.message,
        });
      return;
    }
    setPending(true);
    setError("");
    try {
      if (editing === "new") await api("/api/career", "POST", result.data);
      else if (editing)
        await api(`/api/career/${editing.id}`, "PUT", {
          expectedRevision: editing.revision,
          content: result.data,
        });
      setEditing(null);
      form.reset();
      await client.invalidateQueries({ queryKey: ["career"] });
    } catch (error) {
      setError((error as Error).message);
      setConflict(error instanceof ApiError && error.code === "conflict");
    } finally {
      setPending(false);
    }
  }
  async function action(
    source: SourceView,
    action: "verify" | "share" | "delete",
  ) {
    setPending(true);
    setError("");
    try {
      if (action === "delete")
        await api(`/api/career/${source.id}`, "DELETE", {
          expectedRevision: source.revision,
        });
      else
        await api(`/api/career/${source.id}/verification`, "POST", {
          action,
          expectedRevision: source.revision,
          value: action === "verify" ? !source.verified : !source.shareable,
        });
      setDeleting(null);
      await client.invalidateQueries({ queryKey: ["career"] });
    } catch (error) {
      setError((error as Error).message);
      await client.invalidateQueries({ queryKey: ["career"] });
    } finally {
      setPending(false);
    }
  }
  const sources = query.data ?? [];
  const filtered = sources.filter(
    (source) =>
      (filter === "all" || source.kind === filter) &&
      `${source.content.title} ${source.content.organization} ${source.content.description} ${source.content.contribution}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const field = (
    name: keyof CareerContent,
    label: string,
    multiline = false,
  ) => (
    <label className="field" key={name}>
      <span>{label}</span>
      {multiline ? (
        <textarea
          rows={3}
          {...form.register(name)}
          aria-invalid={!!form.formState.errors[name]}
        />
      ) : (
        <input
          {...form.register(name)}
          aria-invalid={!!form.formState.errors[name]}
        />
      )}
      <span className="field-error">
        {form.formState.errors[name]?.message}
      </span>
    </label>
  );

  return (
    <>
      <div className="heading-row">
        <div className="page-heading compact">
          <span className="eyebrow">THE FULL PICTURE</span>
          <h1>Your career knowledge.</h1>
          <p>The work, decisions, and experience behind your story.</p>
        </div>
        <Button onClick={() => open("new")}>
          <Plus size={17} />
          Add career source
        </Button>
      </div>
      <div className="info-banner">
        <ShieldCheck size={20} />
        <p>
          New facts are <strong>unverified and local only</strong>. Review each
          source before allowing it into AI requests. Search embeddings require
          a separate, explicit request.
        </p>
      </div>
      {query.isError && (
        <div className="error-box" role="alert">
          {query.error.message}{" "}
          <Button variant="outline" onClick={() => query.refetch()}>
            Retry connection
          </Button>
        </div>
      )}
      {error && (
        <div className="error-box" role="alert">
          {error}
          {conflict && editing && editing !== "new" && (
            <Button
              variant="outline"
              onClick={async () => {
                if (
                  !window.confirm(
                    "Replace your unsaved input with the latest saved version?",
                  )
                )
                  return;
                const fresh = await query.refetch();
                const source = fresh.data?.find((s) => s.id === editing.id);
                if (source) {
                  form.reset({ ...source.content, parentId: source.parentId });
                  setEditing(source);
                  setError("");
                  setConflict(false);
                }
              }}
            >
              Load latest saved version
            </Button>
          )}
        </div>
      )}
      {editing !== null && (
        <section className="editor-panel">
          <div className="panel-heading">
            <h2>
              {editing === "new" ? "Capture an experience" : "Edit your source"}
            </h2>
            <span className="muted">Save first, then review and verify.</span>
          </div>
          <form onSubmit={form.handleSubmit(save)}>
            <p role="status" className="muted">
              {form.formState.isDirty
                ? "Unsaved changes"
                : "No unsaved changes"}
            </p>
            <fieldset disabled={pending}>
              <div className="form-grid">
                <label className="field">
                  <span>Source type</span>
                  <select
                    {...form.register("kind")}
                    disabled={editing !== "new"}
                  >
                    {careerKinds.map((kind) => (
                      <option key={kind} value={kind}>
                        {labels[kind]}
                      </option>
                    ))}
                  </select>
                </label>
                {field("title", "Title")}
                {field("organization", "Organization")}
                {kind === "accomplishment" && (
                  <label className="field">
                    <span>Linked role or project</span>
                    <select
                      {...form.register("parentId", {
                        setValueAs: (value) => value || null,
                      })}
                    >
                      <option value="">No linked source</option>
                      {sources
                        .filter(
                          (s) => s.kind === "role" || s.kind === "project",
                        )
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.content.title}
                          </option>
                        ))}
                    </select>
                    <span className="field-error">
                      {form.formState.errors.parentId?.message}
                    </span>
                  </label>
                )}
                {field("startDate", "Start date (year or YYYY-MM)")}
                {field("endDate", "End date (blank if current)")}
                {field("url", "Source website")}
              </div>
              {field("description", "Description", true)}
              {kind === "accomplishment" && (
                <>
                  <div className="form-grid">
                    {field("situation", "Situation or problem", true)}
                    {field("contribution", "Personal contribution", true)}
                    {field("decisions", "Technical decisions", true)}
                    {field("outcome", "Outcome (if known)", true)}
                  </div>
                  {field("technologies", "Technologies")}
                  {field("themes", "Themes")}
                </>
              )}
              <div className="form-actions">
                <Button type="submit" disabled={pending}>
                  {pending ? "Saving…" : "Save source"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (
                      !form.formState.isDirty ||
                      window.confirm("Discard unsaved changes?")
                    ) {
                      setEditing(null);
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
        <div className="tabs" aria-label="Filter sources">
          {["all", ...careerKinds].map((type) => (
            <button
              key={type}
              className={filter === type ? "active" : ""}
              onClick={() => setFilter(type)}
            >
              {type === "all"
                ? "All experience"
                : labels[type as keyof typeof labels]}
            </button>
          ))}
        </div>
        <label className="search-field">
          <span className="sr-only">Search career knowledge</span>
          <input
            placeholder="Find an experience…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>
      {query.isPending ? (
        <p role="status">Opening your knowledge base…</p>
      ) : filtered.length ? (
        <div className="source-list">
          {filtered.map((source) => (
            <article className="source-card" key={source.id}>
              <div className="source-top">
                <span className="source-kind">
                  {labels[source.kind as keyof typeof labels]}
                </span>
                <span className="muted">Revision {source.revision}</span>
              </div>
              <h2>{source.content.title}</h2>
              {source.content.organization && (
                <p className="source-organization">
                  {source.content.organization}
                </p>
              )}
              <p className="source-description">
                {source.content.contribution ||
                  source.content.description ||
                  "Add the details that make this experience yours."}
              </p>
              <div className="source-badges">
                <span className={source.verified ? "badge verified" : "badge"}>
                  {source.verified ? "Verified" : "Unverified"}
                </span>
                <span className={source.shareable ? "badge verified" : "badge"}>
                  {source.shareable ? "AI sharing allowed" : "Local only"}
                </span>
              </div>
              <details>
                <summary>
                  Review all facts <ChevronDown size={14} />
                </summary>
                <dl className="source-facts">
                  {Object.entries(source.content)
                    .filter(
                      ([key, value]) =>
                        value && key !== "kind" && key !== "parentId",
                    )
                    .map(([key, value]) => (
                      <div key={key}>
                        <dt>{key.replace(/([A-Z])/g, " $1")}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                </dl>
                <p className="muted">
                  Provenance:{" "}
                  {source.provenance === "manual"
                    ? "Entered manually"
                    : "Locally staged document"}
                  . Review against your original source before verifying.
                </p>
              </details>
              <div className="source-actions">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => action(source, "verify")}
                >
                  {source.verified ? "Mark unverified" : "Review and verify"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending || !source.verified}
                  onClick={() => action(source, "share")}
                >
                  {source.shareable ? "Keep local only" : "Allow AI sharing"}
                </Button>
                <span className="action-spacer" />
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Edit source"
                  disabled={pending}
                  onClick={() => open(source)}
                >
                  <Pencil size={16} />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Delete source"
                  disabled={pending}
                  onClick={() => setDeleting(source.id)}
                >
                  <Trash2 size={16} />
                </Button>
              </div>
              {source.verified && source.shareable && (
                <EmbeddingAction
                  key={`${source.id}:${source.revision}`}
                  kind="source"
                  id={source.id}
                />
              )}
              {deleting === source.id && (
                <div className="delete-confirm">
                  <p>
                    Remove this source from active use? Historical content
                    remains intact.
                  </p>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={pending}
                    onClick={() => action(source, "delete")}
                  >
                    Confirm deletion
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleting(null)}
                  >
                    Cancel
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        !query.isError && (
          <div className="empty-state">
            <BookOpen size={34} />
            <h2>
              {search || filter !== "all"
                ? "No matching experiences."
                : "There’s more to your story."}
            </h2>
            <p>
              Start with a role, a project, a skill, or a moment you made a
              difference.
              <br />
              You can fill in the details as you go.
            </p>
            <Button variant="outline" onClick={() => open("new")}>
              Add your first source <Plus size={16} />
            </Button>
          </div>
        )
      )}
    </>
  );
}
