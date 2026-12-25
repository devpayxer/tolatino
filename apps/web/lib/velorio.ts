import "server-only";
/* Ig-7 · El aviso de velorio (servidor). Lo que manda está en la base (1029 y 1030): quién publica, qué se ve, quitar, decidir y cerrar. Aquí solo se
   declara quién pide (acceso-db) y se arma lo de cada pantalla. El público nunca lee las tablas: velorio_publico devuelve lo que se ve, o nada.
   Guardianes: velorioConPermiso, velorioSinCausaNiCasa, velorioEscondido, velorioSeBorra. Prueba de navegador: pruebas/e2e/fe-velorio.cjs. */
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { db } from "./db";
import { urlPrivada } from "./fotos-privadas";
import { ERROR_VEL, FLAG_VEL, MOTIVOS_QUITAR, PARENTESCOS_VEL, PUBLICOS_VEL, TIPOS_VEL, direccionVelOk, limpioVel, nombreVelOk, type AvisoVelPanel, type MotivoQuitar, type OpVel, type VelPanel, type VelPublico } from "./velorio-comun";

type Bi = { es: string; en: string };
export const ID_VEL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const YMD = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/* ── Lo público ── */
export async function velorioPublico(id: string): Promise<VelPublico | null> {
  if (!ID_VEL.test(id)) return null;
  return (await db().query<{ v: VelPublico | null }>(`select velorio_publico($1::uuid) as v`, [id])).rows[0]?.v ?? null;
}
export const veloriosDe = async (negocio: string): Promise<VelPublico[]> => (await db().query<{ v: VelPublico[] }>(`select velorio_lista($1) as v`, [negocio])).rows[0]?.v ?? [];
/* La ficha del negocio solo sabe si hay: nunca recibe un nombre. */
export const hayVelorios = async (negocio: string): Promise<boolean> => (await db().query<{ v: boolean }>(`select velorio_hay($1) as v`, [negocio])).rows[0]?.v === true;

/* «Quitar este aviso», sin cuenta. La red va solo como huella (lib/cifrado.ts); la base esconde y encola en la misma transacción. Un choque de candados se repite: una
   petición de la familia no se pierde. */
export async function quitarVelorio(id: string, motivo: MotivoQuitar, huellaRed: string | null): Promise<"ok" | "cola" | "no"> {
  if (!ID_VEL.test(id) || !Object.hasOwn(MOTIVOS_QUITAR, motivo)) return "no";
  for (let i = 0; ; i++) {
    try {
      const r = (await qAcceso<{ v: string }>({ sistema: "velorio" }, `select velorio_quitar($1::uuid, $2, $3) as v`, [id, motivo, huellaRed])).rows[0]?.v;
      return r === "ok" || r === "cola" ? r : "no";
    } catch (e) {
      const codigo = (e as { code?: string })?.code;
      if (i >= 3 || (codigo !== "40P01" && codigo !== "55P03")) throw e;
    }
  }
}
export async function guardarVelorio(id: string, persona: string): Promise<boolean | null> {
  if (!ID_VEL.test(id)) return null;
  return (await qAcceso<{ v: boolean | null }>({ usuario: persona }, `select velorio_guardar($1::uuid, $2::uuid) as v`, [id, persona])).rows[0]?.v ?? null;
}
export const veloriosGuardados = async (persona: string): Promise<VelPublico[]> =>
  (await qAcceso<{ v: VelPublico[] }>({ usuario: persona }, `select velorio_guardados($1::uuid) as v`, [persona])).rows[0]?.v ?? [];
export const loGuardo = async (id: string, persona: string): Promise<boolean> =>
  !!(await qAcceso({ usuario: persona }, `select 1 from wake_saves where notice_id = $1::uuid and user_id = $2::uuid`, [id, persona])).rowCount;

/* ── El panel ── */
export async function velorioPanel(negocio: string): Promise<VelPanel | null> {
  const n = (await db().query<{ on: boolean; puede: boolean; fun: boolean; hoy: string; dir: boolean; city: string }>(
    `select flag_en_ciudad($2, b.city_id) as on, velorio_publicador(b.id) as puede, fe_forma_cabe(b.id, 'pieza') as fun, fecha_en_ciudad(b.city_id, now())::text as hoy,
            b.address is not null and not coalesce(b.works_from_home, false) as dir, b.city_id as city from businesses b where b.id = $1 and b.category_id = 'NEG-FE'`, [negocio, FLAG_VEL])).rows[0];
  if (!n?.on) return null;
  const [A, Z] = await Promise.all([
    qAcceso<Omit<AvisoVelPanel, "foto"> & { foto: string | null }>({ negocio }, `select w.id::text, w.status as estado, w.is_minor as menor, coalesce(w.first_name, '') as nombre, coalesce(w.last_name, '') as apellido, w.photo_id::text as foto,
            coalesce(w.photo_id = w.photo_ok_id, false) as "fotoOk", w.share_photo as comparte, w.search_on as busca, w.hidden_at is not null as escondido, w.ok_version < w.version as "porRevisar",
            fecha_en_ciudad(w.city_id, w.created_at)::text as creado, w.closes_on::text as cierra,
            (select jsonb_build_object('familiar', k.relative_name, 'parentesco', k.relation, 'fecha', k.given_on, 'foto', k.photo_ok, 'busca', k.search_ok) from wake_consents k where k.notice_id = w.id) as permiso,
            coalesce((select jsonb_agg(jsonb_build_object('id', s.id::text, 'tipo', s.kind, 'dia', s.day, 'hora', to_char(s.at, 'HH24:MI'), 'lugar', s.place, 'publico', s.public_kind, 'direccion', s.address, 'zona', s.zone_id, 'zonaNombre', z.name) order by s.day, s.at, s.id)
              from wake_services s left join zones z on z.city_id = s.city_id and z.id = s.zone_id where s.notice_id = w.id), '[]'::jsonb) as servicios
       from wake_notices w where w.business_id = $1 and w.status <> 'closed' order by w.created_at desc, w.id limit 100`, [negocio]),
    db().query<{ id: string; n: Bi }>(`select id, name as n from zones where city_id = $1 order by sort, id`, [n.city]),
  ]);
  return { puede: n.puede, funeraria: n.fun, hoy: n.hoy, direccion: n.dir, zonas: Z.rows, avisos: A.rows.map((x) => ({ ...x, foto: x.foto ? `/api/aviso/foto/${x.id}?f=${x.foto.slice(0, 8)}` : null })) };
}

type R = { ok: true; id: string } | { ok: false; mensaje: Bi };
const no = (es: string, en: string): R => ({ ok: false, mensaje: { es, en } });
const NOMBRE_NO = no("Revisa el nombre: aquí van solo el nombre y los apellidos, en letras.", "Check the name: only the first and last names go here, in letters.");
/* Cada cambio del panel en una transacción que declara al negocio. La auditoría lleva el id y el estado: nunca un nombre, un lugar ni una foto. */
export async function cambiarVelorio(neg: { id: string; city: string }, persona: string, p: OpVel): Promise<R> {
  if (!p || typeof p !== "object" || (p.op !== "crear" && !ID_VEL.test(String(p.id)))) return no("No se pudo. Prueba de nuevo.", "Could not do it. Try again.");
  try {
    return await txAcceso({ negocio: neg.id }, async (c) => {
      const r = await aplicar(c, neg, persona, p);
      if (!r.ok) return r;
      const st = (await c.query<{ s: string; v: number }>(`select status as s, version as v from wake_notices where id = $1::uuid`, [r.id])).rows[0];
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, $2, 'wake_notice', $3, $4, $5::jsonb)`,
        [persona, `velorio.${p.op}`, r.id, neg.city, JSON.stringify({ negocio: neg.id, estado: st?.s, version: st?.v })]);
      return r;
    });
  } catch (e) {
    if (e instanceof NoVel) return e.r;
    const x = e as { hint?: string; code?: string }, m = x.hint ? ERROR_VEL[x.hint] : undefined;
    if (m) return { ok: false, mensaje: m };
    if (x.code === "23514" || x.code === "23503") return no("Revisa lo que escribiste: algo no va en un aviso.", "Check what you wrote: something does not belong in a notice.");
    throw e;
  }
}
/* Un «no» se lanza: así la transacción entera se deshace (una foto que ya pasó al aviso no queda a medias) y cambiarVelorio lo vuelve su mensaje. */
class NoVel extends Error { constructor(readonly r: R) { super("velorio: no"); } }
async function aplicar(c: PoolClient, neg: { id: string; city: string }, persona: string, p: OpVel): Promise<R> {
  if (p.op === "crear" || p.op === "datos") {
    const menor = p.menor === true, nombre = limpioVel(p.nombre), apellido = menor ? null : limpioVel(p.apellido);
    if (!nombreVelOk(nombre, menor ? 2 : 4) || (apellido !== null && !nombreVelOk(apellido, 4))) throw new NoVel(NOMBRE_NO);
    if (p.op === "crear") {
      const x = (await c.query<{ id: string }>(`insert into wake_notices (business_id, city_id, is_minor, first_name, last_name, closes_on) values ($1, $2, $3, $4, $5, fecha_en_ciudad($2, now())) returning id::text`, [neg.id, neg.city, menor, nombre, apellido])).rows[0]!;
      return { ok: true, id: x.id };
    }
    return hecho(p.id, await c.query(`update wake_notices set is_minor = $3, first_name = $4, last_name = $5 where id = $1::uuid and business_id = $2`, [p.id, neg.id, menor, nombre, apellido]));
  }
  if (p.op === "permiso") {
    const f = limpioVel(p.familiar);
    if (!nombreVelOk(f, 6)) throw new NoVel(no("Escribe el nombre del familiar que dio el permiso.", "Write the name of the relative who gave permission."));
    if (!Object.hasOwn(PARENTESCOS_VEL, p.parentesco) || !YMD.test(p.fecha)) throw new NoVel(no("Falta el parentesco o la fecha.", "The relationship or the date is missing."));
    return hecho(p.id, await c.query(`insert into wake_consents (notice_id, business_id, relative_name, relation, given_on, noted_by, photo_ok, search_ok) values ($1::uuid, $2, $3, $4, $5::date, $6::uuid, $7, $8)
      on conflict (notice_id) do update set relative_name = excluded.relative_name, relation = excluded.relation, given_on = excluded.given_on, noted_by = excluded.noted_by, photo_ok = excluded.photo_ok, search_ok = excluded.search_ok`,
      [p.id, neg.id, f, p.parentesco, p.fecha, persona, p.foto === true, p.busca === true]));
  }
  if (p.op === "fecha") {
    if (!Object.hasOwn(TIPOS_VEL, p.tipo) || !YMD.test(p.dia) || !HORA.test(p.hora) || !["negocio", "publico", "casa"].includes(p.lugar)) throw new NoVel(no("Falta la fecha, la hora o el lugar.", "The date, time or place is missing."));
    const pub = p.lugar === "publico", dir = pub ? limpioVel(p.direccion) : null;
    if (pub && (!p.publico || !Object.hasOwn(PUBLICOS_VEL, p.publico) || !direccionVelOk(dir!))) throw new NoVel(no("Escribe solo el número, la calle y la ciudad de un lugar público.", "Write only the number, street and city of a public place."));
    const v = [p.id, neg.id, p.tipo, p.dia, p.hora, p.lugar, pub ? p.publico : null, dir, p.lugar === "casa" ? p.zona : null];
    if (p.lugar === "casa" && !p.zona) throw new NoVel(no("Elige la zona.", "Choose the area."));
    if (p.sid === null) return hecho(p.id, await c.query(`insert into wake_services (notice_id, business_id, city_id, kind, day, at, place, public_kind, address, zone_id) select w.id, w.business_id, w.city_id, $3, $4::date, $5::time, $6, $7, $8, $9 from wake_notices w where w.id = $1::uuid and w.business_id = $2`, v));
    if (!/^\d{1,18}$/.test(p.sid)) throw new NoVel(no("Esa fecha ya no está.", "That date is no longer there."));
    return hecho(p.id, await c.query(`update wake_services set kind = $3, day = $4::date, at = $5::time, place = $6, public_kind = $7, address = $8, zone_id = $9 where notice_id = $1::uuid and business_id = $2 and id = $10::bigint`, [...v, p.sid]));
  }
  if (p.op === "quitarFecha") {
    if (!/^\d{1,18}$/.test(p.sid)) throw new NoVel(no("Esa fecha ya no está.", "That date is no longer there."));
    return hecho(p.id, await c.query(`delete from wake_services where notice_id = $1::uuid and business_id = $2 and id = $3::bigint`, [p.id, neg.id, p.sid]));
  }
  if (p.op === "foto") {
    if (p.media !== null) {
      // La foto deja de ser de quien la subió y pasa a ser del aviso, en la misma transacción. Solo la suya, privada, ya revisada y que no use otra cosa.
      if (!ID_VEL.test(p.media)) throw new NoVel(no("Esa foto no se puede usar.", "That photo cannot be used."));
      const m = await c.query(`update media set owner_kind = 'wake', owner_id = $2 where id = $1::uuid and uploaded_by = $3::uuid and owner_kind = 'user' and private and status = 'visible' and purged_at is null and url = $4`, [p.media, p.id, persona, urlPrivada(p.media)]);
      if (!m.rowCount) throw new NoVel(no("Esa foto no se puede usar. Sube otra.", "That photo cannot be used. Upload another one."));
    }
    return hecho(p.id, await c.query(`update wake_notices set photo_id = $3::uuid where id = $1::uuid and business_id = $2`, [p.id, neg.id, p.media]));
  }
  if (p.op === "comparte") return hecho(p.id, await c.query(`update wake_notices set share_photo = $3 where id = $1::uuid and business_id = $2`, [p.id, neg.id, p.on === true]));
  if (p.op === "busca") return hecho(p.id, await c.query(`update wake_notices set search_on = $3 where id = $1::uuid and business_id = $2`, [p.id, neg.id, p.on === true]));
  if (p.op === "publicar") return hecho(p.id, await c.query(`update wake_notices set status = 'published' where id = $1::uuid and business_id = $2 and status = 'draft'`, [p.id, neg.id]));
  if (p.op === "cancelar") return hecho(p.id, await c.query(`update wake_notices set status = 'cancelled' where id = $1::uuid and business_id = $2 and status = 'published'`, [p.id, neg.id]));
  throw new NoVel(no("No se pudo. Prueba de nuevo.", "Could not do it. Try again."));
}
const hecho = (id: string, r: { rowCount: number | null }): R => { if (!r.rowCount) throw new NoVel({ ok: false, mensaje: ERROR_VEL.vel_cerrado! }); return { ok: true, id }; };

/* ── La foto (app/api/aviso/foto/[id]) ── Pública: solo la aprobada de un aviso que se ve. Si no, la fila de la foto con su negocio y su ciudad, para que la ruta mire
   si es del panel de ese negocio o del equipo. */
export type FotoVel = { id: string; url: string; w: number[] | null; publica: boolean; negocio: string; ciudad: string };
export async function fotoDeVelorio(id: string): Promise<FotoVel | null> {
  if (!ID_VEL.test(id)) return null;
  return (await qAcceso<FotoVel>({ sistema: "velorio-foto" }, `select m.id::text, m.url, m.var_widths as w, coalesce(velorio_foto_publica(w.id) = m.url, false) as publica, w.business_id as negocio, w.city_id as ciudad
     from wake_notices w join media m on m.id = w.photo_id where w.id = $1::uuid and w.status <> 'closed' and m.owner_kind = 'wake' and m.status = 'visible' and m.purged_at is null`, [id])).rows[0] ?? null;
}

/* ── El Super Admin ── */
export type CasoVel = { id: string; estado: string; menor: boolean; nombre: string; foto: string | null; fotoOk: boolean; escondido: boolean; version: number; revisada: boolean; busca: boolean; comparte: boolean; cierra: string;
  permiso: { familiar: string; parentesco: string; fecha: string; foto: boolean; busca: boolean } | null; peticion: string | null; pendiente: boolean;
  peticiones: { id: string; motivo: string; hid: boolean; at: string; decision: string | null }[]; servicios: { id: string; tipo: string; dia: string; hora: string; lugar: string; publico: string | null; direccion: string | null; zona: Bi | null }[]; tz: string };
export async function velorioDeCaso(staff: string, id: string): Promise<CasoVel | null> {
  if (!ID_VEL.test(id)) return null;
  const x = (await qAcceso<CasoVel>({ equipo: staff }, `select w.id::text, w.status as estado, w.is_minor as menor, concat_ws(' ', w.first_name, w.last_name) as nombre, w.photo_id::text as foto, coalesce(w.photo_id = w.photo_ok_id, false) as "fotoOk",
        w.hidden_at is not null as escondido, w.version, w.ok_version >= w.version as revisada, w.search_on as busca, w.share_photo as comparte, w.closes_on::text as cierra,
        (select jsonb_build_object('familiar', k.relative_name, 'parentesco', k.relation, 'fecha', k.given_on, 'foto', k.photo_ok, 'busca', k.search_ok) from wake_consents k where k.notice_id = w.id) as permiso,
        (select max(r.id)::text from wake_removals r where r.notice_id = w.id) as peticion, exists (select 1 from wake_removals r where r.notice_id = w.id and r.decision is null) as pendiente,
        coalesce((select jsonb_agg(jsonb_build_object('id', r.id::text, 'motivo', r.reason, 'hid', r.hid, 'at', r.created_at, 'decision', r.decision) order by r.id desc) from (select * from wake_removals r0 where r0.notice_id = w.id order by r0.id desc limit 20) r), '[]'::jsonb) as peticiones,
        coalesce((select jsonb_agg(jsonb_build_object('id', s.id::text, 'tipo', s.kind, 'dia', s.day, 'hora', to_char(s.at, 'HH24:MI'), 'lugar', s.place, 'publico', s.public_kind, 'direccion', s.address, 'zona', z.name) order by s.day, s.at)
          from wake_services s left join zones z on z.city_id = s.city_id and z.id = s.zone_id where s.notice_id = w.id), '[]'::jsonb) as servicios, zona_ciudad(w.city_id) as tz
      from wake_notices w where w.id = $1::uuid and w.status <> 'closed'`, [id])).rows[0];
  return x ? { ...x, foto: x.foto ? `/api/aviso/foto/${x.id}?f=${x.foto.slice(0, 8)}` : null } : null;
}
/* Negocios 360°: cuántos y en qué estado; sin nombres (el nombre se lee solo en su caso o en su página). `visible` es lo que ve el público ahora mismo:
   publicado con la licencia vencida o el interruptor apagado no se ve. version y peticion: lo que esta persona vio al decidir (velorio_decidir lo compara). */
export type Vel360 = { id: string; estado: string; escondido: boolean; visible: boolean; encendido: boolean; version: number; peticion: string | null; fechas: number; cierra: string; peticiones: number };
export const velorios360 = async (negocio: string): Promise<Vel360[]> => (await qAcceso<Vel360>({ sistema: "admin-360" }, `select w.id::text, w.status as estado, w.hidden_at is not null as escondido, velorio_visible(w.id) as visible, flag_en_ciudad('iglesias_velorio', w.city_id) as encendido,
    w.version, (select max(r.id)::text from wake_removals r where r.notice_id = w.id) as peticion, w.closes_on::text as cierra,
    (select count(*)::int from wake_services s where s.notice_id = w.id) as fechas, (select count(*)::int from wake_removals r where r.notice_id = w.id and r.reason <> 'equipo') as peticiones
   from wake_notices w where w.business_id = $1 order by w.created_at desc, w.id limit 50`, [negocio])).rows;

/* ── El barrido (cada minuto) ── Corre también con el interruptor apagado: cerrar y borrar no se apagan. */
export async function barrerVelorios(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("velorios"), S = { sistema: "velorio" } as const;
  let n = 0;
  // (1) Cerrar lo que venció. velorio_cerrar bloquea la fila y vuelve a mirar la fecha: una añadida mientras tanto gana.
  await U.porTandas(B, 50, async (vistos) => (await qAcceso<{ id: string }>(S, `select w.id::text from wake_notices w where w.status <> 'closed' and w.closes_on <= fecha_en_ciudad(w.city_id, now()) and not (w.id = any($1::uuid[])) order by w.closes_on, w.id limit 50`, [vistos])).rows,
    (x) => x.id, async (x) => { if ((await qAcceso<{ v: boolean }>(S, `select velorio_cerrar($1::uuid) as v`, [x.id])).rows[0]?.v) n++; });
  // (2) Las fotos que ya no son de ningún aviso (cerrado, cambiada, no aprobada, de un menor): maestra, variantes y copia de revisión.
  await B.uno("fotos", purgarFotosVelorio);
  // (3) El permiso guardado y la huella de la red que vencieron (Configuración).
  await B.uno("olvidar", () => qAcceso(S, `select velorio_olvidar()`));
  // (4) Avisar a quien lo guardó: uno por versión, y solo de lo que se ve en ese momento. Si no salió, se devuelve la marca y se reintenta.
  const A = await import("./avisos");
  const L = (await B.uno("por avisar", async () => (await qAcceso<{ n: string; u: string; antes: number; cancelado: boolean }>(S, `select notice_id::text as n, user_id::text as u, antes, cancelado from velorio_por_avisar(200)`)).rows)) ?? [];
  await B.cada(L, (x) => `${x.n}:${x.u}`, async (x) => {
    const devolver = () => qAcceso(S, `update wake_saves set notified = least(notified, $3::int) where notice_id = $1::uuid and user_id = $2::uuid`, [x.n, x.u, x.antes]);
    try {
      if ((await db().query<{ v: boolean }>(`select velorio_visible($1::uuid) as v`, [x.n])).rows[0]?.v !== true) { await devolver(); return; }
      if ((await A.avisar(x.u, x.cancelado ? "velorio_cancelado" : "velorio_cambio", {}, { href: `/aviso/${x.n}`, ref: ["wake_notice", x.n], sinSms: true })) === false) await devolver(); else n++;
    } catch (e) { await devolver(); throw e; }
  });
  B.fin();
  return n;
}
export async function purgarFotosVelorio(): Promise<number> {
  const { mediosListos } = await import("./medios");
  if (!mediosListos()) return 0;
  const { borrarConVariantes, llaveDeUrl } = await import("./fotos-privadas"), U = await import("./barrido-uno"), B = new U.Fallos("velorios · fotos"), S = { sistema: "velorio" } as const;
  let n = 0;
  await U.porTandas(B, 50, async (vistos) => (await qAcceso<{ id: string; url: string; w: number | null; var_widths: number[] | null }>(S,
    `select m.id::text, m.url, m.w, m.var_widths from media m where m.owner_kind = 'wake' and m.purged_at is null and not exists (select 1 from wake_notices w where w.photo_id = m.id) and not foto_se_queda(m.id) and not (m.id = any($1::uuid[])) order by m.id limit 50`, [vistos])).rows,
    (m) => m.id, async (m) => {
      const llave = llaveDeUrl(m.url);
      if (!(await (await import("./foto-libre")).conFotoLibre(m.id, async () => {
      if (llave) await borrarConVariantes(llave, m.w, m.var_widths);
      await db().query(`update media set status = 'removed', removed_reason = coalesce(removed_reason, 'replaced'), removed_at = coalesce(removed_at, now()), url = 'privado/borrada', rev_llave = null, purged_at = now() where id = $1::uuid and owner_kind = 'wake' and purged_at is null`, [m.id]);
      }))) return;
      // Su copia de revisión (privado/rev/), si la hubo, la saca el barrido de huérfanas en su pasada, bajo su candado: solo él puede sacar la de una foto
      // purgada (lib/almacen-huerfanas.ts › decidir: la fila de su nombre ya tiene purged_at; guardián copiaRevisionBajoCandado).
      n++;
    });
  B.fin();
  return n;
}

/* Lo que mira quien decide (acciones-velorio.ts), con el aviso ya tomado: su negocio, su ciudad y quién anotó el permiso. */
export const partesVelorio = async (c: PoolClient, id: string): Promise<{ negocio: string; city: string; anoto: string | null } | null> =>
  (await c.query<{ negocio: string; city: string; anoto: string | null }>(`select w.business_id as negocio, w.city_id as city, (select k.noted_by::text from wake_consents k where k.notice_id = w.id) as anoto
     from wake_notices w where w.id = $1::uuid and w.status in ('published', 'cancelled')`, [id])).rows[0] ?? null;
