import { describe, expect, it } from "vitest";
import {
  careerContentSchema,
  masterResumeSchema,
  blankResume,
} from "@/features/content/schema";
import { sourceIsEligible, metadataAfterEdit } from "@/features/content/policy";

describe("structured career and résumé validation", () => {
  it("permits unknown accomplishment outcomes without inventing metrics", () => {
    expect(
      careerContentSchema.safeParse({
        kind: "accomplishment",
        title: "Improved deployment",
        contribution: "Added checks",
        outcome: "",
      }).success,
    ).toBe(true);
  });
  it("rejects invalid partial dates, reversed ranges and unsafe links", () => {
    expect(
      careerContentSchema.safeParse({
        kind: "role",
        title: "Engineer",
        organization: "Example",
        startDate: "2024-13",
      }).success,
    ).toBe(false);
    expect(
      careerContentSchema.safeParse({
        kind: "role",
        title: "Engineer",
        startDate: "2025",
        endDate: "2023",
      }).success,
    ).toBe(false);
    expect(
      careerContentSchema.safeParse({
        kind: "project",
        title: "Site",
        url: "javascript:alert(1)",
      }).success,
    ).toBe(false);
  });
  it("rejects unrecognized fields including forged verification state", () => {
    expect(
      careerContentSchema.safeParse({
        kind: "skill",
        title: "TypeScript",
        verified: true,
      }).success,
    ).toBe(false);
  });
  it("preserves Unicode and multiline bullets but rejects duplicate stable IDs", () => {
    const resume = blankResume();
    resume.name = "Renée";
    resume.sections = [
      {
        id: "00000000-0000-4000-8000-000000000001",
        kind: "custom",
        title: "Community",
        items: [
          {
            id: "00000000-0000-4000-8000-000000000002",
            title: "Mentoring",
            subtitle: "",
            startDate: "",
            endDate: "",
            bullets: [
              {
                id: "00000000-0000-4000-8000-000000000003",
                text: "Helped colleagues\nwith reviews",
              },
            ],
          },
        ],
      },
    ];
    expect(masterResumeSchema.parse(resume).name).toBe("Renée");
    resume.sections[0].items.push(structuredClone(resume.sections[0].items[0]));
    expect(masterResumeSchema.safeParse(resume).success).toBe(false);
  });
  it("rejects unsupported schema versions and invalid contact details", () => {
    expect(
      masterResumeSchema.safeParse({ ...blankResume(), schemaVersion: 2 })
        .success,
    ).toBe(false);
    expect(
      masterResumeSchema.safeParse({ ...blankResume(), email: "bad" }).success,
    ).toBe(false);
  });
});

describe("verification and sharing are independent", () => {
  it("only selects verified, explicitly shared, current nondeleted sources", () => {
    expect(
      sourceIsEligible({ verified: true, shareable: true, deletedAt: null }),
    ).toBe(true);
    expect(
      sourceIsEligible({ verified: false, shareable: true, deletedAt: null }),
    ).toBe(false);
    expect(
      sourceIsEligible({ verified: true, shareable: false, deletedAt: null }),
    ).toBe(false);
    expect(
      sourceIsEligible({
        verified: true,
        shareable: true,
        deletedAt: new Date(),
      }),
    ).toBe(false);
  });
  it("content edits require reverification and renewed sharing permission", () => {
    expect(metadataAfterEdit()).toEqual({ verified: false, shareable: false });
  });
});
