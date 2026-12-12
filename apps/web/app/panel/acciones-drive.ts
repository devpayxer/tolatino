"use server";
import { mismoOrigen } from "@/lib/cuenta";
import type { PoolClient } from "pg";
import { guardarReglaDrive, limitesDrive, type ValoresDrive } from "@/lib/drive-dinero";
import { db } from "@/lib/db";
import { driveAjustes, faltaLeyes } from "@/lib/drive-panel";
import { ejemploDrive } from "@/lib/drive-panel-calculo";
import { cancelarEntregaDriveNegocio } from "@/lib/drive-staff";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { Res } from "./acciones";

/* 9dd-6 (BN, BP y BS) · DoorDash Drive desde el panel del negocio. Entrega pide el permiso «Entrega» (dlv); cancelar el viaje de un pedido es dinero del negocio
   (lo que cobre DoorDash lo paga él), como «Devolver dinero»: solo el dueño o quien tiene todo el panel (ord). El servidor decide (la base revisa los límites
   de la ciudad al guardar; lib/drive-dinero.ts › guardarReglaDrive); la pantalla solo esconde lo que el servidor negaría. Todo queda en la auditoría. */
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
async function entrar(id: unknown, parte: string): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, parte) : null;
}
async function auditar(c: Pick<PoolClient, "query">, a: Acceso, action: string, before: unknown, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
}

/* Lo que se guarda de «DoorDash de respaldo» (junto con Entrega). `vista`: la regla que tenía en pantalla (otra persona cambió mientras: no se pisa).
   `leyes`: la línea «cumplo las leyes de comida de mi estado» (BP), obligatoria para una cocina de casa que enciende DoorDash. */
export async function driveGuardar(id: string, v: ValoresDrive, vista: string | null, leyes: boolean): Promise<Res> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  const A = await driveAjustes(a.negocio.id);
  if (!A) return no("DoorDash todavía no está disponible en tu ciudad.", "DoorDash is not available in your city yet.");
  const prenderlo = v?.modo === "fallback" || v?.modo === "always";
  const antes = { modo: A.valores.modo, cliente: A.valores.cliente, cargo: A.valores.cargo, desde: A.valores.desde, rebajado: A.valores.rebajado, tope: A.valores.tope };
  let r: Awaited<ReturnType<typeof guardarReglaDrive>>;
  try {
    r = await guardarReglaDrive(a.negocio.id, a.yo.id, v, vista, async (c, regla) => {
      // BP · Una cocina de casa que ENCIENDE DoorDash tiene que haber aceptado la línea de las leyes de comida: lo exige el SERVIDOR, dentro de la transacción
      // de la regla (con su candado), no la pantalla. Sin aceptarla, nada se guarda (la regla nueva se deshace). Con «reparto.drive_sin_cocinas_casa»
      // encendido en su ciudad, la base ni deja insertar la regla (business_drive_rules_antes: drive_cocina_casa).
      const falta = prenderlo && (await faltaLeyes(a.negocio.id, c));
      if (falta && leyes !== true) throw Object.assign(new Error("drive: falta aceptar las leyes de comida"), { hint: "drive_leyes" });
      await auditar(c, a, "drive.regla", antes, { regla, modo: v.modo, cliente: v.cliente, cargo: v.cargo, desde: v.desde, rebajado: v.rebajado, tope: v.tope });
      // La aceptación queda en la auditoría (solo inserción), con la transacción de la regla: las dos o ninguna.
      if (falta) await auditar(c, a, "negocio.leyes_comida", null, { linea: "cumplo las leyes de comida de mi estado", via: "entrega" });
    });
  } catch (e) {
    if ((e as { hint?: string })?.hint === "drive_leyes") return no("Para encender DoorDash, acepta que cumples las leyes de comida de tu estado.", "To turn DoorDash on, accept that you comply with your state’s food laws.");
    throw e;
  }
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}

/* El ejemplo de la fila «kv» de Entrega con lo que hay en pantalla (sin guardar): lo calcula el servidor, nunca el teléfono. Solo lectura. */
export async function driveEjemplo(id: string, v: ValoresDrive): Promise<Res & { ejemplo?: { es: string; en: string } }> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  const L = await limitesDrive(db(), a.negocio.city_id);
  const n = (x: unknown, max: number) => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.min(max, Math.round(x))) : 0);
  const cliente = (["fixed", "free_over", "reduced_over", "full"] as const).includes(v?.cliente) ? v.cliente : "fixed";
  const modo = (["off", "fallback", "always"] as const).includes(v?.modo) ? v.modo : "off";
  const ej = ejemploDrive({ modo, cliente, cargo: n(v?.cargo, 5000), desde: n(v?.desde, 50000), rebajado: n(v?.rebajado, 5000), tope: Math.min(n(v?.tope, 1500), L.topeMax) }, L.clienteMin);
  return { ok: true, ejemplo: ej };
}

/* «Cancelar DoorDash»: solo el dueño (o quien tiene todo el panel): lo que DoorDash cobre por cancelar lo paga el negocio. Cancela SOLO el viaje: el pedido sigue
   y lo lleva el equipo del negocio (al cliente no se le avisa una cancelación que no hubo). Cancelar el pedido es la acción de siempre. */
export async function driveCancelar(id: string, numero: string): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (!(a.kind === "owner" || a.partes.includes("all"))) return no("Cancelar el viaje de DoorDash lo hace el dueño: lo que DoorDash cobre lo paga el negocio.", "Only the owner cancels the DoorDash trip: what DoorDash charges is paid by the business.");
  const r = await cancelarEntregaDriveNegocio({ negocio: a.negocio.id, numero: String(numero ?? ""), userId: a.yo.id, motivo: "El negocio canceló DoorDash desde el panel" });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
