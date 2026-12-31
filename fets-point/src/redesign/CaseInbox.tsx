import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  MessageSquarePlus,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import "./case-inbox.css";

type Notice = {
  id: string;
  created_at: string;
  event: "raised" | "resolved";
  title: string;
  message: string;
  branch_location: string;
  is_read: boolean;
};
export function CaseInbox({ visit }: { visit: (centre: string) => void }) {
  const [items, set] = useState<Notice[]>([]),
    [error, fail] = useState(false),
    [busy, lock] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    seq = useRef(0),
    writing = useRef(false);
  const unread = items.filter((x) => !x.is_read);
  async function load(ids?: string[]) {
    if (writing.current) return false;
    const ticket = ++seq.current;
    if (ids) {
      writing.current = true;
      lock(true);
    }
    try {
      const { data, error } = await supabase.rpc("fets_case_inbox_v1", {
        p_read: ids || null,
      });
      if (ticket !== seq.current) return false;
      if (error || !Array.isArray(data)) throw Error();
      set(data);
      fail(false);
      return true;
    } catch {
      if (ticket === seq.current) fail(true);
      return false;
    } finally {
      if (ids) {
        writing.current = false;
        lock(false);
      }
    }
  }
  useEffect(() => {
    const update = () => {
      if (!document.hidden) void load();
    };
    update();
    const timer = setInterval(update, 20000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    const listener = supabase.auth?.onAuthStateChange?.((event: string) => {
      if (event === "SIGNED_OUT") {
        seq.current++;
        set([]);
        dialog.current?.close();
      }
      if (event === "SIGNED_IN") setTimeout(update, 0);
    });
    return () => {
      seq.current++;
      listener?.data.subscription.unsubscribe();
      clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return (
    <>
      <button
        type="button"
        className="nav-control case-bell"
        aria-label={"Case notifications, " + unread.length + " unread"}
        title="Case notifications"
        onClick={() => {
          dialog.current?.showModal();
          void load();
        }}
      >
        <Bell size={17} />
        <span aria-live="polite">
          {unread.length > 0 && (
            <b>{unread.length > 99 ? "99+" : unread.length}</b>
          )}
        </span>
      </button>
      {createPortal(
        <dialog
          aria-label="Case notifications"
          className="case-inbox"
          ref={dialog}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
        >
          <div>
            <header>
              <strong>Case notifications</strong>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => dialog.current?.close()}
              >
                <X size={20} />
              </button>
            </header>
            <section>
              <span>{unread.length} unread</span>
              {unread.length > 0 && (
                <button
                  disabled={busy}
                  onClick={() => void load(unread.map((x) => x.id))}
                >
                  <CheckCheck size={16} />
                  Mark shown as read
                </button>
              )}
            </section>
            {error && (
              <p role="alert">
                Could not sync notifications.{" "}
                <button onClick={() => void load()}>Retry</button>
              </p>
            )}
            {!items.length && !error && <p>No case notifications yet.</p>}
            {items.map((x) => (
              <button
                key={x.id}
                className="case-notice"
                data-unread={!x.is_read}
                disabled={busy}
                onClick={async () => {
                  if (!x.is_read && !(await load([x.id]))) return;
                  if (!dialog.current?.open) return;
                  dialog.current.close();
                  visit(x.branch_location);
                }}
              >
                {x.event === "resolved" ? (
                  <CheckCircle2 size={21} />
                ) : (
                  <MessageSquarePlus size={21} />
                )}
                <span>
                  <strong>{x.title}</strong>
                  <span>{x.message}</span>
                  <small>
                    {new Date(x.created_at).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                      day: "numeric",
                      month: "short",
                      hour: "numeric",
                      minute: "2-digit",
                    })}{" "}
                    IST · Open case desk
                  </small>
                </span>
                {!x.is_read && <i aria-label="Unread" />}
              </button>
            ))}
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
