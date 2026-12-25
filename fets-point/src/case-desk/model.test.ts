import { describe, it, expect } from "vitest";
import {
  availableBranches,
  caseReference,
  draftPayload,
  filterCases,
  makeDraft,
  normalizedStatus,
  validateDraft,
  defaultTemplates,
  importPresets,
} from "./model";
describe("FETS case compatibility", () => {
  it("maps real database states without inventing a resolved enum", () => {
    expect(normalizedStatus("assigned")).toBe("in_progress");
    expect(normalizedStatus("escalated")).toBe("in_progress");
    expect(normalizedStatus("closed")).toBe("closed");
  });
  it("requires explicit branch in global admin view and denies staff foreign centre", () => {
    expect(availableBranches("global", "cochin", false)).toEqual([]);
    expect(availableBranches("calicut", "cochin", false)).toEqual([]);
    expect(availableBranches("cochin", "cochin", false)).toEqual(["cochin"]);
    expect(availableBranches("global", "cochin", true)).toContain("calicut");
  });
  it("all templates create valid supported category/severity drafts after detail entry", () => {
    for (const p of defaultTemplates) {
      let d = makeDraft("cochin", p);
      expect(validateDraft(d, ["cochin"])).toBe("Describe what happened.");
      d.description = "Fictional observation";
      expect(validateDraft(d, ["cochin"])).toBeNull();
      expect(draftPayload(d, "test", "user", "Name", ["cochin"]).status).toBe(
        "open"
      );
    }
  });
  it("keeps actual IDs, reporter and optional metadata; no invented vendor or case status", () => {
    const d = {
      ...makeDraft("cochin", defaultTemplates[0]),
      description: "Observed delay",
      action: "Checked power",
      reference: "DEMO-42",
    };
    const r = draftPayload(d, "uuid", "auth-id", "Reporter", ["cochin"]);
    expect(r).toMatchObject({
      id: "uuid",
      user_id: "auth-id",
      severity: "major",
      category: "systems",
      metadata: {
        follow_up_data: {
          action_taken: "Checked power",
          support_reference: "DEMO-42",
        },
      },
    });
    expect(r).not.toHaveProperty("priority");
    expect(r).not.toHaveProperty("contact_details");
  });
  it("preserves old preset category mappings", () =>
    expect(
      importPresets([
        {
          id: "x",
          title: "System issue",
          category: "Technical",
          priority: "High",
          promptLabel: "Seat",
        },
      ])[0]
    ).toMatchObject({
      category: "systems",
      severity: "major",
      prompt: "Seat",
    }));
  it("filters by active status, legacy category, full reference, or description", () => {
    const rows: any = [
      {
        id: "abcdef01-0000",
        title: "Issue",
        description: "Router",
        status: "closed",
        category: "network",
      },
      {
        id: "b",
        title: "Other",
        description: "Reset",
        status: "assigned",
        category: "computer",
      },
    ];
    expect(filterCases(rows, "all", "closed", "router")).toHaveLength(1);
    expect(filterCases(rows, "computer", "in_progress", "")).toHaveLength(1);
    expect(
      filterCases(rows, "all", "all", caseReference(rows[0].id))
    ).toHaveLength(1);
  });
});
