"use client";
/* El estimado (taller y hogar) con el dibujo aprobado: cada arreglo con su foto, su precio y «Sí, hazlo» o «Ahora no», y el botón con lo que se retiene siempre a la mano.
   Los montos, los textos de lo que se cobra y lo que hace cada botón los decide EstimadoCliente.tsx. */
import { Hoja, Ic, SinFoto } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, DiceLf, EstadoLf, FilaLf, Kv } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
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
import { HojaCita } from "./Hojas";

type Est = NonNullable<NonNullable<CitaVista["est"]>["estimado"]>;
type Textos = { cubreT: string; retieneT: string; siT: string; numT: string; porT: string; otraVT: string; retK: string; retD: string; minimoT: string; sinCargoT: string; noD: string; aprobarT: string; soloT: string; listoNota: string; listoT: string; localT: string; ahoraK: string; ahoraD: string; reciboMas: string; bancoL: string; preT: { dentro: boolean; t: string } | null; totales: string[][]; listo: string[][]; filasDinero: string[][] };
type P = {
  es: boolean; c: CitaVista; cuenta: CuentaCita | null; who: string; est: Est | null | undefined; xt: LineaEst | null; xtL: LineaEst[]; paso: string; abierto: boolean; auto: boolean; recoge: boolean; conTarjeta: boolean;
  d: NonNullable<CitaVista["est"]>["dinero"]; mas: { sube: number; retiene: number }; masT: AlAprobar | null; selT: AlAprobar; yaTope: Parameters<typeof porQueTope>[0] | null; topeL: (a: AlAprobar) => string;
  error: string | null; ocupado: boolean; sel: LineaEst["id"][]; marcar: (id: LineaEst["id"], on: boolean) => void; elegir: (ids: LineaEst["id"][]) => void; nSel: number; otraV: boolean; seguro: boolean; setSeguro: (v: boolean) => void; faltaTarjeta: boolean; selHold: number; baseHold: number; base: number; sube: number; alSi: number; totAhora: number;
  tarjeta: { t: string; d: string; on: () => void } | null; textos: Textos; masSi: () => void; masNo: () => void; nada: () => void; aprobar: () => void; recibir: () => void; hojas: ReactNode;
};
const nota = (x: ReactNode) => { if (typeof x !== "string") return { t: <span className="ci-suelto">{x}</span> }; const [a, b] = partir(x); return { t: b || a.length < 60 ? a : <span className="ci-suelto">{a}</span>, d: b }; };
const May = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export function EstimadoLimpio(p: P) {
  const { es, c, est, xt, abierto, auto, textos: T, d } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const { sel, marcar, elegir } = p, router = useRouter(), [ver, setVer] = useState<LineaEst | null>(null), [pide, setPide] = useState<"si" | "sin" | null>(null);
  const cerrarL = E2("Cerrar", "Close"), volver = E2("Volver", "Back"), chat = () => router.push(`/cuenta/mensajes/${c.negocio.id}?op=${encodeURIComponent(c.numero)}`);
  const partesC = (l: LineaEst) => l.parts.reduce((n, x) => n + x.cents, 0);
  const deQue = (l: LineaEst) => { const q = [partesC(l) ? E2(`${dinero(partesC(l))} de pieza`, `${dinero(partesC(l))} in parts`) : "", l.lab ? E2(`${dinero(l.lab)} de trabajo`, `${dinero(l.lab)} in labor`) : "", l.tax > 0 ? E2(`${dinero(l.tax)} de impuesto`, `${dinero(l.tax)} in tax`) : ""].filter(Boolean); return q.length > 1 ? `${q.slice(0, -1).join(", ")}${E2(" y ", " and ")}${q.at(-1)}` : q[0] ?? ""; };
  const baja = (l: LineaEst) => l.final != null && l.final < l.tot;
  const Lin = (l: LineaEst, on: boolean, toca: boolean) => (
    <article key={l.id} className="ci-e" data-no={l.dec === "no" ? "" : undefined}>
      <button type="button" className="ci-cab" aria-label={E2(`Ver el detalle: ${nm(l.t)}`, `See the detail: ${nm(l.t)}`)} onClick={() => setVer(l)}><span className="ci-fe">{l.foto ? <i style={fondo(l.foto, 144)} /> : <SinFoto n="img" s={26} />}</span><span><b>{nm(l.t)}</b><small>{nm(l.why)}</small></span></button>
      <div className="ci-linp"><span><b>{dinero(baja(l) ? l.final! : l.tot)}</b><small>{deQue(l)}</small>{l.dec === "ok" && baja(l) ? <small className="lc-abi">{E2(`Bajó: aprobaste ${dinero(l.tot)}`, `Lowered: you approved ${dinero(l.tot)}`)}</small> : null}</span>
        {!toca && l.dec ? <EstadoLf tono={l.dec === "ok" ? "ok" : ""}>{l.dec === "ok" ? E2("Aprobado", "Approved") : E2("Ahora no", "Not now")}</EstadoLf> : null}</div>
      {toca && <div className="ci-sn" role="group" aria-label={nm(l.t)}>
        <button type="button" aria-pressed={on} data-si={on ? "" : undefined} onClick={() => marcar(l.id, true)}>{on ? <Ic n="ok" s={17} /> : null}{E2("Sí, hazlo", "Yes, do it")}</button>
        <button type="button" aria-pressed={!on} data-nop={!on ? "" : undefined} onClick={() => marcar(l.id, false)}>{E2("Ahora no", "Not now")}</button></div>}
    </article>);
  const tarj = p.tarjeta && <FilaLf i="tarj" data-screen-label="Cita · tarjeta" t={p.tarjeta.t} d={frase(p.tarjeta.d)} onClick={p.tarjeta.on} der={<DiceLf>{E2("Cambiar", "Change")}</DiceLf>} />;
  const noHacer = p.seguro && !p.nSel, offA = p.ocupado || (p.faltaTarjeta && p.selHold > 0), monto = p.nSel ? p.selHold : p.baseHold, revision = auto ? E2("Pagar solo la revisión", "Pay only the inspection") : E2("Pagar solo la visita", "Pay only the visit");
  const aprobar = <button type="button" className="lc-gde ci-gde lf-reparte" disabled={offA} onClick={() => (p.nSel ? setPide("si") : p.aprobar())}><span>{p.nSel ? E2("Aprobar", "Approve") : p.base && p.baseHold ? revision : E2("No arreglar nada", "Fix nothing")}</span>{p.nSel || monto ? <span>{dinero(monto)}</span> : null}</button>;
  const CAT: [LineaEst["urg"], string][] = [["now", E2("Necesario ahora", "Needed now")], ["soon", E2("Recomendado pronto", "Recommended soon")], ["later", E2("Puede esperar", "Can wait")]];
  const necesario = est ? est.lineas.filter((l) => l.urg === "now").map((l) => l.id) : [], todo = est ? est.lineas.map((l) => l.id) : [];
  const igual = (a: LineaEst["id"][]) => a.length === sel.length && a.every((x) => sel.includes(x));
  const alAprobarK = p.conTarjeta ? E2(`Se retiene${p.tarjeta && !p.faltaTarjeta ? ` en ${p.tarjeta.t}` : ""}`, `Held${p.tarjeta && !p.faltaTarjeta ? ` on ${p.tarjeta.t}` : ""}`) : E2("Al terminar, en persona", "When done, in person");
  const plazo = c.esperaEst && (abierto || xt) ? <p data-screen-label="Cita · hasta cuándo contestas" className="lf-leg">{nm(siNoContesta(c.esperaEst, "cliente"))}</p> : null, yaHay = d.retenido + d.dep + d.cobrado + d.mostrador > 0 || !!T.bancoL;
  const hecho = <div className="lf-caja" data-screen-label="Cita auto · dinero">
    {T.filasDinero.map(([k, v], i) => <Kv key={`${k}${i}`} k={k} v={v} />)}
    {d.recibo ? <ReciboCita es={es} r={d.recibo} como={c.enPersona?.como ?? null} negocio={p.who} limpio mas={T.reciboMas} />
      : <><Kv total k={frase(T.ahoraK)} v={dinero(d.retenido || d.dep + d.cobrado + d.mostrador)} /><p className="ci-nota">{T.ahoraD}</p></>}
    {p.yaTope && <p data-screen-label="Cita · por qué queda en persona" className="ci-nota">{nm(porQueTope(p.yaTope, dinero))}</p>}
    {T.bancoL && !cuentaTxt(es, p.cuenta) && <p data-screen-label="Cita · el banco devolvió el depósito" className="ci-nota">{T.bancoL}</p>}
    {cuentaTxt(es, p.cuenta) && <p data-screen-label="Cita · la cuenta" className="ci-nota">{cuentaTxt(es, p.cuenta)}</p>}
  </div>;
  return (
    <>
      {p.error && !pide && <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} />}
      {xt && <div data-screen-label="Cita auto · algo más" className="ci-deci">
        <article className="ci-e ci-mas5">{xt.foto && <div className="ci-xfoto" style={fondo(xt.foto, 540)} />}<b>{nm(xt.t)}</b><p>{nm(xt.why)}</p><div className="ci-linp"><span><b>{dinero(xt.tot)}</b><small>{deQue(xt)}</small></span></div><button type="button" className="lc-lnk" onClick={() => setVer(xt)}>{E2("Ver el detalle", "See the detail")}</button></article>
        <div className="lf-caja"><Kv k={E2("Ya aprobaste", "You already approved")} v={dinero(p.totAhora)} /><Kv total k={E2("Quedaría en", "It would be")} v={dinero(p.totAhora + p.sube)} />
          {p.conTarjeta && p.mas.retiene > 0 && <Kv k={p.tarjeta && !p.faltaTarjeta ? E2(`Se retiene en ${p.tarjeta.t}`, `Held on ${p.tarjeta.t}`) : E2("Se retiene", "Held")} v={E2(`${dinero(p.mas.retiene)} más`, `${dinero(p.mas.retiene)} more`)} />}
          {p.sube < xt.tot && <p className="ci-nota">{T.cubreT}</p>}
          {p.masT && !c.parar ? <p data-screen-label="Cita · el máximo del estado" className="ci-nota">{p.topeL(p.masT)}</p> : p.conTarjeta && p.sube > 0 && !c.parar && <p data-screen-label="Cita · lo que se retiene" className="ci-nota">{T.retieneT}</p>}
          {tarj}</div>
        {c.parar ? <p className="ci-nota">{E2("Por ahora no tienes que contestar: no se hace ni se cobra mientras el equipo de To'Latino lo revisa.", "You do not have to answer for now: it is not done or charged while the To'Latino team reviews it.")}</p> : <>
          <button type="button" className="lc-gde ci-gde" disabled={p.ocupado || (p.faltaTarjeta && p.mas.retiene > 0)} onClick={p.masSi}>{E2("Sí, hazlo", "Yes, do it")}</button>
          <button type="button" className="lc-b2 ci-sec" disabled={p.ocupado} onClick={() => setPide("sin")}>{E2("No, sigue sin eso", "No, go on without it")}</button>{plazo}</>}
      </div>}
      {p.paso === "ready" && <div data-screen-label="Cita auto · listo" className="ci-deci">
        <div className="lf-caja">{T.listo.map(([k, v]) => <Kv key={k} k={frase(k!)} v={v} />)}</div>
        <button type="button" className="lc-gde ci-gde" disabled={p.ocupado} onClick={p.recibir}>{T.listoT.replace(" · ", ", ")}</button>
        <button type="button" className="lc-b2 ci-sec" onClick={chat}>{E2("Preguntar antes de pagar", "Ask before paying")}</button>
        <p className="ci-nota">{`${T.listoNota}${d.cierre.local > 0 ? ` ${T.localT}` : ""}`}</p>
      </div>}
      {est && <div data-screen-label="Cita auto · estimado">
        {abierto && p.otraV && <div role="status" data-pieza="otra-version"><AvisoLf tono="av" {...nota(T.otraVT)} /></div>}
        {abierto && todo.length > necesario.length && necesario.length > 0 && <div className="lf-pils ci-pils">{([[E2("Solo lo necesario", "Only what is needed"), necesario], [E2("Todo", "Everything"), todo]] as const).map(([t, ids]) => <button key={t} type="button" className="lf-pil" aria-pressed={igual(ids)} onClick={() => elegir(ids)}>{t}</button>)}</div>}
        {abierto ? CAT.map(([k, t]) => { const L = est.lineas.filter((l) => l.urg === k); return L.length ? <div key={k} className="ci-sec-e"><h2>{t}</h2>{L.map((l) => Lin(l, sel.includes(l.id), true))}</div> : null; })
          : <div className="ci-sec-e"><h2>{c.st === "done" ? E2("Lo que hicieron", "What they did") : E2("Lo que aprobaste", "What you approved")}</h2>{[...est.lineas, ...p.xtL].map((l) => Lin(l, l.dec === "ok", false))}</div>}
        {abierto ? <div className="ci-sec-e"><h2>{E2("Tu dinero", "Your money")}</h2><div className="lf-caja">
          {T.totales.map(([k, v]) => <Kv key={k} k={k} v={v} />)}
          <Kv total k={alAprobarK} v={dinero(p.selHold)} /><p className="ci-nota">{T.retD}</p>
          {T.preT && <p data-screen-label="Cita · contra tu pre-estimado" className="ci-nota">{T.preT.t}</p>}
          {seDice(p.selT) && <p data-screen-label="Cita · el máximo del estado" className="ci-nota">{p.topeL(p.selT)}</p>}
          {est.credit > 0 && <p data-screen-label="Cita · mínimo la visita" className="ci-nota">{T.minimoT}</p>}
          {!p.base && !est.credit && d.dep > 0 && <p data-screen-label="Cita · sin cargo de visita" className="ci-nota">{T.sinCargoT}</p>}
          {tarj}
        </div>{yaHay ? hecho : null}</div> : null}
        {abierto && <>
          <div className="lf-solo-c ci-mas">{aprobar}</div>
          {plazo}
          <p className="lf-leg">{`${May(frase(T.numT, c.numero.replace("C-", "E-"), c.veh ?? "", c.casa ?? ""))}. ${T.porT.replace(" · ", ", ")}.${yaHay ? "" : p.conTarjeta ? E2(" Todavía no se ha retenido nada.", " Nothing has been held yet.") : E2(" No se ha cobrado nada en la app.", " Nothing has been charged in the app.")}`}</p>
          <button type="button" className="lc-b2 ci-sec ci-mas" onClick={chat}>{E2("Preguntar antes de contestar", "Ask before answering")}</button>
          <div className="lf-barra">{aprobar}</div></>}
      </div>}
      {!est && p.xtL.length > 0 && <div className="ci-sec-e"><h2>{E2("Lo que aprobaste", "What you approved")}</h2>{p.xtL.map((l) => Lin(l, l.dec === "ok", false))}</div>}
      {!abierto && (est || (c.est?.extras.length ?? 0) > 0) && <div className="ci-sec-e"><h2>{E2("Tu dinero", "Your money")}</h2>{hecho}</div>}
      {ver && <Hoja t={nm(ver.t)} cerrarL={cerrarL} onCerrar={() => setVer(null)}>{ver.foto && <div className="ci-xfoto" style={fondo(ver.foto, 540)} />}<p className="ci-x">{nm(ver.why)}</p>
        <div className="lf-caja">{ver.parts.map((x, i) => <Kv key={i} k={nm(x.n)} v={dinero(x.cents)} />)}<Kv k={ver.hrs ? E2(`Mano de obra, ${ver.hrs} h${ver.rate ? ` a ${dinero(ver.rate)}` : ""}`, `Labor, ${ver.hrs} h${ver.rate ? ` at ${dinero(ver.rate)}` : ""}`) : E2("Mano de obra", "Labor")} v={ver.hrs ? dinero(ver.lab) : ver.extra ? E2("Sin mano de obra", "No labor") : E2("Incluida", "Included")} />{ver.tax > 0 && <Kv k={E2("Impuesto", "Tax")} v={dinero(ver.tax)} />}<Kv total k="Total" v={dinero(ver.tot)} /></div></Hoja>}
      {pide === "si" && p.nSel > 0 && <HojaCita label="Cita · aprobar" t={E2(`¿Aprobar ${dinero(p.selHold)}?`, `Approve ${dinero(p.selHold)}?`)} cerrarL={cerrarL} onCerrar={() => setPide(null)} aviso={p.error}
        pie={[{ t: volver, on: () => setPide(null) }, { t: E2("Sí, aprobar", "Yes, approve"), off: offA, on: () => { setPide(null); p.aprobar(); } }]}>
        <div className="lf-caja">{est?.lineas.filter((l) => sel.includes(l.id)).map((l) => <Kv key={l.id} k={nm(l.t)} v={dinero(l.tot)} />)}{T.totales.slice(1).map(([k, v]) => <Kv key={k} k={k} v={v} />)}<Kv total k={alAprobarK} v={dinero(p.selHold)} /></div>
        <p className="lf-leg">{`${E2("El precio final nunca sube sin preguntarte.", "The final price never goes up without asking you.")}${seDice(p.selT) ? ` ${p.topeL(p.selT)}` : ""}`}</p></HojaCita>}
      {pide === "sin" && xt && <HojaCita label="Cita · sin eso" t={E2("¿Seguir sin eso?", "Go on without it?")} cerrarL={cerrarL} onCerrar={() => setPide(null)} x={E2("Terminan solo lo que aprobaste.", "They finish only what you approved.")}
        pie={[{ t: volver, on: () => setPide(null) }, { t: E2("Sí, sin eso", "Yes, without it"), off: p.ocupado, on: () => { setPide(null); p.masNo(); } }]} />}
      {abierto && noHacer && <HojaCita label="Cita · no arreglar nada" pieza="no-hacer-nada" t={E2("¿No arreglar nada?", "Fix nothing?")} cerrarL={cerrarL} onCerrar={() => p.setSeguro(false)} aviso={p.error} x={T.noD}
        pie={[{ t: volver, on: () => p.setSeguro(false) }, { t: E2("Sí, nada", "Yes, nothing"), off: p.ocupado || (p.faltaTarjeta && p.baseHold > 0), on: p.nada }]} />}
      {p.hojas}
    </>);
}
