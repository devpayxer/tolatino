/* 9dd-6 (BN, BP y BS; plan docs/diseno/plan/doordash-drive.md §1.3) · Lo que el panel del negocio dice de DoorDash Drive, en funciones puras (sin «server-only»:
   las prueba pan9dd6 las carga sin servidor). Nada de dinero se mueve aquí: solo se CUENTA con las mismas funciones del dinero (lib/drive-dinero-calculo.ts).
   El cliente del navegador nunca calcula un monto: los textos salen de aquí, desde el servidor (guardián drivePrecioDelServidor).
   · costoEstimadoDrive: la tarifa PÚBLICA de DoorDash (plan §4.4: $9.75 hasta 5 mi y $0.75 por milla más, hasta 15). Es una estimación para decidir; el costo real
     lo dice DoorDash al pedir el viaje y es el que queda en el libro. En el sandbox, el simulador cobra lo mismo.
   · ejemploDrive: «un viaje de 2 mi»: lo que costaría, lo que paga el cliente con la regla (cargoClienteDrive) y lo que cubre el negocio (cubreNegocio). */
import { cargoClienteDrive, cubreNegocio, type ModoCliente } from "./drive-dinero-calculo";
import { usd } from "./dinero-comun";

type Bi = { es: string; en: string };
export const TARIFA_DRIVE = 975, MILLA_EXTRA_DRIVE = 75, MILLAS_INCLUIDAS_DRIVE = 5, MILLAS_MAX_DRIVE = 15, MILLAS_EJEMPLO = 2;

export const costoEstimadoDrive = (millas: number): number => {
  const m = Number.isFinite(millas) ? Math.max(0, Math.min(MILLAS_MAX_DRIVE, millas)) : MILLAS_EJEMPLO;
  return TARIFA_DRIVE + Math.ceil(Math.max(0, m - MILLAS_INCLUIDAS_DRIVE)) * MILLA_EXTRA_DRIVE;
};

export type ReglaPantalla = { modo: "off" | "fallback" | "always"; cliente: ModoCliente; cargo: number; desde: number; rebajado: number; tope: number };

/* Lo que cuesta, lo que paga el cliente y lo que cubre el negocio en un viaje de `millas` con esta regla. `base`: el subtotal del pedido (para «gratis desde»). */
export function cuentaDrive(r: ReglaPantalla, minimo: number, millas: number, base: number) {
  const costo = costoEstimadoDrive(millas);
  const cliente = cargoClienteDrive({ cliente: r.cliente, cargo: r.cargo, desde: r.desde, rebajado: r.rebajado, minimo }, base, costo);
  const cubre = cubreNegocio(costo, cliente);
  return { costo, cliente, cubre, pasaTope: cubre > r.tope };
}

/* La fila «ejemplo» de Entrega (una `kv` calculada por el servidor, decisión BS #3). Con «gratis desde» / «rebajado desde» el ejemplo es de un pedido por
   debajo del monto (lo que paga el cliente por defecto); lo dice. */
export function ejemploDrive(r: ReglaPantalla, minimo: number): Bi {
  const x = cuentaDrive(r, minimo, MILLAS_EJEMPLO, 0);
  const viaje = (es: boolean) => (es ? `Un viaje de ${MILLAS_EJEMPLO} mi cuesta hoy unos ${usd(x.costo)}` : `A ${MILLAS_EJEMPLO} mi trip costs about ${usd(x.costo)} today`);
  const bajo = r.cliente === "free_over" || r.cliente === "reduced_over";
  const medio = (es: boolean) => {
    const cli = x.cliente === 0 ? (es ? "el cliente no paga nada" : "the customer pays nothing") : es ? `el cliente paga ${usd(x.cliente)}` : `the customer pays ${usd(x.cliente)}`;
    const tu = x.cubre > 0 ? (es ? `tú cubres ${usd(x.cubre)}` : `you cover ${usd(x.cubre)}`)
      : x.cubre < 0 ? (es ? `te queda la diferencia de ${usd(-x.cubre)}` : `you keep the ${usd(-x.cubre)} difference`) : es ? "tú no cubres nada" : "you cover nothing";
    return `${cli}, ${tu}`;
  };
  const nota = (es: boolean) => (bajo ? (es ? " (en un pedido por debajo del monto)" : " (on an order under the amount)") : "");
  const tope = (es: boolean) => (x.pasaTope ? (es ? ` Eso pasa tu tope de ${usd(r.tope)}: ese pedido no iría por DoorDash y volvería a tu panel.` : ` That is over your ${usd(r.tope)} limit: that order would not go through DoorDash and would come back to your dashboard.`) : "");
  return { es: `${viaje(true)}: ${medio(true)}.${nota(true)}${tope(true)}`, en: `${viaje(false)}: ${medio(false)}.${nota(false)}${tope(false)}` };
}

/* «Antes de aceptar» (Pedidos): lo que le costaría al negocio si el pedido cae a DoorDash, con lo que el cliente YA pagó (congelado al pedir: operation_drive_splits)
   y la distancia del pedido. Con tope superado lo dice. */
export function antesDeAceptar(costoMillas: number | null, clienteCents: number, tope: number): Bi {
  const costo = costoEstimadoDrive(costoMillas ?? MILLAS_EJEMPLO), cubre = Math.max(0, cubreNegocio(costo, clienteCents));
  const pasa = cubre > tope;
  return pasa
    ? { es: `Si lo lleva DoorDash: unos ${usd(costo)}; cubrirías ${usd(cubre)} y tu tope es ${usd(tope)}, así que no iría por DoorDash.`, en: `If DoorDash takes it: about ${usd(costo)}; you would cover ${usd(cubre)} and your limit is ${usd(tope)}, so it would not go through DoorDash.` }
    : { es: `Si lo lleva DoorDash: unos ${usd(costo)}, cubres hasta ${usd(cubre)}.`, en: `If DoorDash takes it: about ${usd(costo)}, you cover up to ${usd(cubre)}.` };
}

/* Lo que cuesta cancelar según el estado del viaje (plan §4.7): antes de un Dasher, solo el costo si DoorDash cobra algo (por confirmar); con Dasher asignado, la API
   no deja cancelar (va a soporte) y se paga la entrega completa. Después de recoger, no se cancela. `costo`: el aceptado (fee + tax) o, antes, el estimado. */
export type PasoCancelar = "no_aun" | "sin_dasher" | "con_dasher" | "recogido" | "final";
export function pasoCancelar(estado: string): PasoCancelar {
  if (["delivered", "returned", "cancelled", "quote_rejected"].includes(estado)) return "final";
  if (["requesting", "quote"].includes(estado)) return "no_aun";
  if (estado === "created") return "sin_dasher";
  if (["confirmed", "enroute_to_pickup", "arrived_at_pickup"].includes(estado)) return "con_dasher";
  return "recogido";
}
export function costoDeCancelar(estado: string, costo: number): Bi {
  switch (pasoCancelar(estado)) {
    case "no_aun": return { es: "Todavía no hay Dasher: se cancela sin costo. El cliente recibe todo su dinero.", en: "There is no Dasher yet: it cancels at no cost. The customer gets all their money back." };
    case "sin_dasher": return { es: `Todavía no hay Dasher. DoorDash puede cobrar algo por cancelar (por confirmar) y lo pagas tú, hasta ${usd(costo)}. El cliente recibe todo su dinero.`, en: `There is no Dasher yet. DoorDash may charge something to cancel (to be confirmed) and you pay it, up to ${usd(costo)}. The customer gets all their money back.` };
    case "con_dasher": return { es: `Ya hay un Dasher: DoorDash no deja cancelar desde aquí. Se pasa a soporte y, si se cancela, DoorDash cobra la entrega completa (${usd(costo)}) y la pagas tú. El cliente recibe todo su dinero.`, en: `A Dasher is already assigned: DoorDash does not allow cancelling from here. It goes to support and, if it is cancelled, DoorDash charges the full delivery (${usd(costo)}) and you pay it. The customer gets all their money back.` };
    default: return { es: "Ya recogió el pedido: no se puede cancelar.", en: "They already picked up the order: it can't be cancelled." };
  }
}
