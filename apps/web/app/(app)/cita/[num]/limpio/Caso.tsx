"use client";
/* Tu trámite dentro de Tu cita, con el dibujo aprobado: el total por escrito, el cambio de precio y las salidas. Lo que se puede y lo que se dice lo decide CasoPro.tsx. */
import { AvisoLf, Kv, OpcionLf } from "@tolatino/ui/limpio-formas";
import type { CitaVista } from "@/lib/citas";
import { usd as dinero } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { conGob, gobDe } from "@/lib/pro-camino";
import { MOT_CAMBIO, MOT_CLIENTE, type MotCliente } from "@/lib/pro-comun";
import type { TotalVista } from "@/lib/total-escrito";
import { frase } from "./comun";

type Textos = { legalT: string; fechaT: string; noSigueT: string; siEstuveT: string; siEstuveD: string; cerrarD: string };
type P = {
  es: boolean; p: NonNullable<CitaVista["pro"]>; quien: string; abierta: boolean; contratado: boolean; fin: boolean; porOficina: boolean; conAcuerdo: boolean; ocupado: boolean; antes: number; xOk: number[]; marcarExtra: (l: number[]) => void;
  gob: (z: TotalVista) => string[][]; total: (z: TotalVista) => number; nadaT: (z: TotalVista) => string; cierra: boolean; setCierra: (v: boolean) => void; mot: MotCliente | null; setMot: (m: MotCliente) => void; copia: boolean; setCopia: (v: boolean) => void;
  cotizando: boolean; puedeCerrar: boolean; llamar: () => void; ir: (r: string) => void; textos: Textos; siEstuve: () => void; aceptarCambio: () => void; noCambio: () => void; contratar: () => void; noContratar: () => void; cerrarCaso: () => void;
};

export function CasoLimpio(x: P) {
  const { es, p, quien, abierta, contratado, textos: T, ocupado, xOk } = x, E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const t = p.total, cambio = t?.cambio ?? null;
  const gde = (l: string, on: () => void, off = ocupado) => <button type="button" className="lc-gde ci-gde" disabled={off} onClick={on}>{l}</button>;
  const gris = (l: string, on: () => void, off = ocupado) => <button type="button" className="lc-b2 ci-sec" disabled={off} onClick={on}>{l}</button>;
  const legal = p.legal ? <AvisoLf t={T.legalT} /> : null;
  const cabeza = (z: TotalVista) => <><h3 className="ci-h3">{`${E2("De ", "From ")}${quien}`}</h3><p className="ci-nota">{z.status === "accepted" ? `${E2("Aceptado ", "Accepted ")}${z.aceptado ? nm(z.aceptado) : ""}` : z.status === "expired" ? `${E2("Venció el ", "Expired ")}${nm(z.vence)}` : `${E2("Válido hasta ", "Valid until ")}${nm(z.vence)}, ${E2("versión", "version")} ${z.version}`}</p></>;
  const filas = (z: TotalVista, decide: boolean) => (
    <div>
      {([[E2("Honorario", "Fee"), dinero(z.fee), z.hours ? E2(`Estimado de ${z.hours} horas. Si pasa, te piden tu OK antes.`, `Estimated ${z.hours} hours. If it goes over, they ask for your OK first.`) : E2(`A ${quien}`, `To ${quien}`)],
        ...(z.credit ? [[E2("Crédito de la consulta", "Consultation credit"), `−${dinero(z.credit)}`, ""]] : []),
        ...x.gob(z)] as string[][]).map(([k, v, sub]) => <div key={k} className="ci-dinero"><span><b>{k}</b>{sub ? <small>{sub}</small> : null}</span><b>{v}</b></div>)}
      {z.extras.map((e, k) => {
        const acep = z.status === "accepted", fijo = !acep && k < z.kept, on = acep ? z.extrasOk.includes(k) : fijo || xOk.includes(k);
        return <OpcionLf key={k} tipo="checkbox" on={on} off={!decide || fijo} onCambio={() => x.marcarExtra(on ? xOk.filter((q) => q !== k) : [...xOk, k])} t={nm(e.name)}
          d={`${fijo || (acep && on) ? E2("Ya lo aceptaste", "Already accepted") : acep ? E2("No lo quisiste", "You did not want it") : E2("Opcional, falta tu OK", "Optional, your OK")}${!fijo && !acep ? `. ${E2("Te lo piden aparte. Puedes traerlo tú.", "Asked separately. You can bring it yourself.")}` : ""}`}><b>{dinero(e.cents)}</b></OpcionLf>; })}
      <Kv total k={decide && contratado ? E2("Total nuevo", "New total") : E2("Total por escrito", "Total in writing")} v={dinero(x.total(z))} />
    </div>);
  return <>
    {x.fin && x.porOficina && <div data-pieza="no-sigue" className="lf-caja ci-caja" data-fuerte="">
      <h3 className="ci-h3">{E2("Lo que te toca ahora", "What to do now")}</h3>
      {p.fecha && <AvisoLf tono="ro" t={T.fechaT} />}
      <p className="ci-nota">{T.noSigueT}</p>
      {gde(E2("Buscar otro profesional", "Find another professional"), () => x.ir("/c/profesionales"), false)}
      {gris(E2("Llamar a la oficina", "Call the office"), x.llamar, false)}
    </div>}
    {p.siEstuve && <div data-pieza="si-estuve" className="lf-caja ci-caja" data-fuerte="">
      <b>{T.siEstuveT}</b><p className="ci-nota">{T.siEstuveD}</p>{gris(E2("Sí estuve", "I was there"), x.siEstuve)}
    </div>}
    {abierta && contratado && cambio && t && <div data-screen-label="Cita · cambio de precio" className="lf-caja ci-caja" data-fuerte="">
      {cabeza(cambio)}
      <p className="ci-grandep">{E2("Te proponen otro total", "They propose a new total")}</p>
      {cambio.motivo && <b>{`${E2("Por qué: ", "Why: ")}${nm(MOT_CAMBIO[cambio.motivo]).toLowerCase()}`}</b>}
      <Kv k={E2("Ya aceptaste", "You already accepted")} v={`${dinero(x.antes)}${nm(conGob(gobDe(t, p.gx), dinero))}`} />
      {legal}{filas(cambio, true)}
      {gde(E2("Aceptar el total nuevo", "Accept the new total"), x.aceptarCambio)}
      {gris(E2("No, seguir con el de antes", "No, keep the earlier one"), x.noCambio)}
      {gris(E2("Llamar para preguntar", "Call to ask"), x.llamar, false)}
      <p className="ci-nota">{x.nadaT(cambio)}</p>
    </div>}
    {x.conAcuerdo && t && <div data-screen-label="Cita · total por escrito" className="lf-caja ci-caja">
      {cabeza(t)}{legal}{filas(t, x.cotizando)}
      {x.cotizando && <>
        {gde(E2("Aceptar y contratar", "Accept and hire"), x.contratar)}
        {gris(E2("Llamar para preguntar", "Call to ask"), x.llamar, false)}
        <button type="button" className="lc-b2 ci-sec" disabled={ocupado} aria-label={E2("No, gracias · solo la consulta", "No, thanks · consultation only")} onClick={x.noContratar}>{E2("No, gracias, solo la consulta", "No, thanks, consultation only")}</button>
        <p className="ci-nota">{x.nadaT(t)}</p>
      </>}
    </div>}
    {x.puedeCerrar && (!x.cierra ? <div className="ci-deci"><button type="button" className="lc-lnk ci-enl ci-rojo" onClick={() => x.setCierra(true)}>{contratado ? (p.legal ? E2("Cerrar mi trámite", "Close my case") : E2("Cerrar mi trabajo", "Close my job")) : E2("Cerrar mi consulta", "Close my consultation")}</button></div>
      : <div data-pieza="cerrar-caso" className="lf-caja ci-caja" data-fuerte="">
        <b>{contratado ? (p.legal ? E2("¿Cerrar tu trámite?", "Close your case?") : E2("¿Cerrar tu trabajo?", "Close your job?")) : E2("¿Cerrar tu consulta?", "Close your consultation?")}</b>
        <p className="ci-nota">{T.cerrarD}</p>
        {contratado && <><h3 className="ci-h3">{E2("¿Por qué?", "Why?")}</h3>
          <div role="radiogroup" aria-label={E2("Motivo", "Reason")} className="lf-pils">{(Object.keys(MOT_CLIENTE) as MotCliente[]).map((k) => <button key={k} type="button" role="radio" className="lf-pil" aria-checked={x.mot === k} data-on={x.mot === k ? "" : undefined} onClick={() => x.setMot(k)}>{nm(MOT_CLIENTE[k])}</button>)}</div>
          {p.legal && <OpcionLf tipo="checkbox" on={x.copia} onCambio={() => x.setCopia(!x.copia)} t={E2("Pedir copia de mi expediente", "Ask for a copy of my file")} />}</>}
        {contratado && !x.mot && <p data-te-falta="" className="lf-err">{E2("Falta: el motivo", "Still needed: the reason")}</p>}
        {gde(E2("Sí, cerrar", "Yes, close it"), x.cerrarCaso, ocupado || (contratado && !x.mot))}
        {gris(E2("No, seguir", "No, keep going"), () => x.setCierra(false), false)}
      </div>)}
  </>;
}
