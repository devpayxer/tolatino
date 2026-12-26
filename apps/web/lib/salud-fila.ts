import "server-only";
import { randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { esProNegocio } from "./combos";
import { BASE_URL } from "./correo";
import { db } from "./db";
import { puedeEmpezarNuevo } from "./partes-vivas";
import { historiaSalud } from "./salud-faltas";
import { FILA_PERSONAS, type FilaPublica, type FilaConsultorio, type FilaSala, type MiLugar, type MarcaFila } from "./salud-fila-comun";
import { CONTROL_OK, SERVICIO_VIVO } from "./visible-publico";
import { soloLectura } from "./vista-equipo";
/* S-99 · Su tabla, para que el archivo que pide el equipo no la traiga (datos/exportar.ts). */
export const TABLA_FILA = "health_queue";

/* DO-4 · Doctores: «Voy para allá» en una clínica sin cita (como «Save My Spot» de Solv y la fila de Yelp Waitlist).
   · Apartar un lugar NO es una cita: da un número de hoy. Solo con la clínica abierta y la fila encendida (Pro, Tu herramienta). Un lugar a la vez por persona.
   · Pasa quien ya llegó, por número. Quien no ha llegado guarda su número; a las VENCE_H horas sin llegar se suelta.
   · Es un dato de salud (tabla con RLS): lo ven la persona y ese consultorio; el equipo, solo cuántas hay. Los avisos no dicen el consultorio. La fila se borra al pasar el día. */
type Bi = { es: string; en: string };
export type FilaRes = { ok: boolean; entrar?: true; msg?: Bi };
const SISTEMA = { sistema: "salud-fila" };
const FILA_MAX = 40, POR_DIA = 3, VENCE_H = 3, CERCA = 2; // lugares a la vez · veces que una persona aparta en el mismo sitio hoy · horas para llegar · a cuántos de distancia se avisa
const LLAMADO_MIN = 20; // la sala deja de enseñar un llamado que nadie marcó
const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", LLAVE = /^[A-HJKMNP-Z2-9]{9}[2-9]$/; // sin O, 0, I, L ni 1: se escribe con el control de la tele. Siempre termina en número: así los registros de errores lo tapan (lib/errores/tapar.ts)
const ID = /^\d{1,18}$/;
const no = (es: string, en: string): FilaRes => ({ ok: false, msg: { es, en } });
// El día de la fila cambia a las 4 de la mañana del consultorio: quien espera a medianoche en una clínica nocturna no pierde su lugar.
const DE_HOY = (tz: string) => `(now() at time zone ${tz} - interval '4 hours')::date`;
const HOY = DE_HOY("(select ci.timezone from businesses b join cities ci on ci.id = b.city_id where b.id = $1)");
const VIVO = `('coming', 'here', 'called')`;
/* Una cuenta que se fue no cuenta ni sale en la lista; quien sacó número en el mostrador no tiene cuenta. */
const SIGUE = (q: string) => `(${q}.user_id is null or exists (select 1 from users uv where uv.id = ${q}.user_id and uv.status not in ('deleted_pending', 'deleted', 'merged', 'suspended', 'banned')))`;
const candado = (c: PoolClient, negocio: string) => c.query(`select pg_advisory_xact_lock(hashtext('fila:' || $1))`, [negocio]);

/* Si se puede apartar ahí ahora: encendida, Pro, con algún servicio sin cita y abierta a esta hora. */
async function encendida(negocio: string): Promise<boolean> {
  const r = (await db().query<{ on: boolean }>(
    `select (coalesce(h.walk_queue, false) and not coalesce(b.modules_off, '{}'::jsonb) ? 'svc' and coalesce(negocio_abierto(b.id, (now() at time zone ci.timezone)::timestamp), false)) as on
       from businesses b join cities ci on ci.id = b.city_id join health_settings h on h.business_id = b.id where b.id = $1 and b.status = 'active' and b.category_id = 'NEG-SALUD'`, [negocio])).rows[0];
  return !!r?.on && (await esProNegocio(db(), negocio)) && (await puedeEmpezarNuevo({ negocio })).ok;
}

/* La ficha: si se puede apartar, cuántos lugares hay por delante y el número de quien mira. */
export async function filaPublica(negocio: string, userId: string | null, guardada: boolean): Promise<FilaPublica> {
  const on = guardada && (await encendida(negocio));
  if (!on && !userId) return { on: false, n: 0, mio: null }; // la mayoría de las clínicas: ni una consulta de más
  const r = (await qAcceso<{ n: number; mio: number | null }>(SISTEMA,
    `select count(*) filter (where q.status in ('coming', 'here') and ${SIGUE("q")})::int as n, max(q.n) filter (where q.user_id = $2::uuid and q.status in ${VIVO}) as mio from health_queue q where q.business_id = $1 and q.day = ${HOY}`, [negocio, userId])).rows[0];
  return { on, n: r?.n ?? 0, mio: r?.mio ?? null };
}

export async function miLugar(userId: string, negocio: string): Promise<MiLugar | null> {
  const x = (await qAcceso<Omit<MiLugar, "antes">>({ usuario: userId },
    `select q.id::text, q.n, q.status as st, q.people as personas, i.name as svc from health_queue q left join items i on i.id = q.item_id and ${CONTROL_OK("i")}
      where q.user_id = $2 and q.business_id = $1 and q.day = ${HOY} order by q.id desc limit 1`, [negocio, userId])).rows[0];
  if (!x || (x.st as string) === "left") return null; // lo último que hizo: si soltó su lugar, no hay nada que contar
  const antes = (await qAcceso<{ n: number }>(SISTEMA, `select count(*)::int as n from health_queue q where q.business_id = $1 and q.day = ${HOY} and q.status in ('coming', 'here') and ${SIGUE("q")} and q.n < $2`, [negocio, x.n])).rows[0]!.n;
  return { ...x, antes };
}

/* Lo que cambia mientras espera, para la pantalla abierta (cada 15 s): sin volver a leer la ficha entera. */
export async function comoVa(userId: string, negocio: string): Promise<{ st: MiLugar["st"]; antes: number } | null> {
  const x = await miLugar(userId, negocio);
  return x && { st: x.st, antes: x.antes };
}

/* Mi cuenta › Avisos: el lugar que tiene hoy. Con «Ocultar lo de Doctores», sin el nombre. */
export async function lugarDeHoy(userId: string): Promise<{ negocio: string | null; n: number; st: MiLugar["st"]; href: string } | null> {
  return (await qAcceso<{ negocio: string | null; n: number; st: MiLugar["st"]; href: string }>({ usuario: userId },
    `select case when u.health_hidden then null else b.name end as negocio, q.n, q.status as st, '/n/' || q.business_id || '/fila' as href
       from health_queue q join users u on u.id = q.user_id join businesses b on b.id = q.business_id join cities ci on ci.id = b.city_id
      where q.user_id = $1 and q.status in ${VIVO} and q.day = ${DE_HOY("ci.timezone")} limit 1`, [userId])).rows[0] ?? null;
}

const siguiente = async (c: PoolClient, negocio: string) => (await c.query<{ n: number }>(`select coalesce(max(n), 0)::int + 1 as n from health_queue where business_id = $1 and day = ${HOY}`, [negocio])).rows[0]!.n;

export async function apartar(userId: string, negocio: string, svc: string, personas: number): Promise<FilaRes> {
  if (!ID.test(svc)) return no("Elige un servicio.", "Choose a service.");
  if (!Number.isInteger(personas) || personas < 1 || personas > FILA_PERSONAS) return no(`Puedes apartar para 1 a ${FILA_PERSONAS} personas.`, `You can save a spot for 1 to ${FILA_PERSONAS} people.`);
  if (!(await encendida(negocio))) return no("Ahora no se puede apartar un lugar aquí. Llama o ve directo.", "You can’t save a spot here right now. Call or just walk in.");
  if (!(await puedeEmpezarNuevo({ negocio, persona: userId })).ok) return no("Con tu cuenta no puedes apartar un lugar ahora.", "You can’t save a spot with your account right now.");
  const s = (await db().query(`select 1 from items i where i.id = $1::bigint and i.business_id = $2 and i.svc_kind = 'walk' and ${SERVICIO_VIVO("i")}`, [svc, negocio])).rowCount;
  if (!s) return no("Ese servicio ya no se ofrece sin cita.", "That service is no longer offered as a walk-in.");
  const h = await historiaSalud(db(), userId, negocio);
  const nuevos = (await db().query<{ v: boolean }>(`select new_patients as v from health_settings where business_id = $1`, [negocio])).rows[0]?.v;
  if (!nuevos && !h.paciente) return no("Por ahora solo atienden a quien ya fue antes.", "For now they only see people who have been there before.");
  return txAcceso(SISTEMA, async (c): Promise<FilaRes> => {
    await candado(c, negocio);
    await c.query(`select pg_advisory_xact_lock(hashtext('persona:' || $1))`, [userId]);
    // Un lugar de un día que ya pasó no estorba (el barrido lo borra poco después).
    await c.query(`delete from health_queue q using businesses b, cities ci where q.user_id = $1 and b.id = q.business_id and ci.id = b.city_id and q.day < ${DE_HOY("ci.timezone")}`, [userId]);
    const mio = (await c.query<{ b: string }>(`select business_id as b from health_queue where user_id = $1 and status in ${VIVO}`, [userId])).rows[0];
    if (mio) return mio.b === negocio ? { ok: true } : no("Ya tienes un lugar en otra fila. Suéltalo primero en Avisos.", "You already have a spot in another line. Release it first in Notifications.");
    const k = (await c.query<{ vivos: number; mios: number }>(`select count(*) filter (where q.status in ('coming', 'here') and ${SIGUE("q")})::int as vivos, count(*) filter (where q.user_id = $2)::int as mios from health_queue q where q.business_id = $1 and q.day = ${HOY}`, [negocio, userId])).rows[0]!;
    if (k.vivos >= FILA_MAX) return no("La fila está llena por ahora. Prueba en un rato o llama.", "The line is full for now. Try again in a while or call.");
    if (k.mios >= POR_DIA) return no(`Ya apartaste ${POR_DIA} veces hoy aquí. Ve directo o llama.`, `You already saved a spot here ${POR_DIA} times today. Walk in or call.`);
    await c.query(`insert into health_queue (business_id, day, n, user_id, item_id, people) values ($1, ${HOY}, $2, $3, $4::bigint, $5)`, [negocio, await siguiente(c, negocio), userId, svc, personas]);
    return { ok: true };
  });
}

/* La persona: «Ya llegué» o «Ya no voy». Solo su lugar. */
export async function moverLugar(userId: string, id: string, que: "llegue" | "nove"): Promise<FilaRes> {
  if (!ID.test(id)) return no("Ese lugar ya no está.", "That spot is gone.");
  const r = (que === "llegue"
    ? await qAcceso<{ b: string }>({ usuario: userId }, `update health_queue set status = 'here' where id = $1::bigint and user_id = $2 and status = 'coming' returning business_id as b`, [id, userId])
    : await qAcceso<{ b: string }>({ usuario: userId }, `update health_queue set status = 'left' where id = $1::bigint and user_id = $2 and status in ${VIVO} returning business_id as b`, [id, userId])).rows[0];
  if (!r) return no("Tu lugar cambió. Mira cómo va.", "Your spot changed. Check where it stands.");
  await avisarCerca(r.b);
  return { ok: true };
}

const prendida = async (negocio: string) => !!(await db().query<{ q: boolean }>(`select walk_queue as q from health_settings where business_id = $1`, [negocio])).rows[0]?.q && (await esProNegocio(db(), negocio));

/* El panel (permiso «Hoy y pedidos», ya comprobado). La vista del equipo de To'Latino recibe solo cuántas hay. */
export async function filaConsultorio(negocio: string): Promise<FilaConsultorio | null> {
  const [on, llave, L] = await Promise.all([
    prendida(negocio),
    db().query<{ k: string | null }>(`select screen_key as k from health_settings where business_id = $1`, [negocio]).then((r) => r.rows[0]?.k ?? null),
    qAcceso<FilaConsultorio["L"][number]>(SISTEMA,
      `select q.id::text, q.n, q.status as st, q.people as personas, i.name as svc, nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as quien, q.user_id is null as mostrador
         from health_queue q left join users u on u.id = q.user_id left join items i on i.id = q.item_id and ${CONTROL_OK("i")}
        where q.business_id = $1 and q.day = ${HOY} and q.status in ${VIVO} and ${SIGUE("q")} order by q.status <> 'called', q.n`, [negocio]).then((r) => r.rows)]);
  if (!on && !L.length && !llave) return null;
  return { on, n: L.length, llave: soloLectura() ? null : llave, host: new URL(BASE_URL()).host, L: soloLectura() ? [] : L };
}

/* La pantalla de la sala (/sala/{código}, sin cuenta): el número de quien está llamado (el último, primero) y los que ya llegaron. Solo números: ni nombre,
   ni servicio, ni si viene de la app. Un llamado que nadie marcó deja de salir a los LLAMADO_MIN minutos. null = ese código no abre. */
export async function salaPorLlave(llave: string): Promise<{ nombre: string; sala: FilaSala | null } | null> {
  const k = String(llave ?? "").toUpperCase();
  if (!LLAVE.test(k)) return null;
  const b = (await db().query<{ id: string; name: string }>(`select b.id, b.name from health_settings h join businesses b on b.id = h.business_id where h.screen_key = $1 and b.status = 'active' and b.category_id = 'NEG-SALUD'`, [k])).rows[0];
  if (!b) return null;
  const [on, L] = await Promise.all([prendida(b.id), qAcceso<{ n: number; st: string }>(SISTEMA,
    `select q.n, q.status as st from health_queue q where q.business_id = $1 and q.day = ${HOY} and (q.status = 'here' or (q.status = 'called' and q.called_at > now() - make_interval(mins => $2::int))) and ${SIGUE("q")} order by q.called_at desc nulls last, q.n`, [b.id, LLAMADO_MIN]).then((r) => r.rows)]);
  if (!on && !L.length) return { nombre: b.name, sala: null };
  return { nombre: b.name, sala: { pasan: L.filter((x) => x.st === "called").slice(0, 4).map((x) => x.n), siguen: L.filter((x) => x.st === "here").map((x) => x.n).sort((x, y) => x - y).slice(0, 6) } };
}

/* El consultorio crea el enlace de su pantalla o lo cambia: el de antes deja de abrir. Cambiarlo se puede también con la fila apagada. */
export async function llaveSala(negocio: string, anotar: (c: PoolClient, n: number | null) => Promise<void>): Promise<FilaRes> {
  const ya = (await db().query(`select 1 from health_settings where business_id = $1 and screen_key is not null`, [negocio])).rowCount;
  if (!ya && !(await prendida(negocio))) return no("Enciende la fila primero.", "Turn the line on first.");
  const k = Array.from({ length: 9 }, () => LETRAS[randomInt(LETRAS.length)]).join("") + randomInt(2, 10);
  return txAcceso(SISTEMA, async (c) => {
    await c.query(`update health_settings set screen_key = $2 where business_id = $1`, [negocio, k]);
    await anotar(c, null);
    return { ok: true };
  });
}

/* El Super Admin: solo cuántos lugares se han dado hoy. */
export async function filaCuantos(negocio: string): Promise<number> {
  return (await qAcceso<{ n: number }>(SISTEMA, `select count(*)::int as n from health_queue where business_id = $1 and day = ${HOY}`, [negocio])).rows[0]!.n;
}

/* El número para quien llegó sin la app. */
export async function darNumero(negocio: string, anotar: (c: PoolClient, n: number) => Promise<void>): Promise<FilaRes & { n?: number }> {
  if (!(await encendida(negocio))) return no("La fila está apagada o están cerrados a esta hora.", "The line is off or you are closed at this time.");
  return txAcceso(SISTEMA, async (c) => {
    await candado(c, negocio);
    const n = await siguiente(c, negocio);
    await c.query(`insert into health_queue (business_id, day, n, status) values ($1, ${HOY}, $2, 'here')`, [negocio, n]);
    await anotar(c, n);
    return { ok: true, n };
  });
}

const PASA: Record<MarcaFila, [string[], string]> = { llego: [["coming"], "here"], llamar: [["here"], "called"], atendido: [["called"], "done"], nollego: [["coming", "called"], "gone"], vuelve: [["called"], "here"] };
/* Cada marca dice de qué estado sale: con dos personas en el mostrador, o si el paciente soltó su lugar a la vez, la segunda no hace nada. */
export async function marcarFila(negocio: string, id: string, que: MarcaFila, anotar: (c: PoolClient, n: number) => Promise<void>): Promise<FilaRes> {
  if (!ID.test(id) || !Object.hasOwn(PASA, que)) return no("Ese lugar ya no está.", "That spot is gone.");
  const [de, a] = PASA[que];
  const r = await txAcceso(SISTEMA, async (c) => {
    await candado(c, negocio);
    const x = (await c.query<{ uid: string | null; n: number }>(`update health_queue set status = $3, called_at = case when $3 = 'called' then now() else called_at end
      where id = $2::bigint and business_id = $1 and day = ${HOY} and status = any($4::text[]) returning user_id::text as uid, n`, [negocio, id, a, de])).rows[0];
    if (x) await anotar(c, x.n);
    return x ?? null;
  });
  if (!r) return no("Ese lugar ya cambió. Mira la fila otra vez.", "That spot already changed. Check the line again.");
  if (que === "llamar" && r.uid) await (await import("./avisos")).avisar(r.uid, "sal_turno", {}, { href: "/cuenta/avisos" }).catch(() => undefined);
  await avisarCerca(negocio);
  return { ok: true };
}

/* «Ya casi te toca»: una sola vez, a quien tiene CERCA o menos por delante. */
async function avisarCerca(negocio: string): Promise<void> {
  try {
    const L = (await qAcceso<{ uid: string }>(SISTEMA,
      `with f as (select h.id, row_number() over (order by h.n) as k from health_queue h where h.business_id = $1 and h.day = ${HOY} and h.status in ('coming', 'here') and ${SIGUE("h")})
       update health_queue q set near_at = now() from f where f.id = q.id and f.k <= $2 and q.near_at is null and q.user_id is not null and q.created_at < now() - interval '1 minute' returning q.user_id::text as uid`, [negocio, CERCA + 1])).rows;
    const { avisar } = await import("./avisos");
    for (const x of L) await avisar(x.uid, "sal_turno_cerca", {}, { href: "/cuenta/avisos" });
  } catch { /* el aviso es una ayuda: la fila sigue */ }
}

/* El barrido: borra los días que pasaron y suelta el lugar de quien no llegó en VENCE_H horas. */
export async function barrerFila(): Promise<number> {
  const a = (await qAcceso(SISTEMA, `delete from health_queue q using businesses b, cities ci where b.id = q.business_id and ci.id = b.city_id and q.day < ${DE_HOY("ci.timezone")}`)).rowCount ?? 0;
  const v = (await qAcceso<{ b: string }>(SISTEMA, `update health_queue set status = 'gone' where status = 'coming' and created_at < now() - make_interval(hours => $1::int) returning business_id as b`, [VENCE_H])).rows;
  // Y el lugar de una cuenta que se fue: no ocupa la fila.
  await qAcceso(SISTEMA, `update health_queue q set status = 'left' where q.status in ${VIVO} and not ${SIGUE("q")}`);
  const cerca = (await qAcceso<{ b: string }>(SISTEMA, `select distinct business_id as b from health_queue where status in ('coming', 'here') and near_at is null and user_id is not null`)).rows; // a quien le toca pronto sin que nadie se moviera
  await (await import("./barrido-uno")).cadaUno("saludFila", cerca, (x) => x.b, async (x) => { await avisarCerca(x.b); });
  return a + v.length;
}
