import React from "react";
import { createRoot } from "react-dom/client";
import { CaseDeskView } from "./CaseDesk";
import type { CaseRow } from "./model";
const base = {
  branch_location: "cochin",
  user_id: "test-user",
  reporter: "Demo staff",
  created_at: "2026-12-24T08:30:00Z",
};
let rows: CaseRow[] = [
  {
    ...base,
    id: "7a3b2c1d-demo-a",
    title: "Lab 2 network drops intermittently",
    description:
      "Three workstations lost connection during the readiness check. Testing has not started on the affected seats. Primary router restart did not fix it.",
    category: "network",
    severity: "major",
    status: "in_progress",
    assigned_to: "test-user",
    metadata: {
      follow_up_data: {
        affected_area: "Lab 2 · 3 workstations",
        action_taken: "Moved affected stations out of the session",
        support_reference: "DEMO-104",
      },
    },
  },
  {
    ...base,
    id: "3cbe7a21-demo-b",
    title: "AC stopped in reception",
    description: "Reception cooling stopped. Maintenance inspection requested.",
    category: "facility",
    severity: "minor",
    status: "open",
  },
  {
    ...base,
    id: "e2d66a40-demo-c",
    title: "Workstation readiness check failed",
    description: "A spare workstation failed its readiness test.",
    category: "systems",
    severity: "critical",
    status: "open",
  },
  {
    ...base,
    id: "a103f7d8-demo-d",
    title: "Headset replacement completed",
    description: "Headset replaced and verified.",
    category: "assets",
    severity: "minor",
    status: "closed",
  },
];
let comments = [
  {
    id: "n1",
    body: "Initial network check completed. Awaiting maintenance update.",
    author_full_name: "Demo staff",
    created_at: "2026-12-24T09:30:00Z",
  },
];
const repo = {
  list: async () => rows,
  create: async (r: any) => {
    const x = { ...r, created_at: new Date().toISOString() };
    rows = [x, ...rows];
    return x;
  },
  comments: async (id: string) => (id === "7a3b2c1d-demo-a" ? comments : []),
  update: async (id: string, p: any) => {
    rows = rows.map((x) => (x.id === id ? { ...x, ...p } : x));
    return rows.find((x) => x.id === id)!;
  },
  comment: async (id: string, u: string, name: string, body: string) => {
    comments = [
      ...comments,
      {
        id: crypto.randomUUID(),
        body,
        author_full_name: name,
        created_at: new Date().toISOString(),
      },
    ];
  },
  remove: async (id: string) => {
    rows = rows.filter((x) => x.id !== id);
  },
};
createRoot(document.getElementById("root")!).render(
  <div style={{ padding: "12px", maxWidth: 1500, margin: "0 auto" }}>
    <p
      style={{ font: "12px system-ui", color: "#4c4340", margin: "4px 0 12px" }}
    >
      DESIGN PREVIEW · Fictional test data · No production requests
    </p>
    <CaseDeskView
      branch="cochin"
      home="cochin"
      admin
      userId="test-user"
      name="Demo staff"
      onBack={() => {}}
      repo={repo}
    />
  </div>
);
