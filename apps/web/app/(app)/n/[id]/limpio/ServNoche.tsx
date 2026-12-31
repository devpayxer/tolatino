"use client";
/* 30 dic (MG) · Noche en la página nueva: el cover de esta noche, la fila, la semana, las filas y la hoja (personas, mesa, lista). El gancho (useNoche) es el de Noche.tsx. */
import { coverTexto, filaCorta, filaCuando, hNoche, nocheCorta, precioNoche, usdN } from "@/lib/noche-comun";
import type { No } from "../Noche";
import { enFrase } from "./Comun";
import { Aviso, Caja, HojaSvc, PestServicio, Precio, Puntos, type FilaD } from "./PestServicio";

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
function Semana({ v }: { v: No }) {
  const { np, E2, nm, es } = v;
  if (!np.semana.length) return null;
  return (
    <div data-screen-label="Ficha · Noche · esta semana"><h3>{E2("Esta semana", "This week")}</h3>
      {np.semana.map((n) => <div key={n.fecha} data-noche={n.fecha} className="lcn-sv"><span><b>{n.artista ? nm(n.artista) : E2("Abierto", "Open")}</b><small>{[enFrase(nocheCorta(n.fecha, es)), n.cover == null ? "" : n.cover ? `cover ${usdN(n.cover)}` : E2("sin cover", "no cover"), n.nota ? nm(n.nota) : ""].filter(Boolean).join(", ")}</small></span>
        {n.href ? <button type="button" className="lc-b2" onClick={() => v.acc.ir(n.href!)}>{n.boletos ? E2("Boletos", "Tickets") : E2("Ver evento", "See event")}</button> : null}</div>)}
    </div>
  );
}
export function NoTabL({ v, desk }: { v: No; desk: boolean }) {
  const { E2, np } = v;
  const fila = (it: No["top"][number]): FilaD => ({ id: it.id, nombre: it.name, desc: it.desc, meta: it.meta, precio: it.price, foto: it.foto, cta: v.pro ? (/^(Reservar|Reserve)$/.test(it.btn) ? E2("Escoger", "Choose") : it.btn) : undefined,
    al: v.pro ? () => v.abrir(it.id, it.k) : undefined, ver: v.pro && it.k === "cover" ? () => v.abrir(it.id, "hoja") : undefined });
  const lic: [string, string][] = np.lic ? [["shield", E2("Licencia de licor verificada por To’Latino (PLCB)", "Liquor license verified by To’Latino (PLCB)")]] : [];
  return <PestServicio pantalla={desk ? "Ficha · esta noche · desktop" : "Ficha · esta noche"} es={v.es} arriba={<><Noche v={v} /><Semana v={v} /></>} notas={[...v.notes, ...lic]} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(fila) }))} />;
}

export function NoHojaL({ v }: { v: No }) {
  const { np, E2, es, nm } = v;
  if (!v.hoja) return null;
  const s = np.servicios.find((x) => x.id === v.hoja);
  if (!s) return null;
  const texto = v.secs.flatMap((x) => x.items).find((x) => x.id === s.id)?.desc ?? "";
  const P = precioNoche(s, es), e = np.noche, max = Math.min(10, s.pax ?? 10), pn = Math.min(v.pax, max);
  const pago = s.k === "lista" ? E2(`Anotarte no cobra nada. En la puerta pagas ${s.cents ? `${usdN(s.cents)} por persona` : "nada"} si llegas antes de las ${hNoche(s.until ?? 660)}; después, el cover normal.`, `Joining costs nothing. At the door you pay ${s.cents ? `${usdN(s.cents)} per person` : "nothing"} if you arrive before ${hNoche(s.until ?? 660)}; after that, the regular cover.`)
    : s.k === "cover" ? v.linea
    : s.gratis ? E2("La mesa es gratis: sin depósito y sin tarjeta.", "The table is free: no deposit and no card.")
    : `${s.dep ? E2(`Hoy se retiene el depósito de ${usdN(s.dep)}; se cobra cuando confirmen y se descuenta de tu cuenta. Si no confirman, se libera completo. `, `Today a ${usdN(s.dep)} deposit is held; it is charged when they confirm and comes off your bill. If they do not confirm, it is fully released. `) : E2("Sin depósito y sin tarjeta. ", "No deposit and no card. ")}${!s.hr && s.cents ? E2("El mínimo es consumo, no un cargo aparte.", "The minimum is spend, not an extra fee.") : ""}`;
  const app = np.booking && s.k !== "cover";
  const cta = s.k === "cover" ? E2("Cómo llegar", "Directions") : !app ? E2("Llamar al local", "Call the venue") : s.k === "lista" ? E2("Anotarme en la lista", "Join the list") : E2("Pedir la mesa", "Request the table");
  const go = () => { v.cerrar(); if (s.k === "cover") v.acc.llegar(); else if (!app) v.acc.llamar(); else v.acc.reservar(s.id, pn); };
  return (
    <HojaSvc es={es} pantalla="Servicio · Noche" t={nm(s.name)} foto={s.foto ?? np.negocio.foto} cerrar={v.cerrar} pie={{ k: P.s ? enFrase(P.s) : E2("Precio", "Price"), v: P.l, cta, al: go, ic: s.k === "cover" ? "pin" : !app ? "phone" : s.k === "lista" ? "check" : "drink" }}>
      <Precio v={P.l} s={P.s ? enFrase(P.s) : null} />
      {texto ? <p className="lc-gris">{texto}</p> : null}
      {s.k !== "cover" ? <div className="lcs-g" role="radiogroup" aria-label={E2("¿Cuántos van?", "How many are going?")}><h3>{E2("¿Cuántos van?", "How many are going?")}</h3><small>{E2("Elige 1", "Choose 1")}</small>
        <div className="lcs-envuelve">{Array.from({ length: max }, (_, i) => i + 1).map((n) => <button key={n} type="button" role="radio" className="lcs-num" aria-checked={pn === n} aria-label={String(n)} onClick={() => v.setPax(n)}>{n}</button>)}</div></div> : null}
      {e ? <Caja pantalla="Servicio · esta noche" t={enFrase(v.cuando)} v={coverTexto(e, es)} s={[`${e.edad}+`, np.vestimenta ? nm(np.vestimenta) : ""].filter(Boolean).join(", ")} /> : null}
      {s.inc.length > 0 ? <Caja t={E2("Incluye", "Includes")}><Puntos L={s.inc.map((z) => nm(z))} /></Caja> : null}
      <Aviso ic={s.k === "lista" ? "check" : "dollar"} t={pago} />
      {s.k !== "cover" && !app ? <small>{E2("Este local no toma listas ni mesas en To’Latino por ahora: llama al local.", "This venue is not taking lists or tables on To’Latino right now: call the venue.")}</small> : null}
    </HojaSvc>
  );
}
