import { useMemo, useState, type ReactNode } from "react";
import { Plus, Search, Pencil, Trash2, BellRing, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useCollection, upsert, remove, fmtDate, type BaseItem, type CollectionKey } from "@/lib/store";
import { PapiersGrid } from "@/components/PapiersGrid";
import { ClientDocumentButton } from "@/components/ClientDocumentButton";
import { asClientDocument, uploadClientDocument, deleteClientDocument } from "@/lib/client-document";
import { reminderPatch } from "@/lib/reminders";

export interface Field {
  name: string;
  label: string;
  type?: "text" | "textarea" | "select" | "multi" | "number" | "date" | "datetime-local" | "tel" | "email" | "choice" | "check" | "pdf" | "papiers";
  showIf?: (e: Partial<BaseItem>) => boolean;
  options?: string[];
  section?: string;
  full?: boolean;
}

interface Props {
  collection: CollectionKey;
  title: string;
  subtitle: string;
  fields: Field[];
  withReminder?: boolean;
  cardTitle: (i: BaseItem) => string;
  cardMeta: (i: BaseItem) => ReactNode;
  cardTags: (i: BaseItem) => string[];
  tagColors?: Record<string, string>;
  newLabel: string;
  groups?: { label: string; test: (i: BaseItem) => boolean }[];
  subgroupItems?: (items: BaseItem[]) => { label: string; items: BaseItem[] }[];
}

export function CrudPage(p: Props) {
  const items = useCollection(p.collection);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Partial<BaseItem> | null>(null);
  const [pendingPdf, setPendingPdf] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const pdfField = p.fields.find((f) => f.type === "pdf");
  const edit = (item: Partial<BaseItem> | null) => {
    setPendingPdf(null);
    setEditing(item);
  };

  const filtered = useMemo(() => {
    const s = q.toLowerCase().trim();
    if (!s) return items;
    return items.filter((i) => JSON.stringify(i).toLowerCase().includes(s));
  }, [items, q]);

  const allFields: Field[] = p.withReminder
    ? [
        ...p.fields,
        { name: "rappelDate", label: "Date du rappel", type: "datetime-local", section: "Rappel calendaire" },
        { name: "rappelRaison", label: "Raison du rappel", type: "text", section: "Rappel calendaire" },
      ]
    : p.fields;

  const sections = Array.from(new Set(allFields.map((f) => f.section ?? "")));

  const set = (k: string, v: unknown) =>
    setEditing((e) => ({ ...e, [k]: v, ...(k === "rappelDate" ? { rappelNotified: false } : {}) }));
  const fail = () => toast.error("Enregistrement impossible, vérifiez votre connexion");
  const save = async () => {
    if (!editing || saving) return;
    setSaving(true);
    const old = pdfField ? asClientDocument(items.find((i) => i.id === editing.id)?.[pdfField.name]) : null;
    let uploaded: Awaited<ReturnType<typeof uploadClientDocument>> | null = null;
    try {
      if (pendingPdf && pdfField) uploaded = await uploadClientDocument(pendingPdf);
      const next = { ...editing, ...(uploaded && pdfField ? { [pdfField.name]: uploaded } : {}) };
      await upsert(p.collection, next);
      const current = pdfField ? asClientDocument(next[pdfField.name]) : null;
      if (old && old.path !== current?.path) deleteClientDocument(old).catch(() => {});
      edit(null);
    } catch (error) {
      if (uploaded) deleteClientDocument(uploaded).catch(() => {});
      toast.error(error instanceof Error ? error.message : "Enregistrement impossible, vérifiez votre connexion");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{p.title}</h1>
          <p className="text-muted-foreground">{p.subtitle}</p>
        </div>
        <Button onClick={() => edit({})} size="lg">
          <Plus /> {p.newLabel}
        </Button>
      </header>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed p-12 text-center text-muted-foreground">
          Aucun élément pour l'instant.
        </div>
      ) : (
        <div className="space-y-8">
          {(p.groups ?? [{ label: "", test: () => true }]).map((g) => {
            const list = filtered.filter(g.test);
            return (
              <section key={g.label} className="space-y-3">
                {g.label && (
                  <h2 className="font-display text-xl font-semibold">
                    {g.label} <span className="text-sm font-normal text-muted-foreground">({list.length})</span>
                  </h2>
                )}
                {list.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune commande.</p>
                ) : (
              <div className="space-y-6">
                {(p.subgroupItems?.(list) ?? [{ label: "", items: list }]).map((subgroup) => (
                  <div key={subgroup.label} className="space-y-3">
                    {subgroup.label && <h3 className="border-b pb-2 text-base font-semibold capitalize">{subgroup.label} <span className="text-sm font-normal text-muted-foreground">({subgroup.items.length})</span></h3>}
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {subgroup.items.map((i) => (
                  <article key={i.id} className="card-surface flex flex-col gap-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-display text-lg font-semibold leading-tight">{p.cardTitle(i)}</h2>
                      <div className="flex shrink-0 gap-1">
                        <Button variant="ghost" size="icon" aria-label="Modifier" onClick={() => edit(i)}>
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Supprimer"
                          onClick={() => confirm("Supprimer cet élément ?") && remove(p.collection, i.id).catch(fail)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {p.cardTags(i).filter(Boolean).map((t) => (
                        <span key={t} className={`tag ${p.tagColors?.[t] ?? ""}`}>{t}</span>
                      ))}
                    </div>
                    <div className="space-y-1 text-sm text-muted-foreground">{p.cardMeta(i)}</div>
                    {pdfField && asClientDocument(i[pdfField.name]) && <ClientDocumentButton document={asClientDocument(i[pdfField.name]) as NonNullable<ReturnType<typeof asClientDocument>>} />}
                    {i.rappelDate && (
                      <div className="group/rap mt-auto flex items-start gap-2 rounded-lg bg-accent p-2.5 text-sm text-accent-foreground">
                        <BellRing className="mt-0.5 size-4 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1">
                          <strong>{fmtDate(i.rappelDate)}</strong>
                          {i.rappelRaison ? ` — ${i.rappelRaison}` : ""}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="-mr-1 -mt-1 size-7 shrink-0 text-muted-foreground transition-opacity focus-visible:opacity-100 sm:opacity-0 sm:pointer-events-none sm:group-hover/rap:opacity-100 sm:group-hover/rap:pointer-events-auto sm:group-focus-within/rap:opacity-100 sm:group-focus-within/rap:pointer-events-auto"
                          aria-label="Supprimer le rappel"
                          onClick={() => confirm("Supprimer ce rappel ?") && upsert(p.collection, reminderPatch(i)).catch(fail)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    )}
                  </article>
                ))}
                    </div>
                  </div>
                ))}
              </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => { if (!o && !saving) edit(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Modifier" : p.newLabel}</DialogTitle>
          </DialogHeader>
          <form
            id="crud-form"
            className="space-y-6"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            {sections.map((s) => (
              <fieldset key={s} className="space-y-3">
                {s && <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">{s}</legend>}
                <div className="grid gap-3 sm:grid-cols-2">
                  {allFields.filter((f) => (f.section ?? "") === s && (!f.showIf || f.showIf(editing ?? {}))).map((f) => {
                    const v = String(editing?.[f.name] ?? "");
                    const raw = editing?.[f.name];
                    const arr = Array.isArray(raw) ? raw as string[] : [];
                    const document = asClientDocument(raw);
                    return (
                      <div key={f.name} className={`space-y-1.5 ${f.full || f.type === "papiers" || f.type === "textarea" || f.type === "multi" ? "sm:col-span-2" : ""}`}>
                        <Label htmlFor={f.name}>{f.label}</Label>
                        {f.type === "papiers" ? (
                          <PapiersGrid value={raw} onChange={(nv) => set(f.name, nv)} />
                        ) : f.type === "pdf" ? (
                          <div className="space-y-2">
                            {pendingPdf ? <p className="flex min-w-0 items-center gap-2 text-sm"><FileText className="size-4 shrink-0" /><span className="truncate">{pendingPdf.name}</span></p> : document ? <ClientDocumentButton document={document} /> : null}
                            <Input id={f.name} type="file" accept="application/pdf,.pdf" disabled={saving} onChange={(e) => setPendingPdf(e.target.files?.[0] ?? null)} />
                            {(pendingPdf || document) && <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => { setPendingPdf(null); set(f.name, null); const input = window.document.getElementById(f.name); if (input instanceof HTMLInputElement) input.value = ""; }}><Trash2 /> Retirer le PDF</Button>}
                          </div>
                        ) : f.type === "check" ? (
                          <label className="flex cursor-pointer items-center gap-2 text-sm">
                            <input id={f.name} type="checkbox" className="size-4 accent-primary" checked={!!editing?.[f.name]} onChange={(e) => set(f.name, e.target.checked)} />
                            Oui
                          </label>
                        ) : f.type === "choice" ? (
                          <div className="flex flex-wrap gap-2">
                            {(f.options ?? []).map((o) => (
                              <Button key={o} type="button" size="sm" variant={v === o ? "default" : "outline"} aria-pressed={v === o} onClick={() => set(f.name, v === o ? "" : o)}>
                                {o}
                              </Button>
                            ))}
                          </div>
                        ) : f.type === "textarea" ? (
                          <Textarea id={f.name} value={v} onChange={(e) => set(f.name, e.target.value)} />
                        ) : f.type === "multi" ? (
                          <div className="flex flex-wrap gap-2">
                            {(f.options ?? []).map((o) => {
                              const on = arr.includes(o);
                              return (
                                <button
                                  type="button"
                                  key={o}
                                  aria-pressed={on}
                                  onClick={() => set(f.name, on ? arr.filter((x) => x !== o) : [...arr, o])}
                                  className={`tag cursor-pointer px-3 py-1.5 text-sm transition ${on ? p.tagColors?.[o] ?? "" : "opacity-60"}`}
                                >
                                  <span className={`mr-1.5 inline-block size-3.5 rounded-sm border ${on ? "bg-current" : ""}`} />
                                  {o}
                                </button>
                              );
                            })}
                          </div>
                        ) : f.type === "select" ? (
                          <select id={f.name} className="select-native" value={v} onChange={(e) => set(f.name, e.target.value)}>
                            <option value="">—</option>
                            {(f.options ?? []).map((o) => <option key={o}>{o}</option>)}
                          </select>
                        ) : (
                          <Input id={f.name} type={f.type ?? "text"} value={v} onChange={(e) => set(f.name, e.target.value)} />
                        )}
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </form>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => edit(null)}>Annuler</Button>
            <Button type="submit" form="crud-form" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
