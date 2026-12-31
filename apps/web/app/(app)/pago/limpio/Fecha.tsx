"use client";
/* 30 dic (LV, MG) · Pagar algo para otro día, con el dibujo aprobado (interruptor cliente.limpio): la venta con fecha (Fogón) y el pastel a la medida. Solo pinta: la cuenta, los plazos,
   el reloj y lo que se cobra llegan hechos de PagarFogon.tsx y PagarPastel.tsx, los mismos que pintan la pantalla de hoy. */
import { OtraPropina } from "../../limpio/OtraPropina";
import { Foto } from "@tolatino/ui";
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, CampoLf, DiasLf, DiceLf, FilaLf, HorasLf, Ico, Kv, OpcionLf, UnaDeLf } from "@tolatino/ui/limpio-formas";
import { useState, type ReactNode } from "react";
import { LIM_NUM, leerDinero, malEscrito } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaLargo, horaPared } from "@/lib/encargos-comun";
import { verAviso } from "@/lib/ver-aviso";
import { conCentavos } from "../../limpio/dinero";
import { MetodoPago, tarjetaL, type ModoTarjeta, type Tarjeta } from "../MetodoPago";
import { TarjetasLimpias } from "./Tarjetas";
import "./fecha.css";

const DOW = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("Dom", "Sun"), E2("Lun", "Mon"), E2("Mar", "Tue"), E2("Mié", "Wed"), E2("Jue", "Thu"), E2("Vie", "Fri"), E2("Sáb", "Sat")]; };
export type HoraFecha = { id: string; fecha: string; hora: string; llena: boolean };
export type DatosPagoFecha = {
  es: boolean; pantalla: string; que: string; de: string; volver: () => void; reloj: { txt: string; total: number } | null;
  modo: { k: string; envio: string | null; elegir: (k: "pickup" | "delivery") => void } | null; dl: boolean;
  cuando: { horas: HoraFecha[]; dia: string; sel: string | null; onDia: (f: string) => void; onSel: (id: string) => void; falta: boolean } | null;
  fija: { t: string; d: string } | null; lugar: { t: string; d: string } | null; dir: { t: string; d: string; hay: boolean; ir: (() => void) | null } | null;
  lineas: { q: number; n: string; sum: string; p: string; foto: string | null }[]; mas: (() => void) | null;
  propina: { ops: { k: string; l: string; m: string }[]; k: string; otra: string; monto: string | null; elegir: (k: string) => void; ponerOtra: (t: string) => void } | null;
  pago: { tarjeta: Tarjeta | null; declinada: string | null; abrir: () => void; abierta: boolean; cerrar: () => void; tarjetas: Tarjeta[]; modo: ModoTarjeta | null; pk: string | null; nota: string; usar: (t: Tarjeta, nueva?: Tarjeta) => void } | null;
  avisame: { on: boolean; cambia: () => void } | null; cargos: [string, string][]; total: string | null; cancela: string | null; acepta: boolean; errores: (string | null)[]; aviso: string | null;
  boton: { t: string; m: string | null; off: boolean; onClick: () => void }; hojas: ReactNode;
};
export const RelojPago = ({ txt, l, total }: { txt: string; l: string; total: number }) => { const q = txt.split(":").reduce((a, x) => a * 60 + Number(x), 0); return <div role="timer" className="pf-reloj" data-poco={q < 120 ? "" : undefined}><Ico n="hora" s={20} /><span>{l} <b>{txt}</b></span>{total ? <u aria-hidden="true"><i style={{ width: `${Math.min(100, (q / total) * 100)}%` }} /></u> : null}</div>; };
export const AvisoArriba = ({ children }: { children: ReactNode }) => <div role="status" className="pf-toast">{children}</div>;
export function CuentaFecha({ cargos, total }: { cargos: [string, string][]; total: string | null /* null: todavía no se sabe, no se pinta */ }) {
  return <>{cargos.map(([k, v]) => <Kv key={k} k={k} v={conCentavos(v)} />)}{total == null ? null : <Kv total k="Total" v={conCentavos(total)} />}</>;
}
export function LineasFecha({ l }: { l: DatosPagoFecha["lineas"] }) {
  return <>{l.map((x, i) => <div className="lf-ren" key={i}>{x.foto ? <Foto src={x.foto} alt="" ancho={64} /> : <span className="lf-sinf"><Ic n="img" /></span>}<div><b>{x.q > 1 ? `${x.q} ` : ""}{x.n}</b>{x.sum ? <small>{x.sum}</small> : null}<small>{conCentavos(x.p)}</small></div></div>)}</>;
}

export function PagoConFecha(p: DatosPagoFecha) {
  const { es, dl, cuando: C, propina: P, pago: T } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), [otra, setOtra] = useState(false), lleno = E2("Lleno", "Full");
  const fechas = C ? [...new Set(C.horas.map((h) => h.fecha))] : [], b = p.boton;
  const boton = <button type="button" className={`lc-gde${b.m ? " lf-reparte" : ""}`} disabled={b.off} onClick={b.onClick}><span>{b.t}</span>{b.m ? <><span className="lc-oculto"> </span><span>{conCentavos(b.m)}</span></> : null}</button>;
  return (
    <div data-lc="" data-pantalla={p.pantalla} className="lf-raiz"><div className="lf-pag lf-media"><BarraLf t={E2("Pagar", "Checkout")} atrasL={E2("Volver", "Back")} onAtras={p.volver} />
      <div className="lf-dosc"><div className="lf-izq">
        <h2 className="lf-pn">{p.que}</h2><p className="lc-gris">{p.de}</p>
        {p.reloj ? <RelojPago txt={p.reloj.txt} total={p.reloj.total} l={E2("Te lo guardamos", "We’re holding it")} /> : null}
        {p.modo ? <UnaDeLf ancho l={E2("Cómo lo quieres", "How you want it")} ops={([["pickup", E2("Recoger", "Pickup")], ["delivery", "Delivery"]] as const).map(([k, t]) => ({ k, t, d: k === "pickup" ? E2("Gratis", "Free") : p.modo!.envio ?? undefined, on: p.modo!.k === k, onClick: () => p.modo!.elegir(k) }))} /> : null}
        {C ? <section data-cuando><h2>{dl ? E2("¿Cuándo te lo llevan?", "When should we deliver?") : E2("¿Cuándo recoges?", "When do you pick up?")}</h2>
          {fechas.length > 1 ? <DiasLf l={E2("Qué día", "Which day")} sel={C.dia} onSel={C.onDia} dias={fechas.map((f) => { const d = new Date(`${f}T12:00:00Z`), off = C.horas.filter((h) => h.fecha === f).every((h) => h.llena); return { id: f, dow: DOW(es)[d.getUTCDay()]!, num: String(d.getUTCDate()), off, nota: lleno, l: `${es ? diaLargo(f).es : diaLargo(f).en}${off ? E2(", lleno", ", full") : ""}` }; })} /> : null}
          {C.dia && fechas.length === 1 ? <p data-dia-elegido className="lc-gris">{(es ? diaLargo(C.dia).es.split(" de ")[0]! : diaLargo(C.dia).en).replace(/^./, (x) => x.toUpperCase())}</p> : null}
          <HorasLf l={E2("A qué hora", "What time")} sel={C.sel} onSel={C.onSel} horas={C.horas.filter((h) => h.fecha === C.dia).map((h) => ({ id: h.id, t: horaPared(h.hora), off: h.llena, ...(h.llena ? { nota: lleno } : {}) }))} />{C.falta ? <p role="alert" className="lf-err">{E2("Escoge la hora.", "Pick the time.")}</p> : null}</section> : null}
        <div className="lf-gru">
          {p.fija ? <FilaLf i="cal" t={p.fija.t} d={p.fija.d} /> : null}
          {p.lugar ? <FilaLf i="pin" t={p.lugar.t} d={p.lugar.d} /> : null}
          {p.dir ? <FilaLf i="pin" t={p.dir.t} d={p.dir.d || undefined} {...(p.dir.ir ? { onClick: p.dir.ir } : {})} /> : null}
        </div>
        <h2>{E2("Tu pedido", "Your order")}</h2><LineasFecha l={p.lineas} />
        {p.mas ? <button type="button" className="lc-lnk lf-agr" onClick={p.mas}><Ic n="mas" s={18} />{E2("Agregar algo más", "Add something else")}</button> : null}
        {T ? <><h2>{E2("Cómo pagas", "How you pay")}</h2><div className="lf-gru"><FilaLf i="tarj" data-screen-label="Checkout · tarjeta" t={T.tarjeta ? tarjetaL(T.tarjeta).replace(" ·· ", " ") : E2("Agregar tarjeta", "Add a card")} onClick={T.abrir}
          d={T.declinada && T.tarjeta?.pm === T.declinada ? <span className="lf-err">{E2("Tu banco la rechazó. Cambia de tarjeta.", "Your bank declined it. Change card.")}</span> : E2("Se cobra ahora", "You’re charged now")} der={<DiceLf>{T.tarjeta ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</DiceLf>} /></div></> : null}
        {P ? <section data-propina><h2>{E2("Propina", "Tip")}</h2><p className="lc-gris">{E2("Es para quien te lo lleva: el negocio se la paga.", "It is for your driver: the business pays it to them.")}</p><UnaDeLf l={E2("Propina al repartidor", "Driver tip")} ops={[...P.ops.map((o) => ({ k: o.k, t: o.l, d: conCentavos(o.m), on: P.k === o.k, onClick: () => P.elegir(o.k) })), { k: "otro", t: E2("Otra", "Other"), d: P.k === "otro" && P.monto ? conCentavos(P.monto) : undefined, on: P.k === "otro", onClick: () => setOtra(true) }]} /></section> : null}
        {p.avisame ? <div className="pf-avi"><OpcionLf caja tipo="checkbox" on={p.avisame.on} onCambio={p.avisame.cambia} t={E2("Avísame de los próximos Fogones", "Tell me about the next Fogones")} d={E2("Un aviso al día por negocio, como mucho.", "One notice a day per business, at most.")} /></div> : null}
      </div>
      <aside className="lf-lado"><h2>Total</h2><CuentaFecha cargos={p.cargos} total={p.total} />
        {p.errores.map((x) => (x ? <AvisoLf key={x} tono="ro" alerta caja={verAviso} t={x} /> : null))}
        {p.cancela || p.acepta ? <p className="lf-leg">{p.cancela}{p.acepta ? <span data-acepta-pedido>{p.cancela ? " " : ""}{E2("Al pagar aceptas los ", "By paying you accept To'Latino's ")}<a href="/terminos" target="_blank" rel="noopener">{E2("términos", "terms")}</a>{E2(" y la ", " and ")}<a href="/privacidad" target="_blank" rel="noopener">{E2("privacidad", "privacy policy")}</a>{E2(" de To'Latino.", ".")}</span> : null}</p> : null}
        <div className="lf-solo-c">{boton}</div></aside></div></div>
      <div className="lf-barra">{boton}</div>
      {otra && P ? <OtraPropina es={es} de={P.k === "otro" ? P.otra : ""} poner={P.ponerOtra} cierra={() => setOtra(false)} /> : null}
      {p.hojas}
      {T?.abierta && T.modo ? <MetodoPago es={es} tarjetas={T.tarjetas} sel={T.tarjeta?.pm ?? null} declinada={T.declinada} modo={T.modo} pk={T.pk} nota={T.nota} onClose={T.cerrar} onUsar={T.usar} Vista={TarjetasLimpias} /> : null}
      {p.aviso ? <AvisoArriba>{p.aviso}</AvisoArriba> : null}
    </div>);
}

/* Se acabó el reloj de una venta con fecha: lo que tenía, lo que queda y volver a guardarlo. */
export type DatosVencido = {
  es: boolean; dib: ReactNode; venta: string; dice: string; lineas: { p: string; q: number; n: string; foto: string | null; hay: string | null /* null: se agotó */; anotada: boolean; anotar: () => void }[];
  entero: boolean /* todavía hay de todo */; ocupado: boolean; apartar: (() => void) | null; volver: () => void; aviso: string | null;
};
export function VencidoLimpio(d: DatosVencido) {
  const E2 = (a: string, b: string) => dosIdiomas(d.es, a, b);
  return (
    <div data-lc="" data-pantalla="FOGON-VENCIDO" className="lf-raiz"><div className="lf-pag lf-media"><BarraLf t={E2("Se acabó el tiempo", "Time ran out")} atrasL={E2("Volver", "Back")} onAtras={d.volver} />
      <div className="pf-cab"><span>{d.dib}</span><div><small className="lc-gris">{d.venta}</small><h2 className="lf-gran">{E2("Soltamos lo que tenías", "We released your items")}</h2><p className="lc-gris">{d.dice}</p></div></div>
      <h2 className="pf-tsec">{E2("Lo que tenías", "What you had")}</h2>
      {d.lineas.map((l, i) => <div key={i} data-tenia={l.p} className="lf-ren pf-ren">{l.foto ? <Foto src={l.foto} alt="" ancho={64} /> : <span className="lf-sinf"><Ic n="img" /></span>}<div><b>{l.q > 1 ? `${l.q} ` : ""}{l.n}</b><small className={l.hay ? "lc-abi" : "lc-cer"}>{l.hay ?? E2("Se agotó", "Sold out")}</small></div>
        {l.hay ? null : <button type="button" className="lc-b2" aria-pressed={l.anotada} aria-label={l.anotada ? undefined : E2(`Avísame de ${l.n}`, `Notify me about ${l.n}`)} onClick={l.anotar}>{l.anotada ? E2("Te avisamos", "We’ll tell you") : E2("Avísame", "Notify me")}</button>}</div>)}
      <div className="pf-deci">{d.apartar ? <button type="button" className="lc-gde" disabled={d.ocupado} onClick={d.apartar}>{d.entero ? E2("Volver a guardarlo", "Hold it again") : E2("Guardar lo que queda", "Hold what’s left")}</button> : null}
        <button type="button" className={d.apartar ? "lc-b2" : "lc-gde"} onClick={d.volver}>{E2("Volver al Fogón", "Back to the Fogón")}</button></div>
    </div>{d.aviso ? <AvisoArriba>{d.aviso}</AvisoArriba> : null}</div>);
}
