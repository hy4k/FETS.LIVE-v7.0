import React, { useState, useEffect, useRef } from "react";
import {
  MapPin,
  ChevronDown,
  Check,
  Plus,
  Pencil,
  ArrowRight,
  ArrowLeft,
  Sunrise,
  ContactRound,
  MonitorCheck,
  Coffee,
  Sunset,
  Clock3,
  Users,
  Trash2,
  X,
  CalendarDays,
  RotateCw,
  ClipboardCheck,
} from "lucide-react";
import {
  roles,
  phases,
  hints,
  start,
  breaks,
  nowIST,
  prettyTime,
  conflict,
  type Slot,
  type Store,
  type Plan,
  type Snapshot,
  type Task,
} from "./day";
import { Room } from "./Room";
import "./duties.css";
const icons = [Sunrise, ContactRound, MonitorCheck, Sunset];
const format = (date: string) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
type Props = {
  store: Store;
  profileId: string;
  visibleDesk?: boolean;
  branch: string;
  today: string;
  preview?: boolean;
};
function Modal({
  children,
  close,
}: {
  children: React.ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="fd-modal"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label="Duty details"
    >
      <button type="button" className="fd-x" aria-label="Close" onClick={close}>
        <X size={20} />
      </button>
      {children}
    </dialog>
  );
}
export function DutyBoard({
  store,
  profileId,
  branch,
  today,
  preview,
  visibleDesk = true,
}: Props) {
  const [centre, setCentre] = useState(
    ["calicut", "cochin"].includes(branch.toLowerCase())
      ? branch.toLowerCase()
      : "",
  );
  const [day, setDay] = useState(today);
  const [phase, go] = useState(0);
  const [slot, setSlot] = useState<(Slot & { i: number }) | null>(null);
  const [loaded, set] = useState<Snapshot | null>(null),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  const [edit, open] = useState<Task | null>(null),
    [breakFor, choose] = useState(-1),
    [retry, reload] = useState(0);
  const [remove, ask] = useState(false),
    [cover, pick] = useState(""),
    [kind, select] = useState(0);
  const state = useRef(0);
  const snap: Snapshot | null = centre
    ? loaded
    : { version: 0, people: [], plan: null };
  const plan = snap?.plan ?? start(),
    { team, tasks, pause, taken } = plan;
  const people = snap?.people || [];
  const name = (id: string) =>
    people.find((p) => p.id === id)?.name ||
    snap?.archived?.find((p) => p.id === id)?.name ||
    (id ? "Off roster" : "Choose staff");
  const owner = (i: number) => (team[i] ? name(team[i]) : roles[i]);
  const visible = tasks.filter((t) => t.phase === phase);
  const current = [0, 1, 2];
  const { slots } = plan;
  const slotDraft = slots.map((a, i) =>
    slot?.i === i ? { time: slot.time, minutes: slot.minutes } : a,
  );
  const rosterLost = team.some((id) => id && !people.some((p) => p.id === id));
  useEffect(() => {
    let active = true;
    set(null);
    fail("");
    setSlot(null);
    open(null);
    choose(-1);
    if (centre && day && visibleDesk)
      store
        .read(centre, day)
        .then(async (row) => {
          if (!active) return;
          if (
            visibleDesk &&
            !preview &&
            day === today &&
            !row.version &&
            !row.plan
          ) {
            try {
              row = await store.write(centre, day, 0, start());
            } catch {
              // Another staff member may have created this list simultaneously.
              row = await store.read(centre, day);
              if (!row.version || !row.plan)
                throw Error("Could not initialise day");
            }
          }
          if (active) set(row);
        })
        .catch(() => {
          if (active)
            fail("Could not open this daily list. Check your access or retry.");
        });
    return () => {
      active = false;
    };
  }, [store, centre, day, retry, profileId, today, preview, visibleDesk]);
  useEffect(() => {
    if (
      !centre ||
      !snap ||
      busy ||
      error ||
      edit ||
      slot ||
      breakFor >= 0 ||
      preview
    )
      return;
    let live = true;
    let fetching = false;
    const update = () => {
      if (document.visibilityState === "visible" && !fetching) {
        fetching = true;
        store
          .read(centre, day)
          .then((row) => {
            if (live && state.current === 0) set(row);
          })
          .catch(() => {
            if (live)
              fail(
                "Could not refresh. Check the latest version before editing.",
              );
          })
          .finally(() => {
            fetching = false;
          });
      }
    };
    const t = setInterval(update, 30000);
    window.addEventListener("focus", update);
    return () => {
      live = false;
      clearInterval(t);
      window.removeEventListener("focus", update);
    };
  }, [snap, busy, error, edit, slot, breakFor, centre, day, store, preview]);
  function close() {
    if (!state.current) {
      open(null);
      choose(-1);
      ask(false);
      setSlot(null);
    }
  }
  async function save(next: Plan) {
    if (!centre || !snap || state.current || error) return;
    state.current = 1;
    lock(true);
    fail("");
    try {
      const result = await store.write(centre, day, snap.version, next);
      if (result.version !== snap.version + 1 || !result.plan) throw Error();
      set(result);
      open(null);
      choose(-1);
      ask(false);
      setSlot(null);
    } catch {
      fail("Save unconfirmed. Reload the latest duties before trying again.");
    } finally {
      state.current = 0;
      lock(false);
    }
  }
  function assign(i: number, id: string) {
    const newTeam = team.slice(),
      other = newTeam.indexOf(id);
    if (other >= 0 && id) {
      if (
        !window.confirm(
          "Move " +
            name(id) +
            " to " +
            roles[i] +
            " and swap the two assignments?",
        )
      )
        return;
      newTeam[other] = team[i];
    }
    if (
      id &&
      people.find((p) => p.id === id)?.cover &&
      !window.confirm(
        "Confirm " +
          name(id) +
          " is available to cover this day. The roster will stay unchanged.",
      )
    )
      return;
    newTeam[i] = id;
    void save({ ...plan, team: newTeam });
  }
  const notice = error && (
    <div role="alert" className="fd-alert">
      {error}{" "}
      <button
        type="button"
        onClick={() => {
          if (edit && !window.confirm("Discard the task draft and reload?"))
            return;
          close();
          reload((v) => v + 1);
        }}
      >
        Reload
      </button>
    </div>
  );
  const disabled = !centre || busy || !!error;
  const timed = day <= today || preview;
  function record(t: Task) {
    if (!team[t.role] || disabled || !timed) return;
    if (!preview && day !== today) {
      open({ ...t, logs: [...t.logs, { time: "", person: team[t.role] }] });
      return;
    }
    const time = nowIST();
    if (
      phase === 0 &&
      t.logs.some((l) => l.time === time && l.person === team[t.role])
    ) {
      open(t);
      return;
    }
    void save({
      ...plan,
      tasks: tasks.map((a) =>
        a.id === t.id
          ? { ...a, logs: [...a.logs, { time, person: team[t.role] }] }
          : a,
      ),
    });
  }

  const action = (r: number) => (
    <button
      type="button"
      className="fd-add"
      disabled={disabled}
      onClick={() =>
        open({ id: "", phase, role: r, title: "", detail: "", logs: [] })
      }
    >
      <Plus size={16} />
      Add task
    </button>
  );
  const picker = (r: number) => (
    <label className="fd-picker">
      <span>{name(team[r])}</span>
      <ChevronDown size={17} />
      <select
        disabled={disabled || !!pause}
        aria-label={"Assign " + roles[r]}
        value={team[r]}
        onChange={(e) => assign(r, e.target.value)}
      >
        <option value="">Choose staff</option>
        {team[r] && !people.some((p) => p.id === team[r]) && (
          <option value={team[r]} disabled>
            Off roster
          </option>
        )}
        {people.map((p) => (
          <option
            key={p.id}
            value={p.id}
            disabled={!!p.cover && !snap?.manager && !team.includes(p.id)}
          >
            {p.name}
            {p.cover ? " · cover" : ""}
            {team.includes(p.id) && team[r] !== p.id ? " · swap" : ""}
          </option>
        ))}
      </select>
    </label>
  );
  const editor = edit && (
    <Modal close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!edit.title.trim()) return;
          const t = {
            ...edit,
            id: edit.id || crypto.randomUUID(),
            title: edit.title.trim(),
            detail: edit.detail.trim(),
          };
          void save({
            ...plan,
            tasks: edit.id
              ? tasks.map((item) => (item.id === t.id ? t : item))
              : [...tasks, t],
          });
        }}
      >
        <h2>
          {remove ? "Delete this task?" : edit.id ? "Edit task" : "Add task"}
        </h2>
        <p>
          {format(day)} · {phases[phase]} · This day only
        </p>
        {remove ? (
          <>
            <p>
              <strong>{edit.title}</strong>
            </p>
            <div className="fd-controls">
              <button type="button" onClick={() => ask(false)}>
                Keep task
              </button>
              <button
                type="button"
                className="fd-danger"
                disabled={disabled}
                onClick={() =>
                  save({
                    ...plan,
                    tasks: tasks.filter((t) => t.id !== edit.id),
                  })
                }
              >
                Confirm delete
              </button>
            </div>
          </>
        ) : (
          <>
            <label>
              Task
              <input
                required
                maxLength={90}
                value={edit.title}
                onChange={(e) => open({ ...edit, title: e.target.value })}
              />
            </label>
            <label>
              How to do it
              <textarea
                rows={4}
                maxLength={450}
                value={edit.detail}
                onChange={(e) => open({ ...edit, detail: e.target.value })}
              />
            </label>
            <label>
              Responsible person
              <select
                value={edit.role}
                onChange={(e) => open({ ...edit, role: +e.target.value })}
              >
                {roles.map((r, i) => (
                  <option key={i} value={i}>
                    {r} · {name(team[i])}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="fd-log">
              <legend>Recorded times · IST</legend>
              {edit.logs.map((log, i) => (
                <div className="fd-logrow" key={i}>
                  <span>{name(log.person)}</span>
                  <input
                    type="time"
                    aria-label={"Recorded time " + (i + 1)}
                    required
                    value={log.time}
                    onChange={(e) =>
                      open({
                        ...edit,
                        logs: edit.logs.map((l, j) =>
                          j === i ? { ...l, time: e.target.value } : l,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    aria-label={"Remove time " + (i + 1)}
                    onClick={() =>
                      open({
                        ...edit,
                        logs: edit.logs.filter((_, j) => j !== i),
                      })
                    }
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={!team[edit.role] || !timed}
                onClick={() =>
                  open({
                    ...edit,
                    logs: [
                      ...edit.logs,
                      {
                        time: day === today || preview ? nowIST() : "",
                        person: team[edit.role],
                      },
                    ],
                  })
                }
              >
                <Plus size={16} />
                Add time
              </button>
            </fieldset>
            <div className="fd-controls">
              {edit.id && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => ask(true)}
                  className="fd-danger"
                >
                  <Trash2 size={16} />
                  Delete
                </button>
              )}
              <button
                className="fd-primary"
                disabled={disabled || !edit.title.trim()}
              >
                Save task
              </button>
            </div>
          </>
        )}
        {notice}
      </form>
    </Modal>
  );
  const activePause = pause && (
    <div className="fd-band">
      <span>
        <strong>{name(pause.person)} is on break</strong> · {breaks[pause.kind]}{" "}
        ·{" "}
        {prettyTime(new Date(pause.at + 19800000).toISOString().slice(11, 16))}{" "}
        · {name(pause.cover)} is covering
      </span>
      <button
        className="fd-primary"
        disabled={disabled}
        onClick={() =>
          save({
            ...plan,
            pause: null,
            taken: [...taken, pause.person + "-" + pause.kind],
          })
        }
      >
        End break
      </button>
    </div>
  );
  return (
    <section className="fd" aria-label="Daily duties">
      <div className="fd-head">
        <div>
          <h2>{day === today ? "Today’s duties" : "Daily duties"}</h2>
          <p>
            Choose one person for each role. Tap Log time when you finish a
            task.
          </p>
        </div>
        <div className="fd-controls">
          <label className="fd-place">
            <MapPin size={16} />
            {centre
              ? centre[0].toUpperCase() + centre.slice(1)
              : "Select centre"}
            <ChevronDown size={14} />
            <select
              aria-label="Centre"
              disabled={busy}
              value={centre}
              onChange={(e) => {
                set(null);
                setCentre(e.target.value);
                go(0);
              }}
            >
              <option disabled value="">
                Select centre
              </option>
              <option value="calicut">Calicut</option>
              <option value="cochin">Cochin</option>
            </select>
          </label>
          <label className="fd-place">
            <CalendarDays size={16} />
            {format(day)}
            <input
              aria-label="Duty date"
              type="date"
              disabled={busy}
              value={day}
              onChange={(e) => {
                if (e.target.value && e.target.value !== day) {
                  set(null);
                  setDay(e.target.value);
                  go(0);
                }
              }}
            />
          </label>
        </div>
      </div>
      {!preview && (
        <div className="fd-centres" role="group" aria-label="Duty centre">
          <strong>
            {centre ? "Duty centre" : "Choose a centre to load today’s team"}
          </strong>
          {["calicut", "cochin"].map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={centre === id}
              disabled={busy}
              onClick={() => {
                if (centre !== id) {
                  set(null);
                  setCentre(id);
                  go(0);
                }
              }}
            >
              {id === "calicut" ? "Calicut" : "Cochin"}
            </button>
          ))}
        </div>
      )}
      {!edit && !slot && breakFor < 0 && notice}
      {!snap ? (
        !error && (
          <p role="status">
            {centre
              ? "Loading the roster…"
              : "Choose the centre you are working at."}
          </p>
        )
      ) : (
        <>
          <div className="fd-path">
            {phases.map((p, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={i}
                  aria-current={phase === i ? "step" : undefined}
                  onClick={() => go(i)}
                >
                  <Icon size={19} />
                  {p}
                </button>
              );
            })}
          </div>
          <div className="fd-line">
            <strong
              style={{
                marginRight: "auto",
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Users size={17} />
              Whole team
            </strong>
            {centre && !snap.version && !preview && (
              <button
                type="button"
                className="fd-primary"
                disabled={disabled}
                onClick={() => save(plan)}
              >
                Save daily list
              </button>
            )}
            <span className="fd-save" role="status">
              {!centre
                ? "Choose a centre to assign staff"
                : busy
                  ? "Saving…"
                  : preview
                    ? "Practice mode · sample names"
                    : error
                      ? "Sync unavailable"
                      : snap.version
                        ? "Saved in Supabase"
                        : "No assignments saved yet"}
            </span>
            <button
              aria-label="Refresh assignments"
              disabled={busy}
              onClick={() => reload((v) => v + 1)}
            >
              <RotateCw size={16} />
            </button>
          </div>

          {rosterLost && (
            <div className="fd-alert">
              A staff member is no longer on the roster. Review the assigned
              names.
            </div>
          )}
          {people.length >= 3 &&
            people.filter((p) => !p.cover).length < 3 &&
            team.some((id) => !id) && (
              <div className="fd-alert">
                Fewer than three confirmed shifts.{" "}
                {snap.manager
                  ? "Choose available cover only after confirming with the team."
                  : "Ask a centre admin to confirm cover."}
              </div>
            )}
          {centre && people.length < 3 && (
            <div className="fd-alert">
              Only {people.length} eligible staff on this roster. Check coverage
              with the lead before opening.
            </div>
          )}
          {people.some((p) => p.cover && team.includes(p.id)) && (
            <div className="fd-alert">
              Cover selected outside the scheduled roster. Check availability
              with the lead.
            </div>
          )}
          {phase === 2 && (
            <p className="fd-band">
              Session starts · IST &nbsp;{" "}
              {snap.sessions?.join("  ·  ") ||
                "No times available. Check Calendar."}
            </p>
          )}
          <div className="fd-grid">
            {current.map((r) => (
              <article className={"fd-role fd-r" + r} key={r}>
                <header>
                  <div>
                    <div className="fd-label">{roles[r]}</div>
                    {picker(r)}
                  </div>
                  <Room role={r} />
                </header>
                <div className="fd-tasks">
                  {visible
                    .filter((t) => t.role === r)
                    .map((t) => (
                      <div className="fd-task" key={t.id}>
                        <details>
                          <summary>
                            {t.title}
                            <ChevronDown size={15} />
                          </summary>
                          <p>{t.detail || "No extra instructions."}</p>
                        </details>
                        <div className="fd-times">
                          {t.logs.length > 0 && (
                            <button
                              type="button"
                              disabled={disabled}
                              className="fd-stamp"
                              onClick={() => open(t)}
                              aria-label={"Edit times for " + t.title}
                            >
                              <Check size={13} />
                              {prettyTime(t.logs[t.logs.length - 1].time)}
                              {t.logs.length > 1
                                ? " · " + t.logs.length + " logs"
                                : ""}
                              {t.logs[t.logs.length - 1].person !== team[r]
                                ? " · " + name(t.logs[t.logs.length - 1].person)
                                : ""}
                            </button>
                          )}
                          {(!t.logs.length || phase > 0) && (
                            <button
                              type="button"
                              className="fd-record"
                              disabled={
                                disabled || !team[r] || rosterLost || !timed
                              }
                              aria-label={"Log time for " + t.title}
                              onClick={() => record(t)}
                            >
                              <Clock3 size={14} />
                              {t.logs.length ? "Log again" : "Log time"}
                            </button>
                          )}
                        </div>
                        <button
                          className="fd-edit"
                          disabled={disabled}
                          aria-label={"Edit " + t.title}
                          onClick={() => open(t)}
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    ))}
                </div>
                {action(r)}
              </article>
            ))}
          </div>
          <div className="fd-note">
            <ClipboardCheck size={21} />
            <span>{hints[phase]}</span>
          </div>
          <div className="fd-foot">
            {phase > 0 ? (
              <button onClick={() => go(phase - 1)}>
                <ArrowLeft size={17} />
                {phases[phase - 1]}
              </button>
            ) : (
              <span />
            )}
            {phase < 3 && (
              <button
                className="fd-primary"
                onClick={(e) => {
                  e.currentTarget
                    .closest(".fd")
                    ?.querySelector(".fd-path")
                    ?.scrollIntoView({ block: "start" });
                  go(phase + 1);
                }}
              >
                Next · {phases[phase + 1]}
                <ArrowRight size={17} />
              </button>
            )}
          </div>
          <section className="fd-breaks" aria-label="Team breaks">
            <h3>
              <Coffee size={22} />
              Team breaks
            </h3>
            <p>
              Take turns, one at a time. Tap a time to change it. Confirm cover
              before starting.
            </p>
            {activePause}
            <div className="fd-grid">
              {breaks.map((b, k) => (
                <div className="fd-shift" key={b}>
                  <strong>{b}</strong>
                  {team.map((id, r) => {
                    const i = k * 3 + r;
                    const a = slots[i];
                    const used = taken.includes(id + "-" + k);
                    return (
                      <div className="fd-breakrow" key={i}>
                        <span>{owner(r)}</span>
                        <button
                          type="button"
                          disabled={disabled}
                          aria-label={"Edit " + b + " break for " + roles[r]}
                          onClick={() => setSlot({ ...a, i })}
                        >
                          {prettyTime(a.time)} · {a.minutes}m
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={
                            disabled ||
                            !!pause ||
                            !team.every(Boolean) ||
                            rosterLost ||
                            used ||
                            (!preview && day !== today)
                          }
                          aria-label={"Start " + b + " break for " + roles[r]}
                          onClick={() => {
                            choose(r);
                            select(k);
                            pick("");
                          }}
                        >
                          {used
                            ? "Done"
                            : pause?.person === id && pause.kind === k
                              ? "Away"
                              : "Start"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </section>
          {slot && (
            <Modal close={close}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!conflict(slotDraft))
                    void save({ ...plan, slots: slotDraft });
                }}
              >
                <h2>Edit break</h2>
                <p>
                  {owner(slot.i % 3)} · {breaks[Math.floor(slot.i / 3)]} ·{" "}
                  {format(day)}
                </p>
                <label>
                  Start time · IST
                  <input
                    type="time"
                    required
                    value={slot.time}
                    onChange={(e) => setSlot({ ...slot, time: e.target.value })}
                  />
                </label>
                <label>
                  Duration in minutes
                  <input
                    type="number"
                    required
                    min="1"
                    max="120"
                    value={slot.minutes || ""}
                    onChange={(e) =>
                      setSlot({ ...slot, minutes: Number(e.target.value) })
                    }
                  />
                </label>
                {conflict(slotDraft) && (
                  <p role="alert">
                    Choose a free time. Breaks cannot overlap or cross midnight.
                  </p>
                )}
                <button
                  className="fd-primary"
                  disabled={disabled || !slot.time || conflict(slotDraft)}
                >
                  Save break
                </button>
                {notice}
              </form>
            </Modal>
          )}
          {editor}
          {breakFor >= 0 && (
            <Modal close={close}>
              <h2>
                {breaks[kind]} · {slots[kind * 3 + breakFor].minutes} min
              </h2>
              <p>
                {owner(breakFor)} · {roles[breakFor]}
              </p>
              <label>
                Who has agreed to cover?
                <select value={cover} onChange={(e) => pick(e.target.value)}>
                  <option value="">Choose cover</option>
                  {team.map(
                    (id, r) =>
                      r !== breakFor && (
                        <option value={id} key={r}>
                          {owner(r)}
                        </option>
                      ),
                  )}
                </select>
              </label>
              <button
                className="fd-primary"
                disabled={!cover || disabled}
                onClick={() =>
                  save({
                    ...plan,
                    pause: {
                      person: team[breakFor],
                      cover,
                      kind,
                      at: Date.now(),
                    },
                  })
                }
              >
                Start break
              </button>
              {notice}
            </Modal>
          )}
        </>
      )}
    </section>
  );
}
