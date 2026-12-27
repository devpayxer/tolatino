"use server";
/* Tu herramienta de Fiestas («Calendario y depósito») desde el panel (4t, fase4-fiestas-transporte §4t y §5): cada toque se
   guarda. Mismo sitio, miembro activo con acceso a «Lo que vendes» (parte cat), datos revisados AQUÍ, una línea en la
   auditoría y los filtros de la categoría recalculados. Una fecha con fiesta confirmada no se libera. */
import { respuestaSegunCobros } from "@/lib/sin-cobros";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { marcarDia, recalcularFiltrosFiesta } from "@/lib/fiestas";
import { cancelarFechaNegocio, responderFecha, terminarFiesta, type PasoFiesta } from "@/lib/fiestas-reservas";
import { accesoPanel } from "@/lib/panel";
import type { DevCuenta, SoltadaVista } from "@/lib/devolucion-cancelar";
import { clienteNoEstaba, contestarTarde, llamarCliente, yaLlegue } from "@/lib/fiestas-dia";
import { esPolitica, type Politica } from "@/lib/fiestas-politica";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
export type FiestaIn = { dep?: number; guests?: number | null; perDay?: number; ahead?: number; zone?: number; politica?: Politica };

export async function fiestaGuardar(negocio: string, p: FiestaIn): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof negocio === "string" ? await accesoPanel(negocio, "cat") : null;
  if (!a) return SIN_ACCESO;
  const n = (v: unknown, lo: number, hi: number) => { const z = Math.round(Number(v)); return Number.isFinite(z) && z >= lo && z <= hi ? z : null; };
  const dep = p?.dep === undefined ? undefined : n(p.dep, 0, 300000), per = p?.perDay === undefined ? undefined : n(p.perDay, 1, 20), ahead = p?.ahead === undefined ? undefined : n(p.ahead, 30, 365);
  const guests = p?.guests === undefined ? undefined : p.guests === null ? null : n(p.guests, 10, 1000), zone = p?.zone === undefined ? undefined : n(p.zone, 0, 150);
  if (dep === null || (dep !== undefined && dep % 5000) || per === null || ahead === null || zone === null || (p?.guests !== undefined && p.guests !== null && guests === null)) return no("Revisa el valor.", "Check the value.");
  if (p?.politica !== undefined && !esPolitica(p.politica)) return no("Elige una de las tres políticas.", "Pick one of the three policies.");
  return tx(async (c) => {
    const k = (await c.query<{ cat: string }>(`select category_id as cat from businesses where id = $1 for update`, [a.negocio.id])).rows[0]?.cat;
    if (k !== "NEG-FIESTA") return no("Esto es para Fiestas.", "This is for party businesses.");
    const antes = (await c.query(`select deposit_cents, guests_max, events_per_day, book_ahead_days, cancel_policy from fiesta_settings where business_id = $1`, [a.negocio.id])).rows[0] ?? null;
    await c.query(
      `insert into fiesta_settings (business_id, deposit_cents, guests_max, events_per_day, book_ahead_days, updated_by, cancel_policy) values ($1, coalesce($2, 0), $3, coalesce($4, 1), coalesce($5, 180), $6, coalesce($8, 'normal'))
       on conflict (business_id) do update set deposit_cents = coalesce($2, fiesta_settings.deposit_cents), guests_max = case when $7 then $3 else fiesta_settings.guests_max end,
         events_per_day = coalesce($4, fiesta_settings.events_per_day), book_ahead_days = coalesce($5, fiesta_settings.book_ahead_days), cancel_policy = coalesce($8, fiesta_settings.cancel_policy), updated_by = $6, updated_at = now()`,
      [a.negocio.id, dep ?? null, guests ?? null, per ?? null, ahead ?? null, a.yo.id, guests !== undefined, p?.politica ?? null]);
    if (zone !== undefined) await c.query(`update businesses set service_radius_mi = nullif($2, 0), updated_at = now() where id = $1`, [a.negocio.id, zone]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'fiesta.herramienta', 'business', $2, $3, $4::jsonb, $5::jsonb)`,
      [a.yo.id, a.negocio.id, a.negocio.city_id, antes ? JSON.stringify(antes) : null, JSON.stringify({ deposito: dep, invitados: guests, eventos_por_dia: per, dias_adelante: ahead, millas: zone, politica: p?.politica })]);
    await recalcularFiltrosFiesta(c, a.negocio.id);
    return { ok: true };
  });
}

/* Marcar o liberar una fecha del calendario. */
export async function fiestaDia(negocio: string, dia: string, ocupada: boolean): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof negocio === "string" ? await accesoPanel(negocio, "cat") : null;
  if (!a) return SIN_ACCESO;
  return tx(async (c) => {
    const k = (await c.query<{ cat: string }>(`select category_id as cat from businesses where id = $1 for update`, [a.negocio.id])).rows[0]?.cat;
    if (k !== "NEG-FIESTA") return no("Esto es para Fiestas.", "This is for party businesses.");
    const r = await marcarDia(c, a.negocio.id, String(dia ?? ""), ocupada === true, a.yo.id);
    if (!r.ok) return no(r.es, r.en);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
      [a.yo.id, ocupada ? "fiesta.fecha.ocupada" : "fiesta.fecha.libre", a.negocio.id, a.negocio.city_id, JSON.stringify({ fecha: dia })]);
    await recalcularFiltrosFiesta(c, a.negocio.id);
    return { ok: true };
  });
}

/* ── La solicitud de fecha (4v): Confirmar · Otra hora · No puedo; «Terminó»; cancelar una fecha confirmada (con motivo).
   Miembro activo con acceso a «Hoy y pedidos» (parte ord). El servidor decide todo y cada paso queda en la línea de tiempo. ── */
// 9v (quinta tanda) · retenida: la pasarela no soltó todavía la retención que se soltaba (cobros › soltarRetencion): el panel no dice «se liberó».
// 26 nov (LAUNCH (2)) · soltada: también la que Stripe ya había cobrado (devolucion-cancelar › vistaSoltada); el panel la dice con notaAlSoltar.
const r2 = (r: { ok: true; soltada?: SoltadaVista } | { ok: false; msg: { es: string; en: string } }): Res & { soltada?: SoltadaVista } => (r.ok ? (r.soltada ? { ok: true, soltada: r.soltada } : { ok: true }) : { ok: false, mensaje: r.msg });
// 9v · El negocio canceló: la acción también dice lo que pasó con cada devolución (hechas · en camino · no salieron), para que el panel no diga «todos reciben su dinero» sin mirar.
const rDev = (r: { ok: true; devolucion?: DevCuenta } | { ok: false; msg: { es: string; en: string } }, a: Parameters<typeof respuestaSegunCobros>[0]): Res & { devolucion?: DevCuenta } => respuestaSegunCobros(a, r.ok ? { ok: true, devolucion: r.devolucion } : { ok: false, mensaje: r.msg }); // S-148
async function entrar(id: unknown) { if (!(await mismoOrigen())) return null; return typeof id === "string" ? accesoPanel(id, "ord") : null; }
export async function fiestaResponder(id: string, numero: string, paso: PasoFiesta, alt?: number): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  if (!["confirmar", "otra", "nopuedo"].includes(paso)) return no("Ese paso no existe.", "That step does not exist.");
  return respuestaSegunCobros(a, r2(await responderFecha(a.negocio.id, String(numero ?? ""), paso, a.yo.id, alt == null ? undefined : Number(alt)))); // S-148
}
export async function fiestaCancelarNeg(id: string, numero: string, motivo: string): Promise<Res & { devolucion?: DevCuenta }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return rDev(await cancelarFechaNegocio(a.negocio.id, String(numero ?? ""), String(motivo ?? ""), a.yo.id, !!(await accesoPanel(id, "pay"))), a);
}
export async function fiestaTerminar(id: string, numero: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await terminarFiesta({ negocio: a.negocio.id }, String(numero ?? ""), a.yo.id)));
}
/* El día de la fiesta (lib/fiestas-dia.ts). El punto del teléfono solo se compara con el lugar: no se guarda. */
export async function fiestaLlegue(id: string, numero: string, punto: { lat: number; lng: number } | null): Promise<Res & { donde?: string }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const r = await yaLlegue(a.negocio.id, String(numero ?? ""), a.yo.id, punto);
  return r.ok ? { ok: true, donde: r.donde } : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}
export async function fiestaContestar(id: string, numero: string, resp: "voy" | "no_voy"): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  if (resp !== "voy" && resp !== "no_voy") return no("Ese paso no existe.", "That step does not exist.");
  return respuestaSegunCobros(a, r2(await contestarTarde(a.negocio.id, String(numero ?? ""), a.yo.id, resp)));
}
export async function fiestaLlamar(id: string, numero: string): Promise<Res & { tel?: string }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const r = await llamarCliente(a.negocio.id, String(numero ?? ""), a.yo.id);
  return r.ok ? { ok: true, tel: r.tel } : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}
export async function fiestaNoEstaba(id: string, numero: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await clienteNoEstaba(a.negocio.id, String(numero ?? ""), a.yo.id)));
}
