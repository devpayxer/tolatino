"use client";
/* 30 dic (MF) · «Un negocio para ti» en la app nueva: qué recibes y aceptar o no. Fuera del grupo (app): no lleva cabecera, y trae sus propios estilos. Los nombres de quienes entran llegan del servidor
   solo cuando ya aceptaste; antes, cuántos son. Aquí solo se pinta. */
import { BarraAtras, Grupo, Renglon } from "@tolatino/ui/limpio-mas";
import { useState, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ErrorN, NegocioN, Pregunta } from "../../../(app)/recuperar/limpio/Piezas";
import type { CtxRecibir } from "../Recibir";
import type { DibujosRcb } from "./Puerta";

export function VistaRecibir({ es, v, porque, hecho, busy, err, tel, vence, responder, otroTel, queda, cerrarQueda, cuenta, dib }: CtxRecibir & { dib: DibujosRcb }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [hoja, setHoja] = useState(false), cerrarL = E2("Cerrar", "Close");
  const marco = (dentro: ReactNode) => <main data-lc="" className="lc-tr" data-screen-label="Traspaso · recibir un negocio"><div className="lc-pag lc-tras"><BarraAtras t={E2("Un negocio para ti", "A business for you")} volver={E2("Mi cuenta", "My account")} al={cuenta} />{dentro}</div></main>;
  const irCuenta = <button type="button" className="lc-b2 lc-anc" onClick={cuenta}>{E2("Ir a mi cuenta", "Go to my account")}</button>, error = err ? <ErrorN>{err}</ErrorN> : null;
  const listo = (d: ReactNode, t: string, s: string) => <div className="lc-listo"><span aria-hidden="true">{d}</span><h2>{t}</h2><p className="lc-gris">{s}</p></div>;

  if (hecho === "no") return marco(<>{listo(dib.pagina, E2("No lo aceptaste", "You declined it"), E2("Se lo decimos a quien te lo quiso pasar. El negocio sigue siendo suyo.", "We let the person who offered it know. The business is still theirs."))}{irCuenta}</>);
  if (!v) return marco(<>
    {listo(dib.recibo, E2("Este enlace no sirve", "This link does not work"), porque)}
    <div className="lc-caja"><div className="lc-kv"><span>{E2("Entraste con", "Signed in as")}</span><b>{tel}</b></div></div>
    {error}<button type="button" className="lc-gde lc-mt" onClick={otroTel}>{E2("Entrar con otro teléfono", "Sign in with another phone")}</button>{irCuenta}
    {queda ? <Pregunta t={queda.titulo} d={queda.sub} si={queda.si} no={E2("Volver", "Back")} cerrarL={cerrarL} alSi={queda.alSi} cerrar={cerrarQueda} /> : null}</>);
  if (hecho === "si" || v.estado === "accepted") return marco(<>
    {listo(dib.llego, E2(`Aceptaste recibir ${v.negocio}`, `You accepted ${v.negocio}`), E2("El equipo de To'Latino lo revisa y espera 72 horas por seguridad. Te avisamos cuando sea tuyo; hasta entonces no cambia nada.", "The To'Latino team reviews it and waits 72 hours for safety. We let you know when it is yours; until then nothing changes."))}
    {v.gente.length ? <><Grupo t={E2("Quién está en el equipo", "Who is on the team")}>{v.gente.map((g, i) => <Renglon key={i} cara={<span className="lc-cir lc-tr-ini" aria-hidden="true">{g.nombre.slice(0, 1).toUpperCase()}</span>} t={g.nombre} d={g.panel && g.puerta ? E2("Entra al panel y escanea en la puerta", "Opens the dashboard and scans at the door") : g.puerta ? E2("Escanea en la puerta", "Scans at the door") : E2("Entra al panel", "Opens the dashboard")} />)}</Grupo>
      <p className="lc-gris lc-leg">{E2("Cuando el negocio sea tuyo, quien ya entraba al panel se queda sin permisos y los porteros terminan solo el evento que ya les toca. Tú decides quién sigue.", "Once the business is yours, people who could open the dashboard lose their access and door staff only finish the event already under way. You decide who stays.")}</p></> : null}{irCuenta}</>);

  const { panel: p, puerta: q } = v.cuantos;
  return marco(<>
    <NegocioN t={v.negocio} d={E2(`${v.de} te lo quiere pasar`, `${v.de} wants to hand it to you`)} />
    <Grupo t={E2("Lo que recibes", "What you receive")}>
      <Renglon ic="gente" t={p === 0 ? E2("Nadie más entra al panel", "No one else opens the dashboard") : p === 1 ? E2("1 persona entra al panel", "1 person opens the dashboard") : E2(`${p} personas entran al panel`, `${p} people open the dashboard`)} d={p ? E2("Quedan sin permisos. Tú decides quién sigue", "They lose access. You decide who stays") : undefined} />
      <Renglon ic="bol" t={q === 0 ? E2("Nadie más escanea en la puerta", "No one else scans at the door") : q === 1 ? E2("1 persona escanea en la puerta", "1 person scans at the door") : E2(`${q} personas escanean en la puerta`, `${q} people scan at the door`)} d={q ? E2("Terminan solo el evento que ya les toca", "They only finish the event already under way") : undefined} />
      <Renglon ic="reci" t={E2("Ventas y clientes de antes", "Past sales and customers")} d={E2("Los ves para atender garantías y reclamos. Lo que cobró el dueño anterior y lo que llegó a su banco, no", "You see them to handle warranties and claims. Not what the previous owner was paid or what went to their bank")} />
      <Renglon ic="tarj" t={v.cobro ? E2("Cobros con tarjeta: cuenta conectada", "Card payouts: account connected") : E2("Cobros con tarjeta: sin cuenta", "Card payouts: no account")} d={v.cobro ? E2("Los envíos al banco del negocio esperan a que confirmes esa cuenta o conectes la tuya. Las ventas siguen", "The business’s bank payouts wait until you confirm that account or connect yours. Sales continue") : E2("Conectas la tuya para cobrar con tarjeta", "Connect yours to take cards")} />
      <Renglon ic="estr" t={v.pro ? E2("Plan Pro", "Pro plan") : E2("Plan Free", "Free plan")} d={v.pro ? E2("Para seguir con Pro pones tu tarjeta: la de antes deja de pagar", "To keep Pro you add your card: the previous one stops paying") : undefined} />
    </Grupo>
    <p className="lc-gris lc-leg">{E2("Si aceptas, el equipo de To'Latino lo aprueba y entonces pasas a ser el dueño: decides quién entra, los precios y los cobros.", "If you accept, the To'Latino team approves it and then you become the owner: you decide who gets in, the prices and the payouts.")}</p>
    {error}
    <button type="button" className="lc-gde lc-mt" disabled={!!busy} onClick={() => responder(true)}>{busy === "si" ? E2("Aceptando…", "Accepting…") : E2("Aceptar el negocio", "Accept the business")}</button>
    <button type="button" className="lc-b2 lc-anc" disabled={!!busy} onClick={() => setHoja(true)}>{E2("No lo quiero", "I don’t want it")}</button>
    <p className="lc-gris lc-leg">{E2(`Vence el ${vence.replace(/\.$/, "")}.`, `It expires ${vence}.`)}</p>
    {hoja ? <Pregunta t={E2("¿No lo quieres?", "You don’t want it?")} d={E2(`Se lo decimos a ${v.de} y el enlace deja de servir.`, `We let ${v.de} know and the link stops working.`)} si={E2("No lo quiero", "I don’t want it")} no={E2("Volver", "Back")} cerrarL={cerrarL} alSi={() => responder(false)} cerrar={() => setHoja(false)} /> : null}</>);
}
