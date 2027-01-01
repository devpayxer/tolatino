"use client";
/* APP-NEG-CITA-AYUDA y APP-NEG-CITA-AYUDA-ESTADO · móvil y desktop (diseño neg-cita-help.js, vistas pe / ps del
   prototipo): tu cita, fotos, qué pasó (motivo + nota + cuánto), qué quieres, cómo funciona y «Enviar solicitud»; luego el
   estado (pendiente, aceptó, te proponen un cambio, no pudo, en revisión de To'Latino, terminada), la respuesta del
   negocio, el camino (OrderTracker) y lo que mandaste. Compuesto con el sistema de diseño (Chip, Button, Icon, OrderTracker). */
import { volverA } from "@/lib/volver-atras";
import { dePedido } from "@/lib/palabra-pedido";
import { verAviso } from "@/lib/ver-aviso";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useRef, useState, type ComponentType, type ReactNode } from "react";
import type { CitaAyudaVista, MotivoCita, QuiereCita } from "@/lib/ayuda-cita";
import type { CitaVista } from "@/lib/citas";
import { fotoDe, subirFoto, subirFotoPrivada } from "@/lib/subir-foto";
import { ayudaCitaGarantia, ayudaCitaPedir, ayudaCitaResponder } from "./acciones";
import { CajaGarantia } from "./Garantia";
import type { VistaConGarantia } from "@/lib/garantia-reclamo";
import { uuid } from "@/lib/uuid";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { motivoAyuda } from "@/lib/ayuda-motivos";
import { cierraSola } from "@/lib/plazo-txt";
import { hayDelMes } from "@/lib/ayuda-plan-txt";
import { fotoFondo } from "@tolatino/ui";
import dynamic from "next/dynamic";

const AyudaForm = dynamic(() => import("./limpio/Ayuda").then((m) => m.AyudaForm), { loading: () => null });
const AyudaEstado = dynamic(() => import("./limpio/Ayuda").then((m) => m.AyudaEstado), { loading: () => null });
const AyudaNo = dynamic(() => import("./limpio/Ayuda").then((m) => m.AyudaNo), { loading: () => null });

type N = "Icon" | "Button" | "Chip" | "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;
import { CampoDinero } from "@tolatino/ui";
import { usd as dinero, cajaDinero, LIM_NUM } from "@/lib/dinero-comun";
import { precioCitaL } from "@/lib/oficios-texto";
const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w), backgroundSize: "cover", backgroundPosition: "center" } : {});
const K = "font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-4";
const T17 = "font-display text-[17px] font-extrabold leading-[1.2] tracking-[-0.03em]";
const RSN_B: [MotivoCita, string, string, boolean][] = [["cobro", "Cobraron más del precio publicado", "Charged more than the posted price", true], ["quien", "No me atendió quien reservé", "Not the person I booked", false],
  ["quedo", "No quedó como lo pedí", "It did not turn out as I asked", true], ["espera", "Esperé mucho a pesar de la cita", "Long wait despite the booking", false],
  ["dep", "No me devolvieron el depósito", "Deposit not returned", false], ["otro", "Otra cosa", "Something else", false]];
/* 22 dic (S4) · Los motivos que solo existen con la cita abierta, dichos por la persona. */
const RSN_ABIERTA = (E2: (es: string, en: string) => string, casa: boolean, ausente: boolean): Partial<Record<MotivoCita, string>> => ({ medias: E2("Dejaron el trabajo a medias", "They left the job half done"), noatendio: E2("No me atendieron", "They did not see me"), sifui: ausente ? E2("No fue así", "That is not right") : casa ? E2("Sí estuve", "I was there") : E2("Sí fui a mi cita", "I did come to my booking"), win: E2("No llegó en la franja", "Did not arrive in the window") });

/* Lo que la pantalla usa de la operación: una cita, o (4s) un pedido del mercado M-… o un apartado A-… armados igual. */
export type CabezaAyuda = Pick<CitaVista, "numero" | "con" | "model" | "svc" | "dep" | "pro" | "total"> & Partial<Pick<CitaVista, "st" | "paso" | "ymd" | "m" | "dom" | "rubro" | "cierre" | "ausencia" | "falto" | "plan">> & { desde?: boolean } & { negocio: Pick<CitaVista["negocio"], "nombre" | "telefono" | "foto">;
  // 4if · Visitas y pruebas (D-…): la copia del total que la persona vio al pedir y qué pidió (visita · prueba · cita…).
  copia?: { k: { es: string; en: string }; cents: number } | null; que?: string };
export function AyudaCita({ c, v, es, estaba = false, limpio = false }: { limpio?: boolean; c: CabezaAyuda; v: VistaConGarantia; es: boolean; estaba?: boolean }) {
  const solo = !!v.trabajo?.solo; // HGR-4 · solo cabe reclamar la garantía: «quedó mal», sin pedir dinero
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), P = (t: string) => (c.numero.startsWith("M-") ? dePedido(t) : t); // en un pedido del mercado se dice «pedido», nunca «cita»
  const router = useRouter();
  // Auto (CFG.ahelp) y Hogar (neg-hogar-rev.js): sus motivos, lo que se pide y sus textos; Belleza sigue igual (bhelp).
  // Doctores (neg-salud-rev.js RSN) y Profesionales (neg-pro-rev.js RSN): nada se cobra en la app; fotos privadas.
  const rub = v.rubro, sp = rub === "salud" || rub === "pro";
  // Mercados (neg-merc-rev.js RSN) y Tiendas (neg-tienda-rev.js RSN), 4s.
  // Fiestas (neg-fiesta-rev.js RSN) y Transporte (neg-trans-rev.js RSN), 4z: fotos obligatorias en lo acordado, faltó, cobro,
  // daños y equipaje; «Manejo inseguro» va directo a To'Latino.
  // Noche (neg-noche-rev.js RSN, 4nd): fotos del recibo o de la pantalla con el cover publicado (nunca de un ID); «Me sentí
  // inseguro» va directo a To'Latino.
  // Educación, Niños y Deporte (RSNS L24–26, 4ef): fotos del recibo, el contrato o lo publicado; «No cuidaron bien a mi niño» va
  // directo a To'Latino con el aviso de ChildLine (§6 #8).
  // Iglesias, Bienes Raíces y Autos (RSNS L27–29, 4if): fotos del recibo, el contrato o lo publicado; nada se cobró en la app. «Me pidieron
  // dinero por la ayuda», «Me cobraron por ver» y «Pidieron más para mudarme» van directo a To'Latino (Posible estafa) y lo ofrecido se pausa.
  const sd = rub === "fe" || rub === "inm" || rub === "dealer";
  // A-1 · Mercados y Tiendas: pagó con tarjeta y todavía no se le cobró (retenido, o ya suelto). No es «pagado en el local».
  const sinCobro = (rub === "merc" || rub === "tienda") && !!v.tarjeta && !v.depPagado;
  // 6d · Boletos (APP-EVT-AYUDA-PAGO): «Un problema con el pago» va directo a To'Latino (el cobro de boletos es de la plataforma).
  const RSN: [MotivoCita, string, string, boolean][] = rub === "evt" ? [["doble", "Me cobraron dos veces", "I was charged twice", false], ["monto", "El cobro no es el que vi", "The charge is not what I saw", false],
      ["sinbol", "Pagué y no tengo mis boletos", "I paid and I do not have my tickets", false], ["otro", "Otra cosa con el pago", "Something else about the payment", false]]
    : rub === "fe" ? [["cobro", "Me pidieron dinero por la ayuda", "They asked me for money for the help", true], ["idioma", "No había servicio en español", "There was no service in Spanish", false],
      ["horario", "Cambiaron la hora sin avisar", "They changed the time without notice", false], ["trato", "Me trataron mal", "They treated me badly", false], ["otro", "Otra cosa", "Something else", false]]
    : rub === "inm" ? [["ver", "Me cobraron por ver la propiedad", "They charged me to view the property", true], ["mudar", "Pidieron más para mudarme de lo publicado", "They asked for more to move in than posted", true],
      ["fotos", "No era como en las fotos", "It was not like the photos", false], ["nollego", "No llegaron a la visita", "They did not show up for the visit", false], ["otro", "Otra cosa", "Something else", false]]
    : rub === "dealer" ? [["precio", "El precio en la puerta fue más", "The out-the-door price was higher", true], ["titulo", "No me enseñaron el título", "They did not show me the title", false],
      ["fotos", "El carro no era como en las fotos", "The car was not like the photos", false], ["nollego", "El carro no estaba cuando fuiste", "The car was not there when you went", false], ["otro", "Otra cosa", "Something else", false]]
    : rub === "edu" ? [["cobro", "Cobraron más del total", "They charged more than the total", true], ["cert", "No me dieron el certificado prometido", "I did not get the promised certificate", false],
      ["horario", "No cumplieron el horario", "They did not keep the schedule", false], ["ensena", "No enseñan lo prometido", "They do not teach what was promised", false], ["otro", "Otra cosa", "Something else", false]]
    : rub === "ninos" ? [["cobro", "Cobraron más de lo que dijeron", "They charged more than stated", true], ["lic", "No tenían licencia", "They had no license", false],
      ["horario", "No cumplieron el horario", "They did not keep the schedule", false], ["cuidado", "No cuidaron bien a mi niño", "They did not take good care of my child", false], ["otro", "Otra cosa", "Something else", false]]
    : rub === "dep" ? [["cobro", "La cuota no fue la que vi", "The fee was not what I saw", true], ["salir", "No me dejan cancelar", "They will not let me cancel", true],
      ["horario", "No cumplieron el horario", "They did not keep the schedule", false], ["equipo", "El equipo o la cancha no sirven", "The equipment or field is not usable", false], ["otro", "Otra cosa", "Something else", false]]
    : rub === "noche" ? [["cover", "Cobraron más cover", "They charged more cover", true], ["lista", "No respetaron la lista", "They did not honor the list", false],
      ["mesa", "No respetaron la mesa", "They did not honor the table", false], ["minimo", "Cobraron el mínimo aparte", "They charged the minimum as an extra fee", true], ["inseguro", "Me sentí inseguro", "I felt unsafe", false],
      ["trato", "Mal trato en la puerta", "Treated badly at the door", false], ["dep", "No me descontaron el depósito", "They did not take the deposit off my bill", true], ["otro", "Otra cosa", "Something else", false]]
    : rub === "evp" ? [["nocomo", "No fue como lo acordamos", "It was not as agreed", true], ["falto", "Faltó algo de lo acordado", "Something agreed was missing", true],
      ["cobro", "Cobraron más de lo acordado", "They charged more than agreed", true], ["trato", "Mal trato", "I was treated badly", false], ["dep", "No me descontaron el depósito", "The deposit was not taken off", true], ["otro", "Otra cosa", "Something else", false]]
    : rub === "fiesta" ? [["nollego", "No llegaron", "They did not show up", false], ["tarde", "Llegaron tarde", "They arrived late", false],
      ["nocomo", "No quedó como lo acordado", "It was not as agreed", true], ["falto", "Faltó algo del paquete", "Something in the package was missing", true], ["cobro", "Cobraron más del paquete", "They charged more than the package", true],
      ["dano", "Dañaron algo o no recogieron", "They damaged something or did not pick up", true], ["otro", "Otra cosa", "Something else", false]]
    : rub === "trans" ? [["cobro", "Cobró más del precio cerrado", "Charged more than the fixed price", true], ["tarde", "Salió o llegó muy tarde", "Left or arrived very late", false],
      ["nollego", "No pasó a recogerme", "Did not pick me up", false], ["inseguro", "Manejo inseguro", "Unsafe driving", false], ["equipaje", "Perdió o dañó mi equipaje o caja", "Lost or damaged my luggage or box", true],
      ["otro", "Otra cosa", "Something else", false]]
    : rub === "merc" ? [["peso", "El peso no me cuadra", "The weight does not add up", true], ["falto", "Faltó algo", "Something was missing", true], ["fresco", "No estaba fresco", "It was not fresh", true], ["sust", "Cambiaron algo sin preguntar", "They swapped something without asking", false], ["caja", "No cobraron el precio del estante", "They did not charge the shelf price", true], ["tarde", "Llegó tarde", "It arrived late", false], ["nollego", "No me llegó", "It never arrived", false], ["pago", "Problema con el pago", "Payment issue", false], ["otro", "Otra cosa", "Something else", false]]
    : rub === "tienda" ? [["caja", "Cobraron más en la caja", "They charged more at the register", true], ["apa", "No guardaron mi apartado", "They did not keep my hold", false], ["talla", "Talla o artículo equivocado", "Wrong size or item", false], ["cambio", "No me aceptan el cambio", "They refuse the exchange", true], ["dano", "Llegó dañado", "It arrived damaged", true], ["nollego", "No me llegó", "It never arrived", false], ["pago", "Problema con el pago", "Payment issue", false], ["otro", "Otra cosa", "Something else", false]]
    : rub === "salud" ? [["cobro", "Me cobraron algo que no dijeron", "They charged me something they did not mention", true], ["seguro", "Cobraron a mi seguro algo que no pedí", "They billed my insurance for something I did not ask for", true], ["noseg", "No aceptaron mi seguro después de confirmar", "They did not take my insurance after confirming", true], ["interp", "No había intérprete", "There was no interpreter", false], ["espera", "Esperé mucho más de lo que dijeron", "I waited much longer than they said", false], ["trato", "Mal trato", "I was treated badly", false], ["otro", "Otra cosa", "Something else", false]]
    : rub === "pro" ? [v.una ? ["cobro", "Cobró más del precio que vi", "Charged more than the price I saw", true] : ["cobro", "Cobró más del total por escrito", "Charged more than the written total", true], ["ley", "Ofreció algo que no podía hacer por ley", "Offered something they could not legally do", false], ["nohizo", "No hizo lo acordado", "Did not do what was agreed", false], ["fecha", "Perdió una fecha o un documento", "Missed a deadline or lost a document", false], ["contesta", "No me contesta", "Does not answer me", false], ["trato", "Mal trato", "I was treated badly", false], ["otro", "Otra cosa", "Something else", false]]
    : rub === "hogar" ? [["win", "No llegó en la franja", "Did not arrive in the window", false], ["more", "Cobró más de lo aprobado", "Charged more than approved", false], ["bad", "Quedó mal o volvió a fallar", "Not fixed or failed again", true], ["dmg", "Dañó algo de la casa", "Damaged something in the home", true], ["who", "Vino otra persona", "Someone else came", false], ["dep", "No me devolvieron el depósito", "Deposit not returned", false], ["otro", "Otra cosa", "Something else", false]]
    : rub === "auto" ? [["cobro", "Cobraron más del estimado sin mi OK", "Charged more than the estimate without my OK", true], ["tarde", "No estuvo listo cuando prometieron", "Not ready when promised", false], ["igual", "Sigue el mismo problema", "Same problem is back", false], ["dano", "Dañaron algo del carro", "They damaged something on the car", true], ["piezas", "No me dieron las piezas viejas", "They did not give me the old parts", false], ["dep", "No me devolvieron el depósito", "Deposit not returned", false], ["otro", "Otra cosa", "Something else", false]]
      : RSN_B;
  const quien = c.con && c.model === "chair" ? c.con.corto : c.negocio.nombre;
  // S-111 · La visita de un plan que sí se dio: lo que se cobró de verdad por su mes.
  const delMes = v.mes ? hayDelMes(v.mes, "cliente") : null, mesT = delMes ? (es ? delMes.es : delMes.en) : "";
  const SOL: [QuiereCita, string, string, string, string][] = rub === "evt" ? [["rev", "Que me devuelvan lo cobrado de más", "Refund what was overcharged", "Vuelve a tu tarjeta en 3–5 días hábiles", "Back to your card in 3–5 business days"],
      ["avis", "Que lo revisen", "Have it checked", "To’Latino mira el cobro y te responde aquí", "To’Latino checks the charge and answers here"]]
    : rub === "fe" ? [["rev", "Que me devuelvan", "Refund me", "Lo que te cobraron · te lo devuelve la iglesia", "What they charged you · the church refunds you"],
      ["llamar", "Que me llamen", "Have them call me", "Te llama alguien de la iglesia", "Someone from the church calls you"], ["avis", "Solo quiero avisar", "I just want to let them know", "Lo lee la iglesia y To’Latino", "Read by the church and To’Latino"]]
    : rub === "inm" ? [["rev", "Que me devuelvan", "Refund me", "Lo que te cobraron de más · te lo devuelve la agencia", "What you were overcharged · the agency refunds you"],
      ["otra", "Otra visita", "Another visit", "Con hora confirmada", "At a confirmed time"], ["avis", "Solo quiero avisar", "I just want to let them know", "Lo lee la agencia y To’Latino", "Read by the agency and To’Latino"]]
    : rub === "dealer" ? [["rev", "Que me devuelvan", "Refund me", "Lo cobrado de más · te lo devuelve el dealer", "The overcharge · the dealer refunds you"],
      ["antes", "Que lo arreglen antes de firmar", "Fix it before I sign", "Precio y papeles como lo publicado", "Price and papers as posted"], ["avis", "Solo quiero avisar", "I just want to let them know", "Lo lee el dealer y To’Latino", "Read by the dealer and To’Latino"]]
    : rub === "edu" ? [["rev", "Que me devuelvan", "Refund me", "La matrícula vuelve a tu tarjeta; lo pagado en la escuela te lo devuelve la escuela", "The fee goes back to your card; the school refunds what you paid there"],
      ["grupo", "Terminar en otro grupo", "Finish in another group", "Sin pagar otra vez", "Without paying again"], ["avis", "Solo quiero avisar", "I just want to let them know", "Sin pedir dinero", "No money asked"]]
    : rub === "ninos" ? [["rev", "Que me devuelvan", "Refund me", "Lo cobrado de más", "The overcharge"], ["arreglar", "Que lo arreglen", "Have it fixed", "Lo acuerdas con el lugar", "You agree on it with the place"],
      ["avis", "Solo quiero avisar", "I just want to let them know", "Sin pedir dinero", "No money asked"]]
    : rub === "dep" ? [["rev", "Que me devuelvan", "Refund me", "Lo cobrado de más", "The overcharge"], ["baja", "Cancelar mi membresía", "Cancel my membership", "Con la constancia de cuando la pediste", "With the record of when you asked"],
      ["avis", "Solo quiero avisar", "I just want to let them know", "Sin pedir dinero", "No money asked"]]
    : rub === "noche" ? [["rev", "Que me devuelvan", "Refund me", "Lo cobrado de más o el depósito", "The overcharge or the deposit"],
      ["avis", "Solo quiero avisar", "I just want to let them know", `Lo lee ${c.negocio.nombre} y To’Latino`, `Read by ${c.negocio.nombre} and To’Latino`]]
    : rub === "evp" ? [["rev", "Que me devuelvan", "Refund me", "Lo cobrado de más o el depósito", "The overcharge or the deposit"],
      ["desc", "Un descuento", "A discount", "Lo acuerdas con el restaurante", "You agree on it with the restaurant"], ["avis", "Solo quiero avisar", "I just want to let them know", "Sin pedir dinero", "No money asked"]]
    : rub === "fiesta" ? [["rev", "Que me devuelvan", "Refund me", "Lo que faltó o se cobró de más", "What was missing or overcharged"],
      ["desc", "Un descuento", "A discount", "Lo acuerdas con el negocio", "You agree on it with the business"], ["avis", "Solo quiero avisar", "I just want to let them know", "Sin pedir dinero", "No money asked"]]
    : rub === "trans" ? [["rev", "Que me devuelvan", "Refund me", "Lo cobrado de más o el viaje", "The overcharge or the trip"], ["corr", "Que lo repongan", "Replace it", "Lo perdido o dañado", "What was lost or damaged"],
      ["avis", "Solo quiero avisar", "I just want to let them know", "Sin pedir dinero", "No money asked"]]
    : rub === "merc" ? [sinCobro ? ["rev", "Que no me cobren", "Do not charge me", "Lo retenido en tu tarjeta se suelta entero", "The hold on your card is fully released"] : ["rev", "Que me devuelvan", "Refund me", "Vuelve a tu tarjeta en 3–5 días hábiles", "Back to your card in 3–5 business days"], ["corr", "Que me lo repongan", "Replace it", "En tu próxima recogida o envío, sin costo", "On your next pickup or delivery, at no cost"], ["avis", "Solo quiero avisar", "I just want to let them know", `Lo lee ${c.negocio.nombre} y To’Latino`, `Read by ${c.negocio.nombre} and To’Latino`]]
    : rub === "tienda" ? [sinCobro ? ["rev", "Que no me cobren", "Do not charge me", "Lo retenido en tu tarjeta se suelta entero", "The hold on your card is fully released"] : ["rev", "Que me devuelvan", "Refund me", "Lo cobrado de más", "The overcharge"], ["corr", "Cambiarlo", "Exchange it", "Por otra talla o artículo", "For another size or item"], ["avis", "Solo quiero avisar", "I just want to let them know", `Lo lee ${c.negocio.nombre} y To’Latino`, `Read by ${c.negocio.nombre} and To’Latino`]]
    : rub === "salud" ? [["rev", "Que lo revisen y me devuelvan", "Review it and refund me", "Lo cobrado de más · te lo devuelve el consultorio", "The overcharge · the office refunds you"], ["seg", "Que corrijan el cobro a mi seguro", "Fix the charge to my insurance", "Te mandan la factura corregida", "They send you the corrected bill"], ["avis", "Solo quiero avisar", "I just want to let them know", `Lo lee ${c.negocio.nombre} y To’Latino`, `Read by ${c.negocio.nombre} and To’Latino`]]
    : rub === "pro" ? [["rev", "Que me devuelvan", "Refund me", "Lo cobrado de más · te lo devuelve la oficina", "The overcharge · the office refunds you"], ["fin", "Que terminen lo acordado", "Finish what was agreed", "Sin cobrarte más", "At no extra charge"], ["avis", "Solo quiero avisar", "I just want to let them know", `Lo lee ${c.negocio.nombre} y To’Latino`, `Read by ${c.negocio.nombre} and To’Latino`]]
    : [rub === "hogar" ? ["corr", "Que vuelva sin cargo", "Come back at no charge", "El negocio decide si vuelve sin cobrarte", "The business decides whether to come back at no charge"] : rub === "auto" ? ["corr", "Que lo revisen otra vez sin cargo", "Check it again at no charge", "Por la garantía del trabajo", "Under the work warranty"] : ["corr", "Que me lo arreglen sin cargo", "Fix it at no charge", "Te dan otra cita para arreglarlo", "They give you a new booking to fix it"],
    // Auto y Hogar: a la tarjeta solo si hay algo cobrado en la app que devolver; si se pagó en persona, lo devuelve el negocio.
    v.banco ? ["rev", "Que me devuelvan", "Refund me", v.banco === "disputa" ? "Tu banco ya está revisando este cobro: él decide" : "Tu banco ya te devolvió este cobro", v.banco === "disputa" ? "Your bank is already reviewing this charge: it decides" : "Your bank already returned this charge to you"] : rub !== "belleza" ? delMes ? ["rev", v.devolvible ? "Devolución a mi tarjeta" : "Que me devuelvan", v.devolvible ? "Refund to my card" : "Refund me", delMes.es, delMes.en] : !v.devolvible ? ["rev", "Que me devuelvan", "Refund me", "Lo pagado en persona te lo devuelve el negocio", "The business refunds what you paid in person"] : ["rev", "Devolución a mi tarjeta", "Refund to my card", "Lo cobrado de más · 3–5 días hábiles", "The overcharge · 3–5 business days"] : v.devolvible ? ["rev", "Que me devuelvan", "Refund me", `A tu tarjeta pueden volver hasta ${dinero(v.devolvible)}, lo que pagaste en la app; lo pagado en persona lo devuelve el negocio`, `Up to ${dinero(v.devolvible)} can go back to your card, what you paid in the app; the business refunds what you paid in person`] : ["rev", "Que me devuelvan", "Refund me", "Lo pagado en persona te lo devuelve el negocio", "The business refunds what you paid in person"], ["avis", "Solo quiero avisar", "I just want to let them know", `Lo lee ${quien} y To’Latino`, `Read by ${quien} and To’Latino`]];
  // 22 dic (S4) · Con la cita abierta (en marcha, o «No me atendieron») el servidor dice qué motivos caben y nada vuelve a la tarjeta ahora.
  const casa = !!c.dom || rub === "hogar", ausente = !!c.ausencia, AB = RSN_ABIERTA(E2, casa, ausente);
  const media = v.momento === "media", sf = v.momento === "sifui" /* S-104 */, noAt = v.momento === "noatendio" || sf, abierta = media || noAt;
  const sinDar = !v.hecho && !abierta, sols = SOL.filter((s) => (v.plan ? s[0] === "avis" || (s[0] === "corr" && !v.plan.repuesta) : !sinDar || s[0] !== "corr")).filter((s) => !solo || s[0] !== "rev").map((s): [QuiereCita, string, string, string, string] => media && s[0] === "rev" ? ["rev", "Que me rebajen el precio", "Lower the price", "Se aplica al cerrar la cita · hoy no vuelve dinero", "Applied when the booking closes · no money back today"] : s);
  const rsn: [MotivoCita, string, string, boolean][] = abierta ? v.motivos.map((k) => RSN.find((x) => x[0] === k) ?? [k, AB[k] ?? motivoAyuda(E2, k, rub), AB[k] ?? motivoAyuda(E2, k, rub), false]) : RSN.filter((r) => v.soloNoLlego !== undefined ? v.motivos.includes(r[0]) /* A-1 · Mercados y Tiendas: los que dice el servidor */ : v.plan ? r[0] === "otro" : !sinDar || r[0] === "dep" || r[0] === "otro");
  if (solo) rsn.splice(0, rsn.length, ...RSN.filter((x) => v.motivos.includes(x[0])));
  if (v.plan?.nadie) rsn.unshift(["nollego", E2("Sí estaba en casa", "I was home"), E2("Sí estaba en casa", "I was home"), false]);
  const [amp, setAmp] = useState(false);
  const [r, setR] = useState<MotivoCita | null>(sf ? "sifui" : solo ? v.motivos[0]! : noAt ? "noatendio" : v.plan ? (estaba && v.plan.nadie ? "nollego" : "otro") : null), [nota, setNota] = useState(estaba && v.plan?.nadie ? E2("Sí estaba en casa y nadie tocó ni llamó.", "I was home and nobody knocked or called.") : ""), [sol, setSol] = useState<QuiereCita>(sp || sd || rub === "evt" || rub === "fiesta" || rub === "evp" || rub === "noche" || rub === "edu" || rub === "ninos" || rub === "dep" ? "rev" : v.plan ? (v.plan.repuesta ? "avis" : "corr") : sinDar ? "rev" : "corr"), [amt, setAmt] = useState("");
  const [fotos, setFotos] = useState<{ id: string; url: string }[]>([]), [subiendo, setSubiendo] = useState(false), [error, setError] = useState(""), [ocupado, setOcupado] = useState(false), [flash, setFlash] = useState("");
  const fileRef = useRef<HTMLInputElement>(null), clave = useRef(uuid());
  const volver = () => volverA(router, c.numero.startsWith("B-") ? `/eventos/orden/${c.numero}` : c.numero.startsWith("M-") ? `/mercado/${c.numero}` : c.numero.startsWith("A-") ? `/apartado/${c.numero}` : c.numero.startsWith("F-") ? `/fiesta/${c.numero}` : c.numero.startsWith("EP-") ? `/privado/${c.numero}` : c.numero.startsWith("V-") ? `/viaje/${c.numero}` : c.numero.startsWith("N-") ? `/noche/${c.numero}` : c.numero.startsWith("I-") ? `/insc/${c.numero}` : c.numero.startsWith("D-") ? `/vis/${c.numero}` : `/cita/${c.numero}`);
  const compra = rub === "merc" || rub === "tienda";
  const ins = rub === "edu" || rub === "ninos" || rub === "dep";
  const prueba = c.que === "prueba";
  const titulo = rub === "evt" ? E2("Ayuda con el pago", "Payment help") : rub === "fe" ? E2("Ayuda con la iglesia", "Church help") : rub === "inm" ? E2("Ayuda con la visita", "Visit help") : rub === "dealer" ? E2("Ayuda con el dealer", "Dealer help") : ins ? E2("Ayuda con la inscripción", "Enrollment help") : rub === "noche" ? E2("Ayuda con la noche", "Night help") : rub === "evp" ? E2("Ayuda con el evento", "Event help") : rub === "fiesta" ? E2("Ayuda con la fiesta", "Party help") : rub === "trans" ? E2("Ayuda con el viaje", "Trip help") : rub === "merc" ? E2("Ayuda con el pedido", "Order help") : rub === "tienda" ? E2("Ayuda con la compra", "Purchase help") : rub === "hogar" ? E2("Ayuda con la visita", "Visit help") : rub === "pro" && !v.una ? E2("Ayuda con el trámite", "Case help") : P(E2("Ayuda con la cita", "Appointment help"));
  const honest = rub === "evt" ? E2("El cobro de tus boletos lo hizo To’Latino: lo revisa To’Latino, no el organizador. Miramos tu orden y el cobro en la tarjeta; lo cobrado de más vuelve a tu tarjeta. Para cancelar tus boletos usa «Cancelar mis boletos» en tu orden.", "To’Latino made the charge for your tickets: To’Latino reviews it, not the organizer. We check your order and the card charge; anything overcharged goes back to your card. To cancel your tickets use “Cancel my tickets” on your order.")
    : rub === "fe" ? E2("La ayuda de la iglesia es gratis; nunca se cobra por despensa, ropa ni oración. En To’Latino nada se cobra: si te pidieron dinero, te lo devuelve la iglesia directamente y tú confirmas «Me lo devolvieron». Lo que cuentas no se publica.", "Church help is free; food, clothes and prayer are never charged. Nothing is charged on To’Latino: if they asked you for money, the church refunds you directly and you confirm «They refunded me». What you write is never published.")
    : rub === "inm" ? E2("Ver una propiedad es gratis y nadie cobra por la solicitud sin decirlo. Comparamos con lo que viste al pedir la visita (queda guardado). Nada se cobró en To’Latino: lo que te cobraron de más te lo devuelve la agencia directamente y tú confirmas «Me lo devolvieron».", "Viewing a property is free and no one charges an application fee without saying so. We compare with what you saw when you asked for the visit (it stays saved). Nothing was charged on To’Latino: the agency refunds any overcharge directly and you confirm «They refunded me».")
    : rub === "dealer" ? E2("El precio en la puerta es con impuestos, placas y cargos del dealer, antes de firmar. Comparamos con lo que viste al pedir la prueba (queda guardado). Nada se cobró en To’Latino: lo cobrado de más te lo devuelve el dealer directamente y tú confirmas «Me lo devolvieron».", "The out-the-door price includes taxes, tags and dealer fees, before signing. We compare with what you saw when you asked for the test drive (it stays saved). Nothing was charged on To’Latino: the dealer refunds any overcharge directly and you confirm «They refunded me».")
    : ins ? E2("Miramos lo publicado, lo que pagaste, el precio y el plan que se copiaron al inscribirte y tus fotos. La matrícula cobrada en la app vuelve a tu tarjeta; lo pagado en el lugar te lo devuelve el lugar. La solicitud no borra tu reseña.", "We check what was posted, what you paid, the price and plan copied when you enrolled, and your photos. The fee charged in the app goes back to your card; the place refunds what you paid there. The request does not remove your review.")
    : rub === "noche" ? E2("Miramos el cover que el local publicó esa noche y tu recibo. El depósito cobrado en la app vuelve a tu tarjeta; el cover o el mínimo cobrados de más te los devuelve el local. «Me sentí inseguro» lo revisa To'Latino directamente; si alguien corre peligro ahora, llama al 911 primero.", "We check the cover the venue posted that night and your receipt. The deposit charged in the app goes back to your card; any cover or minimum overcharge, the venue refunds. “I felt unsafe” is reviewed by To'Latino directly; if someone is in danger now, call 911 first.")
    : rub === "evp" ? E2("Miramos lo que acordaron (la propuesta que aceptaste), lo que pagaste y tus fotos. El depósito cobrado en la app vuelve a tu tarjeta; lo pagado en el local te lo devuelve el restaurante. La solicitud no borra tu reseña.", "We check what you agreed (the proposal you accepted), what you paid and your photos. The deposit charged in the app goes back to your card; what you paid there, the restaurant refunds. The request does not remove your review.")
    : rub === "fiesta" ? E2("Miramos el paquete, lo que pagaste y tus fotos. Lo cobrado en la app vuelve a tu tarjeta; lo pagado al negocio te lo devuelve el negocio. La solicitud no borra tu reseña.", "We check the package, what you paid and your photos. What was charged in the app goes back to your card; what you paid the business, the business refunds. The request does not remove your review.")
    : rub === "trans" ? E2("Miramos el precio cerrado, la hora real de salida y tus fotos. «Manejo inseguro» lo revisa To'Latino directamente. Lo cobrado en la app vuelve a tu tarjeta.", "We check the fixed price, the real departure time and your photos. “Unsafe driving” is reviewed by To'Latino directly. What was charged in the app goes back to your card.")
    : rub === "merc" ? E2("Compararemos tus fotos con la foto de la balanza del mercado. Lo cobrado en la app vuelve a tu tarjeta; lo pagado en el mercado (EBT, efectivo) te lo devuelve el mercado.", "We compare your photos with the market’s scale photo. What was charged in the app goes back to your card; what you paid at the market (EBT, cash) the market returns.")
    : rub === "tienda" ? E2("Miramos el precio que la tienda publicó y tu recibo. Lo cobrado en la app vuelve a tu tarjeta; lo pagado en la caja te lo devuelve la tienda.", "We check the price the store posted and your receipt. What was charged in the app goes back to your card; what you paid at the register the store returns.")
    : rub === "salud" ? E2("Nada se cobra en To’Latino: lo que se devuelve, lo devuelve el consultorio. La solicitud no borra tu reseña.", "Nothing is charged on To’Latino: any refund comes from the office. The request does not remove your review.")
    : rub === "pro" ? E2("Nada se cobra en To’Latino: lo que se devuelve, lo devuelve la oficina. Nadie te garantiza un resultado; sí lo acordado por escrito.", "Nothing is charged on To’Latino: any refund comes from the office. No one guarantees a result; what was agreed in writing, yes.")
    : rub === "hogar" && solo ? E2("Pide que vuelvan sin cargo o solo avisa. La solicitud no borra tu reseña.", "Ask them to come back at no charge or just let them know. The request does not remove your review.")
    : rub === "hogar" ? E2("Solo se devuelve lo que se cobró de más o lo que el negocio acepte. La solicitud no borra tu reseña.", "Only what was overcharged or what the business agrees to is refunded. The request does not remove your review.")
    : rub === "auto" ? E2("Nada se hace ni se cobra sin tu OK.", "Nothing is done or charged without your OK.") : c.st === "cx" ? "" : E2("Lo que pagas es el precio publicado.", "You pay the posted price.");
  const svcT = es ? c.svc.es : c.svc.en || c.svc.es;
  const hora = (iso: string | null) => (iso ? new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\./g, "").toUpperCase() : "");
  const llamar = () => { if (c.negocio.telefono) location.href = `tel:${c.negocio.telefono}`; };

  const cabeza = (sub: string) => (
    <>
      <div data-screen-label={`${v.a ? "APP-NEG-CITA-AYUDA-ESTADO" : "APP-NEG-CITA-AYUDA"} · móvil`} className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:hidden">
        <button type="button" aria-label={E2("Volver", "Back")} onClick={volver} className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-paper"><Icon name="chevronLeft" size={16} strokeWidth={2} /></button>
        <div className="min-w-0 flex-1"><div className="truncate font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em]">{titulo}</div><div className="mt-[3px] truncate font-mono text-[9px] font-semibold tracking-[0.06em] text-ink/60">{sub}</div></div>
      </div>
      <div className="hidden lg:block">
        <button type="button" onClick={volver} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} strokeWidth={2} />{v.a ? P(E2("Volver a la cita", "Back to the appointment")) : E2("Volver", "Back")}</button>
        <div className="mt-4 font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{sub}</div>
        <h1 className="m-0 mt-1.5 font-display text-[30px] font-extrabold leading-[1.1] tracking-[-0.04em]">{titulo}</h1>
      </div>
    </>
  );
  // 4if · Posible estafa: directo a To'Latino y lo ofrecido en pausa mientras se revisa.
  const estafaT = rub === "fe" ? E2("Esta solicitud va directo a To’Latino, con prioridad. Mientras la revisamos, «Pedir fecha» de este lugar queda en pausa.", "This request goes straight to To’Latino, with priority. While we review it, this place's «Ask for a date» is paused.") : E2("Esta solicitud va directo a To’Latino, con prioridad. Mientras la revisamos, la propiedad no se ve en To’Latino. Nunca pagues un depósito antes de ver la propiedad y firmar el contrato.", "This request goes straight to To’Latino, with priority. While we review it, the property does not show on To’Latino. Never pay a deposit before seeing the property and signing the lease.");
  const estafa = (r === "ver" || r === "mudar" || (rub === "fe" && r === "cobro")) ? <div role="note" data-screen-label="Ayuda · posible estafa" className="flex items-start gap-2.5 rounded-[14px] bg-danger/[.08] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="warning" size={16} color="var(--tl-danger)" /></span><span className="text-pretty text-[12.5px] font-bold leading-[1.5] text-danger">{estafaT}</span></div> : null;
  const leyT = E2("Si te ofrecieron un trámite de inmigración sin ser abogado ni representante acreditado, también puedes reportarlo a la Fiscalía de Pennsylvania.", "If someone offered you an immigration case without being a lawyer or accredited representative, you can also report it to the Pennsylvania Attorney General.");
  const childT = E2("Si un niño corre peligro, llama al 911. Si sospechas maltrato o abuso, llama a ChildLine de Pennsylvania: 1-800-932-0313. Esta solicitud va directo a To’Latino.", "If a child is in danger, call 911. If you suspect abuse or neglect, call Pennsylvania ChildLine: 1-800-932-0313. This request goes straight to To’Latino.");
  const childline = r === "cuidado" ? <div role="note" className="flex items-start gap-2.5 rounded-[14px] bg-danger/[.08] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="warning" size={16} color="var(--tl-danger)" /></span><span className="text-pretty text-[12.5px] font-bold leading-[1.5] text-danger">{childT}</span></div> : null;
  const notaT = !media && !noAt && !honest ? "" : media ? P(E2("La cita sigue en marcha: el dinero no vuelve ahora. Lo que acuerden se rebaja del total al cerrar la cita.", "The booking is still going: no money comes back now. Whatever you agree comes off the total when it closes.")) : sf ? E2("Con eso basta. Si quieres, cuenta quién te recibió y agrega una foto: ayuda a decidir.", "That is enough. If you like, say who met you and add a photo: it helps decide.") : noAt ? (v.a && !amp ? E2("Aquí ves lo que conteste el negocio.", "You will see the business's reply here.") : E2("Cuéntanos qué pasó. El negocio recibe tu solicitud al momento.", "Tell us what happened. The business gets your request right away.")) : honest;
  const nota1 = !media && !noAt && !honest ? null : <div className="flex items-start gap-2.5 rounded-[14px] bg-signal/[.12] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="shield" size={16} color="var(--tl-open-text)" /></span><span className="text-pretty text-[12.5px] font-semibold leading-[1.5] text-open-text">{notaT}</span></div>;
  const avisos = (error || flash) ? <>{error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}{flash && <div role="status" className="rounded-[14px] bg-signal/[.16] px-3.5 py-3 text-[12.5px] font-bold text-open-text">{flash}</div>}</> : null;
  const marco = (sub: string, izq: ReactNode, der: ReactNode, barra?: ReactNode) => (
    <div className="min-h-dvh bg-paper pb-[130px] lg:px-[30px] lg:pb-[60px] lg:pt-[22px]">
      <div className="mx-auto lg:max-w-[1080px]">
        {cabeza(sub)}
        <div className="flex flex-col gap-3 px-4 pt-4 lg:mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-x-12 lg:px-0 lg:pt-0">
          <div className="flex min-w-0 flex-col gap-3">{avisos}<CajaGarantia v={v} es={es} />{izq}</div>
          <div className="flex flex-col gap-3.5 lg:sticky lg:top-6">{der}</div>
        </div>
      </div>
      {barra}
    </div>
  );

  // ── Estado de la solicitud (APP-NEG-CITA-AYUDA-ESTADO) ──
  const fecha = (iso: string | null) => (iso ? new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "America/New_York", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/a\.\s?m\./i, "AM").replace(/p\.\s?m\./i, "PM") : "");
  const etiqueta = (k: MotivoCita) => { if (k === "nollego" && rub === "hogar") return E2("Sí estaba en casa", "I was home"); const x = RSN.find((y) => y[0] === k), y = AB[k]; return x ? (es ? x[1] : x[2]) : y ?? motivoAyuda(E2, k, rub); };
  if (v.a && !(amp && v.ampliar)) {
    const a = v.a, sol1 = SOL.find((s) => s[0] === a.wants), ac = a.acuerdo, rebaja = !!ac || media;
    const st = a.status === "open" ? "sent" : a.status === "escalated" ? "rev" : a.status === "resolved" ? "done" : a.decision ?? "ok";
    // La rebaja acordada a media cita, dicha igual en todos los estados.
    const acT = !ac ? "" : ac.estado === "agreed" ? E2(`Se rebajan ${dinero(ac.monto)} al cerrar`, `${dinero(ac.monto)} comes off at closing`) : ac.estado === "applied" ? E2(`Se aplicó la rebaja de ${dinero(ac.monto)}`, `The ${dinero(ac.monto)} reduction was applied`) : E2("La rebaja se canceló", "The reduction was cancelled");
    const acS = !ac ? "" : ac.estado === "agreed" ? P(E2("Hoy no vuelve dinero: se descuenta del total cuando la cita termine.", "No money back today: it comes off the total when the booking ends."))
      : ac.estado === "applied" ? (ac.devuelve > 0 ? E2(`Vuelven ${dinero(ac.devuelve)} a tu tarjeta en 3–5 días hábiles.`, `${dinero(ac.devuelve)} goes back to your card in 3–5 business days.`) : P(E2("Se descontó del total de la cita.", "It came off the booking total.")))
      : P(E2("La cita no se dio, así que no hay total que rebajar.", "The booking did not happen, so there is no total to reduce."));
    const canc = a.reason === "noatendio" && !noAt;
    const oficio = rub === "auto" || rub === "hogar"; // D-3: lo aceptado con la cita ya cerrada puede ir parte a la tarjeta y parte en persona
    const okT = a.fuera === "pending" || (sd && a.wants === "rev") ? `${E2("Te devuelven ", "They refund you ")}${a.offer ? dinero(a.offer) : E2("lo cobrado", "the charge")}` : a.wants === "llamar" ? E2("Te llaman", "They call you") : a.wants === "otra" ? E2("Otra visita", "Another visit") : a.wants === "antes" ? E2("Lo arreglan antes de firmar", "They fix it before signing") : a.wants === "seg" ? E2("Corrigen el cobro a tu seguro", "They fix the charge to your insurance") : a.wants === "fin" ? E2("Terminan lo acordado", "They finish what was agreed") : a.wants === "rev" && v.mes && !a.offer && !a.refunded ? E2("Te da la razón, pero no se devolvió dinero", "They agree, but no money was refunded") : a.wants === "rev" ? `${E2("Te devolvemos ", "Refunding ")}${dinero(a.offer ?? a.refunded ?? 0)}` : a.wants === "corr" ? (es ? SOL[0]![1] : SOL[0]![2]) : E2("Gracias por avisar", "Thanks for letting us know");
    const okS = a.wants === "seg" ? E2("Te mandan la factura corregida en 10 días.", "They send you the corrected bill within 10 days.") : a.wants === "fin" ? E2("Sin cobrarte más.", "At no extra charge.")
      : a.fuera === "pending" ? E2(`Te lo devuelve ${quien} directamente: no pasó por la app. Cuando lo tengas, confirma «Me lo devolvieron».`, `${quien} refunds you directly: it did not go through the app. Once you have it, confirm «They refunded me».`)
      : a.wants === "rev" && sd ? E2(`Te lo devuelve ${quien} directamente: no pasó por la app.`, `${quien} refunds you directly: it did not go through the app.`)
      : a.wants === "llamar" ? E2("Te llaman al teléfono de tu cuenta.", "They call the phone on your account.") : a.wants === "otra" ? E2("Te dan otra visita con hora confirmada.", "They give you another visit at a confirmed time.") : a.wants === "antes" ? E2("Precio y papeles como lo publicado, antes de firmar.", "Price and papers as posted, before signing.")
      : a.wants === "rev" && sp ? (rub === "salud" ? E2("Te lo devuelve el consultorio, como pagaste.", "The office refunds you the way you paid.") : E2("Te lo devuelve la oficina, como pagaste.", "The office refunds you the way you paid."))
      : a.wants === "rev" && v.mes ? (a.offer || a.refunded ? E2("Devuelto a tu tarjeta en 3–5 días hábiles.", "Back to your card in 3–5 business days.") : `${mesT}${v.pideRevision ? E2(" Si no estás de acuerdo, pide que To’Latino lo revise.", " If you disagree, ask To’Latino to review it.") : ""}`)
      : a.wants === "rev" && v.banco && !(a.refunded > 0) ? (v.banco === "disputa" ? E2("Tu banco está revisando este cobro. Mientras la disputa siga abierta no se devuelve nada; cuando la cierre, se mira si todavía te toca algo.", "Your bank is reviewing this charge. While the dispute is open nothing is refunded; once it closes, we check whether anything is still due to you.") : E2("Tu banco ya te devolvió este cobro.", "Your bank already returned this charge to you."))
      : a.wants === "rev" ? (a.refunded > 0 || v.devolvible > 0 ? E2("Devuelto a tu tarjeta en 3–5 días hábiles.", "Back to your card in 3–5 business days.") : sinCobro ? E2("No se te cobra: lo retenido en tu tarjeta se suelta.", "You are not charged: the hold on your card is released.") : E2("Lo pagaste en el local: te lo devuelven en el local.", "You paid at the shop: they refund you at the shop.")) : a.wants === "corr" ? P(E2("Te dan otra cita para arreglarlo.", "They give you a new booking to fix it.")) : "";
    // 9n-4 · 4if: se cerró sola porque nunca confirmaste ni dijiste que no (ayuda_devuelto_dias).
    const doneT = a.fuera === "confirmed" ? E2("Te lo devolvieron", "They refunded you") : a.fuera === "expired" ? E2("Se cerró sola: no nos dijiste si te lo devolvieron. Si no, escríbenos en Soporte.", "It closed on its own: you did not tell us if they refunded you. If not, write to us in Support.") : ac && !(a.decision === "alt" && ac.monto !== a.offer) ? acT : a.closedBy === "user" ? (a.decision === "alt" && oficio && a.refunded !== a.offer ? E2(`Aceptaste ${dinero(a.offer ?? 0)} menos`, `You accepted ${dinero(a.offer ?? 0)} off`) : a.decision === "alt" && !sd ? `${E2("Devuelto ", "Refunded ")}${dinero(a.refunded || a.offer || 0)}` : okT) : a.resolution ?? "";
    const H: Record<string, [string, string, string, string, string, string]> = {
      sent: ["clock", "bg-action/10", "var(--tl-action)", E2("PENDIENTE", "PENDING"), `${E2("Esperando a ", "Waiting for ")}${quien}`, E2(`Responde hasta el ${fecha(a.vence)}. Si no, To’Latino la revisa en 48 h.`, `Replies by ${fecha(a.vence)}. Otherwise, To’Latino reviews it within 48 h.`)],
      ok: ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("ACEPTÓ", "ACCEPTED"), okT, okS],
      alt: ["dollar", "bg-pro/20", "var(--tl-pro-ink)", E2("TE PROPONEN UN CAMBIO", "THEY PROPOSE A CHANGE"), `${E2("Devolverte ", "Refund ")}${dinero(a.offer ?? 0)}`, E2("Tú decides. Si no te sirve, pide revisión a To’Latino.", "You decide. If it does not work for you, ask To’Latino to review.")],
      no: ["warning", "bg-danger/10", "var(--tl-danger)", E2("NO PUDO", "COULD NOT"), `${quien}${E2(" dice que cumplió lo acordado", " says they did what was agreed")}`, P(E2("Si no estás de acuerdo, To’Latino revisa la cita y tus fotos en 48 h.", "If you disagree, To’Latino reviews the booking and your photos within 48 h."))],
      rev: a.directa ? ["shield", "bg-danger/10", "var(--tl-danger)", E2("EN REVISIÓN DE TO’LATINO · PRIORIDAD", "UNDER TO’LATINO REVIEW · PRIORITY"), E2("Lo revisa To’Latino directamente", "To’Latino reviews it directly"),
        `${E2("No esperamos al negocio: miramos lo publicado, lo que viste al pedir y tus fotos.", "We do not wait for the business: we check the listing, what you saw when you asked and your photos.")}${a.pausa === "on" ? E2(rub === "fe" ? " Mientras tanto, «Pedir fecha» de este lugar está en pausa." : " Mientras tanto, el anuncio está en pausa.", rub === "fe" ? " Meanwhile, this place's «Ask for a date» is paused." : " Meanwhile, the listing is paused.") : ""}`]
        : ["shield", "bg-action/10", "var(--tl-action)", E2("EN REVISIÓN DE TO’LATINO", "UNDER TO’LATINO REVIEW"), E2("Revisamos en 48 h", "We review within 48 h"), a.fuera === "denied" ? E2("Dijiste que no te lo devolvieron. Miramos lo que respondió el negocio y tus fotos; si hace falta, To’Latino decide una sanción.", "You said they did not refund you. We check the business's reply and your photos; if needed, To’Latino decides a sanction.") : P(v.banco === "disputa" ? E2("Miramos lo publicado, la cita y tus fotos. Tu banco está revisando este cobro: mientras la disputa siga abierta no se devuelve nada.", "We check the listing, the booking and your photos. Your bank is reviewing this charge: while the dispute is open nothing is refunded.") : v.banco ? E2("Miramos lo publicado, la cita y tus fotos. Tu banco ya te devolvió este cobro.", "We check the listing, the booking and your photos. Your bank already returned this charge to you.") : E2("Miramos lo publicado, la cita, lo cobrado y tus fotos. Te avisamos en Avisos.", "We check the listing, the booking, what was charged and your photos. We let you know in Alerts."))],
      done: ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("TERMINADA", "FINISHED"), doneT, E2("Gracias por avisarnos.", "Thanks for letting us know.")],
    };
    // 22 dic (S4) · Con la cita abierta los textos de siempre mentirían (hablan de devolver ahora): se cambian los que tocan.
    if (noAt && a.reason === "noatendio") H.sent![5] = v.banco ? E2(`Tiene ${a.plazoH} h para contestar (hasta el ${fecha(a.vence)}). Si no contesta, la cita se cancela. El dinero ya lo ve tu banco.`, `They have ${a.plazoH} h to reply (until ${fecha(a.vence)}). If they do not, the booking is cancelled. Your bank is already handling the money.`) : v.depPagado > 0 ? P(E2(`Tiene ${a.plazoH} h para contestar (hasta el ${fecha(a.vence)}). Si no contesta, la cita se cancela y se te devuelve lo que pagaste.`, `They have ${a.plazoH} h to reply (until ${fecha(a.vence)}). If they do not, the booking is cancelled and what you paid is refunded.`))
      : P(E2(`Tiene ${a.plazoH} h para contestar (hasta el ${fecha(a.vence)}). Si no contesta, la cita se cancela.`, `They have ${a.plazoH} h to reply (until ${fecha(a.vence)}). If they do not, the booking is cancelled.`));
    if (noAt && a.reason === "noatendio") {
      H.no![4] = `${quien}${E2(" dice que sí te atendió", " says they did see you")}`;
      H.no![5] = P(E2(`Si no fue así, pide que To’Latino lo revise antes del ${fecha(a.cierra)}: después la cita se cierra.`, `If that is not right, ask To’Latino to review it before ${fecha(a.cierra)}: after that the booking closes.`));
    }
    if (a.reason === "sifui") {
      const dep = !v.banco && v.devolvible > 0 ? dinero(v.devolvible) : "";
      H.sent![5] = `${E2(`Tiene hasta el ${fecha(a.vence)} para contestar. Si no contesta, vale que ${casa ? "sí estuviste" : "sí fuiste"}`, `They have until ${fecha(a.vence)} to reply. If they do not, it stands that ${casa ? "you were there" : "you came"}`)}${dep ? E2(` y tu depósito de ${dep} vuelve a tu tarjeta. Hasta entonces queda detenido.`, ` and your ${dep} deposit goes back to your card. Until then it is on hold.`) : "."}`;
      H.no![4] = `${quien}${casa ? E2(" dice que no había nadie", " says nobody was there") : E2(" dice que no llegaste", " says you did not come")}`;
      H.rev![5] = `${ausente ? E2("El negocio dice que no pudo entrar. Miramos su foto y lo que tú cuentas.", "The business says it could not get in. We look at its photo and at what you tell us.") : casa ? E2("El negocio dice que no había nadie. Miramos lo que mostraron los dos.", "The business says nobody was there. We look at what you both showed.") : E2("El negocio dice que no llegaste. Miramos lo que mostraron los dos.", "The business says you did not come. We look at what you both showed.")}${dep ? c.falto?.vuelve ? E2(` Tu depósito de ${dep} vuelve a tu tarjeta en cualquier caso.`, ` Your ${dep} deposit goes back to your card either way.`) : E2(` Tu depósito de ${dep} sigue detenido.`, ` Your ${dep} deposit stays on hold.`) : ""}`;
      H.ok![4] = casa ? E2("Aceptaron que sí estuviste", "They accepted that you were there") : E2("Aceptaron que sí fuiste", "They accepted that you came");
      H.ok![5] = v.banco ? okS : v.depPagado > 0 ? E2("Lo que pagaste vuelve a tu tarjeta en 3–5 días hábiles.", "What you paid goes back to your card in 3–5 business days.") : E2("No habías pagado nada en la app.", "You had not paid anything in the app.");
      if (a.closedBy === "system") H.done![4] = casa ? E2("No contestaron: vale que sí estuviste", "They did not reply: it stands that you were there") : E2("No contestaron: vale que sí fuiste", "They did not reply: it stands that you came");
      if (a.closedBy === "system" && a.refunded > 0) H.done![5] = E2(`Vuelven ${dinero(a.refunded)} a tu tarjeta en 3–5 días hábiles.`, `${dinero(a.refunded)} goes back to your card in 3–5 business days.`);
    }
    if (media) {
      H.sent![5] = P(E2(`Responde hasta el ${fecha(a.vence)}. Si no, To’Latino la revisa en 48 h. Lo que acuerden se aplica al cerrar la cita.`, `Replies by ${fecha(a.vence)}. Otherwise, To’Latino reviews it within 48 h. Whatever you agree applies when the booking closes.`));
      H.alt![4] = `${E2("Rebajarte ", "Take off ")}${dinero(a.offer ?? 0)}`;
      H.alt![5] = P(E2("Tú decides. Se aplica al cerrar la cita; hoy no vuelve dinero. Si no te sirve, pide revisión a To’Latino.", "You decide. It applies when the booking closes; no money back today. If it does not work for you, ask To’Latino to review."));
      H.no![5] = E2("Si no estás de acuerdo, To’Latino la revisa en 48 h.", "If you disagree, To’Latino reviews it within 48 h.");
      // D-3 · Ya se le avisó: hasta cuándo puede decir algo antes de que la cita se cierre sola.
      if (c.cierre?.k === "fecha") for (const k of ["ok", "alt", "no"]) H[k]![5] += cierraSola(c.cierre, es);
    }
    if (ac && a.wants === "rev") { H.ok![4] = acT; H.ok![5] = acS; }
    if (canc && a.decision === "ok") { H.ok![4] = P(E2("La cita se canceló", "The booking was cancelled")); H.ok![5] = v.banco === "disputa" ? E2("Tu banco está revisando este cobro. Mientras la disputa siga abierta no se devuelve nada; cuando la cierre, se mira si todavía te toca algo.", "Your bank is reviewing this charge. While the dispute is open nothing is refunded; once it closes, we check whether anything is still due to you.") : v.banco ? E2("Tu banco ya te devolvió este cobro.", "Your bank already returned this charge to you.") : v.depPagado > 0 ? E2("Lo que pagaste vuelve a tu tarjeta en 3–5 días hábiles.", "What you paid goes back to your card in 3–5 business days.") : E2("No habías pagado nada en la app.", "You had not paid anything in the app."); }
    // S-111 · El negocio aceptó, pero no consta qué cobro pagó la visita: decide To’Latino.
    if (v.mes && a.status === "escalated" && a.decision === "ok" && !a.porUsuario) H.rev![5] = `${quien}${E2(" aceptó. ", " agreed. ")}${mesT}`;
    // HGR-3 · La visita sin cargo de una visita de plan: su fecha, o que todavía no tiene.
    const g = v.garantia;
    if (g?.plan && (g.dia || !g.usada)) {
      const t = g.diaL ? E2(`Vuelven sin cargo el ${g.diaL.es}. Puedes cambiar el día desde esa visita, sin costo.`, `They come back at no charge on ${g.diaL.en}. You can change the day from that visit, at no cost.`)
        : E2("Todavía no tiene fecha. Toca «Reservar la visita sin cargo» y te la decimos.", "It has no date yet. Tap “Book the free visit” and we tell you the date.");
      H.ok![5] = t; H.done![5] = t;
    }
    const h = H[st]!;
    const hacer = async (acc: "entendido" | "aceptar" | "revisar" | "devuelto" | "nodevuelto" | "garantia", ok: string) => {
      if (ocupado) return;
      setOcupado(true); setError("");
      const x = await (acc === "garantia" ? ayudaCitaGarantia(c.numero) : ayudaCitaResponder(c.numero, acc, clave.current)).catch(() => null);
      setOcupado(false);
      if (x?.ok) { setFlash(x.mensaje ? (es ? x.mensaje.es : x.mensaje.en) : ok); refrescar(router); return; }
      setError(x && !x.ok ? (es ? x.msg.es : x.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection."));
    };
    const acts: [string, string, () => void][] = a.fuera === "pending" && a.status === "answered" ? [["check", E2("Me lo devolvieron", "They refunded me"), () => void hacer("devuelto", E2("Listo: solicitud terminada", "Done: request finished"))], ["shield", E2("No me lo devolvieron", "They did not refund me"), () => void hacer("nodevuelto", E2("Listo: To’Latino la revisa", "Done: To’Latino reviews it"))]]
      : st === "ok" ? [["check", E2("Entendido", "Got it"), () => void hacer("entendido", E2("Listo: solicitud terminada", "Done: request finished"))], ...(v.pideRevision ? [["shield", E2("Pedir revisión a To’Latino", "Ask To’Latino to review"), () => void hacer("revisar", E2("Listo: To’Latino la revisa en 48 h", "Done: To’Latino reviews it within 48 h"))] as [string, string, () => void]] : [])]
      : st === "alt" ? [["dollar", `${media ? E2("Aceptar rebaja de ", "Accept reduction of ") : E2("Aceptar ", "Accept ")}${dinero(a.offer ?? 0)}`, () => void hacer("aceptar", E2("Listo: aceptaste la propuesta", "Done: you accepted the proposal"))], ["shield", E2("Pedir revisión a To’Latino", "Ask To’Latino to review"), () => void hacer("revisar", E2("Listo: To’Latino la revisa en 48 h", "Done: To’Latino reviews it within 48 h"))]]
        : st === "no" ? [["shield", E2("Pedir revisión a To’Latino", "Ask To’Latino to review"), () => void hacer("revisar", E2("Listo: To’Latino la revisa en 48 h", "Done: To’Latino reviews it within 48 h"))]] : [];
    // 9n-4 · «Que vuelva sin cargo» aceptado (Auto y Hogar): la visita de garantía se reserva en el Booking, a $0 y sin tarjeta (una sola).
    if (g && !g.usada) acts.unshift(g.no ? ["shield", E2("Pedir revisión a To’Latino", "Ask To’Latino to review"), () => void hacer("revisar", E2("Listo: To’Latino la revisa en 48 h", "Done: To’Latino reviews it within 48 h"))]
      : ["calendar", E2("Reservar la visita sin cargo", "Book the free visit"), () => g.plan ? void hacer("garantia", E2("Listo", "Done")) : router.push(`/n/${g.negocio}/visita?warr=${encodeURIComponent(g.num)}`)]);
    if (g?.usada) acts.unshift(["calendar", `${E2("Ver tu visita sin cargo · ", "See your free visit · ")}${g.usada}`, () => router.push(`/cita/${g.usada}`)]);
    if (v.ampliar) acts.push(["edit", v.trabajo?.otraVez ? E2("Reclamar la garantía", "Claim the warranty") : E2("Ampliar mi solicitud", "Add to my request"), () => { setError(""); setFlash(""); setOcupado(false); setR(solo ? v.motivos[0]! : null); setNota(""); setFotos([]); setAmt(""); setAmp(true); }]);
    const respondio = st !== "sent" && !!a.reply;
    const steps = [{ label: a.ampliada ? E2("Ampliada", "Added to") : E2("Enviada", "Sent"), time: hora(a.ampliada ?? a.at), state: "done" }, { label: a.directa ? E2("Revisión de To’Latino", "To’Latino review") : `${E2("Respuesta de ", "Reply from ")}${quien}`, time: hora(a.replyAt), state: a.directa ? (st === "done" ? "done" : "current") : st !== "sent" ? "done" : "current" },
      { label: E2("Terminada", "Finished"), time: hora(a.resolvedAt), state: st === "done" ? "done" : st !== "sent" ? "current" : "next" }];
    const quiso = (w: QuiereCita) => { const x = (rebaja && w === "rev" ? sols.find((s) => s[0] === w) : undefined) ?? SOL.find((s) => s[0] === w); return ac && w === "rev" ? E2("Que me rebajen el precio", "Lower the price") : x ? (es ? x[1] : x[2]) : "—"; };
    const filasDe = (x: { reason: MotivoCita; wants: QuiereCita; amount: number | null; body: string }): [string, string][] => [[E2("MOTIVO", "REASON"), etiqueta(x.reason)], ...(x.reason === "noatendio" || x.reason === "sifui" ? [] : [[E2("QUIERES", "YOU WANT"), quiso(x.wants)] as [string, string]]), ...(x.amount ? [[E2("MONTO", "AMOUNT"), dinero(x.amount)] as [string, string]] : []), [E2("LES CONTASTE", "YOU SAID"), `«${x.body}»`]];
    const sub = `${E2("SOLICITUD #", "REQUEST #")}${a.number} · ${c.numero.startsWith("D-") ? (prueba ? E2("PRUEBA DE MANEJO #", "TEST DRIVE #") : E2("VISITA #", "VISIT #")) : rub === "evt" ? E2("ORDEN #", "ORDER #") : rub === "fe" ? E2("TU LUGAR #", "YOUR SPOT #") : ins ? E2("INSCRIPCIÓN #", "ENROLLMENT #") : rub === "noche" ? E2("RESERVA #", "BOOKING #") : rub === "evp" ? E2("EVENTO PRIVADO #", "PRIVATE EVENT #") : rub === "fiesta" ? E2("FIESTA #", "PARTY #") : rub === "trans" ? E2("VIAJE #", "TRIP #") : rub === "merc" ? E2("PEDIDO #", "ORDER #") : rub === "tienda" ? E2("APARTADO #", "HOLD #") : rub === "hogar" ? E2("VISITA #", "VISIT #") : rub === "pro" ? E2("CONSULTA #", "CONSULTATION #") : E2("CITA #", "APPOINTMENT #")}${c.numero}`.toUpperCase();
    const hdr = (
      <div data-screen-label="Ayuda con la cita · estado" className="flex items-start gap-3.5 rounded-[20px] border border-ink/[.08] bg-white p-[18px]">
        <span className={`grid h-[46px] w-[46px] flex-none place-items-center rounded-[15px] ${h[1]}`}><Icon name={h[0]} size={22} color={h[2]} /></span>
        <div className="min-w-0 flex-1"><div className="font-mono text-[9.5px] font-bold tracking-[0.14em]" style={{ color: h[2] }}>{h[3]}</div>
          <div className="mt-1.5 text-pretty font-display text-[19px] font-extrabold leading-[1.2] tracking-[-0.03em]">{h[4]}</div>
          {h[5] && <div className="mt-2 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/[.62]">{h[5]}</div>}</div>
      </div>);
    const rep = respondio && (
      <div data-screen-label="Ayuda con la cita · respuesta" className={caja}>
        <div className="flex items-center gap-[11px]"><span className="h-[38px] w-[38px] flex-none rounded-xl bg-photo-bg" style={fondo(c.con?.foto && c.model === "chair" ? c.con.foto : c.negocio.foto, 38)} />
          <div className="min-w-0 flex-1"><div className={K}>{`${E2("RESPUESTA DE ", "REPLY FROM ")}${quien.toUpperCase()}`}</div><div className="mt-[3px] font-mono text-[9.5px] font-semibold text-ink/60">{hora(a.replyAt)}</div></div></div>
        <div className="mt-3 text-pretty text-[13.5px] font-medium leading-[1.55]">«{a.reply}»</div>
        {c.negocio.telefono && <div className="mt-3.5 flex"><Button size="md" icon="phone" block onClick={llamar}>{`${E2("Llamar a ", "Call ")}${c.negocio.nombre}`}</Button></div>}
      </div>);
    const res = st === "done" && a.closedBy === "admin" && a.resolution && <div className={caja}><div className={K}>{E2("RESPUESTA DE TO’LATINO", "TO’LATINO’S ANSWER")}</div><div className="mt-2.5 text-pretty text-[13.5px] font-medium leading-[1.55]">«{a.resolution}»{a.refunded > 0 ? E2(` Te devolvimos ${dinero(a.refunded)} a tu tarjeta.`, ` We refunded ${dinero(a.refunded)} to your card.`) : ""}</div></div>;
    const version = (k: string, x: { reason: MotivoCita; wants: QuiereCita; amount: number | null; body: string; fotos: string[] }, extra: [string, string][] = []) => (
      <div data-screen-label="Ayuda con la cita · lo que mandaste" className={caja}>
        <div className={K}>{k}</div>
        {x.fotos.length > 0 && <div className="mt-2.5 flex flex-wrap gap-2">{x.fotos.map((u) => <span key={u} className="h-[60px] w-[60px] rounded-xl bg-photo-bg" style={fondo(u, 60)} />)}</div>}
        <div className="mt-2 flex flex-col">{[...filasDe(x), ...extra].map(([k2, y]) => <div key={k2} className="grid grid-cols-[110px_minmax(0,1fr)] gap-2.5 border-t border-ink/[.06] py-[9px]"><span className="font-mono text-[9.5px] font-bold leading-[1.6] tracking-[0.12em] text-ink/60">{k2}</span><span className="text-pretty text-[13px] font-semibold leading-[1.45]">{y}</span></div>)}</div>
      </div>);
    const an = a.antes, anR = an?.resolution ?? an?.reply;
    const mandaste = an ? <>
      {version(`${E2("AHORA · ", "NOW · ")}${fecha(a.ampliada)}`.toUpperCase(), a)}
      {version(`${E2("ANTES · ", "BEFORE · ")}${fecha(an.at)}`.toUpperCase(), an, anR ? [[E2("TE DIJERON", "THEY SAID"), `«${anR}»${an.replyAt ? ` · ${fecha(an.replyAt)}` : ""}`]] : [])}
    </> : version(E2("LO QUE MANDASTE", "WHAT YOU SENT"), a);
    // La rebaja, cuando el estado de arriba no la está diciendo ya.
    const acuerdoB = ac && h[4] !== acT && <div role="status" className="rounded-[18px] border border-ink/[.07] bg-white p-4"><div className={K}>{E2("REBAJA ACORDADA", "AGREED REDUCTION")}</div><div className="mt-2 text-[14px] font-bold">{acT}</div><div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{acS}</div></div>;
    const botones = acts.length > 0 && <div className="grid grid-cols-1 gap-2">{acts.map(([icon, l, on]) => <div key={l} className="grid"><Button variant="secondary" size="md" icon={icon} block disabled={ocupado} onClick={on}>{l}</Button></div>)}</div>;
    // 24 dic · La visita que aceptaron y hoy no se puede reservar: por qué, y qué hacer.
    const garNo = g && !g.usada && g.no ? <div role="status" data-pieza="garantia-no" className={caja}><div className={K}>{E2("TU VISITA SIN CARGO", "YOUR FREE VISIT")}</div><div className="mt-2 text-pretty text-[14px] font-bold leading-[1.45]">{es ? g.no.es : g.no.en}</div><div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2("Lo que te aceptaron sigue en pie. Escríbele al negocio o pide que To’Latino lo revise.", "What they agreed to still stands. Message the business or ask To’Latino to review it.")}</div></div> : null;
    const track = <div className="grid"><OrderTracker steps={steps} /></div>;
    if (limpio) return <AyudaEstado es={es} nombres={[c.negocio.nombre, c.numero, v.a?.number ?? ""].filter(Boolean)} titulo={titulo} sub={sub} volver={volver} error={error} flash={flash} garantia={<CajaGarantia v={v} es={es} limpio />} icono={h[0]} tinta={h[2]} pill={h[3]} t={h[4]} d={h[5]} acuerdo={ac && h[4] !== acT ? [acT, acS] : null} garNo={g && !g.usada && g.no ? (es ? g.no.es : g.no.en) : ""}
      respuesta={respondio ? { quien, hora: hora(a.replyAt), texto: a.reply!, foto: c.con?.foto && c.model === "chair" ? c.con.foto : c.negocio.foto, llamar: c.negocio.telefono ? llamar : null, nombre: c.negocio.nombre } : null}
      admin={st === "done" && a.closedBy === "admin" && a.resolution ? `«${a.resolution}»${a.refunded > 0 ? E2(` Te devolvimos ${dinero(a.refunded)} a tu tarjeta.`, ` We refunded ${dinero(a.refunded)} to your card.`) : ""}` : ""} pasos={steps} nota={notaT} acciones={acts} ocupado={ocupado}
      mandaste={an ? [{ k: `${E2("Ahora, ", "Now, ")}${fecha(a.ampliada)}`, fotos: a.fotos, filas: filasDe(a) }, { k: `${E2("Antes, ", "Before, ")}${fecha(an.at)}`, fotos: an.fotos, filas: [...filasDe(an), ...(anR ? [[E2("TE DIJERON", "THEY SAID"), `«${anR}»${an.replyAt ? ` · ${fecha(an.replyAt)}` : ""}`] as [string, string]] : [])] }] : [{ k: E2("Lo que mandaste", "What you sent"), fotos: a.fotos, filas: filasDe(a) }]} />;
    return (
      <div data-pantalla="APP-NEG-CITA-AYUDA-ESTADO">
        {marco(sub, <>{hdr}{acuerdoB}{garNo}{rep}{res}<div className="lg:hidden">{track}</div>{mandaste}<div className="flex flex-col gap-3 lg:hidden">{nota1}{botones}</div></>,
          <div className="hidden flex-col gap-3.5 lg:flex">{track}{nota1}{botones}</div>)}
      </div>
    );
  }

  // ── El formulario (APP-NEG-CITA-AYUDA) ──
  const sub = `${c.numero.startsWith("D-") ? (prueba ? E2("PRUEBA DE MANEJO #", "TEST DRIVE #") : E2("VISITA #", "VISIT #")) : rub === "evt" ? E2("ORDEN #", "ORDER #") : rub === "fe" ? E2("TU LUGAR #", "YOUR SPOT #") : ins ? E2("INSCRIPCIÓN #", "ENROLLMENT #") : rub === "noche" ? E2("RESERVA #", "BOOKING #") : rub === "evp" ? E2("EVENTO PRIVADO #", "PRIVATE EVENT #") : rub === "fiesta" ? E2("FIESTA #", "PARTY #") : rub === "trans" ? E2("VIAJE #", "TRIP #") : rub === "merc" ? E2("PEDIDO #", "ORDER #") : rub === "tienda" ? E2("APARTADO #", "HOLD #") : rub === "hogar" ? E2("VISITA #", "VISIT #") : rub === "pro" ? E2("CONSULTA #", "CONSULTATION #") : E2("CITA #", "APPOINTMENT #")}${c.numero} · ${c.negocio.nombre}`.toUpperCase();
  // «No me atendieron»: si todavía no toca, desde cuándo (solo una cita confirmada, sin empezar y en el local).
  const desde = v.motivo === "aun" && c.numero.startsWith("C-") && c.st === "ok" && !c.paso && c.rubro !== "hogar" && !c.dom && c.ymd && c.m != null ? (() => { const t = c.m + v.espera, h = Math.floor(t / 60) % 24; return `${h % 12 || 12}:${String(t % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"} · ${new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${c.ymd}T12:00:00Z`))}`; })() : null;
  const noT = v.motivo === "tarde" && v.meses ? E2(`La ayuda con un trámite se pide hasta ${v.meses} meses después de que terminó.`, `Help with a case can be asked up to ${v.meses} months after it ended.`) : v.motivo === "tarde" ? P(E2("La ayuda con una cita se pide hasta 7 días después.", "Booking help can be asked up to 7 days after.")) : P(E2("La ayuda se pide cuando la cita ya pasó.", "Help can be asked once the booking is over."));
  if (limpio && !v.puede && !(v.a && v.ampliar)) return <AyudaNo es={es} nombres={[c.negocio.nombre, c.numero, v.a?.number ?? ""].filter(Boolean)} titulo={titulo} sub={sub} volver={volver} garantia={<CajaGarantia v={v} es={es} limpio />} t={noT} d={E2(`Si necesitas algo ahora, escríbele o llama a ${quien}.`, `If you need something now, message or call ${quien}.`)} desde={desde ? E2(`Si llegas y no te atienden, puedes decirlo desde las ${desde}.`, `If you arrive and they do not see you, you can say so from ${desde}.`) : ""} soporte={v.motivo === "tarde" && c.plan ? () => router.push(`/soporte?nuevo=1&tema=cita&op=${encodeURIComponent(c.numero)}`) : null} />;
  if (!v.puede && !(v.a && v.ampliar)) return (
    <div data-pantalla="APP-NEG-CITA-AYUDA">
      {marco(sub, <div className={caja}><div className="text-[14px] font-bold">{noT}</div>
        <div className="mt-1.5 text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2(`Si necesitas algo ahora, escríbele o llama a ${quien}.`, `If you need something now, message or call ${quien}.`)}</div>
        {desde && <div className="mt-2.5 text-pretty text-[12.5px] font-semibold leading-[1.5]">{E2(`Si llegas y no te atienden, puedes decirlo desde las ${desde}.`, `If you arrive and they do not see you, you can say so from ${desde}.`)}</div>}
        {/* KG · Desde una visita de un plan siempre se puede pedir ayuda: pasados los 7 días, la ve el equipo. */}
        {v.motivo === "tarde" && c.plan && <div className="mt-3.5 flex"><Button size="md" icon="help" block onClick={() => router.push(`/soporte?nuevo=1&tema=cita&op=${encodeURIComponent(c.numero)}`)}>{E2("Escríbenos en Soporte", "Write to us in Support")}</Button></div>}</div>, null)}
    </div>);
  const conFoto = !!r && !!RSN.find((x) => x[0] === r)?.[3];
  const miss = [!r ? E2("Elige qué pasó", "Pick what happened") : null, !sf && nota.trim().length < 15 ? E2("Cuéntanos qué pasó (15 letras o más)", "Tell us what happened (15+ characters)") : null, conFoto && !fotos.length ? E2("Agrega una foto", "Add a photo") : null].filter((x): x is string => !!x);
  const subir = async (file: File | undefined) => {
    if (!file || fotos.length >= 4) return;
    setSubiendo(true); setError("");
    // Salud, Pro y Niños (4ef): la foto del recibo es privada (solo el lugar y To'Latino).
    // 4if · Iglesias, Bienes Raíces y Autos: el recibo o el contrato llevan nombres y direcciones: privada también.
    const x = sd ? await subirFotoPrivada(file) : sp || rub === "ninos" ? await subirFotoPrivada(file) : await subirFoto(fotoDe("help", file), "privado");
    setSubiendo(false);
    if (x.ok && x.id && x.url) setFotos((L) => [...L, { id: x.id!, url: x.url! }]);
    else setError(x.mensaje ? (es ? x.mensaje.es : x.mensaje.en) : E2("No se pudo subir la foto.", "Could not upload the photo."));
  };
  const conMonto = !noAt && (media ? sol === "rev" : (r === "cobro" || r === "more" || r === "ver" || r === "mudar" || r === "precio") && (sol === "rev" || sp));
  const enviar = async () => {
    if (miss.length || ocupado) return;
    setOcupado(true); setError("");
    const x = await ayudaCitaPedir(c.numero, { reason: r!, body: nota, wants: sol, amount: conMonto ? amt : null, fotos: fotos.map((f) => f.id) }).catch(() => null);
    if (x?.ok) { if (amp) { setAmp(false); setOcupado(false); } refrescar(router); return; }
    setOcupado(false); setError(x && !x.ok ? (es ? x.msg.es : x.msg.en) : E2("No se pudo enviar. Revisa tu conexión.", "Could not send. Check your connection."));
  };
  const cta = amp && !v.trabajo?.otraVez ? E2("Enviar ampliación", "Send addition") : E2("Enviar solicitud", "Send request"), free = rub === "evt" ? E2("LO REVISA TO’LATINO", "TO’LATINO REVIEWS IT") : E2(`RESPONDE EN ${v.plazoH} H`, `REPLIES WITHIN ${v.plazoH} H`);
  const citaTit = rub === "evt" ? E2("Tu orden de boletos", "Your ticket order") : rub === "fe" ? E2("Tu fecha", "Your date") : rub === "inm" || rub === "dealer" ? (prueba ? E2("Tu prueba de manejo", "Your test drive") : E2("Tu visita", "Your visit")) : ins ? E2("Tu inscripción", "Your enrollment") : rub === "noche" ? E2("Tu noche", "Your night") : rub === "evp" ? E2("Tu evento privado", "Your private event") : rub === "fiesta" ? E2("Tu fiesta", "Your party") : rub === "trans" ? E2("Tu viaje", "Your trip") : rub === "merc" ? E2("Tu pedido", "Your order") : rub === "tienda" ? E2("Tu compra", "Your purchase") : P(E2("Tu cita", "Your appointment"));
  const citaLinea = sd ? `${E2("Nada se cobró en la app", "Nothing was charged in the app")}${c.copia ? ` · ${es ? c.copia.k.es : c.copia.k.en}: ${dinero(c.copia.cents)}` : ""}` : rub === "evt" ? `${E2("Pagado en la app: ", "Paid in the app: ")}${dinero(c.dep)}` : compra || rub === "fiesta" || rub === "evp" || rub === "trans" || rub === "noche" || ins ? `${E2("Total: ", "Total: ")}${dinero(c.total)}${c.dep ? E2(` · en la app ${dinero(c.dep)}`, ` · in the app ${dinero(c.dep)}`) : sinCobro ? E2(" · con tarjeta, sin cobrar", " · by card, not charged") : E2(" · pagado en el local", " · paid in store")}` : sp ? (rub === "pro" && c.pro?.total ? `${E2("Total por escrito: ", "Written total: ")}${dinero(c.pro.total.total)}` : E2("Nada se cobró en la app", "Nothing was charged in the app")) : v.plan || v.mes ? `${E2("Incluida en tu plan", "Included in your plan")}${v.mes?.que === "cobrado" ? E2(` · mes cobrado ${dinero(v.mes.cobrado)}`, ` · month charged ${dinero(v.mes.cobrado)}`) : ""}` : sinDar ? `${E2("Depósito: ", "Deposit: ")}${dinero(c.dep)}` : c.desde ? `${E2("Precio por confirmar: ", "Price to be confirmed: ")}${precioCitaL(c.total, c, es)}` : `${E2("Total: ", "Total: ")}${dinero(c.total)}`;
  const fotoTit = rub === "salud" ? (conFoto ? E2("Foto de la factura · obligatoria", "Photo of the bill · required") : E2("Foto de la factura · opcional", "Photo of the bill · optional")) : rub === "pro" ? (conFoto ? E2("Foto del recibo o del total por escrito · obligatoria", "Photo of the receipt or written total · required") : E2("Foto del recibo · opcional", "Photo of the receipt · optional")) : conFoto ? E2("Fotos · obligatorias", "Photos · required") : E2("Fotos · opcional", "Photos · optional");
  const fotoDesc = v.momento === "sifui" ? ausente ? E2("Si tienes algo que muestre cómo se podía entrar. Solo la ven el negocio y To’Latino.", "If you have something that shows how to get in. Only the business and To’Latino see it.") : E2("Si tienes algo que muestre que estuviste ahí. Solo la ven el negocio y To’Latino.", "If you have something that shows you were there. Only the business and To’Latino see it.") : sd ? E2("Del recibo, el contrato o lo publicado. Solo los ven el negocio y To’Latino.", "Of the receipt, the contract or what was posted. Only the business and To’Latino see them.") : rub === "salud" ? E2("Tapa los datos médicos si aparecen; solo hace falta el cobro. Solo la ven el consultorio y To’Latino.", "Cover any medical details; only the charge is needed. Only the office and To’Latino see it.") : rub === "pro" ? E2("Tapa los números de tu caso si aparecen. Solo la ven la oficina y To’Latino.", "Cover your case numbers if they show. Only the office and To’Latino see it.") : ins ? E2("Del recibo, el contrato o lo publicado. Nunca fotos de un niño.", "Of the receipt, the contract or what was posted. Never photos of a child.") : rub === "noche" ? E2("Del recibo o de la pantalla con el cover publicado. Nunca de una identificación.", "Of the receipt or the screen with the posted cover. Never of an ID.") : rub === "hogar" ? E2("De cómo quedó o del daño.", "Of how it looks or the damage.") : rub === "auto" ? E2("Del recibo, del estimado o del daño.", "Of the receipt, the estimate or the damage.") : E2("De cómo quedó, o del recibo si es un cobro.", "Of how it turned out, or of the receipt for a charge.");
  const tuCita = (
    <div data-screen-label="Ayuda con la cita · tu cita" className={caja}>
      <div className={T17}>{citaTit}</div>
      <button type="button" onClick={volver} className="mt-3 flex w-full items-center gap-3 rounded-[15px] bg-paper px-3.5 py-[13px] text-left">
        <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[13px] bg-ink"><Icon name="verified" size={20} color="var(--tl-white)" /></span>
        <span className="min-w-0 flex-1"><span className="block font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{rub === "evt" ? E2("TU ORDEN", "YOUR ORDER") : rub === "fe" ? E2("TU LUGAR", "YOUR SPOT") : rub === "inm" || rub === "dealer" ? (prueba ? E2("TU PRUEBA DE MANEJO", "YOUR TEST DRIVE") : E2("TU VISITA", "YOUR VISIT")) : ins ? E2("TU INSCRIPCIÓN", "YOUR ENROLLMENT") : rub === "noche" ? E2("TU NOCHE", "YOUR NIGHT") : rub === "evp" ? E2("TU EVENTO", "YOUR EVENT") : rub === "fiesta" ? E2("TU FIESTA", "YOUR PARTY") : rub === "trans" ? E2("TU VIAJE", "YOUR TRIP") : rub === "merc" ? E2("TU PEDIDO", "YOUR ORDER") : rub === "tienda" ? E2("TU APARTADO", "YOUR HOLD") : E2("TU CITA", "YOUR APPOINTMENT")}</span><span className="mt-1 block text-[14.5px] font-bold leading-[1.3]">{svcT}</span>
          <span className="mt-[3px] block font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{(c.con ? c.con.nombre : c.negocio.nombre).toUpperCase()}</span>
          <span className="mt-1.5 flex items-center gap-[5px] text-[11.5px] font-bold text-open-text"><Icon name="check" size={13} color="var(--tl-open-text)" />{citaLinea}</span></span>
        <span className="flex-none text-[12.5px] font-bold text-action">{E2("Ver", "See")}</span>
      </button>
    </div>);
  const fotosB = (
    <div data-screen-label="Ayuda con la cita · fotos" className={caja}>
      <div className={T17}>{fotoTit}</div>
      <div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{fotoDesc}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        {fotos.map((f) => <button key={f.id} type="button" aria-label={E2("Quitar foto", "Remove photo")} onClick={() => setFotos((L) => L.filter((z) => z.id !== f.id))} className="relative h-[76px] w-[76px] overflow-hidden rounded-[14px] bg-photo-bg" style={fondo(f.url, 76)}>
          <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-white/95"><Icon name="close" size={10} strokeWidth={2.6} /></span></button>)}
        {fotos.length < 4 && <button type="button" disabled={subiendo} onClick={() => fileRef.current?.click()} className="box-border flex h-[76px] w-[76px] flex-col items-center justify-center gap-1 rounded-[14px] border-[1.5px] border-dashed border-ink/20">
          <Icon name="image" size={20} color="rgba(11,14,18,.6)" /><span className="font-mono text-[9px] font-bold text-ink/60">{subiendo ? "…" : E2("Foto", "Photo")}</span></button>}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <div className="mt-1.5 text-right font-mono text-[9.5px] font-semibold text-ink/60">{fotos.length} / 4</div>
    </div>);
  const ph = compra ? E2("Ej.: pedí dos libras y llegó una…", "E.g. I ordered two pounds and got one…") : rub === "inm" ? E2("Ej.: al llegar me pidieron $50 para enseñarme el apartamento…", "E.g. when I arrived they asked for $50 to show me the apartment…") : rub === "dealer" ? E2("Ej.: el total en la puerta decía $9,800 y en la oficina me pidieron $10,600…", "E.g. the out-the-door total said $9,800 and at the office they asked for $10,600…") : rub === "fe" ? E2("Ej.: para darme la despensa me pidieron $20…", "E.g. they asked me for $20 to give me groceries…") : rub === "salud" ? E2("Ej.: me dijeron $0 con Medicaid y me llegó una factura de $60…", "E.g. they said $0 with Medicaid and I got a $60 bill…") : rub === "pro" ? E2("Ej.: el total decía $740 y me pidieron $900 para mandar los papeles…", "E.g. the total said $740 and they asked for $900 to file the papers…") : rub === "hogar" ? E2("Ej.: el grifo volvió a gotear a los dos días…", "E.g. the faucet started dripping again two days later…") : rub === "auto" ? E2("Ej.: me cobraron $80 de más por una pieza que no aprobé…", "E.g. they charged $80 more for a part I did not approve…") : E2("Ej.: pedí un fade bajo y me lo dejaron alto…", "E.g. I asked for a low fade and it came out high…");
  const quePaso = (
    <div data-screen-label="Ayuda con la cita · qué pasó" className={caja}>
      <div className={T17}>{E2("¿Qué pasó?", "What happened?")}</div>
      <div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2("Cuéntalo con calma: qué pediste y qué pasó.", "Take your time: what you asked for and what happened.")}</div>
      <div className="mt-3.5"><div className={K}>{E2("MOTIVO", "REASON")}</div>
        <div className="mt-[9px] flex flex-wrap gap-2">{rsn.map(([k, l1, l2]) => <Chip key={k} variant={r === k ? "selected" : "filter"} onClick={() => setR(r === k ? null : k)}>{es ? l1 : l2}</Chip>)}</div></div>
      <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 500))} aria-label={E2("Qué pasó", "What happened")} placeholder={ph} rows={3}
        className="mt-3.5 box-border w-full resize-none rounded-[13px] border border-ink/[.12] bg-white px-3.5 py-3 text-[13.5px] font-medium leading-[1.5] text-ink outline-none" />
      <div className="mt-1 text-right font-mono text-[9.5px] font-semibold text-ink/60">{nota.length} / 500</div>
      {r === "ley" && <div className="mt-2 rounded-[13px] bg-paper px-3.5 py-3 text-pretty text-[12px] font-semibold leading-[1.5] text-ink/70">{leyT}</div>}
      {conMonto && <div className="mt-2"><CampoDinero {...cajaDinero(E2, { k: media ? E2("¿CUÁNTO PIDES DE REBAJA? · OPCIONAL", "HOW MUCH OFF DO YOU ASK? · OPTIONAL") : sp ? E2("¿CUÁNTO TE COBRARON DE MÁS? · OPCIONAL", "HOW MUCH WERE YOU OVERCHARGED? · OPTIONAL") : E2("¿CUÁNTO? · OPCIONAL", "HOW MUCH? · OPTIONAL"), val: amt, onChange: setAmt, ph: "40", cero: false, max: LIM_NUM.ayuda.max })} /></div>}
    </div>);
  const quieres = (
    <div data-screen-label="Ayuda con la cita · qué quieres" className={caja}>
      <div className={T17}>{E2("¿Qué quieres?", "What would you like?")}</div>
      <div role="radiogroup" aria-label={E2("Qué quieres", "What would you like")} className="mt-3 flex flex-col gap-2">
        {sols.map(([k, l1, l2, s1, s2]) => <button key={k} type="button" role="radio" aria-checked={sol === k} onClick={() => setSol(k)} className={`flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${sol === k ? "border-[1.5px] border-ink" : "border border-ink/10"}`}>
          <span className={`box-border h-5 w-5 flex-none rounded-full ${sol === k ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`} />
          <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{es ? l1 : l2}</span><span className="mt-0.5 block text-[12px] font-medium text-ink/60">{es ? s1 : s2}</span></span></button>)}
      </div>
    </div>);
  const pasa = sf ? [E2(`${quien} tiene ${v.plazoH} h para contestar.`, `${quien} has ${v.plazoH} h to reply.`),
    v.banco ? E2("Si no contesta, vale lo que dijiste. El dinero ya lo ve tu banco.", "If they do not reply, your word stands. Your bank is already handling the money.") : v.devolvible > 0 ? E2(`Mientras tanto tu depósito de ${dinero(v.devolvible)} queda detenido. Si no contesta, vuelve a tu tarjeta.`, `Meanwhile your ${dinero(v.devolvible)} deposit is on hold. If they do not reply, it goes back to your card.`) : E2("Si no contesta, vale lo que dijiste. No pagaste nada en la app.", "If they do not reply, your word stands. You paid nothing in the app."),
    E2("Si dice que no llegaste, decide To’Latino con lo que muestren los dos.", "If they say you did not come, To’Latino decides with what you both show.")] : [E2(`${quien} tiene ${v.plazoH} h para contestar.`, `${quien} has ${v.plazoH} h to reply.`),
    v.banco ? E2("Si no contesta, la cita se cancela. El dinero ya lo ve tu banco.", "If they do not reply, the booking is cancelled. Your bank is already handling the money.") : v.depPagado > 0 ? P(E2(`Si no contesta, la cita se cancela y se te devuelve lo que pagaste (${dinero(v.depPagado)}).`, `If they do not reply, the booking is cancelled and what you paid (${dinero(v.depPagado)}) is refunded.`)) : P(E2("Si no contesta, la cita se cancela. No pagaste nada en la app.", "If they do not reply, the booking is cancelled. You paid nothing in the app.")),
    E2("Si dice que no puede, puedes pedir que To’Latino lo revise.", "If they say they cannot, you can ask To’Latino to review it.")];
  const comoL: string[] = (rub === "evt" ? [E2("Va directo a To’Latino: el cobro de boletos lo hizo To’Latino, no el organizador.", "It goes straight to To’Latino: To’Latino made the ticket charge, not the organizer."),
        E2("Te respondemos aquí y te avisamos; lo cobrado de más vuelve a tu tarjeta en 3–5 días hábiles.", "We answer here and let you know; anything overcharged goes back to your card in 3–5 business days."),
        E2("Tus boletos siguen valiendo mientras lo revisamos.", "Your tickets stay valid while we review it.")] : noAt ? pasa : media ? [E2(`${quien} recibe tu solicitud y responde en ${v.plazoH} h.`, `${quien} gets your request and replies within ${v.plazoH} h.`), E2("Si no responde o no estás de acuerdo, To’Latino la revisa en 48 h.", "If they do not reply or you disagree, To’Latino reviews it within 48 h."), P(E2("Hoy no vuelve dinero: lo que acuerden se aplica al cerrar la cita.", "No money back today: whatever you agree applies when the booking closes."))] : estafa ? [E2("Va directo a To’Latino: no espera al negocio y se revisa con prioridad.", "It goes straight to To’Latino: it does not wait for the business and is reviewed with priority."), rub === "fe" ? E2("Mientras revisamos, «Pedir fecha» de este lugar queda en pausa.", "While we review, this place's «Ask for a date» is paused.") : E2("Mientras revisamos, el anuncio queda en pausa.", "While we review, the listing is paused."), E2("Tus fotos y lo que cuentas no se publican: solo los ven el negocio y To’Latino.", "Your photos and what you write are never published: only the business and To’Latino see them.")] : [E2(`${quien} recibe tu solicitud y responde en ${v.plazoH} h.`, `${quien} gets your request and replies within ${v.plazoH} h.`), E2("Si no responde o no estás de acuerdo, To’Latino la revisa en 48 h.", "If they do not reply or you disagree, To’Latino reviews it within 48 h."), sp ? E2("Tu foto y lo que cuentas no se publican: solo los ven ellos y To’Latino.", "Your photo and what you write are never published: only they and To’Latino see them.") : sd ? E2("Nada se cobra en To’Latino: lo que se devuelve, lo devuelve el negocio y tú confirmas «Me lo devolvieron».", "Nothing is charged on To’Latino: any refund comes from the business and you confirm «They refunded me».") : E2("Nada se da por resuelto hasta que respondan.", "Nothing is resolved until they reply.")]);
  const como = (
    <div data-screen-label="Ayuda con la cita · cómo funciona" className={caja}>
      <div className={K}>{E2("CÓMO FUNCIONA", "HOW IT WORKS")}</div>
      <div className="mt-[11px] flex flex-col gap-2.5">{comoL.map((t, i) => (
        <div key={i} className="flex items-start gap-2.5"><span className="grid h-5 w-5 flex-none place-items-center rounded-full bg-ink font-mono text-[9.5px] font-extrabold text-white">{i + 1}</span><span className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/75">{t}</span></div>))}</div>
    </div>);
  const falta = miss.length > 0 && <div className="rounded-[14px] bg-pro/[.14] px-3.5 py-3"><div className={K}>{E2("TE FALTA", "STILL NEEDED")}</div><div className="mt-1.5 flex flex-col gap-1">{miss.map((m) => <div key={m} className="text-[12.5px] font-semibold text-pro-ink">{m}</div>)}</div></div>;
  if (limpio) return <AyudaForm es={es} nombres={[c.negocio.nombre, c.numero, v.a?.number ?? ""].filter(Boolean)} titulo={titulo} sub={sub} volver={volver} error={error} flash={flash} garantia={<CajaGarantia v={v} es={es} limpio />} estafa={estafa ? estafaT : ""} niño={childline ? childT : ""} nota={notaT} citaTit={citaTit} svc={svcT} con={c.con ? c.con.nombre : c.negocio.nombre} linea={citaLinea}
    fotoTit={fotoTit} fotoDesc={fotoDesc} fotos={fotos} quitar={(id) => setFotos((L) => L.filter((z) => z.id !== id))} subiendo={subiendo} subir={(f) => void subir(f)} motivos={rsn.map(([k, l1, l2]) => ({ k, t: es ? l1 : l2 }))} motivo={r} elegirMotivo={(k) => setR(r === k ? null : (k as MotivoCita))} texto={nota} escribir={(t) => setNota(t.slice(0, 500))} ph={ph} ley={r === "ley" ? leyT : null}
    monto={conMonto ? <CampoDinero {...cajaDinero(E2, { k: media ? E2("¿CUÁNTO PIDES DE REBAJA? · OPCIONAL", "HOW MUCH OFF DO YOU ASK? · OPTIONAL") : sp ? E2("¿CUÁNTO TE COBRARON DE MÁS? · OPCIONAL", "HOW MUCH WERE YOU OVERCHARGED? · OPTIONAL") : E2("¿CUÁNTO? · OPCIONAL", "HOW MUCH? · OPTIONAL"), val: amt, onChange: setAmt, ph: "40", cero: false, max: LIM_NUM.ayuda.max })} /> : null}
    sols={noAt ? [] : sols.map(([k, l1, l2, s1, s2]) => ({ k, t: es ? l1 : l2, d: es ? s1 : s2 }))} sol={sol} elegirSol={(k) => setSol(k as QuiereCita)} como={comoL} falta={miss} ocupado={ocupado} enviar={() => void enviar()} cta={cta} plazo={free} />;
  return (
    <div data-pantalla="APP-NEG-CITA-AYUDA">
      {marco(sub, <>{childline}{estafa}<div className="lg:hidden">{nota1}</div><div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start">{tuCita}{fotosB}</div><div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start">{quePaso}{!noAt && quieres}</div><div className="flex flex-col gap-3 lg:hidden">{como}{falta}</div></>,
        <div className="hidden flex-col gap-3.5 lg:flex">{nota1}{como}{falta}<div className="flex"><Button size="md" icon="image" block disabled={miss.length > 0 || ocupado} onClick={() => void enviar()}>{ocupado ? E2("Enviando…", "Sending…") : cta}</Button></div>
          <div className="text-center font-mono text-[10px] font-bold tracking-[0.08em] text-open-text">{free}</div></div>,
        <div data-screen-label="Ayuda con la cita · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/95 px-5 pb-[22px] pt-3 backdrop-blur-[14px] lg:hidden">
          {miss[0] && <div data-te-falta="" className="mb-2 text-center text-[12px] font-bold text-pro-ink">{miss[0]}</div>}
          <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 font-mono text-[9.5px] font-bold leading-[1.5] tracking-[0.1em] text-open-text">{free}</div>
          <Button icon="image" disabled={miss.length > 0 || ocupado} onClick={() => void enviar()}>{ocupado ? E2("Enviando…", "Sending…") : cta}</Button>
          </div>
        </div>)}
    </div>
  );
}
