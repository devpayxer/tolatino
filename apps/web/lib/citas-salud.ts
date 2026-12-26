import "server-only";
import { sesionQueSigue } from "./salud-sesiones";
import { alSitio, preguntaMotivo, preguntaSeguro, sitioSalud, tipoSalud } from "./salud-tipo";
import { conOpciones, type GrupoPro } from "./pro-opciones";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { CONTROL_OK, CON_PRECIO_CATALOGO } from "./visible-publico";
import { textoParteFuera } from "./partes-vivas";
import { cifrar } from "./cifrado";
import { contexto, fecha, gente, huecos, ocupadas, type Ctx, type Hueco, type Persona, type Q } from "./citas";
import { db } from "./db";
import { usd } from "./dinero-comun";
import { ponerAcceso } from "./acceso-db";
import { aceptan, nombreSeguro, precioSalud, precioSinSeguro, esDesde, sinSeguroDe, type CatSeguro, type Clinica, type SeguroRef } from "./salud-compat";
import { herramientaSP } from "./salud-pro";
import { edadMinima } from "./catalogo-sub";
import { precioCambio, subioLoVisto, type Visto } from "./total-servicio";
import { EN, PLAZO_CITA } from "./plazo-negocio";
import { mesLleno, topeSolicitudes } from "./citas-tope";
import { citasSinTope } from "./plan";
import { historiaSalud } from "./salud-faltas";

/* El Booking de Doctores (Fase 4 · 4j · neg-salud-flow.js APP-NEG-SALUD-BOOKING: 1 Tu seguro + para quién + motivo → 2 Día y
   hora → 3 Revisa y envía). Usa el motor de citas (agenda de cada persona, candado por negocio). Lo propio:
   - Atienden solo profesionales con licencia VERIFICADA y que valga el día de la cita (S-58); si el consultorio todavía no tiene ni tuvo ninguna verificada, la cita es
     con el consultorio («Cualquiera») y lo decide recepción (decisión reversible, REVISION 4j).
   - El seguro es obligatorio (o «No tengo seguro»); se copia a la cita con si lo aceptan. Si no lo aceptan, la persona dice que paga sin seguro
     (pagoSin) o no hay cita; donde no atienden sin seguro, tampoco la hay (DO-1). Con un seguro que revisar nunca se confirma sola.
   - Sin tope de citas al mes en el plan gratis (GL-1): no se cuentan en free_quota_month.
   - Nada se cobra en la app: pay_mode 'local', depósito 0. El precio que se copia es una vista para el paciente.
   - Motivo (solo la clave) y nota (cifrada) van a op_private; nunca a operations, avisos ni reseñas. */
type Bi = { es: string; en: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/;
export const DIAS_S = 14;
export { filtroHoy };
export const MOTIVOS = ["nuevo", "seguimiento", "receta", "papeles", "chequeo"] as const;

async function servicio(c: Q, negocio: string, id: string) {
  return (await c.query<{ id: string; name: Bi; k: string; cents: number; dur: number; esc: boolean; ses: number | null; seg: string[]; gratis: boolean; opts: GrupoPro[]; who: string[]; subs: string[] | null }>(
    `select i.id::text, i.name, coalesce(i.svc_opts, '[]'::jsonb) as opts, coalesce(i.svc_kind, 'cons') as k, i.price_cents as cents, coalesce(i.duration_min, 30) as dur, coalesce((i.svc_attrs->>'esc')::boolean, false) as esc, (i.svc_attrs->>'ses')::int as ses, coalesce(array(select jsonb_array_elements_text(i.svc_attrs->'seg')), '{}') as seg, i.is_free as gratis,
            coalesce((select array_agg(s.member_id::text) from staff_services s where s.item_id = i.id), '{}') as who, (select b.subcategory_ids from businesses b where b.id = i.business_id) as subs
       from items i where i.id = $1::bigint and i.business_id = $2 and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}`, [id, negocio])).rows[0] ?? null;
}
/* El motor común de Doctores y Profesionales (4l reusa este): agenda de quien puede atender ese servicio por su licencia, día por día (`lic`, lib/citas.ts gente():
   null = el negocio no trabaja con licenciados), y que lo hace.
   PR-2a y S-58 · Quién puede tomar un servicio: UNA sola regla, la del motor que reserva y la de la ficha que ofrece el botón (guardián proSePuede). Quien recibe citas; si hay marcados en el
   servicio, ellos: se mira antes que la licencia, para que al vencerse la suya no lo tome otra persona que no lo hace. En Doctores, marcado solo a quien nunca tuvo licencia, lo toma quien la
   tiene; en Profesionales nadie más que los marcados. Y de esas, solo a quien hoy le vale. sinLic = hay a quién pedírsela y hoy no le vale a nadie. */
export function quienToma(G: Persona[], who: string[], cat: "NEG-SALUD" | "NEG-PRO"): { G: Persona[]; sinLic: boolean } {
  const R = G.filter((p) => p.recibe), W = R.filter((p) => who.includes(p.id));
  const T = who.length && (cat === "NEG-PRO" || W.some((p) => p.lic == null || p.lic >= 0)) ? W : R;
  return { G: T.filter((p) => p.lic == null || p.lic > 0), sinLic: T.some((p) => p.lic != null) && !T.some((p) => p.lic! > 0) };
}
/* Para la ficha y el panel: con una sola lectura, quién toma hoy cada servicio (la licencia, por servicio: cada trámite puede pedir su permiso). null = el negocio no tiene citas que
   ofrecer (apagadas, pausadas o con el tope del mes lleno). */
export async function tomanSP(negocio: string, cat: "NEG-SALUD" | "NEG-PRO"): Promise<((svc: string, who: string[]) => string[]) | null> {
  const c = db(), x = await contexto(c, negocio, [cat]);
  if (!x || !x.mods.includes("citas") || x.off.citas || x.off.svc) return null;
  if (x.plan !== "pro" && !citasSinTope(cat) && (await mesLleno(negocio, x.mes))) return null; // el mismo tope del mes que aplica al pedir
  const G = await gente(c, x), D = new Map<string, Map<string, number>>();
  for (const r of (await c.query<{ svc: string; id: string; n: number }>(`select i.id::text as svc, d.member_id::text as id, d.dias as n from items i cross join lateral dias_que_atiende($1, i.id, 1) d
      where i.business_id = $1 and i.module = 'svc' and i.removed_at is null and not i.is_extra`, [negocio])).rows) D.set(r.svc, (D.get(r.svc) ?? new Map<string, number>()).set(r.id, r.n));
  return (svc, who) => { const d = D.get(svc); return quienToma(G.map((p) => ({ ...p, lic: d ? d.get(p.id) ?? -1 : null })), who, cat).G.map((p) => p.id); };
}
export async function prepararSP(c: Q, negocio: string, svc: string, con: string, cat: "NEG-SALUD" | "NEG-PRO" = "NEG-SALUD") { return preparar(c, negocio, svc, con, cat); }
async function preparar(c: Q, negocio: string, svc: string, con: string, cat: "NEG-SALUD" | "NEG-PRO" = "NEG-SALUD") {
  const x = await contexto(c, negocio, [cat]);
  if (!x || !ID.test(svc)) return null;
  const s = await servicio(c, negocio, svc);
  if (!s || s.k === "walk") return null;
  const { G, sinLic } = quienToma(await gente(c, x, s.id), s.who, cat);
  const cand = con !== "any" && UUID.test(con) ? G.filter((p) => p.id === con) : G;
  return { x, s, G, cand, sinLic, occ: await ocupadas(c, x, null, con === "any") };
}
/* S-58 · Por qué ese día no se puede pedir, cuando es por la licencia de quien atiende. */
export const SIN_LICENCIA: Bi = { es: "Quien atiende este servicio no tiene su licencia al día para esa fecha. Elige un día antes o llama.", en: "The license of whoever provides this service is not current for that date. Pick an earlier day or call." };
const SIN_NADIE: Bi = { es: "Por ahora nadie con su licencia al día atiende este servicio en línea. Llama para preguntar.", en: "Right now nobody with a current license provides this service online. Call to ask." };
export const porLicencia = (P: { cand: Persona[]; sinLic: boolean }, i: number): Bi | null =>
  P.sinLic ? SIN_NADIE : P.cand.length && P.cand.every((p) => p.lic != null && i >= p.lic) ? SIN_LICENCIA : null;
/* Hoy, desde dentro de 1 hora (por video, 30 min). */
const filtroHoy = (x: Ctx, i: number, tele: boolean) => (h: Hueco) => i > 0 || h.m >= x.now + (tele ? 30 : 60);

export type HorasSalud = { dias: { i: number; ymd: string; dow: number; num: string; off: boolean; lleno: boolean }[]; sl: Hueco[]; sig: { i: number; m: number } | null; dur: number; nota?: Bi; tope?: Bi }; // tope: hasta qué día se reserva, cuando después vence la licencia de quien atiende
export async function horasSalud(negocio: string, svc: string, con: string, i0: number, cat: "NEG-SALUD" | "NEG-PRO" = "NEG-SALUD", remoto = false, elige: readonly unknown[] = []): Promise<HorasSalud | null> {
  const c = db(), P = await preparar(c, negocio, svc, con, cat);
  if (!P || (!P.cand.length && !P.sinLic)) return null;
  // PR-2b H2 · En Profesionales la opción elegida cambia cuánto dura: las horas que se enseñan son las de ese tiempo, el mismo que mira el envío.
  const O = cat === "NEG-PRO" ? conOpciones({ ...P.s, gov: 0 }, elige) : null;
  if (cat === "NEG-PRO" && !O) return null;
  const tele = P.s.k === "tele" || remoto, dur = O?.dur ?? Math.max(15, P.s.dur);
  const L = (k: number) => huecos(P.x, P.cand, k, dur, 0, P.occ).filter(filtroHoy(P.x, k, tele));
  const i = Math.max(0, Math.min(DIAS_S - 1, Math.floor(i0) || 0));
  const dias = Array.from({ length: DIAS_S }, (_, k) => { const ymd = fecha(P.x.hoy, k), H = L(k), off = !H.some((h) => h.free); return { i: k, ymd, dow: new Date(`${ymd}T12:00:00Z`).getUTCDay(), num: String(Number(ymd.slice(8))), off, lleno: off && H.length > 0 }; });
  const sl = L(i).map((h) => ({ ...h, who: undefined }));
  let sig: HorasSalud["sig"] = null;
  if (!sl.some((h) => h.free)) for (let k = i + 1; k < DIAS_S && !sig; k++) { const h = L(k).find((z) => z.free); if (h) sig = { i: k, m: h.m }; }
  const nota = sl.length ? null : porLicencia(P, i);
  // Los días de después salen apagados y no se tocan: se dice por qué debajo.
  const n = P.sinLic || !P.cand.length || P.cand.some((p) => p.lic == null) ? DIAS_S : Math.max(...P.cand.map((p) => p.lic!));
  const u = n > 0 && n < DIAS_S ? new Date(`${fecha(P.x.hoy, n - 1)}T12:00:00Z`) : null, dl = (l: string) => new Intl.DateTimeFormat(l, { day: "numeric", month: "long", timeZone: "UTC" }).format(u!);
  const tope = u ? { es: `Se reserva hasta el ${dl("es-US")}: ese día vence la licencia de quien atiende.`, en: `Bookings are open through ${dl("en-US")}: that day the license of whoever provides this service expires.` } : null;
  return { dias, sl, sig, dur, ...(nota ? { nota } : {}), ...(tope ? { tope } : {}) };
}
/* DO-3 · La lista de espera (lib/salud-espera.ts): cuántas citas de ese servicio caben todavía ese día, sin encimarse. null = ese día no se atiende (o ya no se pide en línea). */
export async function libresSalud(negocio: string, svc: string, con: string, ymd: string): Promise<{ libres: number } | null> {
  const P = await preparar(db(), negocio, svc, con);
  if (!P || !P.cand.length || !P.x.mods.includes("citas") || P.x.off.citas || P.x.off.svc) return null; // lo mismo que rechaza enviarCitaSalud
  const k = Math.round((Date.parse(ymd) - Date.parse(P.x.hoy)) / 864e5), dur = Math.max(15, P.s.dur);
  if (!(k >= 0 && k < DIAS_S)) return null;
  const H = huecos(P.x, P.cand, k, dur, 0, P.occ).filter(filtroHoy(P.x, k, P.s.k === "tele"));
  let libres = 0, fin = -1;
  for (const h of H) if (h.free && h.m >= fin) { libres++; fin = h.m + dur; }
  return H.length ? { libres } : null;
}

export type CitaSaludIn = { vistoGratis?: boolean; visto?: Visto | null; svc: string; con: string; i: number; m: number; seg: string; para: string; why?: string | null; nota?: string; interp?: boolean; sms?: boolean; pagoSin?: boolean; mayor?: boolean; clave: string };
type Res = { ok: true; numero: string; st: "pend" | "ok" } | { ok: false; msg: Bi; precio?: true; hora?: true; seguro?: true };
const no = (es: string, en: string, extra?: { hora?: true; precio?: true; seguro?: true }): Res => ({ ok: false, msg: { es, en }, ...extra });

export async function enviarCitaSalud(userId: string, negocio: string, f: CitaSaludIn, entorno: string): Promise<Res> {
  if (!UUID.test(String(f?.clave)) || !ID.test(String(f?.svc)) || !(f?.con === "any" || UUID.test(String(f?.con)))) return no("Revisa tu cita y vuelve a intentarlo.", "Check your visit and try again.");
  let para = ["yo", "hijo", "otro", "mascota"].includes(String(f.para)) ? String(f.para) : null;
  if (!para) return no("Elige para quién es.", "Choose who it is for.");
  let why = f.why == null || f.why === "" ? null : (MOTIVOS as readonly string[]).includes(String(f.why)) ? String(f.why) : null;
  const nota = String(f.nota ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 300);
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(nota)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const m = Math.floor(Number(f.m)), i = Math.floor(Number(f.i));
  if (!(m >= 0 && m < 1440 && i >= 0 && i < DIAS_S)) return no("Elige día y hora.", "Choose day and time.");
  const c = await db().connect();
  try {
    await c.query("begin");
    // Seguridad · S-02 · quien pide la cita, declarada desde el principio: su seguro (user_insurances) y lo privado (op_private) tienen RLS.
    await ponerAcceso(c, { usuario: userId });
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]); // Seguridad · S-65
    const ya = (await c.query<{ number: string; status: string }>(`select number, status from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
    if (ya) { await c.query("rollback"); return { ok: true, numero: ya.number, st: ya.status === "confirmed" ? "ok" : "pend" }; }
    { const cb = await llaveCambiada(c, userId, f.clave, "cita", negocio); if (cb) { await c.query("rollback"); return no(cb.es, cb.en); } } // Seguridad · S-65
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    const P = await preparar(c, negocio, f.svc, f.con);
    if (!P) { await c.query("rollback"); return no("Ese servicio no se reserva en línea.", "That service is not booked online."); }
    const { x, s } = P;
    // DO-2 · Qué se pregunta lo decide el tipo del negocio, no la pantalla: el motivo es de consultorio, y en el veterinario no hay seguro de salud ni «para quién».
    const tipo = tipoSalud(s.subs), conSeguro = preguntaSeguro(tipo);
    if (!preguntaMotivo(tipo)) why = null;
    if (conSeguro === (para === "mascota")) { if (conSeguro) { await c.query("rollback"); return no("Elige para quién es.", "Choose who it is for."); } para = "mascota"; }
    // La edad mínima del servicio (service_templates.age_min), por la única puerta de edad. Se confirma y no se guarda: es un dato más de la persona.
    const edadMin = conSeguro ? await edadMinima(negocio, [s.id], c) : 0;
    if (edadMin && para === "hijo") { await c.query("rollback"); return no(`Este servicio es solo para mayores de ${edadMin} años.`, `This service is only for people ${edadMin} or older.`); }
    if (edadMin && f.mayor !== true) { await c.query("rollback"); return no(`Confirma que la persona tiene ${edadMin} años o más.`, `Confirm the person is ${edadMin} or older.`); }
    const cambio = precioCambio(f.vistoGratis, s);
    if (cambio) { await c.query("rollback"); return no(cambio.es, cambio.en, { precio: true }); }
    if (!x.mods.includes("citas") || x.off.citas || x.off.svc) { await c.query("rollback"); return no(`${x.name} no toma citas en línea por ahora: llama ${alSitio(tipo)}.`, `${x.name} is not taking online visits right now: call ${sitioSalud(tipo, false)}.`); }
    const H = await herramientaSP(negocio, "salud", c);
    if (!H || H.rubro !== "salud") { await c.query("rollback"); return no("Ese lugar no está disponible.", "That place is not available."); }
    if (!conSeguro) H.sin = true; // en el veterinario no hay seguro que pedir
    const hist = await historiaSalud(c, userId, negocio);
    if (hist.debeLlamar) { await c.query("rollback"); return no(`No llegaste a ${H.faltas.veces} citas con ${x.name} en los últimos ${H.faltas.meses} meses. Para pedir otra, llama ${alSitio(tipo)}.`, `You missed ${H.faltas.veces} visits with ${x.name} in the last ${H.faltas.meses} months. To request another, call ${sitioSalud(tipo, false)}.`); }
    if (!H.nuevos && !hist.paciente) { await c.query("rollback"); return no("Por ahora solo atienden a quien ya fue antes.", "For now they only see people who have been there before."); }
    // Tu seguro: uno guardado en tu cuenta o «No tengo seguro». El servidor decide si lo aceptan.
    let seg: (SeguroRef & { last4: string | null }) | null = null;
    if (!conSeguro || f.seg === "none") seg = { kind: "none", insurer: null, plan: null, last4: null };
    else if (UUID.test(String(f.seg))) seg = (await c.query<SeguroRef & { last4: string | null }>(`select kind, insurer, plan, state as st, member_last4 as last4, (select i.name from insurers i where i.key = u.insurer and (i.state = u.state or u.state is null) order by i.state limit 1) as nombre from user_insurances u where id = $1::uuid and user_id = $2 and removed_at is null`, [f.seg, userId])).rows[0] ?? null;
    if (!seg) { await c.query("rollback"); return no("Agrega tu seguro o elige «No tengo seguro».", "Add your insurance or choose “No insurance”."); }
    const cat = (await c.query<CatSeguro>(`select key, kind, name, plans from insurers where state = $1`, [H.st])).rows;
    const cl: Clinica = { st: H.st, ins: H.ins, sin: H.sin, cash: H.cash, escala: H.escala };
    const it = { k: s.k, cents: s.cents, esc: s.esc, ses: s.ses, seg: s.seg, gratis: s.gratis, mascota: !conSeguro }, acc = aceptan(cl, seg);
    if (!acc && !H.sin) { await c.query("rollback"); return seg.kind === "none" ? no(`${x.name} no atiende sin seguro.`, `${x.name} does not see uninsured patients.`, { seguro: true }) : no(`${x.name} no acepta tu seguro y no atiende sin seguro. Elige otro seguro u otro lugar.`, `${x.name} does not take your insurance and does not see uninsured patients. Choose another insurance or another place.`, { seguro: true }); }
    const pagoSin = !acc && seg.kind !== "none" && !s.gratis; // lo gratis no tiene precio que elegir
    if (pagoSin && f.pagoSin !== true) { await c.query("rollback"); return no(`${x.name} no acepta tu seguro. Elige pagar el precio sin seguro u otro lugar.`, `${x.name} does not take your insurance. Choose to pay the uninsured price or another place.`, { seguro: true }); }
    const P0 = precioSalud(it, cl, seg, true), P1 = precioSalud(it, cl, seg, false);
    const frase = (es: boolean) => { const N = precioSinSeguro(it, es); return `${N.l}${N.s ? ` · ${N.s}` : ""}`; }; // la que queda si sigue sin seguro
    const dur = Math.max(15, s.dur);
    const lic = porLicencia(P, i);
    if (lic) { await c.query("rollback"); return no(lic.es, lic.en, { hora: true }); }
    const h = huecos(x, P.cand, i, dur, 0, P.occ).filter(filtroHoy(x, i, s.k === "tele")).find((z) => z.m === m);
    if (!h?.free || !h.who) { await c.query("rollback"); return no("Esa hora ya no está libre. Elige otra.", "That time is no longer open. Pick another.", { hora: true }); }
    const tope = await topeSolicitudes(c, userId, x);
    if (tope) { await c.query("rollback"); return { ok: false, msg: tope }; }
    // Lo que paga sin seguro (null = el consultorio no lo dijo). Nada se cobra en la app: con seguro, o sin precio dicho, el total queda en 0 y la pantalla enseña el texto.
    // DO-7 · El precio del paquete es de todas sus sesiones: solo la primera lo lleva.
    const ses = s.k === "pack" && s.ses ? await sesionQueSigue(c, userId, negocio, s.id, s.ses, para, (await c.query<{ t: number }>(`select extract(epoch from ($1::date + make_interval(mins => $2::int)) at time zone $3)::float8 as t`, [fecha(x.hoy, i), m, x.tz])).rows[0]!.t) : null, sigue = !!ses?.sigue;
    const sinSeg = sigue ? null : sinSeguroDe(it), total = acc ? 0 : sinSeg ?? 0;
    // Lo que vio es el precio del paquete, también en las sesiones que no lo suman: se compara con ese, no con lo que lleva esta cita.
    const dice = sinSeguroDe(it), visto = f.visto?.total ?? 0, subio = !acc && dice === null && visto > 0
      ? { es: `Algo cambió mientras reservabas: el consultorio ya no dice el precio (viste ${usd(visto)}). No se envió nada. Si estás de acuerdo, envíala otra vez.`, en: `Something changed while you were booking: the clinic no longer lists the price (you saw ${usd(visto)}). Nothing was sent. If you agree, send it again.` }
      : subioLoVisto(f.visto, { total: acc ? 0 : dice ?? 0 });
    if (subio) { await c.query("rollback"); return no(subio.es, subio.en, { precio: true }); }
    // Con un seguro que revisar, la cita espera al consultorio aunque confirme solo: «confirmada» no se dice de algo que nadie miró.
    const auto = x.pol.auto && !acc, ymd = fecha(x.hoy, i);
    const numero = `C-${(await c.query<{ n: string }>(`select nextval('operations_appt_seq')::text as n`)).rows[0]!.n}`;
    const det = {
      ...(s.gratis ? { gratis: true } : {}), ...(esDesde(it) ? { esc: true } : {}), rubro: "salud", svc: s.name, svcId: s.id, k: s.k, tele: s.k === "tele", para, ...(tipo !== "consulta" ? { tipo } : {}), sms: f.sms !== false, cualquiera: f.con === "any",
      seguro: { kind: seg.kind, insurer: seg.insurer, plan: seg.plan, last4: seg.last4, acepta: acc, ...(pagoSin ? { pagoSin: true } : {}), nombre: { es: nombreSeguro(seg, cat, true, H.st), en: nombreSeguro(seg, cat, false, H.st) } },
      ...(s.k === "pack" && s.ses ? { ses: s.ses } : {}), precio: { es: `${P0.l}${P0.s ? ` · ${P0.s}` : ""}`, en: `${P1.l}${P1.s ? ` · ${P1.s}` : ""}` }, precioSin: { es: frase(true), en: frase(false) }, sinSeg, sinid: H.sinid,
    };
    const op = (await c.query<{ id: string }>(
      `${PLAZO_CITA("$3", EN("$7", "$8", "$9"))}
       insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, buffer_min, customer_note, details,
                               subtotal_cents, total_cents, deposit_cents, pay_mode, respond_by, answer_from, answer_h, confirmed_at, answered_at, free_quota_month, client_key, is_test)
       values ($1, 'appointment', $2, $3, $4, $5, $6, ($7::date + make_interval(mins => $8::int)) at time zone $9, $10, 0, null, $11::jsonb,
               $12, $12, 0, 'local', case when $6 = 'pending' then (select vence from z) end, case when $6 = 'pending' then (select abre from z) end, case when $6 = 'pending' then (select horas from z) end,
               case when $6 = 'confirmed' then now() end, case when $6 = 'confirmed' then now() end, $13, $14, $15) returning id::text`,
      [numero, x.city, x.id, userId, h.who, auto ? "confirmed" : "pending", ymd, m, x.tz, dur, JSON.stringify(det), total, null, f.clave, entorno !== "produccion"])).rows[0]!.id;
    await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2, $3::jsonb, 1, $4, $4, 0, '[]'::jsonb)`, [op, s.id, JSON.stringify(s.name), total]);
    // Lo privado: motivo (clave) y nota cifrada. Nunca en operations. E5 (BM) · op_private tiene RLS: la escribe quien pide la cita (declarada arriba).
    await c.query(`insert into op_private (operation_id, reason, note_enc, interp) values ($1::bigint, $2, $3, $4)`, [op, why, nota ? cifrar(nota) : null, f.interp === true]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'sent', 'user', $2)`, [op, userId]);
    await c.query(`delete from health_waits where user_id = $1 and business_id = $2 and day = $3::date`, [userId, x.id, ymd]); // DO-3 · ya tiene su cita ese día: deja de esperar
    if (auto) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1, 'accepted', 'system', $2::jsonb)`, [op, JSON.stringify({ es: "Confirmada al instante", en: "Confirmed instantly" })]);
    await cerrarLlave(c, userId, f.clave, "cita", negocio, { numero }); // Seguridad · S-65
    await c.query("commit");
    return { ok: true, numero, st: auto ? "ok" : "pend" };
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    const fuera = textoParteFuera(e, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw e;
  } finally {
    c.release();
  }
}

/* Avisos al enviar (neutros: sin consultorio ni servicio). */
export async function avisarCitaSalud(numero: string) {
  const o = (await db().query<{ biz: string; uid: string; st: string; dia: string; dia_en: string; hora: string; resp: number }>(
    `select o.business_id as biz, o.user_id::text as uid, o.status as st, to_char(o.scheduled_at at time zone c.timezone, 'FMDD/FMMM') as dia, to_char(o.scheduled_at at time zone c.timezone, 'FMMM/FMDD') as dia_en, to_char(o.scheduled_at at time zone c.timezone, 'FMHH12:MI AM') as hora,
            coalesce(p.response_min, 30) as resp
       from operations o join cities c on c.id = o.city_id left join booking_policies p on p.business_id = o.business_id where o.number = $1 and o.kind = 'appointment'`, [numero]).catch(() => ({ rows: [] }))).rows[0];
  if (!o) return;
  const { avisar, avisarNegocio } = await import("./avisos");
  await avisarNegocio(o.biz, "biz_sal_cita", { dia: { es: o.dia, en: o.dia_en }, hora: o.hora, min: o.resp, ...(await (await import("./plazo-negocio")).venceDeAviso(numero)) }, { href: `/panel/${o.biz}/hoy?det=cita:${numero}`, ref: ["appointment", numero] });
  if (o.st === "confirmed") await avisar(o.uid, "sal_cita_ok", { dia: { es: o.dia, en: o.dia_en }, hora: o.hora }, { href: `/cita/${numero}`, ref: ["appointment", numero] });
}
