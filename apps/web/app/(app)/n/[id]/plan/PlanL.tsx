"use client";
/* 30 dic (MG) · Empezar un plan de visitas a la casa con el diseño nuevo. Como Angi y Lawn Love: la casa, el día fijo y la primera visita, con el cobro del mes a la vista. Todo sale de usePlan. */
import { volverA } from "@/lib/volver-atras";
import { AvisoLf, FilaLf, OpcionLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { usd } from "@/lib/dinero-comun";
import { SE_COBRA, fechaCobro } from "@/lib/plan-cobro-texto";
import { MetodoPago, tarjetaL } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { enFrase } from "../limpio/Comun";
import { Flujo, NotaL, QueEs, TotalL, Tramo } from "../limpio/Flujo";
import { corto } from "../limpio/Pide";
import { HojaCasaL } from "../limpio/ServOficios";
import { casaMeta } from "../Oficios";
import { cap, DC, usePlan, type PropsPlan } from "./Plan";

export function PlanL(pr: PropsPlan) {
  const p = usePlan(pr), { op, o, es, E2, v, s, nm, precio, dia, fecha, cp, miss, mesesL, tarjeta, tarjetas, pago } = p;
  const casa = <Tramo t={E2("Tu casa", "Your home")}><FilaLf i="casa" t={v.casa ? v.casa.dir : E2("Agrega tu casa", "Add your home")} d={v.casa ? <><span className="lcf-l">{enFrase(casaMeta(v.casa, es))}</span>{cp ? <span className={`lcf-l ${cp.ok ? "lc-abi" : "lf-err"}`}>{cp.t}</span> : null}</> : undefined} onClick={() => v.setSheet("casa")} der={<span className="lc-b2">{v.casa ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>} /></Tramo>;
  const dias = <Tramo t={E2("¿Qué día?", "Which day?")} d={mesesL ? E2(`Tus visitas son en ${mesesL}.`, `Your visits are in ${mesesL}.`) : undefined}>{o.dias.length ? <div className="lf-pils" role="group" aria-label={E2("Día fijo", "Fixed day")}>{o.dias.map((d) => <PildoraLf key={d.dow} on={p.dow === d.dow} onClick={() => { p.setDow(d.dow); p.setFi(0); }}>{DC(es)[d.dow]}</PildoraLf>)}</div>
    : <AvisoLf tono="av" data-pieza="plan-sin-dias" t={op.negocio.telefono ? E2("Ahora mismo no hay días para la primera visita. Llama al negocio y pregunta cuándo puede ir.", "There are no days open for the first visit right now. Call the business and ask when they can come.") : E2("Ahora mismo no hay días para la primera visita. Vuelve a mirar más adelante.", "There are no days open for the first visit right now. Check again later.")}>{op.negocio.telefono ? <button type="button" className="lc-b2" onClick={v.llamar}>{E2("Llamar", "Call")}</button> : null}</AvisoLf>}</Tramo>;
  const primera = dia ? <Tramo t={E2("Primera visita", "First visit")}><div role="radiogroup" aria-label={E2("Primera visita", "First visit")}>{dia.fechas.map((f, i) => <OpcionLf key={f} tipo="radio" nombre="primera" on={p.fi === i} onCambio={() => p.setFi(i)} t={`${cap(p.fL(f))}, ${p.win}`} d={i === 0 ? E2("La más cercana", "The soonest") : undefined} />)}</div></Tramo> : null;
  const que = <QueEs foto={s.foto} t={nm(s.name)} neg={op.negocio.nombre} d={`${usd(precio)} ${E2("al mes", "a month")}`} ic="casa" />;
  const datos = <><NotaL l={E2("Qué quieres que revisen", "What to check")} es={es} value={p.nota} onCambio={p.setNota} tope={300} ph={E2("El grifo del baño y la puerta del patio", "The bathroom faucet and the patio door")} />
    <NotaL l={E2("Cómo entrar", "How to get in")} es={es} value={p.acceso} onCambio={p.setAcceso} tope={100} ayuda={E2("Por si no estás", "In case you are not home")} ph={E2("La llave está con la vecina del 2", "The key is with the neighbor in #2")} /></>;
  const tar = o.tarjeta && pago ? <div data-screen-label="Plan · tarjeta"><FilaLf i={tarjeta ? "tarj" : "mas"} t={tarjeta ? tarjetaL(tarjeta).replace(/ · /g, ", ") : E2("Escoge tu tarjeta", "Choose your card")} d={p.declinada && tarjeta?.pm === p.declinada ? <span className="lf-err">{E2("Tu banco la rechazó. Cambia de tarjeta.", "Your bank declined it. Change card.")}</span> : mesesL ? E2(`Se cobra ${usd(precio)} cada mes. Hoy nada.`, `${usd(precio)} each month. Nothing today.`) : E2(`${usd(precio)} el día de cada visita. Hoy nada.`, `${usd(precio)} on each visit day. Nothing today.`)} onClick={() => (p.yo ? p.setHoja(true) : p.entrar())} der={<span className="lc-b2">{tarjeta ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>} /></div>
    : <AvisoLf tono="av" t={E2("Este negocio todavía no cobra planes en la app. Llámalo para empezar.", "This business does not charge plans in the app yet. Call them to start.")} />;
  // Con el cobro dicho aparte, su línea de «cómo funciona» no se repite.
  const cobro = !mesesL && fecha ? <p data-pieza="plan-cobro" className="lf-leg">{`${nm(SE_COBRA)}. ${E2("Próximo cobro", "Next charge")}: ${nm(fechaCobro(fecha))}.`}</p> : null;
  const lado = <TotalL t="Total" filas={[[E2("Cada mes", "Each month"), usd(precio)]]} total={[E2("Hoy pagas", "Today you pay"), "$0"]}>{tar}{cobro}<p className="lf-leg">{p.como.filter((_, i) => !(cobro && i === 1)).join(" ")}{cobro ? E2(" Cancelas cuando quieras.", " Cancel any time.") : ""}</p></TotalL>;
  const b = { v: "$0", cta: p.ocupado ? E2("Empezando…", "Starting…") : E2("Empezar el plan", "Start the plan"), al: () => void p.enviar(), off: miss.length > 0 || p.ocupado, falta: miss.length ? corto(miss[0]) : null };
  return <Flujo es={es} pantalla="APP-NEG-HOGAR-PLAN" etiqueta="APP-NEG-HOGAR-PLAN" barraEtiqueta="Plan · barra" titulo={E2("Empezar un plan", "Start a plan")} volver={() => volverA(p.router, `/n/${op.negocio.id}?tab=svc`)} error={p.error} izq={<>{que}{casa}{dias}{primera}{datos}</>} lado={lado} barra={b}
    capas={<><HojaCasaL v={v} />{p.llave.hoja}{p.hoja && pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={p.declinada} modo={pago.modo} pk={pago.pk} guardarSiempre nota={mesesL ? E2("Se cobra cada mes el mismo día. Cancelas cuando quieras.", "Charged each month on the same day. Cancel any time.") : E2("Se cobra el día de cada visita. Cancelas cuando quieras.", "Charged on the day of each visit. Cancel any time.")}
      onClose={() => p.setHoja(false)} onUsar={(t, nueva) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) p.setTarjetas((L) => [nueva, ...L]); p.setTarjeta(t); p.setHoja(false); if (t.pm !== tarjeta?.pm) p.setError(null); }} /> : null}</>} />;
}
