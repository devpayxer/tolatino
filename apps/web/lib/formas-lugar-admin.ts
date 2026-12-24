import "server-only";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { FORMAS, FORMA_NOMBRE, type Forma } from "./formas-lugar-comun";

/* Carril PAÍS (DI; 0787) · Super Admin › Sistema › Por estado y ciudad: abrir o cerrar una forma de vender en un lugar. La regla que se pregunta al vender: lib/formas-lugar.ts. */
type Bi = { es: string; en: string };

export type LugarForma = { estado: string; ciudad: string | null; nombre: string; abierta: boolean; propia: boolean; motivo: string | null; at: string | null; por: string | null };
export type FormaAdm = { forma: Forma; lugares: LugarForma[] };

export async function formasAdmin(s: Staff): Promise<FormaAdm[]> {
  const [C, F, B] = await Promise.all([
    db().query<{ id: string; name: string; state: string }>(`select id, name, state from cities order by state, sort, name`),
    db().query<{ forma: Forma; state: string; city: string | null; abierta: boolean; motivo: string; at: string; por: string | null }>(
      `select f.forma, f.state, f.city_id as city, f.abierta, f.reason as motivo, to_char(f.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
              nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as por
         from formas_por_lugar f left join users u on u.id = f.updated_by`),
    db().query<{ state: string }>(`select distinct state from businesses where state is not null`), // un estado sin ciudad nuestra, con un negocio de una de las suyas
  ]);
  const estados = [...new Set([...C.rows.map((c) => c.state), ...F.rows.map((f) => f.state), ...B.rows.map((b) => b.state)])].sort();
  return FORMAS.map((forma) => ({ forma, lugares: estados.flatMap((e): LugarForma[] => {
    const de = F.rows.find((f) => f.forma === forma && f.state === e && !f.city);
    const fila = (ciudad: string | null, nombre: string, x: (typeof F.rows)[number] | undefined): LugarForma => ({ estado: e, ciudad, nombre, abierta: (x ?? de)?.abierta ?? false, propia: !!x, motivo: x?.motivo ?? null, at: x?.at ?? null, por: x?.por ?? null });
    const mias = C.rows.filter((c) => c.state === e && (!s.ciudadesRol.length || s.ciudadesRol.includes(c.id)));
    if (s.ciudadesRol.length && !mias.length) return []; // quien tiene unas ciudades ve esas y el estado que las manda
    return [fila(null, e, de), ...mias.map((c) => fila(c.id, c.name, F.rows.find((f) => f.forma === forma && f.city === c.id)))];
  }) }));
}

/* Lo que está en curso de cada forma: al cerrarla no nace nada nuevo, pero esto termina. $1 = negocios a los que alcanza el cambio. */
const EN_CURSO: Record<Forma, string> = {
  renta_deposito: `select count(*)::int as n from rentals where business_id = any ($1::text[]) and status in ('held', 'out') and deposit_cents > 0`,
  auto_financiamiento: `select count(*)::int as n from operations o join businesses b on b.id = o.business_id
     where o.business_id = any ($1::text[]) and o.kind = 'visit' and b.category_id = 'NEG-DEALER' and o.details->>'what' = 'precal' and o.status in ('pending', 'change_proposed', 'confirmed')`,
  mesa_deposito: `select count(*)::int as n from operations where business_id = any ($1::text[]) and status in ('pending', 'change_proposed', 'confirmed') and (kind = 'private_event' or (kind = 'night' and deposit_cents > 0))`,
  cita_video: `select count(*)::int as n from operations where business_id = any ($1::text[]) and kind = 'appointment' and status in ('pending', 'change_proposed', 'confirmed') and ((details->>'rubro' = 'pro' and details->>'modo' = 'video') or (details->>'rubro' = 'salud' and details->>'tele' = 'true'))`,
  apartado_abonos: `select count(*)::int as n from layaway_plans p join operations o on o.id = p.operation_id where o.business_id = any ($1::text[]) and p.status in ('pending', 'active', 'late')`,
  fiesta_deposito: `select count(*)::int as n from operations where business_id = any ($1::text[]) and kind = 'party' and deposit_cents > 0 and status in ('pending', 'change_proposed', 'confirmed')`,
};

type Res = { ok: true; msg: Bi } | { ok: false; msg: Bi };
const mal = (es: string, en: string): Res => ({ ok: false, msg: { es, en } });
/* sys:editar, con motivo y auditoría. `previo`: lo que veía quien lo cambia; si otra persona lo movió entre medias, no se pisa. Quien tiene solo unas ciudades no cambia un estado entero. */
export async function formaCambiar(s: Staff, x: { forma: string; estado: string; ciudad: string | null; abierta: boolean; previo: boolean }, motivo: string): Promise<Res> {
  if (!s.puede("sys", "editar")) return mal("Tu rol no cambia los interruptores.", "Your role cannot change flags.");
  const forma = FORMAS.find((f) => f === x?.forma), estado = String(x?.estado ?? ""), ciudad = x?.ciudad == null ? null : String(x.ciudad), abierta = x?.abierta === true;
  if (!forma || !/^[A-Z]{2}$/.test(estado)) return mal("Ese interruptor no existe.", "That flag does not exist.");
  if (s.ciudadesRol.length && (!ciudad || !s.ciudadesRol.includes(ciudad))) return mal("Ese lugar no es de tu rol.", "That place is not in your role’s scope.");
  const m = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 300);
  if (m.length < 3) return mal("Escribe el motivo.", "Write the reason.");
  try { return await tx(async (c) => {
    await c.query(`set local lock_timeout = '5s'`); // si alguien está pagando en medio, se dice y se repite: no deja a los demás esperando detrás
    // El mismo candado que toma la puerta (forma_exigir): lo que ya pasó termina de nacer y se cuenta; lo demás espera y encuentra el cambio hecho.
    await c.query(`select pg_advisory_xact_lock(hashtext('forma:' || $1::text || ':' || $2::text))`, [forma, estado]);
    if (!(await c.query(ciudad ? `select 1 from cities where id = $2 and state = $1` : `select 1 where $2::text is null and (exists (select 1 from cities where state = $1) or exists (select 1 from businesses where state = $1))`, [estado, ciudad])).rowCount) return mal("Ese lugar no existe.", "That place does not exist.");
    const F = (await c.query<{ city: string | null; abierta: boolean }>(`select city_id as city, abierta from formas_por_lugar where forma = $1 and state = $2 and (city_id is null or city_id = $3)`, [forma, estado, ciudad])).rows;
    const antes = (F.find((f) => f.city === ciudad) ?? F.find((f) => !f.city))?.abierta ?? false;
    if (antes !== (x.previo === true)) return mal("Alguien cambió este interruptor mientras lo cambiabas. Vuelve a abrirlo para ver lo nuevo.", "Someone changed this flag while you were changing it. Open it again to see the new one.");
    // Una ciudad no se abre por encima de un estado cerrado si quien lo hace solo tiene unas ciudades: eso lo decide quien decide el estado.
    if (ciudad && abierta && s.ciudadesRol.length && !F.find((f) => !f.city)?.abierta) return mal("Su estado está cerrado: lo abre alguien con todas las ciudades.", "Its state is closed: someone with every city opens it.");
    if (antes === abierta) return mal("No cambiaste nada.", "You did not change anything.");
    // A quién alcanza: los de ese estado (por su dirección); en un cambio de ciudad, los de esa ciudad; en uno de estado, los que no tienen fila propia de su ciudad.
    const N = (await c.query<{ id: string }>(
      `select b.id from businesses b join cities ci on ci.id = b.city_id where coalesce(b.state, ci.state) = $2
          and case when $3::text is not null then b.city_id = $3 else not $4::boolean or not exists (select 1 from formas_por_lugar f where f.forma = $1 and f.state = $2 and f.city_id = b.city_id and ci.state = $2) end`, [forma, estado, ciudad, abierta])).rows.map((r) => r.id);
    const n = (await c.query<{ n: number }>(EN_CURSO[forma], [N])).rows[0]?.n ?? 0;
    await c.query(`insert into formas_por_lugar (forma, state, city_id, abierta, reason, updated_by) values ($1, $2, $3, $4, $5, $6)
        on conflict (forma, state, coalesce(city_id, '')) do update set abierta = excluded.abierta, reason = excluded.reason, updated_by = excluded.updated_by, updated_at = now()`, [forma, estado, ciudad, abierta, m, s.id]);
    // Cerrar un estado cierra también las ciudades que tenían su propia decisión: «nadie puede empezar nada nuevo ahí» tiene que ser verdad.
    const C = !ciudad && !abierta ? (await c.query<{ city: string }>(`update formas_por_lugar set abierta = false, reason = $3, updated_by = $4, updated_at = now() where forma = $1 and state = $2 and city_id is not null and abierta returning city_id as city`, [forma, estado, m, s.id])).rows : [];
    for (const x of C) await auditar(c, { actor: s.id, action: "sistema.forma_lugar", targetKind: "forma_lugar", targetId: `${forma}:${estado}:${x.city}`, city: x.city, before: { abierta: "sí" }, after: { abierta: "no", con_su_estado: "sí" }, reason: m });
    await auditar(c, { actor: s.id, action: "sistema.forma_lugar", targetKind: "forma_lugar", targetId: `${forma}:${estado}${ciudad ? `:${ciudad}` : ""}`, ...(ciudad ? { city: ciudad } : {}),
      before: { abierta: antes ? "sí" : "no" }, after: { abierta: abierta ? "sí" : "no", en_curso: n }, reason: m });
    const T = FORMA_NOMBRE[forma];
    return { ok: true, msg: abierta ? { es: `${T.es}: abierto.`, en: `${T.en}: open.` } : { es: `${T.es}: cerrado para lo nuevo. ${n} en curso van a terminar.`, en: `${T.en}: closed for anything new. ${n} in progress will finish.` } };
  }); } catch (e) {
    if ((e as { code?: string }).code === "55P03") return mal("Hay alguien pagando en este momento. Vuelve a intentarlo en unos segundos.", "Someone is paying right now. Try again in a few seconds.");
    throw e;
  }
}
