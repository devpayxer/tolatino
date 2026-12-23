"use server";
/* 5f–5g · Super Admin › Gamification (Rangos, Puntos, Monedas, Cupones, Tabla) y Usuarios 360° › Comunidad › Puntos y Monedas. Cada acción: permiso de la matriz (gam: editar; Cerrar el mes,
   solo Admin; ajustar puntos: usr editar, con tope por rol) y ciudad de quien actúa → cambio con las funciones de la base → auditoría con
   motivo, en una transacción; después, el aviso a la persona. Nada se borra: los libros de puntos y de monedas solo reciben asientos.
   5g: el costo de un cupón (80–1,000 monedas) lo fija solo el equipo, aquí; aprobar, rechazar, pausar y activar avisan al negocio. */
import { cambiarConfig } from "@/lib/config";
import { revalidatePath } from "next/cache";
import { auditar, staff } from "@/lib/admin";
import { avisar, avisarMuchos, avisarNegocio } from "@/lib/avisos";
import { db, tx } from "@/lib/db";
import { olvidarRangos, recalcularRango, rangos } from "@/lib/puntos";
import { cerrarMes, excluir } from "@/lib/tabla";
import type { ResAdm } from "./acciones-colas";
import { COSTO_MAX, COSTO_MIN } from "@/lib/monedas-comun";
import { COND_DIAS, COND_EDITABLE, COND_N_MAX, MIN_PUNTOS_MAX, reqDeCond, type CondRango } from "@/lib/puntos-comun";
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { enteroDe, leerEntero, primerMal } from "@/lib/numero-escrito";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const motivoOk = (m: unknown) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 500) : "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/* Tope de un ajuste de puntos por rol (§4 5f «tope por rol»; prototipo ptsAdj): Admin hasta 5,000; quien edita Usuarios, hasta 500. */
const TOPE_AJUSTE: Record<string, number> = { admin: 5000 };
const topeAjuste = (rol: string) => TOPE_AJUSTE[rol] ?? 500;
const listo = () => { revalidatePath("/admin/gamificacion"); revalidatePath("/admin/usuarios"); revalidatePath("/comunidad"); revalidatePath("/comunidad/monedas"); };
async function quien(accion: "editar" | "aprobar" = "editar") { const s = await staff(); return s && s.puede("gam", accion) ? s : null; }
const enSusCiudades = (s: { cities: string[] }, ciudad: string | null) => !s.cities.length || (!!ciudad && s.cities.includes(ciudad));
/* 30 nov (0258 · LAUNCH 9b «Fusión 0256: lo que queda», (1)) · Nadie del equipo ajusta los puntos, las monedas o el rango de su propia persona, ni la
   excluye o incluye en la Tabla: su cuenta, sus fusionadas en cadena y la cuenta en que terminó (lib/su-persona.ts; antes, solo la misma cuenta y la
   Tabla sin regla). Cada acción lo dice antes de tocar nada, en el idioma de quien usa el Super Admin (cookie tl_lang); la base lo vuelve a exigir
   (pts_ajustar, mon_ajustar, pts_piso, tabla_excluir). Guardián equipoNoActuaSobreSuPersona. */

/* Rangos · renombrar ES/EN (la Comunidad lo muestra al instante). */
export async function gamRenombrar(nivel: number, nombreEs: string, nombreEn: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(); if (!s) return no(E2("Tu rol no edita rangos.", "Your role does not edit ranks."));
  const m = motivoOk(motivo), a = String(nombreEs ?? "").replace(/\s+/g, " ").trim().slice(0, 30), b = String(nombreEn ?? "").replace(/\s+/g, " ").trim().slice(0, 30) || a;
  if (!Number.isInteger(nivel) || nivel < 1 || nivel > 10) return no(E2("Ese rango no existe.", "That rank does not exist."));
  if (!a) return no(E2("Escribe el nombre en español.", "Write the name in Spanish."));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    const antes = (await c.query<{ name: { es: string; en: string } }>(`select name from ranks where level = $1 for update`, [nivel])).rows[0];
    if (!antes) return E2("Ese rango no existe.", "That rank does not exist.");
    if (antes.name.es === a && antes.name.en === b) return E2("Ese ya es su nombre.", "That is already its name.");
    await c.query(`update ranks set name = $2, updated_by = $3, updated_at = now() where level = $1`, [nivel, JSON.stringify({ es: a, en: b }), s.id]);
    await auditar(c, { actor: s.id, action: "gam.rango.renombrar", targetKind: "rank", targetId: String(nivel), before: antes.name, after: { es: a, en: b }, reason: m });
    return null;
  });
  if (r) return no(r);
  olvidarRangos(); listo();
  return { ok: true, mensaje: E2("Listo. La Comunidad ya lo muestra.", "Done. Community now shows it.") };
}

/* 9n-7 · Rangos · lo que pide un rango (LAUNCH «5f · Condiciones de los rangos editables»): los puntos mínimos y el número de su condición
   (y los días de historial limpio de Comandante), con motivo y auditoría antes → después. El texto «Para subir» se reescribe con el número
   nuevo (reqDeCond). Los puntos mínimos quedan entre los del rango de abajo y los del de arriba (el orden de los rangos no se rompe). Cuenta
   desde ahora: el rango solo sube, así que quien ya lo tiene lo conserva. Recluta (1), Coronel (9) y General (10) no se editan aquí. */
export async function gamCondicion(nivel: number, puntos: string, n: string, dias: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(); if (!s) return no(E2("Tu rol no edita rangos.", "Your role does not edit ranks."));
  const m = motivoOk(motivo), p = enteroDe(puntos, 0), k = enteroDe(n, 0), d = enteroDe(dias, 0), mal = primerMal([puntos, leerEntero], [n, leerEntero], [dias, leerEntero]);
  if (mal) return no(E2(mal.es, mal.en));
  if (!Number.isInteger(nivel) || nivel < 2 || nivel > 8) return no(E2("Lo que pide ese rango no se cambia aquí.", "What that rank requires is not changed here."));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (!Number.isInteger(p) || p < 1 || p > MIN_PUNTOS_MAX) return no(E2(`Los puntos mínimos: de 1 a ${MIN_PUNTOS_MAX.toLocaleString("en-US")}.`, `The minimum points: from 1 to ${MIN_PUNTOS_MAX.toLocaleString("en-US")}.`));
  if (!Number.isInteger(k) || k < 1 || k > COND_N_MAX) return no(E2(`El número de la condición: de 1 a ${COND_N_MAX.toLocaleString("en-US")}.`, `The condition number: from 1 to ${COND_N_MAX.toLocaleString("en-US")}.`));
  const r = await tx(async (c) => {
    const R = (await c.query<{ level: number; min: number | null; cond: CondRango; req: { es: string; en: string } }>(
      `select level, min_points as min, cond, requirement as req from ranks where level between $1 - 1 and $1 + 1 order by level for update`, [nivel])).rows;
    const antes = R.find((x) => x.level === nivel), abajo = R.find((x) => x.level === nivel - 1), arriba = R.find((x) => x.level === nivel + 1);
    if (!antes) return E2("Ese rango no existe.", "That rank does not exist.");
    if (!(COND_EDITABLE as readonly string[]).includes(antes.cond?.tipo ?? "")) return E2("Lo que pide ese rango no se cambia aquí.", "What that rank requires is not changed here.");
    if (abajo?.min != null && p <= abajo.min) return E2(`Tiene que pedir más puntos que el rango de abajo (${abajo.min.toLocaleString("en-US")}).`, `It has to ask for more points than the rank below (${abajo.min.toLocaleString("en-US")}).`);
    if (arriba?.min != null && p >= arriba.min) return E2(`Tiene que pedir menos puntos que el rango de arriba (${arriba.min.toLocaleString("en-US")}).`, `It has to ask for fewer points than the rank above (${arriba.min.toLocaleString("en-US")}).`);
    const limpio = antes.cond.tipo === "limpio_votos";
    if (limpio && (!Number.isInteger(d) || d < COND_DIAS[0] || d > COND_DIAS[1])) return E2(`Los días de historial limpio: de ${COND_DIAS[0]} a ${COND_DIAS[1]}.`, `The clean-history days: from ${COND_DIAS[0]} to ${COND_DIAS[1]}.`);
    const cond: CondRango = limpio ? { tipo: antes.cond.tipo, n: k, dias: d } : { tipo: antes.cond.tipo, n: k };
    if (antes.min === p && antes.cond.n === k && (!limpio || antes.cond.dias === d)) return E2("No cambió nada.", "Nothing changed.");
    const req = reqDeCond(cond)!;
    await c.query(`update ranks set min_points = $2, cond = $3::jsonb, requirement = $4::jsonb, updated_by = $5, updated_at = now() where level = $1`, [nivel, p, JSON.stringify(cond), JSON.stringify(req), s.id]);
    await auditar(c, { actor: s.id, action: "gam.rango.condicion", targetKind: "rank", targetId: String(nivel), before: { puntos: antes.min, cond: antes.cond, pide: antes.req }, after: { puntos: p, cond, pide: req }, reason: m });
    return null;
  });
  if (r) return no(r);
  olvidarRangos(); listo();
  return { ok: true, mensaje: E2("Listo. Cuenta desde ahora; quien ya tiene el rango lo conserva.", "Done. It counts from now on; anyone who already has the rank keeps it.") };
}

/* Puntos · el valor de una regla (0–100) o apagarla. */
export async function gamRegla(key: string, puntos: string, on: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(); if (!s) return no(E2("Tu rol no edita puntos.", "Your role does not edit points."));
  const m = motivoOk(motivo), v = enteroDe(puntos, 0), mal = primerMal([puntos, leerEntero]);
  if (mal) return no(E2(mal.es, mal.en));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (!Number.isInteger(v) || v < 0 || v > 100) return no(E2("Un valor de 0 a 100.", "A value from 0 to 100."));
  const r = await tx(async (c) => {
    const antes = (await c.query<{ points: number; enabled: boolean }>(`select points, enabled from points_rules where key = $1 for update`, [String(key)])).rows[0];
    if (!antes) return E2("Esa regla no existe.", "That rule does not exist.");
    if (antes.points === v && antes.enabled === !!on) return E2("No cambió nada.", "Nothing changed.");
    await c.query(`update points_rules set points = $2, enabled = $3, updated_by = $4, updated_at = now() where key = $1`, [key, v, !!on, s.id]);
    await auditar(c, { actor: s.id, action: "gam.puntos.regla", targetKind: "points_rule", targetId: key, before: { puntos: antes.points, encendida: antes.enabled }, after: { puntos: v, encendida: !!on }, reason: m });
    return null;
  });
  if (r) return no(r);
  listo();
  return { ok: true, mensaje: E2("Listo. Cuenta desde ahora; lo ya ganado no cambia.", "Done. It counts from now on; what was already earned does not change.") };
}

/* Puntos · el tope del día (50 · 100 · 150 · 200). */
export async function gamTope(v: number, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(); if (!s) return no(E2("Tu rol no edita puntos.", "Your role does not edit points."));
  const m = motivoOk(motivo);
  if (![50, 100, 150, 200].includes(Number(v))) return no(E2("Elige 50, 100, 150 o 200.", "Pick 50, 100, 150 or 200."));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  // 5i · Valor de Configuración: lo escribe cambiarConfig (límites del catálogo y auditoría antes → después).
  const r = await cambiarConfig(s.id, "pts_tope_dia", Number(v), m);
  if (!r.ok) return no(r.en ? E2(r.msg, r.en) : r.msg);
  listo();
  return { ok: true, mensaje: E2("Listo. El tope nuevo cuenta desde ahora.", "Done. The new cap counts from now on.") };
}

/* Tabla del Barrio · excluir (o volver a incluir) con motivo; la persona recibe el aviso. */
export async function gamExcluir(ciudad: string, mes: string, uid: string, fuera: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(); if (!s) return no(E2("Tu rol no edita la Tabla.", "Your role does not edit the Leaderboard."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (!UUID.test(String(uid)) || !/^\d{4}-\d\d-01$/.test(String(mes))) return no(E2("Esa persona no está en la tabla.", "That person is not on the leaderboard."));
  if (!enSusCiudades(s, ciudad)) return no(E2("Esa ciudad no es tuya.", "That city is not yours."));
  if (await esSuPersona(db(), s.id, uid)) return no(E2("Nadie se excluye ni se vuelve a incluir en la Tabla (ni a una cuenta que se juntó con la suya).", "Nobody excludes or re-includes themselves in the Table (or an account merged with theirs)."));
  const r = await excluir(s.id, ciudad, mes, uid, !!fuera, m);
  if (!r.ok) return no(r.mensaje);
  listo();
  return { ok: true, mensaje: fuera ? E2("Excluido de la tabla de ese mes. Le avisamos el motivo.", "Excluded from that month's table. We tell them the reason.") : E2("Vuelve a la tabla.", "Back on the table.") };
}

/* Tabla del Barrio · «Cerrar el mes» (solo Admin): los 4 pasos; no se deshace. */
export async function gamCerrarMes(ciudad: string, mes: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(); if (!s || s.role !== "admin") return no(E2("Solo un Admin cierra el mes.", "Only an Admin closes the month."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (!enSusCiudades(s, ciudad)) return no(E2("Esa ciudad no es tuya.", "That city is not yours."));
  const r = await cerrarMes(ciudad, String(mes), s.id, m);
  if (!r.ok) return no(r.mensaje);
  listo();
  return { ok: true, mensaje: E2(`Mes cerrado. Avisamos a ${r.top.length === 1 ? "la persona" : `los ${r.top.length}`} del podio.`, `Month closed. We notified ${r.top.length === 1 ? "the person" : `the ${r.top.length}`} on the podium.`) };
}

/* Usuarios 360° › Comunidad › Puntos · ajustar ± con motivo y tope por rol. La persona ve el ajuste y el motivo. */
/* Seguridad · S-65 */
const YA_AJUSTE = (E2: (a: string, b: string) => string) => E2("Ese ajuste ya quedó hecho hace un momento. Si de verdad es otro, escribe un motivo distinto.", "That adjustment was already made a moment ago. If it really is another one, write a different reason.");
export async function usrAjustarPuntos(uid: string, signo: string | null, cantidad: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff(); if (!s || !s.puede("usr", "editar")) return no(E2("Tu rol no ajusta puntos.", "Your role does not adjust points."));
  const m = motivoOk(motivo), n = enteroDe(cantidad, 0), tope = topeAjuste(s.role), mal = primerMal([cantidad, leerEntero]);
  if (mal) return no(E2(mal.es, mal.en));
  if (!UUID.test(String(uid))) return no(E2("Esa persona no existe.", "That person does not exist."));
  if (signo !== "c" && signo !== "d") return no(E2("Elige sumar o restar.", "Pick add or subtract."));
  if (!Number.isInteger(n) || n < 1) return no(E2("Escribe la cantidad.", "Write the amount."));
  if (n > tope) return no(E2(`Tu rol ajusta hasta ${tope.toLocaleString("en-US")} puntos de una vez.`, `Your role adjusts up to ${tope.toLocaleString("en-US")} points at a time.`));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const PROPIOS = E2("Nadie ajusta sus propios puntos (ni los de una cuenta que se juntó con la suya).", "Nobody adjusts their own points (or those of an account merged with theirs).");
  const d = signo === "d" ? -n : n;
  const r = await tx(async (c) => {
    if (await esSuPersona(c, s.id, uid)) return PROPIOS;
    const u = (await c.query<{ ciudad: string | null; antes: number }>(`select u.home_city_id as ciudad, coalesce(cp.points_total, 0) as antes from users u left join community_profiles cp on cp.user_id = u.id where u.id = $1`, [uid])).rows[0];
    if (!u) return E2("Esa persona no existe.", "That person does not exist.");
    if (!enSusCiudades(s, u.ciudad)) return E2("Esa persona no es de tus ciudades.", "That person is not in your cities.");
    await c.query(`select pg_advisory_xact_lock(hashtextextended('pts:' || $1::uuid::text, 0))`, [uid]);
    if ((await c.query(`select 1 from points_entries e join users u on u.id = e.user_id where e.user_id = $1::uuid and e.delta = $2 and e.by_staff is not null and e.reason = left($3, 500) and e.created_at > now() - interval '10 minutes' limit 1`, [uid, d, m])).rowCount) return YA_AJUSTE(E2);
    await c.query(`select pts_ajustar($1::uuid, $2, $3::uuid, $4)`, [uid, d, s.id, m]);
    await auditar(c, { actor: s.id, action: "gam.puntos.ajustar", targetKind: "user", targetId: uid, city: u.ciudad, before: { puntos: u.antes }, after: { puntos: u.antes + d }, reason: m });
    return null;
  }).catch((e: Error) => (/negativo/.test(String(e?.message)) ? E2("El ajuste deja los puntos en negativo.", "The adjustment leaves the points negative.") : /ciudad/.test(String(e?.message)) ? E2("La persona no tiene ciudad.", "The person has no city.") : /propios puntos/.test(String(e?.message)) ? PROPIOS : E2("No se pudo ajustar.", "It could not be adjusted.")));
  if (r) return no(r);
  await avisar(uid, "gam_ajuste", { delta: d > 0 ? `+${d}` : `−${-d}`, motivo: m.slice(0, 160) }, { href: "/comunidad/rango", ref: ["gam_ajuste", `${uid}:${Date.now()}`], sinSms: true });
  await recalcularRango(uid).catch(() => undefined);
  listo();
  return { ok: true, mensaje: E2("Aplicado. La persona ve el ajuste y el motivo.", "Applied. The person sees the adjustment and the reason.") };
}

/* Usuarios 360° › Comunidad › Puntos · el piso del rango (solo Admin): Coronel (9) por invitación, o bajar por fraude. Con motivo y aviso. */
export async function usrPisoRango(uid: string, nivel: string | null, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff(); if (!s || s.role !== "admin") return no(E2("Solo un Admin cambia un rango.", "Only an Admin changes a rank."));
  const m = motivoOk(motivo), n = Number(nivel);
  if (!UUID.test(String(uid))) return no(E2("Esa persona no existe.", "That person does not exist."));
  if (!Number.isInteger(n) || n < 1 || n > 9) return no(E2("Elige un rango del 1 al 9 (General es una plaza de la Tabla).", "Pick a rank from 1 to 9 (General is a Leaderboard spot)."));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const PROPIO = E2("Nadie cambia su propio rango (ni el de una cuenta que se juntó con la suya).", "Nobody changes their own rank (or that of an account merged with theirs).");
  const r = await tx(async (c) => {
    if (await esSuPersona(c, s.id, uid)) return PROPIO;
    const u = (await c.query<{ ciudad: string | null; antes: number; piso: number }>(`select u.home_city_id as ciudad, coalesce(cp.rank_level, 1) as antes, coalesce(cp.rank_floor, 1) as piso from users u left join community_profiles cp on cp.user_id = u.id where u.id = $1`, [uid])).rows[0];
    if (!u) return E2("Esa persona no existe.", "That person does not exist.");
    if (!enSusCiudades(s, u.ciudad)) return E2("Esa persona no es de tus ciudades.", "That person is not in your cities.");
    const ahora = (await c.query<{ n: number }>(`select pts_piso($1::uuid, $2::smallint, $3::uuid, $4) as n`, [uid, n, s.id, m])).rows[0]!.n;
    await auditar(c, { actor: s.id, action: "gam.rango.piso", targetKind: "user", targetId: uid, city: u.ciudad, before: { rango: u.antes, piso: u.piso }, after: { rango: ahora, piso: n }, reason: m });
    return ahora;
  }).catch((e: Error) => (/propio rango/.test(String(e?.message)) ? PROPIO : E2("No se pudo cambiar el rango.", "The rank could not be changed.")));
  if (typeof r === "string") return no(r);
  const R = (await rangos()).find((x) => x.n === r);
  await avisarMuchos([uid], "gam_rango_equipo", { es: { rango: R?.name.es ?? String(r), motivo: m.slice(0, 160) }, en: { rango: R?.name.en ?? String(r), motivo: m.slice(0, 160) } }, { href: "/comunidad/rango", ref: ["gam_rango_equipo", `${uid}:${Date.now()}`] });
  listo();
  return { ok: true, mensaje: E2("Listo. La persona ve su rango nuevo y el motivo.", "Done. The person sees their new rank and the reason.") };
}

/* ── 5g · Monedas ── */
/* Las reglas de ganancia (bienvenida y premio del mes): el valor (0–1,000) o apagarla. Cuenta desde ahora; lo ya acreditado no cambia. */
export async function gamMonedaRegla(key: string, valor: string, on: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(); if (!s) return no(E2("Tu rol no edita monedas.", "Your role does not edit coins."));
  const m = motivoOk(motivo), v = enteroDe(valor, 0), mal = primerMal([valor, leerEntero]);
  if (mal) return no(E2(mal.es, mal.en));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (!Number.isInteger(v) || v < 0 || v > 1000) return no(E2("Un valor de 0 a 1,000.", "A value from 0 to 1,000."));
  const r = await tx(async (c) => {
    const antes = (await c.query<{ coins: number; enabled: boolean }>(`select coins, enabled from coin_rules where key = $1 for update`, [String(key)])).rows[0];
    if (!antes) return E2("Esa regla no existe.", "That rule does not exist.");
    if (antes.coins === v && antes.enabled === !!on) return E2("No cambió nada.", "Nothing changed.");
    await c.query(`update coin_rules set coins = $2, enabled = $3, updated_by = $4, updated_at = now() where key = $1`, [key, v, !!on, s.id]);
    await auditar(c, { actor: s.id, action: "gam.monedas.regla", targetKind: "coin_rule", targetId: key, before: { monedas: antes.coins, encendida: antes.enabled }, after: { monedas: v, encendida: !!on }, reason: m });
    return null;
  });
  if (r) return no(r);
  listo();
  return { ok: true, mensaje: E2("Listo. Cuenta desde ahora; lo ya acreditado no cambia.", "Done. It counts from now on; what was already credited does not change.") };
}

/* Tope de un ajuste de monedas por rol (prototipo coinAdj: 500): Admin hasta 1,000. */
const topeMonedas = (rol: string) => (rol === "admin" ? 1000 : 500);
/* Usuarios 360° › Comunidad › Monedas · ajustar ± con motivo (nunca por debajo de 0). La persona ve el ajuste y el motivo. */
export async function usrAjustarMonedas(uid: string, signo: string | null, cantidad: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff(); if (!s || !s.puede("usr", "editar")) return no(E2("Tu rol no ajusta monedas.", "Your role does not adjust coins."));
  const m = motivoOk(motivo), n = enteroDe(cantidad, 0), tope = topeMonedas(s.role), mal = primerMal([cantidad, leerEntero]);
  if (mal) return no(E2(mal.es, mal.en));
  if (!UUID.test(String(uid))) return no(E2("Esa persona no existe.", "That person does not exist."));
  if (signo !== "c" && signo !== "d") return no(E2("Elige sumar o restar.", "Pick add or subtract."));
  if (!Number.isInteger(n) || n < 1) return no(E2("Escribe la cantidad.", "Write the amount."));
  if (n > tope) return no(E2(`Tu rol ajusta hasta ${tope.toLocaleString("en-US")} monedas de una vez.`, `Your role adjusts up to ${tope.toLocaleString("en-US")} coins at a time.`));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const PROPIAS = E2("Nadie ajusta sus propias monedas (ni las de una cuenta que se juntó con la suya).", "Nobody adjusts their own coins (or those of an account merged with theirs).");
  const d = signo === "d" ? -n : n;
  const r = await tx(async (c) => {
    if (await esSuPersona(c, s.id, uid)) return PROPIAS;
    const u = (await c.query<{ ciudad: string | null; antes: number }>(`select u.home_city_id as ciudad, coalesce(cp.coins, 0) as antes from users u left join community_profiles cp on cp.user_id = u.id where u.id = $1`, [uid])).rows[0];
    if (!u) return E2("Esa persona no existe.", "That person does not exist.");
    if (!enSusCiudades(s, u.ciudad)) return E2("Esa persona no es de tus ciudades.", "That person is not in your cities.");
    await c.query(`select pg_advisory_xact_lock(hashtextextended('mon:' || $1::uuid::text, 0))`, [uid]);
    if ((await c.query(`select 1 from coin_entries where user_id = $1::uuid and delta = $2 and by_staff is not null and reason = left($3, 500) and created_at > now() - interval '10 minutes' limit 1`, [uid, d, m])).rowCount) return YA_AJUSTE(E2);
    await c.query(`select mon_ajustar($1::uuid, $2, $3::uuid, $4)`, [uid, d, s.id, m]);
    await auditar(c, { actor: s.id, action: "gam.monedas.ajustar", targetKind: "user", targetId: uid, city: u.ciudad, before: { monedas: u.antes }, after: { monedas: u.antes + d }, reason: m });
    return null;
  }).catch((e: Error) => (/negativo/.test(String(e?.message)) ? E2("El ajuste deja las monedas en negativo.", "The adjustment leaves the coins negative.") : /ciudad/.test(String(e?.message)) ? E2("La persona no tiene ciudad.", "The person has no city.") : /propias monedas/.test(String(e?.message)) ? PROPIAS : E2("No se pudo ajustar.", "It could not be adjusted.")));
  if (r) return no(r);
  await avisar(uid, "gam_monedas_ajuste", { delta: d > 0 ? `+${d}` : `−${-d}`, motivo: m.slice(0, 160) }, { href: "/comunidad/monedas", ref: ["gam_monedas_ajuste", `${uid}:${Date.now()}`], sinSms: true });
  listo();
  return { ok: true, mensaje: E2("Aplicado. La persona ve el ajuste y el motivo.", "Applied. The person sees the adjustment and the reason.") };
}

/* ── 5g · Cupones ── */
type Cup = { id: string; status: string; cost: number | null; pb: string | null; city: string; bid: string; bname: string; title: { es: string; en: string } };
async function cupon(c: { query: (q: string, v: unknown[]) => Promise<{ rows: Cup[] }> }, id: string): Promise<Cup | null> {
  if (!/^\d{1,18}$/.test(String(id))) return null;
  return (await c.query(`select c.id::text, c.status, c.cost_coins as cost, c.paused_by as pb, c.city_id as city, b.id as bid, b.name as bname, c.title
    from coupons c join businesses b on b.id = c.business_id where c.id = $1::bigint for update of c`, [id])).rows[0] ?? null;
}
const EST: Record<string, string> = { pending: "por aprobar", live: "en la Comunidad", paused: "pausado", ended: "terminado" };
const costoOk = (x: unknown) => { const v = enteroDe(x); return v >= COSTO_MIN && v <= COSTO_MAX ? v : null; };

/* Aprobar con su costo: sale en la Comunidad y el negocio recibe el aviso con el costo. */
export async function gamCuponAprobar(id: string, costo: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien("aprobar"); if (!s) return no(E2("Tu rol no aprueba cupones.", "Your role does not approve coupons."));
  const m = motivoOk(motivo), v = costoOk(costo);
  if (!v) return no(E2(`El costo va de ${COSTO_MIN} a ${COSTO_MAX.toLocaleString("en-US")} monedas.`, `The cost goes from ${COSTO_MIN} to ${COSTO_MAX.toLocaleString("en-US")} coins.`));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    const x = await cupon(c, id);
    if (!x) return E2("Ese cupón no existe.", "That coupon does not exist.");
    if (!enSusCiudades(s, x.city)) return E2("Esa ciudad no es tuya.", "That city is not yours.");
    // 30 nov (0260) · Ni el cupón de su propio negocio (aprobarlo, su costo, pausarlo, activarlo o rechazarlo). Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, x.bid)) return E2("Este cupón es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "This coupon is from a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    if (x.status !== "pending") return E2("Ese cupón ya no está por aprobar.", "That coupon is no longer awaiting approval.");
    await c.query(`update coupons set status = 'live', cost_coins = $2, approved_by = $3, approved_at = now() where id = $1::bigint`, [id, v, s.id]);
    await auditar(c, { actor: s.id, action: "gam.cupon.aprobar", targetKind: "coupon", targetId: id, city: x.city, before: { estado: EST.pending }, after: { estado: EST.live, costo: v }, reason: m });
    return x;
  });
  if (typeof r === "string") return no(r);
  await avisarNegocio(r.bid, "biz_cupon_ok", { cupon: r.title, costo: v }, { href: `/panel/${r.bid}/pagina/cup`, ref: ["coupon", id] });
  listo();
  return { ok: true, mensaje: E2(`Aprobado a ${v} monedas. Ya sale en la Comunidad; avisamos al negocio.`, `Approved at ${v} coins. It now shows in Community; we notify the business.`) };
}

/* Rechazar uno por aprobar (termina con motivo; el negocio recibe el aviso). */
export async function gamCuponRechazar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien("aprobar"); if (!s) return no(E2("Tu rol no aprueba cupones.", "Your role does not approve coupons."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    const x = await cupon(c, id);
    if (!x) return E2("Ese cupón no existe.", "That coupon does not exist.");
    if (!enSusCiudades(s, x.city)) return E2("Esa ciudad no es tuya.", "That city is not yours.");
    // 30 nov (0260) · Ni el cupón de su propio negocio (aprobarlo, su costo, pausarlo, activarlo o rechazarlo). Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, x.bid)) return E2("Este cupón es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "This coupon is from a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    if (x.status !== "pending") return E2("Ese cupón ya no está por aprobar.", "That coupon is no longer awaiting approval.");
    await c.query(`update coupons set status = 'ended', ended_by = 'admin', ended_reason = $2, ended_at = now() where id = $1::bigint`, [id, m]);
    await auditar(c, { actor: s.id, action: "gam.cupon.rechazar", targetKind: "coupon", targetId: id, city: x.city, before: { estado: EST.pending }, after: { estado: EST.ended }, reason: m });
    return x;
  });
  if (typeof r === "string") return no(r);
  await avisarNegocio(r.bid, "biz_cupon_no", { cupon: r.title, motivo: m.slice(0, 160) }, { href: `/panel/${r.bid}/pagina/cup`, ref: ["coupon", id] });
  listo();
  return { ok: true, mensaje: E2("No sale. Le avisamos al negocio el motivo.", "It does not show. We tell the business the reason.") };
}

/* Cambiar el costo (de aquí en adelante; los códigos ya canjeados guardan lo que costaron). */
export async function gamCuponCosto(id: string, costo: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(); if (!s) return no(E2("Tu rol no edita cupones.", "Your role does not edit coupons."));
  const m = motivoOk(motivo), v = costoOk(costo);
  if (!v) return no(E2(`El costo va de ${COSTO_MIN} a ${COSTO_MAX.toLocaleString("en-US")} monedas.`, `The cost goes from ${COSTO_MIN} to ${COSTO_MAX.toLocaleString("en-US")} coins.`));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    const x = await cupon(c, id);
    if (!x) return E2("Ese cupón no existe.", "That coupon does not exist.");
    if (!enSusCiudades(s, x.city)) return E2("Esa ciudad no es tuya.", "That city is not yours.");
    // 30 nov (0260) · Ni el cupón de su propio negocio (aprobarlo, su costo, pausarlo, activarlo o rechazarlo). Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, x.bid)) return E2("Este cupón es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "This coupon is from a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    if (x.status !== "live" && x.status !== "paused") return E2("Solo se cambia el costo de un cupón aprobado.", "Only the cost of an approved coupon changes.");
    if (x.cost === v) return E2("Ese ya es su costo.", "That is already its cost.");
    await c.query(`update coupons set cost_coins = $2 where id = $1::bigint`, [id, v]);
    await auditar(c, { actor: s.id, action: "gam.cupon.costo", targetKind: "coupon", targetId: id, city: x.city, before: { costo: x.cost }, after: { costo: v }, reason: m });
    return null;
  });
  if (r) return no(r);
  listo();
  return { ok: true, mensaje: E2("Costo cambiado. Cuenta para los canjes de aquí en adelante.", "Cost changed. It applies to redemptions from now on.") };
}

/* Pausar con motivo: sale de la Comunidad al instante (los códigos ya canjeados siguen valiendo); el negocio recibe el aviso. */
export async function gamCuponPausar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(); if (!s) return no(E2("Tu rol no edita cupones.", "Your role does not edit coupons."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    const x = await cupon(c, id);
    if (!x) return E2("Ese cupón no existe.", "That coupon does not exist.");
    if (!enSusCiudades(s, x.city)) return E2("Esa ciudad no es tuya.", "That city is not yours.");
    // 30 nov (0260) · Ni el cupón de su propio negocio (aprobarlo, su costo, pausarlo, activarlo o rechazarlo). Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, x.bid)) return E2("Este cupón es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "This coupon is from a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    if (x.status !== "live" && !(x.status === "paused" && x.pb === "business")) return E2("Solo se pausa un cupón aprobado.", "Only an approved coupon is paused.");
    await c.query(`update coupons set status = 'paused', paused_by = 'admin', paused_reason = $2, paused_at = now() where id = $1::bigint`, [id, m]);
    await auditar(c, { actor: s.id, action: "gam.cupon.pausar", targetKind: "coupon", targetId: id, city: x.city, before: { estado: EST[x.status] }, after: { estado: "pausado por To'Latino" }, reason: m });
    return x;
  });
  if (typeof r === "string") return no(r);
  await avisarNegocio(r.bid, "biz_cupon_pausa", { cupon: r.title, motivo: m.slice(0, 160) }, { href: `/panel/${r.bid}/pagina/cup`, ref: ["coupon", id] });
  listo();
  return { ok: true, mensaje: E2("Pausado. Ya no sale en la Comunidad; avisamos al negocio el motivo.", "Paused. It no longer shows in Community; we tell the business the reason.") };
}

/* Activar uno que pausó el equipo. */
export async function gamCuponActivar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(); if (!s) return no(E2("Tu rol no edita cupones.", "Your role does not edit coupons."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    const x = await cupon(c, id);
    if (!x) return E2("Ese cupón no existe.", "That coupon does not exist.");
    if (!enSusCiudades(s, x.city)) return E2("Esa ciudad no es tuya.", "That city is not yours.");
    // 30 nov (0260) · Ni el cupón de su propio negocio (aprobarlo, su costo, pausarlo, activarlo o rechazarlo). Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, x.bid)) return E2("Este cupón es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "This coupon is from a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    if (x.status !== "paused" || x.pb !== "admin") return E2("Solo se activa un cupón que pausó el equipo.", "Only a coupon the team paused is activated.");
    await c.query(`update coupons set status = 'live', paused_by = null, paused_reason = null, paused_at = null where id = $1::bigint`, [id]);
    await auditar(c, { actor: s.id, action: "gam.cupon.activar", targetKind: "coupon", targetId: id, city: x.city, before: { estado: "pausado por To'Latino" }, after: { estado: EST.live }, reason: m });
    return x;
  });
  if (typeof r === "string") return no(r);
  await avisarNegocio(r.bid, "biz_cupon_ok", { cupon: r.title, costo: r.cost ?? 0 }, { href: `/panel/${r.bid}/pagina/cup`, ref: ["coupon", id] });
  listo();
  return { ok: true, mensaje: E2("Otra vez en la Comunidad. Avisamos al negocio.", "Back in Community. We let the business know.") };
}
