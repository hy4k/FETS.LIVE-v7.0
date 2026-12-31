import React from "react";
import { createRoot } from "react-dom/client";
import { DutyBoard } from "../../../fets-point/src/desk-workspace/duties/DutyBoard";
import { start, type Store, type Snapshot } from "../../../fets-point/src/desk-workspace/duties/day";
const maps = new Map<string, Snapshot>();
const store: Store = {
  async read(c, d) {
    const p = start();
    p.team = ["a", "b", "c"];
    return (
      maps.get(c + d) ?? {
        plan: p,
        version: 0,
        people: ["Anu", "Ravi", "Meera", "Sara"].map((name, i) => ({
          id: "abcd"[i],
          name,
        })),
        sessions: ["08:00", "11:30", "14:00"],
      }
    );
  },
  async write(c, d, v, plan) {
    const current = await store.read(c, d);
    if (current.version !== v) throw Error();
    const next = { ...current, plan, version: v + 1 };
    maps.set(c + d, next);
    return next;
  },
};
createRoot(document.getElementById("root")!).render(
  <DutyBoard
    store={store}
    branch="calicut"
    today="2027-01-04"
    preview
    profileId="a"
  />,
);
