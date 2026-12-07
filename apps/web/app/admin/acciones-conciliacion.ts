"use server";
/* 9k · Planes › Ingresos · Conciliación y alertas del dinero: «Me hago cargo», «Resuelta», «Reabrir» y «Conciliar otra vez» de un día; en las alertas,
   además, «Resolver a mano» (una devolución o una reversión atascada que se hizo fuera de Stripe; 9t7: también la devolución de lo que sobró, y siempre
   después de que el servidor le pregunte a Stripe). Permiso tx:aprobar, solo tus ciudades, con nota y en la
   auditoría (lib/conciliacion.ts, lib/dinero-alertas.ts). El servidor decide todo: aquí no entra ningún monto (9t6: tampoco «sí se cobró»: lo que se
   elige en una gateway_review lo comprueba el servidor contra la pasarela). */
import { staff } from "@/lib/admin";
import type { ResAdm } from "./acciones-colas";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";

export async function conciliacionNota(llave: string, accion: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.") };
  if (!["me_hago_cargo", "resuelta", "reabierta"].includes(String(accion)) || !/^[a-z_]+:[a-z_]+:[A-Za-z0-9_.:-]{1,200}$/.test(String(llave ?? ""))) return { ok: false, mensaje: E2("Esa diferencia no existe.", "That difference does not exist.") };
  const r = await (await import("@/lib/conciliacion")).notaDiferencia(s, String(llave), accion as "me_hago_cargo" | "resuelta" | "reabierta", String(nota ?? ""), E2); // (P2) el mensaje de lo de su negocio, en su idioma
  return r.ok ? { ok: true, mensaje: accion === "me_hago_cargo" ? E2("Es tuya. Quedó en la auditoría.", "It's yours. It's in the audit log.") : accion === "resuelta" ? E2("Resuelta. Quedó en la auditoría.", "Resolved. It's in the audit log.") : E2("Otra vez sin dueño.", "No owner again.") } : { ok: false, mensaje: r.msg };
}

export async function conciliarOtraVez(dia: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.") };
  const d = String(dia ?? "");
  // Los días de la conciliación son días UTC (los de Stripe): solo uno que ya terminó, según la base.
  const { db } = await import("@/lib/db");
  const hoyUtc = (await db().query<{ d: string }>(`select to_char((now() at time zone 'UTC')::date, 'YYYY-MM-DD') as d`)).rows[0]!.d;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d >= hoyUtc) return { ok: false, mensaje: E2("Elige un día que ya terminó.", "Pick a day that has already ended.") };
  if (String(motivo ?? "").trim().length < 4) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  // 20 nov · La auditoría entra con la corrida, en su transacción (alGuardar): antes se escribía aparte, después. Guardián auditoriaDelAdminConElCambio.
  const { auditar } = await import("@/lib/admin");
  const r = await (await import("@/lib/conciliacion")).conciliarDia(d, { por: "equipo", staffId: s.id },
    (c, g) => auditar(c, { actor: s.id, action: "conciliacion.correr", targetKind: "recon_day", targetId: d, after: { dia: d, resultado: g.estado === "cuadra" ? "cuadra" : g.estado === "fallo" ? "falló" : `${g.diferencias} diferencias`, ...(g.corrida ? { corrida: g.corrida } : {}) }, reason: String(motivo).trim().slice(0, 300) }));
  return { ok: true, mensaje: r.estado === "cuadra" ? E2(`El ${d} cuadra.`, `${d} balances.`) : r.estado === "fallo" ? E2("La conciliación falló: Stripe no respondió. Prueba en un momento.", "The reconciliation failed: Stripe did not respond. Try again in a moment.") : E2(`El ${d} tiene ${r.diferencias} diferencia${r.diferencias === 1 ? "" : "s"} (${r.sinDueno} sin dueño).`, `${d} has ${r.diferencias} difference${r.diferencias === 1 ? "" : "s"} (${r.sinDueno} without an owner).`) };
}

/* 9t5 · «Preguntar a Stripe ahora» en una alerta «sin respuesta» (cobro de Pro, cobro con tarjeta guardada, transferencia al organizador): la misma función
   del barrido; la persona solo pide la consulta (con su nota en la auditoría), nunca dice «sí se cobró». Mismo permiso que las demás acciones del dinero. */
export async function alertaPreguntar(id: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.") };
  const r = await (await import("@/lib/dinero-alertas")).preguntarPorAlerta(s, String(id ?? ""), String(nota ?? ""), E2);
  return r.ok ? { ok: true, mensaje: r.msg } : { ok: false, mensaje: r.msg };
}

/* 9t6 · «Elegir cuál vale» en una alerta gateway_review: la persona elige (un id de Stripe o «ninguno») con su nota; el servidor vuelve a preguntar a la
   pasarela, comprueba que el elegido está entre lo hallado y que el monto cuadra, decide una sola vez y devuelve lo que sobra (lib/revision-pasarela.ts).
   Mismo permiso que las demás acciones del dinero. */
export async function alertaDecidir(id: string, eleccion: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b); // 30 nov (0258) · el texto de «su propia persona», en su idioma
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.") };
  const r = await (await import("@/lib/revision-pasarela")).decidirRevision(s, String(id ?? ""), String(eleccion ?? ""), String(nota ?? ""), E2);
  return r.ok ? { ok: true, mensaje: r.msg } : { ok: false, mensaje: r.msg };
}

export async function alertaNota(id: string, accion: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b); // 30 nov (0260) · el mensaje de lo de su negocio, en su idioma
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.") };
  if (!["me_hago_cargo", "resuelta", "reabierta", "resuelta_a_mano"].includes(String(accion))) return { ok: false, mensaje: E2("Esa acción no existe.", "That action does not exist.") };
  const r = await (await import("@/lib/dinero-alertas")).notaAlerta(s, String(id ?? ""), accion as "me_hago_cargo" | "resuelta" | "reabierta" | "resuelta_a_mano", String(nota ?? ""), E2);
  // 9t7 · «Resolver a mano» le pregunta antes a Stripe: si dice que salió, se cerró como hecha (el servidor lo dice en msg) y no se marcó a mano.
  return r.ok ? { ok: true, mensaje: r.msg ?? (accion === "resuelta_a_mano" ? E2("Resuelta fuera de Stripe: ya no se reintenta. Quedó en la auditoría.", "Resolved outside Stripe: it will not be retried. It's in the audit log.") : E2("Listo. Quedó en la auditoría.", "Done. It's in the audit log.")) } : { ok: false, mensaje: r.msg };
}
