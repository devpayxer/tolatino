"use client";
/* 9a-adm · Super Admin › Eventos y boletos › Incidencias de puerta (maqueta /diseno-puerta: 42 adm-incidencias y 43 adm-incidencia). La cola de las incidencias que un negocio escaló
   o el sistema marcó solo, de todas las ciudades del equipo (el selector del encabezado las limita), por plazo, con cursor; en escritorio la lista y el detalle al lado, en teléfono
   el detalle a pantalla completa. El detalle: estado, de dónde viene, su línea de tiempo (con la nota interna: solo el equipo), los escaneos del boleto, escribir al negocio y
   resolver con motivo (resuelta es final). El servidor decide: cada acción pasa por acciones-puerta-adm.ts → lib/puerta-flujo.ts. */
import { conRedAdm } from "@/lib/con-red";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type ComponentType } from "react";
import { useAhora } from "@/lib/ahora";
import type { ResumenInc } from "@/lib/puerta-admin";
import { INCIDENCIAS, INCIDENCIAS_AUTO, puertaNombre, RESULTADO, type Bi } from "@/lib/puerta-comun";
import type { FilaCola, incidenciaAdmin } from "@/lib/puerta-flujo";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { puertaIncEstado, puertaIncNota } from "./acciones-puerta-adm";
import { useE2 } from "./idioma-admin";
import { pestanasPuerta } from "./puerta-pestanas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"QueueCard" | "KpiRow" | "Pager", ComponentType<any>>;
type E2F = (es: string, en: string) => string;
type Detalle = NonNullable<Awaited<ReturnType<typeof incidenciaAdmin>>>;

/* Cómo se llaman los estados y los tipos (el servidor manda las claves; las palabras salen aquí, en los dos idiomas). */
export const ESTADOS = ["nueva", "en_revision", "esperando_negocio", "resuelta"] as const;
export const estadoTxt = (E2: E2F, k: string | null | undefined) => k === "nueva" ? E2("Nueva", "New") : k === "en_revision" ? E2("En revisión", "In review") : k === "esperando_negocio" ? E2("Esperando al negocio", "Waiting on the business") : k === "resuelta" ? E2("Resuelta", "Resolved") : "—";
export function tipoInc(E2: E2F, kind: string, en: boolean): { t: string; icon: string } {
  const A1 = (INCIDENCIAS_AUTO as Record<string, { l: Bi; icon: string }>)[kind], I = INCIDENCIAS.find((o) => o.k === kind);
  if (kind === "serie") return { t: E2("Intentos en serie con el mismo código", "Repeated tries with the same code"), icon: "ticket" };
  if (kind === "duplicado") return { t: E2("Boleto duplicado", "Duplicate ticket"), icon: A1?.icon ?? "ticket" };
  if (kind === "sin_valor") return { t: E2("Entró con un boleto que ya no valía", "Got in with a ticket that no longer counted"), icon: A1?.icon ?? "ban" };
  return { t: I ? (en ? I.l.en : I.l.es) : kind, icon: I?.icon ?? "info" };
}
const txtBi = (b: Bi | null | undefined, en: boolean) => (b ? (en ? b.en || b.es : b.es) : "");
const quien = (E2: E2F, r: string) => r === "portero" ? E2("Un portero", "Door staff") : r === "negocio" ? E2("El negocio", "The business") : r === "admin" ? E2("El equipo de To’Latino", "The To’Latino team") : E2("El sistema", "The system");

/* El plazo en palabras (venció hace…, vence en…) con el mismo «ahora» en el servidor y en la hidratación. */
function plazo(E2: E2F, iso: string, ahora: number, resuelta: boolean): { estado: "ok" | "soon" | "late" | "done"; txt: string } {
  if (resuelta) return { estado: "done", txt: E2("RESUELTA", "RESOLVED") };
  const ms = new Date(iso).getTime() - ahora, h = Math.abs(ms) / 3_600_000;
  const t = h < 1 ? E2(`${Math.max(1, Math.round(h * 60))} MIN`, `${Math.max(1, Math.round(h * 60))} MIN`) : h < 48 ? `${Math.round(h)} H` : E2(`${Math.round(h / 24)} DÍAS`, `${Math.round(h / 24)} DAYS`);
  return ms < 0 ? { estado: "late", txt: E2(`VENCIDO ${t}`, `OVERDUE ${t}`) } : { estado: h <= 4 ? "soon" : "ok", txt: E2(`VENCE EN ${t}`, `DUE IN ${t}`) };
}

export function PuertaIncidencias({ filas, siguiente, estado, tipo, res, detalle, equipo, yo, puede, id, hayDetalle }: {
  filas: FilaCola[]; siguiente: string | null; estado: string | null; tipo: string | null; res: ResumenInc; detalle: Detalle | null; equipo: { id: string; nombre: string }[]; yo: string;
  puede: { aprobar: boolean }; id: string | null; hayDetalle: boolean;
}) {
  const { E2 } = useE2(), en = E2("", "x") === "x", router = useRouter(), path = usePathname(), sp = useSearchParams(), w = useAncho(), desk = w >= 1024, lado = w >= 1200, ahora = useAhora();
  const [toast, setToast] = useToast(), [pend, start] = useTransition();
  const [conf, setConf] = useState<Confirmar | null>(null), [nota, setNota] = useState(""), [msg, setMsg] = useState<string | null>(null);
  const ir = (p: Record<string, string | null>) => { const u = new URLSearchParams(sp.toString()); for (const [k, v] of Object.entries(p)) { if (v) u.set(k, v); else u.delete(k); } if (!("antes" in p)) u.delete("antes"); router.push(`${path}${u.size ? `?${u}` : ""}`); };
  const run = (f: () => ReturnType<typeof puertaIncEstado>, despues?: () => void) => start(async () => { const r = await conRedAdm(f, E2("", "x") === "x"); setToast(r.mensaje ?? ""); if (r.ok) { despues?.(); refrescar(router); } });

  const cab: Bloque[] = [
    { type: "head", eye: E2("CONTENIDO Y OFERTA · EVENTOS Y BOLETOS", "CONTENT AND OFFER · EVENTS AND TICKETS"), t: E2("Incidencias de puerta", "Door incidents"),
      s: E2("Lo que un negocio escaló o el sistema marcó solo, en todas las ciudades. Plazo: 24 h; seguridad, 4 h.", "What a business escalated or the system flagged, across all cities. Deadline: 24 h; security, 4 h."), h1: desk ? 26 : 22 },
    pestanasPuerta(E2, "inc", (h) => router.push(h), res.abiertas)];
  const horas = (iso: string | null) => (iso ? Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 3_600_000)) : 0);
  const kpis = <A.KpiRow columns={desk ? undefined : "repeat(2,minmax(0,1fr))"} items={[
    { label: E2("ABIERTAS", "OPEN"), value: String(res.abiertas), sub: E2(`en ${res.ciudades} ${res.ciudades === 1 ? "ciudad" : "ciudades"}`, `in ${res.ciudades} ${res.ciudades === 1 ? "city" : "cities"}`), dark: true },
    { label: E2("VENCIDAS", "OVERDUE"), value: String(res.vencidas), sub: res.vencidas ? E2(`la más urgente: ${res.vencidaEn ?? "—"}`, `most urgent: ${res.vencidaEn ?? "—"}`) : E2("ninguna", "none"), subColor: res.vencidas ? "var(--tl-danger)" : undefined },
    { label: E2("SIN TOMAR", "UNASSIGNED"), value: String(res.sinTomar), sub: res.masVieja ? E2(`la más vieja: ${horas(res.masVieja)} h`, `oldest: ${horas(res.masVieja)} h`) : "—" },
    { label: E2("RESUELTAS · 7 DÍAS", "RESOLVED · 7 DAYS"), value: String(res.resueltas7), sub: res.mediana7h != null ? E2(`mediana ${res.mediana7h < 1 ? `${Math.max(1, Math.round(res.mediana7h * 60))} min` : `${Math.round(res.mediana7h)} h`}`, `median ${res.mediana7h < 1 ? `${Math.max(1, Math.round(res.mediana7h * 60))} min` : `${Math.round(res.mediana7h)} h`}`) : "—" }]} />;
  const filtros: Bloque = { type: "chips", items: ([[null, E2(`Abiertas · ${res.abiertas}`, `Open · ${res.abiertas}`)], ["nueva", E2(`Nuevas · ${res.nuevas}`, `New · ${res.nuevas}`)], ["en_revision", E2(`En revisión · ${res.enRevision}`, `In review · ${res.enRevision}`)],
    ["esperando_negocio", E2(`Esperando al negocio · ${res.esperando}`, `Waiting on the business · ${res.esperando}`)], ["resuelta", E2(`Resueltas · ${res.resueltas7}`, `Resolved · ${res.resueltas7}`)]] as [string | null, string][]).map(([k, l]) => ({ l, v: estado === k ? "selected" : "filter", onClick: () => ir({ estado: k, id: null }) })) };
  const tipos: Bloque = { type: "chips", k: E2("TIPO", "KIND"), items: ([[null, E2("Todas", "All")], ["seguridad", E2("Seguridad", "Security")], ["duplicado", E2("Duplicado o reventa", "Duplicate or resale")], ["sin_conexion", E2("Sin conexión", "Offline")],
    ["devolucion", E2("Devolución", "Refund")], ["edad", E2("Edad", "Age")]] as [string | null, string][]).map(([k, l]) => ({ l, v: tipo === k ? "selected" : "filter", onClick: () => ir({ tipo: k, id: null }) })) };

  const ancho = !(lado && id);
  const tarjetas = filas.map((x) => {
    const T = tipoInc(E2, x.kind, en), p = plazo(E2, x.vence, ahora, x.estado === "resuelta");
    return <A.QueueCard key={x.id} icon={T.icon} state={p.estado} title={x.titulo ? `${T.t} · ${x.titulo}` : T.t} sub={`PI-${x.id} · ${x.negocio} · ${x.ciudad} · ${txtBi(x.evento, en)}`} meta={estadoTxt(E2, x.estado).toUpperCase()} priority={x.prioridad === "alta" ? E2("ALTA", "HIGH") : undefined}
      who={x.origen === "sistema" ? E2("Lo marcó el sistema", "Flagged by the system") : E2("Escaló el negocio", "Escalated by the business")} sla={p.txt} assignee={x.dueno ? { name: x.dueno } : undefined}
      wide={ancho && desk} columns={ancho && desk ? "40px minmax(0,1.6fr) minmax(0,1fr) auto" : "40px minmax(0,1fr) auto"} active={x.id === id} onClick={() => ir({ id: x.id })} />;
  });
  const lista = filas.length
    ? <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>{tarjetas}
        {(sp.get("antes") || siguiente) ? <A.Pager label={E2(`${filas.length} en esta página`, `${filas.length} on this page`)} hasPrev={!!sp.get("antes")} hasNext={!!siguiente} onPrev={() => router.back()} onNext={() => siguiente && ir({ antes: siguiente })} /> : null}</div>
    : <PanelBloques bloques={[{ type: "empty", icon: "check", t: estado === "resuelta" ? E2("Todavía no hay resueltas", "Nothing resolved yet") : E2("No hay incidencias abiertas", "No open incidents"), s: E2("Aquí salen las que un negocio escala a To’Latino y las que la puerta marca sola.", "Incidents a business escalates to To’Latino and the ones the door flags by itself show up here.") }]} />;

  /* ── El detalle ── */
  const cuerpo = (volver: boolean) => {
    if (!detalle) return <PanelBloques bloques={[{ type: "head", onBack: volver ? () => ir({ id: null }) : undefined, eye: `PI-${id}`, t: E2("Esa incidencia no está en tus ciudades", "That incident is not in your cities") }, { type: "empty", icon: "lock", t: E2("No la encontramos", "We could not find it"), s: E2("Puede que sea de una ciudad que no ves ahora o que ya no esté escalada.", "It may belong to a city you are not viewing now, or it may no longer be escalated.") }]} />;
    const T = tipoInc(E2, detalle.kind, en), final = detalle.estado === "resuelta" || detalle.deSuNegocio, mia = detalle.duenoId === yo, h = detalle.linea;
    const abrirEstado = (e: "en_revision" | "esperando_negocio" | "resuelta") => setConf({
      titulo: e === "resuelta" ? E2("¿Cómo se resolvió?", "How was it resolved?") : e === "en_revision" ? E2("¿Por qué pasa a revisión?", "Why does it go into review?") : E2("¿Qué le pides al negocio?", "What are you asking the business?"),
      sub: e === "resuelta" ? E2("Resuelta es final: no se reabre. El motivo queda en la auditoría y lo ve el negocio.", "Resolved is final: it does not reopen. The reason stays in the audit log and the business sees it.") : E2("El motivo queda en la auditoría con tu nombre.", "The reason stays in the audit log under your name."),
      cta: e === "resuelta" ? E2("Resolver", "Resolve") : E2("Cambiar estado", "Change status"),
      plantillas: e === "resuelta" ? [E2("Se habló con el negocio y quedó aclarado", "We talked with the business and it is clear"), E2("Los escaneos prueban lo que pasó", "The scans show what happened"), E2("No hay nada más que hacer", "Nothing more to do")] : e === "esperando_negocio" ? [E2("Pedimos el video o más detalle", "We asked for the video or more detail")] : [E2("La reviso ahora", "I am reviewing it now")],
      nota: e === "resuelta" ? "persona" : "interna",
      hacer: (m) => puertaIncEstado(detalle.id, e, null, m) });
    const B: Bloque[] = [
      { type: "head", onBack: volver ? () => ir({ id: null }) : undefined, eye: `PI-${detalle.id} · ${T.t.toUpperCase()} · ${detalle.ciudad.toUpperCase()}${detalle.prioridad === "alta" ? E2(" · PRIORIDAD ALTA", " · HIGH PRIORITY") : ""}`, t: detalle.nota ? detalle.nota : T.t, h1: 20 },
      { type: "chips", k: E2("ESTADO", "STATUS"), items: ESTADOS.map((k) => ({ l: estadoTxt(E2, k), v: detalle.estado === k ? "selected" : "filter",
        onClick: () => { if (final || !puede.aprobar || k === "nueva" || detalle.estado === k) return; abrirEstado(k); } })) },
      { type: "kv", cols: 2, items: [
        { k: E2("EVENTO", "EVENT"), v: txtBi(detalle.evento, en) }, { k: E2("NEGOCIO", "BUSINESS"), v: detalle.negocio },
        { k: E2("PUERTA Y PORTERO", "DOOR AND STAFF"), v: [detalle.puerta && puertaNombre(detalle.puerta, !en), detalle.portero].filter(Boolean).join(" · ") || "—" }, { k: E2("PLAZO", "DEADLINE"), v: plazo(E2, detalle.venceIso, ahora, final).txt },
        { k: E2("LA ESCALÓ", "ESCALATED BY"), v: detalle.origen === "sistema" ? E2("El sistema", "The system") : detalle.escalo ?? E2("El negocio", "The business") }, { k: E2("LA TIENE", "ASSIGNED TO"), v: detalle.dueno ?? E2("Nadie todavía", "No one yet") }] },
      { type: "timeline", k: E2("LO QUE PASÓ", "WHAT HAPPENED"), items: [
        ...h.map((x, i) => {
          const q = quien(E2, x.quien);
          const t = x.kind === "creada" ? E2(`${q} la abrió`, `${q} opened it`) : x.kind === "escalada" ? (x.quien === "sistema" ? E2("El sistema la escaló a To’Latino", "The system escalated it to To’Latino") : E2("El negocio la escaló a To’Latino", "The business escalated it to To’Latino"))
            : x.kind === "estado" ? E2(`Estado: ${estadoTxt(E2, x.de)} → ${estadoTxt(E2, x.a)}`, `Status: ${estadoTxt(E2, x.de)} → ${estadoTxt(E2, x.a)}`) : x.kind === "dueno" ? E2("Cambió quién la tiene", "Changed who has it")
            : x.kind === "nota_interna" ? E2("Nota interna · solo el equipo", "Internal note · team only") : x.kind === "mensaje_negocio" ? E2("El equipo escribió al negocio", "The team wrote to the business") : x.kind === "respuesta_negocio" ? E2("El negocio respondió", "The business replied") : E2("El negocio la cerró", "The business closed it");
          return { t: `${x.hora} · ${t}`, s: x.texto ? `«${x.texto}»` : undefined, now: !final && i === h.length - 1 };
        }),
        ...(final ? [] : [{ t: E2("Decisión con motivo", "Decision with a reason"), future: true }])] },
      { type: "rows", k: E2("BOLETOS Y ESCANEOS RELACIONADOS", "RELATED TICKETS AND SCANS"), items: [
        ...detalle.escaneos.map((x, i): Fila => ({ key: `e${i}`, icon: RESULTADO[x.res].tono === "bad" ? "warning" : "check", ibg: RESULTADO[x.res].tono === "bad" ? "rgba(192,57,43,.1)" : "rgba(0,229,196,.18)", ifg: RESULTADO[x.res].tono === "bad" ? "var(--tl-danger)" : "var(--tl-open-text)",
          t: `${en ? RESULTADO[x.res].t.en : RESULTADO[x.res].t.es}${detalle.code4 ? ` · TL-···-${detalle.code4}` : ""}`, s: `${E2("Puerta", "Door")} ${puertaNombre(x.puerta, !en)}${x.offline ? E2(" · sin conexión", " · offline") : ""}${x.primero ? E2(" · primera entrada", " · first entry") : ""}`, m: x.hora, compact: true, chev: false })),
        { key: "aud", icon: "clock", t: E2("Auditoría de esta fecha", "Audit of this date"), s: E2("Sesiones de portero, escaneos con hora del servidor y lo que hizo el negocio.", "Door sessions, scans with server time and what the business did."), compact: true, chev: true, onClick: () => router.push(`/admin/eventos/puerta/auditoria?fecha=${detalle.fecha}`) }] }];
    if (detalle.deSuNegocio && detalle.estado !== "resuelta") B.push({ type: "note", tone: "warn", icon: "lock", t: E2("Esta incidencia es de un negocio tuyo (eres su dueño o de su equipo): la decide otra persona del equipo.", "This incident is about a business of yours (you own it or are on its team): another team member decides it.") });
    else if (final) B.push({ type: "note", tone: "ink", icon: "lock", t: E2(`Resuelta${detalle.resolucion ? `: «${detalle.resolucion}»` : ""}. Es final: no cambia más y queda en la auditoría.`, `Resolved${detalle.resolucion ? `: “${detalle.resolucion}”` : ""}. It is final: it does not change anymore and stays in the audit log.`) });
    else if (puede.aprobar) {
      if (msg !== null) B.push({ type: "field", k: E2("MENSAJE AL NEGOCIO · LO VE EL NEGOCIO", "MESSAGE TO THE BUSINESS · THE BUSINESS SEES IT"), val: msg, area: true, rows: 3, max: 1000, count: `${msg.length}/1000`, onChange: setMsg },
        { type: "acts", items: [{ l: pend ? E2("Enviando…", "Sending…") : E2("Enviar al negocio", "Send to the business"), v: "primary", icon: "chat", off: pend || msg.trim().length < 2, onClick: () => run(() => puertaIncNota(detalle.id, "mensaje_negocio", msg), () => setMsg(null)) }, { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => setMsg(null) }] });
      else {
        B.push({ type: "field", k: E2("NOTA INTERNA · SOLO EL EQUIPO", "INTERNAL NOTE · TEAM ONLY"), val: nota, area: true, rows: 2, max: 500, count: `${nota.length}/500`, onChange: setNota });
        B.push({ type: "acts", items: [
          { l: E2("Resolver con motivo", "Resolve with a reason"), v: "primary", icon: "check", onClick: () => abrirEstado("resuelta") },
          { l: E2("Escribir al negocio", "Message the business"), v: "secondary", icon: "chat", onClick: () => setMsg("") },
          ...(nota.trim().length >= 2 ? [{ l: E2("Guardar nota", "Save note"), v: "secondary", icon: "lock", off: pend, onClick: () => run(() => puertaIncNota(detalle.id, "nota_interna", nota), () => setNota("")) }] : []),
          ...(mia ? [] : [{ l: E2("Tomarla", "Take it"), v: "secondary", onClick: () => run(() => puertaIncEstado(detalle.id, detalle.estado === "nueva" ? "en_revision" : null, yo, E2("La tomó para revisarla", "Took it to review it"))) }]),
          { l: E2("Pasar a otra persona", "Hand to someone else"), v: "secondary", onClick: () => setConf({ titulo: E2("¿A quién se la pasas?", "Who are you handing it to?"), sub: E2("Queda en la auditoría con tu nombre y el de quien la recibe.", "It stays in the audit log with your name and the name of the person who gets it."),
            elegir: { label: E2("PERSONA DEL EQUIPO", "TEAM MEMBER"), items: equipo.filter((e) => e.id !== detalle.duenoId).map((e) => ({ k: e.id, l: e.nombre })) }, plantillas: [E2("Es de su ciudad", "It is in their city"), E2("Tiene más contexto", "They have more context")], cta: E2("Pasarla", "Hand it over"),
            nota: "interna",
            hacer: (m, el) => puertaIncEstado(detalle.id, null, el, m) }) }] });
      }
      B.push({ type: "note", tone: "ink", icon: "lock", t: E2("Cada cambio de estado pide motivo y queda en la auditoría. El negocio ve el estado y lo que le escribes; nunca la nota interna.", "Every status change asks for a reason and is audited. The business sees the status and what you write to it; never the internal note.") });
    } else B.push({ type: "note", tone: "warn", icon: "lock", t: E2("Tu rol solo puede ver las incidencias.", "Your role can only view incidents.") });
    return <PanelBloques bloques={B} />;
  };

  const panelDetalle = (volver: boolean) => (hayDetalle ? cuerpo(volver) : null);
  const fuera = conf ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 560 }}>
      <ConfirmarMotivo desk={desk} c={conf} onBack={() => setConf(null)} onDone={(r) => { setConf(null); setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It stays in the audit log.")); refrescar(router); }} />
    </div>) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
      {fuera ?? (
        id && !lado ? panelDetalle(true) : (<>
          <PanelBloques bloques={cab} h1={desk ? 26 : 22} />
          {kpis}
          <PanelBloques bloques={[filtros, tipos]} />
          {lado && id
            ? <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 440px", gap: 20, alignItems: "start" }}>
                {lista}
                <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: 18, borderRadius: 20, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", minWidth: 0 }}>{panelDetalle(false)}</div>
              </div>
            : lista}
        </>))}
      <Toast t={toast} desk={desk} />
    </div>
  );
}
