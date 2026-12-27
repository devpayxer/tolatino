/* 9dd-2 (BN y BO, 11 dic; plan docs/diseno/plan/doordash-drive.md §4.2–§4.8) · LAS CUENTAS del dinero de DoorDash Drive, en centavos enteros. Sin
   «server-only» y sin importaciones: funciones puras. El servidor (lib/drive-dinero.ts) congela y mueve dinero con ellas y la base las vuelve a comprobar
   (0421 drive_cargo_cliente; 0422 operation_drive_splits y drive_deliveries_mover; 0423 drive_ledger y drive_recoveries). Guardianes
   drivePrecioDelServidor, drivePropinaIntegra y driveRecobroUnCamino.
   Letras: T = lo que pagó el cliente (el cobro), A = el application_fee (comisión + cargos del cliente), Tr = T − A (lo que se le transfirió al negocio),
   E = lo que pagó el cliente por la entrega, P = la propina, C = el costo de DoorDash (fee + tax), N = C − E (lo que cubre el negocio), R = C + P (lo que
   To'Latino le paga a DoorDash y recobra del negocio: E + N + P, todo lo de la entrega que llegó al negocio dentro del cobro, más lo que cubre). */

export type ModoCliente = "fixed" | "free_over" | "reduced_over" | "full";
export type ReglaDrive = { regla: string; modo: "fallback" | "always"; cliente: ModoCliente; cargo: number; desde: number; rebajado: number; tope: number; minimo: number };

/* Lo que paga el cliente por la entrega (LA cuenta de la base, drive_cargo_cliente). base = el subtotal del pedido (como el «gratis desde» de hoy).
   cotizado = el costo de la cotización de prueba (modo «full»; sin ella, el cargo). Nunca menos que el mínimo de la ciudad. */
export function cargoClienteDrive(r: Pick<ReglaDrive, "cliente" | "cargo" | "desde" | "rebajado" | "minimo">, base: number, cotizado: number | null): number {
  const b = Math.round(base);
  const x = r.cliente === "free_over" ? (b >= r.desde ? 0 : r.cargo)
    : r.cliente === "reduced_over" ? (b >= r.desde ? r.rebajado : r.cargo)
    : r.cliente === "full" ? (cotizado ?? r.cargo)
    : r.cargo;
  return Math.max(r.minimo, x);
}

/* Lo que cubre el negocio de una entrega (puede ser 0 o negativo: si el cliente paga más de lo que cuesta, el sobrante es del negocio). */
export const cubreNegocio = (costo: number, cliente: number) => costo - cliente;
/* ¿Cabe en el tope del negocio? Si no, no se acepta sin su «Mandar igual» (§4.4; la base lo exige: drive_deliveries_mover). */
export const dentroDelTope = (costo: number, cliente: number, tope: number) => cubreNegocio(costo, cliente) <= tope;
/* Lo que To'Latino recobra al negocio por una entrega que DoorDash cobró: el costo y la propina ENTERA (R = C + P). La propina no pasa por ninguna comisión:
   la comisión se calcula sobre el subtotal (pedir.ts › retenerPedido) y aquí la propina va tal cual a DoorDash y vuelve tal cual del negocio. */
export const recobroDe = (costo: number, propina: number) => costo + propina;
/* La vuelta de una entrega que no se pudo entregar cuesta el 60 % de la tarifa de esa entrega (términos Drive v2 §4.8), redondeo a la mitad hacia arriba. */
export const cargoVuelta = (tarifa: number) => Math.floor((Math.round(tarifa) * 60 + 50) / 100);
/* Lo que Stripe le quita al negocio al devolver `devuelto` de un cobro destino (reverse_transfer en proporción): lo mismo que el simulador. */
export const parteDelNegocio = (devuelto: number, total: number, fee: number) => (total > 0 ? Math.floor((devuelto * (total - fee)) / total) : 0);

/* ── El cierre de una entrega: quién paga qué ──
   cierre:
   · entregado          DoorDash la entregó: el negocio paga R.
   · culpa_cliente      no se entregó por el cliente (no contesta, dirección mal): sin devolución al cliente; el negocio paga R; la vuelta, si la hubo, la
                        pone To'Latino los primeros 60 días con DoorDash en la ciudad (BO #4; la base lo dice: drive_vuelta_absorbe → vueltaAbsorbe);
                        después, el negocio (se suma a lo que se le recobra).
   · perdido            el Dasher la perdió (o se perdió en la vuelta, failed_to_return): To'Latino devuelve al cliente y el negocio cobra su comida sin
                        esperar a DoorDash (BO #5); la devolución no toca la transferencia del negocio (conserva) y To'Latino lo reclama.
   · cancela_negocio    el negocio canceló: devolución completa al cliente SOLO si se cancela el pedido (cancelaPedido); lo que DoorDash cobró lo paga el
                        negocio (antes del Dasher, la matriz de DoorDash [verificar]; con Dasher, la entrega). «Cancelar DoorDash» del panel cancela solo la
                        entrega: el pedido sigue con el equipo y el cliente no recibe devolución.
   · cancela_tolatino   To'Latino canceló (fraude, error nuestro): devolución completa si se cancela el pedido; lo que DoorDash cobró lo pone To'Latino.
   · cancela_doordash   DoorDash canceló (sin Dasher): no cobra nada; si se reintenta, el pedido sigue; si no y el pedido se cancela, devolución completa.
                        Si aun así DoorDash se quedó algo, lo pone To'Latino y lo reclama (con o sin pedido cancelado).
   Entradas (del pedido, del cobro y de lo que DoorDash dijo): total, fee, tr (lo que queda de la transferencia), costo, propina, tarifa, cobroDoorDash (lo
   que DoorDash se quedó de una entrega cancelada, costo + propina incluida), devuelto (lo ya devuelto al cliente), vuelta (si hubo vuelta), cancelaPedido.
   9al-6 (CA F2, 13 dic; plan alcohol.md §4.4) · devuelveLineas: en la culpa del cliente por la IDENTIFICACIÓN (sin ID, menor de 21…), los centavos de las líneas
   de alcohol que volvieron cerradas a la tienda (con su impuesto, menos la reposición). Se le devuelven al cliente (nunca más de lo que queda por devolver)
   con cargo a la parte del negocio, que recupera el producto: la devolución le quita su parte de la transferencia en proporción (reverse_transfer, como
   Stripe; la comisión de To'Latino sobre lo devuelto vuelve con ella) ANTES del recobro de la entrega, que sale de lo que le queda. Lo demás (comida,
   entrega, servicio, propina) no se devuelve, como en BO #4. Sin alcohol (o 0), el cierre es el de siempre. */
export type Cierre = "entregado" | "culpa_cliente" | "perdido" | "cancela_negocio" | "cancela_tolatino" | "cancela_doordash";
export type DatosCierre = {
  total: number; fee: number; restante: number; costo: number; propina: number; tarifa: number; devuelto: number; vuelta: boolean;
  cobroDoorDash: number; cancelaPedido: boolean; vueltaAbsorbe: boolean; devuelveLineas?: number;
  extra?: number;                   // Mercados: lo cobrado de más con el OK del cliente (la segunda retención) que queda por devolver; solo cuenta en «perdido»
};
export type Asiento = { kind: "cancel_fee" | "return_fee" | "credit" | "absorbed"; centavos: number };
export type PlanCierre = {
  libro: Asiento[];                 // lo que se suma al libro de DoorDash (el costo y la propina ya se anotaron al aceptar)
  cliente: number;                  // lo que se le devuelve al cliente (de más de lo ya devuelto)
  conserva: boolean;                // la devolución la paga To'Latino sin tocar la transferencia del negocio
  reverso: number;                  // lo que se revierte de la transferencia del negocio
  deuda: number;                    // lo que no cabe en la transferencia: el negocio lo debe
  absorbe: number;                  // lo que pone To'Latino
};
export function planCierre(cierre: Cierre, d: DatosCierre): PlanCierre {
  const R = recobroDe(d.costo, d.propina), plan: PlanCierre = { libro: [], cliente: 0, conserva: false, reverso: 0, deuda: 0, absorbe: 0 };
  const completa = Math.max(0, d.total - d.devuelto);
  // Lo que se le recobra al negocio: de su transferencia hasta donde alcance; el resto, deuda.
  const recobrar = (x: number, restante: number) => { plan.reverso = Math.max(0, Math.min(x, restante)); plan.deuda = x - plan.reverso; };
  if (cierre === "entregado" || cierre === "culpa_cliente") {
    let F = 0;
    // 9al-6 · El alcohol que volvió cerrado: se devuelve al cliente primero; su parte sale de la transferencia del negocio antes del recobro.
    const alc = cierre === "culpa_cliente" ? Math.max(0, Math.min(Math.round(Number(d.devuelveLineas) || 0), completa)) : 0;
    if (alc) { plan.cliente = alc; d = { ...d, restante: Math.max(0, d.restante - parteDelNegocio(alc, d.total, d.fee)) }; }
    if (cierre === "culpa_cliente" && d.vuelta) {
      F = cargoVuelta(d.tarifa); plan.libro.push({ kind: "return_fee", centavos: -F });
      if (d.vueltaAbsorbe) { plan.libro.push({ kind: "absorbed", centavos: F }); plan.absorbe = F; F = 0; }
    }
    recobrar(R + F, d.restante);
  } else if (cierre === "perdido") {
    recobrar(R, d.restante);
    const todo = completa + Math.max(0, d.extra ?? 0);
    plan.cliente = todo; plan.conserva = true; plan.absorbe = todo;
    if (todo) plan.libro.push({ kind: "absorbed", centavos: todo });
  } else {
    // Cancelada: DoorDash devuelve lo que no se quedó.
    const queda = Math.max(0, Math.min(R, d.cobroDoorDash)), credito = R - queda;
    if (credito) plan.libro.push({ kind: "credit", centavos: credito });
    // DoorDash canceló y el pedido sigue (otro intento): lo que DoorDash se haya quedado no es del negocio ni del cliente; lo pone To'Latino y lo reclama a
    // DoorDash (M5: nunca queda sin dueño).
    if (cierre === "cancela_doordash" && !d.cancelaPedido) { if (queda) { plan.absorbe = queda; plan.libro.push({ kind: "absorbed", centavos: queda }); } return plan; }
    // 9dd-6 (revisión) · El negocio o To'Latino cancelan SOLO la entrega y el pedido sigue (lo lleva el equipo del negocio): el cliente no recibe nada de vuelta
    // (su pedido llega igual, con lo que pagó). Lo que DoorDash se quedó lo paga quien canceló: el negocio (recobro) o To'Latino (absorbido).
    if (!d.cancelaPedido) { if (cierre === "cancela_negocio") recobrar(queda, d.restante); else if (queda) { plan.absorbe = queda; plan.libro.push({ kind: "absorbed", centavos: queda }); } return plan; }
    plan.cliente = completa;
    // La devolución completa (antes de cualquier reverso) le quita al negocio su parte en proporción: lo que queda de su transferencia es lo de antes menos esa parte.
    const restante = d.restante - parteDelNegocio(completa, d.total, d.fee);
    if (cierre === "cancela_negocio") recobrar(queda, restante);
    else if (queda) { plan.absorbe = queda; plan.libro.push({ kind: "absorbed", centavos: queda }); }
  }
  return plan;
}

/* La regla de Drive que vio el cliente (claveDrive: «<regla del negocio>:<límites de la ciudad>»; null = sin Drive): con tarjeta tiene que ser la que
   rige al enviar, o no se envía (nunca se cobra una entrega que no vio: un mínimo de la ciudad cambiado entre la pantalla y el pago también cambia el
   cargo). Lo mismo que margenes-calculo › reglaVistaVale para el cargo de servicio. */
export function reglaDriveVistaVale(vista: unknown, rige: string | null): boolean {
  if (vista === undefined) return rige === null;
  if (vista !== null && typeof vista !== "string") return false;
  return vista === rige;
}

/* Los cierres en la base (drive_closures.closing). */
export const CIERRE_BASE: Record<Cierre, string> = {
  entregado: "delivered", culpa_cliente: "customer_fault", perdido: "lost", cancela_negocio: "business_cancel", cancela_tolatino: "tolatino_cancel", cancela_doordash: "doordash_cancel",
};
/* 23 dic (doordash-culpas) · Lo que el equipo decide de un pedido que DoorDash recogió y no entregó: su cierre y cómo queda el pedido (operations.status_detail, 0858). */
export type Culpa = "perdido" | "culpa_cliente";
export const DETALLE_CULPA: Record<Culpa, string> = { perdido: "dd_perdido", culpa_cliente: "dd_cliente" };
export const CULPA_DE: Record<string, Culpa> = { dd_perdido: "perdido", dd_cliente: "culpa_cliente" };
export const CIERRE_DE: Record<string, Cierre> = Object.fromEntries(Object.entries(CIERRE_BASE).map(([a, b]) => [b, a as Cierre]));

/* Lo que se le devuelve al negocio cuando DoorDash acredita una entrega que el negocio ya pagó y cuyo cliente recibió su dinero de To'Latino (culpa del
   Dasher, §4.8): lo que el negocio puso de su bolsillo (lo que cubrió, N = C − E) MENOS lo que ya se le devolvió (varios créditos de la misma entrega
   suman hasta N, nunca N cada uno), nunca más que el crédito ni que lo que le queda recobrado (tomado − devuelto). Lo del cliente (E y P) queda con
   To'Latino, que ya le devolvió. La base lo repite (drive_recoveries_antes, kind = 'return'). */
export const devolverAlNegocio = (credito: number, costo: number, cliente: number, tomado: number, devuelto: number) =>
  Math.max(0, Math.min(credito, cubreNegocio(costo, cliente) - devuelto, tomado - devuelto));

/* La regla que rige con los límites de su ciudad (lib/drive-dinero.ts › reglaDriveDe la lee de la base). */
export type ReglaVigente = ReglaDrive & { limites: string | null; pedidoMin: number; pedidoMax: number; millasMax: number; esperaMin: number };
/* La clave de lo que vio el cliente: la regla del negocio Y los límites de la ciudad (sin límites propios, «0»: los de fábrica). La base exige los dos. */
export const claveDrive = (R: { regla: string; limites: string | null }) => `${R.regla}:${R.limites ?? "0"}`;
/* ¿Este pedido puede ir por DoorDash? Con tarjeta (en efectivo nunca, §4.5), dentro del monto y la distancia de la ciudad. Fuera de eso, el cargo de
   siempre del negocio: el pedido no va por Drive. */
export function pedidoParaDrive(R: ReglaVigente | null, sub: number, millas: number | null, conTarjeta: boolean): R is ReglaVigente {
  return !!R && conTarjeta && sub >= R.pedidoMin && sub <= R.pedidoMax && millas != null && millas <= R.millasMax;
}
/* Lo que paga el cliente por la entrega con la regla (LA cuenta; la base la repite al congelar). */
export const cargoDrive = (R: ReglaVigente, sub: number) => cargoClienteDrive(R, sub, null);
