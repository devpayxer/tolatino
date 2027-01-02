"use client";
/* 30 dic (MG) · Noche en la página nueva: el cover de esta noche, la fila, la semana, las filas y la hoja (lista, mesa, entrada). El gancho (useNoche) es el de Noche.tsx. */
import Link from "next/link";
import { mayu } from "@tolatino/ui/limpio-cliente";
import { useState } from "react";
import { masDias } from "@/lib/fe-comun";
import { coverTexto, dia3Noche, diaNoche, filaCorta, filaCuando, hNoche, precioNoche, usdN } from "@/lib/noche-comun";
import type { No } from "../Noche";
import { enFrase } from "./Comun";
import { Caja, HojaSvc, PestServicio, type FilaD } from "./PestServicio";
import { Cabeza, coma, Kaj, Leg, Lista } from "./ServInsc";

function Noche({ v }: { v: No }) {
  const { np, E2, nm } = v, e = np.noche, f = np.fila;
  if (np.porFecha) return null;
  const up = np.hoy === "aun" && np.abre != null ? E2(`Aún no abre, abre a las ${hNoche(np.abre)}`, `Not open yet, opens at ${hNoche(np.abre)}`) : np.hoy === "cerrado" ? E2("Hoy no abre", "Closed tonight") : "";
  if (!e) return <Caja pantalla="Ficha · Noche · sin publicar" s={E2("Aún no publica el cover en To’Latino: pregúntalo en la puerta.", "No cover posted on To’Latino yet: ask at the door.")} />;
  return (
    <div className="lcs-resp">
      <Caja oscuro pantalla="Ficha · Noche · esta noche" t={`${enFrase(v.cuando)}, cover`} v={coverTexto(e, v.es)} s={[`${e.edad}+`, np.nota ? nm(np.nota) : ""].filter(Boolean).join(", ")}>
        {np.vestimenta ? <p>{E2("Código: ", "Dress code: ")}{nm(np.vestimenta)}</p> : null}<small>{E2("Lo publica el local; es lo que pagas en la puerta", "Posted by the venue; it is what you pay at the door")}</small></Caja>
      <Caja pantalla="Ficha · Noche · la fila" t={E2("La fila", "The line")} v={f ? filaCorta(f, v.es) : "—"} s={f ? filaCuando(f, v.es) : E2("El local todavía no ha puesto la fila. Sale en vivo desde que abren.", "The venue has not posted the line yet. It shows live from opening.")}>{up ? <small>{up}</small> : null}</Caja>
    </div>
  );
}
const dowDe = (f: string) => new Date(`${f}T12:00:00Z`).getUTCDay();
const porFechaL = (v: No) => v.E2("Trabaja por fecha: pide la tuya y te mandan el precio por escrito.", "Works by date: ask for yours and get the price in writing.");
/* «Esta semana»: la tira de días y lo de la noche escogida. El servidor manda las noches que abre de aquí a siete días; las de en medio que faltan son las que no abre. */
export function SemanaDeNoche({ v }: { v: No; ir: (tab: string) => void }) {
  const { np, E2, nm, es } = v, S = np.semana, [sel, setSel] = useState<string | null>(null), e = np.noche;
  if (!S.length) return null;
  const hoy = e?.cuando === "hoy" ? e.fecha : e?.cuando === "manana" ? masDias(e.fecha, -1) : null, ini = hoy ?? S[0]!.fecha, fin = hoy ? masDias(hoy, 6) : S[S.length - 1]!.fecha, D: string[] = [];
  for (let f = ini; f <= fin && D.length < 7; f = masDias(f, 1)) D.push(f);
  const f0 = sel && D.includes(sel) ? sel : D[0]!, n = S.find((x) => x.fecha === f0), sig = S.find((x) => x.fecha > f0), dow = dowDe(f0);
  const lista = np.lista ? np.servicios.find((x) => x.k === "lista" && (!x.dows.length || x.dows.includes(dow))) : undefined, ev = n?.href ? np.servicios.find((x) => x.ev === n.href && x.evDesde != null) : undefined;
  const cover = !n || n.cover == null ? "" : !n.cover ? E2("Sin cover", "No cover") : `${E2(`${usdN(n.cover)} en la puerta`, `${usdN(n.cover)} at the door`)}${e?.after && e.fecha === f0 ? E2(`, ${usdN(e.after.cents)} después de las ${hNoche(e.after.min)}`, `, ${usdN(e.after.cents)} after ${hNoche(e.after.min)}`) : ""}`;
  const conL = n?.cover && lista?.until != null ? E2(`Con la lista, ${lista.cents ? usdN(lista.cents) : "gratis"} hasta las ${hNoche(lista.until)}`, `With the list, ${lista.cents ? usdN(lista.cents) : "free"} until ${hNoche(lista.until)}`) : "";
  const bol = n?.boletos ? (ev ? E2(`Boletos desde ${usdN(ev.evDesde!)} en Eventos`, `Tickets from ${usdN(ev.evDesde!)} in Events`) : E2("Boletos en Eventos", "Tickets in Events")) : "";
  const t = !n ? E2("No abre", "Closed") : n.artista ? nm(n.artista) : e?.fecha === f0 && np.nota ? nm(np.nota) : E2("Abierto", "Open"), s = !n ? (sig ? E2(`Vuelven el ${diaNoche(dowDe(sig.fecha), true)}`, `Back on ${diaNoche(dowDe(sig.fecha), false)}`) : "") : [bol, cover, conL, n.nota ? nm(n.nota) : ""].filter(Boolean).join(". ");
  /* La misma puerta que la hoja: con la app, a su página de pedir; si el local no toma listas aquí, la hoja lo dice. */
  const b = !n ? null : n.href ? { l: n.boletos ? E2("Boletos", "Tickets") : E2("Ver evento", "See event"), href: n.href } : lista && v.pro ? { l: E2("Anotarme", "Join the list"), al: () => (np.booking ? v.acc.reservar(lista.id, Math.min(v.pax, 10, lista.pax ?? 10)) : v.abrir(lista.id, "hoja")) } : null;
  return <Kaj t={E2("Esta semana", "This week")} pantalla="Ficha · Noche · esta semana">
    <div className="lcs-noc">{D.map((f) => <button key={f} type="button" data-noche={f} aria-pressed={f === f0} onClick={() => setSel(f)}><small>{f === hoy ? E2("Hoy", "Today") : mayu(dia3Noche(dowDe(f), es))}</small><b>{Number(f.slice(8))}</b></button>)}</div>
    <div className="lcs-res2" role="status"><p><b>{coma(t)}</b>{s ? <small>{s}</small> : null}</p>{!b ? null : "href" in b ? <Link className="lc-b1" href={b.href!} prefetch={false}>{b.l}</Link> : <button type="button" className="lc-b1" onClick={b.al}>{b.l}</button>}</div>
  </Kaj>;
}
const precioNo = (t: string) => t.replace(/\/hora$/, " la hora").replace(/\/hr$/, " an hour");
/* La caja «Hoy»: cuánto es el cover de la próxima noche que abre. */
export function hoyNoche(v: No): string {
  const { np, E2, es } = v, e = np.porFecha ? null : np.noche; if (!e) return "";
  const D = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"], N = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], q = e.cuando === "hoy" ? E2("Hoy", "Tonight") : e.cuando === "manana" ? E2("Mañana", "Tomorrow") : es ? `El ${D[e.dow]}` : N[e.dow]!;
  return e.cover ? E2(`${q} el cover es ${usdN(e.cover)}`, `${q}: ${usdN(e.cover)} cover`) : E2(`${q} no hay cover`, `${q}: no cover`);
}
export const filaNoche = (v: No) => (it: No["top"][number]): FilaD => ({ id: it.id, nombre: coma(it.name), desc: coma(it.desc), meta: v.pro && it.k !== "evento" ? undefined : it.meta, precio: precioNo(it.price), foto: it.foto, al: v.pro ? () => v.abrir(it.id, "hoja") : undefined });
export function NoTabL({ v, desk }: { v: No; desk: boolean }) {
  const { E2, np, pro } = v;
  /* Toda la fila abre su hoja; la noche con boletos lleva a su evento. Lo que va con el precio (depósito, hasta cuántos) está en la hoja; sin hoja (Free), sigue en la fila. */
  const fila = filaNoche(v);
  const lic: [string, string][] = np.lic ? [["shield", E2("Licencia de licor verificada por To’Latino (PLCB)", "Liquor license verified by To’Latino (PLCB)")]] : [];
  return <div className="lcs-its"><PestServicio pantalla={desk ? "Ficha · esta noche · desktop" : "Ficha · esta noche"} es={v.es} arriba={pro ? null : <Noche v={v} />} notas={[...(pro ? [] : v.notes), ...lic]} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(fila) }))}
    despues={<Leg>{np.porFecha ? porFechaL(v) : E2("El cover y lo que consumes se pagan en el local. To’Latino no los cobra.", "The cover and what you order are paid at the venue. To’Latino does not charge them.")}</Leg>} /></div>;
}

export function NoHojaL({ v }: { v: No }) {
  const { np, E2, es, nm } = v;
  if (!v.hoja) return null;
  const s = np.servicios.find((x) => x.id === v.hoja);
  if (!s) return null;
  const texto = v.secs.flatMap((x) => x.items).find((x) => x.id === s.id)?.desc ?? "";
  const P = precioNoche(s, es), e = np.noche, f = np.fila, fecha = s.k === "fecha", pn = Math.min(v.pax, 10, s.pax ?? 10);
  const pago = s.k === "lista" ? E2(`Anotarte no cobra nada. En la puerta ${s.cents ? `pagas ${usdN(s.cents)} por persona` : "no pagas nada"} si llegas antes de las ${hNoche(s.until ?? 660)}; después, el cover normal.`, `Joining costs nothing. At the door you pay ${s.cents ? `${usdN(s.cents)} per person` : "nothing"} if you arrive before ${hNoche(s.until ?? 660)}; after that, the regular cover.`)
    : s.k === "cover" ? v.linea
    : fecha ? porFechaL(v)
    : s.gratis ? E2("La mesa es gratis: sin depósito y sin tarjeta.", "The table is free: no deposit and no card.")
    : `${s.dep ? E2(`Hoy se retiene el depósito de ${usdN(s.dep)}; se cobra cuando confirmen y se descuenta de tu cuenta. Si no confirman, se libera completo. `, `Today a ${usdN(s.dep)} deposit is held; it is charged when they confirm and comes off your bill. If they do not confirm, it is fully released. `) : E2("Sin depósito y sin tarjeta. ", "No deposit and no card. ")}${!s.hr && s.cents ? E2("El mínimo es consumo, no un cargo aparte.", "The minimum is spend, not an extra fee.") : ""}`;
  const app = np.booking && s.k !== "cover";
  const cta = s.k === "cover" ? E2("Cómo llegar", "Directions") : fecha ? E2("Pedir fecha", "Ask for a date") : !app ? E2("Llamar al local", "Call the venue") : s.k === "lista" ? E2("Anotarme", "Join the list") : E2("Pedir la mesa", "Request the table");
  const go = () => { v.cerrar(); if (s.k === "cover") v.acc.llegar(); else if (fecha) v.acc.escribir(s.id); else if (!app) v.acc.llamar(); else v.acc.reservar(s.id, pn); };
  const kv: [string, string][] = !e || fecha ? [] : [[`Cover, ${enFrase(v.cuando).toLowerCase()}`, coma(coverTexto(e, es))], [E2("Edad", "Age"), E2(`${e.edad} o más`, `${e.edad} or older`)], ...(np.vestimenta ? [[E2("Código", "Dress code"), nm(np.vestimenta)] as [string, string]] : []), ...(f ? [[E2("La fila", "The line"), `${filaCorta(f, es)}. ${coma(filaCuando(f, es))}`] as [string, string]] : [])];
  return (
    <HojaSvc es={es} pantalla="Servicio · Noche" t={coma(nm(s.name))} foto={s.foto ?? np.negocio.foto} cerrar={v.cerrar} pie={{ cta, al: go }}>
      <Cabeza d={coma(texto)} p={precioNo(P.l)} s={[P.s ? enFrase(P.s) : "", s.dows.length ? E2(`solo ${s.dows.map((d) => dia3Noche(d, true)).join(", ")}`, `only ${s.dows.map((d) => dia3Noche(d, false)).join(", ")}`) : ""].filter(Boolean).join(", ")} />
      <Lista t={E2("Incluye", "Includes")} L={s.inc.map((z) => nm(z))} />
      {kv.length ? <dl className="lcs-akv" data-screen-label="Servicio · esta noche">{kv.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl> : null}
      <Leg>{pago}</Leg>
      {e && !fecha ? <Leg>{E2("Con licencia, pasaporte o ID del estado vigente. Sin identificación no entras, aunque estés en la lista.", "With a valid license, passport or state ID. No ID, no entry, even if you are on the list.")}</Leg> : null}
      {s.k !== "cover" && !fecha && !app ? <Leg>{E2("Este local no toma listas ni mesas en To’Latino por ahora: llama al local.", "This venue is not taking lists or tables on To’Latino right now: call the venue.")}</Leg> : null}
    </HojaSvc>
  );
}
