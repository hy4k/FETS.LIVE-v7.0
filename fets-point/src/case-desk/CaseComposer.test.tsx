import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { CaseComposer } from "./CaseComposer";
import { defaultTemplates } from "./model";
describe("quick case form", () => {
  it("pre-fills a template but never saves until the user submits", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(
      <CaseComposer
        allowed={["cochin"]}
        defaultBranch="cochin"
        template={defaultTemplates[0]}
        onClose={() => {}}
        onSave={save}
      />
    );
    expect(screen.getByLabelText("Short summary")).toHaveValue(
      "Workstation offline"
    );
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("What happened?"), {
      target: { value: "Fictional check failed" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Raise case" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][0]).toMatchObject({
      category: "systems",
      severity: "major",
      branch: "cochin",
    });
  });
  it("preserves entered report and the same id on failed save and retry", async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error("Temporary problem"))
      .mockResolvedValueOnce(undefined);
    render(
      <CaseComposer
        allowed={["cochin"]}
        defaultBranch="cochin"
        template={defaultTemplates[0]}
        onClose={() => {}}
        onSave={save}
      />
    );
    fireEvent.change(screen.getByLabelText("What happened?"), {
      target: { value: "Keep this text" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Raise case" }));
    await screen.findByRole("alert");
    expect(screen.getByLabelText("What happened?")).toHaveValue(
      "Keep this text"
    );
    fireEvent.click(screen.getByRole("button", { name: "Raise case" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[0][1]).toBe(save.mock.calls[1][1]);
  });
});
