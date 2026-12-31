"use client";
/* 30 dic (MG) · El plan de quien se apuntó, con el dibujo aprobado (interruptor cliente.limpio). Solo pinta: los estados, los montos y lo que se puede hacer llegan de p/[id]/MiPlan.tsx. */
import { Foto } from "@tolatino/ui";
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { CantidadLf, DiceLf, EstadoLf, FilaLf, Kv } from "@tolatino/ui/limpio-formas";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { MetodoPago, type Tarjeta } from "../../pago/MetodoPago";
import { TarjetasLimpias } from "../../pago/limpio/Tarjetas";
import type { Pago } from "../piezas";
import { Lista, Raiz } from "./Comun";

type Bi = { es: string; en: string };
type Platos = { nombre: Bi; foto: string | null; n: number }[];

/* La cabecera de un estado: la misma firma que la de hoy (k, t, s y sus botones). La primera lleva la foto; las que sigan se ven como avisos (semana.css). */
export function CabPlan({ k, t, s, de, foto, children }: { k: string; t: string; s: string; de?: string; foto?: string; children?: ReactNode }) {
  return <div className="sm-cab"><div className="sm-cabf">{foto ? <Foto src={foto} alt="" sizes="(min-width: 1024px) 700px, 100vw" /> : null}<div>{de ? <small className="sm-de">{de}</small> : null}{k ? <span className="lf-est sm-k">{k}</span> : null}<h2>{t}</h2><p>{s}</p></div></div>{children}</div>;
}

export type FilaSemana = { id: string; etiqueta: string; dia: string; texto: string; tag?: [string, string]; liga: { t: string; on: () => void } | null; bot: { t: string; on: () => void } | null };
export type DatosPlan = {
  es: boolean; pantalla: string; titulo: string; volver: () => void; atras: string; aviso: string | null; ocupado: boolean;
  cabs: ReactNode; deci: ReactNode; cobrando: { foto: string; m: string; d: string } | null;
  listas: { key: string; t: string; platos: Platos; ver: (() => void) | null; nota?: string | null }[]; semanas: FilaSemana[];
  pausar: (() => void) | null; tarjeta: { t: string; d: string; accion: string; on: () => void } | null; escribir: () => void; terminar: { etiqueta: string; on: () => void } | null; confirmar: ReactNode;
  lado: { t: string; kv: [string, string][]; total: [string, string] | null; notas: string[] } | null;
  pausa: { n: number; max: number; rango: string /* qué semanas quedan sin comida */; onN: (d: number) => void; boton: ReactNode; cerrar: () => void } | null;
  hoja: { pago: NonNullable<Pago>; sel: string; nota: string; usar: (t: Tarjeta) => void; cerrar: () => void } | null;
};

export function PlanLimpio(d: DatosPlan) {
  const E2 = (a: string, b: string) => dosIdiomas(d.es, a, b);
  const grupo = d.pausar || d.tarjeta || d.terminar;
  return (
    <Raiz es={d.es} pantalla={d.pantalla} titulo={d.titulo} volver={d.volver} atras={d.atras} aviso={d.aviso}
      hojas={<>
        {d.pausa ? <Hoja data-pantalla="SEMANA-PAUSAR" t={E2("¿Cuántas semanas?", "How many weeks?")} cerrarL={E2("Cerrar", "Close")} onCerrar={d.pausa.cerrar} pie={d.pausa.boton}>
          <div className="lf-fsw"><span>{E2("Semanas", "Weeks")}<small className="lc-gris">{E2(`Hasta ${d.pausa.max}`, `Up to ${d.pausa.max}`)}</small></span>
            <CantidadLf q={d.pausa.n} menosL={E2("Menos semanas", "Fewer weeks")} masL={E2("Más semanas", "More weeks")} offMenos={d.pausa.n <= 1} offMas={d.pausa.n >= d.pausa.max} onMenos={() => d.pausa!.onN(-1)} onMas={() => d.pausa!.onN(1)} /></div>
          <p>{d.pausa.rango}</p><p className="lc-gris">{E2("Sin comida ni cobros. Al terminar te preguntamos si sigues. Si no respondes, no se cobra nada.", "No meals, no charges. When it ends, we ask if you want to continue. If you don’t reply, nothing is charged.")}</p></Hoja> : null}
        {d.confirmar}
        {d.hoja ? <MetodoPago es={d.es} tarjetas={d.hoja.pago.tarjetas} sel={d.hoja.sel} declinada={null} modo={d.hoja.pago.modo} pk={d.hoja.pago.pk} guardarSiempre nota={d.hoja.nota} onClose={d.hoja.cerrar} onUsar={d.hoja.usar} Vista={TarjetasLimpias} /> : null}
      </>}
      lado={d.lado ? <><h2>{d.lado.t}</h2>{d.lado.kv.map(([k, v]) => <Kv key={k} k={k} v={v} />)}{d.lado.total ? <Kv total k={d.lado.total[0]} v={d.lado.total[1]} /> : null}{d.lado.notas.map((x) => <p key={x} className="lf-leg">{x}</p>)}</> : undefined}>
      {d.cabs}
      {d.deci ? <div className="sm-deci">{d.deci}</div> : null}
      {d.cobrando ? <div className="sm-cob"><Foto src={d.cobrando.foto} alt="" ancho={64} /><span><b>{d.cobrando.m}</b><small>{d.cobrando.d}</small></span></div> : null}
      {d.listas.map((l) => (l.platos.length ? <section key={l.key}><h2>{l.t}</h2><Lista es={d.es} platos={l.platos} />{l.nota ? <p className="lf-leg">{l.nota}</p> : null}{l.ver ? <button type="button" className="lc-b2 sm-gr2" disabled={d.ocupado} onClick={l.ver}>{E2("Ver el pedido", "See the order")}</button> : null}</section> : null))}
      {d.semanas.length ? <section><h2>{E2("Las que siguen", "Coming up")}</h2>{d.semanas.map((x) => (
        <div key={x.id} className="sm-sem" aria-label={x.etiqueta} role="group"><div><b>{x.dia}</b><small>{x.texto}</small>{x.liga ? <button type="button" className="lc-lnk" disabled={d.ocupado} onClick={x.liga.on}>{x.liga.t}</button> : null}</div>
          {x.bot ? <button type="button" className="lc-b2" disabled={d.ocupado} onClick={x.bot.on}>{x.bot.t}</button> : x.tag ? <EstadoLf tono={x.tag[1] === "signal" ? "ok" : ""}>{x.tag[0].charAt(0) + x.tag[0].slice(1).toLowerCase()}</EstadoLf> : null}</div>))}</section> : null}
      <section><h2>{E2("Tu plan", "Your plan")}</h2><div className="lf-gru sm-gru">
        {d.pausar ? <FilaLf i="hora" etiqueta={E2("Pausar", "Pause")} t={E2("Pausar", "Pause")} d={E2("De 1 a 8 semanas", "From 1 to 8 weeks")} onClick={d.pausar} /> : null}
        {d.tarjeta ? <FilaLf i="tarj" t={d.tarjeta.t} d={d.tarjeta.d} off={d.ocupado} onClick={d.tarjeta.on} der={<DiceLf>{d.tarjeta.accion}</DiceLf>} /> : null}
        <FilaLf i="msj" t={E2("Escribir al negocio", "Message the business")} off={d.ocupado} onClick={d.escribir} />
        {d.terminar ? <FilaLf i="x" etiqueta={d.terminar.etiqueta} t={E2("Terminar mi plan", "End my plan")} d={grupo ? E2("Cuando quieras, sin costo", "Anytime, no cost") : undefined} onClick={d.terminar.on} /> : null}
      </div></section>
    </Raiz>);
}

/* «¿Terminar tu plan?»: en hoja, con el mismo diálogo y los mismos dos botones de hoy. */
export function Confirmar({ es, extra, ocupado, si, no }: { es: boolean; extra: string; ocupado: boolean; si: () => void; no: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return <Hoja t={E2("¿Terminar tu plan?", "End your plan?")} cerrarL={E2("Cerrar", "Close")} onCerrar={no}>
    <div role="alertdialog" aria-label={E2("Terminar mi plan", "End my plan")} className="sm-dialogo"><p>{E2("No se te cobra más.", "You won’t be charged again.")}{extra}</p>
      <div className="sm-deci"><button type="button" className="lc-gde" disabled={ocupado} onClick={si}>{E2("Sí, terminar", "Yes, end it")}</button><button type="button" className="lc-b2" onClick={no}>{E2("Dejarlo", "Keep it")}</button></div></div></Hoja>;
}
