import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  Monitor,
  Wifi,
  Building2,
  Users,
  Package,
  Plus,
  Search,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  MapPin,
  BarChart3,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../hooks/useAuth";

import { CaseComposer } from "./CaseComposer";
import {
  availableBranches,
  branchLabel,
  caseReference,
  categories,
  defaultTemplates,
  draftPayload,
  filterCases,
  importPresets,
  labelCategory,
  normalizedStatus,
  severityLabel,
  type CaseDraft,
  type CaseRow,
  type CaseStatus,
  type Template,
} from "./model";
import "./case-desk.css";
const icons: Record<string, any> = {
  systems: Monitor,
  network: Wifi,
  exam: ClipboardList,
  facility: Building2,
  roster: Users,
  assets: Package,
};
const statusName: Record<CaseStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  closed: "Resolved",
};
type Comment = {
  id: string;
  body: string;
  author_full_name: string;
  created_at: string;
};
type Repository = {
  list: (branch: string) => Promise<CaseRow[]>;
  create: (row: ReturnType<typeof draftPayload>) => Promise<CaseRow>;
  comments: (id: string) => Promise<Comment[]>;
  update: (id: string, patch: Record<string, any>, revision?: string|null) => Promise<CaseRow>;
  people?: () => Promise<Record<string,string>>;
  comment: (
    id: string,
    user: string,
    name: string,
    body: string
  ) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
const repository: Repository = {
  async list(branch) {
    const all:CaseRow[]=[];
    for(let offset=0;;offset+=500){
      let q=supabase.from("incidents").select("*").order("created_at",{ascending:false}).order("id").range(offset,offset+499);
      if(branch!=="global")q=q.eq("branch_location",branch);
      const {data,error}=await q;
      if(error||!Array.isArray(data))throw Error("Could not load case records.");
      all.push(...data);if(data.length<500)return all;
    }
  },
  async people(){
    const {data,error}=await supabase.from("staff_profiles").select("user_id,full_name").limit(1000);
    if(error) return {};
    return Object.fromEntries((data||[]).filter((p:any)=>p.user_id).map((p:any)=>[p.user_id,p.full_name]));
  },
  async create(row) {
    const { data, error } = await supabase
      .from("incidents")
      .insert(row)
      .select("*")
      .single();
    if (!error && data) return data;
    const { data: existing, error: lookupError } = await supabase
      .from("incidents")
      .select("*")
      .eq("id", row.id)
      .eq("user_id", row.user_id)
      .maybeSingle();
    if (!lookupError && existing) {
      if (
        existing.title === row.title &&
        existing.description === row.description &&
        existing.category === row.category &&
        existing.branch_location === row.branch_location &&
        existing.severity === row.severity &&
        Object.keys(row.metadata.follow_up_data).length ===
          Object.keys(existing.metadata?.follow_up_data || {}).length &&
        Object.entries(row.metadata.follow_up_data).every(
          ([k, v]) => existing.metadata?.follow_up_data?.[k] === v
        )
      )
        return existing;
      throw Error(
        "A previous submission already exists. Check the case queue before creating another."
      );
    }
    throw Error(
      "Could not confirm the save. Your draft is still here; retry safely."
    );
  },
  async comments(id) {
    const all:Comment[]=[];
    for(let offset=0;;offset+=500){
      const {data,error}=await supabase.from("incident_comments").select("id,body,author_full_name,created_at").eq("incident_id",id).order("created_at",{ascending:true}).order("id").range(offset,offset+499);
      if(error||!Array.isArray(data))throw Error("Could not load updates.");
      all.push(...data); if(data.length<500)return all;
    }
  },
  async update(id, patch, revision) {
    let q=supabase.from("incidents").update({...patch,updated_at:new Date().toISOString()}).eq("id",id);
    q=revision?q.eq("updated_at",revision):q.is("updated_at",null);
    const {data,error}=await q.select("*").maybeSingle();
    if(error||!data)throw Error("This case may have changed elsewhere. Refresh before saving.");
    return data;
  },
  async comment(id, user, name, body) {
    const { error } = await supabase
      .from("incident_comments")
      .insert({
        incident_id: id,
        author_id: user,
        author_full_name: name,
        body,
      });
    if (error) throw Error("Could not save update. Your draft is still here.");
  },
  async remove(id) {
    const { data, error } = await supabase
      .from("incidents")
      .delete()
      .eq("id", id)
      .select("id")
      .single();
    if (error || !data) throw Error("Deletion was not confirmed.");
  },
};
function initialTemplates() {
  try {
    const saved = JSON.parse(
      localStorage.getItem("fets_case_presets") || "null"
    );
    return [
      ...defaultTemplates,
      ...importPresets(saved).filter(
        (p) =>
          !defaultTemplates.some(
            (d) => d.title.toLowerCase() === p.title.toLowerCase()
          )
      ),
    ];
  } catch {
    return defaultTemplates;
  }
}
export function CaseDeskView({
  branch,
  home,
  admin,
  delegated = false,
  verifiedBranches,
  userId,
  name,
  onBack,
  repo = repository,
}: {
  branch: string;
  home: string;
  admin: boolean;
  delegated?: boolean;
  verifiedBranches?: string[];
  userId: string;
  name: string;
  onBack: () => void;
  repo?: Repository;
}) {
  const [rows, setRows] = useState<CaseRow[]>([]);
  const [people,setPeople]=useState<Record<string,string>>({});
  useEffect(()=>{let active=true;if(repo.people&&userId)repo.people().then(v=>{if(active)setPeople(v)}).catch(()=>{});return()=>{active=false}},[repo,userId]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [composer, setComposer] = useState<{ template?: Template } | null>(
    null
  );
  const [mobileDetail, setMobileDetail] = useState(false);
  const [analysis, setAnalysis] = useState(false);
  const [templates, setTemplates] = useState(initialTemplates);
  const [editTemplates, setEditTemplates] = useState(false);
  const [templateTitle, setTemplateTitle] = useState("");
  const [templateCat, setTemplateCat] = useState("systems");
  const [templateEditId, setTemplateEditId] = useState("");
  const [comments, setComments] = useState<Comment[]>([]);
  const [threadState, setThreadState] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const scopeRef = useRef(0);
  const threadRef = useRef(0);
  const actionLock = useRef(false);
  const writable = verifiedBranches || availableBranches("global", delegated ? branch : home, admin).concat(admin?[]:[delegated?branch:home]);
  const allowed = verifiedBranches ? (branch==="global"?verifiedBranches:verifiedBranches.filter(b=>b===branch)) : availableBranches(branch, delegated ? branch : home, admin);
  const canCreate = !!userId && allowed.length > 0;
  const load = useCallback(async () => {
    const epoch = ++scopeRef.current;
    setLoading(true);
    setError("");
    try {
      const result = await repo.list(branch);
      if (epoch === scopeRef.current) setRows(result);
    } catch {
      if (epoch === scopeRef.current)
        setError("Could not load cases. Refresh to try again.");
    } finally {
      if (epoch === scopeRef.current) setLoading(false);
    }
  }, [repo, branch, userId]);
  useEffect(() => {
    setRows([]);
    setSelectedId(null);
    setMobileDetail(false);
    setComposer(null);
    setNote("");
    setEditing(false);
    if (userId) load();
    return () => {
      scopeRef.current++;
    };
  }, [load, userId]);
  const shown = useMemo(
    () => filterCases(rows, category, status, search),
    [rows, category, status, search]
  );
  const selected = shown.find((r) => r.id === selectedId) || shown[0];
  const current = selected?.id;
  const canWrite =
    !!selected &&
    !!userId &&
    writable.includes(selected.branch_location) &&
    (!selected.metadata?.delete_requested || admin);
  const loadThread = useCallback(async () => {
    let epoch = ++threadRef.current;
    setComments([]);
    setThreadState("Loading updates…");
    if (!current) {
      setThreadState("");
      return;
    }
    try {
      const data = await repo.comments(current);
      if (epoch === threadRef.current) {
        setComments(data);
        setThreadState("");
      }
    } catch {
      if (epoch === threadRef.current)
        setThreadState("Could not load updates. Refresh the case.");
    }
  }, [repo, current, userId]);
  useEffect(() => {
    setNote("");
    setEditing(false);
    loadThread();
    return () => {
      threadRef.current++;
    };
  }, [loadThread]);
  const stats = useMemo(
    () => ({
      open: rows.filter((r) => normalizedStatus(r.status) === "open").length,
      in_progress: rows.filter(
        (r) => normalizedStatus(r.status) === "in_progress"
      ).length,
      closed: rows.filter((r) => normalizedStatus(r.status) === "closed")
        .length,
    }),
    [rows]
  );
  const start = (template?: Template) => {
    setNotice("");
    setComposer({ template });
  };
  const save = async (d: CaseDraft, id: string) => {
    const saved = await repo.create(draftPayload(d, id, userId, name, allowed));
    setRows((r) => [saved, ...r.filter((x) => x.id !== saved.id)]);
    setSelectedId(saved.id);
    setCategory("all");
    setStatus("all");
    setSearch("");
    setAnalysis(false);
    setMobileDetail(true);
    setComposer(null);
    setNotice(`${caseReference(saved.id)} saved successfully.`);
  };
  const run = async (fn: () => Promise<void>) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not complete the action."
      );
    } finally {
      setBusy(false);
      actionLock.current = false;
    }
  };
  const patch = (p: Record<string, any>, msg: string) => {
    if (!selected || !canWrite) return;
    const id = selected.id;
    run(async () => {
      const updated = await repo.update(id, {...p,...(p.status==="closed"?{completed_at:new Date().toISOString()}:p.status==="open"?{completed_at:null}:{})},selected.updated_at);
      setRows((r) => r.map((x) => (x.id === id ? updated : x)));
      setNotice(msg);
      if (p.title !== undefined) setEditing(false);
      if (p.status || p.assigned_to || p.severity) {
        try {
          await repo.comment(id, userId, name, "[System] " + msg);
          await loadThread();
        } catch {
          setNotice(msg + " History log could not be saved.");
        }
      }
    });
  };
  const post = () => {
    if (!selected || !canWrite || !note.trim()) return;
    const id = selected.id,
      body = note.trim();
    run(async () => {
      await repo.comment(id, userId, name, body);
      setNote("");
      await loadThread();
      setNotice("Update saved.");
    });
  };
  const remove = () => {
    if (
      !selected ||
      !admin ||
      !window.confirm(
        `Permanently delete ${caseReference(selected.id)} and its updates?`
      )
    )
      return;
    const id = selected.id;
    run(async () => {
      await repo.remove(id);
      setRows((r) => r.filter((x) => x.id !== id));
      setMobileDetail(false);
      setSelectedId(null);
      setNotice("Case deleted.");
    });
  };
  const storeTemplates = (next: Template[]) => {
    setTemplates(next);
    try {
      localStorage.setItem("fets_case_desk_templates", JSON.stringify(next));
    } catch {}
  };
  useEffect(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("fets_case_desk_templates") || "null"
      );
      if (
        Array.isArray(saved) &&
        saved.every(
          (p) =>
            typeof p.id === "string" &&
            typeof p.title === "string" &&
            categories.some((c) => c[0] === p.category)
        )
      )
        setTemplates(saved);
    } catch {}
  }, []);
  const resetFilter = (v: string) => {
    setStatus(v);
    setMobileDetail(false);
    setAnalysis(false);
  };
  if (!userId)
    return <div className="cd-root">Sign in to access the case register.</div>;
  return (
    <section className="cd-root">
      <header className="cd-heading">
        <div>
          <button className="cd-back" onClick={onBack}>
            <ArrowLeft size={15} /> Operations hub
          </button>
          <div className="cd-kicker">
            <span className="cd-brand-mark">
              <Activity size={15} />
            </span>{" "}
            FORUN / OPERATIONS
          </div>
          <h1>
            Case desk<span>.</span>
          </h1>
          <p>
            Report. Follow up. Resolve.{" "}
            <span className="cd-branch">
              <MapPin size={13} />
              {branchLabel(branch)}
            </span>
          </p>
        </div>
        <div className="cd-head-actions">
          <button
            className="cd-secondary"
            aria-pressed={analysis}
            onClick={() => {
              setAnalysis(!analysis);
              setMobileDetail(false);
            }}
          >
            <BarChart3 size={17} /> {analysis ? "Case queue" : "Overview"}
          </button>
          <button
            className="cd-primary"
            disabled={!canCreate}
            onClick={() => start()}
          >
            <Plus size={20} /> Raise a case
          </button>
        </div>
      </header>
      {notice && (
        <div className="cd-notice" role="status">
          <CheckCircle2 size={17} />
          {notice}
        </div>
      )}
      {error && (
        <div className="cd-error" role="alert">
          {error}
        </div>
      )}
      <div className="cd-stats">
        {(["open", "in_progress", "closed"] as CaseStatus[]).map((s, i) => (
          <button
            key={s}
            aria-pressed={!analysis && status === s}
            className={"cd-stat " + s}
            onClick={() => resetFilter(status === s ? "all" : s)}
          >
            <span>
              <i />
              {statusName[s]}
            </span>
            <strong>{loading ? "—" : stats[s]}</strong>
            <small>
              {["Waiting for action", "Being handled", "Completed cases"][i]}
            </small>
            <ArrowUpRight size={17} />
          </button>
        ))}
      </div>
      {canCreate && !analysis && (
        <section className="cd-quick">
          <div className="cd-section-title">
            <div>
              <span className="cd-kicker">01 / QUICK REPORT</span>
              <h2>What needs attention?</h2>
            </div>
            <button
              className="cd-link"
              onClick={() => setEditTemplates((v) => !v)}
            >
              <Settings2 size={15} />
              {editTemplates ? "Done" : "Templates"}
            </button>
          </div>
          <div className="cd-template-grid">
            {templates.map((t) => {
              const Icon = icons[t.category] || AlertCircle;
              return (
                <div key={t.id} className="cd-template">
                  <button
                    onClick={() =>
                      editTemplates
                        ? (setTemplateEditId(t.id),
                          setTemplateTitle(t.title),
                          setTemplateCat(t.category))
                        : start(t)
                    }
                  >
                    <Icon size={20} />
                    <b>{t.title}</b>
                    <ChevronRight size={15} />
                  </button>
                  {editTemplates && (
                    <button
                      className="cd-link"
                      onClick={() =>
                        storeTemplates(templates.filter((p) => p.id !== t.id))
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {editTemplates && (
            <form
              className="cd-template-editor"
              onSubmit={(e) => {
                e.preventDefault();
                if (!templateTitle.trim()) return;
                const old = templates.find((t) => t.id === templateEditId);
                const next = {
                  id: old?.id || crypto.randomUUID(),
                  title: templateTitle.trim(),
                  category: templateCat,
                  severity: old?.severity || ("major" as const),
                  prompt: old?.prompt || "Which area is affected?",
                };
                storeTemplates(
                  old
                    ? templates.map((t) => (t.id === old.id ? next : t))
                    : [...templates, next]
                );
                setTemplateTitle("");
                setTemplateEditId("");
              }}
            >
              <input
                aria-label="Template title"
                placeholder="New shortcut title"
                maxLength={80}
                value={templateTitle}
                onChange={(e) => setTemplateTitle(e.target.value)}
                required
              />
              <select
                aria-label="Template category"
                value={templateCat}
                onChange={(e) => setTemplateCat(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c[0]} value={c[0]}>
                    {c[1]}
                  </option>
                ))}
              </select>
              <button className="cd-secondary" type="submit">
                {templateEditId ? "Save template" : "Add template"}
              </button>
            </form>
          )}
        </section>
      )}
      {!canCreate && (
        <p className="cd-readonly">
          <ShieldCheck size={16} /> Viewing {branchLabel(branch)}. Switch to
          your assigned centre to raise a case.
        </p>
      )}
      {analysis ? (
        <section className="cd-analysis">
          <span className="cd-kicker">CASE OVERVIEW</span>
          <h2>Where issues are coming from</h2>
          {Array.from(new Set(rows.map((r) => r.category))).map((c) => {
            const n = rows.filter((r) => r.category === c).length;
            return (
              <button
                key={c}
                className="cd-analysis-row"
                onClick={() => {
                  setCategory(c);
                  setStatus("all");
                  setAnalysis(false);
                }}
              >
                <span>{labelCategory(c)}</span>
                <div>
                  <i
                    style={{
                      width: `${(n * 100) / Math.max(1, rows.length)}%`,
                    }}
                  />
                </div>
                <b>{n}</b>
              </button>
            );
          })}
          {!rows.length && <p>No cases to analyse.</p>}
          <small>
            Overview of the latest {rows.length} accessible cases.
          </small>
        </section>
      ) : (
        <div className={"cd-workspace " + (mobileDetail ? "show-detail" : "")}>
          <aside className="cd-queue">
            <div className="cd-queue-head">
              <div>
                <span className="cd-kicker">02 / CASE QUEUE</span>
                <h2>{shown.length} cases</h2>
              </div>
              <button
                className="cd-icon"
                onClick={load}
                aria-label="Refresh cases"
              >
                <RefreshCw size={17} />
              </button>
            </div>
            <label className="cd-search">
              <Search size={18} />
              <input
                aria-label="Search cases"
                placeholder="Search title, reference…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setMobileDetail(false);
                }}
              />
            </label>
            <div className="cd-filters">
              <select
                value={category}
                aria-label="Filter category"
                onChange={(e) => {
                  setCategory(e.target.value);
                  setMobileDetail(false);
                }}
              >
                <option value="all">All categories</option>
                {Array.from(
                  new Set([
                    ...categories.map((c) => c[0]),
                    ...rows.map((r) => r.category),
                  ])
                ).map((c) => (
                  <option key={c} value={c}>
                    {labelCategory(c)}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter status"
                value={status}
                onChange={(e) => resetFilter(e.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="open">Open</option>
                <option value="in_progress">In progress</option>
                <option value="closed">Resolved</option>
                <option value="delete_requested">Deletion requested</option>
              </select>
            </div>
            <div className="cd-list">
              {loading && !rows.length ? (
                <p className="cd-empty">Loading case register…</p>
              ) : shown.length === 0 ? (
                <p className="cd-empty">No matching cases.</p>
              ) : (
                shown.map((r) => (
                  <button
                    key={r.id}
                    className={
                      "cd-case " + (r.id === selected?.id ? "selected" : "")
                    }
                    onClick={() => {
                      setSelectedId(r.id);
                      setMobileDetail(true);
                    }}
                  >
                    <div>
                      <span className="cd-case-ref">{caseReference(r.id)}</span>
                      <span
                        className={"cd-status " + normalizedStatus(r.status)}
                      >
                        {statusName[normalizedStatus(r.status)]}
                      </span>
                    </div>
                    <strong>{r.title}</strong>
                    <div>
                      <small>
                        {labelCategory(r.category)} ·{" "}
                        {branchLabel(r.branch_location)}
                      </small>
                      <small>
                        {new Date(r.created_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </small>
                    </div>
                    {r.severity === "critical" && (
                      <span className="cd-critical">Critical</span>
                    )}
                  </button>
                ))
              )}
            </div>
            <small className="cd-queue-foot">
              {rows.length} accessible cases
            </small>
          </aside>
          <article className="cd-detail">
            {selected ? (
              <>
                <button
                  className="cd-mobile-back cd-back"
                  onClick={() => setMobileDetail(false)}
                >
                  <ArrowLeft size={16} /> Case queue
                </button>
                <header className="cd-detail-head">
                  <div className="cd-detail-meta">
                    <span>{caseReference(selected.id)}</span>
                    <span
                      className={
                        "cd-status " + normalizedStatus(selected.status)
                      }
                    >
                      {statusName[normalizedStatus(selected.status)]}
                    </span>
                    <span className={"cd-severity " + selected.severity}>
                      {severityLabel(selected.severity)}
                    </span>
                  </div>
                  {editing ? (
                    <>
                      <input
                        aria-label="Edit summary"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        maxLength={160}
                      />
                      <textarea
                        aria-label="Edit description"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        maxLength={2500}
                      />
                      <button
                        className="cd-secondary"
                        disabled={
                          busy || !editTitle.trim() || !editDescription.trim()
                        }
                        onClick={() => {
                          patch(
                            {
                              title: editTitle.trim(),
                              description: editDescription.trim(),
                            },
                            "Case updated."
                          );
                        }}
                      >
                        Save edits
                      </button>
                      <button
                        className="cd-link"
                        onClick={() => setEditing(false)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <h2>{selected.title}</h2>
                  )}
                  <p>
                    {labelCategory(selected.category)} ·{" "}
                    {branchLabel(selected.branch_location)} · Reported by{" "}
                    {selected.reporter || "Unknown"} ·{" "}
                    {new Date(selected.created_at).toLocaleString("en-IN")}
                  </p>
                  <p>
                    {selected.assigned_to === userId
                      ? "Assigned to you"
                      : selected.assigned_to
                      ? "Assigned to "+(people[selected.assigned_to]||"staff member")
                      : "Unassigned"}
                  </p>
                </header>
                <div className="cd-detail-body">
                  <section className="cd-report">
                    <span className="cd-kicker">INITIAL REPORT</span>
                    <p>{selected.description}</p>
                    {selected.metadata?.follow_up_data &&
                      Object.entries(selected.metadata.follow_up_data)
                        .filter(([, v]) => typeof v === "string" && v)
                        .map(([k, v]) => (
                          <div className="cd-fact" key={k}>
                            <span>{k.replace(/_/g, " ")}</span>
                            <b>{String(v)}</b>
                          </div>
                        ))}
                    {selected.metadata?.vendor_info &&
                      Object.entries(selected.metadata.vendor_info)
                        .filter(([, v]) => typeof v === "string" && v)
                        .map(([k, v]) => (
                          <div className="cd-fact" key={k}>
                            <span>{k.replace(/([A-Z])/g, " $1")}</span>
                            <b>{String(v)}</b>
                          </div>
                        ))}
                  </section>
                  {canWrite && (
                    <div className="cd-case-actions">
                      <button
                        className="cd-secondary"
                        disabled={busy}
                        onClick={() => {
                          setEditTitle(selected.title);
                          setEditDescription(selected.description);
                          setEditing(true);
                        }}
                      >
                        Edit report
                      </button>
                      {normalizedStatus(selected.status) !== "closed" && (
                        <>
                          <button
                            className="cd-secondary"
                            disabled={busy || !!selected.assigned_to}
                            onClick={() =>
                              patch(
                                { assigned_to: userId, status: "in_progress" },
                                "Case assigned to you."
                              )
                            }
                          >
                            Claim
                          </button>
                          <button
                            className="cd-secondary"
                            disabled={busy || selected.status === "in_progress"}
                            onClick={() =>
                              patch(
                                { status: "in_progress" },
                                "Marked in progress."
                              )
                            }
                          >
                            In progress
                          </button>
                          <button
                            className="cd-secondary"
                            disabled={busy || selected.severity === "critical"}
                            onClick={() =>
                              patch(
                                { severity: "critical" },
                                "Escalated to critical."
                              )
                            }
                          >
                            Escalate
                          </button>
                          <button
                            className="cd-primary"
                            disabled={busy}
                            onClick={() =>
                              patch({ status: "closed" }, "Case resolved.")
                            }
                          >
                            Resolve
                          </button>
                        </>
                      )}
                      {normalizedStatus(selected.status)==="closed"&&<button className="cd-secondary" disabled={busy} onClick={()=>patch({status:"open"},"Case reopened.")}>Reopen</button>}
                      {selected.metadata?.delete_requested
                        ? admin && (
                            <button
                              className="cd-secondary"
                              disabled={busy}
                              onClick={() =>
                                patch(
                                  {
                                    metadata: {
                                      ...selected.metadata,
                                      delete_requested: false,
                                    },
                                  },
                                  "Deletion request declined."
                                )
                              }
                            >
                              Decline deletion
                            </button>
                          )
                        : !admin && (
                            <button
                              className="cd-link"
                              disabled={busy}
                              onClick={() =>
                                patch(
                                  {
                                    metadata: {
                                      ...selected.metadata,
                                      delete_requested: true,
                                      delete_requested_by: name,
                                      delete_requested_at:
                                        new Date().toISOString(),
                                    },
                                  },
                                  "Deletion requested."
                                )
                              }
                            >
                              Request deletion
                            </button>
                          )}
                      {admin && (
                        <button
                          className="cd-link"
                          disabled={busy}
                          onClick={remove}
                        >
                          Delete case
                        </button>
                      )}
                    </div>
                  )}
                  <div className="cd-thread-head">
                    <h3>Updates</h3>
                    <button
                      className="cd-icon"
                      onClick={loadThread}
                      aria-label="Refresh updates"
                    >
                      <RefreshCw size={16} />
                    </button>
                  </div>
                  {threadState && <p className="cd-empty">{threadState}</p>}
                  {!threadState && !comments.length && (
                    <p className="cd-empty">
                      No updates yet. Add the action taken or the next step.
                    </p>
                  )}
                  {comments.map((c) => (
                    <div key={c.id} className="cd-comment">
                      <span>
                        <b>{c.author_full_name || "Staff"}</b>
                        <small>
                          {new Date(c.created_at).toLocaleString("en-IN")}
                        </small>
                      </span>
                      <p>{c.body}</p>
                    </div>
                  ))}
                </div>
                {canWrite && normalizedStatus(selected.status) !== "closed" && (
                  <form
                    className="cd-note"
                    onSubmit={(e) => {
                      e.preventDefault();
                      post();
                    }}
                  >
                    <textarea
                      aria-label="Case update"
                      placeholder="What was done? What happens next?"
                      rows={2}
                      maxLength={2000}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                    <button
                      className="cd-primary"
                      disabled={busy || !note.trim()}
                      type="submit"
                    >
                      <Send size={16} /> Log update
                    </button>
                  </form>
                )}
              </>
            ) : (
              <div className="cd-detail-empty">
                <ClipboardList size={48} />
                <h2>Ready when you are.</h2>
                <p>Choose a case to follow up, or raise a new one.</p>
              </div>
            )}
          </article>
        </div>
      )}
      {composer && (
        <CaseComposer
          allowed={allowed}
          defaultBranch={allowed.length === 1 ? allowed[0] : ""}
          template={composer.template}
          onClose={() => setComposer(null)}
          onSave={save}
        />
      )}
    </section>
  );
}
export function CaseDesk({branch,setActive}:{branch:string;setActive:(v:string)=>void}) {
 const {user}=useAuth();
 const [state,setState]=useState<{key:string;data:any;error:string}>({key:"",data:null,error:""});
 const key=user?.id||"";
 useEffect(()=>{let active=true;setState({key,data:null,error:""});if(key)supabase.rpc("fets_case_access").then(({data,error}:any)=>{if(active)setState({key,data:error?null:data,error:error?"Case access could not be verified. Reload or contact management.":""})}).catch(()=>{if(active)setState({key,data:null,error:"Case access could not be verified."})});return()=>{active=false}},[key]);
 if(!key||state.key!==key||(!state.data&&!state.error))return <div className="cd-root">Checking case access…</div>;
 if(state.error||!state.data?.can_read)return <div className="cd-root"><button className="cd-back" onClick={()=>setActive("live")}>Back to Operations hub</button><p>{state.error||"This account does not have verified staff access to cases."}</p></div>;
 return <CaseDeskView key={key+":"+branch} branch={branch} home="" admin={state.data.admin===true} verifiedBranches={Array.isArray(state.data.branches)?state.data.branches:[]} userId={key} name={state.data.name||"Staff"} onBack={()=>setActive("live")}/>;
}
