"use client";
import { PanelBloques, type PanelBloqueT } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MiAviso } from "@/lib/derechos";
import { COSA_D, FRASES_CONTRA } from "@/lib/derechos-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../Marco";
import { contestarAviso } from "./acciones";

export function Contestar({ es, yo, a }: { es: boolean; yo: Yo; a: MiAviso | null }) {
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y);
  const router = useRouter(), ui = useCuentaUi();
  const [f, setF] = useState({ nombre: "", direccion: "", telefono: "", firma: "" }), [c, setC] = useState({ error: false, corte: false, notificar: false }), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const t = E2("Aviso de derechos de autor", "Copyright notice");
  if (!a) return <Marco es={es} code="USR-DERECHOS" t={t} s="" yo={yo} ui={ui} back="/cuenta/moderacion" blocks={[{ type: "empty", ic: "shield", t: E2("No encontramos este aviso", "We could not find this notice"), s: E2("Puede que sea de otra cuenta o de un negocio que ya no editas.", "It may belong to another account or to a business you no longer edit."), cta: E2("Ver mis avisos", "See my notices"), onCta: () => router.push("/cuenta/moderacion") }]} />;
  const dia = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00Z` : d).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "long", timeZone: d.length === 10 ? "UTC" : "America/New_York" });
  const k = a.contra, B: Bloque[] = [
    { type: "note", tone: a.items.some((i) => i.status === "hidden") ? "warn" : "ok", ic: "shield", t: a.items.some((i) => i.status === "hidden") ? E2("Lo ocultamos por este aviso", "We hid it because of this notice") : a.items.some((i) => i.status === "sigue") ? E2("El aviso terminó, pero algo sigue oculto por otra causa", "The notice ended, but something stays hidden for another reason") : E2("Ya se ve otra vez", "It shows again"),
      s: E2("Alguien dice que usa una obra suya. No se borró nada.", "Someone says it uses a work of theirs. Nothing was deleted.") },
    { type: "kv", rows: [{ k: E2("QUIÉN AVISÓ", "WHO SENT IT"), v: a.quien ?? "—" }, { k: E2("LA OBRA", "THE WORK"), v: a.obra ?? "—" }, { k: E2("DESDE", "SINCE"), v: dia(a.at) }] },
    { type: "rows", rows: a.items.map((i) => ({ key: i.id, ic: "shield", t: `${E2(COSA_D[i.kind].es, COSA_D[i.kind].en)}${i.negocio ? ` · ${i.negocio}` : ""}`, s: i.path, tag: i.status !== "restored" ? [E2("OCULTO", "HIDDEN"), "neutral"] as [string, string] : [E2("SE VE", "VISIBLE"), "signal"] as [string, string] })) },
  ];
  if (k?.status === "received") B.push({ type: "note", tone: "info", ic: "clock", t: E2("Recibimos tu respuesta", "We received your answer"), s: E2("Una persona del equipo la revisa y se la pasa a quien avisó.", "A person on the team reviews it and passes it on to the person who sent the notice.") });
  if (k?.status === "sent") B.push({ type: "note", tone: "info", ic: "clock", t: E2("Pasamos tu respuesta", "We passed on your answer"), s: E2(`Si no nos avisan de una demanda, vuelve a mostrarse entre el ${dia(k.desde!)} y el ${dia(k.hasta!)}.`, `Unless we are told about a lawsuit, it shows again between ${dia(k.desde!)} and ${dia(k.hasta!)}.`) });
  if (k?.status === "lawsuit") B.push({ type: "note", tone: "warn", ic: "warning", t: E2("Nos avisaron de una demanda", "We were told about a lawsuit"), s: E2("Mientras siga, lo ocultado no vuelve a mostrarse.", "While it lasts, what we hid will not show again.") });
  if (k?.status === "rejected") B.push({ type: "note", tone: "danger", ic: "shield", t: E2("Tu respuesta no procede", "Your answer was not accepted"), s: k.reason ?? "" });
  if (k?.status === "incomplete") B.push({ type: "note", tone: "warn", ic: "warning", t: E2("A tu respuesta le falta algo", "Your answer is missing something"), s: k.reason ?? "" });
  if (a.puede) {
    const campo = (x: keyof typeof f, l: string, o: Partial<Extract<PanelBloqueT, { type: "field" }>> = {}): PanelBloqueT => ({ type: "field", k: l, val: f[x], onChange: (v) => { setF({ ...f, [x]: v }); if (err) setErr(null); }, max: 240, ...o });
    const enviar = async () => {
      if (busy) return;
      setBusy(true); setErr(null);
      const r = await contestarAviso(a.numero, { ...f, ...c }).catch(() => null); setBusy(false);
      if (!r) return setErr(E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection."));
      if (!r.ok) return setErr(E2(r.msg.es, r.msg.en));
      ui.toast(E2("Recibimos tu respuesta.", "We received your answer.")); refrescar(router);
    };
    B.push({ type: "sec", t: E2("Contestar", "Answer"), s: E2(`Si lo quitamos por un error, dilo aquí antes del ${dia(a.vence)}. Es una declaración legal: si no estás seguro, habla con un abogado.`, `If it was removed by mistake, say so here before ${dia(a.vence)}. It is a legal statement: if you are not sure, talk to a lawyer.`) });
    B.push({ type: "pieza", el: <PanelBloques bloques={[
      campo("nombre", E2("Nombre completo", "Full name"), { max: 120 }), campo("direccion", E2("Dirección", "Address")), campo("telefono", E2("Teléfono", "Phone"), { im: "tel", max: 30 }),
      ...(["error", "corte", "notificar"] as const).map((x): PanelBloqueT => ({ type: "rows", items: [{ key: x, t: E2(FRASES_CONTRA[x].es, FRASES_CONTRA[x].en), tgOn: c[x], onTg: () => { setC({ ...c, [x]: !c[x] }); if (err) setErr(null); } }] })),
      campo("firma", E2("Firma: escribe tu nombre completo", "Signature: type your full name"), { max: 120, help: E2("Igual que arriba. Vale como tu firma.", "The same as above. It counts as your signature.") }),
      { type: "note", tone: "warn", icon: "warning", t: E2("Le pasamos tu respuesta, con tu nombre y tu dirección, a quien mandó el aviso.", "We pass your answer, with your name and address, on to the person who sent the notice.") },
      ...(err ? [{ type: "note", tone: "danger", icon: "warning", t: err } as PanelBloqueT] : []),
      { type: "acts", items: [{ l: busy ? E2("Enviando…", "Sending…") : E2("Mandar mi respuesta", "Send my answer"), v: "action", icon: "check", off: busy, onClick: () => void enviar() }] },
    ]} /> });
  }
  return <Marco es={es} code="USR-DERECHOS" t={t} s={a.numero} yo={yo} ui={ui} back="/cuenta/moderacion" blocks={B} />;
}
