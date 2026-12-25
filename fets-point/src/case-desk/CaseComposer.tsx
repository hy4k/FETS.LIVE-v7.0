import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ArrowRight, ShieldAlert, ChevronDown } from "lucide-react";
import {
  branchLabel,
  categories,
  makeDraft,
  validateDraft,
  type CaseDraft,
  type Template,
  type Severity,
} from "./model";
export function CaseComposer({
  allowed,
  defaultBranch,
  template,
  onClose,
  onSave,
}: {
  allowed: string[];
  defaultBranch: string;
  template?: Template;
  onClose: () => void;
  onSave: (draft: CaseDraft, id: string) => Promise<void>;
}) {
  const [d, setD] = useState(() => makeDraft(defaultBranch, template));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [id] = useState(() => crypto.randomUUID());
  const dialog = useRef<HTMLDivElement>(null);
  const submitLock = useRef(false);
  const update = <K extends keyof CaseDraft>(k: K, v: CaseDraft[K]) =>
    setD((old) => ({ ...old, [k]: v }));
  const close = () => {
    if (submitLock.current) return;
    if (
      (d.title.trim() ||
        d.description.trim() ||
        d.affected.trim() ||
        d.action.trim() ||
        d.reference.trim()) &&
      !window.confirm("Discard this unsaved case?")
    )
      return;
    onClose();
  };
  useEffect(() => {
    const prior = document.activeElement as HTMLElement;
    dialog.current?.focus();
    return () => prior?.focus();
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLock.current) return;
    const problem = validateDraft(d, allowed);
    if (problem) {
      setError(problem);
      return;
    }
    submitLock.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(d, id);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not save. Your draft is still here."
      );
      setBusy(false);
      submitLock.current = false;
    }
  };
  return createPortal(
    <div className="cd-scrim">
      <div
        className="cd-composer"
        role="dialog"
        aria-modal="true"
        aria-label="Raise a case"
        tabIndex={-1}
        ref={dialog}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            close();
          }
          if (e.key === "Tab") {
            const f = Array.from(
              dialog.current!.querySelectorAll<HTMLElement>(
                "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary"
              )
            );
            const first = f[0],
              last = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last?.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <header>
          <div>
            <span className="cd-kicker">FORUN / CASE INTAKE</span>
            <h2>
              Raise a case<span>.</span>
            </h2>
            <p>Tell the team what needs attention. Only relevant details.</p>
          </div>
          <button
            type="button"
            className="cd-icon"
            aria-label="Close case form"
            onClick={close}
            disabled={busy}
          >
            <X />
          </button>
        </header>
        <form className="cd-composer-form" onSubmit={submit}>
          <div className="cd-form-body">
            <fieldset disabled={busy}>
              <label>
                Centre
                <select
                  value={d.branch}
                  onChange={(e) => update("branch", e.target.value)}
                  required
                >
                  <option value="" disabled>
                    Select centre
                  </option>
                  {allowed.map((v) => (
                    <option key={v} value={v}>
                      {branchLabel(v)}
                    </option>
                  ))}
                </select>
              </label>
              {template ? (
                <label>
                  Category
                  <select
                    value={d.category}
                    onChange={(e) => update("category", e.target.value)}
                  >
                    {categories.map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <>
                  <span className="cd-label">What's it about?</span>
                  <div
                    className="cd-choice-grid"
                    role="group"
                    aria-label="Category"
                  >
                    {categories.slice(0, 6).map(([v, label]) => (
                      <button
                        type="button"
                        aria-pressed={d.category === v}
                        className={d.category === v ? "chosen" : ""}
                        key={v}
                        onClick={() => update("category", v)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <label>
                    Other categories
                    <select
                      value={
                        categories.slice(6).some((c) => c[0] === d.category)
                          ? d.category
                          : ""
                      }
                      onChange={(e) => {
                        if (e.target.value) update("category", e.target.value);
                      }}
                    >
                      <option value="">Select if none above applies</option>
                      {categories.slice(6).map(([v, label]) => (
                        <option key={v} value={v}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <span className="cd-label">Impact</span>
              <div className="cd-impact" role="group" aria-label="Impact">
                {(
                  [
                    ["minor", "Routine", "Can wait"],
                    ["major", "Needs attention", "Action needed"],
                    ["critical", "Critical", "Exam or safety at risk"],
                  ] as [Severity, string, string][]
                ).map(([v, label, sub]) => (
                  <button
                    type="button"
                    className={d.severity === v ? "chosen" : ""}
                    aria-pressed={d.severity === v}
                    key={v}
                    onClick={() => update("severity", v)}
                  >
                    <b>{label}</b>
                    <small>{sub}</small>
                  </button>
                ))}
              </div>
              <label>
                Short summary
                <input
                  required
                  maxLength={160}
                  value={d.title}
                  onChange={(e) => update("title", e.target.value)}
                  placeholder="e.g. Lab 2 network keeps disconnecting"
                />
              </label>
              <label>
                What happened?
                <textarea
                  required
                  rows={3}
                  maxLength={2500}
                  value={d.description}
                  onChange={(e) => update("description", e.target.value)}
                  placeholder="What did you observe? What is affected?"
                />
              </label>
              {template && (
                <label>
                  {template.prompt} <small>Optional</small>
                  <input
                    maxLength={160}
                    value={d.affected}
                    onChange={(e) => update("affected", e.target.value)}
                    placeholder="Room, device or session reference"
                  />
                </label>
              )}
              <button
                type="button"
                className="cd-more"
                onClick={() => setMore((v) => !v)}
                aria-expanded={more}
              >
                <ChevronDown size={16} /> Add follow-up details{" "}
                <small>Optional</small>
              </button>
              {more && (
                <div className="cd-optional">
                  {!template && (
                    <label>
                      Affected area / equipment
                      <input
                        value={d.affected}
                        maxLength={160}
                        onChange={(e) => update("affected", e.target.value)}
                      />
                    </label>
                  )}
                  <label>
                    Action already taken
                    <textarea
                      rows={2}
                      value={d.action}
                      onChange={(e) => update("action", e.target.value)}
                      maxLength={1000}
                    />
                  </label>
                  <label>
                    Provider ticket or vendor reference
                    <input
                      value={d.reference}
                      onChange={(e) => update("reference", e.target.value)}
                      maxLength={160}
                    />
                  </label>
                </div>
              )}
              <p className="cd-privacy">
                <ShieldAlert size={16} /> Do not include exam content, candidate
                identities, access codes or passwords. Use the provider's
                approved incident channel for sensitive reports.
              </p>
            </fieldset>
          </div>
          <footer>
            {error && (
              <p role="alert" className="cd-error">
                {error}
              </p>
            )}
            <button disabled={busy} type="submit" className="cd-primary">
              {busy ? "Saving case…" : "Raise case"} <ArrowRight size={18} />
            </button>
            <small>
              Saved to the existing case register only when submitted.
            </small>
          </footer>
        </form>
      </div>
    </div>,
    document.body
  );
}
