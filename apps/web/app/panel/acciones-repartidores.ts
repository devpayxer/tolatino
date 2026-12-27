"use server";
import { mismoOrigen, normalizarTelefono } from "@/lib/cuenta";
import type { PoolClient } from "pg";
import { tx } from "@/lib/db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { asignarRepartidor, invitarRepartidor, quitarRepartidor } from "@/lib/repartidor";
import { leerDinero, usd, type CambioPrecio } from "@/lib/dinero-comun";
import type { PasePanel } from "@/lib/repartidor-pase-comun";
import type { Res } from "./acciones";

/* Tus repartidores y el despacho (Panel › Entrega y el detalle del pedido). Invitar y quitar piden «Entrega» (dlv);
   asignar un pedido, «Hoy y pedidos» (ord) o «Entrega». Todo queda en la auditoría. */
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
async function entrar(id: unknown, ...partes: string[]): Promise<Acceso | null> {
  if (!(await mismoOrigen()) || typeof id !== "string") return null;
  for (const p of partes) { const a = await accesoPanel(id, p); if (a) return a; }
  return null;
}
/* 9n · La auditoría va con el cliente de la transacción del cambio: entran juntos o ninguno (guardián auditoriaEnLaTransaccion). */
async function auditar(c: PoolClient, a: Acceso, action: string, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(after ?? null)]);
}

export async function repInvitar(id: string, nombre: string, tel: string): Promise<Res & { codigo?: string }> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  const t = normalizarTelefono(String(tel ?? ""));
  if (!t) return no("Escribe su teléfono de 10 números.", "Write their 10-digit phone.");
  const r = await invitarRepartidor(a.negocio.id, a.yo.id, String(nombre ?? ""), t, (c) => auditar(c, a, "repartidor.invitar", { nombre: String(nombre ?? "").trim().slice(0, 40), telefono: `··${t.slice(-4)}` }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, codigo: r.codigo };
}
export async function repQuitar(id: string, rid: string, motivo: string): Promise<Res> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  const r = await quitarRepartidor(a.negocio.id, String(rid ?? ""), String(motivo ?? ""), (c) => auditar(c, a, "repartidor.quitar", { repartidor: String(rid) }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
/* 9n · Ofrecer el pedido con cuenta regresiva (a uno o a todos los que están en línea), cancelar la oferta, confirmar que el repartidor lo
   recogió (sin el código) y lo que pide el negocio (prueba de entrega y código de recogida). */
export async function repOfrecer(id: string, numero: string, rid: string | null): Promise<Res> {
  const a = await entrar(id, "ord", "dlv");
  if (!a) return SIN_ACCESO;
  const { ofrecer } = await import("@/lib/repartidor-ofertas");
  const r = await ofrecer(a.negocio.id, String(numero ?? ""), a.yo.id, rid === null ? null : String(rid), (c) => auditar(c, a, "pedido.ofrecer_repartidor", { pedido: `#${numero}`, a: rid ? "uno" : "en línea" }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  const { avisar } = await import("@/lib/avisos");
  for (const x of ("avisos" in r ? r.avisos ?? [] : [])) await avisar(x.uid, "drv_oferta", x.vars, { href: "/repartidor", ref: ["order", String(numero)] }).catch(() => undefined);
  return { ok: true };
}
export async function repOfertaCancelar(id: string, numero: string): Promise<Res> {
  const a = await entrar(id, "ord", "dlv");
  if (!a) return SIN_ACCESO;
  const { cancelarOferta } = await import("@/lib/repartidor-ofertas");
  const r = await cancelarOferta(a.negocio.id, String(numero ?? ""), (c) => auditar(c, a, "pedido.cancelar_oferta", { pedido: `#${numero}` }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
export async function repRecogido(id: string, numero: string): Promise<Res> {
  const a = await entrar(id, "ord", "dlv");
  if (!a) return SIN_ACCESO;
  const n = String(numero ?? "");
  const r = await tx(async (c) => {
    const r = await c.query(`update delivery_codes dc set recogido_at = now() from operations o where o.id = dc.operation_id and o.business_id = $1 and o.number = $2 and o.status = 'confirmed' and o.driver_id is not null and dc.recogido_at is null`, [a.negocio.id, n]);
    if (r.rowCount) await auditar(c, a, "pedido.recogido_sin_codigo", { pedido: `#${n}` });
    return r;
  });
  if (!r.rowCount) return no("Ese pedido ya no espera que lo recojan.", "That order is no longer waiting for pickup.");
  return { ok: true };
}
export async function repPruebas(id: string, prueba: boolean, recogida: boolean): Promise<Res> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  await tx(async (c) => {
    await c.query(`insert into delivery_settings (business_id, proof, pickup_code) values ($1, $2, $3) on conflict (business_id) do update set proof = excluded.proof, pickup_code = excluded.pickup_code, updated_at = now()`,
      [a.negocio.id, prueba === true, recogida === true]);
    await auditar(c, a, "entrega.pruebas", { prueba: prueba === true, recogida: recogida === true });
  });
  return { ok: true };
}
/* 9n-4 · «Ofrecer solo»: un delivery aceptado y sin repartidor se ofrece solo a los repartidores en línea (y los programados, antes de su hora). */
export async function repAuto(id: string, on: boolean): Promise<Res> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  await tx(async (c) => {
    await c.query(`insert into delivery_settings (business_id, auto_offer) values ($1, $2) on conflict (business_id) do update set auto_offer = excluded.auto_offer, updated_at = now()`, [a.negocio.id, on === true]);
    await auditar(c, a, "entrega.ofrecer_solo", { on: on === true });
  });
  return { ok: true };
}
export async function repAsignar(id: string, numero: string, rid: string | null): Promise<Res> {
  const a = await entrar(id, "ord", "dlv");
  if (!a) return SIN_ACCESO;
  const r = await asignarRepartidor(a.negocio.id, String(numero ?? ""), rid === null ? null : String(rid), a.yo.id, (c) => auditar(c, a, rid ? "pedido.asignar_repartidor" : "pedido.quitar_repartidor", { pedido: `#${numero}` }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  if (r.avisos?.length) await (await import("@/lib/repartidor-pase")).avisarPase(r.avisos).catch(() => undefined);
  if (r.aviso) await (await import("@/lib/avisos")).avisar(r.aviso.uid, "drv_assigned", r.aviso.vars, { href: `/repartidor?p=${numero}`, ref: ["order", String(numero)] });
  return { ok: true };
}
const conCobros = (a: Acceso) => a.kind === "owner" || a.partes.includes("all") || a.partes.includes("pay");
/* 0829 · Un cobro en efectivo que subió tarde: verlos y decidir qué pasó. Verlos pide «Hoy y pedidos» (ord); decidir mueve
   dinero y pide además «Cobros» (pay), como cancelar un pedido aceptado. Tampoco lo decide el repartidor aunque trabaje en el panel (lib/cobro-tardio.ts › puedeDecidir). `monto`: el que vio quien decide. */
export async function repCobros(id: string, o: { decididos?: boolean; numero?: string; antes?: string } = {}): Promise<{ filas: Array<import("@/lib/cobro-tardio").CobroTardio>; mas: string | null } | null> {
  const a = await entrar(id, "ord");
  if (!a) return null;
  return (await import("@/lib/cobro-tardio")).listarCobros({ negocio: a.negocio.id, userId: a.yo.id, cobros: conCobros(a) }, { decididos: o?.decididos === true, numero: typeof o?.numero === "string" ? o.numero : null, antes: typeof o?.antes === "string" ? o.antes : null });
}
export async function repCobroDecidir(id: string, cobro: string, decision: "cobro" | "no_cobro" | "sin_efecto", motivo: string, monto: number | null): Promise<Res & { devolver?: number }> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (!conCobros(a)) return no("Decidir un cobro mueve dinero: lo hace el dueño o quien tiene «Cobros».", "Deciding a cash payment moves money: the owner or someone with “Payouts” does it.");
  const r = await (await import("@/lib/cobro-tardio")).resolverCobro({ negocio: a.negocio.id, userId: a.yo.id, cobros: !!(await accesoPanel(id, "pay")) }, String(cobro ?? ""), decision, { motivo: String(motivo ?? ""), monto: typeof monto === "number" ? monto : null });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, ...(r.devolver ? { devolver: r.devolver } : {}) } as Res & { devolver?: number };
}
/* REP-1 · El cliente pagó dos veces o el pedido no se entregó: lo que falta devolverle. Y el efectivo decidido que el repartidor le entrega al negocio. Mismos permisos
   que verlos (ord) y que decidir (además «Cobros»). `monto`: el que vio quien lo marca. */
export async function repCobrosDevolver(id: string, o: { numero?: string; antes?: string } = {}): Promise<{ filas: Array<import("@/lib/cobro-tardio").CobroTardio>; mas: string | null } | null> {
  const a = await entrar(id, "ord");
  if (!a) return null;
  return (await import("@/lib/cobro-tardio")).listarPorDevolver({ negocio: a.negocio.id, userId: a.yo.id, cobros: conCobros(a) }, { numero: typeof o?.numero === "string" ? o.numero : null, antes: typeof o?.antes === "string" ? o.antes : null });
}
const SOLO_COBROS = no("Esto mueve dinero: lo hace el dueño o quien tiene «Cobros».", "This moves money: the owner or someone with “Payouts” does it.");
export async function repCobroDevuelto(id: string, cobro: string, monto: number): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (!conCobros(a)) return SOLO_COBROS;
  const r = await (await import("@/lib/cobro-tardio")).marcarDevuelto({ negocio: a.negocio.id, userId: a.yo.id, cobros: conCobros(a) }, String(cobro ?? ""), Number(monto));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
export async function repCobroRecibido(id: string, cobro: string, monto: number): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (!conCobros(a)) return SOLO_COBROS;
  const r = await (await import("@/lib/cobro-tardio")).marcarRecibido({ negocio: a.negocio.id, userId: a.yo.id, cobros: conCobros(a) }, String(cobro ?? ""), Number(monto));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
/* repartidor2-6 · «Pasar a otro repartidor»: un pedido que ya salió. Cambia de manos cuando la otra persona confirma en su app que lo tiene. */
export async function repPasar(id: string, numero: string, rid: string, razon: string, donde: string): Promise<Res> {
  const a = await entrar(id, "ord", "dlv");
  if (!a) return SIN_ACCESO;
  const P = await import("@/lib/repartidor-pase");
  const r = await P.pedirPase(a.negocio.id, String(numero ?? ""), String(rid ?? ""), String(razon ?? ""), String(donde ?? ""), a.yo.id, (c) => auditar(c, a, "pedido.pasar_repartidor", { pedido: `#${numero}`, razon: String(razon) }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await P.avisarPase(r.avisos).catch(() => undefined);
  return { ok: true };
}
export async function repPasarCancelar(id: string, numero: string): Promise<Res> {
  const a = await entrar(id, "ord", "dlv");
  if (!a) return SIN_ACCESO;
  const P = await import("@/lib/repartidor-pase");
  const r = await P.cancelarPase(a.negocio.id, String(numero ?? ""), (c) => auditar(c, a, "pedido.pasar_cancelar", { pedido: `#${numero}` }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await P.avisarPase(r.avisos).catch(() => undefined);
  return { ok: true };
}
export async function repPasarVer(id: string, numero: string): Promise<PasePanel | null> {
  const a = await entrar(id, "ord", "dlv");
  return a ? (await import("@/lib/repartidor-pase")).paseDelPanel(a.negocio.id, String(numero ?? "")) : null;
}

/* W2 (LAUNCH «Proponer términos al repartidor fijo desde el panel») · El negocio propone el turno, el pago por entrega ($0 a $100) y cada cuánto a UNO de sus
   repartidores (invitado o activo); el servidor (lib/repartidor-terminos.ts › proponerTerminos) mira que sea de SU negocio y que los números valgan. Lo acordado
   no se edita: proponer es una fila nueva que reemplaza la propuesta sin respuesta. El pago llega en dólares (texto) y aquí se pasa a centavos exacto. */
export async function repProponer(id: string, rid: string, turno: string, pago: string, periodo: string, confirmado: CambioPrecio[] | null = null): Promise<Res & { confirma?: CambioPrecio[] }> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  if (!String(pago ?? "").trim()) return no("El pago por entrega va de $0 a $100.", "Pay per delivery goes from $0 to $100.");
  const n = leerDinero(pago);
  if (!n.ok) return no(n.msg.es, n.msg.en);
  const cents = n.v;
  const { proponerTerminos } = await import("@/lib/repartidor-terminos");
  const r = await proponerTerminos(a.negocio.id, a.yo.id, String(rid ?? ""), { turno: String(turno ?? ""), pagoCents: cents, periodo: periodo as "weekly", confirmado: confirmado ?? null });
  if (!r.ok) return { ok: false, mensaje: r.msg, confirma: r.confirma };
  await tx((c) => auditar(c, a, "repartidor.proponer_terminos", { repartidor: String(rid), pago: usd(cents), periodo }));
  return { ok: true };
}
