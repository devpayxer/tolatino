import "server-only";
import { alDia, OPERACION_DELICADA } from "./delicado-equipo";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { categoriasDrive, limitesDrive, type CategoriasDrive, type LimitesDrive } from "./drive-dinero";
import { modoDrive } from "./drive-proveedor";
import { cambiarFlag, type Cambio } from "./sistema/flags";
import { esSuNegocio, susNegocios } from "./su-persona";
import { CULPA_DE } from "./drive-dinero-calculo";

/* 9dd-8 · Super Admin › DoorDash (plan docs/diseno/plan/doordash-drive.md §1.5 y §9). LO QUE LEE y las dos acciones que no tienen puerta propia en
   lib/drive-staff.ts (pausar o reanudar Drive a un negocio y el interruptor «DoorDash para cocinas de casa»). Los límites de la ciudad los guarda
   nuevosLimitesDrive (lib/drive-dinero.ts: permiso de dinero, ciudad del rol, motivo de 3 a 200 y auditoría en la misma transacción); cancelar, volver a
   pedir y los recobros, la puerta de lib/drive-staff.ts. Aquí no se mueve dinero ni se toca el despacho: leer, y dos cambios de configuración con motivo.
   · Todo lo que se lee se acota a las ciudades que ve quien mira (s.cities); lo que se cambia, a las de su rol (s.ciudadesRol, como las puertas de Drive).
   · Pausar Drive a un negocio es un CANDADO del equipo (0430): una fila en drive_business_pauses (solo inserción, con quién, motivo y ciudad) y la auditoría
     «drive.pausar» en la MISMA transacción, con el negocio bloqueado. La base lo hace valer (drive_puede_negocio: ni la regla del negocio con DoorDash
     encendido, ni el reparto congelado, ni la entrega, ni el despacho); el negocio no lo levanta desde su panel. Reanudar es otra fila (paused = false);
     la regla del negocio no se toca: vuelve a regir la que tenía. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const ID = /^\d{1,18}$/;
const CONTROL = new RegExp("[\\u0000-\\u001F\\u007F-\\u009F\\u200B-\\u200F\\u2028-\\u202E\\u2060-\\u2069\\uFEFF]", "g");
const limpiar = (t: unknown) => (typeof t === "string" ? t : "").replace(CONTROL, " ").replace(/\s+/g, " ").trim();
const ISO = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const QUIEN = (u: string) => `coalesce(nullif(trim(coalesce(${u}.first_name, '') || ' ' || left(coalesce(${u}.last_name, ''), 1)), ''), '—')`;
const FINAL = `('delivered', 'returned', 'cancelled', 'quote_rejected')`;
export const POR_PAGINA_DRIVE = 30;

/* ── Las ciudades ── */
export type CiudadDrive = { id: string; nombre: string; abierta: boolean; drive: boolean };
export async function ciudadesDrive(s: Staff): Promise<CiudadDrive[]> {
  return (await db().query<CiudadDrive>(
    `select c.id, c.name as nombre, c.status in ('on', 'beta') as abierta, flag_en_ciudad('reparto.drive', c.id) as drive
       from cities c where $1::text[] = '{}' or c.id = any ($1::text[]) order by c.sort, c.name`, [s.cities])).rows;
}
const enAlcance = (s: Staff, ciudad: string) => !s.cities.length || s.cities.includes(ciudad);
const enRol = (s: Staff, ciudad: string) => !s.ciudadesRol.length || s.ciudadesRol.includes(ciudad);

/* ── Repartidores › DoorDash (por ciudad) ── */
export type Pausado = { negocio: string; nombre: string; desde: string; quien: string; motivo: string };
export type VistaDriveCiudad = {
  ciudad: { id: string; nombre: string; abierta: boolean };
  limites: LimitesDrive & { id: string | null };
  techos: { clienteMin: [number, number]; topeMax: [number, number]; pedidoMin: [number, number]; pedidoMax: [number, number]; millasMax: [number, number]; esperaMin: [number, number] };
  historial: { id: string; cuando: string; quien: string; motivo: string; v: LimitesDrive; cat: CategoriasDrive | null }[];
  /* 9dd-4: quién puede usar DoorDash en la ciudad. `opciones` = las familias con Pedidos; `subOpciones` = las subcategorías que se pueden cerrar
     (las de fábrica —licorería, cerveza y vino, tabaquería, vape— y las que ya estén cerradas). */
  categorias: CategoriasDrive & { opciones: { id: string; es: string; en: string }[]; subOpciones: { id: string; es: string; en: string }[] };
  drive: boolean;            // «reparto.drive» en esta ciudad (el interruptor vive en Sistema › Flags)
  cocinasCasa: boolean;      // en POSITIVO: true = DoorDash lleva las cocinas de casa (el interruptor de la base, «sin_cocinas_casa», está apagado)
  conexion: { modo: "drive" | "simulador" | "apagado"; prueba: { ok: boolean; resultado: string; at: string } | null; negocios: { ok: number; pendientes: number; fallidos: number } };
  pausados: Pausado[];
  puede: { limites: boolean; cocinas: boolean; pausar: boolean; probar: boolean };
};
export const TECHOS_DRIVE: VistaDriveCiudad["techos"] = { clienteMin: [0, 2000], topeMax: [0, 1500], pedidoMin: [0, 50000], pedidoMax: [1000, 100000], millasMax: [1, 15], esperaMin: [0, 30] };

export async function vistaDriveCiudad(s: Staff, ciudad: string): Promise<VistaDriveCiudad | null> {
  if (!s.puede("plan", "ver") || !enAlcance(s, ciudad)) return null;
  const c = (await db().query<{ id: string; nombre: string; abierta: boolean; drive: boolean; sin: boolean }>(
    `select id, name as nombre, status in ('on', 'beta') as abierta, flag_en_ciudad('reparto.drive', id) as drive, flag_en_ciudad('reparto.drive_sin_cocinas_casa', id) as sin
       from cities where id = $1`, [ciudad])).rows[0];
  if (!c) return null;
  const [lim, hist, prueba, tiendas, pausados, cat, opc] = await Promise.all([
    limitesDrive(db(), ciudad),
    db().query<{ id: string; cuando: string; quien: string; motivo: string; a: number; b: number; d: number; e: number; f: number; g: number; cs: string[] | null; bs: string[] | null }>(
      `select r.id::text, ${ISO("r.created_at")} as cuando, ${QUIEN("u")} as quien, r.reason as motivo, r.customer_min_cents as a, r.business_cap_max_cents as b,
              r.order_min_cents as d, r.order_max_cents as e, r.max_miles as f, r.team_wait_min as g, r.categories as cs, r.blocked_subcategories as bs
         from drive_city_rules r left join users u on u.id = r.created_by where r.city_id = $1 order by r.id desc limit 12`, [ciudad]),
    db().query<{ ok: boolean; resultado: string; at: string }>(
      `select ok, result as resultado, ${ISO("at")} as at from store_secret_checks where kind = 'doordash_developer_id' order by store_secret_checks.at desc, id desc limit 1`).catch(() => ({ rows: [] as { ok: boolean; resultado: string; at: string }[] })),
    db().query<{ ok: number; pendientes: number; fallidos: number }>(
      `select count(*) filter (where status = 'ok')::int as ok, count(*) filter (where status = 'pending')::int as pendientes, count(*) filter (where status = 'failed')::int as fallidos
         from drive_stores where city_id = $1`, [ciudad]),
    pausadosDe(ciudad),
    categoriasDrive(db(), ciudad),
    db().query<{ id: string; es: string; en: string; sub: boolean }>(
      `select id, name->>'es' as es, coalesce(name->>'en', name->>'es') as en, false as sub from categories where status = 'on' and allowed_modules ? 'pedidos'
       union all
       select id, name->>'es', coalesce(name->>'en', name->>'es'), true from subcategorias_vivas
        where id = any(array['NEG-MERC-21','NEG-MERC-22','NEG-MERC-23','NEG-MERC-24'] || coalesce((select bloqueadas from drive_categorias($1)), '{}'))
       order by 4, 1`, [ciudad]),
  ]);
  return {
    ciudad: { id: c.id, nombre: c.nombre, abierta: c.abierta }, limites: lim, techos: TECHOS_DRIVE,
    historial: hist.rows.map((h) => ({ id: h.id, cuando: h.cuando, quien: h.quien, motivo: h.motivo, v: { clienteMin: h.a, topeMax: h.b, pedidoMin: h.d, pedidoMax: h.e, millasMax: h.f, esperaMin: h.g }, cat: h.cs && h.bs ? { categorias: h.cs, bloqueadas: h.bs } : null })),   // null: versión de antes de 0424 (sin listas)
    categorias: { ...cat, opciones: opc.rows.filter((o) => !o.sub).map(({ id, es, en }) => ({ id, es, en })), subOpciones: opc.rows.filter((o) => o.sub).map(({ id, es, en }) => ({ id, es, en })) },
    drive: c.drive, cocinasCasa: !c.sin,
    conexion: { modo: modoDrive(), prueba: prueba.rows[0] ?? null, negocios: tiendas.rows[0] ?? { ok: 0, pendientes: 0, fallidos: 0 } },
    pausados,
    puede: { limites: s.puede("plan", "aprobar") && s.puede("tx", "aprobar") && enRol(s, ciudad), cocinas: s.puede("sys", "editar") && enRol(s, ciudad),
      pausar: s.puede("tx", "aprobar") && enRol(s, ciudad), probar: s.role === "admin" && s.puede("integ", "ver") },
  };
}

/* ── Pausar o reanudar Drive a un negocio (el candado del equipo, 0430) ── */
/* Los negocios de la ciudad cuya ÚLTIMA fila de pausa es «pausado». */
async function pausadosDe(ciudad: string): Promise<Pausado[]> {
  return (await db().query<Pausado>(
    `select b.id as negocio, b.name as nombre, ${ISO("p.created_at")} as desde, ${QUIEN("u")} as quien, p.reason as motivo
       from drive_business_pauses p join businesses b on b.id = p.business_id left join users u on u.id = p.created_by
      where p.city_id = $1 and p.paused and p.id = (select max(x.id) from drive_business_pauses x where x.business_id = p.business_id)
      order by p.id desc limit 50`, [ciudad])).rows;
}
export async function pausaDe(negocio: string): Promise<{ desde: string; quien: string; motivo: string } | null> {
  const r = (await db().query<{ desde: string; quien: string; motivo: string; paused: boolean }>(
    `select ${ISO("p.created_at")} as desde, ${QUIEN("u")} as quien, p.reason as motivo, p.paused
       from drive_business_pauses p left join users u on u.id = p.created_by where p.business_id = $1 order by p.id desc limit 1`, [negocio])).rows[0];
  return r?.paused ? { desde: r.desde, quien: r.quien, motivo: r.motivo } : null;
}

async function puedeNegocio(s: Staff, negocio: string): Promise<{ ok: true; ciudad: string; id: string } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para pausar DoorDash (es el permiso de dinero).", "You don't have permission to pause DoorDash (it's the money permission).");
  // El id que se mira es el MISMO con el que se escribe (p.id): nada de comprobar uno y pausar otro.
  const b = (await db().query<{ ciudad: string; id: string }>(`select city_id as ciudad, id from businesses where id = $1`, [String(negocio ?? "").slice(0, 80)])).rows[0];
  if (!b) return no("Ese negocio no existe.", "That business does not exist.");
  if (!enRol(s, b.ciudad)) return no("Esa ciudad no es de tu rol.", "That city isn't in your role.");
  // Nadie del equipo cambia lo de su propio negocio (guardián equipoNoActuaSobreSuNegocio).
  if (await esSuNegocio(db(), s.id, b.id)) return no("Ese negocio es tuyo: lo cambia otra persona del equipo.", "That business is yours: someone else on the team changes it.");
  return { ok: true, ciudad: b.ciudad, id: b.id };
}
/* Cancelar, volver a pedir y reintentar el recobro de un pedido de SU propio negocio los decide otra persona del equipo (guardián equipoNoActuaSobreSuNegocio):
   se pregunta por el negocio del pedido ANTES de llamar a la puerta de lib/drive-staff.ts. null = no es suyo, sigue. */
export async function pedidoDeSuNegocio(s: Staff, opId: string): Promise<Bi | null> {
  const negocio = (await db().query<{ negocio: string }>(`select business_id as negocio from operations where id = entero_o_nulo($1)`, [String(opId ?? "").slice(0, 20)])).rows[0]?.negocio;
  if (!negocio) return null;
  if (await esSuNegocio(db(), s.id, negocio)) return { es: "Ese pedido es de un negocio tuyo: lo cambia otra persona del equipo.", en: "That order belongs to a business of yours: someone else on the team changes it." };
  return null;
}
export async function entregaDeSuNegocio(s: Staff, entrega: string): Promise<Bi | null> {
  const negocio = (await db().query<{ negocio: string }>(`select business_id as negocio from drive_deliveries where id = entero_o_nulo($1)`, [String(entrega ?? "").slice(0, 20)])).rows[0]?.negocio;
  if (!negocio) return null;
  if (await esSuNegocio(db(), s.id, negocio)) return { es: "Esa entrega es de un negocio tuyo: la libera otra persona del equipo.", en: "That delivery belongs to a business of yours: someone else on the team releases it." };
  return null;
}
const motivoDe = (t: unknown) => { const m = limpiar(t); return m.length >= 3 && m.length <= 200 ? m : null; };

/* Una fila de pausa (paused = true) o de reanudación (false), con su auditoría en la MISMA transacción y el negocio bloqueado (la misma llave que la base,
   drive_business_pauses_antes): dos personas a la vez no dejan dos pausas, y la que llega segunda lee «ya estaba». */
async function cambiarPausa(s: Staff, negocio: string, ciudad: string, pausar: boolean, m: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  try {
    return await tx(async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtext('drive-pausa:' || $1))`, [negocio]);
      const hoy = (await c.query<{ p: boolean; modo: string | null }>(`select drive_pausado($1) as p, (drive_regla_negocio($1)).drive_mode as modo`, [negocio])).rows[0]!;
      if (hoy.p === pausar) return pausar ? no("Este negocio ya tiene DoorDash en pausa.", "This business already has DoorDash paused.") : no("Este negocio no está pausado por el equipo.", "This business is not paused by the team.");
      const id = (await c.query<{ id: string }>(
        `insert into drive_business_pauses (business_id, city_id, paused, reason, created_by) select b.id, b.city_id, $2, $3, $4::uuid from businesses b where b.id = $1 returning id::text`,
        [negocio, pausar, m, s.id])).rows[0]!.id;
      await auditar(c, { actor: s.id, action: pausar ? "drive.pausar" : "drive.reanudar", targetKind: "business", targetId: negocio, city: ciudad,
        before: { pausado: hoy.p, modo: hoy.modo }, after: { pausado: pausar, fila: id }, reason: m });
      return { ok: true as const };
    });
  } catch (x) {
    if ((x as { hint?: string })?.hint === "drive_pausa_igual") return pausar ? no("Este negocio ya tiene DoorDash en pausa.", "This business already has DoorDash paused.") : no("Este negocio no está pausado por el equipo.", "This business is not paused by the team.");
    throw x;
  }
}

export async function pausarDriveNegocio(s: Staff, negocio: string, motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const p = await puedeNegocio(s, negocio);
  if (!p.ok) return p;
  const m = motivoDe(motivo);
  if (!m) return no("Escribe por qué se pausa (de 3 a 200 letras).", "Write why it is paused (3 to 200 characters).");
  return cambiarPausa(s, p.id, p.ciudad, true, m);
}

export async function reanudarDriveNegocio(s: Staff, negocio: string, motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const p = await puedeNegocio(s, negocio);
  if (!p.ok) return p;
  const m = motivoDe(motivo);
  if (!m) return no("Escribe por qué se reanuda (de 3 a 200 letras).", "Write why it is resumed (3 to 200 characters).");
  return cambiarPausa(s, p.id, p.ciudad, false, m);
}

/* ── «DoorDash para cocinas de casa» (por ciudad) ──
   La clave de la base está al revés: «reparto.drive_sin_cocinas_casa» ENCENDIDA en una ciudad = DoorDash NO lleva cocinas de casa ahí (apagada de fábrica,
   como todo interruptor del reparto). El Super Admin lo ve en POSITIVO («DoorDash lleva cocinas de casa»: encendido = la clave apagada para esa ciudad).
   Lo que se calcula aquí es el alcance nuevo de la clave para que SOLO esa ciudad cambie y las demás queden como estaban. */
export const CLAVE_SIN_COCINAS = "reparto.drive_sin_cocinas_casa";
export function alcanceSinCocinas(a: { enabled: boolean; scope: "all" | "city" | "percent"; cities: string[] }, ciudad: string, bloquear: boolean, todas: string[]): Cambio | null {
  // Solo «todas» o «por ciudad» encendido bloquean a alguien (por porcentaje la base no la lee: flag_en_ciudad).
  const hoy = a.enabled && (a.scope === "all" || (a.scope === "city" && a.cities.includes(ciudad)));
  if (hoy === bloquear) return null;
  const bloqueadas = new Set(a.enabled ? (a.scope === "all" ? todas : a.scope === "city" ? a.cities : []) : []);
  if (bloquear) bloqueadas.add(ciudad); else bloqueadas.delete(ciudad);
  const lista = todas.filter((x) => bloqueadas.has(x));
  if (!lista.length) return { enabled: false, scope: "all", cities: [], percent: 100 };
  return lista.length === todas.length ? { enabled: true, scope: "all", cities: [], percent: 100 } : { enabled: true, scope: "city", cities: lista, percent: 100 };
}
export async function cambiarCocinasCasa(s: Staff, ciudad: string, permitir: boolean, motivo: string): Promise<{ ok: true; msg: Bi } | { ok: false; msg: Bi }> {
  if (!s.puede("sys", "editar")) return no("Tu rol no cambia los interruptores.", "Your role cannot change flags.");
  if (!enRol(s, ciudad)) return no("Esa ciudad no es de tu rol.", "That city isn't in your role.");
  const m = motivoDe(motivo);
  if (!m) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");
  const f = (await db().query<{ enabled: boolean; scope: "all" | "city" | "percent"; cities: string[]; percent: number }>(`select enabled, scope, cities, percent from feature_flags where key = $1`, [CLAVE_SIN_COCINAS])).rows[0];
  if (!f) return no("Ese interruptor no existe.", "That flag does not exist.");
  const todas = (await db().query<{ id: string }>(`select id from cities order by id`)).rows.map((x) => x.id);
  if (!todas.includes(ciudad)) return no("Esa ciudad no existe.", "That city doesn't exist.");
  const c = alcanceSinCocinas(f, ciudad, !permitir, todas);
  if (!c) return { ok: true, msg: { es: "Ya estaba así.", en: "It was already like that." } };
  // Con el estado que se leyó (f): si otra persona cambió la clave entre medias (otra ciudad, a la vez), no se pisa su cambio con una lista vieja.
  const r = await cambiarFlag(s, CLAVE_SIN_COCINAS, c, `${ciudad}: ${permitir ? "DoorDash lleva cocinas de casa" : "DoorDash no lleva cocinas de casa"}. ${m}`.slice(0, 300), f);
  return r.ok ? { ok: true, msg: { es: permitir ? "DoorDash lleva las cocinas de casa en esta ciudad." : "DoorDash ya no lleva cocinas de casa en esta ciudad.", en: permitir ? "DoorDash carries home kitchens in this city." : "DoorDash no longer carries home kitchens in this city." } } : r;
}

/* Seguridad · S-99 · Una entrega de una operación reservada: ni el número del pedido ni la hora. Se identifica por la referencia de su entrega. */
/* `dia`: el de `cuando` en la ciudad de la fila (lo pone la consulta); no sale hacia la pantalla. */
const sinNumero = <T extends { reservado: boolean; numero: string | null; cuando?: string; dia?: string | null }>({ dia, ...y }: T): T => { const x = y as unknown as T; return x.reservado ? { ...x, numero: "", ...(x.cuando && dia ? { cuando: alDia(dia) } : {}) } : x; };
/* ── Operación en vivo ── */
export type EstadoVivo = "activas" | "soporte" | "terminadas" | "todas";
export type FilaVivo = {
  tz: string; reservado: boolean;   // S-99 · sin número ni seguimiento, y con la hora al día: se nombra por su entrega
  id: string; opId: string; numero: string; negocio: string; negocioId: string; ciudad: string; estado: string; intento: number; dasher: string | null; vehiculo: string | null; seguir: string | null;
  recoge: string | null; entrega: string | null; soporte: string | null; soporteDesde: string | null; cancelo: string | null; motivoCancel: string | null; costo: number | null; propina: number | null;
  creada: string; cambio: string; puedeCancelar: boolean; puedeVolver: boolean;
  /* 23 dic (doordash-culpas) · Recogido y no entregado: el equipo decide qué pasó. Entregado: puede devolver por culpa de DoorDash. Cerrada: puede anotar su crédito. */
  puedeResolver: boolean; puedeDevolver: boolean; puedeCreditar: boolean;
  cuentas: { como: string | null; devuelto: number; porDoorDash: number; credito: number; porReclamar: number } | null;
  /* «DoorDash confirmó que no la tiene» (lib/drive-liberar.ts, dos firmas): quién más del equipo puede firmar y la firma que ya hay (de las últimas 24 h y posterior a la entrada en soporte). */
  puedeLiberar: boolean; firmantes: { id: string; nombre: string }[];
  firma: { quien: string; quienId: string; para: string; paraId: string | null; desde: string; mia: boolean; suya: boolean } | null;
};
export type VivoDrive = { filas: FilaVivo[]; mas: string | null; cuentas: Record<string, number>; soporte: number };
const FILTRO_VIVO: Record<EstadoVivo, string> = {
  activas: `d.status not in ${FINAL}`,
  soporte: `d.support_at is not null and d.support_reason is distinct from 'huerfana_cancelada' and (d.status not in ${FINAL} or d.support_reason like 'huerfana:%' or (d.accepted_at is not null and not exists (select 1 from drive_closures k where k.delivery_id = d.id)))`,
  terminadas: `d.status in ${FINAL}`,
  todas: `true`,
};
export const leerEstadoVivo = (x: unknown): EstadoVivo => (x === "soporte" || x === "terminadas" || x === "todas" ? x : "activas");
export async function operacionVivoDrive(s: Staff, f: { ciudad: string | null; estado: EstadoVivo; despues: string | null }): Promise<VivoDrive | null> {
  if (!s.puede("tx", "ver")) return null;
  const cs = f.ciudad ? (enAlcance(s, f.ciudad) ? [f.ciudad] : []) : s.cities;
  if (f.ciudad && !cs.length) return null;
  const despues = f.despues && ID.test(f.despues) ? f.despues : null;
  const [L, C] = await Promise.all([
    db().query<Omit<FilaVivo, "puedeCancelar" | "puedeVolver" | "puedeLiberar" | "puedeResolver" | "puedeDevolver" | "puedeCreditar" | "cuentas" | "firmantes" | "firma"> & { vivoOtro: boolean; opEstado: string; ultimo: boolean; recogida: boolean; detalle: string | null; como: string | null; devCierre: number; ayuda: number; credito: number; creadaDia: string; cambioDia: string; soporteDia: string | null }>(
      `select d.id::text, ${OPERACION_DELICADA("o")} as reservado, d.operation_id::text as "opId", o.number as numero, b.name as negocio, d.business_id as "negocioId", d.city_id as ciudad, zona_ciudad(d.city_id) as tz, d.status as estado, d.attempt as intento,
              d.dasher_name as dasher, d.dasher_vehicle as vehiculo, d.tracking_url as seguir, ${ISO("d.pickup_eta")} as recoge, ${ISO("d.dropoff_eta")} as entrega,
              d.support_reason as soporte, ${ISO("d.support_at")} as "soporteDesde", d.cancelled_by as cancelo, d.cancel_reason as "motivoCancel",
              case when d.accepted_at is not null then d.fee_cents + d.tax_cents end as costo, d.tip_cents as propina, ${ISO("d.created_at")} as creada, ${ISO("d.updated_at")} as cambio,
              to_char(d.created_at at time zone zona_ciudad(d.city_id), 'YYYY-MM-DD') as "creadaDia", to_char(d.updated_at at time zone zona_ciudad(d.city_id), 'YYYY-MM-DD') as "cambioDia", to_char(d.support_at at time zone zona_ciudad(d.city_id), 'YYYY-MM-DD') as "soporteDia",
              o.status_detail as detalle, k.closing as como, coalesce(k.customer_refund_cents, 0) as "devCierre",
              coalesce((select sum(l.amount_cents) from drive_ledger l where l.delivery_id = d.id and l.kind = 'absorbed' and l.idem_key like 'drive-ayuda-%'), 0)::int as ayuda,
              coalesce((select sum(l.amount_cents) from drive_ledger l where l.delivery_id = d.id and l.kind = 'credit'), 0)::int as credito,
              o.status as "opEstado", d.picked_up_at is not null as recogida, d.id = (select max(x.id) from drive_deliveries x where x.operation_id = d.operation_id) as ultimo,
              exists (select 1 from drive_deliveries x where x.operation_id = d.operation_id and x.status not in ${FINAL}) as "vivoOtro"
         from drive_deliveries d join operations o on o.id = d.operation_id join businesses b on b.id = d.business_id left join drive_closures k on k.delivery_id = d.id
        where ($1::text[] = '{}' or d.city_id = any ($1::text[])) and ${FILTRO_VIVO[f.estado]} and ($2::bigint is null or d.id < $2::bigint)
        order by d.id desc limit ${POR_PAGINA_DRIVE + 1}`, [cs, despues]),
    db().query<{ estado: string; n: number; soporte: number }>(
      `select d.status as estado, count(*)::int as n, count(*) filter (where ${FILTRO_VIVO.soporte})::int as soporte from drive_deliveries d
        where ($1::text[] = '{}' or d.city_id = any ($1::text[])) and (d.status not in ${FINAL} or d.updated_at > now() - interval '1 day') group by 1`, [cs]),
  ]);
  const puede = s.puede("tx", "aprobar"), mios = puede ? await susNegocios(db(), s.id) : new Set<string>();
  // Dos firmas para soltar lo que está en soporte: quienes pueden firmar (equipo activo con el permiso de dinero) y las firmas que ya hay.
  const enSoporte = L.rows.slice(0, POR_PAGINA_DRIVE).filter((x) => x.soporte && !x.recogida && !["delivered", "returned", "cancelled", "quote_rejected"].includes(x.estado));
  const [FM, FR] = puede && enSoporte.length ? await Promise.all([
    db().query<{ id: string; nombre: string; ciudades: string[] }>(
      `select m.user_id::text as id, ${QUIEN("u")} as nombre, coalesce(m.cities, '{}'::text[]) as ciudades from staff_members m join users u on u.id = m.user_id
         join role_permissions p on p.role = m.role and p.section = 'tx' and p.action = 'aprobar' and p.allowed where m.status = 'active' order by 2 limit 100`),
    db().query<{ entrega: string; quien: string; para: string | null; desde: string }>(
      `select distinct on (e.target_id) e.target_id as entrega, e.actor_id as quien, e.after ->> 'segunda' as para, ${ISO("e.at")} as desde from audit_entries e
        where e.action = 'drive.soltar_soporte_firma' and e.target_kind = 'drive_delivery' and e.actor_kind = 'staff' and e.target_id = any ($1::text[]) and e.at > now() - interval '24 hours'
        order by e.target_id, e.at desc`, [enSoporte.map((x) => x.id)]),
  ]) : [null, null];
  const nombreDe = new Map((FM?.rows ?? []).map((m) => [m.id, m.nombre]));
  const firmaDe = new Map((FR?.rows ?? []).map((f) => [f.entrega, f]));
  const filas = L.rows.slice(0, POR_PAGINA_DRIVE).map(({ vivoOtro, opEstado, ultimo, recogida, detalle, como, devCierre, ayuda, credito, creadaDia, cambioDia, soporteDia, ...x }): FilaVivo => {
    const mia = puede && enRol(s, x.ciudad) && !mios.has(x.negocioId), decidido = CULPA_DE[detalle ?? ""];
    // Lo que salió por culpa de DoorDash: todo lo de un pedido perdido, y lo que el equipo devolvió de uno entregado.
    const porDoorDash = (como === "lost" ? devCierre : 0) + ayuda;
    const f = firmaDe.get(x.id), firma = f && x.soporteDesde && f.desde >= x.soporteDesde
      ? { quien: nombreDe.get(f.quien) ?? "—", quienId: f.quien, para: (f.para && nombreDe.get(f.para)) || "—", paraId: f.para, desde: f.desde, mia: f.para === s.id, suya: f.quien === s.id } : null;
    const liberable = puede && enRol(s, x.ciudad) && !mios.has(x.negocioId) && !!x.soporte && !recogida && !["delivered", "returned", "cancelled", "quote_rejected"].includes(x.estado);
    return {
      // Resuelto: ya no pide que lo resuelvan (la fila guarda por qué estuvo en soporte).
      ...(x.reservado ? { ...sinNumero(x), seguir: null, recoge: null, entrega: null, creada: alDia(creadaDia), cambio: alDia(cambioDia), soporteDesde: soporteDia && alDia(soporteDia) } : x), soporte: x.soporte === "cancelada_tras_recoger" && (como || decidido) ? null : x.soporte, puedeCancelar: puede && enRol(s, x.ciudad) && !mios.has(x.negocioId) && !["delivered", "returned", "cancelled", "quote_rejected"].includes(x.estado),
      // «Volver a pedir Dasher»: la última entrega del pedido terminó sin Dasher (cancelada o rechazada) y el pedido sigue abierto en el panel.
      puedeVolver: puede && enRol(s, x.ciudad) && !mios.has(x.negocioId) && ultimo && !vivoOtro && ["cancelled", "quote_rejected"].includes(x.estado) && opEstado === "confirmed" && !recogida,
      puedeResolver: mia && recogida && ultimo && !vivoOtro && !como && ["cancelled", "returned"].includes(x.estado) && opEstado === "confirmed",
      puedeDevolver: mia && como === "delivered", puedeCreditar: mia && !!como,
      cuentas: como || decidido ? { como: como ?? (decidido === "perdido" ? "lost" : "customer_fault"), devuelto: devCierre + ayuda, porDoorDash, credito, porReclamar: Math.max(0, porDoorDash - credito) } : null,
      puedeLiberar: liberable && !firma?.suya,
      firmantes: liberable ? (FM?.rows ?? []).filter((m) => m.id !== s.id && (!m.ciudades.length || m.ciudades.includes(x.ciudad))).map((m) => ({ id: m.id, nombre: m.nombre })) : [],
      firma: liberable ? firma : null,
    };
  });
  return { filas, mas: L.rows.length > POR_PAGINA_DRIVE ? filas[filas.length - 1]!.id : null, cuentas: Object.fromEntries(C.rows.map((r) => [r.estado, r.n])), soporte: C.rows.reduce((a, r) => a + r.soporte, 0) };
}

/* ── Dinero › DoorDash ── */
export type TabLibro = "libro" | "recobros" | "creditos" | "soporte";
export const leerTabLibro = (x: unknown): TabLibro => (x === "recobros" || x === "creditos" || x === "soporte" ? x : "libro");
export type FilaLibro = { reservado: boolean; id: string; kind: string; centavos: number; fuente: string; nota: string | null; cuando: string; numero: string | null; opId: string | null; negocio: string | null; quien: string | null; ciudad: string };
export type FilaRecobro = { reservado: boolean; id: string; kind: string; centavos: number; motivo: string; cuando: string; numero: string; opId: string; negocio: string; ciudad: string; estado: "hecho" | "fallo" | "espera"; codigo: string | null };
export type LibroDrive = {
  saldo: { saldo: number; absorbido: number }; pendientesRecobro: number; deuda: number; soporte: number;
  libro: FilaLibro[]; recobros: FilaRecobro[]; soporteFilas: FilaVivo[]; mas: string | null;
};
export async function libroDrive(s: Staff, f: { ciudad: string | null; tab: TabLibro; despues: string | null }): Promise<LibroDrive | null> {
  if (!s.puede("tx", "ver")) return null;
  const cs = f.ciudad ? (enAlcance(s, f.ciudad) ? [f.ciudad] : []) : s.cities;
  if (f.ciudad && !cs.length) return null;
  const despues = f.despues && ID.test(f.despues) ? f.despues : null, N = POR_PAGINA_DRIVE + 1;
  const [sa, rc, sp] = await Promise.all([
    db().query<{ saldo: number; absorbido: number }>(`select coalesce(sum(saldo_cents), 0)::int as saldo, coalesce(sum(absorbido_cents), 0)::int as absorbido from drive_saldo_doordash where $1::text[] = '{}' or city_id = any ($1::text[])`, [cs]),
    db().query<{ pend: number; deuda: number }>(
      `select count(*) filter (where r.kind in ('reverse', 'return') and not exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done'))::int as pend,
              coalesce(sum(case r.kind when 'carry' then r.amount_cents when 'carry_settled' then -r.amount_cents else 0 end), 0)::int as deuda
         from drive_recoveries r where $1::text[] = '{}' or r.city_id = any ($1::text[])`, [cs]),
    db().query<{ n: number }>(`select count(*)::int as n from drive_deliveries d where ($1::text[] = '{}' or d.city_id = any ($1::text[])) and ${FILTRO_VIVO.soporte}`, [cs]),
  ]);
  const base = { saldo: { saldo: sa.rows[0]?.saldo ?? 0, absorbido: sa.rows[0]?.absorbido ?? 0 }, pendientesRecobro: rc.rows[0]?.pend ?? 0, deuda: rc.rows[0]?.deuda ?? 0, soporte: sp.rows[0]?.n ?? 0 };
  if (f.tab === "soporte") {
    const v = await operacionVivoDrive(s, { ciudad: f.ciudad, estado: "soporte", despues });
    return { ...base, libro: [], recobros: [], soporteFilas: v?.filas ?? [], mas: v?.mas ?? null };
  }
  if (f.tab === "recobros") {
    const R = (await db().query<FilaRecobro & { ultimo: string | null; hecho: boolean; dia: string }>(
      `select r.id::text, ${OPERACION_DELICADA("o")} as reservado, r.kind, r.amount_cents as centavos, r.reason as motivo, ${ISO("r.created_at")} as cuando, to_char(r.created_at at time zone zona_ciudad(r.city_id), 'YYYY-MM-DD') as dia, o.number as numero, r.operation_id::text as "opId", b.name as negocio, r.city_id as ciudad,
              exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done') as hecho,
              (select x.code from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'failed' order by x.id desc limit 1) as ultimo
         from drive_recoveries r join operations o on o.id = r.operation_id join businesses b on b.id = r.business_id
        where ($1::text[] = '{}' or r.city_id = any ($1::text[])) and ($2::bigint is null or r.id < $2::bigint) order by r.id desc limit $3::int`, [cs, despues, N])).rows;
    const filas = R.slice(0, POR_PAGINA_DRIVE).map(({ ultimo, hecho, ...x }): FilaRecobro => ({ ...sinNumero(x), codigo: ultimo, ...(x.reservado ? { motivo: "" } : {}),
      // Los asientos «carry» son deuda anotada, no un movimiento con Stripe: se ven «en espera» hasta que se salden.
      estado: x.kind === "carry" || x.kind === "carry_settled" ? "hecho" : hecho ? "hecho" : ultimo ? "fallo" : "espera" }));
    return { ...base, libro: [], recobros: filas, soporteFilas: [], mas: R.length > POR_PAGINA_DRIVE ? filas[filas.length - 1]!.id : null };
  }
  const L = (await db().query<FilaLibro & { dia: string }>(
    `select l.id::text, coalesce(${OPERACION_DELICADA("o")}, false) as reservado, l.kind, l.amount_cents as centavos, l.source as fuente, l.note as nota, ${ISO("l.created_at")} as cuando, to_char(l.created_at at time zone zona_ciudad(l.city_id), 'YYYY-MM-DD') as dia, o.number as numero, l.operation_id::text as "opId", b.name as negocio,
            ${QUIEN("u")} as quien, l.city_id as ciudad
       from drive_ledger l left join operations o on o.id = l.operation_id left join businesses b on b.id = l.business_id left join users u on u.id = l.created_by
      where ($1::text[] = '{}' or l.city_id = any ($1::text[])) and ($2::text is null or l.kind = $2) and ($3::bigint is null or l.id < $3::bigint) order by l.id desc limit $4::int`,
    [cs, f.tab === "creditos" ? "credit" : null, despues, N])).rows;
  const filas = L.slice(0, POR_PAGINA_DRIVE).map((x) => (x.reservado ? { ...sinNumero(x), nota: null } : x));
  return { ...base, libro: filas, recobros: [], soporteFilas: [], mas: L.length > POR_PAGINA_DRIVE ? filas[filas.length - 1]!.id : null };
}

/* ── Negocio 360 › Dinero: lo de Drive de ese negocio ── */
export type DriveNegocio = {
  activo: boolean; modo: "off" | "fallback" | "always" | null; pausa: { desde: string; quien: string; motivo: string } | null;
  total: { entregas: number; costo: number; cliente: number; cubierto: number; recobrado: number; pendiente: number };
  filas: { reservado: boolean; ref: string; numero: string; estado: string; costo: number; cliente: number; cubierto: number; recobrado: number; pendiente: number; cuando: string }[];
  puedePausar: boolean;
};
export async function driveDeNegocio(s: Staff, negocio: string): Promise<DriveNegocio | null> {
  const b = (await db().query<{ ciudad: string; on: boolean; modo: "off" | "fallback" | "always" | null; hay: boolean }>(
    `select b.city_id as ciudad, flag_en_ciudad('reparto.drive', b.city_id) as on, (drive_regla_negocio(b.id)).drive_mode as modo,
            exists (select 1 from operation_drive_splits x where x.business_id = b.id) as hay from businesses b where b.id = $1`, [negocio])).rows[0];
  const pausa = await pausaDe(negocio);
  // Sin Drive en su ciudad, sin regla, sin pedidos con Drive y sin pausa: la pestaña queda como era.
  if (!b || !enAlcance(s, b.ciudad) || (!b.on && !b.hay && (!b.modo || b.modo === "off") && !pausa)) return null;
  const F = (await db().query<{ reservado: boolean; ref: string; numero: string; estado: string; costo: number; cliente: number; cubierto: number; recobrado: number; pendiente: number; cuando: string; dia: string; hay: boolean }>(
    `select ${OPERACION_DELICADA("o")} as reservado, d.id::text as ref, o.number as numero, d.status as estado, d.fee_cents + d.tax_cents as costo, sp.customer_cents as cliente, greatest(0, d.fee_cents + d.tax_cents - sp.customer_cents) as cubierto,
            coalesce(r.hecho, 0)::int as recobrado, coalesce(r.pend, 0)::int as pendiente, ${ISO("d.accepted_at")} as cuando, to_char(d.accepted_at at time zone zona_ciudad(d.city_id), 'YYYY-MM-DD') as dia, true as hay
       from drive_deliveries d join operations o on o.id = d.operation_id join operation_drive_splits sp on sp.operation_id = d.operation_id
       left join lateral (select coalesce(sum(case when x.kind = 'reverse' and ok.id is not null then x.amount_cents when x.kind = 'return' and ok.id is not null then -x.amount_cents else 0 end), 0) as hecho,
                                 coalesce(sum(case when x.kind = 'reverse' and ok.id is null then x.amount_cents when x.kind = 'carry' then x.amount_cents when x.kind = 'carry_settled' then -x.amount_cents else 0 end), 0) as pend
                            from drive_recoveries x left join lateral (select y.id from drive_recovery_results y where y.recovery_id = x.id and y.outcome = 'done' limit 1) ok on true
                           where x.delivery_id = d.id) r on true
      where d.business_id = $1 and d.accepted_at is not null and d.accepted_at > now() - interval '90 days' order by d.id desc limit 200`, [negocio])).rows;
  const suma = (k: "costo" | "cliente" | "cubierto" | "recobrado" | "pendiente") => F.reduce((a, x) => a + x[k], 0);
  const suyo = await esSuNegocio(db(), s.id, negocio);
  return {
    activo: b.on, modo: b.modo, pausa,
    total: { entregas: F.length, costo: suma("costo"), cliente: suma("cliente"), cubierto: suma("cubierto"), recobrado: suma("recobrado"), pendiente: suma("pendiente") },
    filas: F.slice(0, 10).map(({ hay, ...x }) => sinNumero(x)),
    // Pausar (el candado vale aunque hoy tenga DoorDash apagado: no lo enciende) o reanudar. Nunca su propio negocio (la acción lo vuelve a negar).
    puedePausar: s.puede("tx", "aprobar") && enRol(s, b.ciudad) && !suyo,
  };
}
