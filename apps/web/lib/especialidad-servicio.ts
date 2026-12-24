import "server-only";
import type { PoolClient } from "pg";
import { sinAbogado } from "./catalogo-sub";
import { cfgSql } from "./config";
import { db, tx } from "./db";
import { permisoNombre } from "./permisos-negocio";

/* Seguridad · S-91 · De qué especialidad es cada servicio de un negocio que tiene alguna con control. Qué se publica y hasta cuándo lo decide la base (1263: items_especialidad y
   especialidad_a_tiempo); aquí se pregunta, se escoge y se avisa. Quien llama ya comprobó el acceso.
   Comparado (regla 4): Fresha y Booksy (todo servicio lleva su categoría antes de publicarse) y Thumbtack y Yelp (la licencia se pide por oficio, no al negocio entero). */
type Q = Pick<PoolClient, "query">;
type Bi = { es: string; en: string };
export type SinEspecialidad = { id: string; name: Bi; oculto: boolean; vence: string | null /* su último día, si tiene plazo */; pasada: boolean; fija: Bi | null /* la que tenía, si pide algo que hoy no cumple: no se cambia por otra */; pide: Bi | null /* el permiso que abriría esa */; revision: boolean /* está en revisión: ninguna licencia la abre */ };
export type EspecialidadPanel = { opciones: { id: string; name: Bi; permiso: Bi | null; vale: boolean /* con ella puede salir hoy */ }[]; faltan: SinEspecialidad[] };
export const SIN_PEDIR: EspecialidadPanel = { opciones: [], faltan: [] };
const ID = /^\d{1,18}$/, NADA = { es: "Ese servicio ya no está.", en: "That service is gone." };

/* La regla de cambiarla (1263, especialidad_se_cambia): la misma que exige la base al guardar. */
const CAMBIA = (i: string) => `especialidad_se_cambia(${i}.business_id, ${i}.template_id, ${i}.subcategory_id, ${i}.created_at)`;
const FALTA = (i: string) => `servicio_sin_especialidad(${i}.business_id, ${i}.module, ${i}.svc_kind, ${i}.subcategory_id)`;
/* Si la que tenía (o su sugerido) está en revisión (control «abogado»): ninguna licencia lo cambia. */
const REVISION = (i: string) => `(exists (select 1 from subcategorias_controladas k where k.subcategory_id = ${i}.subcategory_id and k.control = 'abogado') or exists (select 1 from service_templates t where t.id = ${i}.template_id and t.control = 'abogado'))`;
/* Los servicios que la tienen pendiente. Con plazo: los publicados, menos donde lo escrito a mano ya pide el permiso del negocio (negocio_en_permiso). */
export async function especialidadPanel(negocio: string, c: Q = db()): Promise<EspecialidadPanel> {
  const F = (await c.query<Omit<SinEspecialidad, "pide"> & { clase: string | null }>(
    `select i.id::text, i.name, not i.sell as oculto, i.sell and not especialidad_a_tiempo(i.id) as pasada,
            case when i.sell and not negocio_en_permiso(b.id) and ${CAMBIA("i")} then (especialidad_vence(coalesce(i.falta_especialidad_at, now())) at time zone ci.timezone)::date::text end as vence,
            case when not ${CAMBIA("i")} then coalesce((select s.name from subcategorias_vivas s where s.id = i.subcategory_id), '{"es":"otra especialidad","en":"another specialty"}'::jsonb) end as fija, ${REVISION("i")} as revision,
            coalesce((select p.license_need from subcategorias_piden_permiso p where p.subcategory_id = i.subcategory_id and not permiso_vigente(b.id, p.license_need)), (select t.license_need from service_templates t where t.id = i.template_id and t.control = 'permiso')) as clase
       from items i join businesses b on b.id = i.business_id join cities ci on ci.id = b.city_id
      where b.id = $1 and b.subcategory_ids && subcategorias_en_permiso() and i.module = 'svc' and i.removed_at is null and ${FALTA("i")} order by i.sell desc, i.sort, i.id limit 300`, [negocio])).rows;
  return F.length ? { faltan: F.map(({ clase, ...x }) => ({ ...x, pide: clase ? permisoNombre(clase) : null })), opciones: await opcionesDe(c, negocio) } : SIN_PEDIR;
}
/* Entre cuáles se escoge: las suyas vivas, en su orden, sin las que están en revisión (no reciben nada nuevo). */
async function opcionesDe(c: Q, negocio: string): Promise<EspecialidadPanel["opciones"]> {
  const S = (await c.query<{ id: string; name: Bi; clase: string | null; vale: boolean }>(
    `select s.id, s.name, p.license_need as clase, articulo_permitido(b.id, null, s.id, now()) as vale from businesses b cross join lateral unnest(b.subcategory_ids) with ordinality u(id, n) join subcategorias_vivas s on s.id = u.id
       left join subcategorias_piden_permiso p on p.subcategory_id = s.id where b.id = $1 order by u.n`, [negocio])).rows;
  const si = new Set(S.length ? await sinAbogado(S.map((s) => s.id), c) : []);
  return S.filter((s) => si.has(s.id)).map((s) => ({ id: s.id, name: s.name, permiso: s.clase ? permisoNombre(s.clase) : null, vale: s.vale }));
}

/* Después de guardar o de «mostrar»: ¿quedó sin salir porque le falta su especialidad? */
export async function faltaEscoger(c: Q, negocio: string, item: string | undefined): Promise<boolean> {
  return !!item && (await c.query(`select 1 from items i where i.id = $1::bigint and i.business_id = $2 and not i.sell and i.removed_at is null and ${FALTA("i")}`, [item, negocio])).rowCount === 1;
}
export const ESCOGER: Bi = { es: "Guardado sin salir en tu página: falta su especialidad.", en: "Saved, not on your page yet: its specialty is missing." };

const FIJA: Bi = { es: "Este servicio era de una especialidad que pide un permiso y hoy no lo tienes verificado: no se pasa a otra. Si es otro servicio, créalo aparte. Con ese permiso verificado podrás escogerle otra.",
  en: "This service belonged to a specialty that needs a permit you don’t have verified: it can’t be moved to another one. If it is a different service, create it separately. With that permit verified, you can pick another." };
const FIJA_REVISION: Bi = { es: "Este servicio era de una especialidad que está en revisión: no se pasa a otra y ninguna licencia lo cambia. Si es otro servicio, créalo aparte.",
  en: "This service belonged to a specialty that is under review: it can’t be moved to another one and no license changes that. If it is a different service, create it separately." };
/* Escoge la especialidad (dentro de la transacción de la acción, con el negocio ya bloqueado). Null = quedó. */
export async function escogerEspecialidad(c: PoolClient, negocio: string, item: string, sub: string): Promise<Bi | null> {
  if (!ID.test(String(item))) return NADA;
  const x = (await c.query<{ sub: string | null; falta: boolean; cambia: boolean; revision: boolean; tiene: boolean }>(
    `select i.subcategory_id as sub, ${FALTA("i")} as falta, ${CAMBIA("i")} as cambia, ${REVISION("i")} as revision, coalesce($3 = any (b.subcategory_ids), false) as tiene from items i join businesses b on b.id = i.business_id
      where i.id = $1::bigint and i.business_id = $2 and i.module = 'svc' and i.removed_at is null for update of i`, [item, negocio, String(sub)])).rows[0];
  if (!x) return NADA;
  if (!x.falta) return x.sub === sub ? null : { es: "Este servicio ya tiene su especialidad y no se cambia. Si es otro servicio, créalo aparte.", en: "This service already has its specialty and it can’t be changed. If it is a different service, create it separately." };
  if (!x.cambia) return x.revision ? FIJA_REVISION : FIJA;
  if (!x.tiene) return { es: "Tu negocio no tiene esa especialidad.", en: "Your business does not have that specialty." };
  if (!(await c.query(`select 1 from subcategorias_vivas where id = $1 for share`, [sub])).rowCount) return { es: "Esa especialidad ya no está disponible.", en: "That specialty is no longer available." };
  if (!(await sinAbogado([sub], c)).length) return { es: "Esa especialidad está en revisión: por ahora no se agregan servicios ahí.", en: "That specialty is under review: services can’t be added there for now." };
  await c.query(`update items set subcategory_id = $2, updated_at = now() where id = $1::bigint`, [item, sub]);
  return null;
}

/* El barrido: empieza el plazo de lo que pasó a pedirla (cambió el control de una especialidad, 1263) y avisa a cada negocio UNA vez por lo que tiene pendiente, no por servicio. Quién toca lo dice la base por conjunto
   (especialidades_pendientes). */
export async function barrerEspecialidades(): Promise<{ avisados: number }> {
  const L = (await db().query<{ id: string }>(`select id from especialidades_pendientes(300) id`)).rows;
  const F = new (await import("./barrido-uno")).Fallos("especialidades"), { avisarNegocio } = await import("./avisos");
  let avisados = 0;
  await F.cada(L, (x) => `negocio ${x.id}`, async (x) => {
    const p = await tx(async (c) => {
      await c.query(`select 1 from businesses where id = $1 for no key update`, [x.id]); // el negocio antes que el servicio, como el panel
      await c.query(`select especialidad_marcar($1)`, [x.id]);
      return (await c.query<{ ids: string[]; vence: string; nombre: string; marca: string; fuera: boolean }>(
        `select array_agg(i.id::text order by i.id) as ids, min((especialidad_vence(i.falta_especialidad_at) at time zone ci.timezone)::date)::text as vence, max(i.id)::text as marca, b.name as nombre, bool_and(not especialidad_a_tiempo(i.id)) as fuera
           from items i join businesses b on b.id = i.business_id join cities ci on ci.id = b.city_id
          where b.id = $1 and (not negocio_en_permiso(b.id) or (i.subcategory_id is not null and not especialidad_a_tiempo(i.id))) /* sin plazo: solo lo que ya no sale por esto */ and i.module = 'svc' and i.sell and i.removed_at is null and i.falta_especialidad and i.falta_especialidad_aviso_at is null and ${CAMBIA("i")}
            and exists (select 1 from business_members d where d.business_id = b.id and d.status = 'active' and d.kind = 'owner') /* sin dueño no se da por avisado: sale cuando lo tenga */ group by b.name`, [x.id])).rows[0];
    });
    if (!p) return;
    const n = p.ids.length, fecha = (l: string) => new Date(`${p.vence}T12:00:00Z`).toLocaleDateString(l, { day: "numeric", month: "long", timeZone: "UTC" });
    const quedo = await avisarNegocio(x.id, p.fuera ? "biz_especialidad_fuera" : "biz_especialidad", { negocio: p.nombre, cuantos: { es: n === 1 ? "1 servicio" : `${n} servicios`, en: n === 1 ? "1 service" : `${n} services` }, fecha: { es: fecha("es-US"), en: fecha("en-US") } },
      { unaVez: `especialidad:${x.id}:${p.marca}:${p.vence}`, ref: ["business", x.id], href: `/panel/${x.id}/vendes/servicios?det=esp:lista` });
    if (quedo === false) throw new Error("el aviso no quedó (se reintenta en la siguiente corrida)");
    await db().query(`update items set falta_especialidad_aviso_at = now() where id = any ($1::bigint[]) and falta_especialidad_aviso_at is null`, [p.ids]);
    avisados++;
  });
  F.fin();
  return { avisados };
}

/* Lo publicado que se resuelve escogiendo: con su plazo, o ya fuera de la página. */
const pendiente = (x: SinEspecialidad): boolean => !x.oculto && !x.fija && (!!x.vence || x.pasada);
/* El equipo (ficha del negocio): cuántos hay pendientes, cuántos ya no salen, el primer plazo y los días de Configuración. */
export async function especialidadAdmin(negocio: string): Promise<{ n: number; fuera: number; vence: string | null; dias: number } | null> {
  const L = (await especialidadPanel(negocio)).faltan.filter(pendiente);
  if (!L.length) return null;
  return { n: L.length, fuera: L.filter((x) => x.pasada).length, vence: L.map((x) => x.vence).filter((v): v is string => !!v).sort()[0] ?? null, dias: (await db().query<{ d: number }>(`select ${cfgSql("especialidad_plazo_dias")} as d`)).rows[0]!.d };
}
