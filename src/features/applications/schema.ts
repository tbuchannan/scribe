import { z } from "zod";
import type { MasterResumeContent } from "@/features/content/schema";

export const statuses = ["Draft", "Submitted", "Archived"] as const;
export type ApplicationStatus = (typeof statuses)[number];
export const applicationSchema = z.strictObject({
  company: z.string().trim().min(1, "Company is required.").max(200),
  position: z.string().trim().min(1, "Position is required.").max(200),
  jobDescription: z
    .string()
    .trim()
    .min(1, "Paste the full job description.")
    .max(80000),
});
export type ApplicationInput = z.infer<typeof applicationSchema>;
export const constraintsSchema = z.strictObject({
  words: z.number().int().positive().max(100000).optional(),
  characters: z.number().int().positive().max(100000).optional(),
  sentences: z.number().int().positive().max(10000).optional(),
  tone: z.string().max(200).optional(),
});
export const questionSchema = z.strictObject({
  text: z.string().max(16000),
  answer: z.string().max(80000),
  constraints: constraintsSchema.default({}),
  useJobDescription: z.boolean().default(true),
});
export type QuestionInput = z.infer<typeof questionSchema>;
export function normalizeDuplicateText(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}
export function transitionAllowed(
  from: ApplicationStatus,
  to: ApplicationStatus,
): boolean {
  return (
    from !== to &&
    (
      {
        Draft: ["Submitted", "Archived"],
        Submitted: ["Draft", "Archived"],
        Archived: ["Draft"],
      } as Record<ApplicationStatus, string[]>
    )[from].includes(to)
  );
}
export function approvalViolations(
  input: z.input<typeof questionSchema>,
): string[] {
  const errors: string[] = [];
  if (!input.text.trim()) errors.push("Enter a question before approving.");
  if (!input.answer.trim()) errors.push("Enter an answer before approving.");
  const limits = input.constraints ?? {};
  if (
    limits.words &&
    input.answer.trim().split(/\s+/u).filter(Boolean).length > limits.words
  )
    errors.push(`Answer exceeds ${limits.words} words.`);
  if (limits.characters && [...input.answer].length > limits.characters)
    errors.push(`Answer exceeds ${limits.characters} characters.`);
  if (
    limits.sentences &&
    input.answer
      .split(/[.!?]+/u)
      .map((text) => text.trim())
      .filter(Boolean).length > limits.sentences
  )
    errors.push(`Answer exceeds ${limits.sentences} sentences.`);
  return errors;
}
export type ApprovedAnswerContent = {
  id: string;
  questionId: string;
  questionText: string;
  answer: string;
  constraints: QuestionInput["constraints"];
  approvedAt: Date;
};
export type SubmissionContent = ApplicationInput & {
  resume: MasterResumeContent;
  questions: {
    id: string;
    text: string;
    constraints: QuestionInput["constraints"];
    useJobDescription: boolean;
  }[];
  answers: ApprovedAnswerContent[];
};
