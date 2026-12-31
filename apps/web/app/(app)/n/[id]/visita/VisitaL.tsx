"use client";
/* 30 dic (MG) · La visita a tu casa y la cita del taller con el diseño nuevo (cliente.limpio): lo tuyo, qué pasa, cuándo y el total, en una página. Como Thumbtack (preguntas que se tocan) y Housecall Pro
   (franja de llegada y qué se paga hoy). Solo pinta: el precio, el depósito, los plazos y lo que falta salen de useVisita (Visita.tsx). */
import { AvisoLf, CampoLf, CantidadLf, FilaLf, PildoraLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd as dinero, tecleo } from "@/lib/dinero-comun";
import { cantidadPregunta } from "@/lib/oficios-texto";
import { MetodoPago } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { enFrase } from "../limpio/Comun";
import { Flujo, NotaL, PlazoL, QueEs, Tramo } from "../limpio/Flujo";
import { FotosL } from "../limpio/FotosL";
import { LugarL } from "../limpio/LugarL";
import { AreaL, CobroL, corto, DatoL, FotosTr, HoraL, PilsL, sigL, UnaL, useEtiqueta } from "../limpio/Pide";
import { PreguntasL } from "../limpio/PreguntasL";
import { HojaCasaL, HojaVehiculoL } from "../limpio/ServOficios";
import { zonaCarro } from "./acciones";
import { AREAS, EJ, horaL, LIGHTS, useVisita, type PropsVisita } from "./Visita";

export function VisitaL(p: PropsVisita) {
  const v = useVisita(p), { op, s, a, es, E2, nm, auto, pre, H, uni, cp, dep, V, sinMid, noSe } = v, et = useEtiqueta(v.label), neg = op.negocio;
  const que = <QueEs foto={s.foto} neg={neg.nombre} t={nm(s.name)} d={[...v.ol.map((x) => nm(x.o!.n)), ...v.al.map((x) => nm(x.n))].join(", ") || undefined} l={`${v.tarifa.replace(/ · /g, ", ")}${dep ? `, ${E2("depósito", "deposit")} ${dinero(dep)}` : ""}`} ic={auto ? "carro" : "casa"} />;
  const medir = v.mide ? <Tramo t={cantidadPregunta(uni!, es)}><CampoLf l={cantidadPregunta(uni!, es)} oculta data-mide="" value={sinMid ? "" : v.midT} disabled={sinMid} onChange={(e) => v.setMidT(tecleo(e.target.value).slice(0, 8))} placeholder={`${E2("Ej.: ", "E.g. ")}${EJ[uni!] ?? 10}`} inputMode="numeric" autoComplete="off" />
      <div className="lf-pils"><PildoraLf on={sinMid} onClick={() => v.setSinMid(!sinMid)}>{E2("No sé la medida", "I don't know")}</PildoraLf></div><p data-cant-total="" className="lcf-hor">{v.midL}</p>{v.notaU ? <p data-nota-unidad="" className="lf-leg">{v.notaU.larga}</p> : null}<p className="lf-leg">{E2("Es un estimado: lo final se aprueba en tu casa.", "This is an estimate: you approve the final price at your home.")}</p></Tramo>
    : uni ? <div><div className="lcf-cuan"><span><b>{enFrase(cantidadPregunta(uni, es))}</b><small data-cant-total="" className="lcf-l">{v.cantL}</small></span><div data-cant=""><CantidadLf q={v.cant} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} onMenos={v.menos} onMas={v.mas} offMenos={v.cant <= v.minU} offMas={v.cant >= v.tope} /></div></div>
      {uni === "hora" ? <p className="lf-leg">{E2(`Mínimo ${v.minU} h. Es un estimado: lo final se aprueba en tu casa.`, `${v.minU} h minimum. This is an estimate: you approve the final price at your home.`)}</p> : null}</div> : null;
  const datos = <><>{v.vehM !== "no" || pre ? <Tramo t={v.vehM === "no" ? undefined : auto ? E2("Tu carro", "Your car") : E2("Tu casa", "Your home")}>
      {pre ? <div data-screen-label="Booking · con tu pre-estimado"><AvisoLf tono="ok" t={v.preL} /></div> : null}
      {v.vehM !== "no" ? <DatoL es={es} auto={auto} veh={v.vehU ?? null} casa={v.v.casa} cp={cp} fijo={v.fijo} al={() => v.v.setSheet(auto ? "veh" : "casa")} vacio={auto ? (v.vehM === "opt" ? E2("Agrega tu vehículo, si quieres", "Add your vehicle, if you want") : E2("Agrega tu vehículo", "Add your vehicle")) : v.casaPre ? E2("Ya no está guardada", "No longer saved") : E2("Agrega tu casa", "Add your home")} /> : null}
      {v.casaL ? <p className="lf-leg">{v.casaL}</p> : null}{v.vehFijo ? <p className="lf-leg">{E2("El precio es de este carro. Para otro, pide otra cotización.", "This price is for this car. For another one, request a new quote.")}</p> : null}</Tramo> : null}
      {v.tams.length ? <PilsL t={E2("¿De qué tamaño es?", "What size is it?")} L={v.tams.map(({ k, n, t, p: x }) => ({ k, t: `${t}, ${x}`, on: v.zSel === n, al: () => { v.setZSel(n); v.setH(null); } }))} /> : null}</>
    {medir}
    {v.pideMedida ? <Tramo t={E2("Medida de tus llantas", "Your tire size")}><CampoLf l={E2("Medida de tus llantas", "Your tire size")} oculta data-medida="" value={noSe ? "" : v.medida} disabled={noSe} onChange={(e) => v.setMedidaT(e.target.value.slice(0, 20))} placeholder="225/65R17" inputMode="text" autoCapitalize="characters" autoComplete="off" /><div className="lf-pils"><PildoraLf on={noSe} onClick={() => v.setNoSe(!noSe)}>{E2("No la sé", "I don't know")}</PildoraLf></div>
      <p className="lf-leg">{noSe ? E2("Está bien: el negocio la revisa cuando llegues.", "That is fine: the business checks it when you arrive.") : E2("Está en el costado de la llanta, por ejemplo 225/65R17. Se guarda en tu vehículo.", "It is on the sidewall of the tire, for example 225/65R17. It is saved to your vehicle.")}</p></Tramo> : null}
    {v.pideArea ? <PilsL t={E2("¿Dónde es?", "Where is it?")} L={AREAS(es).map(([k, t]) => ({ k, t, on: v.area === k, al: () => v.setArea(v.area === k ? null : k) }))} /> : null}
    {v.pideLuces ? <PilsL t={E2("¿Qué luces tiene encendidas?", "Which warning lights are on?")} op es={es} L={LIGHTS(es).map(([k, t]) => ({ k, t, on: v.luces.includes(k), al: () => v.setLuces(v.luces.includes(k) ? v.luces.filter((z) => z !== k) : [...v.luces, k]) }))} /> : null}
    {v.sinto ? <AreaL l={E2("¿Qué pasa?", "What is going on?")} op es={es} tope={400} value={v.nota} onCambio={v.setNota} ph={auto ? E2("Suena al frenar, más en la mañana", "It squeals when braking, worse in the morning") : E2("Gotea debajo del fregadero", "It leaks under the sink")} /> : null}
    {v.fotosM !== "no" ? <FotosTr es={es} req={v.fotosM === "req"} pie={auto ? E2("Que no se vea la placa.", "Make sure the plate is not visible.") : E2("Una de lejos y una de cerca ayudan más.", "One from afar and one up close help most.")}><FotosL es={es} fotos={v.fotos} max={6} subiendo={v.subiendo} subir={v.subir} quitar={(id) => v.setFotos((L) => L.filter((z) => z.id !== id))} /></FotosTr> : null}
    {v.P ? <PreguntasL es={es} pide={{ ...v.P, aviso: undefined }} resp={v.resp} setResp={v.setResp} seguro={v.seguro} setSeguro={v.setSeguro} /> : null}{v.pide?.aviso && (v.P?.aviso || !auto) ? <AvisoLf data-pieza="aviso-servicio" t={nm(v.pide.aviso)} /> : null}</>;
  const tl = v.trLugares;
  const lugar = pre?.mode === "tr" && tl ? <Tramo t={E2("Recoger y entregar", "Pick up and deliver")} d={E2("Son los lugares de tu solicitud. Para cambiarlos, pide otra.", "These are the places from your request. To change them, make another request.")} data-pieza="lugares-traslado"><FilaLf i="pin" t={tl.origen} d={E2("Recoger", "Pick up")} /><FilaLf i="pin" t={tl.destino} d={E2("Entregar", "Deliver")} />{tl.millas != null ? <p className="lf-leg">{E2(`Recorrido: ${tl.millas} mi en línea recta`, `Distance: ${tl.millas} mi in a straight line`)}</p> : null}</Tramo>
    : v.dom ? <LugarL es={es} dirs={v.dirs} valor={v.lugar} onValor={v.setLugar} onEntrar={v.yo ? undefined : v.entrar} zona={{ negocio: neg.nombre, comprobar: (x) => zonaCarro(neg.id, x), onZona: v.setZona }} /> : null;
  const cuando = <><HoraL es={es} dias={v.dias} sel={`d${v.i}`} onDia={(n) => { v.setI(n); v.setH(null); }} espera={v.cargando && !H} ocupada={v.cargando} slots={v.slots} hora={v.hSel != null ? v.slotL(v.hSel) : null} onHora={v.setH} dos={!v.hora} titulo={v.hora ? E2("¿A qué hora?", "What time?") : E2("Llega entre", "Arrives between")}
      vacio={v.hora ? E2(`No quedan horas el ${v.diaL}`, `No times left on ${v.diaL}`) : E2(`No quedan franjas el ${v.diaL}`, `No windows left on ${v.diaL}`)} nota={uni === "hora" && !H?.sig ? E2("Baja las horas o pregúntale al negocio.", "Lower the hours or ask the business.") : null} sig={H?.sig ? { t: sigL(es, horaL(H.sig.m)), al: () => { v.setI(H.sig!.i); v.setH(null); } } : null}>
      {auto && pre?.mode !== "tr" ? <p className="lf-leg">{a.days ? E2(`Lo tienen ${a.days[0]}–${a.days[1]} días en el taller. Te avisan cuando esté listo.`, `They keep it ${a.days[0]}–${a.days[1]} days at the shop. They let you know when it is ready.`) : `${v.wL}.`}</p> : null}</HoraL>
    {!auto && s.k !== "pres" ? <Tramo t={E2("¿Vas a estar en casa?", "Will you be home?")}><AccesoL es={es} acceso={v.acceso} setAcceso={v.setAcceso} nota={v.accNota} setNota={v.setAccNota} /></Tramo> : null}</>;
  const fuera = [E2("SERVICIO", "SERVICE"), E2("NEGOCIO", "BUSINESS")], filas = v.filas.filter(([k, x]) => !fuera.includes(k) && x !== "—").map(([k, x]) => [k, v.hSel == null && /^(CUÁNDO|WHEN)$/.test(k) ? E2("Falta la hora", "Time missing") : x] as [string, string]);
  const antes = v.alInstante ? null : <PlazoL negocio={neg.id} i={v.i} m={v.hSel} quien={neg.nombre} resp={op.pol.resp} es={es} />;
  const extras = <>{v.inq ? <SwitchLf t={E2("Tengo el permiso de mi landlord", "I have my landlord’s permission")} d={E2("Obligatorio si alquilas: el negocio lo puede pedir al llegar.", "Required if you rent: the business may ask for it on arrival.")} on={v.landlord} onCambio={() => v.setLandlord(!v.landlord)} /> : null}
    {v.pidePiezas ? <SwitchLf t={auto ? E2("Guárdame las piezas viejas", "Keep my old parts") : E2("Déjame las piezas que cambien", "Leave me the parts they replace")} d={E2("Te las entregan al terminar.", "They hand them to you when done.")} on={v.piezas} onCambio={() => v.setPiezas(!v.piezas)} /> : null}<SwitchLf t={E2("Recordatorio", "Reminder")} d={E2("Te recordamos la cita en Avisos.", "We remind you of the booking in Alerts.")} on={v.sms} onCambio={() => v.setSms(!v.sms)} /></>;
  const cta = v.ocupado ? E2("Enviando…", "Sending…") : v.soloTarjeta ? v.tarjetaL2 : v.enviarL;
  return <Flujo es={es} pantalla={v.label} etiqueta={et} barraEtiqueta="Booking · barra" titulo={auto ? E2("Reservar tu cita", "Book your appointment") : E2("Reservar tu visita", "Book your visit")} volver={v.volver} error={v.error}
    izq={<>{que}{datos}{lugar}{cuando}{extras}</>} lado={<><CobroL es={es} pay={v.pay} sal={v.salidas} filas={filas} />{antes}</>}
    barra={{ k: v.payK, v: v.payV, cta, al: () => (v.soloTarjeta ? v.setHoja(true) : void v.enviar()), off: (!v.listo && !v.soloTarjeta) || v.ocupado, falta: !v.listo && !v.soloTarjeta ? corto(v.falta) : null }}
    capas={<><HojaVehiculoL v={v.v} vin={v.pideVin} /><HojaCasaL v={v.v} />{V.hoja}{v.llave.hoja}{v.hoja && v.pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={v.tarjetas} sel={v.tarjeta?.pm ?? null} declinada={v.declinada} modo={v.pago.modo} pk={v.pago.pk} nota={v.notaTarj} onClose={() => v.setHoja(false)} onUsar={v.usarTarj} /> : null}</>} />;
}
/* Quién abre la puerta: también lo usa la visita sin cargo. */
export function AccesoL({ es, acceso, setAcceso, nota, setNota }: { es: boolean; acceso: "casa" | "llave" | null; setAcceso: (x: "casa" | "llave") => void; nota: string; setNota: (x: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return <><UnaL l={E2("¿Vas a estar en casa?", "Will you be home?")} L={([["casa", E2("Sí", "Yes")], ["llave", E2("No, dejo cómo entrar", "No, I leave access instructions")]] as const).map(([k, l]) => ({ k, t: l, on: acceso === k, al: () => setAcceso(k) }))} />
    {acceso === "llave" ? <NotaL l={E2("Cómo entrar", "How to get in")} es={es} value={nota} onCambio={setNota} tope={120} ph={E2("Puerta del lado. La llave está con la vecina", "Side door. The key is with the neighbor")} /> : null}</>;
}
