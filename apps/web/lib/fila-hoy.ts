import "server-only";
import { qAcceso } from "./acceso-db";
import { db, tx } from "./db";

/* C-11a (24 dic) · La fila de hoy: quien quiere mesa ahora, sin reservación (docs/diseno/plan/c11a-fila-y-garantia.md §1; 0869). Como Yelp Waitlist y OpenTable: se anota desde el
   teléfono, ve su lugar y la espera, y recibe un aviso cuando su mesa está lista; el local lleva en la misma lista a los que llegan a la puerta. El servidor decide; la pantalla solo muestra.
   - Pro, encendida, sin pausa y con el local abierto. Un interruptor de To'Latino (Reservaciones en pausa) también la apaga.
   - Una fila viva por persona a la vez (índice de 0869) y un tope de veces en 24 horas. Los candados: 1.º el del local ('fila:'), 2.º el de la persona, 3.º las filas. Nunca al revés.
   - La espera es APROXIMADA: grupos delante × los minutos que el local dijo que tarda cada uno. Nunca una hora fija.
   - «Mesa lista» avisa una vez y le guarda la mesa GUARDA_MIN minutos. Quien no llega sale con un toque del local: no cuenta como «no llegó».
   - El local ve nombre e inicial mientras la fila está viva; el nombre que se anotó en la puerta se borra a las 24 horas (barrerFila). */
type Bi = { es: string; en: string };
type Res<T = unknown> = ({ ok: true } & T) | { ok: false; msg: Bi };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
export const GUARDA_MIN = 10, FILA_DIA_LOCAL = 4, FILA_DIA_TOTAL = 8, FILA_TOPE = 60, NOMBRE_MAX = 40;
const FILA_TOPE_LOCAL = 100; // con los que el local anota en la puerta
export const MIN_POR_GRUPO = [5, 10, 15, 20, 30] as const;
const VIVA = "('waiting', 'called', 'coming')";
const ID = /^\d{1,18}$/;

/* El local y si su fila recibe gente ahora mismo. `off`: To'Latino pausó sus Reservaciones. */
const LOCAL = `select b.id, b.name, b.city_id as city, coalesce(st.plan, 'free') = 'pro' as pro, coalesce(b.modules_off, '{}'::jsonb) ? 'rsv' as off, b.status = 'active' as activo,
        coalesce(rs.queue_on, false) as on, coalesce(rs.queue_paused, false) as pausa, coalesce(rs.queue_group_min, 10)::int as min, coalesce(rs.queue_party_max, 8)::int as max,
        negocio_abierto(b.id, now() at time zone c.timezone) as abierto
   from businesses b join cities c on c.id = b.city_id left join business_stats_cache st on st.business_id = b.id left join reservation_settings rs on rs.business_id = b.id
  where b.id = $1 and b.category_id = 'NEG-FOOD'`;
type Local = { id: string; name: string; city: string; pro: boolean; off: boolean; activo: boolean; on: boolean; pausa: boolean; min: number; max: number; abierto: boolean };
const ofrece = (l: Local) => l.activo && l.pro && l.on && !l.off;
const recibe = (l: Local) => ofrece(l) && !l.pausa && l.abierto;

/* ── El cliente ── */
export type MiFila = { id: string; st: "waiting" | "called" | "coming"; p: number; delante: number; espera: number; hasta: string | null };
export type FilaPublica = { negocio: string; recibe: boolean; porque: "pausa" | "cerrado" | null; grupos: number; espera: number; max: number; mia: MiFila | null; ultima: "seated" | "left" | "removed" | "closed" | null };
/* Lo que ve el cliente. null = este local no tiene fila (y no hay una suya que enseñar). */
export async function filaPublica(negocio: string, userId: string | null): Promise<FilaPublica | null> {
  const l = (await qAcceso<Local>({ negocio }, LOCAL, [negocio])).rows[0];
  if (!l) return null;
  const x = (await qAcceso<{ grupos: number }>({ negocio }, `select count(*) filter (where status = 'waiting')::int as grupos from walkin_queue where business_id = $1 and status in ${VIVA}`, [negocio])).rows[0]!;
  const m = userId ? (await db().query<{ id: string; status: string; p: number; delante: number; hasta: string | null; hoy: boolean }>(
    `select q.id::text, q.status, q.party_size::int as p, to_char(q.call_until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hasta, q.ended_at > now() - interval '3 hours' as hoy,
            (select count(*)::int from walkin_queue o where o.business_id = q.business_id and o.status = 'waiting' and (o.joined_at, o.id) < (q.joined_at, q.id)) as delante
       from walkin_queue q where q.business_id = $1 and q.user_id = $2::uuid order by q.id desc limit 1`, [negocio, userId])).rows[0] : undefined;
  const viva = m && (m.status === "waiting" || m.status === "called" || m.status === "coming") ? m : null;
  if (!ofrece(l) && !viva) return null;
  return {
    negocio: l.name, recibe: recibe(l), porque: recibe(l) ? null : l.abierto ? "pausa" : "cerrado", grupos: x.grupos, espera: x.grupos * l.min, max: l.max,
    mia: viva ? { id: viva.id, st: viva.status as MiFila["st"], p: viva.p, delante: viva.delante, espera: viva.delante * l.min, hasta: viva.hasta } : null,
    ultima: m && !viva && m.hoy ? (m.status as FilaPublica["ultima"]) : null,
  };
}

export async function anotarme(userId: string, negocio: string, personas: number): Promise<Res> {
  if (!Number.isInteger(personas) || personas < 1) return no("Di cuántos son.", "Say how many you are.");
  return tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('fila:' || $1))`, [negocio]);
    await c.query(`select pg_advisory_xact_lock(hashtext('persona:' || $1))`, [userId]);
    const l = (await c.query<Local>(LOCAL, [negocio])).rows[0];
    if (!l || !ofrece(l)) return no("Este restaurante no tiene fila en línea.", "This restaurant has no online list.");
    if (!l.abierto) return no("El restaurante está cerrado ahora.", "The restaurant is closed right now.");
    if (l.pausa) return no("El restaurante pausó la fila por ahora. Vuelve a mirar en un rato.", "The restaurant paused the list for now. Check again in a while.");
    if (personas > l.max) return no(`La fila en línea es para grupos de hasta ${l.max}. Llama al restaurante.`, `The online list is for groups of up to ${l.max}. Call the restaurant.`);
    const n = (await c.query<{ viva: string | null; aqui: number; total: number; cola: number }>(
      `select (select b.name from walkin_queue q join businesses b on b.id = q.business_id where q.user_id = $1::uuid and q.status in ${VIVA}) as viva,
              (select count(*)::int from walkin_queue q where q.user_id = $1::uuid and q.business_id = $2 and q.joined_at > now() - interval '24 hours') as aqui,
              (select count(*)::int from walkin_queue q where q.user_id = $1::uuid and q.joined_at > now() - interval '24 hours') as total,
              (select count(*)::int from walkin_queue q where q.business_id = $2 and q.status in ${VIVA}) as cola`, [userId, negocio])).rows[0]!;
    if (n.viva) return no(`Ya estás en la fila de ${n.viva}. Sal de esa para anotarte en otra.`, `You are already on the list at ${n.viva}. Leave that one to join another.`);
    if (n.aqui >= FILA_DIA_LOCAL || n.total >= FILA_DIA_TOTAL) return no("Ya te anotaste varias veces hoy. Llama al restaurante.", "You already joined several times today. Call the restaurant.");
    if (n.cola >= FILA_TOPE) return no("La fila está llena por ahora. Vuelve a mirar en un rato.", "The list is full for now. Check again in a while.");
    await c.query(`insert into walkin_queue (city_id, business_id, user_id, party_size) values ($1, $2, $3::uuid, $4)`, [l.city, negocio, userId, personas]);
    return { ok: true };
  });
}

/* «Voy» (después de «mesa lista») o salir de la fila. Solo la propia, y solo si sigue viva. */
export async function contestarFila(userId: string, id: string, que: "voy" | "salir"): Promise<Res<{ negocio: string }>> {
  const cambio = no("Tu lugar en la fila ya cambió. Actualiza la pantalla.", "Your place on the list already changed. Refresh the screen.");
  if (!ID.test(id)) return cambio;
  const r = (await db().query<{ b: string }>(que === "voy"
    ? `update walkin_queue set status = 'coming', answered_at = now() where id = $1::bigint and user_id = $2::uuid and status = 'called' returning business_id as b`
    : `update walkin_queue set status = 'left', ended_at = now(), answered_at = coalesce(answered_at, now()) where id = $1::bigint and user_id = $2::uuid and status in ${VIVA} returning business_id as b`, [id, userId])).rows[0];
  return r ? { ok: true, negocio: r.b } : cambio;
}

/* ── El restaurante ── */
export type EnFila = { id: string; quien: string; p: number; st: "waiting" | "called" | "coming"; mins: number; quedan: number | null; app: boolean };
export type FilaPanel = { pro: boolean; off: boolean; on: boolean; pausa: boolean; abierto: boolean; min: number; max: number; filas: EnFila[]; hay: number };
/* `conGente`: solo quien lleva «Hoy y pedidos» lee quién está en la fila; quien solo toca los ajustes, y el equipo de To'Latino, reciben cuántos hay (`hay`). */
export async function filaPanel(negocio: string, conGente: boolean): Promise<FilaPanel | null> {
  const l = (await qAcceso<Local>({ negocio }, LOCAL, [negocio])).rows[0];
  if (!l) return null;
  const f = !conGente ? [] : (await qAcceso<EnFila>({ negocio },
    `select q.id::text, coalesce(q.guest_name, nullif(trim(concat(u.first_name, ' ', left(u.last_name, 1) || '.')), ''), '—') as quien, q.party_size::int as p, q.status as st,
            floor(extract(epoch from now() - q.joined_at) / 60)::int as mins, ceil(extract(epoch from q.call_until - now()) / 60)::int as quedan, q.user_id is not null as app
       from walkin_queue q left join users u on u.id = q.user_id where q.business_id = $1 and q.status in ${VIVA} order by q.joined_at, q.id limit ${FILA_TOPE_LOCAL}`, [negocio])).rows;
  const hay = conGente ? f.length : (await qAcceso<{ n: number }>({ negocio }, `select count(*)::int as n from walkin_queue where business_id = $1 and status in ${VIVA}`, [negocio])).rows[0]!.n;
  return { pro: l.pro, off: l.off, on: l.on, pausa: l.pausa, abierto: l.abierto, min: l.min, max: l.max, filas: f, hay };
}

type AlGuardar = (c: import("pg").PoolClient) => Promise<void>;
/* Anotar a quien llegó a la puerta: un nombre y cuántos son. Con la fila en pausa también (la pausa es para la app). */
export async function anotarEnPuerta(negocio: string, nombre: string, personas: number, actorId: string, alGuardar?: AlGuardar): Promise<Res> {
  const n = String(nombre ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  if (!n || [...n].length > NOMBRE_MAX) return no(`Escribe un nombre (hasta ${NOMBRE_MAX} letras).`, `Write a name (up to ${NOMBRE_MAX} characters).`);
  if (/\d{5,}/.test(n.replace(/[\s().-]/g, ""))) return no("Solo el nombre, sin teléfono.", "Just the name, no phone number.");
  if (!Number.isInteger(personas) || personas < 1 || personas > 20) return no("Di cuántos son (de 1 a 20).", "Say how many (1 to 20).");
  return tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('fila:' || $1))`, [negocio]);
    const l = (await c.query<Local>(LOCAL, [negocio])).rows[0];
    if (!l || !ofrece(l)) return no("Enciende primero la fila de hoy.", "Turn on today's list first.");
    if (!l.abierto) return no("Según tu horario estás cerrado: la fila abre cuando abras.", "By your hours you are closed: the list opens when you open."); // el barrido la cerraría al minuto
    if ((await c.query<{ n: number }>(`select count(*)::int as n from walkin_queue where business_id = $1 and status in ${VIVA}`, [negocio])).rows[0]!.n >= FILA_TOPE_LOCAL) return no("La fila está llena.", "The list is full.");
    await c.query(`insert into walkin_queue (city_id, business_id, guest_name, party_size, added_by) values ($1, $2, $3, $4, $5::uuid)`, [l.city, negocio, n, personas, actorId]);
    await alGuardar?.(c);
    return { ok: true };
  });
}

/* Encenderla, apagarla y sus números. Pro y solo Comida; al encenderla empieza sin pausa. */
export async function ajustarFila(negocio: string, x: { on: boolean; min: number; max: number }, alGuardar?: AlGuardar): Promise<Res> {
  if (!(MIN_POR_GRUPO as readonly number[]).includes(x.min) || !Number.isInteger(x.max) || x.max < 1 || x.max > 20) return no("Revisa los minutos y el tamaño del grupo.", "Check the minutes and the group size.");
  return tx(async (c) => {
    const l = (await c.query<Local>(LOCAL, [negocio])).rows[0];
    if (!l || (x.on && !l.pro)) return no("La fila de hoy no está en tu plan.", "Today's list is not in your plan.");
    await c.query(`insert into reservation_settings (business_id, queue_on, queue_group_min, queue_party_max) values ($1, $2, $3, $4)
      on conflict (business_id) do update set queue_paused = reservation_settings.queue_paused and reservation_settings.queue_on and $2, queue_on = $2, queue_group_min = $3, queue_party_max = $4, updated_at = now()`, [negocio, x.on, x.min, x.max]);
    await alGuardar?.(c);
    return { ok: true };
  });
}
export async function pausarFila(negocio: string, pausa: boolean, alGuardar?: AlGuardar): Promise<Res> {
  return tx(async (c) => {
    if (!(await c.query(`select 1 from reservation_settings where business_id = $1 and queue_on for update`, [negocio])).rowCount) return no("Enciende primero la fila de hoy.", "Turn on today's list first.");
    await c.query(`update reservation_settings set queue_paused = $2, updated_at = now() where business_id = $1`, [negocio, pausa]);
    await alGuardar?.(c);
    return { ok: true };
  });
}

export type PasoFila = "lista" | "sentar" | "quitar";
/* Un paso del local. Cada uno en una sola escritura con el estado que espera: dos toques a la vez, uno gana. El aviso sale después de guardar. */
export async function pasoFila(negocio: string, id: string, paso: PasoFila, alGuardar?: AlGuardar): Promise<Res> {
  const cambio = no("Ese grupo ya cambió. Actualiza la pantalla.", "That group already changed. Refresh the screen.");
  if (!ID.test(id)) return cambio;
  const r = await tx(async (c) => {
    type U = { uid: string | null };
    const u = (paso === "lista" ? await c.query<U>(`update walkin_queue q set status = 'called', called_at = now(), call_until = now() + make_interval(mins => $3::int) where id = $1::bigint and business_id = $2 and status = 'waiting' and exists (select 1 from businesses b where b.id = $2 and b.status = 'active') returning q.user_id::text as uid`, [id, negocio, GUARDA_MIN])
      : paso === "sentar" ? await c.query<U>(`update walkin_queue q set status = 'seated', ended_at = now() where id = $1::bigint and business_id = $2 and status in ${VIVA} returning q.user_id::text as uid`, [id, negocio])
        : await c.query<U>(`update walkin_queue q set status = 'removed', ended_at = now() where id = $1::bigint and business_id = $2 and status in ${VIVA} returning q.user_id::text as uid`, [id, negocio])).rows[0];
    if (!u) return null;
    await alGuardar?.(c);
    return u;
  });
  if (!r) return cambio;
  if (r.uid && paso !== "sentar") await avisarFila(r.uid, negocio, id, paso === "lista" ? "fila_lista" : "fila_fuera");
  return { ok: true };
}
async function avisarFila(uid: string, negocio: string, id: string, tpl: "fila_lista" | "fila_fuera" | "fila_cerro") {
  const n = (await db().query<{ name: string }>(`select name from businesses where id = $1`, [negocio])).rows[0]?.name ?? "";
  await (await import("./avisos")).avisar(uid, tpl, { negocio: n, min: GUARDA_MIN }, { href: `/n/${negocio}/fila`, ref: ["fila", id], unaVez: `${tpl}:${id}` });
}

/* ── El barrido (cada minuto, lib/barrido.ts) ── El local cerró: los que esperaban salen de la fila; a los que ya se llamó se les deja media hora (están llegando), también con «Cerrar por hoy» (closed_on_at: ese cierra la fecha entera, y sin su hora no se sabía hace cuánto). También termina la fila de
   un local que ya no está activo, la de quien lleva FILA_HORAS (un local de 24 horas no cierra nunca) y el lugar de una cuenta suspendida o borrada: a esa no se le escribe. A los demás se les
   dice, también a los ya llamados. Y el nombre que se anotó en la puerta se borra a las 24 horas. */
const FILA_HORAS = 12;
export async function barrerFila(): Promise<number> {
  await db().query(`update walkin_queue set guest_name = null where guest_name is not null and joined_at < now() - interval '24 hours'`);
  const L = (await db().query<{ id: string; uid: string | null; b: string; avisa: boolean }>(
    `update walkin_queue q set status = 'closed', ended_at = now()
       from (select w.id, coalesce(cuenta_estado(u.status, u.status_until) in ('active', 'muted'), false) as avisa
               from walkin_queue w join cities c on c.id = w.city_id join businesses b on b.id = w.business_id left join users u on u.id = w.user_id
              where w.status in ${VIVA} and (b.status <> 'active' or w.joined_at < now() - make_interval(hours => $1::int) or cuenta_estado(u.status, u.status_until) not in ('active', 'muted')
                 or (not negocio_abierto(w.business_id, now() at time zone c.timezone)
                     and (w.status = 'waiting' or case when b.closed_on = (now() at time zone c.timezone)::date and b.closed_on_at is not null then b.closed_on_at < now() - interval '30 minutes'
                                                          else not negocio_abierto(w.business_id, (now() - interval '30 minutes') at time zone c.timezone) end)))
              order by w.id limit 200 for update of w skip locked) x
      where q.id = x.id and q.status in ${VIVA} returning q.id::text, q.user_id::text as uid, q.business_id as b, x.avisa`, [FILA_HORAS])).rows;
  const U = await import("./barrido-uno"), B = new U.Fallos("filaHoy");
  await B.cada(L.filter((x) => x.uid && x.avisa), (x) => x.id, async (x) => { await avisarFila(x.uid!, x.b, x.id, "fila_cerro"); });
  B.fin();
  return L.length;
}
