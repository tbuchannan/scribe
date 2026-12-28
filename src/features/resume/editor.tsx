"use client";

import { useState } from "react";
import {
  useForm,
  useFieldArray,
  useWatch,
  type UseFormReturn,
} from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import { Plus, ArrowUp, ArrowDown, Trash2, FileText } from "lucide-react";
import {
  masterResumeSchema,
  blankResume,
  type MasterResumeContent,
  type ResumeSection,
} from "@/features/content/schema";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAutosave } from "@/lib/use-autosave";
import { useAutosaveScope } from "@/lib/autosave-scope";
import type { ApplicationView } from "@/server/applications/store";

type Master = { revision: number; content: MasterResumeContent };
type ResumeForm = UseFormReturn<MasterResumeContent>;

export function ResumeEditor() {
  const query = useQuery({
    queryKey: ["master-resume"],
    queryFn: () => api<Master>("/api/master-resume"),
  });
  return (
    <>
      <div className="page-heading compact">
        <span className="eyebrow">THE FOUNDATION</span>
        <h1>Your master résumé.</h1>
        <p>One thoughtful record of your experience. Yours to shape.</p>
      </div>
      <div className="info-banner">
        <FileText size={20} />
        <p>
          Edit your original content here. Application-specific changes will
          remain separate.{" "}
          <strong>Preview and PDF export arrive in a later phase.</strong>
        </p>
      </div>
      {query.isPending && <p role="status">Opening your résumé…</p>}
      {query.isError && (
        <div role="alert" className="error-box">
          {query.error.message}{" "}
          <Button variant="outline" onClick={() => query.refetch()}>
            Retry connection
          </Button>
        </div>
      )}
      {query.data && <MasterForm initial={query.data} />}
    </>
  );
}
export function MasterForm({
  initial,
  applicationId,
}: {
  initial: Master;
  applicationId?: string;
}) {
  const scope = useAutosaveScope();
  const [reloadError, setReloadError] = useState("");
  const form = useForm<MasterResumeContent>({
    defaultValues: initial.content ?? blankResume(),
  });
  const sections = useFieldArray({
    control: form.control,
    name: "sections",
    keyName: "formKey",
  });
  const values = useWatch({ control: form.control }) as MasterResumeContent;
  const autosave = useAutosave(
    initial.content,
    initial.revision,
    values,
    async (content, expectedRevision) => {
      const result = masterResumeSchema.safeParse(content);
      if (!result.success)
        throw new Error(result.error.issues.map((i) => i.message).join("; "));
      if (applicationId) {
        const saved = await api<ApplicationView>(
          `/api/applications/${applicationId}/resume`,
          "PUT",
          { expectedRevision, content: result.data },
        );
        return { revision: saved.resumeRevision };
      }
      return api<Master>("/api/master-resume", "PUT", {
        expectedRevision,
        content: result.data,
      });
    },
  );
  async function reload() {
    setReloadError("");
    try {
      const master = applicationId
        ? await api<ApplicationView>(`/api/applications/${applicationId}`).then(
            (row) => ({
              revision: row.resumeRevision,
              content: row.resumeDraft,
            }),
          )
        : await api<Master>("/api/master-resume");
      autosave.reset(master.content, master.revision);
      form.reset(master.content);
    } catch (error) {
      setReloadError((error as Error).message);
    }
  }
  const contact = (
    name: "name" | "email" | "phone" | "location" | "website",
    label: string,
    type = "text",
  ) => (
    <label className="field">
      <span>{label}</span>
      <input type={type} {...form.register(name)} />
    </label>
  );
  return (
    <form
      onSubmit={form.handleSubmit(() => {
        void (autosave.status === "error" ? autosave.retry() : autosave.save());
      })}
    >
      <div className="save-toolbar">
        <span role="status">
          {
            {
              saved: "Saved to your computer",
              unsaved: "Unsaved changes",
              saving: "Saving…",
              error: "Save failed",
              conflict: "Save conflict",
            }[autosave.status]
          }
        </span>
        <Button type="submit" disabled={autosave.status === "saving"}>
          {applicationId ? "Save résumé draft" : "Save master résumé"}
        </Button>
      </div>
      {(autosave.error || reloadError) && (
        <div role="alert" className="error-box">
          {reloadError || autosave.error}
          {autosave.status === "conflict" ? (
            <Button variant="outline" onClick={reload}>
              Load latest saved version
            </Button>
          ) : (
            <Button variant="outline" onClick={() => void autosave.retry()}>
              Retry save
            </Button>
          )}
        </div>
      )}
      <fieldset disabled={scope?.locked}>
        <section className="editor-panel">
          <div className="panel-heading">
            <h2>The essentials</h2>
            <span className="muted">Contact details stay local.</span>
          </div>
          <div className="form-grid">
            {contact("name", "Full name")}
            {contact("email", "Email", "email")}
            {contact("phone", "Phone")}
            {contact("location", "Location")}
            {contact("website", "Website", "url")}
          </div>
          <label className="field">
            <span>Professional summary</span>
            <textarea rows={3} {...form.register("summary")} />
          </label>
        </section>
        {sections.fields.map((section, index) => (
          <SectionFields
            key={section.formKey}
            form={form}
            index={index}
            total={sections.fields.length}
            remove={() => {
              if (window.confirm("Remove this section and its items?"))
                sections.remove(index);
            }}
            move={(direction) => sections.move(index, index + direction)}
          />
        ))}
        <Button
          variant="outline"
          onClick={() =>
            sections.append({
              id: crypto.randomUUID(),
              kind: "experience",
              title: "Experience",
              items: [],
            })
          }
        >
          <Plus size={17} />
          Add section
        </Button>
      </fieldset>
    </form>
  );
}
function SectionFields({
  form,
  index,
  total,
  remove,
  move,
}: {
  form: ResumeForm;
  index: number;
  total: number;
  remove: () => void;
  move: (direction: number) => void;
}) {
  const items = useFieldArray({
    control: form.control,
    name: `sections.${index}.items`,
    keyName: "formKey",
  });
  return (
    <section className="editor-panel">
      <div className="panel-heading">
        <h2>Section {index + 1}</h2>
        <div className="icon-actions">
          <Button
            variant="ghost"
            size="sm"
            aria-label="Move section up"
            disabled={index === 0}
            onClick={() => move(-1)}
          >
            <ArrowUp size={16} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Move section down"
            disabled={index === total - 1}
            onClick={() => move(1)}
          >
            <ArrowDown size={16} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Remove section"
            onClick={remove}
          >
            <Trash2 size={16} />
          </Button>
        </div>
      </div>
      <div className="form-grid">
        <label className="field">
          <span>Section title</span>
          <input {...form.register(`sections.${index}.title`)} />
        </label>
        <label className="field">
          <span>Section type</span>
          <select {...form.register(`sections.${index}.kind`)}>
            {(
              [
                "experience",
                "skills",
                "education",
                "projects",
                "custom",
              ] as ResumeSection["kind"][]
            ).map((kind) => (
              <option key={kind} value={kind}>
                {kind.charAt(0).toUpperCase() + kind.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {items.fields.map((item, itemIndex) => (
        <ItemFields
          key={item.formKey}
          form={form}
          sectionIndex={index}
          index={itemIndex}
          total={items.fields.length}
          remove={() => {
            if (window.confirm("Remove this item?")) items.remove(itemIndex);
          }}
          move={(direction) => items.move(itemIndex, itemIndex + direction)}
        />
      ))}
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          items.append({
            id: crypto.randomUUID(),
            title: "",
            subtitle: "",
            startDate: "",
            endDate: "",
            bullets: [],
          })
        }
      >
        <Plus size={15} />
        Add item
      </Button>
    </section>
  );
}
function ItemFields({
  form,
  sectionIndex,
  index,
  total,
  remove,
  move,
}: {
  form: ResumeForm;
  sectionIndex: number;
  index: number;
  total: number;
  remove: () => void;
  move: (direction: number) => void;
}) {
  const base = `sections.${sectionIndex}.items.${index}` as const;
  const bullets = useFieldArray({
    control: form.control,
    name: `${base}.bullets`,
    keyName: "formKey",
  });
  return (
    <div className="resume-item">
      <div className="item-heading">
        <strong>Item {index + 1}</strong>
        <div className="icon-actions">
          <Button
            variant="ghost"
            size="sm"
            aria-label="Move item up"
            disabled={index === 0}
            onClick={() => move(-1)}
          >
            <ArrowUp size={14} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Move item down"
            disabled={index === total - 1}
            onClick={() => move(1)}
          >
            <ArrowDown size={14} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Remove item"
            onClick={remove}
          >
            <Trash2 size={14} />
          </Button>
        </div>
      </div>
      <div className="form-grid">
        <label className="field">
          <span>Item title</span>
          <input {...form.register(`${base}.title`)} />
        </label>
        <label className="field">
          <span>Organization or subtitle</span>
          <input {...form.register(`${base}.subtitle`)} />
        </label>
        <label className="field">
          <span>Start date</span>
          <input
            placeholder="YYYY or YYYY-MM"
            {...form.register(`${base}.startDate`)}
          />
        </label>
        <label className="field">
          <span>End date</span>
          <input
            placeholder="Leave blank if current"
            {...form.register(`${base}.endDate`)}
          />
        </label>
      </div>
      {bullets.fields.map((bullet, i) => (
        <div className="bullet-row" key={bullet.formKey}>
          <label className="field">
            <span>Bullet text</span>
            <textarea
              rows={2}
              {...form.register(`${base}.bullets.${i}.text`)}
            />
          </label>
          <div className="icon-actions">
            <Button
              variant="ghost"
              size="sm"
              aria-label="Move bullet up"
              disabled={i === 0}
              onClick={() => bullets.move(i, i - 1)}
            >
              <ArrowUp size={14} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Move bullet down"
              disabled={i === bullets.fields.length - 1}
              onClick={() => bullets.move(i, i + 1)}
            >
              <ArrowDown size={14} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Remove bullet"
              onClick={() => bullets.remove(i)}
            >
              <Trash2 size={14} />
            </Button>
          </div>
        </div>
      ))}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => bullets.append({ id: crypto.randomUUID(), text: "" })}
      >
        <Plus size={15} />
        Add bullet
      </Button>
    </div>
  );
}
