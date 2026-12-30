"use client";
/* 30 dic (MG) · Reservar un viaje, mandar una caja o pedir una mudanza con el estilo nuevo, en una sola página: quiénes o qué va, el día y la hora, cómo se paga y qué pasa con tu dinero en cada caso.
   Como FlixBus (pasajeros, salida y precio a la vista) y uShip (fotos y a dónde va). Solo pinta: precios, salidas, reglas y envío salen de ViajeBooking.tsx. */
import type { ReactNode } from "react";
import { AvisoLf, CampoLf, CantidadLf, DiasLf, DiceLf, FilaLf, HorasLf, Kv, OpcionLf, SwitchLf, type DiaLf } from "@tolatino/ui/limpio-formas";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { claveL, comas, DatosL } from "../../../../limpio/Estado";
import { MarcoPedir, OpcL } from "../../../../limpio/Pedir";
import { FotosL } from "../../limpio/FotosL";

export type CuantosV = { t: string; d: string; n: number; menos: () => void; mas: () => void };
export type CampoV = { k: string; l: string; ph: string; max: number; tipo: string; v: string; pon: (x: string) => void };
export function ReservarViajeL(p: { es: boolean; t: string; volver: () => void; svc: { t: string; d: string; foto: string | null }; linea: string; cuantosL: string | null; cuantos: CuantosV[]; nino: { on: boolean; cambia: () => void } | null; maletas: { d: string; extra: CuantosV | null } | null;
  fotos: { L: { id: string; url: string }[]; subiendo: boolean; subir: (f: File | undefined) => void; quitar: (id: string) => void } | null; lugar: { l: string; dirs: { id: string; t: string; d: string; on: boolean; off: boolean; al: () => void }[]; otraL: string; otra: () => void } | null; dest: CampoV[] | null; prohibido: { on: boolean; cambia: () => void } | null; drop: CampoV | null;
  dias: DiaLf[]; dia: string; onDia: (id: string) => void; horaL: string; horas: { id: string; t: string; off?: boolean }[]; hora: string | null; onHora: (t: string) => void; quedan: string | null; sinHoras: string; nota: string; onNota: (x: string) => void;
  filas: [string, string][]; lineas: { label: string; value: string }[]; totalL: string; total: string; pagos: { label: string; sub: string; value: string }[]; tarjeta: { t: string; d: string; dice: string; abrir: () => void } | null; casos: { t: string; L: [string, string][]; pie: string } | null; falta: string; error: string | null; boton: string; ocupado: boolean; enviar: () => void; capas: ReactNode }) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const cuenta = (c: CuantosV) => <div key={c.t} className="pd-sn"><b>{c.t}{c.d ? <small className="sl-sub">{comas(c.d)}</small> : null}</b><CantidadLf q={c.n} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} onMenos={c.menos} onMas={c.mas} /></div>;
  const campo = (c: CampoV) => <CampoLf key={c.k} l={enFrase(c.l)} type={c.tipo} value={c.v} maxLength={c.max} placeholder={c.ph} onChange={(e) => c.pon(e.target.value)} />;
  return <MarcoPedir es={es} pantalla="APP-NEG-TRANS-RESERVA" etqBarra="Reserva · barra" t={p.t} volver={p.volver} svc={p.svc} gratis={{ t: E2("Tu resumen", "Your summary"), d: p.linea }} como={[]} falta={p.falta ? [p.falta] : []} error={p.error} boton={p.boton} ocupado={p.ocupado} enviar={p.enviar} capas={p.capas}
    cuenta={<><DatosL L={p.filas.map(([k, v]) => [claveL(k), v === "—" ? E2("Sin escoger", "Not chosen") : v])} /><div data-screen-label="Reserva · pago" className="sl-otro"><h2>{E2("Precio cerrado", "Fixed price")}</h2>{p.lineas.map((x) => <Kv key={x.label} k={comas(x.label)} v={x.value} />)}<Kv total k={enFrase(p.totalL)} v={p.total} /></div></>}>
    {p.cuantosL ? <h2>{p.cuantosL}</h2> : null}{p.cuantos.map(cuenta)}
    {p.nino ? <SwitchLf t={E2("Asiento de niño", "Child seat")} d={E2("Sin costo.", "Free.")} on={p.nino.on} onCambio={p.nino.cambia} /> : null}
    {p.maletas ? <><h2>{E2("Maletas", "Bags")}</h2><p className="pd-no">{p.maletas.d}</p>{p.maletas.extra ? cuenta(p.maletas.extra) : null}</> : null}
    {p.fotos ? <><h2>{E2("Fotos", "Photos")}</h2><p className="pd-no">{E2("Cuartos, muebles grandes y escaleras. Con fotos el precio es cerrado.", "Rooms, large furniture and stairs. With photos the price is fixed.")}</p><FotosL es={es} fotos={p.fotos.L} max={6} subiendo={p.fotos.subiendo} subir={p.fotos.subir} quitar={p.fotos.quitar} /></> : null}
    {p.lugar ? <><h2>{p.lugar.l}</h2><div role="radiogroup" aria-label={E2("Dónde te recogen", "Pickup")}>{p.lugar.dirs.map((d) => <OpcionLf key={d.id} tipo="radio" nombre="viaje-dir" on={d.on} off={d.off} onCambio={d.al} t={d.t} d={d.d} />)}</div><div className="lf-gru"><FilaLf i="casa" t={p.lugar.otraL} onClick={p.lugar.otra} /></div></> : null}
    {p.dest ? <div data-screen-label="Envío · destinatario"><h2>{E2("¿Quién la recibe?", "Who receives it?")}</h2><p className="pd-no">{E2("Solo lo ven tú y el negocio, para entregarla.", "Only you and the business see it, to deliver it.")}</p>{p.dest.map(campo)}
      {p.prohibido ? <SwitchLf aria-label={E2("Lo que no se puede mandar", "What can’t be shipped")} t={E2("No lleva nada de lo que no se puede mandar", "It has nothing that can’t be shipped")} d={E2("Armas, municiones, drogas, dinero en efectivo, líquidos inflamables, baterías sueltas y comida fresca.", "Weapons, ammunition, drugs, cash, flammable liquids, loose batteries and fresh food.")} on={p.prohibido.on} onCambio={p.prohibido.cambia} /> : null}</div> : null}
    {p.drop ? campo(p.drop) : null}
    <h2>{E2("¿Qué día?", "Which day?")}</h2><DiasLf l={E2("Día", "Day")} dias={p.dias} sel={p.dia} onSel={p.onDia} />
    {p.horas.some((x) => !x.off) ? <><h2>{p.horaL}</h2><HorasLf l={p.horaL} horas={p.horas} sel={p.hora} onSel={p.onHora} />{p.quedan ? <p className="lf-leg">{comas(p.quedan)}</p> : null}</> : <AvisoLf t={p.sinHoras} />}
    <h2>{E2("Nota", "Note")} <OpcL es={es} /></h2><CampoLf oculta area rows={2} l={E2("Nota", "Note")} value={p.nota} onChange={(e) => p.onNota(e.target.value)} ayuda={p.nota.length > 150 ? `${p.nota.length} / 200` : undefined} placeholder={E2("Ej.: llevo un coche de bebé", "E.g. I'm bringing a stroller")} />
    <h2>{E2("Cómo se paga", "How you pay")}</h2>{p.pagos.map((x) => <Kv key={x.label} k={<>{comas(x.label)}<small className="sl-sub">{x.sub}</small></>} v={x.value} />)}
    {p.tarjeta ? <div className="lf-gru" data-screen-label="Reserva · método de pago"><FilaLf i="tarj" t={p.tarjeta.t.replace(" ·· ", " ")} d={p.tarjeta.d} onClick={p.tarjeta.abrir} der={<DiceLf>{p.tarjeta.dice}</DiceLf>} /></div> : null}
    {p.casos ? <section data-screen-label="Reserva · tu dinero"><h2>{enFrase(p.casos.t)}</h2><DatosL L={p.casos.L} /><p className="lf-leg">{p.casos.pie}</p></section> : null}
    <p data-avisos-viaje="" className="lf-leg">{E2("En Avisos te decimos cuando confirman, cuando sale y si va tarde.", "In Alerts we tell you when they confirm, when it leaves and if it is late.")}</p>
  </MarcoPedir>;
}
