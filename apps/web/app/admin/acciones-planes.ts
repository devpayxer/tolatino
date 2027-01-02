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
import { centesimasDeTexto } from "@/lib/margenes-calculo";
import { enteroDe, leerEntero, milesimasDeTexto, primerMal, type CambioPrecio } from "@/lib/dinero-comun";
import { esClaseConTasa } from "@/lib/impuesto-clases";
import { anularMargen, nuevoMargen, simularMargen, type EjemploMargen, type ValoresMargen } from "@/lib/margenes";
import { avisarCambiosDeComision, avisarComisionesAnuladas } from "@/lib/comision-aviso";
import { anularComision } from "@/lib/comision-anular";
import { after } from "next/server";
import { revalidatePath } from "next/cache";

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
  const mal = primerMal([dias, leerEntero]), n = enteroDe(dias, 0);
  if (mal) return { ok: false, mensaje: E2(mal.es, mal.en) };
  return hacer("editar", negocio, motivo, (s, al) => extenderPrueba(String(negocio), n, s.id, String(motivo ?? "").trim(), al), "plan.extender_prueba", { dias: n }, E2(`Prueba extendida ${n} días. El dueño lo ve en Tu plan.`, `Trial extended ${n} days. The owner sees it in Your plan.`));
}
export async function planCortesia(negocio: string, dias: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const mal = primerMal([dias, leerEntero]), n = enteroDe(dias, 0);
  if (mal) return { ok: false, mensaje: E2(mal.es, mal.en) };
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
  // BO (11 dic) · Estricto: «-5» ya no se lee como 5 % ni «5.001» se redondea (antes se quitaban el signo y las letras). Centésimas enteras de 0 a 3000.
  const m = String(motivo ?? "").trim(), bp = centesimasDeTexto(pct);
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  if (bp === null || bp > 3000) return { ok: false, mensaje: E2("La comisión va de 0 a 30 %, con dos decimales como mucho (por ejemplo 10 o 9.5).", "The fee ranges from 0 to 30 %, with at most two decimals (for example 10 or 9.5).") };
  const p = bp / 100;
  const id = await tx(async (c) => {
    const actual = (await c.query<{ fixed_cents: number; rate_bp: number }>(`select fixed_cents, rate_bp from fee_rules where kind = $1 and effective_from <= now() and voided_at is null order by effective_from desc, id desc limit 1`, [kind])).rows[0];
    const n = (await c.query<{ id: string }>(`insert into fee_rules (kind, rate_bp, fixed_cents, effective_from, created_by, reason) values ($1, $2, $3, now() + interval '30 days', $4, $5) returning id::text`, [kind, bp, actual?.fixed_cents ?? 0, s.id, m])).rows[0]!.id;
    await auditar(c, { actor: s.id, action: "plan.comision_programar", targetKind: "fee_rule", targetId: kind, before: { tasa: `${(actual?.rate_bp ?? 0) / 100} %` }, after: { tasa: `${p} %`, desde: "en 30 días" }, reason: m });
    return n;
  });
  // 9dd-10 · «Los negocios reciben el aviso»: el de este cambio sale ya, después de responder (lo que no quede lo termina el barrido: lib/comision-aviso.ts).
  after(() => avisarCambiosDeComision({ fuente: "fee", id }).catch((e) => console.error(`[comision-aviso] fee:${id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`)));
  return { ok: true, mensaje: E2(`Programado: ${p} % en 30 días. Lo ya vendido no cambia.`, `Scheduled: ${p} % in 30 days. What was already sold does not change.`) };
}

/* ADM-40 (23 dic) · Anular una comisión programada (la que rige sigue): lib/comision-anular.ts. A quien le llegó el aviso de la tasa se le dice que ya no cambia. */
export async function comisionAnular(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión no sirve para esto.", "Your session can't do this.") };
  const r = await anularComision(s, String(id ?? ""), String(motivo ?? ""));
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  after(() => avisarComisionesAnuladas(String(id)).catch((e) => console.error(`[comision-aviso] anulada:${id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`)));
  return { ok: true, mensaje: E2(`Anulada. Sigue en ${r.sigue / 100} %. A los negocios que recibieron el aviso les llega que ya no cambia.`, `Canceled. It stays at ${r.sigue / 100}%. Businesses that got the notice are told it’s no longer changing.`) };
}

/* P-3 · Mayorista confirmado: con la confirmación, sus pedidos al por mayor pagan la comisión «mayor»; sin ella, la de Mercados. Mismo permiso que cambiar una
   comisión (plan:aprobar), negocios de sus ciudades y nunca el propio (la base lo vuelve a exigir). Lo ya pedido no cambia: cada pedido congeló la suya. */
export async function mayoristaConfirmar(negocio: string, confirmar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("plan", "aprobar")) return { ok: false, mensaje: E2("Tu rol no confirma mayoristas.", "Your role does not confirm wholesalers.") };
  const m = String(motivo ?? "").trim(), id = String(negocio ?? ""), si = confirmar === true;
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  if (m.length > 300) return { ok: false, mensaje: E2("El motivo va hasta 300 letras.", "The reason can be up to 300 characters.") };
  const city = await negocioMio(s, id);
  if (!city) return { ok: false, mensaje: E2("Ese negocio no es de tus ciudades.", "That business is not in your cities.") };
  if (await esSuNegocio(db(), s.id, id)) return { ok: false, mensaje: E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it.") };
  const r = await tx(async (c): Promise<{ msg: string } | { nombre: string; bp: number }> => {
    // El mismo candado que toma un pedido nuevo de ese negocio: un pedido sale entero con una comisión o con la otra.
    await c.query(`select pg_advisory_xact_lock(hashtext('pedido:' || $1))`, [id]);
    const b = (await c.query<{ nombre: string; estado: string | null; bp: number }>(`select b.name as nombre, mayorista_estado(b.id) as estado, mayoreo_comision_bp(b.id) as bp from businesses b where b.id = $1 for no key update`, [id])).rows[0];
    if (!b?.estado) return { msg: E2("Ese negocio no está en la categoría Mayorista.", "That business is not in the Wholesaler category.") };
    if ((b.estado === "confirmado") === si) return { msg: si ? E2("Ya estaba confirmado.", "It was already confirmed.") : E2("No estaba confirmado.", "It was not confirmed.") };
    await c.query(`insert into mayorista_confirmaciones (business_id, city_id, confirmado, staff_id, motivo) values ($1, $2, $3, $4::uuid, $5)`, [id, city, si, s.id, m]);
    const bp = (await c.query<{ bp: number }>(`select mayoreo_comision_bp($1) as bp`, [id])).rows[0]!.bp;
    await auditar(c, { actor: s.id, action: si ? "negocio.mayorista.confirmar" : "negocio.mayorista.quitar", targetKind: "business", targetId: id, city,
      before: { mayorista: { confirmado: "confirmado", quitada: "sin confirmación (quitada)" }[b.estado] ?? "sin confirmar", comision: `${b.bp / 100} %` }, after: { mayorista: si ? "confirmado" : "sin confirmación (quitada)", comision: `${bp / 100} %` }, reason: m });
    return { nombre: b.nombre, bp };
  });
  if ("msg" in r) return { ok: false, mensaje: r.msg };
  const aviso = await (await import("@/lib/avisos")).avisarNegocio(id, si ? "biz_may_conf" : "biz_may_desconf", { negocio: r.nombre, comision: `${r.bp / 100} %`, motivo: m }, { href: `/panel/${id}/vendes/herramienta` }).catch(() => false);
  revalidatePath(`/admin/negocios/${id}`); revalidatePath("/admin/planes/mayoristas");
  const fin = aviso ? E2("El negocio recibió el aviso.", "The business got the notice.") : E2("El aviso al negocio no salió.", "The notice to the business did not go out.");
  return { ok: true, mensaje: `${si ? E2(`Mayorista confirmado: ${r.bp / 100} % desde ahora.`, `Wholesaler confirmed: ${r.bp / 100} % from now on.`) : E2(`Confirmación quitada: ${r.bp / 100} % desde ahora.`, `Confirmation removed: ${r.bp / 100} % from now on.`)} ${fin}` };
}

/* 9n-19 · Impuestos (L471): una regla NUEVA para una ciudad y categoría desde una fecha (ahora, el 1.º del mes que viene o el 1.º de enero, a la
   medianoche de esa ciudad), con motivo. Cambia una sola parte (partes o mano de obra); la otra se copia de la vigente. Nunca toca lo ya cotizado o vendido
   (estimates y el total en la puerta guardan su copia). tax_rules es solo de inserción (0166). Permiso plan:aprobar y la ciudad en su rol. */
export async function impuestoProgramar(ciudad: string, cat: string, eleccion: string, pct: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("plan", "aprobar")) return { ok: false, mensaje: E2("Tu rol no cambia impuestos.", "Your role does not change taxes.") };
  const [que, cuando] = String(eleccion ?? "").split(":");
  if (!(que === "partes" || que === "mano") || !(cuando === "ahora" || cuando === "mes" || cuando === "enero")) return { ok: false, mensaje: E2("Elige qué cambia y desde cuándo.", "Pick what changes and from when.") };
  if (s.ciudadesRol.length && !s.ciudadesRol.includes(String(ciudad))) return { ok: false, mensaje: E2("Esa ciudad no es de tu rol.", "That city is not in your role's scope.") };
  // BO (11 dic) · Estricto, como la comisión: «-5», «5.001», «5 %» o vacío se rechazan (antes «-5» se leía 5 %).
  const m = String(motivo ?? "").trim(), bp = centesimasDeTexto(pct);
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  if (m.length > 300) return { ok: false, mensaje: E2("El motivo va hasta 300 letras.", "The reason can be up to 300 characters.") };
  if (bp === null || bp > 2000) return { ok: false, mensaje: E2("El impuesto va de 0 a 20 %, con dos decimales como mucho (por ejemplo 6 o 6.25).", "The tax ranges from 0 to 20 %, with at most two decimals (for example 6 or 6.25).") };
  const p = bp / 100;
  const r = await tx(async (c) => {
    const v = (await c.query<{ parts_bp: number; labor_bp: number }>(
      `select parts_bp, labor_bp from tax_rules where city_id = $1 and category_id = $2 and effective_from <= now() order by effective_from desc, id desc limit 1 for update`, [ciudad, cat])).rows[0];
    if (!v) return null;
    const partes = que === "partes" ? bp : v.parts_bp, mano = que === "mano" ? bp : v.labor_bp;
    const l = (await c.query<{ tz: string; a: number; m: number }>(
      `select timezone as tz, extract(year from now() at time zone timezone)::int as a, extract(month from now() at time zone timezone)::int as m from cities where id = $1`, [ciudad])).rows[0]!;
    const [anio, mes] = cuando === "enero" || l.m === 12 ? [l.a + 1, 1] : [l.a, l.m + 1];
    const n = (await c.query<{ id: string; desde: string; dia: string }>(
      `insert into tax_rules (city_id, category_id, parts_bp, labor_bp, effective_from, created_by, reason)
       values ($1, $2, $3, $4, case when $7::boolean then now() else make_timestamptz($8::int, $9::int, 1, 0, 0, 0, $10::text) end, $5, $6)
       returning id::text, effective_from::text as desde, to_char(effective_from at time zone $10::text, 'YYYY-MM-DD') as dia`,
      [ciudad, cat, partes, mano, s.id, m, cuando === "ahora", anio, mes, l.tz])).rows[0]!;
    await auditar(c, { actor: s.id, action: "plan.impuesto_programar", targetKind: "tax_rule", targetId: `${ciudad}:${cat}`,
      before: { partes: `${v.parts_bp / 100} %`, mano_de_obra: `${v.labor_bp / 100} %` }, after: { partes: `${partes / 100} %`, mano_de_obra: `${mano / 100} %`, desde: n.desde }, reason: m });
    return n;
  });
  if (!r) return { ok: false, mensaje: E2("Esa ciudad no tiene impuesto para esa categoría.", "That city has no tax for that category.") };
  return { ok: true, mensaje: cuando === "ahora" ? E2(`Listo: ${p} % desde ahora. Lo ya cotizado o vendido no cambia.`, `Done: ${p} % from now on. What was already quoted or sold does not change.`) : E2(`Programado: ${p} % desde el ${r.dia}. Lo ya cotizado o vendido no cambia.`, `Scheduled: ${p} % from ${r.dia}. What was already quoted or sold does not change.`) };
}

/* C-b1 (0572) · El impuesto por clase de artículo: una regla NUEVA para un estado («e:XX») o una ciudad («c:id») y una clase, desde ahora, el 1.º del mes que viene o el 1.º de
   enero (hora del lugar), con motivo. Mismo permiso que impuestoProgramar (plan:aprobar). La de un estado vale para todas sus ciudades: solo la pone quien tiene todas las
   ciudades. La tabla solo inserta y lo ya cobrado guarda su tasa en la línea. Si el motivo trae una dirección web, queda como la fuente de la regla. */
export async function impuestoClaseProgramar(ambito: string, clase: string, cuando: string, pct: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("plan", "aprobar")) return { ok: false, mensaje: E2("Tu rol no cambia impuestos.", "Your role does not change taxes.") };
  const a = /^(?:e:([A-Z]{2})|c:([a-z0-9-]{2,40}))$/.exec(String(ambito ?? "")), estado = a?.[1] ?? null, ciudad = a?.[2] ?? null;
  if (!a || !esClaseConTasa(clase) || !(cuando === "ahora" || cuando === "mes" || cuando === "enero")) return { ok: false, mensaje: E2("Elige la clase y desde cuándo.", "Pick the class and from when.") };
  if (s.ciudadesRol.length && estado) return { ok: false, mensaje: E2("La regla de un estado vale para todas sus ciudades: la pone alguien con todas las ciudades.", "A state rule covers all of its cities: someone with every city sets it.") };
  if (s.ciudadesRol.length && !s.ciudadesRol.includes(ciudad!)) return { ok: false, mensaje: E2("Esa ciudad no es de tu rol.", "That city is not in your role's scope.") };
  const m = String(motivo ?? "").trim(), mil = milesimasDeTexto(pct);
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  if (m.length > 300) return { ok: false, mensaje: E2("El motivo va hasta 300 letras.", "The reason can be up to 300 characters.") };
  if (mil === null || mil > 20_000) return { ok: false, mensaje: E2("La tasa va de 0 a 20 %, con tres decimales como mucho (por ejemplo 6 o 8.875).", "The rate ranges from 0 to 20 %, with at most three decimals (for example 6 or 8.875).") };
  const fuente = /https:\/\/[^\s<>"']+[^\s<>"'.,;:)]/.exec(m)?.[0] ?? null;
  const r = await tx(async (c) => {
    // La hora es la del lugar (la de esa ciudad, o la de la primera de su estado): el 1.º del mes que viene o el 1.º de enero, a medianoche.
    const l = (await c.query<{ tz: string; a: number; m: number }>(`select timezone as tz, extract(year from now() at time zone timezone)::int as a, extract(month from now() at time zone timezone)::int as m
        from (select id, state, timezone, sort from cities union all -- 0782 · un estado sin ciudad nuestra, con la hora de la ciudad del negocio que está en él
              select b.id, b.state, bc.timezone, 1000000 from businesses b join cities bc on bc.id = b.city_id where $1::text is null and b.state = $2::text and b.status = 'active') l where id = $1::text or state = $2::text order by sort, id limit 1`, [ciudad, estado])).rows[0];
    if (!l) return null;
    const [anio, mes] = cuando === "enero" || l.m === 12 ? [l.a + 1, 1] : [l.a, l.m + 1];
    const antes = (await c.query<{ tasa: number }>(
      `select rate_pct::float8 as tasa from tax_class_rules where city_id is not distinct from $1::text and state is not distinct from $2::text and tax_class = $3 and effective_from <= now()
        order by effective_from desc, id desc limit 1`, [ciudad, estado, clase])).rows[0];
    const n = (await c.query<{ id: string; desde: string }>(
      `insert into tax_class_rules (city_id, state, tax_class, rate_pct, effective_from, reason, source, created_by)
       values ($1::text, $2::text, $3, $4::numeric / 1000, case when $5::boolean then now() else make_timestamptz($10::int, $11::int, 1, 0, 0, 0, $6::text) end, $7, $8, $9)
       returning id::text, to_char(effective_from at time zone $6::text, 'YYYY-MM-DD') as desde`, [ciudad, estado, clase, mil, cuando === "ahora", l.tz, m, fuente, s.id, anio, mes])).rows[0]!;
    await auditar(c, { actor: s.id, action: "plan.impuesto_clase_programar", targetKind: "tax_class_rule", targetId: `${ambito}:${clase}`, ...(ciudad ? { city: ciudad } : {}),
      before: { tasa: antes ? `${antes.tasa} %` : "sin regla" }, after: { tasa: `${mil / 1000} %`, desde: n.desde, ...(fuente ? { fuente } : {}) }, reason: m });
    return n;
  });
  if (!r) return { ok: false, mensaje: E2("Ahí no hay ninguna ciudad ni negocio de To'Latino.", "There is no To'Latino city or business there.") };
  const p = mil / 1000;
  return { ok: true, mensaje: cuando === "ahora" ? E2(`Listo: ${p} % desde ahora. Lo ya cobrado no cambia.`, `Done: ${p} % from now on. What was already charged does not change.`)
    : E2(`Programado: ${p} % desde el ${r.desde}. Lo ya cobrado no cambia.`, `Scheduled: ${p} % from ${r.desde}. What was already charged does not change.`) };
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

/* BO (11 dic) · Super Admin › Planes › Márgenes. Lo que escribe el equipo llega como TEXTO y se pasa a centésimas enteras AQUÍ, en el servidor, con la regla
   estricta (centesimasDeTexto: dos decimales como mucho; nunca se quita un signo ni letras). El permiso de dinero, la ciudad del rol, los límites duros, el
   motivo, la auditoría y desde cuándo rige los vuelve a exigir lib/margenes.ts › nuevoMargen (y la base). El ejemplo lo calcula el servidor. */
export type MargenTexto = Record<keyof ValoresMargen, string>;
const PORC: (keyof ValoresMargen)[] = ["comisionBp", "servicioBp"];
function leerMargen(t: MargenTexto): ValoresMargen | (keyof ValoresMargen) {
  const v = {} as ValoresMargen;
  for (const k of ["comisionBp", "servicioBp", "servicioMin", "servicioMax", "pequenoBajo", "pequenoCargo"] as (keyof ValoresMargen)[]) {
    const n = centesimasDeTexto(t?.[k], { dinero: !PORC.includes(k) });
    if (n === null) return k;
    v[k] = n;
  }
  return v;
}
const malCampo = (E2: (a: string, b: string) => string, k: keyof ValoresMargen) => {
  const N: Record<keyof ValoresMargen, [string, string]> = { comisionBp: ["la comisión", "the commission"], servicioBp: ["el cargo de servicio", "the service fee"], servicioMin: ["el mínimo", "the minimum"],
    servicioMax: ["el máximo", "the maximum"], pequenoBajo: ["el umbral del pedido pequeño", "the small order threshold"], pequenoCargo: ["el cargo de pedido pequeño", "the small order fee"] };
  return E2(`Revisa ${N[k][0]}: un número de 0 en adelante con dos decimales como mucho (por ejemplo 8 o 0.99), sin signos ni letras.`, `Check ${N[k][1]}: a number from 0 up with at most two decimals (for example 8 or 0.99), no signs or letters.`);
};
export async function margenGuardar(ciudad: string, valores: MargenTexto, motivo: string, vista: string | null, confirmado: CambioPrecio[] | null = null): Promise<ResAdm & { confirma?: CambioPrecio[] }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión no sirve para esto.", "Your session can't do this.") };
  const v = leerMargen(valores);
  if (typeof v === "string") return { ok: false, mensaje: malCampo(E2, v) };
  const r = await nuevoMargen(s, String(ciudad ?? ""), v, String(motivo ?? ""), vista ? String(vista) : null, confirmado);
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en), confirma: r.confirma };
  // 9dd-10 · Si cambia la comisión (programada a 30 días), los negocios de comida y del mercado de la ciudad reciben el aviso (lib/comision-aviso.ts).
  if (r.programada) after(() => avisarCambiosDeComision({ fuente: "margen", id: r.id }).catch((e) => console.error(`[comision-aviso] margen:${r.id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`)));
  return { ok: true, mensaje: r.programada ? E2(`Programado: rige desde el ${r.desde} (la comisión cambia a 30 días). Los pedidos de antes no cambian.`, `Scheduled: it takes effect on ${r.desde} (the commission changes in 30 days). Earlier orders don’t change.`)
    : E2(`Guardado: rige desde ${r.desde} para los pedidos nuevos. Los pedidos de antes no cambian.`, `Saved: it applies from ${r.desde} to new orders. Earlier orders don’t change.`) };
}
export async function margenAnular(ciudad: string, id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión no sirve para esto.", "Your session can't do this.") };
  const r = await anularMargen(s, String(ciudad ?? ""), String(id ?? ""), String(motivo ?? ""));
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  return { ok: true, mensaje: E2("Cambio programado anulado. Sigue lo que rige.", "Scheduled change canceled. What applies stays.") };
}
export async function margenSimular(valores: MargenTexto): Promise<{ ok: true; ejemplo: EjemploMargen } | { ok: false; mensaje: string }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión no sirve para esto.", "Your session can't do this.") };
  const v = leerMargen(valores);
  if (typeof v === "string") return { ok: false, mensaje: malCampo(E2, v) };
  const r = simularMargen(s, v);
  return r.ok ? r : { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
}
