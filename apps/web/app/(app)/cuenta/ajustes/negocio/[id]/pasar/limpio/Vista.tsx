"use client";
/* 30 dic (MF) · «Pasar mi negocio» en la app nueva. Quién puede, a quién, los frenos y los plazos los decide el servidor (lib/traspaso.ts) y los trae ../Pasar.tsx; aquí solo se pinta. El teléfono de la
   otra persona sale solo por sus 4 últimos hasta que lo acepta, como siempre. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { BarraAtras, Grupo, Pildora, Renglon, Vacio } from "@tolatino/ui/limpio-mas";
import { useState, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { TraspasoDueno } from "@/lib/traspaso";
import { Casillas, ErrorN, NegocioN, Pasos, Pregunta, Puntos } from "../../../../../../recuperar/limpio/Piezas";
import type { CtxPasar } from "../Pasar";

const OTRA = "otra";
export function VistaPasar({ es, nombre, aviso, cuando, ajustes, v }: CtxPasar) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [hoja, setHoja] = useState(false), [otra, setOtra] = useState<string | null>(null);
  const marco = (dentro: ReactNode) => (
    <div data-lc="" className="lc-tr" data-screen-label="USR-PASAR"><div className="lc-pag lc-tras lc-tr-cta"><BarraAtras t={E2("Pasar mi negocio", "Hand over my business")} volver={E2("Ajustes", "Settings")} al={ajustes} />{nombre ? <NegocioN t={nombre} /> : null}{dentro}</div>
      {aviso ? <div role="status" className="lc-avi">{aviso}</div> : null}</div>);
  const pediste = E2("Lo pediste", "You asked"), acepta = E2("Lo acepta la otra persona", "The other person accepts it"), aprueba = E2("Lo aprueba To'Latino", "To'Latino approves it");
  const irAjustes = <button type="button" className="lc-b2 lc-anc" onClick={ajustes}>{E2("Ir a Ajustes", "Go to Settings")}</button>;

  if (v.k === "no") return marco(<Vacio icono={<Ic n="tienda" s={34} />} t={E2("No se puede abrir", "It can’t be opened")} d={v.porque} b={E2("Ir a Ajustes", "Go to Settings")} al={ajustes} />);
  if (v.k === "terminado") return marco(<>
    <div className="lc-caja lc-tr-est"><Pildora c="ok">{E2("Ya no es tuyo", "It is no longer yours")}</Pildora><p>{E2("El equipo de To'Latino aprobó el traspaso. Saliste de su panel y tu tarjeta ya no paga su plan.", "The To'Latino team approved the handover. You left its dashboard and your card no longer pays for its plan.")}</p>
      <Pasos l={[{ t: pediste, e: "ya" }, { t: E2(`Lo aceptó ${v.x.a}`, `${v.x.a} accepted it`), d: E2("Nuevo dueño", "New owner"), e: "ya" }, { t: E2("Lo aprobó To'Latino", "To'Latino approved it"), d: cuando(v.x.fecha), e: "ya" }]} /></div>
    <p className="lc-gris lc-leg">{E2("Lo ves aquí por 30 días.", "You can see it here for 30 days.")}</p>{irAjustes}</>);

  if (v.k === "curso") {
    const { t } = v, acepto = t.estado === "accepted", tel = E2(`Teléfono que termina en ${t.l4 ?? "····"}`, `Phone ending in ${t.l4 ?? "····"}`);
    return marco(<>
      <div className="lc-caja lc-tr-est"><Pildora c={acepto ? "vi" : "av"}>{acepto ? E2("Ya lo aceptaron", "They accepted it") : E2("Esperando que lo acepten", "Waiting for them to accept")}</Pildora>
        <p>{acepto ? E2("Falta que el equipo de To'Latino lo revise: espera 72 horas desde el aviso que te mandamos.", "The To'Latino team still has to review it: they wait 72 hours from the notice we sent you.") : E2("Mandamos un enlace por SMS. Solo se abre entrando con ese teléfono.", "We sent a link by text. It only opens when signing in with that phone.")}</p>
        <Pasos l={[{ t: pediste, d: cuando(t.pedido), e: "ya" },
          acepto ? { t: t.quien ? E2(`Lo aceptó ${t.quien}`, `${t.quien} accepted it`) : E2("Lo aceptó la otra persona", "The other person accepted it"), d: [t.quien ? "" : tel, t.acepto ? cuando(t.acepto) : ""].filter(Boolean).join(". ") || undefined, e: "ya" }
            : { t: acepta, d: E2(`${tel}. El enlace vence el ${cuando(t.vence)}`, `${tel}. The link expires ${cuando(t.vence)}`), e: "aq" },
          { t: aprueba, d: acepto ? (t.desde ? E2(`Desde el ${cuando(t.desde)}`, `From ${cuando(t.desde)}`) : E2("Cuando te llegue nuestro aviso", "Once our notice reaches you")) : undefined, e: acepto ? "aq" : undefined }]} /></div>
      <p className="lc-gris lc-leg">{E2("Hasta que se apruebe, el negocio sigue siendo tuyo.", "Until it is approved, the business is still yours.")}</p>
      <button type="button" className="lc-b2 lc-anc" disabled={v.busy} onClick={() => setHoja(true)}>{E2("Cancelar el traspaso", "Cancel the handover")}</button>
      {hoja ? <Pregunta t={E2("¿Cancelar el traspaso?", "Cancel the handover?")} d={E2("El enlace deja de servir. Si cambias de idea, tienes que pedirlo otra vez.", "The link stops working. If you change your mind, you have to ask again.")} si={E2("Cancelar el traspaso", "Cancel the handover")} no="No" cerrarL={E2("Cerrar", "Close")} alSi={v.cancelar} cerrar={() => setHoja(false)} /> : null}</>);
  }

  // El último, si ya terminó sin cambiar de dueño. «Empezar otra vez» solo pasa al formulario de siempre.
  const fin = (t: TraspasoDueno | null) => {
    const F: Partial<Record<TraspasoDueno["estado"], string>> = { declined: E2("No lo aceptaron", "It was declined"), canceled: E2("Se canceló", "It was canceled"), expired: E2("Venció sin respuesta", "It expired with no answer"), rejected: E2("El equipo de To'Latino no lo aprobó", "The To'Latino team did not approve it") };
    if (!t || !F[t.estado]) return null;
    const dia = cuando(t.termino ?? t.vence), no = t.estado === "rejected";
    return <section className="lc-caja lc-tr-est" aria-label={E2("Tu último traspaso", "Your last handover")}><Pildora c={no ? "ro" : undefined}>{F[t.estado]}</Pildora><p>{E2("El negocio sigue siendo tuyo.", "The business is still yours.")}</p>
      {t.estado === "canceled" ? <p className="lc-gris">{dia}</p> : <Pasos l={[{ t: pediste, d: cuando(t.pedido), e: "ya" }, no ? { t: E2("Lo aceptó la otra persona", "The other person accepted it"), e: "ya" } : { t: acepta, d: `${t.estado === "declined" ? E2("No quiso", "They said no") : E2("No respondió", "No answer")}, ${dia}`, e: "mal" }, { t: aprueba, d: no ? `${E2("No lo aprobó", "Not approved")}, ${dia}` : undefined, e: no ? "mal" : undefined }]} />}</section>;
  };
  if (v.k === "freno") return marco(<>{fin(v.t)}<div className="lc-tr-avi" role="note"><Ic n="cand" s={20} /><span><b>{E2("Ahora no se puede pasar", "It can’t be handed over now")}</b>{v.porque}</span></div>{irAjustes}</>);

  const ultimo = v.enviado || otra === v.t?.id ? null : fin(v.t);
  if (ultimo) return marco(<>{ultimo}<button type="button" className="lc-gde lc-mt" onClick={() => setOtra(v.t!.id)}>{E2("Empezar otra vez", "Start over")}</button></>);

  if (v.enviado) return marco(<>
    <h2>{E2("Escribe el código", "Enter the code")}</h2><p className="lc-gris">{E2(`Es para saber que eres tú. Lo mandamos al ${v.tel}. No se lo des a nadie.`, `It tells us it is you. We sent it to ${v.tel}. Do not share it with anyone.`)}</p>
    <Casillas l={E2("Código que te mandamos por SMS", "Code we texted you")} ph="482913" v={v.code} on={v.setCode} />
    {v.prueba ? <p className="lc-tr-pru">{E2(`Sandbox: el código es ${v.prueba} (en producción llega por SMS).`, `Sandbox: the code is ${v.prueba} (in production it arrives by text).`)}</p> : null}
    {v.err ? <ErrorN>{v.err}</ErrorN> : null}
    <div className="lc-caja"><div className="lc-kv"><span>{E2("Se lo pasas a", "Handing it to")}</span><b>{v.para}</b></div></div>
    <button type="button" className="lc-gde lc-mt" disabled={!/^\d{6}$/.test(v.code) || v.busy} onClick={v.mandar}>{E2("Pasar el negocio", "Hand over the business")}</button>
    <div className="lc-gru"><Renglon ic="giro" t={E2("Mandar otro código", "Send another code")} al={v.pedirCodigo} off={v.busy} /><Renglon ic="gente" t={E2("Cambiar la persona", "Change the person")} al={v.cambiar} /></div></>);

  const fila = (id: string, cara: ReactNode, t: string, d: string) => <Renglon key={id} k="lc-tr-sel" cara={cara} t={t} d={d} al={() => v.setQuien(id)} aria-pressed={v.quien === id} der={v.quien === id ? <Ic n="ok" /> : null} />;
  return marco(<>
    <h2>{E2("¿A quién se lo pasas?", "Who are you handing it to?")}</h2>
    {v.equipo.length ? <><p className="lc-gris">{E2("De tu equipo", "From your team")}</p><div>{v.equipo.map((m) => fila(m.id, <span className="lc-cir lc-tr-ini" aria-hidden="true">{m.nombre.slice(0, 1).toUpperCase()}</span>, m.nombre, (es ? m.rol?.es : m.rol?.en || m.rol?.es) || E2("De tu equipo", "On your team")))}
      {fila(OTRA, <span className="lc-cir"><Ic n="yo" /></span>, E2("Otra persona", "Someone else"), E2("Con su teléfono", "With their phone"))}</div></> : null}
    {v.quien === OTRA ? <label className="lc-campo"><b>{E2("Su teléfono", "Their phone")}</b><input type="tel" inputMode="tel" maxLength={18} value={v.num} onChange={(e) => v.setNum(e.target.value)} placeholder="(570) 555-0100" /><small className="lc-leg">{E2("De EE. UU., 10 números. Le llega un SMS con un enlace que vence en 7 días.", "US number, 10 digits. They get a text with a link that expires in 7 days.")}</small></label> : null}
    <button type="button" className="lc-gde lc-mt" disabled={!v.listo || v.busy} onClick={v.pedirCodigo}>{E2("Mandarme el código", "Text me the code")}</button>
    <Grupo t={E2("Cómo funciona", "How it works")}><Puntos l={[E2("La otra persona lo acepta con su teléfono y el equipo de To'Latino lo aprueba.", "The other person accepts it with their phone and the To'Latino team approves it."), E2("Hasta entonces el negocio sigue siendo tuyo. Después sales de su panel y tu tarjeta deja de pagar.", "Until then the business is still yours. After that you leave its dashboard and your card stops paying.")]} /></Grupo>
    <Grupo t={E2("Qué verá el nuevo dueño", "What the new owner will see")}><Puntos l={[E2("Las ventas y los clientes de antes, para atender garantías y reclamos.", "Past sales and customers, to handle warranties and claims."), E2("No verá lo que cobraste ni lo que llegó a tu banco.", "They won’t see what you were paid or what went to your bank.")]} /></Grupo></>);
}
