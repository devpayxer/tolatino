#!/usr/bin/env node
/* 29 nov (LAUNCH 9q «Cobros fuera de sesión 0243: lo que dejó la revisión de Fable» (1), escala) · Cuántas veces le pregunta a Stripe el barrido central por
   las verificaciones del banco de quien no está (el mes del plan del Hogar y los días tarde de una renta: viven horas, VERIFICAR_FUERA_MIN) y cuánto tarda
   una vuelta con N de cada una esperando, y si un cobro de verdad en camino (Stripe no contestó) se sigue terminando en la misma vuelta. Pasa por el MISMO
   código que corre en producción (lib/planes.ts › barrerPlanes y lib/cobro-fuera.ts › barrerCobrosFuera, transpilados: pruebas/lib/ts-servidor.cjs
   cargarApp; con --ref, el de ese commit, para comparar «antes» y «después») contra una base local desechable, con una pasarela de mentira que cuenta cada
   pregunta (pasarela › intento) y tarda --ms en contestar (Stripe tarda; en serie, eso es lo que atrasa la vuelta). Los datos (planes, rentas devueltas,
   sus intenciones en camino y sus verificaciones pendientes) se escriben directo en la base y al terminar quedan cerrados (nada se borra: estados).
   Uso:
     DATABASE_URL=… node scripts/carga/verificaciones-barrido.mjs                    el código de este árbol
     DATABASE_URL=… node scripts/carga/verificaciones-barrido.mjs --ref c1cb0fa      el de ese commit
     … --n 100 --ms 100 --vueltas 3
   Vueltas: (a) «recién mirada»: las primeras --vueltas vueltas seguidas; (b) «pasado el tiempo»: la marca de la última mirada de cada verificación hacia
   atrás (MIRAR_BANCO_MIN + 1 min; el código anterior no la lee) y una vuelta más, y otra enseguida. */
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { candado, q, uno, pool } from "./lib/comun.mjs";

const require = createRequire(import.meta.url);
const { cargar, cargarApp } = require("../../pruebas/lib/ts-servidor.cjs");
const { hoyCiudad } = require("../../pruebas/lib/hoy-ciudad.cjs");
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const REF = opt("ref", null), N = Number(opt("n", "100")), MS = Number(opt("ms", "100")), VUELTAS = Number(opt("vueltas", "3")), R = Number(opt("reales", "10"));

await candado();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// La pasarela de mentira: cada pregunta por un intento se cuenta y tarda MS; las verificaciones de esta corrida esperan al banco («requires_action»).
const abiertos = new Map(), preguntas = [], marca = `vb${randomBytes(3).toString("hex")}`;
const P = {
  modo: () => "simulador",
  async intento(pi) { preguntas.push(pi); await espera(MS); const e = abiertos.get(pi); return e ? { estado: e, monto: 0, capturado: 0, secreto: null, marca: "visa", ultimos4: "3184", huella: null } : null; },
  // Los cobros de verdad en camino: esta vez Stripe contesta (cobrado). Lo demás de otras corridas, sin respuesta (no se toca).
  async cobrarFuera(x) { await espera(MS); return x.idem.includes(marca) ? { ok: true, id: `pi_carga_${randomBytes(6).toString("hex")}`, marca: "visa", ultimos4: "4242" } : { ok: false, codigo: "error", mensaje: { es: "", en: "" } }; },
  async cobrarDirecto() { return { ok: false, codigo: "error", mensaje: { es: "", en: "" } }; },
  async liberar() { return { ok: false, codigo: "red" }; }, cliente: async () => null, buscarCobro: async () => ({ ok: false }), buscarDevolucion: async () => ({ ok: false }),
  async retener() { return { ok: false, codigo: "error", mensaje: { es: "", en: "" } }; },
};
const avisos = { avisar: async () => true, avisarNegocio: async () => true, avisarMuchos: async () => undefined };
const D = cargar("apps/web/lib/db.ts");
const S = {
  "apps/web/lib/db.ts": D, "apps/web/lib/pagos/pasarela.ts": { pasarela: P, esCobroRenta: (b) => b.endsWith("-cobro") }, "apps/web/lib/avisos.ts": avisos,
  "apps/web/lib/dinero-alertas.ts": { alertar: async () => undefined, cerrarAlertaSola: async () => undefined },
  "apps/web/lib/dias-especiales.ts": { cerradoElDia: () => false, diasEspeciales: async () => [], rangosDia: () => [] },
  "apps/web/lib/fecha-local.ts": { hoyEn: (z, d) => hoyCiudad(z, d) }, "apps/web/lib/vista-equipo.ts": { soloLectura: () => false }, "apps/web/lib/soporte-equipo.ts": {},
  "apps/web/lib/soporte.ts": { avisarCaso: async () => undefined }, "apps/web/lib/pagos/verificacion.ts": { pideVerificar: () => null }, "apps/web/lib/renovar-retencion.ts": {},
  "apps/web/lib/patrocinio.ts": { terminarRenovacionSuelta: async () => false, renovacionConsultada: async () => undefined }, "apps/web/lib/patrocinio-evento.ts": { renovacionConsultadaEvt: async () => undefined },
  "apps/web/lib/estimados.ts": {},
};
const CF = cargarApp("apps/web/lib/cobro-fuera.ts", S, { ref: REF }), PL = cargarApp("apps/web/lib/planes.ts", S, { ref: REF });
const MIRAR = CF.MIRAR_BANCO_MIN ?? null;

// ── Los datos: un negocio con cuenta de cobro, N planes con el mes esperando al banco, N rentas devueltas con los días tarde esperando, R cobros de verdad
// en camino (planes con su intención sin respuesta, sin verificación). Todo «hace 3 minutos» (el barrido de los cobros toma lo de más de 2).
const u = (await uno(`insert into users (phone, first_name, last_name) values ('+1570555' || lpad((floor(random() * 10000))::int::text, 4, '0') || '', 'Carga', 'Verif') on conflict do nothing returning id::text`))?.id
  ?? (await uno(`select id::text from users order by created_at limit 1`)).id;
const biz = `carga-vb-${marca}`;
await q(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', 'NEG-HOGAR', 'Carga verificaciones')`, [biz]);
await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [biz, `acct_sim_${biz}`]);
const pm = `pm_sim_visa_4242_${marca}`, h = (await uno(`select (now() at time zone 'America/New_York')::date::text as h`)).h;
const item = (await uno(`insert into items (business_id, name, price_cents, svc_kind, sell, status) values ($1, '{"es":"Plan carga","en":"Plan carga"}'::jsonb, 14900, 'plan', true, 'live') returning id::text`, [biz])).id;
const itemR = (await uno(`insert into items (business_id, module, name, price_cents, deposit_cents, stock_mode, stock_left, sell, status) values ($1, 'renta', '{"es":"Taladro carga","en":"Drill carga"}'::jsonb, 2500, 0, 'qty', 5, true, 'live') returning id::text`, [biz])).id;
const pis = [], reales = [];
async function plan(i, conVerif) {
  const num = `PL-V${marca}${i}`;
  const op = (await uno(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key) values ($1, 'plan', 'hzl', $2, $3, 'confirmed', '{"svc":{"es":"Plan carga","en":"Plan carga"}}'::jsonb, 14900, 14900, 'app', gen_random_uuid()) returning id::text`, [num, biz, u])).id;
  const id = (await uno(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method)
                         values ($1::bigint, $2, $3, 'hzl', $4::bigint, 14900, 2, 2, 540, 5, $5::date, null, $5::date, $6) returning id::text`, [op, biz, u, item, h, pm])).id;
  const idem = `plan-${id}-${h}-${marca}-i0`;
  const c = (await uno(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail, sent_at, attempts, last_error)
                        values ('plan', $1, $2, $3::bigint, $4, 'hzl', $5::uuid, 14900, 1192, $6, $7, $8, $9::jsonb, now(), 1, $10) returning id::text`,
    [id, `periodo-${h}`, op, biz, u, `acct_sim_${biz}`, pm, idem, JSON.stringify({ meta: { plan: num }, next: h, day: 5 }), conVerif ? "authentication_required" : "error"])).id;
  if (conVerif) { const pi = await verif(idem, op, "plan"); pis.push(pi); } else reales.push(c);
}
async function tarde(i) {
  const num = `T-V${marca}${i}`;
  const op = (await uno(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key) values ($1, 'rental', 'hzl', $2, $3, 'done', '{}'::jsonb, 5000, 5000, 0, 'app', gen_random_uuid()) returning id::text`, [num, biz, u])).id;
  const rid = (await uno(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method, status, out_at, back_at)
                          values ($1::bigint, $2, $3, 'hzl', $4::bigint, '{"es":"Taladro carga","en":"Drill carga"}'::jsonb, 2500, 0, 2, 5000, $5::date - 4, $5::date - 2, now() + interval '2 days', $6, 'back', now() - interval '4 days', now()) returning id::text`,
    [op, biz, u, itemR, h, pm])).id;
  const idem = `renta-${rid}-tarde-${marca}-i0`;
  await q(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail, sent_at, attempts, last_error)
           values ('renta', $1, 'tarde', $2::bigint, $3, 'hzl', $4::uuid, 5000, 400, $5, $6, $7, $8::jsonb, now(), 1, 'authentication_required')`,
    [rid, op, biz, u, `acct_sim_${biz}`, pm, idem, JSON.stringify({ meta: { rental: num }, que: "tarde" })]);
  pis.push(await verif(idem, op, "renta"));
}
async function verif(idem, op, kind) {
  const pi = `pi_carga_${marca}_${randomBytes(5).toString("hex")}`;
  await q(`insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, expires_at, operation_id) values ($1, $2, $3, $4::uuid, $5, 'hzl', $6, 14900, $7, now() + interval '11 hours', $8::bigint)`,
    [pi, `${idem}-cobro`, idem, u, biz, kind, pm, op]);
  abiertos.set(pi, "requires_action");
  return pi;
}
const t0 = Date.now();
for (let i = 0; i < N; i++) { await plan(i, true); await tarde(i); }
for (let i = 0; i < R; i++) await plan(N + i, false);
// «Hace 3 minutos» (sin disparadores en esta conexión: la app nunca escribe una intención con otra hora).
{ const c = await pool.connect(); try { await c.query("set session_replication_role = replica"); await c.query(`update offsession_charges set created_at = now() - interval '3 minutes' where idem_key like $1`, [`%-${marca}-i0`]); } finally { await c.query("set session_replication_role = default"); c.release(); } }
console.log(`verificaciones-barrido · código: ${REF ? `commit ${REF}` : "este árbol"} · ${N} planes y ${N} días tarde esperando al banco, ${R} cobros de verdad en camino · Stripe tarda ${MS} ms · MIRAR_BANCO_MIN: ${MIRAR ?? "no existe"} · datos en ${((Date.now() - t0) / 1000).toFixed(1)} s`);

const mias = new Set(pis);
async function vuelta(nombre) {
  const p0 = preguntas.filter((x) => mias.has(x)).length, t = Date.now();
  await PL.barrerPlanes();
  const tp = Date.now();
  await CF.barrerCobrosFuera();
  const n = preguntas.filter((x) => mias.has(x)).length - p0;
  const hechos = Number((await uno(`select count(*)::int as n from offsession_charges where id = any($1::bigint[]) and status = 'done'`, [reales])).n);
  console.log(`  ${nombre.padEnd(34)} preguntas a Stripe por las verificaciones: ${String(n).padStart(5)} (${(n / pis.length).toFixed(2)} por verificación) · vuelta ${((Date.now() - t) / 1000).toFixed(1)} s (planes ${((tp - t) / 1000).toFixed(1)} s, cobros fuera ${((Date.now() - tp) / 1000).toFixed(1)} s) · cobros de verdad hechos: ${hechos}/${R}`);
  return n;
}
for (let v = 1; v <= VUELTAS; v++) await vuelta(`vuelta ${v} (recién mirada)`);
await q(`update payment_actions set stripe_checked_at = now() - make_interval(mins => $2::int) where pi = any($1::text[])`, [pis, (MIRAR ?? 15) + 1]).catch(() => undefined);
await vuelta(`pasados ${(MIRAR ?? 15) + 1} min: una vuelta`);
await vuelta(`y la siguiente`);

// Lo de esta corrida queda cerrado (estados): las verificaciones vencidas, las intenciones rechazadas, los planes cancelados.
await q(`update payment_actions set status = 'vencida' where pi = any($1::text[]) and status = 'pendiente'`, [pis]);
await q(`update offsession_charges set status = 'failed', last_error = 'carga' where idem_key like $1 and status = 'pending'`, [`%-${marca}-i0`]);
await q(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where business_id = $1`, [biz]);
await q(`update businesses set status = 'closed' where id = $1`, [biz]).catch(() => undefined);
await D.db().end(); await pool.end();
