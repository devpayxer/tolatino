"use client";
/* APP-NEG-RESERVA-ESTADO · móvil y desktop (prototipo rsvStVals): estado (pendiente, te proponen otra hora, confirmada,
   en tu mesa, terminada, no llegaste, no pudo, sin respuesta, cancelada), los pasos con su hora real, voy tarde, detalles,
   lo que conviene recordar, Calendario · Compartir · Cómo llegar · Llamar, cambiar la solicitud y cancelar.
   9t · «No pudo» y «sin respuesta» (prototipo rvs.lost): horas con mesa ese día, «Otros restaurantes con mesa» (rvs.others) y «Avísame si se
   libera a esa hora» (rvs.wAsk / rvs.wOn); cuando se libera, «Se liberó una mesa» (rvs.hasOffer) con «Tomar la mesa» o «No, gracias». */
import { sigla, type Zonas } from "@/lib/zona";
import { verAviso } from "@/lib/ver-aviso";
import { cancelaReserva } from "@/lib/puede-cancelar";
import { refrescar } from "@/lib/nativo/senal";
import { compartir as compartirNativo } from "@/lib/nativo/compartir";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import type { OtroConMesa, PropVista, RsvVista } from "@/lib/reservas";
import type { EsperaVista } from "@/lib/mesa-espera";
import { diaL } from "../../n/[id]/Reservar";
import type { Yo } from "../../cuenta/Marco";
import { dia12, diaFrase } from "../../cita/[num]/limpio/comun";
import { esperaAccion, reservaAccion, reservaContestar } from "./acciones";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { usd as dinero } from "@/lib/dinero-comun";
import { antesDe, hastaEl } from "@/lib/plazo-txt";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { plazoMesaFrase } from "@/lib/plazo-txt";
import { fotoFondo } from "@tolatino/ui";
import dynamic from "next/dynamic";

const ReservaNueva = dynamic(() => import("./limpio/Reserva").then((m) => m.ReservaNueva), { loading: () => null });

type N = "Icon" | "Button" | "Chip" | "Tag";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, Tag } = UI as unknown as Record<N, ComponentType<any>>;
const hora = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
// «a la 1:00 PM» / «a las 7:30 PM»
const aLas = (m: number) => `${hora(m).startsWith("1:") ? "a la" : "a las"} ${hora(m)}`;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-[15px]";
const AREA = { salon: ["Salón", "Dining room"], terraza: ["Terraza", "Patio"], barra: ["Barra", "Bar"] } as Record<string, [string, string]>;
const OCC: Record<string, [string, string]> = { cumple: ["Cumpleaños", "Birthday"], aniv: ["Aniversario", "Anniversary"], cita: ["Cita", "Date night"], neg: ["Negocios", "Business"], cele: ["Celebración", "Celebration"] };
const NEED: Record<string, [string, string]> = { bebe: ["Silla para bebé", "High chair"], ruedas: ["Silla de ruedas", "Wheelchair"], alergia: ["Alergias", "Allergies"], tranq: ["Mesa tranquila", "Quiet table"] };
const WHY = [["planes", "Cambié de planes", "Plans changed"], ["otro", "Encontré otro lugar", "Found another place"], ["hora", "Me equivoqué de hora", "Wrong time"], ["grupo", "Cambió el grupo", "Group changed"]] as const;
const tel = (p: string) => { const d = p.replace(/\D/g, "").slice(-10); return d.length === 10 ? `+1 (${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p; };

export function Estado({ r, otras, espera = { st: "no" }, otros = [], telefono, es, franja = null, limpio = false, yoM = null, cara = null, z }: { z: Zonas; limpio?: boolean; yoM?: Yo | null; cara?: string | null; franja?: ReactNode; r: RsvVista; otras: number[]; espera?: EsperaVista; otros?: OtroConMesa[]; telefono: string; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const L = (x: [string, string] | undefined, d = "") => (x ? (es ? x[0] : x[1]) : d);
  const router = useRouter();
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");
  const [cx, setCx] = useState(false);
  const [why, setWhy] = useState(""), [nota, setNota] = useState(""); // nota: lo que dice si no está de acuerdo con el cargo
  const [late, setLate] = useState(10);
  const [ocupado, setOcupado] = useState(false);
  const vivo = r.st === "pend" || r.st === "alt" || r.st === "ok" || r.st === "in";
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => { if (!vivo) return; const t = setInterval(() => refrescar(router), 20000); return () => clearInterval(t); }, [vivo, router]);

  // OA · La hora es la del negocio: quien vive con otro reloj lee de cuál es.
  const sg = sigla(new Date(`${r.ymd}T12:00:00Z`), z.tz, z.yo), enTz = sg ? ` ${sg}` : "";
  const enTzL = (x: { ymd: string }) => { const s = sigla(new Date(`${x.ymd}T12:00:00Z`), z.tz, z.yo); return s ? ` ${s}` : ""; };
  const n = r.negocio.nombre, T = `${hora(r.h)}${enTz}`, aT = `${aLas(r.h)}${enTz}`, holdM = r.h + r.hold;
  const P = (k: number) => `${k} ${k > 1 ? E2("personas", "guests") : E2("persona", "guest")}`;
  const areaL = (k: string) => L(AREA[k], k);
  const dL = diaL(r.ymd, r.dia, es, true);
  const whenIn = r.dia === 0 ? E2("hoy", "today") : r.dia === 1 ? E2("mañana", "tomorrow") : E2(`el ${dL.toLowerCase()}`, `on ${dL}`);
  // La hora que propone el restaurante, con su día cuando es otro: «a las 6:00 PM» / «el vie 25 dic a las 6:00 PM».
  const otroDia = (p: PropVista) => p.ymd !== r.ymd, diaDe = (p: PropVista) => (p.dia === 0 ? E2("hoy", "today") : p.dia === 1 ? E2("mañana", "tomorrow") : es ? `el ${diaL(p.ymd, p.dia, true).toLowerCase()}` : diaL(p.ymd, p.dia, false));
  const propL = (p: PropVista) => (otroDia(p) ? E2(`${diaDe(p)} ${aLas(p.h)}`, `${diaDe(p)} at ${hora(p.h)}`) : es ? aLas(p.h) : hora(p.h));
  const propT = (p: PropVista) => `${otroDia(p) ? `${diaL(p.ymd, p.dia, es)} · ` : ""}${hora(p.h)}${enTz} · ${areaL(p.area)}`;
  const listoL = (p: PropVista) => (es ? `Listo: tu mesa es ${propL(p)}.` : `Done: your table is ${otroDia(p) ? "" : "at "}${propL(p)}.`);
  const suMesa = r.dia === 0 ? "de hoy" : r.dia === 1 ? "de mañana" : `del ${dL.toLowerCase()}`; // «tu mesa del vie 25 dic a las 7:00 PM»
  const tab = (q = "") => router.push(`/n/${r.negocio.id}?tab=rsv${q}`);
  const ok = r.st === "ok", pend = r.st === "pend", alt = r.st === "alt", lost = r.st === "no" || r.st === "exp" || !!r.cxNeg, cxd = r.st === "cx" && !r.cxNeg; // C-11a · cancelada por el restaurante: mismas salidas que «no pudo»
  // C-11a · La tarjeta en garantía: qué pasa con ella, en una frase. Sin garantía, lo de siempre («No hay ningún cargo.»).
  const g = r.gar, X = g ? dinero(g.monto) : "";
  const sinCargo = E2("No hay ningún cargo.", "There is no charge.");
  const garTxt = !g ? sinCargo
    : g.st === "due" ? E2(`Hay un cargo pendiente de ${X} a tu ${g.tarjeta}. ${g.cobraDesde ? `No se cobra ${antesDe(g.cobraDesde, true)}: si no estás de acuerdo, dilo aquí.` : ""}`, `There is a pending ${X} charge to your ${g.tarjeta}. ${g.cobraDesde ? `It is not charged ${antesDe(g.cobraDesde, false)}: if you disagree, say so here.` : ""}`)
    : g.st === "disputed" ? E2(`Dijiste que no estás de acuerdo. El cargo de ${X} está detenido mientras lo mira To’Latino.`, `You said you disagree. The ${X} charge is on hold while To’Latino reviews it.`)
    : g.st === "charging" ? E2(`Se está cobrando la garantía de ${X} a tu ${g.tarjeta}.`, `The ${X} guarantee is being charged to your ${g.tarjeta}.`)
    : g.st === "charged" ? E2(`Se cobró la garantía de ${X} a tu ${g.tarjeta}.${g.devuelto ? ` Te devolvimos ${dinero(g.devuelto)}.` : ""}`, `The ${X} guarantee was charged to your ${g.tarjeta}.${g.devuelto ? ` We refunded ${dinero(g.devuelto)}.` : ""}`)
    : g.st === "owed_back" ? E2(`La garantía de ${X} va de vuelta completa a tu ${g.tarjeta}.`, `The ${X} guarantee is on its way back in full to your ${g.tarjeta}.`)
    : g.st === "refunded" ? E2(`La garantía de ${X} se devolvió completa a tu ${g.tarjeta}.`, `The ${X} guarantee was refunded in full to your ${g.tarjeta}.`)
    : g.st === "failed" ? E2("La garantía no se pudo cobrar.", "The guarantee could not be charged.") : sinCargo;
  const H: Record<RsvVista["st"], [string, string, string, string, string, string, string, string, string]> = {
    pend: ["clock", "bg-ink/5", "var(--tl-ink)", E2("ESPERANDO RESPUESTA", "WAITING FOR REPLY"), E2("Solicitud enviada", "Request sent"), r.plazo ? `${plazoMesaFrase(r.plazo, n, es)} ${E2("Te guardamos la mesa mientras tanto.", "We hold the table meanwhile.")}` : E2(`${n} responde en unos ${r.reply} min. Te guardamos la mesa mientras tanto.`, `${n} replies in about ${r.reply} min. We hold the table meanwhile.`), E2("PENDIENTE", "PENDING"), "bg-pro/[.16]", "text-pro-ink"],
    ok: ["check", "bg-signal/[.16]", "var(--tl-open-text)", E2("CONFIRMADA", "CONFIRMED"), E2("Tu mesa está confirmada", "Your table is confirmed"), E2(`${n} te espera ${whenIn} ${aT}. Te guardan la mesa hasta ${aLas(holdM).slice(2)}.`, `${n} expects you ${whenIn} at ${T}. Table held until ${hora(holdM)}.`), E2("CONFIRMADA", "CONFIRMED"), "bg-signal/[.16]", "text-open-text"],
    alt: ["warning", "bg-pro/[.16]", "var(--tl-pro-ink)", E2("TE PROPONEN UN CAMBIO", "THEY PROPOSE A CHANGE"), r.alt && otroDia(r.alt) ? E2("Te proponen otro día", "They suggest another day") : E2("Te proponen otra hora", "They suggest another time"), r.alt && otroDia(r.alt) ? E2(`${n} no puede recibirte ${whenIn} ${aT}.`, `${n} can't seat you ${whenIn} at ${T}.`) : E2(`${aT.charAt(0).toUpperCase()}${aT.slice(1)} no tienen mesa para ${r.p}.`, `At ${T} they have no table for ${r.p}.`), E2("ELIGE UNA OPCIÓN", "CHOOSE AN OPTION"), "bg-pro/[.16]", "text-pro-ink"],
    no: ["close", "bg-ink/5", "var(--tl-ink)", E2("NO PUDO", "COULD NOT"), E2(`${n} no tiene mesa a esa hora`, `${n} has no table at that time`), E2(`No tienen mesa ${aT}.${otras.length || otros.length ? " Estas opciones sí tienen mesa." : ""}`, `They have no table at ${T}.${otras.length || otros.length ? " These options have tables." : ""}`), E2("NO PUDO", "COULD NOT"), "bg-ink/[.06]", "text-ink/60"],
    exp: ["clock", "bg-ink/5", "var(--tl-ink)", E2("SIN RESPUESTA", "NO RESPONSE"), E2("No respondieron a tiempo", "They didn't reply in time"), E2(`${n} no respondió a tiempo, así que cerramos tu solicitud.${otras.length || otros.length ? " Estas opciones sí tienen mesa." : ""}`, `${n} didn't reply in time, so we closed your request.${otras.length || otros.length ? " These options have tables." : ""}`), E2("CERRADA", "CLOSED"), "bg-ink/[.06]", "text-ink/60"],
    in: ["check", "bg-signal/[.16]", "var(--tl-open-text)", E2("EN TU MESA", "AT YOUR TABLE"), E2("Ya estás en tu mesa", "You are at your table"), E2(`${n} marcó que llegaste. ¡Buen provecho!`, `${n} marked you as arrived. Enjoy!`), E2("EN CURSO", "IN PROGRESS"), "bg-action/10", "text-action"],
    done: ["check", "bg-ink/5", "var(--tl-ink)", E2("TERMINADA", "DONE"), E2("Gracias por venir", "Thanks for coming"), E2(`${n} marcó tu mesa como libre. Tu reservación terminó.`, `${n} marked your table as free. Your reservation is done.`), E2("TERMINADA", "DONE"), "bg-ink/[.06]", "text-ink/60"],
    nos: ["ban", "bg-danger/[.08]", "var(--tl-danger)", E2("NO LLEGASTE", "NO-SHOW"), E2("Marcaron que no llegaste", "Marked as a no-show"), E2(`${n} te guardó la mesa ${r.hold} min y la liberó. ${garTxt}${r.siFuimos === "dicho" ? ` Ya le dijimos que sí fuiste: si no lo corrige, escríbele.` : r.siFuimos ? " Si sí fuiste, díselo aquí." : ""}`, `${n} held your table ${r.hold} min and freed it. ${garTxt}${r.siFuimos === "dicho" ? " We told them you did come: if they do not correct it, message them." : r.siFuimos ? " If you did come, tell them here." : ""}`), E2("NO LLEGASTE", "NO-SHOW"), "bg-danger/[.08]", "text-danger"],
    cx: ["ban", "bg-ink/5", "var(--tl-ink)", E2("CANCELADA", "CANCELLED"), r.cxNeg ? E2(`${n} canceló tu mesa`, `${n} cancelled your table`) : r.cxPorAlt ? E2("No tomaste la hora propuesta", "You didn't take the suggested time") : E2("Cancelaste tu reservación", "You cancelled your reservation"),
      r.cxNeg ? E2(`${r.cxNeg.es} No hay ningún cargo.${otras.length || otros.length ? " Estas opciones sí tienen mesa." : ""}`, `${r.cxNeg.en} There is no charge.${otras.length || otros.length ? " These options have tables." : ""}`) : E2(`${n} ya lo sabe. ${garTxt}`, `${n} already knows. ${garTxt}`), E2("CANCELADA", "CANCELLED"), "bg-ink/[.06]", "text-ink/60"],
  };
  const [ic, icBg, icFg, eyebrow, title, sub, chip, chipBg, chipFg] = H[r.st];
  type Paso = { l: string; tm: string; k: "d" | "c" | "" };
  const pasos: Paso[] = pend ? [{ l: E2("Solicitud enviada", "Request sent"), tm: r.enviado, k: "d" }, { l: `${n}${E2(" confirma", " confirms")}`, tm: "", k: "c" }, { l: E2("Tu mesa", "Your table"), tm: T, k: "" }]
    : ok ? [{ l: E2("Solicitud enviada", "Request sent"), tm: r.enviado, k: "d" }, { l: E2("Confirmada", "Confirmed"), tm: r.respondido ?? r.enviado, k: "d" }, { l: E2("Tu mesa", "Your table"), tm: `${diaL(r.ymd, r.dia, es)} · ${T}`, k: "c" }]
    : alt && r.alt ? [{ l: E2("Solicitud enviada", "Request sent"), tm: r.enviado, k: "d" }, { l: E2(`Te proponen ${propL(r.alt)}`, `They suggest ${propL(r.alt)}`), tm: r.respondido ?? "", k: "c" }, { l: E2("Tu mesa", "Your table"), tm: "", k: "" }]
    : r.st === "in" || r.st === "done" || r.st === "nos" ? [{ l: E2("Confirmada", "Confirmed"), tm: r.respondido ?? r.enviado, k: "d" }, { l: r.st === "nos" ? E2("No llegaste", "No-show") : E2("Llegaste", "Arrived"), tm: T, k: r.st === "done" ? "d" : "c" },
      ...(r.st === "done" ? [{ l: E2("Terminada", "Done"), tm: r.fin ?? hora(r.h + r.dur), k: "c" as const }] : [])] : [];
  const rows = [[E2("A NOMBRE DE", "NAME"), r.otro || r.quien], [E2("PERSONAS", "GUESTS"), P(r.p)], [E2("ÁREA", "AREA"), areaL(r.area)], r.occ ? [E2("OCASIÓN", "OCCASION"), L(OCC[r.occ])] : null,
    r.needs.length ? [E2("NECESITAN", "NEEDS"), r.needs.map((k) => L(NEED[k])).join(" · ")] : null, r.nota ? [E2("NOTA", "NOTE"), `“${r.nota}”`] : null].filter(Boolean) as [string, string][];
  const pol = ([["clock", E2(`Te guardan la mesa ${r.hold} minutos después de la hora.`, `Table held ${r.hold} minutes past the time.`)], ...(g?.st === "active" ? [] : [["calendar", E2(`Cambiar o cancelar: gratis hasta ${r.cxH} ${r.cxH === 1 ? "hora" : "horas"} antes.`, `Change or cancel for free up to ${r.cxH} ${r.cxH === 1 ? "hour" : "hours"} before.`)]]), ["dollar", g?.st === "active" ? E2(`Tu ${g.tarjeta} está en garantía. Cancelas gratis ${hastaEl(g.gratisHasta, true)}${enTzL(g.gratisHasta)}. Si no llegas o cancelas después, ${n} puede cobrarte ${X}; antes tienes 48 horas para contestar.`, `Your ${g.tarjeta} is kept as a guarantee. Cancel for free ${hastaEl(g.gratisHasta, false)}${enTzL(g.gratisHasta)}. If you do not show up or cancel later, ${n} can charge you ${X}; you have 48 hours to reply first.`) : E2("Sin depósito ni cargo.", "No deposit or charge.")]] as const).filter((x) => !(ok && x[0] === "clock"));
  const cxFree = pend || r.minutosFaltan >= r.cxH * 60;
  const lateOn = ok && r.dia === 0 && r.minutosFaltan <= 120;

  const hacer = async (que: "cancelar" | "nogracias" | "tarde" | "chgvisto" | "sifuimos" | "noestoy", extra: string | number | undefined, msg: string, luego?: () => void) => {
    if (ocupado) return;
    setOcupado(true); setError("");
    const x = await reservaAccion(r.numero, que, extra, que === "cancelar" ? r.cargoSiCancela ?? undefined : undefined, que === "noestoy" ? nota.trim() : undefined).catch(() => ({ ok: false as const, red: true, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (!x.ok) { setError(es ? x.msg.es : x.msg.en); if ("red" in x) return; setCx(false); refrescar(router); return; } // sin conexión nada cambió: la hoja se queda para tocar otra vez. Si contestó el servidor, se vuelve a leer: el cargo de cancelar pudo cambiar mientras miraba
    setFlash(msg); setCx(false);
    if (luego) luego(); else refrescar(router);
  };
  // 9t · La lista de espera: anotarse, salir o soltar la mesa que se le guardó (el servidor decide si se puede).
  const enEspera = async (que: "anotar" | "soltar", id: string | undefined, msg: string) => {
    if (ocupado) return;
    setOcupado(true); setError("");
    const x = await esperaAccion(r.numero, que, id).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (!x.ok) { setError(es ? x.msg.es : x.msg.en); return; }
    setFlash(msg); refrescar(router);
  };
  const ics = () => {
    const ymd = r.ymd.replaceAll("-", ""), hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}${String(m % 60).padStart(2, "0")}00`;
    const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ToLatino//ES", "BEGIN:VEVENT", `UID:${r.numero}@tolatino`, `DTSTART:${ymd}T${hm(r.h)}`, `DTEND:${ymd}T${hm(Math.min(r.h + r.dur, 1439))}`,
      `SUMMARY:${E2("Mesa en ", "Table at ")}${n} · ${P(r.p)}`, `LOCATION:${(r.negocio.direccion ?? "").replace(/[,;]/g, "\\$&")}`, `DESCRIPTION:${E2("Reservación #", "Reservation #")}${r.numero}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/calendar" })); a.download = `${r.numero}.ics`; a.click();
  };
  const compartir = async () => {
    const t = `${E2("Mesa en ", "Table at ")}${n} · ${dL} · ${T} · ${P(r.p)}`, url = `${location.origin}/n/${r.negocio.id}`;
    if ((await compartirNativo({ titulo: n, texto: t, url, copiar: `${t}\n${url}` })) === "copiado") setFlash(E2("Copiamos los datos de tu mesa.", "We copied your table details."));
  };
  const llegar = !r.negocio.alConfirmar && r.negocio.lat != null && r.negocio.lng != null ? () => abrirComoLlegar({ lat: r.negocio.lat, lng: r.negocio.lng }) : null;
  const llamar = r.negocio.telefono ? () => { location.href = `tel:${r.negocio.telefono}`; } : null;
  const acts = ok ? ([["calendar", E2("Calendario", "Calendar"), ics], ["share", E2("Compartir", "Share"), compartir], ["pin", E2("Cómo llegar", "Directions"), llegar], ["phone", E2("Llamar", "Call"), llamar]] as const).filter((a) => a[2]) : [];

  // Con la hoja de cancelar abierta, el fallo se dice dentro de ella: detrás del fondo no lo ve nadie.
  const fallo = error && <div role="alert" ref={verAviso} className="flex items-start gap-[11px] rounded-2xl border border-danger/25 bg-danger/[.08] px-[15px] py-3.5"><span className="grid flex-none pt-px"><Icon name="warning" size={17} color="var(--tl-danger)" /></span><span className="text-[13.5px] font-bold leading-[1.4] text-danger">{error}</span></div>;
  const aviso = (
    <>
      {flash && <div role="status" className="flex items-center gap-[9px] rounded-[14px] bg-signal/[.16] px-3.5 py-[11px]"><Icon name="check" size={15} color="var(--tl-open-text)" strokeWidth={2.4} /><span className="text-[12.5px] font-bold text-open-text">{flash}</span></div>}
      {!cx && fallo}
    </>
  );
  const principal = (desk: boolean) => (
    <div className={`rounded-[22px] border border-ink/[.08] bg-white ${desk ? "p-[26px]" : "p-5"}`}>
      <div className="flex items-start gap-3.5">
        <span className={`grid flex-none place-items-center rounded-[15px] ${icBg} ${desk ? "size-[52px]" : "size-[46px]"}`}><Icon name={ic} size={22} color={icFg} strokeWidth={2.2} /></span>
        <div className="min-w-0 flex-1">
          <div className={K}>{eyebrow}</div>
          <h1 className={`mt-[7px] text-pretty font-display font-extrabold leading-[1.1] tracking-[-0.04em] ${desk ? "text-[30px]" : "text-[24px]"}`}>{title}</h1>
          <div className={`mt-[7px] text-pretty font-medium leading-[1.5] text-ink/[.62] ${desk ? "text-[14px]" : "text-[13.5px]"}`}>{ok && r.chgOk ? E2("Cambio confirmado. ", "Change confirmed. ") : ""}{sub}</div>
        </div>
      </div>
      <div className="mt-[18px] flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4">
        <div className="min-w-0">
          <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E2("TU MESA", "YOUR TABLE")}</div>
          <div className="mt-1.5 font-display text-[20px] font-extrabold leading-[1.15] tracking-[-0.035em]">{dL} · {T}</div>
          <div className="mt-[5px] font-mono text-[10px] font-semibold tracking-[0.06em] text-ink/60">{`${P(r.p)} · ${areaL(r.area)}`.toUpperCase()}</div>
        </div>
        <span className={`rounded-lg px-[9px] py-1.5 font-mono text-[9.5px] font-extrabold tracking-[0.08em] ${chipBg} ${chipFg}`}>{chip}</span>
      </div>
    </div>
  );
  // El restaurante propone otra hora u otro día: se contesta el día y la hora que se ve aquí (en la solicitud, «Aceptar»; en la confirmada, también «Me quedo»).
  const contestar = async (p: PropVista | null, si: boolean, msg: string) => {
    if (ocupado || !p) return;
    setOcupado(true); setError("");
    const x = await reservaContestar(r.numero, si, p.visto).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (!x.ok) setError(es ? x.msg.es : x.msg.en); else setFlash(msg);
    refrescar(router);
  };
  const altSub = !r.alt ? "" : E2(`En lugar de ${otroDia(r.alt) ? `${whenIn} ` : ""}${aT} · ${P(r.p)}. Te guardan esta opción ${hastaEl(r.alt.hasta, true)}; si no contestas, la solicitud se cierra.`, `Instead of ${otroDia(r.alt) ? `${dL}, ` : ""}${T} · ${P(r.p)}. They hold this option ${hastaEl(r.alt.hasta, false)}; if you don't reply, the request closes.`);
  const altOps = !r.alt ? [] : ([
          ["check", E2(`Aceptar ${propL(r.alt!)}`, `Accept ${propL(r.alt!)}`), E2("Tu mesa queda confirmada", "Your table is confirmed"), false, () => contestar(r.alt!, true, listoL(r.alt!))],
          ["calendar", E2("Buscar otra hora", "Look for another time"), E2("Otra hora u otro día", "Another time or day"), false, () => hacer("nogracias", undefined, "", () => tab(`&p=${r.p}&d=${Math.max(0, r.dia)}`))],
          ["ban", E2("No, gracias", "No, thanks"), E2("Se cierra la solicitud", "The request is closed"), true, () => hacer("nogracias", undefined, E2("Cerramos tu solicitud.", "We closed your request."))],
        ] as const);
  const propuesta = alt && r.alt && (
    <div data-screen-label="Reserva · hora propuesta" className="rounded-[18px] border-[1.5px] border-ink bg-white p-4">
      <div className={K}>{otroDia(r.alt) ? E2("DÍA Y HORA PROPUESTOS", "SUGGESTED DAY AND TIME") : E2("HORA PROPUESTA", "SUGGESTED TIME")}</div>
      <div className="mt-[9px] font-display text-[20px] font-extrabold leading-[1.15] tracking-[-0.03em]">{propT(r.alt)}</div>
      <div className="mt-[5px] text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{altSub}</div>
      <div className="mt-3 flex flex-col gap-2">
        {(altOps).map(([i, l, s, dg, on]) => (
          <button key={i} type="button" disabled={ocupado} onClick={on} className="flex w-full items-center gap-3 rounded-[14px] border border-ink/[.12] px-3.5 py-3 text-left">
            <span className={`grid size-[34px] flex-none place-items-center rounded-[10px] ${dg ? "bg-danger/10" : "bg-action/10"}`}><Icon name={i} size={16} color={dg ? "var(--tl-danger)" : "var(--tl-action)"} /></span>
            <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold leading-[1.3]">{l}</div><div className="mt-0.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{s}</div></div>
            <Icon name="chevronRight" size={16} color="rgba(11,14,18,.35)" />
          </button>
        ))}
      </div>
    </div>
  );
  const propSub = !r.prop ? "" : E2(`Tu mesa ${otroDia(r.prop) ? `${suMesa} ` : ""}${aT} sigue en pie. Si no contestas ${antesDe(r.prop.hasta, true)}, se queda como está.`, `Your ${otroDia(r.prop) ? `${dL}, ` : ""}${T} table stands. If you don't reply ${antesDe(r.prop.hasta, false)}, it stays as it is.`);
  // C-11a · Para tu mesa ya confirmada: sigue en pie hasta que contestes (mismas piezas que la hora propuesta).
  const otraHora = ok && r.prop && (
    <div data-screen-label="Reserva · otra hora para tu mesa" className="rounded-[18px] border-[1.5px] border-ink bg-white p-4">
      <div className={K}>{otroDia(r.prop) ? E2("TE PROPONEN OTRO DÍA", "THEY SUGGEST ANOTHER DAY") : E2("TE PROPONEN OTRA HORA", "THEY SUGGEST ANOTHER TIME")}</div>
      <div className="mt-[9px] font-display text-[20px] font-extrabold leading-[1.15] tracking-[-0.03em]">{propT(r.prop)}</div>
      <div className="mt-[5px] text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{propSub}</div>
      <div className="mt-3 flex flex-col gap-2">
        <div className="flex"><Button variant="primary" icon="check" block disabled={ocupado} onClick={() => contestar(r.prop, true, listoL(r.prop!))}>{E2(`Aceptar ${propL(r.prop)}`, `Accept ${propL(r.prop)}`)}</Button></div>
        <div className="flex"><Button variant="secondary" block disabled={ocupado} onClick={() => contestar(r.prop, false, E2(`Tu mesa sigue ${otroDia(r.prop!) ? `${whenIn} ` : ""}${aT}.`, `Your table stays ${otroDia(r.prop!) ? `${whenIn} ` : ""}at ${T}.`))}>{E2(`Me quedo ${otroDia(r.prop) ? `${whenIn} ` : ""}${aT}`, `Keep ${otroDia(r.prop) ? `${dL}, ` : ""}${T}`)}</Button></div>
      </div>
    </div>
  );
  const chgD = !r.chg ? "" : r.chg.st === "no"
        ? E2(`No pudieron hacer el cambio. Tu reservación ${aT} sigue en pie.`, `They couldn't make the change. Your ${T} reservation stands.`)
        : E2(`Tu reservación ${aT} sigue en pie hasta que ${n} confirme el cambio.`, `Your ${T} reservation stands until ${n} confirms the change.`);
  // El cambio que pediste a una reservación confirmada (prototipo rvs.hasChg): pendiente, o no confirmado con «Entendido».
  const cambio = r.chg && (
    <div data-screen-label="Reserva · cambio solicitado" className="rounded-[18px] border-[1.5px] border-ink bg-white px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={K}>{r.chg.st === "no" ? E2("CAMBIO NO CONFIRMADO", "CHANGE NOT CONFIRMED") : E2("CAMBIO SOLICITADO", "CHANGE REQUESTED")}</span>
        <Tag tone={r.chg.st === "no" ? "danger" : "neutral"}>{r.chg.st === "no" ? E2("NO CONFIRMADO", "NOT CONFIRMED") : E2("PENDIENTE", "PENDING")}</Tag>
      </div>
      <div className="mt-2 text-[13.5px] font-bold leading-[1.3]">{`${diaL(r.chg.ymd, r.chg.dia, es, true)} · ${hora(r.chg.h)} · ${P(r.chg.p)}`}</div>
      <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{chgD}</div>
      {r.chg.st === "no" && <button type="button" disabled={ocupado} onClick={() => hacer("chgvisto", undefined, "")} className="inline-flex min-h-11 items-center mt-[9px] text-[12.5px] font-bold text-action">{E2("Entendido", "Got it")}</button>}
    </div>
  );
  const horasOtra = lost && otras.length > 0 && (
    <div className={caja}>
      <div className={K}>{E2("HORAS CON MESA ESE DÍA", "TIMES WITH TABLES THAT DAY")}</div>
      <div className="mt-[11px] flex flex-wrap gap-[7px]">{otras.map((h) => <Chip key={h} variant="filter" onClick={() => tab(`&p=${r.p}&d=${r.dia}&h=${h}`)}>{hora(h)}</Chip>)}</div>
    </div>
  );
  // 9t · «Otros restaurantes con mesa» (rvs.others): los decide el servidor (misma ciudad, toman reservaciones, mesa a esa hora o la más cercana).
  const metaOtro = (o: OtroConMesa) => [o.r ? `★ ${o.r}` : "", o.mi != null ? `${o.mi} MI` : "", o.sub ?? ""].filter(Boolean).join(" · ").toUpperCase();
  const otrosR = lost && otros.length > 0 && (
    <div data-screen-label="Reserva · otros restaurantes" className={caja}>
      <div className={K}>{E2("OTROS RESTAURANTES CON MESA", "OTHER RESTAURANTS WITH TABLES")}</div>
      <div className="mt-1.5">{otros.map((o) => (
        <button key={o.id} type="button" onClick={() => router.push(`/n/${o.id}?tab=rsv&p=${r.p}&d=${o.i}&h=${o.h}`)} className="flex w-full items-center gap-3 border-t border-ink/[.07] py-[11px] text-left">
          <span aria-hidden="true" className="size-[46px] flex-none rounded-[12px] bg-ink/[.08] bg-cover bg-center" style={o.foto ? { backgroundImage: fotoFondo(o.foto, 46) } : undefined} />
          <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold leading-[1.3]">{o.nombre}</div><div className="mt-[3px] font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{metaOtro(o)}</div></div>
          <Chip variant="slot">{hora(o.h)}</Chip>
        </button>
      ))}</div>
    </div>
  );
  const wD = espera.st !== "anotada" ? "" : E2(`Si se libera una mesa para ${P(r.p)} ${whenIn} ${aT}, te avisamos y te la guardamos ${espera.min} minutos.`, `If a table for ${P(r.p)} opens up ${whenIn} at ${T}, we let you know and hold it for ${espera.min} minutes.`);
  // 9t · «Avísame si se libera a esa hora» (rvs.wAsk) y «Estás en la lista de espera» (rvs.wOn).
  const esperaR = lost && (espera.st === "anotada" ? (
    <div data-screen-label="Reserva · lista de espera" className="flex items-start gap-2.5 rounded-[14px] bg-signal/[.12] px-3.5 py-3">
      <span className="grid flex-none pt-px"><Icon name="bell" size={16} color="var(--tl-open-text)" /></span>
      <div className="min-w-0">
        <div className="text-[13px] font-bold leading-[1.35] text-open-text">{E2("Estás en la lista de espera", "You're on the waitlist")}</div>
        <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-open-text">{wD}</div>
        <button type="button" disabled={ocupado} onClick={() => enEspera("soltar", espera.id, E2("Saliste de la lista de espera.", "You left the waitlist."))} className="inline-flex min-h-11 items-center mt-[9px] text-[12.5px] font-bold text-action">{E2("Salir de la lista", "Leave the waitlist")}</button>
      </div>
    </div>
  ) : espera.st === "puede" ? (
    <div className="flex"><Button variant="secondary" icon="bell" block disabled={ocupado} onClick={() => enEspera("anotar", undefined, E2("Te anotamos en la lista de espera.", "You're on the waitlist."))}>{E2("Avísame si se libera a esa hora", "Notify me if it opens up")}</Button></div>
  ) : null);
  const ofD = espera.st !== "ofrecida" ? "" : E2(`Te la guardamos ${espera.min} minutos. También te avisamos en tu teléfono.`, `We hold it for ${espera.min} minutes. We also notified your phone.`);
  // 9t · «Se liberó una mesa» (rvs.hasOffer): la mesa ya está guardada a tu nombre; «Tomar la mesa» abre la solicitud con esa mesa.
  const oferta = espera.st === "ofrecida" && (
    <div data-screen-label="Reserva · mesa liberada" className="rounded-[18px] border-[1.5px] border-open bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-[38px] flex-none place-items-center rounded-[12px] bg-signal/[.16]"><Icon name="bell" size={18} color="var(--tl-open-text)" /></span>
        <div className="min-w-0 flex-1">
          <div className="font-display text-[16px] font-extrabold leading-[1.2] tracking-[-0.02em]">{E2("Se liberó una mesa", "A table opened up")}</div>
          <div className="mt-1 text-[13.5px] font-bold leading-[1.35]">{`${dL} · ${T} · ${P(r.p)}`}</div>
          <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{ofD}</div>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <div className="grid min-w-0 flex-1"><Button variant="primary" onClick={() => router.push(`/n/${r.negocio.id}/reservar?hold=${espera.hold}`)}>{E2("Tomar la mesa", "Take the table")}</Button></div>
        <div className="grid min-w-0 flex-1"><Button variant="secondary" disabled={ocupado} onClick={() => enEspera("soltar", espera.id, E2("Soltamos la mesa para otra persona.", "We released the table for someone else."))}>{E2("No, gracias", "No, thanks")}</Button></div>
      </div>
    </div>
  );
  const linea = pasos.length > 0 && (
    <div className="rounded-[18px] border border-ink/[.08] bg-white px-[18px] py-4">
      {pasos.map((s, j) => (
        <div key={j} className="flex gap-[13px]">
          <div className="flex w-4 flex-none flex-col items-center">
            <span className={`size-4 rounded-full border-[2.5px] ${s.k === "d" ? "border-open bg-open" : s.k === "c" ? "border-ink bg-ink" : "border-ink/20 bg-white"}`} />
            {j < pasos.length - 1 && <span className={`min-h-[22px] w-0.5 flex-1 ${s.k === "d" ? "bg-open" : "bg-ink/10"}`} />}
          </div>
          <div className="flex min-w-0 flex-1 justify-between gap-2.5 pb-3.5">
            <span className={`text-[13.5px] leading-[1.2] ${s.k === "c" ? "font-extrabold" : "font-bold"} ${s.k ? "text-ink" : "text-ink/60"}`}>{s.l}</span>
            <span className="flex-none font-mono text-[11px] font-bold text-ink/60">{s.tm}</span>
          </div>
        </div>
      ))}
    </div>
  );
  const holdT = E2(`Te guardan la mesa hasta ${aLas(holdM).slice(2)}.`, `Your table is held until ${hora(holdM)}.`);
  const tarde = lateOn && (
    <div className={caja}>
      {r.tarde ? (
        <div className="flex items-center gap-[11px]">
          <span className="grid size-9 flex-none place-items-center rounded-[11px] bg-signal/[.16]"><Icon name="clock" size={17} color="var(--tl-open-text)" /></span>
          <div className="min-w-0"><div className="text-[13.5px] font-bold leading-[1.3]">{E2(`Avisaste que llegas ${r.tarde} min tarde`, `You said you will be ${r.tarde} min late`)}</div><div className="mt-[3px] text-[12px] font-medium leading-[1.45] text-ink/60">{holdT}</div></div>
        </div>
      ) : (
        <>
          <div className={K}>{E2("¿VAS TARDE?", "RUNNING LATE?")}</div>
          <div className="mt-1.5 text-[12px] font-medium leading-[1.5] text-ink/60">{holdT}</div>
          <div className="mt-2.5 flex flex-wrap gap-[7px]">{[5, 10, 15].map((k) => <Chip key={k} variant={late === k ? "selected" : "filter"} onClick={() => setLate(k)}>{`${k} min`}</Chip>)}</div>
          <div className="mt-3 flex"><Button variant="secondary" icon="clock" block disabled={ocupado} onClick={() => hacer("tarde", late, E2(`Avisamos a ${n}: llegas ${late} min tarde.`, `We told ${n}: you'll be ${late} min late.`))}>{`${E2("Avisar a ", "Tell ")}${n}`}</Button></div>
        </>
      )}
    </div>
  );
  const detalles = (
    <div className={caja}>
      <div className={K}>{E2("DETALLES", "DETAILS")}</div>
      <div className="mt-2.5 grid grid-cols-2 gap-x-3.5 gap-y-3">{rows.map(([k, v]) => <div key={k} className="min-w-0"><div className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{k}</div><div className="mt-[5px] text-pretty text-[13px] font-semibold leading-[1.4]">{v}</div></div>)}</div>
      {r.sms && !cxd && !lost && <div className="mt-3 flex items-center gap-[9px] border-t border-line pt-3"><Icon name="chat" size={15} color="rgba(11,14,18,.6)" /><span className="text-[12px] font-medium text-ink/65">{E2("Te avisamos por SMS al ", "We text you at ")}{tel(telefono)}</span></div>}
    </div>
  );
  const recuerda = (ok || pend) && (
    <div className={caja}>
      <div className={K}>{E2("RECUERDA", "REMEMBER")}</div>
      <div className="mt-[11px] flex flex-col gap-2.5">{pol.map(([i, l]) => <div key={i} className="flex items-start gap-2.5"><span className="grid flex-none pt-px"><Icon name={i} size={15} color="rgba(11,14,18,.6)" /></span><span className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{l}</span></div>)}</div>
    </div>
  );
  const gCausa = g?.st !== "due" ? "" : `${g.causa === "late" ? E2(`Cancelaste después de la hora para hacerlo gratis (${hastaEl(g.gratisHasta, true)}${enTzL(g.gratisHasta)}).`, `You cancelled after the free cancellation time (${hastaEl(g.gratisHasta, false)}${enTzL(g.gratisHasta)}).`) : E2(`${n} marcó que no llegaste.`, `${n} marked you as a no-show.`)} ${E2("Si no estás de acuerdo, cuéntalo: el cobro se detiene y lo mira To’Latino.", "If you disagree, tell us: the charge is put on hold and To’Latino reviews it.")}`;
  // C-11a · «No estoy de acuerdo» con el cargo pendiente: frena el cobro y lo mira To'Latino.
  const garantiaR = g?.st === "due" && (
    <div data-screen-label="Reserva · cargo pendiente" className={caja}>
      <div className={K}>{E2("CARGO PENDIENTE", "PENDING CHARGE")}</div>
      <div className="mt-2 font-display text-[22px] font-extrabold leading-none tracking-[-0.03em]">{X}</div>
      <div className="mt-2 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{gCausa}</div>
      <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 200))} rows={2} aria-label={E2("Qué pasó", "What happened")} placeholder={E2("Qué pasó (opcional)", "What happened (optional)")} className="mt-2.5 w-full resize-none rounded-[13px] border border-ink/[.12] bg-white px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] text-ink outline-none" />
      <div className="mt-2.5 flex"><Button variant="secondary" icon="warning" block disabled={ocupado} onClick={() => hacer("noestoy", undefined, E2("Detuvimos el cobro. Lo mira To’Latino y te avisa.", "We put the charge on hold. To’Latino reviews it and lets you know."))}>{E2("No estoy de acuerdo", "I disagree")}</Button></div>
    </div>
  );
  const botones = (
    <>
      {acts.length > 0 && <div className="grid grid-cols-2 gap-2">{acts.map(([i, l, on]) => <button key={i} type="button" onClick={on!} className="flex items-center gap-2.5 rounded-[15px] border-[1.5px] border-ink/[.14] bg-white px-3.5 py-[13px] text-left"><Icon name={i} size={17} /><span className="text-[13px] font-bold leading-[1.25]">{l}</span></button>)}</div>}
      {r.siFuimos === "puede" && <div className="flex"><Button variant="primary" icon="check" block disabled={ocupado} onClick={() => hacer("sifuimos", undefined, E2(`Le dijimos a ${n} que sí fuiste.`, `We told ${n} you did come.`))}>{E2("Sí fuimos", "We did come")}</Button></div>}
      {(cxd || lost || r.st === "done" || r.st === "nos") && <div className="flex"><Button variant={r.siFuimos === "puede" ? "secondary" : "primary"} icon="calendar" block onClick={() => tab(`&p=${r.p}`)}>{E2("Reservar otra vez", "Book again")}</Button></div>}
      {!cxd && !ok && llamar && <div className="flex"><Button variant="secondary" icon="phone" block onClick={llamar}>{`${E2("Llamar a ", "Call ")}${n}`}</Button></div>}
      {!cxd && <div className="flex"><Button variant="secondary" icon="chat" block onClick={() => router.push(`/cuenta/mensajes/${r.negocio.id}?op=${encodeURIComponent(r.numero)}`)}>{E2("Escribir al negocio", "Message the business")}</Button></div>}
      {cancelaReserva(r) && (
        <div className="flex flex-wrap items-center justify-center gap-[22px] py-1">
          {(pend || (ok && !r.chg && r.minutosFaltan > 0)) && <button type="button" onClick={() => tab(`&editar=${r.numero}&p=${r.p}&d=${Math.max(0, r.dia)}&h=${r.h}`)} className="inline-flex min-h-11 items-center text-[13px] font-bold text-action">{pend ? E2("Cambiar solicitud", "Change request") : E2("Cambiar reservación", "Change reservation")}</button>}
          <button type="button" onClick={() => { setWhy(""); setError(""); setCx(true); }} className="text-[13px] font-bold text-danger">{pend ? E2("Cancelar solicitud", "Cancel request") : E2("Cancelar reservación", "Cancel reservation")}</button>
        </div>
      )}
    </>
  );
  const cxD = r.cargoSiCancela !== null ? E2(`Ya pasó la hora para cancelar gratis. ${n} puede cobrarte ${dinero(r.cargoSiCancela)} a tu ${g?.tarjeta ?? "tarjeta"}. Antes tienes 48 horas para decir si no estás de acuerdo.`, `The free cancellation time has passed. ${n} can charge you ${dinero(r.cargoSiCancela)} to your ${g?.tarjeta ?? "card"}. You have 48 hours first to say if you disagree.`)
          : cxFree ? E2(`Cancelas gratis. ${n} libera la mesa para otra persona.`, `You cancel for free. ${n} frees the table for someone else.`)
          : E2(`Faltan menos de ${r.cxH} ${r.cxH === 1 ? "hora" : "horas"}: ${n} lo verá como cancelación tardía. No hay cargo.`, `Less than ${r.cxH} ${r.cxH === 1 ? "hour" : "hours"} left: ${n} will see it as a late cancellation. No charge.`);
  const cxSi = r.cargoSiCancela !== null ? E2(`Sí, cancelar con cargo de ${dinero(r.cargoSiCancela)}`, `Yes, cancel with a ${dinero(r.cargoSiCancela)} charge`) : E2("Sí, cancelar", "Yes, cancel");
  const cancelar = (
    <>
      <div className="font-display text-[18px] font-extrabold leading-[1.2] tracking-[-0.025em]">{pend ? E2("¿Cancelar tu solicitud?", "Cancel your request?") : E2("¿Cancelar tu reservación?", "Cancel your reservation?")}</div>
      <div className="mt-1.5 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/65">
        {cxD}
      </div>
      <div className="mt-3.5 font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{E2("¿POR QUÉ? · OPCIONAL", "WHY? · OPTIONAL")}</div>
      <div className="mt-[9px] flex flex-wrap gap-[7px]">{WHY.map(([k, a, b]) => <Chip key={k} variant={why === k ? "selected" : "filter"} onClick={() => setWhy(why === k ? "" : k)}>{es ? a : b}</Chip>)}</div>
      <div className="mt-3.5 flex flex-col gap-2">
        {fallo}
        <div className="flex"><Button variant="primary" block disabled={ocupado} onClick={() => hacer("cancelar", why || undefined, pend ? E2("Cancelaste tu solicitud.", "You cancelled your request.") : E2("Cancelaste tu reservación.", "You cancelled your reservation."))}>{cxSi}</Button></div>
        <div className="flex"><Button variant="secondary" block onClick={() => { setCx(false); setError(""); }}>{E2("No, mantenerla", "No, keep it")}</Button></div>
      </div>
    </>
  );
  const num = `${E2("RESERVACIÓN #", "RESERVATION #")}${r.numero}`;

  if (limpio) {
    const dia = dia12(r.ymd, r.dia, es), mesa = E2(`Mesa para ${r.p}, ${areaL(r.area).toLowerCase()}`, `Table for ${r.p}, ${areaL(r.area).toLowerCase()}`), cargo = r.cargoSiCancela;
    // Las palabras del dibujo por estado; lo que el dibujo no trae (no llegaste, la canceló el negocio) conserva lo de hoy.
    const [tN, dN] = pend ? [E2("Esperando respuesta", "Waiting for a reply"), E2("Te avisamos cuando contesten.", "We let you know when they reply.")]
      : ok ? [E2("Cita confirmada", "Booking confirmed"), holdT]
      : alt && r.alt ? [otroDia(r.alt) ? E2("Te proponen otro día", "They propose another day") : E2(`Te proponen ${/^1:/.test(hora(r.alt.h)) ? "la" : "las"} ${hora(r.alt.h)}`, `They propose ${hora(r.alt.h)}`), E2(`No pueden ${aT}.`, `They cannot do ${T}.`)]
      : r.st === "done" ? [E2("Terminada", "Done"), ""] : cxd ? [E2("Cancelada", "Cancelled"), g ? garTxt : E2("No se cobró nada.", "Nothing was charged.")] : [title, sub];
    return <ReservaNueva es={es} n={n} num={`${E2("Reservación #", "Reservation #")}${r.numero}`} yo={yoM ?? { nombre: r.quien, ini: r.quien.slice(0, 1), badge: "", tz: "" }} foto={cara} mesa={mesa} franja={franja} flash={flash} error={cx ? "" : error} ocupado={ocupado}
    estado={{ t: tN, d: `${ok && r.chgOk ? E2("Cambio confirmado. ", "Change confirmed. ") : ""}${dN}`, dia, hora: T }}
    sitio={r.negocio.alConfirmar ? "" : r.negocio.direccion ?? ""} llegar={acts.filter(([i]) => i === "pin").map(([, l, on]) => ({ l, on: on! }))[0] ?? null}
    oferta={espera.st === "ofrecida" ? { linea: `${dL}, ${T}, ${P(r.p)}`, d: ofD, tomar: () => router.push(`/n/${r.negocio.id}/reservar?hold=${espera.hold}`), no: () => enEspera("soltar", espera.id, E2("Soltamos la mesa para otra persona.", "We released the table for someone else.")) } : null}
    garantia={g?.st === "due" ? { monto: X, d: gCausa, nota, escribir: (t) => setNota(t.slice(0, 200)), no: () => hacer("noestoy", undefined, E2("Detuvimos el cobro. Lo mira To’Latino y te avisa.", "We put the charge on hold. To’Latino reviews it and lets you know.")) } : null}
    propuesta={alt && r.alt ? { t: `${otroDia(r.alt) ? "" : `${dia}, `}${propT(r.alt)}`, d: E2(`Te guardan esta opción ${hastaEl(r.alt.hasta, true)}; si no contestas, la solicitud se cierra.`, `They hold this option ${hastaEl(r.alt.hasta, false)}; if you don't reply, the request closes.`), si: altOps[0]![4], otra: altOps[1]![4], no: altOps[2]![4] } : null}
    otra={ok && r.prop ? { t: `${otroDia(r.prop) ? "" : `${dia}, `}${propT(r.prop)}`, d: propSub, no: E2(`Me quedo ${otroDia(r.prop) ? `${whenIn} ` : ""}${aT}`, `Keep ${otroDia(r.prop) ? `${dL}, ` : ""}${T}`),
      onSi: () => contestar(r.prop, true, listoL(r.prop!)), onNo: () => contestar(r.prop, false, E2(`Tu mesa sigue ${otroDia(r.prop!) ? `${whenIn} ` : ""}${aT}.`, `Your table stays ${otroDia(r.prop!) ? `${whenIn} ` : ""}at ${T}.`)) } : null}
    cambio={r.chg ? { no: r.chg.st === "no", t: `${diaL(r.chg.ymd, r.chg.dia, es, true)}, ${hora(r.chg.h)}, ${P(r.chg.p)}`, d: chgD, visto: () => hacer("chgvisto", undefined, "") } : null}
    horas={lost ? otras.map((h) => ({ t: hora(h), on: () => tab(`&p=${r.p}&d=${r.dia}&h=${h}`) })) : []}
    otros={lost ? otros.map((o) => ({ id: o.id, t: o.nombre, d: [o.r ? `★ ${o.r}` : "", o.mi != null ? `${o.mi} mi` : "", o.sub ?? ""].filter(Boolean).join(", "), foto: o.foto, h: hora(o.h), on: () => router.push(`/n/${o.id}?tab=rsv&p=${r.p}&d=${o.i}&h=${o.h}`) })) : []}
    espera={!lost ? null : espera.st === "anotada" ? { d: wD, on: () => enEspera("soltar", espera.id, E2("Saliste de la lista de espera.", "You left the waitlist.")) } : espera.st === "puede" ? { d: "", on: () => enEspera("anotar", undefined, E2("Te anotamos en la lista de espera.", "You're on the waitlist.")) } : null}
    tarde={lateOn ? { avisado: r.tarde ? E2(`Avisaste que llegas ${r.tarde} min tarde`, `You said you will be ${r.tarde} min late`) : "", hold: holdT, min: late, elegir: setLate, avisar: () => hacer("tarde", late, E2(`Avisamos a ${n}: llegas ${late} min tarde.`, `We told ${n}: you'll be ${late} min late.`)) } : null}
    filas={rows.filter(([k]) => !/^(PERSONAS|GUESTS|ÁREA|AREA)$/.test(k) && !(/^(A NOMBRE DE|NAME)$/.test(k) && !r.otro))} reglas={ok || pend ? pol.map(([, l]) => l.replaceAll(" ·· ", " ")) : []} ayuda={() => router.push(`/soporte?nuevo=1&tema=cita&op=${encodeURIComponent(r.numero)}`)}
    acciones={acts.filter(([i]) => i !== "pin" && i !== "phone").map(([i, l, on]) => ({ i, l, on: on! }))}
    sifui={r.siFuimos === "puede" ? () => hacer("sifuimos", undefined, E2(`Le dijimos a ${n} que sí fuiste.`, `We told ${n} you did come.`)) : null}
    otraVez={cxd || lost || r.st === "done" || r.st === "nos" ? () => tab(`&p=${r.p}`) : null} llamar={llamar}
    escribir={() => router.push(`/cuenta/mensajes/${r.negocio.id}?op=${encodeURIComponent(r.numero)}`)}
    cambiar={cancelaReserva(r) && (pend || (ok && !r.chg && r.minutosFaltan > 0)) ? { t: pend ? E2("Cambiar solicitud", "Change request") : E2("Cambiar la hora", "Change the time"), on: () => tab(`&editar=${r.numero}&p=${r.p}&d=${Math.max(0, r.dia)}&h=${r.h}`) } : null}
    cancelar={cancelaReserva(r) ? { d: cargo !== null ? E2(`Cargo de ${dinero(cargo)}`, `${dinero(cargo)} charge`) : pend ? E2("Gratis", "Free") : cxFree ? E2(`Gratis hasta ${r.cxH} h antes`, `Free up to ${r.cxH} h before`) : E2("No hay cargo", "No charge"), on: () => { setWhy(""); setError(""); setCx(true); } } : null}
    hoja={cx ? { x: E2(`${mesa} en ${n}, ${diaFrase(r.ymd, r.dia, es)}, ${T}.`, `${mesa} at ${n}, ${dia}, ${T}.`), cargo: cargo !== null ? dinero(cargo) : "$0", d: cxD, motivos: WHY.map(([k, a, b]) => ({ k, t: es ? a : b })), why, elegir: (k) => setWhy(why === k ? "" : k), error, si: cxSi,
      onSi: () => hacer("cancelar", why || undefined, pend ? E2("Cancelaste tu solicitud.", "You cancelled your request.") : E2("Cancelaste tu reservación.", "You cancelled your reservation.")), cerrar: () => { setCx(false); setError(""); } } : null} />;
  }

  return (
    <div data-pantalla="APP-NEG-RESERVA-ESTADO" className="min-h-dvh bg-paper pb-10 lg:px-[30px] lg:pb-[60px] lg:pt-[22px]">
      <div data-screen-label="APP-NEG-RESERVA-ESTADO · móvil" className="lg:hidden">
        <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3">
          <button type="button" aria-label={E2("Cerrar", "Close")} onClick={() => tab()} className="grid size-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
          <div className="min-w-0 flex-1"><div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{n}</div><div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{num}</div></div>
        </div>
        <div className="flex flex-col gap-3 px-4 pt-4">{franja}{oferta}{aviso}{principal(false)}{garantiaR}{propuesta}{otraHora}{cambio}{horasOtra}{otrosR}{esperaR}{linea}{tarde}{detalles}{recuerda}{botones}</div>
      </div>
      <div data-screen-label="APP-NEG-RESERVA-ESTADO · desktop" className="mx-auto hidden max-w-[1380px] lg:block">
        <button type="button" onClick={() => tab()} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} strokeWidth={2} />{`${E2("Volver a ", "Back to ")}${n}`}</button>
        <div className="mt-3 font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{num}</div>
        <div className="mt-4 grid items-start gap-x-12 gap-y-8 min-[1100px]:grid-cols-[minmax(0,1fr)_372px]">
          <div className="flex min-w-0 flex-col gap-3.5">{franja}{oferta}{aviso}{principal(true)}{garantiaR}{propuesta}{otraHora}{cambio}{horasOtra}{otrosR}{esperaR}{linea}{tarde}</div>
          <div className="flex flex-col gap-3.5 min-[1100px]:sticky min-[1100px]:top-[96px]">{detalles}{recuerda}{botones}</div>
        </div>
      </div>
      {cx && (
        <>
          <div data-screen-label="Reserva · cancelar" className="fixed inset-0 z-[90] lg:hidden">
            <button type="button" aria-label={E2("Cerrar", "Close")} onClick={() => { setCx(false); setError(""); }} className="absolute inset-0 bg-ink/50" />
            <div role="dialog" aria-modal="true" aria-label={E2("Cancelar la reservación", "Cancel the reservation")} className="absolute inset-x-0 bottom-0 rounded-t-[26px] bg-white px-5 pb-7 pt-3"><div className="mx-auto mb-4 h-1 w-[38px] rounded-full bg-ink/15" />{cancelar}</div>
          </div>
          <div data-screen-label="Reserva · cancelar · desktop" className="fixed inset-0 z-[90] hidden lg:block">
            <button type="button" aria-label={E2("Cerrar", "Close")} onClick={() => { setCx(false); setError(""); }} className="absolute inset-0 bg-ink/45" />
            <div role="dialog" aria-modal="true" aria-label={E2("Cancelar la reservación", "Cancel the reservation")} className="absolute left-1/2 top-[18vh] w-[460px] -translate-x-1/2 rounded-[22px] bg-white p-6 shadow-[0_30px_60px_-20px_rgba(11,14,18,.5)]">{cancelar}</div>
          </div>
        </>
      )}
    </div>
  );
}
