"use client";
/* USR-BORRAR (diseño «To'Latino Mi cuenta» · delV): 3 pasos. Por qué te vas (opcional; «muchos avisos» lleva a Avisos),
   qué pasa con tu cuenta, y el código que te mandamos a tu teléfono (9t: o tu llave de acceso —Face ID / huella— si la cuenta tiene una y
   este dispositivo puede usarla; el código sigue ahí). Queda programado a 30 días: entrar o «Cancelar el borrado» lo quita. Si ya está
   programado, se ve la fecha, cancelar y lo mismo del paso 2 que depende de la persona. CTA-2 · Lo que depende de la persona (sus negocios, lo que
   tiene en curso y lo que escribió) lo calcula el servidor (lib/borrar-resumen.ts) y cada fila sale solo si hay algo. */
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { firmarConLlave, llaveDisponible } from "@/lib/nativo/llave";
import { metodoLlave } from "@/app/entrar/HojaLlave";
import type { AntesDeBorrar, NegocioQueQueda } from "@/lib/borrar-resumen";
import { borrarCancelar, borrarCodigo, borrarConfirmar, borrarConLlave, borrarRetoLlave } from "../../acciones-perfil";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../../Marco";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useLimpio, useRotulo } from "../../limpio/Interruptor";

type Resumen = Omit<AntesDeBorrar, "negocios"> & { negocios: (NegocioQueQueda & { traspaso: "offered" | "accepted" | null })[] };
const GRIS = { ibg: "rgba(11,14,18,.05)", ifg: "rgba(11,14,18,.6)" };

export function Borrar({ d, tel, es, yo, pruebas, llave = false, r: R }: { r: Resumen; d: { d: string | null; admin: boolean }; tel: string; es: boolean; yo: Yo; pruebas: boolean; llave?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio();
  const router = useRouter(), ui = useCuentaUi(), ir = (h: string) => router.push(h);
  const [step, setStep] = useState(1), [why, setWhy] = useState(""), [code, setCode] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [prueba, setPrueba] = useState<string | null>(null);
  const dia = (iso: string) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: yo.tz, day: "numeric", month: "long" }).format(new Date(iso));
  // 9t · La llave: el servidor dice si la cuenta tiene una y aquí se ofrecen (`llave`); el dispositivo, si puede usarla (`cap`). `enviado`: ya
  // pidió el código (entonces se ve el campo, como siempre).
  const [cap, setCap] = useState(false), [enviado, setEnviado] = useState(false);
  useEffect(() => { if (llave) void llaveDisponible().then((x) => setCap(x.entrar)); }, [llave]);
  const conLlave = llave && cap, m = metodoLlave(es);
  const t = E2("Borrar mi cuenta", "Delete my account"), telL = tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1 ($1) $2-$3");
  // CTA-2 · Lo suyo: sus negocios, con pasarlos a otra persona, y lo que tiene en curso.
  const tuyo = (): Bloque[] => {
    const out: Bloque[] = [];
    if (R.negocios.length) {
      out.push({ type: "sec", t: R.negocios.length === 1 ? E2("Tu negocio", "Your business") : E2("Tus negocios", "Your businesses"), fs: "14px" });
      out.push({ type: "rows", rows: R.negocios.map((n) => {
        const recibe = d.d ? E2("Ya no recibe clientes.", "It no longer takes customers.") : E2("Deja de recibir clientes desde que pides el borrado.", "It stops taking customers as soon as you ask for the deletion.");
        const queda = n.pro ? E2("Cuando tu cuenta se borre, se queda sin dueño y pierde Pro.", "When your account is deleted, it is left without an owner and loses Pro.") : E2("Cuando tu cuenta se borre, se queda sin dueño.", "When your account is deleted, it is left without an owner.");
        const vivo = n.traspaso === "offered" ? E2("Pediste pasarlo y todavía no lo aceptan. Si no se completa antes:", "You asked to hand it over and it is not accepted yet. If it isn’t completed first:")
          : n.traspaso === "accepted" ? E2("Ya aceptaron recibirlo y falta que el equipo de To'Latino lo apruebe. Si no se completa antes:", "They accepted it and the To'Latino team still has to approve it. If it isn’t completed first:") : "";
        return { key: n.id, ic: "store", ...GRIS, al: "flex-start" as const, t: n.nombre, x: [recibe, vivo, queda].filter(Boolean).join(" "),
          acts: [[n.traspaso ? E2("Ver el traspaso", "See the handover") : E2("Pasarlo a otra persona", "Hand it to someone else"), "secondary", () => ir(`/cuenta/ajustes/negocio/${n.id}/pasar`)]] };
      }) });
    }
    if (R.curso.length) {
      out.push({ type: "sec", t: E2("Lo que tienes en curso", "What you have in progress"), fs: "14px" });
      out.push({ type: "rows", rows: R.curso.map((x) => ({ key: `${x.href}:${x.numero}`, ic: "bag", ...GRIS, t: `${es ? x.l.es : x.l.en} · ${x.numero}`, s: x.negocio ? u(x.negocio) : undefined,
        tag: x.aceptado ? [E2("SIGUE", "CONTINUES"), "signal"] as [string, string] : [E2("SE CANCELA", "GETS CANCELED"), "danger"] as [string, string], ...(x.href ? { chev: true, on: () => router.push(x.href) } : {}) })) });
      if (R.cursoN > R.curso.length) out.push({ type: "more", l: E2(`Ver los otros ${R.cursoN - R.curso.length} en Mi cuenta`, `See the other ${R.cursoN - R.curso.length} in My account`), on: () => router.push("/cuenta") });
    }
    return out;
  };
  // Lo que escribió y sus monedas, con su número; sin nada, sin fila.
  const cuenta = (n: number, uno: string, varios: string) => (n ? [`${n.toLocaleString("en-US")} ${n === 1 ? uno : varios}`] : []);
  const escrito = [...cuenta(R.publicaciones, E2("publicación", "post"), E2("publicaciones", "posts")), ...cuenta(R.comentarios, E2("comentario", "comment"), E2("comentarios", "comments")), ...cuenta(R.mensajes, E2("mensaje", "message"), E2("mensajes", "messages"))];
  const suyas: Fila[] = [
    ...(escrito.length ? [{ ic: "chat", ...GRIS, t: E2("Se quita lo que escribiste", "What you wrote is removed"), x: escrito.join(" · ") }] : []),
    ...(R.monedas ? [{ ic: "hot", ...GRIS, t: R.monedas === 1 ? E2("Pierdes tu moneda", "You lose your coin") : E2(`Pierdes tus ${R.monedas.toLocaleString("en-US")} monedas`, `You lose your ${R.monedas.toLocaleString("en-US")} coins`) }] : []),
  ];
  if (d.d) {
    const B: Bloque[] = [{ type: "note", tone: "danger", ic: "clock", t: E2(`Tu cuenta se borra el ${dia(d.d)}`, `Your account will be deleted on ${dia(d.d)}`), s: d.admin ? E2("To'Latino programó el borrado. Si es un error, escríbele a Soporte.", "To'Latino scheduled the deletion. If it is a mistake, contact Support.") : E2("Hasta entonces puedes cancelarlo. Después no se puede recuperar.", "Until then you can cancel. After that it cannot be recovered.") }];
    if (!d.admin) B.push({ type: "acts", cols: "minmax(0,280px)", btns: [[E2("Cancelar el borrado", "Cancel deletion"), "primary", "check", async () => { const r = await borrarCancelar().catch(() => null); if (r?.ok) { ui.toast(E2("Listo. Tu cuenta sigue activa.", "Done. Your account stays active.")); router.push("/cuenta"); refrescar(router); } else ui.toast(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); }]] });
    B.push(...tuyo());
    if (suyas.length) B.push({ type: "sec", t: E2("Lo que se va con tu cuenta", "What goes with your account"), fs: "14px" }, { type: "rows", rows: suyas });
    return <Marco es={es} code="USR-BORRAR" back="/cuenta/ajustes" t={t} s={E2("30 DÍAS PARA ARREPENTIRTE", "30 DAYS TO CHANGE YOUR MIND")} blocks={B} yo={yo} ui={ui} />;
  }
  const pedir = async () => {
    setBusy(true); const r = await borrarCodigo().catch(() => null); setBusy(false);
    if (r?.ok) { setStep(3); setEnviado(true); setCode(""); setErr(""); setPrueba(r.codigoPrueba ?? null); return; }
    ui.toast(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection."));
  };
  const confirmar = async () => {
    if (!/^\d{6}$/.test(code) || busy) return;
    setBusy(true); const r = await borrarConfirmar(code, why).catch(() => null); setBusy(false);
    if (r?.ok) { router.push("/cuenta"); refrescar(router); return; }
    setErr(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); setCode("");
  };
  const conFirma = async () => {
    if (busy) return;
    setBusy(true);
    const a = await borrarRetoLlave().catch(() => null);
    if (!a?.ok) { setBusy(false); ui.toast(a && !a.ok ? (es ? a.msg.es : a.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); return; }
    const f = await firmarConLlave(a.opciones as Record<string, unknown>);
    if (!f.ok) { setBusy(false); if (!f.cancelado) ui.toast(E2("No pudimos usar tu llave. Usa el código por texto.", "We couldn't use your passkey. Use the text code.")); return; }
    const r = await borrarConLlave(f.respuesta, why).catch(() => null);
    setBusy(false);
    if (r?.ok) { router.push("/cuenta"); refrescar(router); return; }
    ui.toast(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection."));
  };
  const paso = (n: number, l: string) => ({ ic: step > n ? "check" : String(n) === "1" ? "help" : n === 2 ? "info" : "lock", ibg: step > n ? "rgba(0,229,196,.16)" : step === n ? undefined : "rgba(11,14,18,.05)", ifg: step > n ? "var(--tl-open-text)" : step === n ? undefined : "rgba(11,14,18,.6)", t: l, s: `${E2("PASO", "STEP")} ${n} ${E2("DE", "OF")} 3` });
  const B: Bloque[] = limpio ? (step === 1 ? [{ type: "note", s: E2("Tienes 30 días para arrepentirte. Después se borran tu perfil, tus mensajes y lo que guardaste.", "You have 30 days to change your mind. Then your profile, your messages and what you saved are deleted.") }] : []) : [{ type: "rows", rows: [paso(1, E2("Por qué te vas", "Why you are leaving")), paso(2, E2("Qué pasa con tu cuenta", "What happens to your account")), paso(3, conLlave ? E2("Confirma que eres tú", "Confirm it's you") : E2("Confirma con un código", "Confirm with a code"))] }];
  if (step === 1) {
    B.push({ type: "form", fields: [{ k: E2("¿POR QUÉ TE VAS?", "WHY ARE YOU LEAVING?"), v: why, onV: () => undefined, opt: E2("OPCIONAL", "OPTIONAL"),
      chips: ([["uso", E2("Ya no la uso", "I no longer use it")], ["avisos", E2("Muchos avisos", "Too many notifications")], ["priv", E2("Privacidad", "Privacy")], ["ciudad", E2("Me mudé", "I moved")], ["otra", E2("Otra razón", "Other reason")]] as [string, string][])
        .map(([k, l]) => ({ l, on: why === k, onClick: () => setWhy(why === k ? "" : k) })) }] });
    if (why === "avisos") B.push({ type: "note", tone: "info", ic: "bell", t: E2("Puedes bajar los avisos sin irte", "You can reduce notifications without leaving"), s: E2("Elige qué te llega y pon horas de silencio.", "Choose what you get and set quiet hours."), a: E2("Ver avisos", "See notifications"), onA: () => router.push("/cuenta/avisos") });
    if (why === "ciudad") B.push({ type: "note", tone: "info", ic: "pin", s: E2("Si te mudaste a otra ciudad abierta, puedes cambiar tu ciudad sin borrar la cuenta.", "If you moved to another open city, you can change your city without deleting the account."), a: E2("Mi ciudad", "My city"), onA: () => router.push("/cuenta/ajustes/ciudad") });
    B.push({ type: "acts", cols: "minmax(0,240px)", btns: [[E2("Seguir", "Continue"), "primary", "chevronRight", () => setStep(2)]] });
  }
  if (step === 2) {
    B.push(...tuyo());
    B.push({ type: "sec", t: E2("Lo que se va con tu cuenta", "What goes with your account"), fs: "14px" });
    B.push({ type: "rows", rows: [
      { ic: "trash", ibg: "rgba(11,14,18,.05)", ifg: "rgba(11,14,18,.6)", t: E2("Se borran tu perfil, tus direcciones y lo que guardaste", "Your profile, addresses and saved items are deleted") },
      { ic: "star", ibg: "rgba(11,14,18,.05)", ifg: "rgba(11,14,18,.6)", t: E2("Tus reseñas se borran", "Your reviews are deleted") },
      ...suyas,
      { ic: "brief", ibg: "rgba(11,14,18,.05)", ifg: "rgba(11,14,18,.6)", t: E2("Tus solicitudes de empleo se cierran", "Your job applications are closed") },
      { ic: "folder", ibg: "rgba(11,14,18,.05)", ifg: "rgba(11,14,18,.6)", t: E2("Tus pedidos y reservaciones se borran de tu cuenta", "Your orders and bookings are deleted from your account") },
    ] });
    B.push({ type: "note", tone: "warn", ic: "clock", t: E2("Tienes 30 días para arrepentirte", "You have 30 days to change your mind"), s: E2("Si entras antes, se cancela el borrado.", "If you sign in before then, the deletion is canceled.") });
    B.push({ type: "acts", cols: "repeat(2,minmax(0,200px))", btns: conLlave ? [[E2("Seguir", "Continue"), "primary", "chevronRight", () => setStep(3)], [E2("Atrás", "Back"), "secondary", "chevronLeft", () => setStep(1)]]
      : [[E2("Mandarme el código", "Text me the code"), "primary", "chat", () => void pedir(), busy], [E2("Atrás", "Back"), "secondary", "chevronLeft", () => setStep(1)]] });
  }
  if (step === 3 && conLlave && !enviado) {
    B.push({ type: "note", tone: "info", ic: "lock", s: E2(`Confirma que eres tú con ${m.con} o con un código que te mandamos por texto.`, `Confirm it's you with ${m.con} or with a code we text you.`) });
    B.push({ type: "acts", cols: "repeat(3,minmax(0,200px))", btns: [[E2(`Borrar con ${m.corto}`, `Delete with ${m.corto}`), "danger", "key", () => void conFirma(), busy],
      [E2("Mejor con un código", "Use a code instead"), "secondary", "chat", () => void pedir(), busy], [E2("Mejor no", "Never mind"), "secondary", "close", () => router.push("/cuenta/ajustes")]] });
  } else if (step === 3) {
    if (pruebas && prueba) B.push({ type: "note", tone: "warn", ic: "info", s: E2(`Sandbox: el código es ${prueba} (en producción llega por SMS).`, `Sandbox: the code is ${prueba} (in production it arrives by text).`) });
    B.push({ type: "form", fields: [{ k: E2("CÓDIGO QUE TE MANDAMOS POR SMS", "CODE WE TEXTED YOU"), v: code, onV: (v) => { setCode(v.replace(/\D/g, "").slice(0, 6)); setErr(""); }, ph: "482913", im: "numeric", max: 6, err, h: `${E2("Lo mandamos al ", "Sent to ")}${telL}` }] });
    B.push({ type: "acts", cols: "repeat(2,minmax(0,200px))", btns: [[E2("Borrar mi cuenta", "Delete my account"), "danger", "trash", () => void confirmar(), !/^\d{6}$/.test(code) || busy], [E2("Mejor no", "Never mind"), "secondary", "close", () => router.push("/cuenta/ajustes")]] });
  }
  return <Marco es={es} code="USR-BORRAR" back="/cuenta/ajustes" t={t} s={E2("30 DÍAS PARA ARREPENTIRTE", "30 DAYS TO CHANGE YOUR MIND")} blocks={B} yo={yo} ui={ui} />;
}
