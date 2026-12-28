import { z } from "zod";

const text = z.string().max(8000);
const date = z.string().refine((value) => {
  if (!value) return true;
  if (!/^\d{4}(-\d{2})?(-\d{2})?$/.test(value)) return false;
  const [year, month = 1, day = 1] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    year >= 1900 &&
    year <= 2200 &&
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}, "Use a valid year, YYYY-MM or YYYY-MM-DD.");
const url = z
  .string()
  .max(2000)
  .refine((value) => {
    if (!value) return true;
    try {
      return ["http:", "https:"].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }, "Use an http or https URL.");
const datesInOrder = (value: { startDate: string; endDate: string }) =>
  !value.startDate || !value.endDate || value.startDate <= value.endDate;

export const careerKinds = [
  "role",
  "project",
  "skill",
  "accomplishment",
] as const;
export const careerContentSchema = z
  .strictObject({
    kind: z.enum(careerKinds),
    title: z.string().trim().min(1, "Title is required.").max(200),
    parentId: z.uuid().nullable().optional(),
    organization: text.default(""),
    startDate: date.default(""),
    endDate: date.default(""),
    description: text.default(""),
    situation: text.default(""),
    contribution: text.default(""),
    decisions: text.default(""),
    outcome: text.default(""),
    technologies: text.default(""),
    themes: text.default(""),
    url: url.default(""),
  })
  .refine(datesInOrder, {
    message: "End date cannot precede start date.",
    path: ["endDate"],
  });
export type CareerContent = z.infer<typeof careerContentSchema>;
export type CareerKind = CareerContent["kind"];

const bullet = z.strictObject({ id: z.uuid(), text: text });
const item = z
  .strictObject({
    id: z.uuid(),
    title: text,
    subtitle: text,
    startDate: date,
    endDate: date,
    bullets: z.array(bullet).max(100),
  })
  .refine(datesInOrder, {
    message: "End date cannot precede start date.",
    path: ["endDate"],
  });
const section = z.strictObject({
  id: z.uuid(),
  kind: z.enum(["experience", "skills", "education", "projects", "custom"]),
  title: z.string().trim().min(1).max(200),
  items: z.array(item).max(100),
});
export const masterResumeSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    name: z.string().max(200),
    email: z.union([z.literal(""), z.email()]),
    phone: z.string().max(100),
    location: z.string().max(200),
    website: url,
    summary: text,
    sections: z.array(section).max(30),
  })
  .superRefine((resume, ctx) => {
    const ids = new Set<string>();
    const add = (id: string) => {
      if (ids.has(id))
        ctx.addIssue({
          code: "custom",
          message: "Section, item and bullet IDs must be unique.",
          path: ["sections"],
        });
      ids.add(id);
    };
    for (const section of resume.sections) {
      add(section.id);
      for (const item of section.items) {
        add(item.id);
        for (const bullet of item.bullets) add(bullet.id);
      }
    }
  });
export type MasterResumeContent = z.infer<typeof masterResumeSchema>;
export type ResumeSection = MasterResumeContent["sections"][number];
export type ResumeItem = ResumeSection["items"][number];
export function blankResume(): MasterResumeContent {
  return {
    schemaVersion: 1,
    name: "",
    email: "",
    phone: "",
    location: "",
    website: "",
    summary: "",
    sections: [],
  };
}
export const snapshotSchema = z.strictObject({
  schemaVersion: z.literal(1),
  resume: masterResumeSchema,
  evidence: z
    .array(z.strictObject({ sourceId: z.uuid(), versionId: z.uuid(), text }))
    .max(1000),
});
export type SnapshotInput = z.infer<typeof snapshotSchema>;

export const candidateBatchSchema = z
  .strictObject({
    documentId: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
    master: masterResumeSchema.optional(),
    sources: z
      .array(
        z.strictObject({
          key: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
          parentKey: z.string().optional(),
          content: careerContentSchema,
        }),
      )
      .max(1000),
  })
  .superRefine((batch, ctx) => {
    const keys = new Set<string>();
    for (const source of batch.sources) {
      if (keys.has(source.key))
        ctx.addIssue({
          code: "custom",
          message: "Import source keys must be unique.",
        });
      keys.add(source.key);
      if (source.content.parentId)
        ctx.addIssue({
          code: "custom",
          message: "Use parentKey for imported relationships.",
        });
    }
    for (const source of batch.sources) {
      if (!source.parentKey) continue;
      const parent = batch.sources.find(
        (item) => item.key === source.parentKey,
      );
      if (
        source.content.kind !== "accomplishment" ||
        !parent ||
        !["role", "project"].includes(parent.content.kind)
      )
        ctx.addIssue({
          code: "custom",
          message:
            "Imported accomplishments must reference a role or project in the same batch.",
        });
    }
  });
