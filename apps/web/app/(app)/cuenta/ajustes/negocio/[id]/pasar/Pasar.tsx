"use client";
/* CTA-2 · USR-PASAR · Pasar un negocio a otra persona (como el traspaso de Google Business Profile y Shopify: lo pide el dueño confirmando que es él, la otra
   persona acepta desde su enlace y cada una ve el estado). Compuesta con los bloques de Mi cuenta. El servidor decide todo (lib/traspaso.ts); aquí un teléfono
   solo se ve por sus 4 últimos hasta que lo aceptan, y nunca se dice si tiene cuenta. */
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fechaEn } from "@/lib/zona";
import type { EstadoTr, TraspasoDueno, TraspasoTerminado } from "@/lib/traspaso";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../../../../Marco";
import { traspasoCancelar, traspasoCodigo, traspasoPedir } from "../../acciones";

type Bi = { es: string; en: string };
export type Miembro = { id: string; nombre: string; rol: { es?: string; en?: string } | null };
const OTRA = "otra";

/* 30 dic (MF) · Lo que recibe la vista de la app nueva (limpio/Vista.tsx): en cuál de los cinco estados está y los manejadores de aquí, ya hechos. Solo pinta. */
export type PropsPasar = { es: boolean; yo: Yo; tel: string; pruebas: boolean; equipo: Miembro[]; e: { negocio: { id: string; nombre: string }; t: TraspasoDueno | null; freno: Bi | null; terminado: TraspasoTerminado | null } | null; error: Bi | null };
export type CtxPasar = { es: boolean; nombre: string; aviso: string | null; cuando: (iso: string) => string; ajustes: () => void; v:
  | { k: "no"; porque: string } | { k: "terminado"; x: TraspasoTerminado } | { k: "curso"; t: TraspasoDueno; busy: boolean; cancelar: () => void } | { k: "freno"; t: TraspasoDueno | null; porque: string }
  | { k: "form"; t: TraspasoDueno | null; equipo: Miembro[]; quien: string; setQuien: (id: string) => void; num: string; setNum: (v: string) => void; listo: boolean; busy: boolean; pedirCodigo: () => void; enviado: boolean; cambiar: () => void;
    para: string; tel: string; prueba: string | null; code: string; setCode: (v: string) => void; err: string; mandar: () => void } };
export function Pasar({ es, yo, tel, pruebas, equipo, e, error, Vista }: PropsPasar & { Vista?: ComponentType<CtxPasar> }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), ui = useCuentaUi();
  const [quien, setQuien] = useState(equipo.length ? "" : OTRA), [num, setNum] = useState(""), [code, setCode] = useState(""), [err, setErr] = useState(""), [enviado, setEnviado] = useState(false), [prueba, setPrueba] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const titulo = E2("Pasar mi negocio", "Hand over my business"), red = E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.");
  const cuando = (iso: string) => fechaEn(iso, es, yo.tz, { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  const marco = (s: string, B: Bloque[]) => <Marco es={es} code="USR-AJUSTES" back="/cuenta/ajustes" t={titulo} s={s} blocks={B} yo={yo} ui={ui} />;
  const pinta = (v: CtxPasar["v"]) => (Vista ? <Vista es={es} nombre={e?.negocio.nombre ?? ""} aviso={ui.aviso} cuando={cuando} ajustes={() => router.push("/cuenta/ajustes")} v={v} /> : null);
  if (Vista && !e) return pinta({ k: "no", porque: error ? (es ? error.es : error.en) : "" });
  if (!e) return marco(E2("TU NEGOCIO", "YOUR BUSINESS"), [{ type: "empty", ic: "store", t: E2("No se puede abrir", "It can’t be opened"), s: error ? (es ? error.es : error.en) : "", cta: E2("Ir a Ajustes", "Go to Settings"), onCta: () => router.push("/cuenta/ajustes") }]);
  const { negocio, t, freno } = e, s = negocio.nombre.toUpperCase();

  // Ya es de la otra persona: quien lo dio ve a quién y cuándo, y nada más del negocio.
  if (Vista && e.terminado) return pinta({ k: "terminado", x: e.terminado });
  if (e.terminado) return marco(s, [
    { type: "note", tone: "ok", ic: "check", t: E2("Ya no es tuyo", "It is no longer yours"), s: E2("El equipo de To'Latino aprobó el traspaso. Saliste de su panel y tu tarjeta ya no paga su plan.", "The To'Latino team approved the handover. You left its dashboard and your card no longer pays for its plan.") },
    { type: "kv", kw: "124px", rows: [{ k: E2("NUEVO DUEÑO", "NEW OWNER"), v: e.terminado.a }, { k: E2("SE APROBÓ", "APPROVED"), v: cuando(e.terminado.fecha) }] },
    { type: "acts", cols: "minmax(0,280px)", btns: [[E2("Ir a Ajustes", "Go to Settings"), "secondary", "arrow", () => router.push("/cuenta/ajustes")]] },
  ]);

  if (t?.puedeCancelar) {
    const acepto = t.estado === "accepted";
    const cancelar = async () => {
      setBusy(true); const r = await traspasoCancelar(negocio.id).catch(() => null); setBusy(false);
      ui.toast(r?.ok ? E2("Traspaso cancelado. El negocio sigue siendo tuyo.", "Handover canceled. The business is still yours.") : r ? (es ? r.mensaje.es : r.mensaje.en) : red);
      if (r) refrescar(router);
    };
    if (Vista) return pinta({ k: "curso", t, busy, cancelar: () => void cancelar() });
    return marco(s, [
      { type: "note", tone: acepto ? "ok" : "info", ic: acepto ? "check" : "clock", t: acepto ? E2("Ya lo aceptaron", "They accepted it") : E2("Esperando que lo acepten", "Waiting for them to accept"),
        s: acepto ? E2("Falta que el equipo de To'Latino lo revise: espera 72 horas desde el aviso que te mandamos. Hasta que se apruebe, el negocio sigue siendo tuyo.", "The To'Latino team still has to review it: they wait 72 hours from the notice we sent you. Until it is approved, the business is still yours.")
          : E2("Mandamos un enlace por SMS. Solo se abre entrando con ese teléfono.", "We sent a link by text. It only opens when signing in with that phone.") },
      { type: "kv", kw: "124px", rows: [
        { k: E2("PARA", "TO"), v: acepto && t.quien ? t.quien : E2(`Teléfono que termina en ${t.l4 ?? "····"}`, `Phone ending in ${t.l4 ?? "····"}`) },
        { k: E2("LO PEDISTE", "YOU ASKED"), v: cuando(t.pedido) },
        ...(acepto ? [...(t.acepto ? [{ k: E2("LO ACEPTÓ", "ACCEPTED"), v: cuando(t.acepto) }] : []), { k: E2("SE APRUEBA", "APPROVAL"), v: t.desde ? E2(`Desde el ${cuando(t.desde)}`, `From ${cuando(t.desde)}`) : E2("Cuando te llegue nuestro aviso", "Once our notice reaches you") }]
          : [{ k: E2("VENCE", "EXPIRES"), v: cuando(t.vence) }]),
      ] },
      { type: "acts", cols: "minmax(0,280px)", btns: [[E2("Cancelar el traspaso", "Cancel the handover"), "danger", "close", () => ui.setHoja({ title: E2("¿Cancelar el traspaso?", "Cancel the handover?"), sub: E2("El enlace deja de servir. Si cambias de idea, tienes que pedirlo otra vez.", "The link stops working. If you change your mind, you have to ask again."), yes: E2("Cancelar el traspaso", "Cancel the handover"), onYes: () => void cancelar() }), busy]] },
    ]);
  }

  const B: Bloque[] = [];
  const FIN: Partial<Record<EstadoTr, string>> = { declined: E2("No lo aceptaron", "It was declined"), canceled: E2("Se canceló", "It was canceled"), expired: E2("Venció sin respuesta", "It expired with no answer"), rejected: E2("El equipo de To'Latino no lo aprobó", "The To'Latino team did not approve it") };
  if (t && FIN[t.estado]) B.push({ type: "rows", rows: [{ ic: "clock", ibg: "rgba(11,14,18,.05)", ifg: "rgba(11,14,18,.6)", t: E2("Tu último traspaso", "Your last handover"), x: `${FIN[t.estado]} · ${cuando(t.termino ?? t.vence)}` }] });
  if (Vista && freno) return pinta({ k: "freno", t, porque: es ? freno.es : freno.en });
  if (freno) { B.push({ type: "note", tone: "warn", ic: "lock", t: E2("Ahora no se puede pasar", "It can’t be handed over now"), s: es ? freno.es : freno.en }); return marco(s, B); }

  const digitos = num.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""), listo = quien === OTRA ? digitos.length === 10 : !!quien;
  const pedirCodigo = async () => {
    if (!listo || busy) return;
    setBusy(true); const r = await traspasoCodigo(negocio.id).catch(() => null); setBusy(false);
    if (r?.ok) { setEnviado(true); setCode(""); setErr(""); setPrueba(r.codigoPrueba ?? null); return; }
    ui.toast(r ? (es ? r.mensaje.es : r.mensaje.en) : red);
  };
  const mandar = async () => {
    if (!/^\d{6}$/.test(code) || busy) return;
    setBusy(true); const r = await traspasoPedir(negocio.id, quien === OTRA ? { telefono: digitos } : { miembro: quien }, code).catch(() => null); setBusy(false);
    if (r?.ok) { setEnviado(false); setNum(""); ui.toast(E2("Pedido enviado.", "Request sent.")); refrescar(router); return; }
    setErr(r ? (es ? r.mensaje.es : r.mensaje.en) : red); setCode("");
  };
  if (Vista) return pinta({ k: "form", t, equipo, quien, setQuien, num, setNum: (v) => setNum(v.replace(/[^\d()+\- ]/g, "")), listo, busy, pedirCodigo: () => void pedirCodigo(), enviado, cambiar: () => { setEnviado(false); setErr(""); },
    para: quien === OTRA ? digitos.replace(/^(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3") : equipo.find((m) => m.id === quien)?.nombre ?? "", tel: tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1 ($1) $2-$3"),
    prueba: pruebas ? prueba : null, code, setCode: (v) => { setCode(v.replace(/\D/g, "").slice(0, 6)); setErr(""); }, err, mandar: () => void mandar() });
  if (!enviado) {
    B.push({ type: "note", tone: "info", ic: "shield", t: E2("Cómo funciona", "How it works"), s: E2("La otra persona lo acepta con su teléfono y el equipo de To'Latino lo aprueba. Hasta entonces el negocio sigue siendo tuyo. Después sales de su panel y tu tarjeta deja de pagar.", "The other person accepts it with their phone and the To'Latino team approves it. Until then the business is still yours. After that you leave its dashboard and your card stops paying.") });
    B.push({ type: "note", tone: "info", ic: "users", t: E2("Qué verá el nuevo dueño", "What the new owner will see"), s: E2("Ve los pedidos y citas que siguen abiertos. Lo terminado antes se queda contigo, salvo un trabajo con garantía vigente. No verá lo que cobraste ni lo que llegó a tu banco. Antes de entregarlo puedes bajar tu archivo en Panel › Más › Exportar los datos del negocio.", "They see the orders and bookings that are still open. What was finished before stays with you, except a job with a warranty in force. They won’t see what you were paid or what went to your bank. Before you hand it over, you can download your file in Dashboard › More › Export business data.") });
    B.push({ type: "sec", t: E2("¿A quién se lo pasas?", "Who are you handing it to?"), fs: "14px" });
    if (equipo.length) B.push({ type: "rows", rows: [
      ...equipo.map((m) => ({ key: m.id, ph: null, ini: m.nombre.slice(0, 1).toUpperCase(), t: m.nombre, s: ((es ? m.rol?.es : m.rol?.en || m.rol?.es) || E2("De tu equipo", "On your team")).toUpperCase(), tag: quien === m.id ? [E2("ELEGIDA", "CHOSEN"), "signal"] as [string, string] : null, on: () => setQuien(m.id) })),
      { key: OTRA, ic: "phone", t: E2("Otra persona", "Someone else"), s: E2("CON SU TELÉFONO", "WITH THEIR PHONE"), tag: quien === OTRA ? [E2("ELEGIDA", "CHOSEN"), "signal"] as [string, string] : null, on: () => setQuien(OTRA) },
    ] });
    if (quien === OTRA) B.push({ type: "form", fields: [{ k: E2("SU TELÉFONO", "THEIR PHONE"), v: num, onV: (v) => setNum(v.replace(/[^\d()+\- ]/g, "")), ph: "(570) 555-0100", im: "numeric", type: "tel", max: 18, h: E2("De EE. UU., 10 números. Le llega un SMS con un enlace que vence en 7 días.", "US number, 10 digits. They get a text with a link that expires in 7 days.") }] });
    B.push({ type: "acts", cols: "minmax(0,280px)", btns: [[E2("Mandarme el código", "Text me the code"), "primary", "chat", () => void pedirCodigo(), !listo || busy]] });
    return marco(s, B);
  }
  const telL = tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1 ($1) $2-$3"), para = quien === OTRA ? digitos.replace(/^(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3") : equipo.find((m) => m.id === quien)?.nombre ?? "";
  B.push({ type: "kv", kw: "96px", rows: [{ k: E2("PARA", "TO"), v: para, l: E2("Cambiar", "Change"), on: () => { setEnviado(false); setErr(""); } }] });
  if (pruebas && prueba) B.push({ type: "note", tone: "warn", ic: "info", s: E2(`Sandbox: el código es ${prueba} (en producción llega por SMS).`, `Sandbox: the code is ${prueba} (in production it arrives by text).`) });
  B.push({ type: "form", fields: [{ k: E2("CÓDIGO QUE TE MANDAMOS POR SMS", "CODE WE TEXTED YOU"), v: code, onV: (v) => { setCode(v.replace(/\D/g, "").slice(0, 6)); setErr(""); }, ph: "482913", im: "numeric", max: 6, err, h: `${E2("Lo mandamos al ", "Sent to ")}${telL}` }] });
  B.push({ type: "acts", cols: "repeat(2,minmax(0,200px))", btns: [[E2("Pasar el negocio", "Hand over the business"), "primary", "check", () => void mandar(), !/^\d{6}$/.test(code) || busy], [E2("Mandar otro código", "Send another code"), "secondary", "chat", () => void pedirCodigo(), busy]] });
  return marco(s, B);
}
