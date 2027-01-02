"use client";
/* 30 dic (MF) · «Pasar mi negocio» en la app nueva. Quién puede, a quién, los frenos y los plazos los decide el servidor (lib/traspaso.ts) y los trae ../Pasar.tsx; aquí solo se pinta. El teléfono de la
   otra persona sale solo por sus 4 últimos hasta que lo acepta, como siempre. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { BarraAtras, Grupo, Pildora, Renglon, Vacio } from "@tolatino/ui/limpio-mas";
import { useState, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { TraspasoDueno } from "@/lib/traspaso";
import { Casillas, ErrorN, NegocioN, Pasos, Pregunta, Puntos } from "../../../../../../recuperar/limpio/Piezas";
import { MenuCuenta } from "../../../../../limpio/MenuCuenta";
import type { CtxPasar } from "../Pasar";

const OTRA = "otra";
export function VistaPasar({ es, nombre, aviso, cuando, ajustes, v, foto, que }: CtxPasar & { foto: string | null; que: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), dia = (x: string) => cuando(x).replace(/,? (a las|at) .+$/, "").replace(/, \d{1,2}:\d{2}.*$/, ""), [hoja, setHoja] = useState(false), [otra, setOtra] = useState<string | null>(null);
  const marco = (dentro: ReactNode) => (
    <div data-lc="" className="lc-tr" data-screen-label="USR-PASAR"><div className="lc-pag"><div className="cl-cug"><MenuCuenta es={es} code="USR-AJUSTES" /><div className="cl-cuc lc-tras lc-tr-cta"><BarraAtras t={E2("Pasar mi negocio", "Hand over my business")} volver={E2("Ajustes", "Settings")} al={ajustes} />{nombre ? <NegocioN foto={foto} t={nombre} d={que} /> : null}{dentro}</div></div></div>
      {aviso ? <div role="status" className="lc-avi">{aviso}</div> : null}</div>);
  const pediste = E2("Lo pediste", "You asked"), acepta = (q: string) => E2(`Lo acepta ${q}`, `${q} accepts it`), alguien = E2("la otra persona", "The other person"), aprueba = E2("Lo aprueba To'Latino", "To'Latino approves it");
  const irAjustes = <button type="button" className="lc-b2 lc-anc" onClick={ajustes}>{E2("Ir a Ajustes", "Go to Settings")}</button>;

  if (v.k === "no") return marco(<Vacio icono={<Ic n="tienda" s={34} />} t={E2("No se puede abrir", "It can’t be opened")} d={v.porque} b={E2("Ir a Ajustes", "Go to Settings")} al={ajustes} />);
  if (v.k === "terminado") return marco(<>
    <div className="lc-caja lc-tr-est"><Pildora c="ok">{E2("Ya no es tuyo", "It is no longer yours")}</Pildora><p>{E2("Saliste de su panel y tu tarjeta ya no paga su plan.", "You left its dashboard and your card no longer pays for its plan.")}</p>
      <Pasos l={[{ t: pediste, e: "ya" }, { t: acepta(v.x.a), e: "ya" }, { t: aprueba, d: dia(v.x.fecha), e: "ya" }]} /></div>
    <p className="lc-gris lc-leg">{E2("Lo ves aquí por 30 días.", "You can see it here for 30 days.")}</p></>);

  if (v.k === "curso") {
    const { t } = v, acepto = t.estado === "accepted", quien = t.quien ?? E2(`el teléfono terminado en ${t.l4 ?? "····"}`, `The phone ending in ${t.l4 ?? "····"}`);
    return marco(<>
      <div className="lc-caja lc-tr-est"><Pildora c={acepto ? "vi" : "av"}>{acepto ? E2("Ya lo aceptaron", "They accepted it") : E2("Esperando que lo acepten", "Waiting for them to accept")}</Pildora>
        <p>{acepto ? E2("Falta que el equipo de To'Latino lo revise. Espera 72 horas desde el aviso que te mandamos.", "The To'Latino team still has to review it: they wait 72 hours from the notice we sent you.") : E2("Mandamos un enlace por mensaje. Solo se abre con ese teléfono.", "We sent a link by text. It only opens with that phone.")}</p>
        <Pasos l={[{ t: pediste, d: dia(t.pedido), e: "ya" },
          acepto ? { t: acepta(quien), d: t.acepto ? dia(t.acepto) : undefined, e: "ya" } : { t: acepta(quien), d: E2(`El enlace vence el ${dia(t.vence)}`, `The link expires ${dia(t.vence)}`), e: "aq" },
          { t: aprueba, d: acepto ? (t.desde ? E2(`Desde el ${dia(t.desde)}`, `From ${dia(t.desde)}`) : E2("Cuando te llegue nuestro aviso", "Once our notice reaches you")) : undefined, e: acepto ? "aq" : undefined }]} /></div>
      <p className="lc-gris lc-leg">{E2("Hasta que se apruebe, el negocio sigue siendo tuyo.", "Until it is approved, the business is still yours.")}</p>
      <button type="button" className="lc-b2 lc-anc" disabled={v.busy} onClick={() => setHoja(true)}>{E2("Cancelar", "Cancel")}</button>
      {hoja ? <Pregunta t={E2("¿Cancelar?", "Cancel?")} d={E2("El enlace deja de servir. Si cambias de idea, lo pides otra vez.", "The link stops working. If you change your mind, you ask again.")} si={E2("Sí, cancelar", "Yes, cancel")} no="No" cerrarL={E2("Cerrar", "Close")} alSi={v.cancelar} cerrar={() => setHoja(false)} /> : null}</>);
  }

  // El último, si ya terminó sin cambiar de dueño. «Empezar otra vez» solo pasa al formulario de siempre.
  const fin = (t: TraspasoDueno | null) => {
    const F: Partial<Record<TraspasoDueno["estado"], string>> = { declined: E2("No lo aceptaron", "It was declined"), canceled: E2("Lo cancelaste", "You canceled it"), expired: E2("Venció sin respuesta", "It expired with no answer"), rejected: E2("El equipo de To'Latino no lo aprobó", "The To'Latino team did not approve it") };
    if (!t || !F[t.estado]) return null;
    const fin = dia(t.termino ?? t.vence), no = t.estado === "rejected";
    return <section className="lc-caja lc-tr-est" aria-label={E2("Tu último traspaso", "Your last handover")}><Pildora c={no ? "ro" : undefined}>{F[t.estado]}</Pildora><p>{E2("El negocio sigue siendo tuyo.", "The business is still yours.")}</p>
      <Pasos l={[{ t: pediste, d: dia(t.pedido), e: "ya" }, no ? { t: acepta(t.quien ?? alguien), e: "ya" } : t.estado === "canceled" ? { t: acepta(alguien) } : { t: acepta(alguien), d: t.estado === "declined" ? E2("No quiso", "They said no") : E2("No respondió", "No answer"), e: "mal" }, { t: aprueba, d: no ? `${E2("No lo aprobó", "Not approved")}, ${fin}` : undefined, e: no ? "mal" : undefined }]} /></section>;
  };
  if (v.k === "freno") return marco(<>{fin(v.t)}<div className="lc-tr-avi" role="note"><Ic n="cand" s={20} /><span><b>{E2("Ahora no se puede pasar", "It can’t be handed over now")}</b>{v.porque}</span></div>{irAjustes}</>);

  const ultimo = v.enviado || otra === v.t?.id ? null : fin(v.t);
  if (ultimo) return marco(<>{ultimo}<button type="button" className="lc-gde lc-mt" onClick={() => setOtra(v.t!.id)}>{E2("Empezar otra vez", "Start over")}</button></>);

  if (v.enviado) return marco(<>
    <h2>{E2("Escribe el código", "Enter the code")}</h2><p className="lc-gris">{E2(`Es para saber que eres tú. Lo mandamos a tu teléfono. No se lo des a nadie.`, `It tells us it is you. We sent it to your phone. Do not share it with anyone.`)}</p>
    <Casillas l={E2("Código que te mandamos por SMS", "Code we texted you")} ph="482913" v={v.code} on={v.setCode} />
    {v.prueba ? <p className="lc-tr-pru">{E2(`Sandbox: el código es ${v.prueba} (en producción llega por SMS).`, `Sandbox: the code is ${v.prueba} (in production it arrives by text).`)}</p> : null}
    {v.err ? <ErrorN>{v.err}</ErrorN> : null}
    <button type="button" className="lc-gde lc-mt" disabled={!/^\d{6}$/.test(v.code) || v.busy} onClick={v.mandar}>{v.quien === OTRA ? E2("Pasar el negocio a ese teléfono", "Hand the business to that phone") : E2(`Pasar el negocio a ${v.para}`, `Hand the business to ${v.para}`)}</button>
    <button type="button" className="lc-lnk" onClick={v.cambiar}>{E2("Cambiar la persona", "Change the person")}</button><br /><button type="button" className="lc-lnk" disabled={v.busy} onClick={v.pedirCodigo}>{E2("Mandar otro código", "Send another code")}</button></>);

  const fila = (id: string, cara: ReactNode, t: string, d: string) => <Renglon key={id} k="lc-tr-sel" cara={cara} t={t} d={d} al={() => v.setQuien(id)} aria-pressed={v.quien === id} der={v.quien === id ? <Ic n="ok" /> : null} />;
  return marco(<>
    <h2>{E2("¿A quién se lo pasas?", "Who are you handing it to?")}</h2>
    {v.equipo.length ? <><p className="lc-gris">{E2("De tu equipo", "From your team")}</p><div>{v.equipo.map((m) => fila(m.id, <span className="lc-cir lc-tr-ini" aria-hidden="true">{m.nombre.slice(0, 1).toUpperCase()}</span>, m.nombre, (es ? m.rol?.es : m.rol?.en || m.rol?.es) || E2("De tu equipo", "On your team")))}
      {fila(OTRA, <span className="lc-cir"><Ic n="yo" /></span>, E2("Otra persona", "Someone else"), E2("Con su teléfono", "With their phone"))}</div></> : null}
    {v.quien === OTRA ? <label className="lc-campo"><b>{E2("Su teléfono", "Their phone")}</b><input type="tel" inputMode="tel" maxLength={18} value={v.num} onChange={(e) => v.setNum(e.target.value)} placeholder="(570) 555-0147" /></label> : null}
    <button type="button" className="lc-gde lc-mt" disabled={!v.listo || v.busy} onClick={v.pedirCodigo}>{E2("Mandarme el código", "Text me the code")}</button>
    <Grupo t={E2("Cómo funciona", "How it works")}><Puntos l={[E2("La otra persona lo acepta con su teléfono y el equipo de To'Latino lo aprueba.", "The other person accepts it with their phone and the To'Latino team approves it."), E2("Hasta entonces sigue siendo tuyo. Después sales de su panel y tu tarjeta deja de pagar.", "Until then it is still yours. After that you leave its dashboard and your card stops paying."),
      E2("Quien lo recibe ve los pedidos y citas que siguen abiertos. Lo terminado antes se queda contigo, salvo un trabajo con garantía vigente. No ve lo que cobraste.", "Whoever receives it sees the orders and bookings that are still open. What was finished before stays with you, except a job with a warranty in force. They don’t see what you were paid."), E2("Antes de entregarlo puedes bajar tu archivo en Panel › Más › Exportar los datos del negocio.", "Before you hand it over, you can download your file in Dashboard › More › Export business data."), E2("Las reseñas, los pedidos y las citas siguen igual.", "Reviews, orders and bookings stay the same.")]} /></Grupo></>);
}
