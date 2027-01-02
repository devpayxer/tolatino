"use client";
/* 30 dic (MF) · «Un negocio para ti» en la app nueva: qué recibes y aceptar o no. Fuera del grupo (app): no lleva cabecera, y trae sus propios estilos. Los nombres de quienes entran llegan del servidor
   solo cuando ya aceptaste; antes, cuántos son. Aquí solo se pinta. */
import { BarraAtras, Grupo, Renglon } from "@tolatino/ui/limpio-mas";
import { useState, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ErrorN, NegocioN, Pregunta } from "../../../(app)/recuperar/limpio/Piezas";
import type { CtxRecibir } from "../Recibir";
import { Verificado } from "@tolatino/ui/limpio-cliente";
import type { DibujosRcb, NegRcb } from "./Puerta";

const soloDia = (x: string) => x.replace(/,? (a las|at) .+$/, "").replace(/, \d{1,2}:\d{2}.*$/, "").replace(/\.$/, "");

export function VistaRecibir({ es, v, hecho, busy, err, vence, responder, otroTel, queda, cerrarQueda, cuenta, dib, neg }: CtxRecibir & { dib: DibujosRcb; neg: NegRcb }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [hoja, setHoja] = useState(false), cerrarL = E2("Cerrar", "Close");
  const marco = (dentro: ReactNode) => <main data-lc="" className="lc-tr" data-screen-label="Traspaso · recibir un negocio"><div className="lc-pag lc-tras"><BarraAtras t={E2("Un negocio para ti", "A business for you")} volver={E2("Mi cuenta", "My account")} al={cuenta} />{dentro}</div></main>;
  const irCuenta = <button type="button" className="lc-b2 lc-anc" onClick={cuenta}>{E2("Ir a mi cuenta", "Go to my account")}</button>, error = err ? <ErrorN>{err}</ErrorN> : null;
  const listo = (d: ReactNode, t: string, s: string) => <div className="lc-listo"><span aria-hidden="true">{d}</span><h2>{t}</h2><p className="lc-gris">{s}</p></div>;

  if (hecho === "no") return marco(<>{listo(dib.pagina, E2("No lo aceptaste", "You declined it"), v ? E2(`Se lo decimos a ${v.de}. El negocio sigue siendo suyo.`, `We let ${v.de} know. The business is still theirs.`) : E2("Se lo decimos a quien te lo quiso pasar. El negocio sigue siendo suyo.", "We let the person who offered it know. The business is still theirs."))}{irCuenta}</>);
  if (!v) return marco(<>
    {listo(dib.recibo, E2("Este enlace no sirve", "This link does not work"), E2("Venció, lo cancelaron o es para otro teléfono. Entra con el teléfono al que llegó el mensaje.", "It expired, it was canceled or it is for another phone. Sign in with the phone that got the message."))}
    {error}<button type="button" className="lc-gde lc-mt" onClick={otroTel}>{E2("Entrar con otro teléfono", "Sign in with another phone")}</button>
    {queda ? <Pregunta t={queda.titulo} d={queda.sub} si={queda.si} no={E2("Volver", "Back")} cerrarL={cerrarL} alSi={queda.alSi} cerrar={cerrarQueda} /> : null}</>);
  if (hecho === "si" || v.estado === "accepted") return marco(<>
    {listo(dib.llego, E2("Lo aceptaste", "You accepted it"), E2("El equipo de To'Latino lo revisa y espera 72 horas por seguridad. Te avisamos cuando sea tuyo.", "The To'Latino team reviews it and waits 72 hours for safety. We let you know when it is yours."))}
    {v.gente.length ? <><Grupo t={E2("Quién está en el equipo", "Who is on the team")}>{v.gente.map((g, i) => <Renglon key={i} cara={<span className="lc-cir lc-tr-ini" aria-hidden="true">{g.nombre.slice(0, 1).toUpperCase()}</span>} t={g.nombre} d={g.panel && g.puerta ? E2("Entra al panel y escanea en la puerta", "Opens the dashboard and scans at the door") : g.puerta ? E2("Escanea en la puerta", "Scans at the door") : E2("Entra al panel", "Opens the dashboard")} />)}</Grupo>
      <p className="lc-gris lc-leg">{E2("Cuando sea tuyo, se quedan sin permisos hasta que tú decidas quién sigue.", "Once it is yours, they lose their access until you decide who stays.")}</p></> : null}{irCuenta}</>);

  const { panel: p, puerta: q } = v.cuantos;
  return marco(<>
    <NegocioN foto={neg?.foto ?? null} t={<>{v.negocio}{neg?.sello ? <> <Verificado l={E2("Verificado", "Verified")} /></> : null}</>} d={E2(`${v.de} te lo quiere pasar`, `${v.de} wants to hand it to you`)} />
    <Grupo t={E2("Lo que recibes", "What you receive")}>
      {neg ? <Renglon ic="tienda" t={E2("La página, con sus reseñas", "The page, with its reviews")} d={E2(`${neg.resenas} ${neg.resenas === 1 ? "reseña" : "reseñas"} y ${neg.siguen} ${neg.siguen === 1 ? "seguidor" : "seguidores"}`, `${neg.resenas} review${neg.resenas === 1 ? "" : "s"} and ${neg.siguen} follower${neg.siguen === 1 ? "" : "s"}`)} /> : null}
      <Renglon ic="gente" t={p === 0 ? E2("Nadie más entra al panel", "No one else opens the dashboard") : p === 1 ? E2("1 persona entra al panel", "1 person opens the dashboard") : E2(`${p} personas entran al panel`, `${p} people open the dashboard`)} d={p ? E2("Quedan sin permisos. Tú decides quién sigue", "They lose access. You decide who stays") : undefined} />
      <Renglon ic="bol" t={q === 0 ? E2("Nadie más escanea en la puerta", "No one else scans at the door") : q === 1 ? E2("1 persona escanea en la puerta", "1 person scans at the door") : E2(`${q} personas escanean en la puerta`, `${q} people scan at the door`)} d={q ? (q === 1 ? E2("Termina solo el evento que ya le toca", "They only finish the event already under way") : E2("Terminan solo el evento que ya les toca", "They only finish the event already under way")) : undefined} />
      <Renglon ic="reci" t={E2("Los pedidos y las citas", "Orders and bookings")} d={E2("Ves los pedidos y citas que siguen abiertos. Lo terminado antes se queda con el dueño anterior, salvo un trabajo con garantía vigente. No ves lo que cobró.", "You see the orders and bookings that are still open. What was finished before stays with the previous owner, except a job with a warranty in force. You don’t see what they were paid.")} />
      <Renglon ic="tarj" t={E2("Los cobros con tarjeta", "Card payments")} d={v.cobro ? E2("Conectas tu cuenta. Mientras, los envíos al banco esperan", "You connect your account. Meanwhile, bank payouts wait") : E2("Conectas tu cuenta", "You connect your account")} />
      <Renglon ic="estr" t={v.pro ? E2("Plan Pro", "Pro plan") : E2("Plan Free", "Free plan")} d={v.pro ? E2("Para seguir, pones tu tarjeta", "To keep it, you add your card") : undefined} />
    </Grupo>
    {error}
    <button type="button" className="lc-gde lc-mt" disabled={!!busy} onClick={() => responder(true)}>{busy === "si" ? E2("Aceptando…", "Accepting…") : E2("Aceptar el negocio", "Accept the business")}</button>
    <button type="button" className="lc-b2 lc-anc" disabled={!!busy} onClick={() => setHoja(true)}>{E2("No lo quiero", "I don’t want it")}</button>
    <p className="lc-gris lc-leg">{E2(`Vence el ${soloDia(vence)}.`, `It expires ${soloDia(vence)}.`)}</p>
    {hoja ? <Pregunta t={E2("¿No lo quieres?", "You don’t want it?")} d={E2(`Se lo decimos a ${v.de} y el enlace deja de servir.`, `We let ${v.de} know and the link stops working.`)} si={E2("No lo quiero", "I don’t want it")} no={E2("Volver", "Back")} cerrarL={cerrarL} alSi={() => responder(false)} cerrar={() => setHoja(false)} /> : null}</>);
}
