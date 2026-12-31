"use client";
/* 30 dic (MG) · La vacante en el diseño nuevo: el puesto, el pago grande y «Aplicar» siempre a la vista (como Indeed y LinkedIn). La lógica es la de Vacante.tsx (useVacante). */
import "../../limpio/ficha.css";
import "../../limpio/flujo.css";
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { BarraLf, EstadoLf, FilaLf } from "@tolatino/ui/limpio-formas";
import { useAncho } from "@/app/_ancho/Ancho";
import { bi, diasL, horarioL, idiomasL, pagoL, tipoL } from "@/lib/jobs-txt";
import { enFrase } from "../../limpio/Comun";
import { NotasL, Tramo } from "../../limpio/Flujo";
import { Reportar } from "../../limpio/Reportar";
import { useVacante, type PropsVacante } from "./Vacante";

export function VacanteL(props: PropsVacante) {
  const { v, negocio, sesion, es, E2, router, sv, title, app, vivo, tg, volver, fallo, guardar, aplicar, compartir, cuando, meta } = useVacante(props), desk = useAncho() >= 1024;
  const datos: [TrazoLc, string, string][] = [["hora", E2("Horario", "Hours"), horarioL(v.start, v.end)], ["cal", E2("Días", "Days"), diasL(v.days, es)], ["msj", E2("Idiomas", "Languages"), idiomasL(v.langEs, v.langEn, es)],
    ["gente", E2("Puestos", "Openings"), `${v.openings} ${v.openings > 1 ? E2("personas", "people") : E2("persona", "person")}`]];
  const q = (x: readonly string[]) => (es ? x[0] : x[1] || x[0]);
  const botones = <div className="lcf-par"><button type="button" className="lc-red" aria-label={sv ? E2("Quitar de guardadas", "Unsave") : E2("Guardar", "Save")} aria-pressed={sv} onClick={guardar}><Ic n="cor" lleno={sv} /></button>
    <button type="button" className="lc-gde" onClick={aplicar}>{vivo ? E2("Ver mi solicitud", "See my application") : E2("Aplicar", "Apply")}</button></div>;
  const solicitud = app && tg ? <FilaLf i="env" t={E2("Tu solicitud", "Your application")} onClick={() => router.push(`/solicitud/${app.number}`)} d={<><EstadoLf tono={tg[1] === "danger" ? "ro" : tg[1] === "signal" ? "ok" : "vi"}>{enFrase(tg[0])}</EstadoLf><span className="lcf-l">{E2(`Enviada el ${cuando(app.at)} · ver estado`, `Sent ${cuando(app.at)} · see status`).replace(/ · /g, ", ")}</span></>} /> : null;
  const seguro = <NotasL l={[["escu", E2("Para aplicar no se pide CV, estatus migratorio, SSN ni ningún pago. Si alguien te lo pide, repórtalo.", "Applying never asks for a resume, immigration status, SSN or any fee. If anyone asks, report it.")]]} />;
  const reportar = <Reportar kind="job" id={v.id} es={es} conSesion={sesion} volver={`/n/${negocio}/empleo/${v.id}`} clase="lc-lnk" />;
  const cuerpo = <>
    {desk ? null : solicitud}
    <FilaLf foto={v.logo} i="tienda" t={v.bname} d={[v.subs, v.ciudad].filter(Boolean).join(", ").replace(/ · /g, ", ")} />
    <h2 className="lcf-gran">{title}</h2>
    <p className="lc-gris">{enFrase(meta)}</p>
    <p className="lcf-pagoh">{pagoL(v.payFrom, v.payTo, es)}</p>
    <p className="lc-gris">{E2("Por hora, antes de impuestos.", "Per hour, before taxes.")}</p>
    {v.tips ? <EstadoLf tono="ok">{E2("+ Propinas", "+ Tips")}</EstadoLf> : null}
    <div className="lcf-datos">{datos.map(([ic, k, val]) => <div key={k}><Ic n={ic} s={20} /><span><small>{k}</small><b>{val.replace(/ · /g, ", ")}</b></span></div>)}</div>
    {bi(v.descr, es) ? <Tramo t={E2("El trabajo", "The job")}><p>{bi(v.descr, es)}</p></Tramo> : null}
    {v.req.length > 0 ? <NotasL titulo={E2("Necesitas", "You need")} l={v.req.map((x) => ["ok", q(x)])} /> : null}
    {v.ben.length > 0 ? <NotasL titulo={E2("Te ofrecen", "They offer")} l={v.ben.map((x) => ["estr", q(x)])} /> : null}
    {desk ? null : seguro}
    {v.sim.length > 0 ? <Tramo t={E2(`Vacantes parecidas en ${v.ciudad}`, `Similar jobs in ${v.ciudad}`)}>{v.sim.map((x) => <FilaLf key={x.id} foto={x.logo} i="tienda" t={bi(x.title, es)} d={`${x.bname}, ${tipoL(x.kind, es)}`} der={<b>{pagoL(x.payFrom, x.payTo, es)}</b>} onClick={() => router.push(`/n/${x.biz}/empleo/${x.id}`)} />)}</Tramo> : null}
    {desk ? null : <Tramo>{reportar}</Tramo>}
  </>;
  return <div data-lc="" className="lf-raiz" data-pantalla="APP-NEG-JOB">
    <div className={desk ? "lf-pag" : "lf-pag lcf-tel"} data-conpie={desk ? undefined : ""} data-screen-label={`APP-NEG-JOB · ${desk ? "desktop" : "móvil"}`}>
      <BarraLf t={E2("Vacante", "Opening")} atrasL={E2("Volver", "Back")} onAtras={volver}><button type="button" className="lc-red" aria-label={E2("Compartir", "Share")} onClick={compartir}><Ic n="comp" /></button></BarraLf>
      {desk ? <div className="lf-dosc"><div className="lf-izq lcf-izq">{cuerpo}</div><aside className="lf-lado lcf-lado">{solicitud}<p className="lcf-pagoh">{pagoL(v.payFrom, v.payTo, es)}</p><p className="lc-gris">{E2("Por hora, antes de impuestos.", "Per hour, before taxes.")}</p>
        <div className="lcf-tr">{botones}{!vivo ? <p className="lcf-nota">{E2("Sin CV, toma 1 minuto", "No resume, takes 1 minute")}</p> : null}</div>{seguro}<Tramo>{reportar}</Tramo></aside></div> : <div className="lcf-izq">{cuerpo}</div>}
    </div>
    {desk ? null : <div className="lf-barra" data-screen-label="Vacante · barra">{botones}</div>}
    {fallo}
  </div>;
}
