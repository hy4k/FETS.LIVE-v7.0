import React, { useState, useEffect, useRef } from "react";
import { supabase } from "../lib/supabase";
import { QrCode, Camera, X, Smartphone } from "lucide-react";
import "./mobile-controls.css";
async function push(action: string, subscription?: PushSubscription | null) {
  const { data, error } = await supabase.rpc("fets_mobile_v1", {
    p_action: action,
    p_sub: subscription?.toJSON() || null,
  });
  if (error || !data) throw Error("Could not save this device. Try again.");
  return data;
}
export function PushControls() {
  const [on, set] = useState(false),
    [busy, lock] = useState(false),
    [note, say] = useState("");
  const supported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  useEffect(() => {
    if (!supported) return;
    let live = true;
    navigator.serviceWorker
      .getRegistration("/")
      .then(async (r) => {
        const sub = await r?.pushManager.getSubscription();
        if (sub) {
          const d = await push("status", sub);
          if (live) set(d.enabled);
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  async function change(action: string) {
    if (busy) return;
    lock(true);
    say("");
    try {
      if (
        action === "enable" &&
        (await Notification.requestPermission()) !== "granted"
      )
        throw Error(
          "Allow notifications in your browser settings to enable push.",
        );
      await navigator.serviceWorker.register("/push-worker.js", { scope: "/" });
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (action === "enable") {
        const { key } = await push("status");
        if (!key) throw Error("Push is not ready yet.");
        if (!sub)
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: Uint8Array.from(
              atob(key.replace(/-/g, "+").replace(/_/g, "/") + "="),
              (c) => c.charCodeAt(0),
            ),
          });
      }
      if (!sub) {
        set(false);
        throw Error("Enable push on this device first.");
      }
      const result = await push(action, sub);
      if (action === "disable") await sub.unsubscribe();
      set(result.enabled);
      say(
        action === "test"
          ? "Test queued for this device. Allow up to a minute."
          : result.enabled
            ? "Mobile push is on."
            : "Mobile push is off.",
      );
    } catch (e) {
      say(e instanceof Error ? e.message : "Unable to connect this device.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="fmobile-push">
      <strong>
        <Smartphone size={16} /> Mobile push
      </strong>
      {supported ? (
        <div>
          <button
            disabled={busy}
            onClick={() => change(on ? "disable" : "enable")}
          >
            {on ? "Turn off" : "Enable on this phone"}
          </button>
          {on && (
            <button disabled={busy} onClick={() => change("test")}>
              Send test
            </button>
          )}
        </div>
      ) : (
        <small>
          On iPhone, add FETS.Live to your Home Screen in Safari and open it
          there. On Android, use Chrome.
        </small>
      )}
      {note && <small role="status">{note}</small>}
    </div>
  );
}
type Result = { action: "in" | "out"; centre: string; time?: string };
const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
async function attendance(mode: string, args: Record<string, string> = {}) {
  const { data, error } = await supabase.rpc("fets_attendance_qr_v1", {
    p_mode: mode,
    ...args,
  });
  if (error || !data)
    throw Error(
      error?.code === "P0001"
        ? error.message
        : "Attendance connection failed. Check the record before retrying.",
    );
  return data;
}
export function AttendanceScan() {
  const [mode, show] = useState(""),
    [centre, choose] = useState(""),
    [places, list] = useState<string[]>([]),
    [note, say] = useState(""),
    [result, set] = useState<Result | null>(null),
    [busy, lock] = useState(false),
    [seconds, tick] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null),
    video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    token = useRef("");
  useEffect(() => {
    attendance("options")
      .then((r) => list(r.centres || []))
      .catch(() => {});
  }, []);
  function start(next: string) {
    say("");
    set(null);
    show(next);
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  function close() {
    if (!busy) {
      show("");
      dialog.current?.close();
    }
  }
  useEffect(() => {
    if (mode !== "display" || !centre) return;
    let live = true,
      timeout = 0,
      clock = 0;
    async function refresh() {
      try {
        const QR = await import("qrcode");
        const row = await attendance("display", { p_centre: centre });
        if (!live) return;
        await QR.toCanvas(canvas.current, "FETS-ATT-1:" + row.token, {
          width: 360,
          margin: 4,
          errorCorrectionLevel: "M",
        });
        if (!live) return;
        const end = Date.now() + row.seconds * 1000;
        tick(row.seconds);
        clearInterval(clock);
        clock = window.setInterval(
          () => tick(Math.max(0, Math.floor((end - Date.now()) / 1000))),
          1000,
        );
        timeout = window.setTimeout(
          refresh,
          Math.max(1000, (row.seconds - 20) * 1000),
        );
      } catch {
        if (live) say("Could not refresh the code. Close and try again.");
      }
    }
    tick(0);
    refresh();
    return () => {
      live = false;
      clearTimeout(timeout);
      clearInterval(clock);
    };
  }, [mode, centre]);
  useEffect(() => {
    if (mode !== "scan") return;
    let live = true,
      stream: MediaStream | undefined,
      timer = 0;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    async function scan() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Error();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (!live) {
          stop();
          return;
        }
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const decode = (await import("jsqr")).default;
        const c = document.createElement("canvas"),
          ctx = c.getContext("2d", { willReadFrequently: true })!;
        function frame() {
          if (!live) return;
          if (v.videoWidth && v.videoHeight) {
            c.width = Math.min(v.videoWidth, 680);
            c.height = Math.round((c.width * v.videoHeight) / v.videoWidth);
            ctx.drawImage(v, 0, 0, c.width, c.height);
            const code = decode(
              ctx.getImageData(0, 0, c.width, c.height).data,
              c.width,
              c.height,
            );
            if (code && /^FETS-ATT-1:[\da-f-]{36}$/i.test(code.data)) {
              stop();
              token.current = code.data.split(":")[1];
              say("Checking code…");
              attendance("preview", { p_token: token.current })
                .then((r) => {
                  if (live) {
                    set(r);
                    show("confirm");
                    say("");
                  }
                })
                .catch((e) => {
                  if (live) {
                    say(e.message);
                    show("error");
                  }
                });
              return;
            }
          }
          timer = window.setTimeout(frame, 220);
        }
        frame();
      } catch {
        stop();
        if (live)
          say(
            "Allow camera access and try again, or use the usual attendance controls.",
          );
      }
    }
    scan();
    return () => {
      live = false;
      clearTimeout(timer);
      stop();
    };
  }, [mode]);
  async function confirm() {
    if (!result || busy) return;
    lock(true);
    try {
      const r = await attendance("confirm", {
        p_token: token.current,
        p_action: result.action,
      });
      set(r);
      show("saved");
      window.dispatchEvent(new Event("fets-roster-changed"));
    } catch (e) {
      say((e as Error).message);
      show("error");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="fmobile">
      <button onClick={() => start("scan")}>
        <Camera size={18} /> Scan attendance QR
      </button>
      {places.length > 0 && (
        <button
          onClick={() => {
            choose("");
            start("display");
          }}
        >
          <QrCode size={18} /> Show centre QR
        </button>
      )}
      <dialog
        ref={dialog}
        aria-label="Staff attendance"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <button disabled={busy} aria-label="Close attendance" onClick={close}>
          <X size={18} />
        </button>
        <h2>{mode === "display" ? "Centre attendance" : "Staff attendance"}</h2>
        {mode === "display" && (
          <>
            <p>Select the centre where this screen is located.</p>
            <div>
              {places.map((p) => (
                <button
                  key={p}
                  aria-pressed={centre === p}
                  onClick={() => {
                    say("");
                    choose(p);
                  }}
                >
                  {label(p)}
                </button>
              ))}
            </div>
            {centre && (
              <>
                <canvas
                  key={centre}
                  ref={canvas}
                  style={{
                    visibility: seconds && !note ? "visible" : "hidden",
                  }}
                />
                <p>
                  {label(centre)} ·{" "}
                  {seconds ? seconds + " seconds remaining" : "Refreshing…"}
                </p>
              </>
            )}
          </>
        )}
        {mode === "scan" && (
          <>
            <p>Point your camera at the centre’s attendance QR.</p>
            <video ref={video} playsInline muted autoPlay />
          </>
        )}
        {mode === "confirm" && result && (
          <>
            <p>
              {label(result.centre)} · Record attendance for your signed-in
              account?
            </p>
            <button disabled={busy} onClick={confirm}>
              {result.action === "in"
                ? "Confirm check-in"
                : "Confirm check-out"}
            </button>
          </>
        )}
        {mode === "saved" && result && (
          <>
            <p role="status">
              {result.action === "in" ? "Checked in" : "Checked out"} at{" "}
              {result.time} IST · {label(result.centre)}
            </p>
            <button onClick={close}>Done</button>
          </>
        )}
        {note && <p role="status">{note}</p>}
        {mode === "error" && (
          <button onClick={() => start("scan")}>Scan again</button>
        )}
      </dialog>
    </div>
  );
}
