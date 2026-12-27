import "server-only";
import { soloCobros } from "./aviso-dinero";
import { auditar, type Staff } from "./admin";
import { ponerAcceso } from "./acceso-db";
import { cfgSql } from "./config";
import { OPERACION_DELICADA } from "./delicado-equipo";
import { db, tx } from "./db";
import { contar, dineroAlCancelar, dineroAlNegocio, sinDevoluciones, type DevCuenta } from "./devolucion-cancelar";
import { DISPUTA_VIVA } from "./mercado";
import { OPERACION_CERRADA, operacionCerrada } from "./sistema/vidrio";
import { esSuNegocio, esSuPersona } from "./su-persona";
import { AVISOS_VIAJE } from "./viajes";
import { cancelarEntero, candadoViaje, cerrarViaje, devolverEntero } from "./viajes-salidas";

/* 23 dic (Transporte TR-1, regla 12) · Super Admin: el equipo cancela (vuelve todo) o cierra como terminado un viaje, una mudanza o una caja confirmados, y ve los que ya
   pasaron y nadie marcó. La puerta es la del dinero: tx:aprobar, la ciudad de su rol, nunca lo suyo ni lo de su negocio, con motivo (lo lee el cliente) y auditoría en la
   misma transacción. El dinero y los candados son los de siempre (viajes-salidas). Guardián salidasDelViaje. */
type Bi = { es: string; en: string };
export type ResViajeEq = { ok: true; devolucion?: DevCuenta } | { ok: false; msg: Bi };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });

export async function viajeEquipo(s: Staff, x: { numero: string; que: "cancelar" | "cerrar"; motivo: unknown }): Promise<ResViajeEq> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no cancela ni cierra viajes (es el permiso de dinero).", "Your role does not cancel or close trips (it's the money permission).");
  if (x.que !== "cancelar" && x.que !== "cerrar") return no("Esa opción no existe.", "That option does not exist.");
  const mot = String(x.motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 200);
  if (mot.length < 4) return no("Escribe el motivo: el cliente lo ve.", "Write the reason: the customer sees it.");
  const o = /^V-\d{1,12}$/.test(x.numero) ? (await db().query<{ id: string; uid: string; bid: string }>(
    `select o.id::text, o.user_id::text as uid, o.business_id as bid from operations o where o.number = $1 and o.kind = 'trip' and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))`, [x.numero, s.ciudadesRol])).rows[0] : undefined;
  if (!o) return no("Ese viaje no existe o no es de tus ciudades.", "That trip does not exist or is not in your cities.");
  if (await esSuPersona(db(), s.id, o.uid)) return no("Ese viaje es de tu cuenta, o de una que se juntó con la tuya: lo decide otra persona del equipo.", "That trip belongs to your account, or one merged with yours: another team member decides it.");
  if (await esSuNegocio(db(), s.id, o.bid)) return no("Ese viaje es de un negocio tuyo: lo decide otra persona del equipo.", "That trip belongs to a business of yours: another team member decides it.");
  if (await operacionCerrada(s.id, x.numero)) return { ok: false, msg: OPERACION_CERRADA }; // S-99 · un traslado reservado se abre antes con motivo
  const r = await tx(async (c): Promise<ResViajeEq> => {
    await candadoViaje(c, x.numero);
    await ponerAcceso(c, { equipo: s.id });
    const v = (await c.query<{ city: string; status: string; det: string | null; ya: boolean; disputa: boolean }>(
      `select o.city_id as city, o.status, o.status_detail as det, o.scheduled_at <= now() as ya,
              exists (select 1 from payments p join disputes d on d.payment_id = p.id where p.operation_id = o.id and d.status in ${DISPUTA_VIVA}) as disputa
         from operations o where o.id = $1::bigint and o.kind = 'trip' for update of o`, [o.id])).rows[0];
    if (!v || v.status !== "confirmed") return no("Este viaje no está confirmado, o ya cambió. Actualiza la pantalla.", "This trip is not confirmed, or it already changed. Refresh the screen.");
    if (x.que === "cancelar" && v.disputa) return no("El cliente reclamó este cobro con su banco: el dinero se decide en la disputa.", "The customer disputed this charge with their bank: the money is decided in the dispute.");
    if (x.que === "cerrar" && !v.ya) return no("Este viaje todavía no empieza: no se puede marcar como terminado.", "This trip has not started yet: it cannot be marked as finished.");
    const hecho = x.que === "cancelar"
      ? await cancelarEntero(c, { id: o.id, razon: "equipo", motivo: mot, sinMarcar: false, por: "admin", actorId: s.id, nota: { es: `Lo canceló el equipo de To'Latino: ${mot}`, en: `The To'Latino team cancelled it: ${mot}` } })
      : await cerrarViaje(c, { id: o.id, actor: "admin", actorId: s.id, nota: { es: `El equipo de To'Latino lo cerró: ${mot}`, en: `The To'Latino team closed it: ${mot}` } });
    if (!hecho) return no("Este viaje ya cambió. Actualiza la pantalla.", "This trip already changed. Refresh the screen.");
    await auditar(c, { actor: s.id, action: x.que === "cancelar" ? "viajes.cancelar" : "viajes.cerrar", targetKind: "operation", targetId: o.id, city: v.city, before: { viaje: "Confirmado", salió: v.det ? "Sí" : "No" }, after: { viaje: x.que === "cancelar" ? "Cancelado" : "Terminado", número: x.numero }, reason: mot });
    return { ok: true };
  });
  if (!r.ok) return r;
  if (x.que === "cerrar") { await AVISOS_VIAJE.cliente(x.numero, "viaje_equipo_fin", { motivo: mot }); return r; }
  const d = await devolverEntero(o.id, x.numero, "equipo", s.id);
  await AVISOS_VIAJE.cliente(x.numero, "viaje_equipo_cx", { motivo: mot, dinero: dineroAlCancelar(d) });
  await AVISOS_VIAJE.negocio(x.numero, "biz_viaje_equipo_cx", { motivo: mot, dinero: soloCobros(dineroAlNegocio(d)) });
  return { ok: true, devolucion: contar(sinDevoluciones(), d) };
}

/* Los que ya pasaron y siguen abiertos, en las ciudades de quien mira. La caja recogida sale también: no se cierra sola. */
/* S-99 · Uno reservado va sin su número: se busca por el negocio y se abre con motivo. */
export type ViajePasado = { num: string; ref: string; bname: string; dia: string; k: string; paso: string | null; ayuda: boolean };
export async function viajesPasados(s: Staff): Promise<ViajePasado[]> {
  return (await db().query<ViajePasado>(
    `select case when ${OPERACION_DELICADA("o")} then '' else o.number end as num, md5('viaje:' || o.id) as ref, b.name as bname, to_char(o.scheduled_at at time zone c.timezone, 'YYYY-MM-DD') as dia, o.details->>'k' as k, o.status_detail as paso,
            exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved') as ayuda
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
      where o.kind = 'trip' and o.status = 'confirmed' and o.scheduled_at < now() - make_interval(hours => ${cfgSql("viaje_marca_h")}) and o.scheduled_at + make_interval(mins => coalesce(o.duration_min, 60)) < now()
        and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[]))
      order by o.scheduled_at, o.id limit 20`, [s.cities])).rows;
}
