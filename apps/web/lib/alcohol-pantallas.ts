/* 9al-8 (decisión BQ; plan docs/diseno/plan/alcohol.md §4.2, §4.3, §4.5, §7.3, §7.4) · Lo que las pantallas del cliente y del repartidor dicen del alcohol.
   Sin «server-only»: el pago, «Tu pedido» y la app del repartidor lo leen. NADA de aquí decide si algo se vende o se entrega (eso es alcohol_puede_vender y
   alcohol_entrega_motivo, en la base); aquí solo se pone en palabras, ES/EN, sobrio, sin consejo legal y sin emoji, lo que la base y el servidor ya dijeron.
   Como DoorDash (el motivo y qué hacer: «quita el artículo para seguir»), Uber Eats (la edad antes de pagar y la identificación en la puerta) e Instacart
   (sin identificación el alcohol vuelve a la tienda y se reembolsa; lo demás se cobra). */
import { MOTIVO_DIRECCION, mlAOz, type MotivoAlcohol } from "./alcohol-comun";
import { fechaIso, fechaTecleada } from "./admin-alcohol-comun";

export type Bi = { es: string; en: string };
export const bi = (es: boolean, x: Bi) => (es ? x.es : x.en);

/* ── La fecha de nacimiento: se teclea MM/DD/AAAA y al servidor va solo AAAA-MM-DD (lib/alcohol-edad.ts › leerDia). Nunca se guarda en el teléfono. ── */
export { fechaTecleada };
const bisiesto = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const diasDelMes = (y: number, m: number) => [31, bisiesto(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0;
/* «vacia» (nada escrito), «parcial» (falta parte), «invalida» (un día que no existe o un año imposible), «ok». */
export type EstadoFecha = "vacia" | "parcial" | "invalida" | "ok";
export function estadoFecha(txt: string): EstadoFecha {
  if (!txt) return "vacia";
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(txt);
  if (!m) return "parcial";
  const mes = Number(m[1]), d = Number(m[2]), y = Number(m[3]);
  return mes >= 1 && mes <= 12 && y >= 1900 && y <= 2999 && d >= 1 && d <= diasDelMes(y, mes) ? "ok" : "invalida";
}
/* AAAA-MM-DD listo para mandar; null mientras la fecha no exista. */
export const fechaParaEnviar = (txt: string): string | null => (estadoFecha(txt) === "ok" ? fechaIso(txt) : null);

/* ── Por qué no se puede pedir el alcohol: el texto de cada motivo de la base (alcohol_puede_vender, en este orden: plan §4.5). ── */
export const TEXTO_MOTIVO: Record<MotivoAlcohol, Bi> = {
  produccion: { es: "Todavía no se vende alcohol por la app. Quita el alcohol para seguir con lo demás.", en: "Alcohol is not sold in the app yet. Remove the alcohol to continue with the rest." },
  apagado: { es: "Por ahora no se vende alcohol por la app en tu ciudad. Quita el alcohol para seguir con lo demás.", en: "Alcohol is not sold in the app in your city right now. Remove the alcohol to continue with the rest." },
  licencia: { es: "Este negocio no puede vender alcohol ahora: no tiene una licencia de licor verificada y vigente. Puedes pedir lo demás.", en: "This business cannot sell alcohol right now: it has no verified, current liquor license. You can order the rest." },
  negocio: { es: "Este negocio no vende alcohol por la app. Puedes pedir lo demás.", en: "This business does not sell alcohol in the app. You can order the rest." },
  articulo: { es: "Este producto no se puede pedir por la app. Quítalo para seguir.", en: "This item cannot be ordered in the app. Remove it to continue." },
  limite: { es: "El pedido pasa el máximo de alcohol permitido por pedido. Quita una unidad para seguir.", en: "The order is over the alcohol limit per order. Remove a unit to continue." },
  hora: { es: "Ahora no se vende alcohol en este negocio. Revisa el horario de venta o quita el alcohol.", en: "Alcohol is not sold at this business right now. Check the sales hours or remove the alcohol." },
  pago: { es: "El alcohol se paga con tarjeta en la app. Elige tu tarjeta para seguir.", en: "Alcohol is paid by card in the app. Choose your card to continue." },
  edad: { es: "Para pedir alcohol confirma que tienes 21 años o más.", en: "To order alcohol, confirm you are 21 or older." },
  modo: { es: "Este pedido con alcohol no se entrega a domicilio. Cámbialo a recoger o quita el alcohol.", en: "This order with alcohol cannot be delivered. Switch to pickup or remove the alcohol." },
  direccion: { es: "No se entrega alcohol en esta dirección. Elige recoger o quita el alcohol.", en: "Alcohol is not delivered to this address. Choose pickup or remove the alcohol." },
  activo: { es: "Ya tienes un pedido con alcohol en curso en este negocio. Espera a que termine para pedir otro.", en: "You already have an order with alcohol in progress at this business. Wait for it to finish to order another." },
};
/* Los dos casos que la base marca con `dato.pausa` (0444): el equipo de To'Latino pausó el alcohol de la cuenta o del negocio. No es la edad ni el negocio:
   no se dice «confirma que tienes 21» ni «este negocio no vende», porque confirmar no lo arregla. */
export const TEXTO_PAUSA_CUENTA: Bi = { es: "Esta cuenta no puede pedir alcohol por ahora. Puedes pedir lo demás. Si crees que es un error, escríbenos en Ayuda.", en: "This account cannot order alcohol for now. You can order everything else. If you think this is a mistake, write to us in Help." };
export const TEXTO_PAUSA_NEGOCIO: Bi = { es: "Este negocio no vende alcohol ahora. Puedes pedir lo demás.", en: "This business is not selling alcohol right now. You can order everything else." };
/* La edad: lo que dice la declaración que ya se hizo (lib/alcohol-edad.ts) y lo que se acepta al declarar (su versión queda con el resultado). */
export const TEXTO_MENOR: Bi = { es: "Para pedir alcohol necesitas tener 21 años o más. Quitamos el alcohol de tu pedido: puedes pedir lo demás.", en: "You need to be 21 or older to order alcohol. We removed the alcohol from your order: you can order everything else." };

const dato = (d: unknown) => (d && typeof d === "object" ? d : {}) as Record<string, unknown>;
/* El texto de un motivo con su dato (cuánto pasa el límite, por qué la dirección, la pausa del equipo). `msg` = lo que ya dijo el servidor: solo se usa cuando
   aquí no hay nada más específico que decir (un motivo que no se conoce no se calla). */
export function textoAlcohol(motivo: unknown, d?: unknown, msg?: Bi | null): Bi {
  const x = dato(d);
  if (motivo === "edad" && x.pausa === "cuenta") return TEXTO_PAUSA_CUENTA;
  if (motivo === "negocio" && x.pausa === "equipo") return TEXTO_PAUSA_NEGOCIO;
  if (typeof motivo !== "string" || !Object.hasOwn(TEXTO_MOTIVO, motivo)) return msg ?? TEXTO_MOTIVO.produccion;
  const m = motivo as MotivoAlcohol;
  if (m === "direccion" && typeof x.motivo === "string" && Object.hasOwn(MOTIVO_DIRECCION, x.motivo)) return MOTIVO_DIRECCION[x.motivo as keyof typeof MOTIVO_DIRECCION];
  if (m === "limite" && typeof x.max === "number" && x.max > 0) {
    const oz = mlAOz(x.max);
    return { es: `El pedido pasa el máximo de alcohol por pedido: hasta ${oz} oz. Quita una unidad para seguir.`, en: `The order is over the alcohol limit per order: up to ${oz} oz. Remove a unit to continue.` };
  }
  return TEXTO_MOTIVO[m];
}
/* Qué puede hacer la persona ante ese motivo (la pantalla ofrece SOLO eso): quitar el alcohol y seguir con lo demás, cambiar a recoger, elegir tarjeta, o
   confirmar la edad. Con la cuenta o el negocio en pausa, solo quitar. */
export type SalidaAlcohol = "quitar" | "pickup" | "tarjeta" | "edad" | "ninguna";
export function salidaDeMotivo(motivo: unknown, d?: unknown): SalidaAlcohol {
  const x = dato(d);
  if (motivo === "edad") return x.pausa === "cuenta" ? "quitar" : "edad";
  if (motivo === "pago") return "tarjeta";
  if (motivo === "modo" || motivo === "direccion") return "pickup";
  if (motivo === "activo") return "ninguna";
  return "quitar";
}

/* ── Lo que la base dice en palabras de quien entrega (hints de 0443/0444) y de quien pide (0442). Nunca se muestra el error crudo. ── */
const REVISION: Record<string, Bi> = {
  sin_revision: { es: "Este pedido lleva alcohol: primero revisa la identificación de la persona del pedido.", en: "This order has alcohol: first check the ID of the person who ordered." },
  vencida: { es: "La revisión de la identificación ya no vale (pasó mucho tiempo). Revísala otra vez.", en: "The ID check is no longer valid (too much time passed). Check it again." },
  sin_ubicacion: { es: "La revisión de la identificación no tiene tu ubicación. Activa la ubicación y revísala otra vez en la puerta.", en: "The ID check has no location. Turn on location and check the ID again at the door." },
  sin_direccion: { es: "No podemos ubicar la dirección de este pedido: el alcohol no se entrega. Llama al negocio.", en: "We cannot locate this order's address: the alcohol is not handed over. Call the business." },
  lejos: { es: "La identificación se revisó lejos de la dirección del pedido. Revísala otra vez en la puerta.", en: "The ID was checked far from the order address. Check it again at the door." },
};
const POR_HINT: Record<string, Bi> = {
  sin_revision: REVISION.sin_revision!,
  alcohol_vuelta: { es: "Solo vuelve a la tienda un pedido cuya identificación no pasó la revisión.", en: "Only an order whose ID check failed goes back to the store." },
  alcohol_devuelto: { es: "Este pedido ya volvió a la tienda y no se puede cambiar.", en: "This order already went back to the store and cannot be changed." },
  alcohol_ramp: { es: "Este repartidor no puede llevar alcohol: no tiene su constancia RAMP vigente.", en: "This driver cannot carry alcohol: no current RAMP certificate." },
  sin_prueba: { es: "Falta la prueba de entrega: toma la foto o escribe el código del cliente.", en: "The proof of delivery is missing: take the photo or type the customer's code." },
  sin_prueba_repartidor: { es: "Falta la prueba de entrega del repartidor.", en: "The driver's proof of delivery is missing." },
  alc_edad: { es: "Para pedir alcohol confirma que tienes 21 años o más.", en: "To order alcohol, confirm you are 21 or older." },
  alc_venta: { es: "Este pedido con alcohol ya no se puede vender. Revísalo y vuelve a intentar.", en: "This order with alcohol can no longer be sold. Check it and try again." },
  alc_licencia: { es: "Este negocio no tiene una licencia de licor verificada y vigente.", en: "This business does not have a verified, current liquor license." },
  alc_regla: { es: "Este negocio no tiene una licencia de licor verificada y vigente.", en: "This business does not have a verified, current liquor license." },
};
const NO_ENTREGA: Bi = { es: "No se pudo marcar la entrega del alcohol. Revisa la identificación y vuelve a intentar.", en: "The alcohol delivery could not be marked. Check the ID and try again." };
/* Un error de la base (su pista `hint` y su mensaje) en palabras, o null si no es del alcohol. La pista manda; en «alcohol_entrega» el motivo va entre
   paréntesis en el mensaje («… revisada (vencida) / not …»). */
export function errorDeBaseAlcohol(e: unknown): Bi | null {
  const x = (e && typeof e === "object" ? e : {}) as { hint?: unknown; message?: unknown };
  const h = typeof x.hint === "string" ? x.hint : "", msg = String(x.message ?? "");
  if (h === "alcohol_entrega") { const k = /\((\w+)\)/.exec(msg)?.[1]; return (k && REVISION[k]) || NO_ENTREGA; }
  if (h && Object.hasOwn(POR_HINT, h)) return POR_HINT[h]!;
  if (/no se entrega sin la identificación revisada/.test(msg)) { const k = /\((\w+)\)/.exec(msg)?.[1]; return (k && REVISION[k]) || NO_ENTREGA; }
  return null;
}

/* ── «Tu pedido» con alcohol: los estados de la entrega (plan §7.3). ── */
export type FaseAlcohol = "camino" | "vuelta" | "devuelto";
export const FASE: Record<FaseAlcohol, { titulo: Bi; sub: Bi }> = {
  camino: { titulo: { es: "Ten tu identificación a la mano", en: "Have your ID ready" }, sub: { es: "Quien te lo lleva te pedirá una identificación vigente. Debe recibirlo la persona del pedido, con 21 años o más. Sin ella, el alcohol vuelve a la tienda.", en: "Whoever delivers it will ask for a valid ID. It must be received by the person who placed the order, aged 21 or older. Without it, the alcohol goes back to the store." } },
  vuelta: { titulo: { es: "No se entregó el alcohol", en: "The alcohol was not handed over" }, sub: { es: "No se pudo verificar la identificación y el alcohol vuelve a la tienda. Lo demás de tu pedido sigue su curso.", en: "The ID could not be verified and the alcohol is going back to the store. The rest of your order goes on." } },
  devuelto: { titulo: { es: "El alcohol volvió a la tienda", en: "The alcohol went back to the store" }, sub: { es: "No se pudo verificar la identificación. El alcohol volvió cerrado a la tienda; lo demás se cobró.", en: "The ID could not be verified. The alcohol came back sealed to the store; the rest was charged." } },
};
export const DEVUELTO_CON_MONTO = (monto: string): Bi => ({ es: `El alcohol volvió cerrado a la tienda y te devolvemos ${monto}. Se cobró lo demás.`, en: `The alcohol came back sealed to the store and we refund ${monto}. The rest was charged.` });
export const DEVUELTO_SIN_COBRO: Bi = { es: "El alcohol volvió a la tienda. Pagabas en efectivo: no se te cobra el alcohol.", en: "The alcohol went back to the store. You were paying in cash: the alcohol is not charged." };
export const DEVUELTO_PICKUP: Bi = { es: "No se pudo verificar la identificación y el alcohol se quedó en la tienda. Lo demás de tu pedido se entregó.", en: "The ID could not be verified and the alcohol stayed at the store. The rest of your order was handed over." };

/* ── La app del repartidor: la revisión de la identificación en la puerta (plan §4.3, §7.4). ── */
export const RESULTADO_PUERTA: Record<string, Bi> = {
  ok: { es: "Identificación revisada. Puedes entregar.", en: "ID checked. You can hand it over." },
  sin_id: { es: "No tiene identificación. No entregues el alcohol.", en: "No ID. Do not hand over the alcohol." },
  menor: { es: "Tiene menos de 21 años. No entregues el alcohol.", en: "Under 21. Do not hand over the alcohol." },
  id_vencida: { es: "La identificación está vencida. No entregues el alcohol.", en: "The ID is expired. Do not hand over the alcohol." },
  no_coincide: { es: "La persona o el nombre no coinciden con el pedido. No entregues el alcohol.", en: "The person or the name does not match the order. Do not hand over the alcohol." },
  tomado: { es: "Se ve bajo los efectos del alcohol. No entregues el alcohol.", en: "They appear intoxicated. Do not hand over the alcohol." },
  se_nego: { es: "No quiso mostrar la identificación. No entregues el alcohol.", en: "They would not show their ID. Do not hand over the alcohol." },
  no_esta: { es: "No estaba la persona del pedido. No entregues el alcohol.", en: "The person who ordered was not there. Do not hand over the alcohol." },
};
export const TIPO_ID: [string, Bi][] = [
  ["licencia", { es: "Licencia de conducir", en: "Driver's license" }], ["id_estatal", { es: "Identificación del estado", en: "State ID" }], ["pasaporte", { es: "Pasaporte", en: "Passport" }],
  ["militar", { es: "Identificación militar", en: "Military ID" }], ["otro", { es: "Otra identificación oficial con foto", en: "Other government photo ID" }],
];

/* ── El panel del mercado: el aviso «Identificación en regla. Ya puedes entregarlo» con la vigencia (alcohol_id_vigencia_min, 0443). ──
   Solo PRESENTACIÓN: la decisión es de la base (alcohol_entrega_motivo: «vencida»). `at` = la hora de la revisión que pasó (ISO), `ahora` = la hora actual, `minVigencia` =
   alcohol_id_vigencia_min. «vigente» = todavía vale; «por_vencer» = quedan 2 minutos o menos; «vencida» = la base frenaría «Lo recogió» y «Entregado». */
export type VigenciaId = { estado: "vigente" | "por_vencer" | "vencida"; quedan: number };
export function vigenciaDeRevision(at: string | null, minVigencia: number, ahora: number): VigenciaId | null {
  if (!at || !(minVigencia > 0)) return null;
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return null;
  const quedan = Math.ceil((t + minVigencia * 60000 - ahora) / 60000);
  return { estado: quedan <= 0 ? "vencida" : quedan <= 2 ? "por_vencer" : "vigente", quedan: Math.max(0, quedan) };
}
