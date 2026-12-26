"use server";
/* «Esta noche» desde el panel (4na · fase4-noche.md §4na y §5): cada toque se guarda. Mismo sitio, miembro activo con acceso a
   «Lo que vendes» (parte cat), datos revisados AQUÍ y en lib/noche.ts, su fila en night_posts (lo hace guardarNoche en la misma
   transacción), una línea en la auditoría y la tarjeta y los filtros de Buscar recalculados. La fila también se cambia desde Hoy
   (la puerta): con acceso a «Hoy y pedidos» (parte ord) basta. */
import { respuestaSegunCobros } from "@/lib/sin-cobros";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import type { PoolClient } from "pg";
import { guardarNoche, guardarPrograma, herramientaNoche, quitarPrograma, recalcularFiltrosNoche, repetirSemana } from "@/lib/noche";
import { aclararNoche, avisarCoverSube, cancelarNocheNegocio, deshacerEntrada, marcarNoche, proponerEntrada, responderMesa, type CobroMesa, type MarcaMesa, type PasoMesa } from "@/lib/noche-reservas";
import type { NocheIn, ProgramaIn } from "@/lib/noche-comun";
import { accesoPanel } from "@/lib/panel";
import { dadoDeBaja, noDesdeFuera } from "@/lib/puerta-aparatos";
import type { DevCuenta, SoltadaVista } from "@/lib/devolucion-cancelar";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");

/* S-147 · Toda acción de Noche que toque a un cliente o dinero (también el cover, la edad, la fila y el programa, que el cliente ve antes de ir) empieza por aquí. */
async function cerradaAqui(a: NonNullable<Awaited<ReturnType<typeof accesoPanel>>>): Promise<(Res & { ok: false }) | null> { const f = await noDesdeFuera(a.negocio.id, a.yo.id, true); return f && { ok: false, mensaje: f.msg }; }
async function guardar(a: NonNullable<Awaited<ReturnType<typeof accesoPanel>>>, p: NocheIn, accion: string): Promise<Res> {
  return tx(async (c) => {
    const k = (await c.query<{ cat: string }>(`select category_id as cat from businesses where id = $1 for update`, [a.negocio.id])).rows[0]?.cat;
    if (k !== "NEG-NOCHE") return no("Esto es para Vida Nocturna.", "This is for nightlife businesses.");
    const r = await guardarNoche(c, a.negocio.id, p ?? {}, a.yo.id);
    if (!r.ok) return no(r.es, r.en);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb)`,
      [a.yo.id, accion, a.negocio.id, a.negocio.city_id, JSON.stringify(p ?? {})]);
    await recalcularFiltrosNoche(c, a.negocio.id);
    return { ok: true };
  });
}
export async function nocheGuardar(negocio: string, p: NocheIn): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof negocio === "string" ? await accesoPanel(negocio, "cat") : null;
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  // Si sube el cover de una noche con listas o mesas vivas (o lo de «después de»), les llega un aviso (lo que ya mandaron no cambia; 4nc, No-1).
  const antes = p?.cover !== undefined || p?.after !== undefined || p?.byDow !== undefined || p?.igual ? await herramientaNoche(a.negocio.id) : null;
  const r = await guardar(a, p, "noche.herramienta");
  if (r.ok && antes) await avisarCoverSube(a.negocio.id, antes).catch((e) => console.error("[noche] aviso del cover", a.negocio.id, e instanceof Error ? e.message : e));
  return r;
}
/* Atajo de Hoy: solo la fila (basta «Hoy y pedidos» o «Lo que vendes»). */
export async function nocheFila(negocio: string, min: number): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof negocio === "string" ? (await accesoPanel(negocio, "ord")) ?? (await accesoPanel(negocio, "cat")) : null;
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  return guardar(a, { fila: Number(min) }, "noche.fila");
}

/* ── La semana (quién toca cada noche): el mismo acceso que «Esta noche», con su línea en la auditoría en la misma transacción. ── */
type Hecho = { ok: true; copiadas?: number } | { ok: false; es: string; en: string };
async function hacer(negocio: string, accion: string, after: Record<string, unknown>, paso: (c: PoolClient, id: string, actor: string) => Promise<Hecho>): Promise<Res & { copiadas?: number }> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof negocio === "string" ? await accesoPanel(negocio, "cat") : null;
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  return tx(async (c) => {
    const k = (await c.query<{ cat: string }>(`select category_id as cat from businesses where id = $1 for update`, [a.negocio.id])).rows[0]?.cat;
    if (k !== "NEG-NOCHE") return no("Esto es para Vida Nocturna.", "This is for nightlife businesses.");
    const r = await paso(c, a.negocio.id, a.yo.id);
    if (!r.ok) return no(r.es, r.en);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb)`,
      [a.yo.id, accion, a.negocio.id, a.negocio.city_id, JSON.stringify(r.copiadas === undefined ? after : { copiadas: r.copiadas })]);
    return r.copiadas === undefined ? { ok: true } : { ok: true, copiadas: r.copiadas };
  });
}
export async function nocheProgramar(negocio: string, p: ProgramaIn): Promise<Res> {
  return hacer(negocio, "noche.programa", { ...(p ?? {}) }, (c, id, actor) => guardarPrograma(c, id, p, actor));
}
export async function nocheProgramaQuitar(negocio: string, programa: string): Promise<Res> {
  return hacer(negocio, "noche.programa_quitar", { programa: String(programa) }, (c, id) => quitarPrograma(c, id, String(programa)));
}
export async function nocheRepetirSemana(negocio: string): Promise<Res & { copiadas?: number }> {
  return hacer(negocio, "noche.programa_repetir", {}, (c, id, actor) => repetirSemana(c, id, actor));
}

/* ── Mesas y lista (4nc): Confirmar · Otra hora · No hay mesa; la puerta (entraron, llegaron, no llegaron, sin identificación); el local
   cancela con motivo (devolución completa). Miembro activo con acceso a «Hoy y pedidos» (parte ord). El servidor decide todo. ── */
// 9v (quinta tanda) · retenida: la pasarela no soltó todavía la retención que se soltaba (cobros › soltarRetencion): el panel no dice «se liberó».
// 26 nov (LAUNCH (2)) · soltada: también la que Stripe ya había cobrado (devolucion-cancelar › vistaSoltada); el panel la dice con notaAlSoltar.
const r2 = (r: { ok: true; soltada?: SoltadaVista } | { ok: false; msg: { es: string; en: string } }): Res & { soltada?: SoltadaVista } => (r.ok ? (r.soltada ? { ok: true, soltada: r.soltada } : { ok: true }) : { ok: false, mensaje: r.msg });
// 9v · El negocio canceló: la acción también dice lo que pasó con cada devolución (hechas · en camino · no salieron), para que el panel no diga «todos reciben su dinero» sin mirar.
const rDev = (r: { ok: true; devolucion?: DevCuenta } | { ok: false; msg: { es: string; en: string } }, a: Parameters<typeof respuestaSegunCobros>[0]): Res & { devolucion?: DevCuenta } => respuestaSegunCobros(a, r.ok ? { ok: true, devolucion: r.devolucion } : { ok: false, mensaje: r.msg }); // S-148
async function entrar(id: unknown) { if (!(await mismoOrigen())) return null; return typeof id === "string" ? accesoPanel(id, "ord") : null; }
export async function nocheResponder(id: string, numero: string, paso: PasoMesa, alt?: number): Promise<Res & { cobro?: CobroMesa }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  if (!["confirmar", "otra", "nohay"].includes(paso)) return no("Ese paso no existe.", "That step does not exist.");
  const r = await responderMesa(a.negocio.id, String(numero ?? ""), paso, a.yo.id, alt == null ? undefined : Number(alt));
  return respuestaSegunCobros(a, r.ok && r.cobro ? { ...r2(r), cobro: r.cobro } : r2(r)); // D4 · lo que pasó de verdad con el depósito
}
export async function nocheMarcar(id: string, numero: string, que: MarcaMesa | "entraron", n?: number): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const baja = await dadoDeBaja(a.negocio.id, a.yo.id); if (baja) return respuestaSegunCobros(a, r2(baja)); // S-147
  if (!["llegaron", "nollegaron", "noid", "entraron"].includes(que)) return no("Ese paso no existe.", "That step does not exist.");
  return respuestaSegunCobros(a, r2(await marcarNoche(a.negocio.id, String(numero ?? ""), que, a.yo.id, n == null ? undefined : Number(n))));
}
/* S-70 · Marcar la entrada antes de su momento se le pregunta al cliente; lo marcado se deshace mientras la noche sigue abierta. */
export async function nocheAdelantar(id: string, numero: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const baja = await dadoDeBaja(a.negocio.id, a.yo.id); if (baja) return respuestaSegunCobros(a, r2(baja)); // S-147
  return respuestaSegunCobros(a, r2(await proponerEntrada(a.negocio.id, String(numero ?? ""), a.yo.id)));
}
export async function nocheDeshacer(id: string, numero: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const baja = await dadoDeBaja(a.negocio.id, a.yo.id); if (baja) return respuestaSegunCobros(a, r2(baja)); // S-147
  return respuestaSegunCobros(a, r2(await deshacerEntrada(a.negocio.id, String(numero ?? ""), a.yo.id)));
}
export async function nocheCancelarNeg(id: string, numero: string, motivo: string): Promise<Res & { devolucion?: DevCuenta }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  return rDev(await cancelarNocheNegocio(a.negocio.id, String(numero ?? ""), String(motivo ?? ""), a.yo.id, !!(await accesoPanel(id, "pay"))), a);
}
/* «¿Llegaron?»: la mesa con depósito que quedó sin marcar al cerrar la noche. */
export async function nocheAclarar(id: string, numero: string, fue: boolean): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const baja = await dadoDeBaja(a.negocio.id, a.yo.id); if (baja) return respuestaSegunCobros(a, r2(baja)); // S-147
  return respuestaSegunCobros(a, r2(await aclararNoche({ negocio: a.negocio.id }, String(numero ?? ""), fue, a.yo.id)));
}
