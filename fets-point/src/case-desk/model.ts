export const categories = [
  ["systems", "Systems & computers"],
  ["network", "Network"],
  ["facility", "Facility"],
  ["exam", "Exam operations"],
  ["roster", "Roster"],
  ["assets", "Assets"],
  ["calendar", "Calendar"],
  ["vendor", "Vendor / repair"],
  ["staff", "Staff / admin"],
  ["candidate", "Candidate"],
  ["client", "Client"],
  ["other", "Other"],
] as const;
export type Severity = "critical" | "major" | "minor";
export type CaseStatus = "open" | "in_progress" | "closed";
export type Template = {
  id: string;
  title: string;
  category: string;
  severity: Severity;
  prompt: string;
};
export const defaultTemplates: Template[] = [
  {
    id: "system",
    title: "Workstation offline",
    category: "systems",
    severity: "major",
    prompt: "Which workstation or lab?",
  },
  {
    id: "network",
    title: "Network interruption",
    category: "network",
    severity: "major",
    prompt: "Which area is affected?",
  },
  {
    id: "launch",
    title: "Exam launch failure",
    category: "exam",
    severity: "major",
    prompt: "Which provider / session?",
  },
  {
    id: "ac",
    title: "AC or power issue",
    category: "facility",
    severity: "major",
    prompt: "Which room or area?",
  },
  {
    id: "roster",
    title: "Staff coverage gap",
    category: "roster",
    severity: "major",
    prompt: "Which shift or role?",
  },
  {
    id: "security",
    title: "Exam security concern",
    category: "exam",
    severity: "critical",
    prompt: "Provider / session (no candidate identity)",
  },
];
export const labelCategory = (value: string) =>
  categories.find((x) => x[0] === value)?.[1] ||
  (
    {
      computer: "Computer",
      equipment: "Equipment",
      property: "Property",
      utility: "Utility",
    } as Record<string, string>
  )[value] ||
  value ||
  "Other";
export function normalizedStatus(value: string): CaseStatus {
  return value === "closed"
    ? "closed"
    : ["assigned", "in_progress", "escalated"].includes(value)
    ? "in_progress"
    : "open";
}
export function severityLabel(value: string) {
  return value === "critical"
    ? "Critical"
    : value === "major"
    ? "Needs attention"
    : "Routine";
}
export const branchLabel = (v: string) =>
  ((
    {
      calicut: "Calicut",
      cochin: "Cochin",
      kannur: "Kannur",
      global: "All centres",
    } as Record<string, string>
  )[v] || v);
export function availableBranches(
  branch: string,
  home: string,
  admin: boolean
) {
  return branch === "global"
    ? admin
      ? ["calicut", "cochin", "kannur"]
      : []
    : admin || branch === home
    ? ["calicut", "cochin", "kannur"].filter((v) => v === branch)
    : [];
}
export type CaseDraft = {
  category: string;
  title: string;
  description: string;
  severity: Severity;
  branch: string;
  affected: string;
  action: string;
  reference: string;
};
export function makeDraft(branch: string, template?: Template): CaseDraft {
  return {
    category: template?.category || "",
    title: template?.title || "",
    description: "",
    severity: template?.severity || "minor",
    branch,
    affected: "",
    action: "",
    reference: "",
  };
}
export function validateDraft(d: CaseDraft, allowed: string[]): string | null {
  if (!allowed.includes(d.branch)) return "Choose a centre you can report for.";
  if (!categories.some((c) => c[0] === d.category)) return "Choose a category.";
  if (!d.title.trim()) return "Add a short summary.";
  if (!d.description.trim()) return "Describe what happened.";
  if (!["critical", "major", "minor"].includes(d.severity))
    return "Choose the impact.";
  return null;
}
export const caseReference = (id: string) =>
  "CASE-" + id.slice(0, 8).toUpperCase();
export function draftPayload(
  d: CaseDraft,
  id: string,
  userId: string,
  reporter: string,
  allowed: string[]
) {
  const error = validateDraft(d, allowed);
  if (error) throw Error(error);
  return {
    id,
    title: d.title.trim(),
    description: d.description.trim(),
    category: d.category,
    severity: d.severity,
    status: "open",
    branch_location: d.branch,
    user_id: userId,
    reporter,
    metadata: {
      follow_up_data: {
        ...(d.affected.trim() ? { affected_area: d.affected.trim() } : {}),
        ...(d.action.trim() ? { action_taken: d.action.trim() } : {}),
        ...(d.reference.trim()
          ? { support_reference: d.reference.trim() }
          : {}),
      },
    },
  };
}
export type CaseRow = {
  id: string;
  title: string;
  description: string;
  category: string;
  severity: string;
  status: string;
  branch_location: string;
  reporter: string;
  user_id: string;
  assigned_to?: string | null;
  created_at: string;
  updated_at?: string|null;
  metadata?: Record<string, any> | null;
};
export function filterCases(
  rows: CaseRow[],
  category: string,
  status: string,
  search: string
) {
  const q = search.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (category === "all" || r.category === category) &&
      (status === "all" ||
        (status === "delete_requested"
          ? r.metadata?.delete_requested === true
          : normalizedStatus(r.status) === status)) &&
      (!q ||
        [r.title, r.description, r.id, caseReference(r.id), r.reporter].some(
          (v) =>
            String(v || "")
              .toLowerCase()
              .includes(q)
        ))
  );
}
export function importPresets(value: unknown): Template[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((p: any) => {
    if (
      !p ||
      typeof p.title !== "string" ||
      !p.title.trim() ||
      typeof p.id !== "string"
    )
      return [];
    const raw = String(p.category).toLowerCase();
    const category =
      (
        {
          technical: "systems",
          security: "exam",
          "lost & found": "assets",
        } as Record<string, string>
      )[raw] || raw;
    return [
      {
        id: p.id,
        title: p.title,
        category: categories.some((c) => c[0] === category)
          ? category
          : "other",
        severity:
          p.priority === "Urgent"
            ? "critical"
            : p.priority === "Low"
            ? "minor"
            : "major",
        prompt:
          typeof p.promptLabel === "string"
            ? p.promptLabel
            : "What is affected?",
      } as Template,
    ];
  });
}
