"use client";
/* El estimado (taller y hogar) con el dibujo aprobado: cada arreglo con su foto, su precio y «Sí, hazlo» o «Ahora no», y el botón con lo que se retiene siempre a la mano.
   Los montos, los textos de lo que se cobra y lo que hace cada botón los decide EstimadoCliente.tsx. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, FilaLf, DiceLf, Kv } from "@tolatino/ui/limpio-formas";
import type { ReactNode } from "react";
import type { CitaVista } from "@/lib/citas";
import type { CuentaCita } from "@/lib/cita-cuenta";
import { cuentaTxt } from "@/lib/cita-cuenta";
import { porQueTope, seDice, type AlAprobar } from "@/lib/deposito-tope-comun";
import { siNoContesta } from "@/lib/silencio-texto";
import type { LineaEst } from "@/lib/estimados";
import { usd as dinero } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { ReciboCita } from "../ReciboCita";
import { fondo, partir, frase } from "./comun";

type Est = NonNullable<NonNullable<CitaVista["est"]>["estimado"]>;
type Textos = { cubreT: string; retieneT: string; siT: string; numT: string; porT: string; otraVT: string; retK: string; retD: string; minimoT: string; sinCargoT: string; noD: string; aprobarT: string; soloT: string; listoNota: string; listoT: string; localT: string; ahoraK: string; ahoraD: string; reciboMas: string; bancoL: string; preT: { dentro: boolean; t: string } | null; totales: string[][]; listo: string[][]; filasDinero: string[][] };
type P = {
  es: boolean; c: CitaVista; cuenta: CuentaCita | null; who: string; est: Est | null | undefined; xt: LineaEst | null; xtL: LineaEst[]; paso: string; abierto: boolean; auto: boolean; recoge: boolean; conTarjeta: boolean;
  d: NonNullable<CitaVista["est"]>["dinero"]; mas: { sube: number; retiene: number }; masT: AlAprobar | null; selT: AlAprobar; yaTope: Parameters<typeof porQueTope>[0] | null; topeL: (a: AlAprobar) => string;
  error: string | null; ocupado: boolean; sel: LineaEst["id"][]; marcar: (id: LineaEst["id"], on: boolean) => void; elegir: (ids: LineaEst["id"][]) => void; nSel: number; otraV: boolean; seguro: boolean; setSeguro: (v: boolean) => void; faltaTarjeta: boolean; selHold: number; baseHold: number; base: number; sube: number; alSi: number;
  tarjeta: { t: string; d: string; on: () => void } | null; textos: Textos; masSi: () => void; masNo: () => void; nada: () => void; aprobar: () => void; recibir: () => void; hojas: ReactNode;
};
const conDinero = (t: string) => { const i = t.lastIndexOf(" · $"); return i < 0 ? <span>{t}</span> : <><span>{t.slice(0, i)}</span><span className="lc-oculto"> · </span><span>{t.slice(i + 3)}</span></>; };

const nota = (x: ReactNode) => { if (typeof x !== "string") return { t: <span className="ci-suelto">{x}</span> }; const [a, b] = partir(x); return { t: b || a.length < 60 ? a : <span className="ci-suelto">{a}</span>, d: b }; };
export function EstimadoLimpio(p: P) {
  const { es, c, est, xt, abierto, auto, textos: T, d } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const { sel, marcar, elegir } = p;
  const tarifa = (l: LineaEst) => `${l.hrs} h${l.rate ? ` × ${dinero(l.rate)}` : ""} = ${dinero(l.lab)}`;
  const piezas = (l: LineaEst) => [l.parts.map((x) => `${nm(x.n)} ${dinero(x.cents)}`).join(", "), l.hrs ? `${E2("Mano de obra ", "Labor ")}${tarifa(l)}` : xt === l ? E2("Sin mano de obra", "No labor") : E2("Mano de obra incluida", "Labor included"), l.tax > 0 ? `${E2("Impuesto ", "Tax ")}${dinero(l.tax)}` : ""].filter(Boolean).join(". ");
  const linea = (l: LineaEst, on: boolean, toca: boolean) => (
    <div key={l.id} className="ci-e" role={toca ? "checkbox" : undefined} aria-checked={toca ? on : undefined} tabIndex={toca ? 0 : undefined} aria-label={toca ? `${nm(l.t)} · ${dinero(l.tot)}` : undefined} data-no={l.dec === "no" ? "" : undefined}
      onClick={toca ? () => marcar(l.id, !on) : undefined} onKeyDown={toca ? (ev) => { if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); marcar(l.id, !on); } } : undefined}>
      <div className="ci-cab">{l.foto ? <span className="ci-fe" style={fondo(l.foto, 144)} /> : null}<div><b>{nm(l.t)}</b><p>{nm(l.why)}</p></div></div>
      <span className="ci-precio">{l.final != null && l.final < l.tot ? dinero(l.final) : dinero(l.tot)}</span>
      {l.dec === "ok" && l.final != null && l.final < l.tot && <p className="lc-abi">{E2(`Bajó a ${dinero(l.final)} (aprobaste ${dinero(l.tot)})`, `Lowered to ${dinero(l.final)} (you approved ${dinero(l.tot)})`)}</p>}
      <p className="ci-nota">{piezas(l)}</p>
      {l.dec && !toca && <p className={l.dec === "ok" ? "lc-abi" : "lc-gris"}>{l.dec === "ok" ? E2("Aprobada", "Approved") : E2("No aprobada", "Not approved")}</p>}
      {toca && <div className="ci-sn" aria-hidden="true">
        <span data-si={on ? "" : undefined} onClick={(e) => { e.stopPropagation(); marcar(l.id, true); }}>{on ? <Ic n="ok" s={17} /> : null}{E2("Sí, hazlo", "Yes, do it")}</span>
        <span data-nop={!on ? "" : undefined} onClick={(e) => { e.stopPropagation(); marcar(l.id, false); }}>{E2("Ahora no", "Not now")}</span></div>}
    </div>);
  const tarj = p.tarjeta && <FilaLf i="tarj" data-screen-label="Cita · tarjeta" t={p.tarjeta.t} d={frase(p.tarjeta.d)} onClick={p.tarjeta.on} der={<DiceLf>{E2("Cambiar", "Change")}</DiceLf>} />;
  const noHacer = p.seguro && !p.nSel, offA = p.ocupado || (p.faltaTarjeta && p.selHold > 0);
  const aprobar = <button type="button" className={p.nSel ? "lc-gde ci-gde lf-reparte" : "lc-b2 ci-sec"} disabled={offA} onClick={p.aprobar}>{p.nSel ? conDinero(T.aprobarT) : T.aprobarT}</button>;
  const CAT: [LineaEst["urg"], string, string][] = [["now", E2("Necesario ahora", "Needed now"), E2("Seguridad o la falla que traes.", "Safety or the problem you came in with.")], ["soon", E2("Recomendado pronto", "Recommended soon"), E2("No es urgente, pero conviene este año.", "Not urgent, but worth doing this year.")], ["later", E2("Puede esperar", "Can wait"), E2("Te lo dicen para que lo sepas.", "So you know.")]];
  const necesario = est ? est.lineas.filter((l) => l.urg === "now").map((l) => l.id) : [], todo = est ? est.lineas.map((l) => l.id) : [];
  const igual = (a: LineaEst["id"][]) => a.length === sel.length && a.every((x) => sel.includes(x));
  return (
    <>
      {p.error && <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} />}
      {c.esperaEst && (abierto || xt) && <div data-screen-label="Cita · hasta cuándo contestas"><AvisoLf tono="av" {...nota(nm(siNoContesta(c.esperaEst, "cliente")))} /></div>}
      {xt && <div data-screen-label="Cita auto · algo más" className="lf-caja ci-caja" data-fuerte="">
        {xt.foto && <div className="ci-xfoto" style={fondo(xt.foto, 540)} />}
        <p className="lc-gris">{c.parar ? E2("Algo más, en revisión", "Something else, under review") : E2("Algo más, falta tu OK", "Something else, your OK")}</p>
        <h3 className="ci-h3">{nm(xt.t)}</h3><p className="ci-grandep">{dinero(xt.tot)}</p><p className="ci-nota">{nm(xt.why)}</p><p className="ci-nota">{piezas(xt)}</p>
        {p.sube < xt.tot && <p>{T.cubreT}</p>}
        {p.masT && !c.parar ? <p data-screen-label="Cita · el máximo del estado">{p.topeL(p.masT)}</p> : p.conTarjeta && p.sube > 0 && !c.parar && <p data-screen-label="Cita · lo que se retiene">{T.retieneT}</p>}
        {tarj}
        {c.parar ? <p>{E2("Por ahora no tienes que contestar: no se hace ni se cobra mientras el equipo de To'Latino lo revisa.", "You do not have to answer for now: it is not done or charged while the To'Latino team reviews it.")}</p> : <>
          <button type="button" className="lc-gde ci-gde" disabled={p.ocupado || (p.faltaTarjeta && p.mas.retiene > 0)} onClick={p.masSi}>{T.siT}</button>
          <button type="button" className="lc-b2 ci-sec" disabled={p.ocupado} onClick={p.masNo}>{E2("No, déjalo así", "No, leave it")}</button></>}
      </div>}
      {est && <div data-screen-label="Cita auto · estimado">
        <h2 className="ci-mas">{auto ? E2("Estimado", "Estimate") : E2("Precio completo", "Full price")}</h2>
        <p className="ci-nota">{frase(T.numT, c.numero.replace("C-", "E-"), c.veh ?? "", c.casa ?? "")}</p><p className="ci-nota">{T.porT.replace(" · ", ", ")}</p>
        {T.preT && <div data-screen-label="Cita · contra tu pre-estimado"><AvisoLf tono={T.preT.dentro ? "ok" : "av"} {...nota(T.preT.t)} /></div>}
        {abierto && p.otraV && <div role="status" data-pieza="otra-version"><AvisoLf tono="av" {...nota(T.otraVT)} /></div>}
        {abierto && todo.length > necesario.length && necesario.length > 0 && <div className="lf-pils ci-pils">{([[E2("Solo lo necesario", "Only what is needed"), necesario], [E2("Todo", "Everything"), todo]] as const).map(([t, ids]) => <button key={t} type="button" className="lf-pil" aria-pressed={igual(ids)} onClick={() => elegir(ids)}>{t}</button>)}</div>}
        {CAT.map(([k, t, sub]) => { const L = est.lineas.filter((l) => l.urg === k); return L.length ? <div key={k} className="ci-sec-e"><h2>{t}</h2><p className="ci-nota">{sub}</p>{L.map((l) => linea(l, abierto ? sel.includes(l.id) : l.dec === "ok", abierto))}</div> : null; })}
        <div className="lf-caja">
          {T.totales.map(([k, v]) => <Kv key={k} k={k} v={v} />)}
          {abierto && <><Kv total k={frase(T.retK)} v={dinero(p.selHold)} /><p className="ci-nota">{T.retD}</p>
            {seDice(p.selT) && <div data-screen-label="Cita · el máximo del estado"><AvisoLf tono="vi" {...nota(p.topeL(p.selT))} /></div>}
            {est.credit > 0 && <p data-screen-label="Cita · mínimo la visita" className="ci-nota">{T.minimoT}</p>}
            {!p.base && !est.credit && d.dep > 0 && <p data-screen-label="Cita · sin cargo de visita" className="ci-nota">{T.sinCargoT}</p>}
            {tarj}</>}
        </div>
        {abierto && <div className="ci-deci">
          {noHacer ? <div data-pieza="no-hacer-nada" className="lf-caja ci-caja" data-fuerte="">
            <b>{auto ? E2("¿Seguro que no quieres ningún arreglo?", "Sure you want no repairs?") : E2("¿Seguro que no quieres ningún trabajo?", "Sure you want no work done?")}</b><p className="ci-nota">{T.noD}</p>
            <button type="button" className="lc-gde ci-gde" disabled={p.ocupado} onClick={() => p.setSeguro(false)}>{auto ? E2("Volver al estimado", "Back to the estimate") : E2("Volver al precio", "Back to the price")}</button>
            <button type="button" className="lc-b2 ci-sec" disabled={p.ocupado || (p.faltaTarjeta && p.baseHold > 0)} onClick={p.nada}>{auto ? E2("Sí, no hacer arreglos", "Yes, no repairs") : E2("Sí, no hacer nada", "Yes, do nothing")}</button>
          </div> : <><div className="lf-barra">{aprobar}</div><div className="lf-solo-c">{aprobar}</div></>}
          {!noHacer && c.negocio.telefono && <button type="button" className="lc-b2 ci-sec" onClick={() => { location.href = `tel:${c.negocio.telefono}`; }}>{`${E2("Llamar a ", "Call ")}${p.who}`}</button>}
          {sel.length > 0 && <button type="button" className="lc-lnk ci-enl" onClick={() => elegir([])}>{T.soloT}</button>}
        </div>}
      </div>}
      {p.xtL.map((l) => linea(l, l.dec === "ok", false))}
      {p.paso === "ready" && <div data-screen-label="Cita auto · listo" className="lf-caja ci-caja">
        <h3 className="ci-h3">{p.recoge ? E2("Al recogerlo", "At pickup") : E2("Al terminar", "When done")}</h3>
        <div>{T.listo.map(([k, v]) => <Kv key={k} k={frase(k!)} v={v} />)}</div>
        <p className="ci-nota">{T.listoNota}</p>
        <button type="button" className="lc-gde ci-gde" disabled={p.ocupado} onClick={p.recibir}>{T.listoT}</button>
        {d.cierre.local > 0 && <p className="ci-nota">{T.localT}</p>}
      </div>}
      {(est || (c.est?.extras.length ?? 0) > 0) && <div data-screen-label="Cita auto · dinero">
        <h2 className="ci-mas">{E2("Tu dinero", "Your money")}</h2>
        <div className="lf-caja">
          {T.filasDinero.map(([k, v], i) => <Kv key={`${k}${i}`} k={k} v={v} />)}
          {d.recibo ? <ReciboCita es={es} r={d.recibo} como={c.enPersona?.como ?? null} negocio={p.who} limpio mas={T.reciboMas} />
            : <><Kv total k={frase(T.ahoraK)} v={dinero(d.retenido || d.dep + d.cobrado + d.mostrador)} /><p className="ci-nota">{T.ahoraD}</p></>}
          {p.yaTope && <p data-screen-label="Cita · por qué queda en persona" className="ci-nota">{nm(porQueTope(p.yaTope, dinero))}</p>}
          {T.bancoL && !cuentaTxt(es, p.cuenta) && <p data-screen-label="Cita · el banco devolvió el depósito" className="ci-nota">{T.bancoL}</p>}
          {cuentaTxt(es, p.cuenta) && <p data-screen-label="Cita · la cuenta" className="ci-nota">{cuentaTxt(es, p.cuenta)}</p>}
        </div>
      </div>}
      {p.hojas}
    </>);
}
