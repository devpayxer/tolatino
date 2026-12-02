"use server";
/* ADM-PLAN · acciones: extender la prueba, cortesía, quitar cortesía, reintentar un cobro y programar una comisión.
   Permiso plan:editar (o plan:aprobar para cortesía), solo negocios de tus ciudades; todo con motivo y en la auditoría. */
import { auditar, staff, type Staff } from "@/lib/admin";
import { db, tx, type AlGuardar } from "@/lib/db";
import { anularSuscripcion, darCortesia, extenderPrueba, quitarCortesia, reintentarCobro } from "@/lib/suscripcion";
import type { ResAdm } from "./acciones-colas";
import { hoyEn } from "../../lib/fecha-local";
import { esSuNegocio } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";

async function negocioMio(s: Staff, negocio: string) {
  const r = (await db().query<{ city: string }>(`select city_id as city from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))`, [String(negocio ?? ""), s.cities])).rows[0];
  return r?.city ?? null;
}
async function hacer(accion: "editar" | "aprobar", negocio: string, motivo: string, hacer: (s: Staff, alGuardar: AlGuardar) => Promise<{ ok: true } | { ok: false; msg: { es: string } }>, verbo: string, after: unknown, ok: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("plan", accion)) return { ok: false, mensaje: E2("Tu rol no cambia planes.", "Your role does not change plans.") };
  const m = String(motivo ?? "").trim();
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  const city = await negocioMio(s, negocio);
  if (!city) return { ok: false, mensaje: E2("Ese negocio no es de tus ciudades.", "That business is not in your cities.") };
  // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · Ni el plan de su propio negocio: cortesía, extender la prueba, quitar la cortesía,
  // reintentar el cobro o anular (su persona es la dueña o es de su equipo). Antes de cambiar nada. Guardián equipoNoActuaSobreSuNegocio.
  if (await esSuNegocio(db(), s.id, String(negocio))) return { ok: false, mensaje: E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it.") };
  // 20 nov · La auditoría entra con el cambio del plan, en su transacción (alGuardar): antes se escribía aparte, después (y el reintento de un cobro
  // solo quedaba si el banco aceptaba). Guardián auditoriaDelAdminConElCambio.
  const r = await hacer(s, (c) => auditar(c, { actor: s.id, action: verbo, targetKind: "business", targetId: String(negocio), city, after, reason: m }));
  if (!r.ok) return { ok: false, mensaje: r.msg.es };
  return { ok: true, mensaje: ok };
}
export async function planExtender(negocio: string, dias: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const n = Math.round(Number(String(dias ?? "").replace(/\D/g, "")) || 0);
  return hacer("editar", negocio, motivo, (s, al) => extenderPrueba(String(negocio), n, s.id, String(motivo ?? "").trim(), al), "plan.extender_prueba", { dias: n }, E2(`Prueba extendida ${n} días. El dueño lo ve en Tu plan.`, `Trial extended ${n} days. The owner sees it in Your plan.`));
}
export async function planCortesia(negocio: string, dias: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const n = Math.round(Number(String(dias ?? "").replace(/\D/g, "")) || 0);
  return hacer("aprobar", negocio, motivo, (s, al) => darCortesia(String(negocio), n, s.id, String(motivo ?? "").trim(), al), "plan.cortesia", { dias: n }, E2(`Pro de cortesía por ${n} días.`, `Complimentary Pro for ${n} days.`));
}
export async function planQuitarCortesia(negocio: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer("aprobar", negocio, motivo, (s, al) => quitarCortesia(String(negocio), s.id, String(motivo ?? "").trim(), al), "plan.quitar_cortesia", null, E2("Cortesía quitada: pasa a Free (nada se borra).", "Courtesy removed: it goes to Free (nothing is deleted)."));
}
export async function planReintentar(negocio: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer("editar", negocio, motivo, (s, al) => reintentarCobro(String(negocio), s.id, al), "plan.reintentar_cobro", null, E2("Cobrado: sigue con Pro.", "Charged: it stays on Pro."));
}

export async function planAnular(negocio: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer("aprobar", negocio, motivo, (s, al) => anularSuscripcion(String(negocio), s.id, String(motivo ?? "").trim(), al), "plan.anular", null, E2("Suscripción anulada: pasa a Free al final del período (nada se borra).", "Subscription canceled: it goes to Free at the end of the period (nothing is deleted)."));
}

/* Comisiones: un cambio se programa con 30 días (los negocios reciben el aviso); lo ya vendido no cambia. */
export async function comisionProgramar(kind: string, pct: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("plan", "aprobar")) return { ok: false, mensaje: E2("Tu rol no cambia comisiones.", "Your role does not change fees.") };
  // Las comisiones que existen salen de la base (antes era una lista a mano y Planes, Rentas y Mercado no se podían cambiar).
  if (!/^[a-z]{2,8}$/.test(String(kind)) || !(await db().query(`select 1 from fee_rules where kind = $1 limit 1`, [String(kind)])).rowCount) return { ok: false, mensaje: E2("Esa comisión no existe.", "That fee does not exist.") };
  const m = String(motivo ?? "").trim(), p = Number(String(pct ?? "").replace(",", ".").replace(/[^0-9.]/g, ""));
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  if (!(p >= 0 && p <= 30)) return { ok: false, mensaje: E2("La comisión va de 0 a 30 %.", "The fee ranges from 0 to 30 %.") };
  const bp = Math.round(p * 100);
  await tx(async (c) => {
    const actual = (await c.query<{ fixed_cents: number; rate_bp: number }>(`select fixed_cents, rate_bp from fee_rules where kind = $1 and effective_from <= now() order by effective_from desc, id desc limit 1`, [kind])).rows[0];
    await c.query(`insert into fee_rules (kind, rate_bp, fixed_cents, effective_from, created_by, reason) values ($1, $2, $3, now() + interval '30 days', $4, $5)`, [kind, bp, actual?.fixed_cents ?? 0, s.id, m]);
    await auditar(c, { actor: s.id, action: "plan.comision_programar", targetKind: "fee_rule", targetId: kind, before: { tasa: `${(actual?.rate_bp ?? 0) / 100} %` }, after: { tasa: `${p} %`, desde: "en 30 días" }, reason: m });
  });
  return { ok: true, mensaje: E2(`Programado: ${p} % en 30 días. Lo ya vendido no cambia.`, `Scheduled: ${p} % in 30 days. What was already sold does not change.`) };
}

/* 9n-19 · Impuestos (L471): una regla NUEVA para una ciudad y categoría desde una fecha (ahora, el 1.º del mes que viene o el 1.º de enero, hora
   del este), con motivo. Cambia una sola parte (partes o mano de obra); la otra se copia de la vigente. Nunca toca lo ya cotizado o vendido
   (estimates y el total en la puerta guardan su copia). tax_rules es solo de inserción (0166). Permiso plan:aprobar y la ciudad en su rol. */
export async function impuestoProgramar(ciudad: string, cat: string, eleccion: string, pct: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("plan", "aprobar")) return { ok: false, mensaje: E2("Tu rol no cambia impuestos.", "Your role does not change taxes.") };
  const [que, cuando] = String(eleccion ?? "").split(":");
  if (!(que === "partes" || que === "mano") || !(cuando === "ahora" || cuando === "mes" || cuando === "enero")) return { ok: false, mensaje: E2("Elige qué cambia y desde cuándo.", "Pick what changes and from when.") };
  if (s.ciudadesRol.length && !s.ciudadesRol.includes(String(ciudad))) return { ok: false, mensaje: E2("Esa ciudad no es de tu rol.", "That city is not in your role's scope.") };
  const m = String(motivo ?? "").trim(), p = Number(String(pct ?? "").replace(",", ".").replace(/[^0-9.]/g, ""));
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  if (m.length > 300) return { ok: false, mensaje: E2("El motivo va hasta 300 letras.", "The reason can be up to 300 characters.") };
  if (!(String(pct ?? "").trim() !== "" && p >= 0 && p <= 20)) return { ok: false, mensaje: E2("El impuesto va de 0 a 20 %.", "The tax ranges from 0 to 20 %.") };
  const bp = Math.round(p * 100);
  const desde = cuando === "ahora" ? "now()" : cuando === "mes"
    ? "(date_trunc('month', now() at time zone 'America/New_York') + interval '1 month') at time zone 'America/New_York'"
    : "(date_trunc('year', now() at time zone 'America/New_York') + interval '1 year') at time zone 'America/New_York'";
  const r = await tx(async (c) => {
    const v = (await c.query<{ parts_bp: number; labor_bp: number }>(
      `select parts_bp, labor_bp from tax_rules where city_id = $1 and category_id = $2 and effective_from <= now() order by effective_from desc, id desc limit 1 for update`, [ciudad, cat])).rows[0];
    if (!v) return null;
    const partes = que === "partes" ? bp : v.parts_bp, mano = que === "mano" ? bp : v.labor_bp;
    const n = (await c.query<{ id: string; desde: string }>(
      `insert into tax_rules (city_id, category_id, parts_bp, labor_bp, effective_from, created_by, reason) values ($1, $2, $3, $4, ${desde}, $5, $6) returning id::text, effective_from::text as desde`,
      [ciudad, cat, partes, mano, s.id, m])).rows[0]!;
    await auditar(c, { actor: s.id, action: "plan.impuesto_programar", targetKind: "tax_rule", targetId: `${ciudad}:${cat}`,
      before: { partes: `${v.parts_bp / 100} %`, mano_de_obra: `${v.labor_bp / 100} %` }, after: { partes: `${partes / 100} %`, mano_de_obra: `${mano / 100} %`, desde: n.desde }, reason: m });
    return n;
  });
  if (!r) return { ok: false, mensaje: E2("Esa ciudad no tiene impuesto para esa categoría.", "That city has no tax for that category.") };
  return { ok: true, mensaje: cuando === "ahora" ? E2(`Listo: ${p} % desde ahora. Lo ya cotizado o vendido no cambia.`, `Done: ${p} % from now on. What was already quoted or sold does not change.`) : E2(`Programado: ${p} % desde el ${r.desde.slice(0, 10)}. Lo ya cotizado o vendido no cambia.`, `Scheduled: ${p} % from ${r.desde.slice(0, 10)}. What was already quoted or sold does not change.`) };
}

/* Ingresos · Exportar CSV (8 semanas: comisiones y Pro; por categoría 90 días). Permiso tx:exportar; queda en la auditoría. */
export async function ingresosCsv(): Promise<ResAdm & { archivo?: string; nombre?: string }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "exportar")) return { ok: false, mensaje: E2("Tu rol no exporta datos.", "Your role cannot export data.") };
  const { ingresos } = await import("@/lib/admin-planes"), { csv } = await import("@/lib/csv");
  const d = await ingresos(s), m = (c: number) => (c / 100).toFixed(2);
  const filas: string[][] = [...d.semanas.map((w) => [`Semana del ${w.ini}`, m(w.fee), m(w.pro), String(w.n)]), ["Total 8 semanas", m(d.semanas.reduce((a, w) => a + w.fee, 0)), m(d.semanas.reduce((a, w) => a + w.pro, 0)), String(d.semanas.reduce((a, w) => a + w.n, 0))],
    [], ["Categoría (90 días)", "Comisiones", "", ""], ...d.categorias.map((k) => [k.cat, m(k.fee), "", ""])];
  await tx((c) => auditar(c, { actor: s.id, action: "plan.ingresos_exportar", targetKind: "report", targetId: "ingresos", after: { filas: filas.length }, reason: "Exportar ingresos" }));
  return { ok: true, mensaje: E2("Descargado. Quedó en la auditoría.", "Downloaded. It's in the audit log."), archivo: csv(["Periodo", "Comisiones (USD)", "Pro (USD)", "Cobros con tarjeta"], filas), nombre: `tolatino-ingresos-${hoyEn()}.csv` };
}
