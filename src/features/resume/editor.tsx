"use client";

import { useState } from "react";
import { useForm, useFieldArray, type UseFormReturn } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, ArrowUp, ArrowDown, Trash2, FileText } from "lucide-react";
import { masterResumeSchema, blankResume, type MasterResumeContent, type ResumeSection } from "@/features/content/schema";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { useUnsaved } from "@/lib/use-unsaved";

type Master = { revision: number; content: MasterResumeContent };
type ResumeForm = UseFormReturn<MasterResumeContent>;

export function ResumeEditor() {
  const query = useQuery({ queryKey: ["master-resume"], queryFn: () => api<Master>("/api/master-resume") });
  return <><div className="page-heading compact"><span className="eyebrow">THE FOUNDATION</span><h1>Your master résumé.</h1><p>One thoughtful record of your experience. Yours to shape.</p></div>
    <div className="info-banner"><FileText size={20} /><p>Edit your original content here. Application-specific changes will remain separate. <strong>Preview and PDF export arrive in a later phase.</strong></p></div>
    {query.isPending && <p role="status">Opening your résumé…</p>}
    {query.isError && <div role="alert" className="error-box">{query.error.message} <Button variant="outline" onClick={() => query.refetch()}>Retry connection</Button></div>}
    {query.data && <MasterForm initial={query.data} />}
  </>;
}
function MasterForm({ initial }: { initial: Master }) {
  const client = useQueryClient();
  const [revision, setRevision] = useState(initial.revision);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const form = useForm<MasterResumeContent>({ defaultValues: initial.content ?? blankResume() });
  const sections = useFieldArray({ control: form.control, name: "sections", keyName: "formKey" });
  useUnsaved(form.formState.isDirty);
  async function save(content: MasterResumeContent) {
    const result = masterResumeSchema.safeParse(content);
    if (!result.success) {
      setError(result.error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; "));
      return;
    }
    setPending(true); setError(""); setSaved(false);
    try {
      const master = await api<Master>("/api/master-resume", "PUT", { expectedRevision: revision, content: result.data });
      setRevision(master.revision); form.reset(master.content); setSaved(true); setConflict(false);
      client.setQueryData(["master-resume"], master);
    } catch (error) { setError((error as Error).message); setConflict(error instanceof ApiError && error.code === "conflict"); }
    finally { setPending(false); }
  }
  const contact = (name: "name" | "email" | "phone" | "location" | "website", label: string, type = "text") => <label className="field"><span>{label}</span><input type={type} {...form.register(name)} /></label>;
  return <form onSubmit={form.handleSubmit(save)}>
    <div className="save-toolbar"><span role="status">{pending ? "Saving…" : form.formState.isDirty ? "Unsaved changes" : saved ? "Saved to your computer" : `Saved version · revision ${revision}`}</span><Button type="submit" disabled={pending}>Save master résumé</Button></div>
    {error && <div role="alert" className="error-box">{error}{conflict && <Button variant="outline" onClick={async () => { const master = await api<Master>("/api/master-resume"); setRevision(master.revision); form.reset(master.content); setError(""); setConflict(false); }}>Load latest saved version</Button>}</div>}
    <fieldset disabled={pending}>
      <section className="editor-panel"><div className="panel-heading"><h2>The essentials</h2><span className="muted">Contact details stay local.</span></div><div className="form-grid">{contact("name", "Full name")}{contact("email", "Email", "email")}{contact("phone", "Phone")}{contact("location", "Location")}{contact("website", "Website", "url")}</div><label className="field"><span>Professional summary</span><textarea rows={3} {...form.register("summary")} /></label></section>
      {sections.fields.map((section, index) => <SectionFields key={section.formKey} form={form} index={index} total={sections.fields.length} remove={() => { if (window.confirm("Remove this section and its items?")) sections.remove(index); }} move={direction => sections.move(index, index + direction)} />)}
      <Button variant="outline" onClick={() => sections.append({ id: crypto.randomUUID(), kind: "experience", title: "Experience", items: [] })}><Plus size={17} />Add section</Button>
    </fieldset>
  </form>;
}
function SectionFields({ form, index, total, remove, move }: { form: ResumeForm; index: number; total: number; remove: () => void; move: (direction: number) => void }) {
  const items = useFieldArray({ control: form.control, name: `sections.${index}.items`, keyName: "formKey" });
  return <section className="editor-panel"><div className="panel-heading"><h2>Section {index + 1}</h2><div className="icon-actions"><Button variant="ghost" size="sm" aria-label="Move section up" disabled={index === 0} onClick={() => move(-1)}><ArrowUp size={16} /></Button><Button variant="ghost" size="sm" aria-label="Move section down" disabled={index === total - 1} onClick={() => move(1)}><ArrowDown size={16} /></Button><Button variant="ghost" size="sm" aria-label="Remove section" onClick={remove}><Trash2 size={16} /></Button></div></div>
    <div className="form-grid"><label className="field"><span>Section title</span><input {...form.register(`sections.${index}.title`)} /></label><label className="field"><span>Section type</span><select {...form.register(`sections.${index}.kind`)}>{(["experience", "skills", "education", "projects", "custom"] as ResumeSection["kind"][]).map(kind => <option key={kind} value={kind}>{kind.charAt(0).toUpperCase() + kind.slice(1)}</option>)}</select></label></div>
    {items.fields.map((item, itemIndex) => <ItemFields key={item.formKey} form={form} sectionIndex={index} index={itemIndex} total={items.fields.length} remove={() => { if (window.confirm("Remove this item?")) items.remove(itemIndex); }} move={direction => items.move(itemIndex, itemIndex + direction)} />)}
    <Button variant="outline" size="sm" onClick={() => items.append({ id: crypto.randomUUID(), title: "", subtitle: "", startDate: "", endDate: "", bullets: [] })}><Plus size={15} />Add item</Button>
  </section>;
}
function ItemFields({ form, sectionIndex, index, total, remove, move }: { form: ResumeForm; sectionIndex: number; index: number; total: number; remove: () => void; move: (direction: number) => void }) {
  const base = `sections.${sectionIndex}.items.${index}` as const;
  const bullets = useFieldArray({ control: form.control, name: `${base}.bullets`, keyName: "formKey" });
  return <div className="resume-item"><div className="item-heading"><strong>Item {index + 1}</strong><div className="icon-actions"><Button variant="ghost" size="sm" aria-label="Move item up" disabled={index === 0} onClick={() => move(-1)}><ArrowUp size={14} /></Button><Button variant="ghost" size="sm" aria-label="Move item down" disabled={index === total - 1} onClick={() => move(1)}><ArrowDown size={14} /></Button><Button variant="ghost" size="sm" aria-label="Remove item" onClick={remove}><Trash2 size={14} /></Button></div></div>
    <div className="form-grid"><label className="field"><span>Item title</span><input {...form.register(`${base}.title`)} /></label><label className="field"><span>Organization or subtitle</span><input {...form.register(`${base}.subtitle`)} /></label><label className="field"><span>Start date</span><input placeholder="YYYY or YYYY-MM" {...form.register(`${base}.startDate`)} /></label><label className="field"><span>End date</span><input placeholder="Leave blank if current" {...form.register(`${base}.endDate`)} /></label></div>
    {bullets.fields.map((bullet, i) => <div className="bullet-row" key={bullet.formKey}><label className="field"><span>Bullet text</span><textarea rows={2} {...form.register(`${base}.bullets.${i}.text`)} /></label><div className="icon-actions"><Button variant="ghost" size="sm" aria-label="Move bullet up" disabled={i === 0} onClick={() => bullets.move(i, i - 1)}><ArrowUp size={14} /></Button><Button variant="ghost" size="sm" aria-label="Move bullet down" disabled={i === bullets.fields.length - 1} onClick={() => bullets.move(i, i + 1)}><ArrowDown size={14} /></Button><Button variant="ghost" size="sm" aria-label="Remove bullet" onClick={() => bullets.remove(i)}><Trash2 size={14} /></Button></div></div>)}
    <Button variant="ghost" size="sm" onClick={() => bullets.append({ id: crypto.randomUUID(), text: "" })}><Plus size={15} />Add bullet</Button>
  </div>;
}
