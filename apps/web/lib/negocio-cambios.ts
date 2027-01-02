import "server-only";
import { marcarDerivados } from "./tipo-cambio";
import type { PoolClient } from "pg";
import { candadoEquipo, quitarProfesional } from "./equipo-permisos";
import { asegurarTarifa } from "./tarifa";
import { accesoPuesto, ponerAcceso, volverAcceso } from "./acceso-db";
import { cuentaDe } from "./cierre-citas";
import { cuantas } from "./cierre-txt";
import { candados, mirandoEn, type Fuera } from "./fuera-de-horario";

/* 9n-8 · Cambios sensibles de un NEGOCIO (sensitive_changes mergeBiz · changeCategory · transferOwner, 0019): los pide una persona del
   equipo desde el 360° o desde «Posibles duplicados» y los aplica OTRA en Colas › Cambios sensibles (acciones-colas.ts decidirCambio). Aquí
   vive lo que pasa al aplicarlos, dentro de la transacción de la decisión; los avisos salen después (los devuelve cada función).
   Nada se borra: el duplicado queda «merged» con merged_into (su ficha redirige al que queda), las filas que se mueven cambian de dueño y
   lo demás se queda con su negocio (las operaciones y el dinero no se mueven: su liquidación es de la cuenta de cobro de ESE negocio). */
type Bi = { es: string; en: string };
export type Aviso = { uid: string; tpl: string; vars: Record<string, string | Bi>; href: string; ref: [string, string] };
export type Aplicado = { ok: true; dentro?: number; avisos: Aviso[]; antes: Record<string, unknown>; despues: Record<string, unknown> } | { ok: false; msg: string; en?: string };

const enPalabras = (L: Fuera[]) => { const n = cuantas(cuentaDe(L)); return { cuantas: n.es, cuantas_en: n.en }; };
const VIVO = ["active", "temp_closed", "hidden", "suspended"];
const nombreDe = async (c: PoolClient, uid: string | null) => (uid ? (await c.query<{ n: string }>(
  `select coalesce(nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), ''), 'Dueño') as n from users where id = $1`, [uid])).rows[0]?.n ?? "Dueño" : null);

/* Los traspasos vivos de estos negocios, con sus candados en el orden de la casa (caso → cambio → negocio → traspaso). Se llama ANTES de bloquear el negocio:
   quien cambie el dueño por otro camino puede tener que cerrarlos (cerrarTraspaso). Con el negocio ya bloqueado se vuelven a leer: si mientras se esperaba nació un cambio que
   no se bloqueó, tomarlo ahora sería al revés del orden; se deshace todo y se empieza otra vez (conTraspasos). */
export class TraspasoCambio extends Error { constructor() { super("traspaso: nació un cambio mientras se esperaba el negocio"); } }
export async function conTraspasos<T>(f: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) try { return await f(); } catch (e) { if (!(e instanceof TraspasoCambio) || i >= 4) throw e; }
}
const cambiosVivos = async (c: PoolClient, negocios: string[]) => {
  await ponerAcceso(c, { sistema: "traspaso" });
  return (await c.query<{ cs: string | null }>(`select change_id as cs from negocio_traspasos where business_id = any($1::text[]) and status in ('offered', 'accepted') order by negocio_traspasos.id`, [negocios])).rows.map((x) => x.cs).filter((x): x is string => !!x);
};
export async function tomarTraspasos(c: PoolClient, negocios: string[]): Promise<void> {
  const antes = await accesoPuesto(c), T = await cambiosVivos(c, negocios);
  if (T.length) {
    await c.query(`select 1 from queue_items where subject_kind = 'sensitive_change' and subject_id = any($1::text[]) order by id for update`, [T]);
    await c.query(`select 1 from sensitive_changes where id = any($1::text[]) order by id for update`, [T]);
  }
  await c.query(`select 1 from businesses where id = any($1::text[]) order by id for update`, [negocios]);
  if ((await cambiosVivos(c, negocios)).some((x) => !T.includes(x))) throw new TraspasoCambio();
  await volverAcceso(c, antes);
}

/* Un traspaso vivo termina sin aplicarse, con su cambio, su caso y su auditoría, en la transacción de quien llama (con los candados tomados). Null si ya no estaba vivo. */
export type Cerrado = { id: string; negocio: string; nombre: string; de: string; a: string | null };
export async function cerrarTraspaso(c: PoolClient, x: { id: string; estado: "declined" | "canceled" | "expired" | "rejected"; actor: { kind: "user" | "staff" | "system"; id: string | null }; razon: string }): Promise<Cerrado | null> {
  const previo = await accesoPuesto(c);
  await ponerAcceso(c, { sistema: "traspaso" });
  const t = (await c.query<Cerrado & { cs: string | null; ciudad: string; antes: string }>(
    `with v as (select id, status from negocio_traspasos where id = $1::bigint and status in ('offered', 'accepted') for update)
     update negocio_traspasos t set status = $2, ended_at = now(), end_reason = $3 from v, businesses b where t.id = v.id and b.id = t.business_id
     returning t.id::text, t.business_id as negocio, b.name as nombre, t.from_user::text as de, t.to_user::text as a, t.change_id as cs, t.city_id as ciudad, v.status as antes`, [x.id, x.estado, x.razon])).rows[0];
  if (!t) { await volverAcceso(c, previo); return null; }
  if (t.cs) {
    await c.query(`update sensitive_changes set status = 'rejected', decided_at = now(), decision_reason = $2 where id = $1 and status = 'pending'`, [t.cs, `Traspaso cerrado: ${x.razon}`]);
    await c.query(`update queue_items set status = 'decided', decision = 'canceled', decided_at = now() where subject_kind = 'sensitive_change' and subject_id = $1 and status = 'open'`, [t.cs]);
  }
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ($1, $2, 'traspaso.cerrar', 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [x.actor.kind, x.actor.id, t.negocio, t.ciudad, JSON.stringify({ estado: t.antes }), JSON.stringify({ estado: x.estado, razon: x.razon, traspaso: t.id, pedido: t.cs })]);
  await volverAcceso(c, previo);
  return { id: t.id, negocio: t.negocio, nombre: t.nombre, de: t.de, a: t.a };
}
const cerrarVivos = async (c: PoolClient, negocio: string, quien: string | null, avisos: Aviso[], razon = "cambio_de_dueno") => {
  const previo = await accesoPuesto(c);
  await ponerAcceso(c, { sistema: "traspaso" });
  const V = (await c.query<{ id: string }>(`select id::text from negocio_traspasos where business_id = $1 and status in ('offered', 'accepted') order by negocio_traspasos.id`, [negocio])).rows;
  await volverAcceso(c, previo);
  for (const t of V) {
    const x = await cerrarTraspaso(c, { id: t.id, estado: "canceled", actor: { kind: quien ? "staff" : "system", id: quien }, razon });
    if (x) for (const u of [x.de, x.a]) if (u) avisos.push({ uid: u, tpl: "traspaso_cerrado", vars: { negocio: x.nombre }, href: "/soporte", ref: ["business", negocio] });
  }
};

/* 24 dic (Arreglos, CTA-2; decisión KB) · Freno: un negocio que ya cobra por la app no cambia de dueño todavía. La cuenta de cobro es de quien la abrió: soltarla del negocio, con
   lo que esa persona ya cobró y sus devoluciones, es otra pieza; el commit que la traiga quita este freno. Lo miran, con el negocio bloqueado, el traspaso (pedir, aceptar y aplicar),
   la transferencia del equipo, el reclamo y la fusión que pasa el dueño. Guardián traspasoConDosFirmas. */
export const COBRA_POR_LA_APP = { es: "Este negocio ya cobra por la app: por ahora no puede cambiar de dueño.", en: "This business already takes payments in the app: for now it can’t change owners." };
export async function cobraPorLaApp(c: PoolClient, negocio: string): Promise<boolean> {
  const antes = await accesoPuesto(c); // la mira el sistema, llame quien llame: sin declararlo, la base no enseña la fila y el freno no frenaría
  await ponerAcceso(c, { sistema: "traspaso" });
  const cobra = !!(await c.query(`select 1 from stripe_accounts where business_id = $1`, [negocio])).rowCount;
  await volverAcceso(c, antes);
  return cobra;
}

/* El ÚNICO sitio que cambia el dueño de un negocio (traspaso, transferencia del equipo, reclamo y fusión), con el negocio ya bloqueado; quien llama lo audita y
   manda los avisos que devuelve después de guardar. El anterior sale del panel con su razón, y con él:
   · la tarjeta guardada se suelta siempre, sea de quien sea: Pro queda sin tarjeta y los patrocinios vivos, sin renovación (lo ya pagado se cumple). Lo que esperaba la
     verificación de un banco lo suelta quien llama, después de guardar (lib/suscripcion.ts › soltarVerificacionesDelAnterior), y el barrido si aquello falla;
   · si el negocio tiene cuenta de cobro, los envíos al banco esperan a que el nuevo dueño la confirme (payout_holds 'traspaso');
   · las invitaciones sin aceptar vencen (la del teléfono del nuevo dueño se vuelve su fila), su fila de la puerta se cierra y un traspaso vivo también.
   Trabaja como el sistema y al terminar le devuelve a la transacción la declaración de quien llama. */
export async function ponerDueno(c: PoolClient, bid: string, uid: string, razon: "transfer" | "merged" | "claim", aprobo: string | null): Promise<Aviso[]> {
  const antes = await accesoPuesto(c);
  await ponerAcceso(c, { sistema: "traspaso" });
  const avisos: Aviso[] = [];
  const b = (await c.query<{ name: string; owner: string | null }>(`select name, owner_user_id::text as owner from businesses where id = $1`, [bid])).rows[0]!;
  const u = (await c.query<{ nombre: string; phone: string | null }>(
    `select coalesce(nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), ''), 'Dueño') as nombre, phone from users where id = $1`, [uid])).rows[0]!;
  await c.query(`update business_members set status = 'removed', removed_reason = $3, removed_at = now(), panel_access = '{}', updated_at = now()
                  where business_id = $1 and kind = 'owner' and status = 'active' and user_id is distinct from $2`, [bid, uid, razon]);
  const ya = (await c.query(`update business_members set kind = 'owner', panel_access = '{all}', leaving = null, panel_off_at = null, panel_off_by = null, panel_off_reason = null, updated_at = now() where business_id = $1 and user_id = $2 and status = 'active'`, [bid, uid])).rowCount;
  // `leaving` fuera: si estaba saliendo del equipo y ahora es quien es dueño, ya no sale (sin esto quedaba sin panel, y la baja se la llevaba al decidir su última cita).
  // La fila que esperaba a su mismo teléfono se vuelve la suya; las demás invitaciones sin aceptar (equipo y puerta) vencen.
  const suya = ya || !u.phone ? 0 : (await c.query(
    `update business_members set user_id = $2, kind = 'owner', panel_access = '{all}', status = 'active', invite_code = null, invite_expires_at = null, accepted_at = now(), panel_off_at = null, panel_off_by = null, panel_off_reason = null, updated_at = now()
      where id = (select m.id from business_members m where m.business_id = $1 and m.phone = $3 and m.status in ('invited', 'requested') and m.kind = 'staff' limit 1)`, [bid, uid, u.phone])).rowCount;
  await c.query(`update business_members set status = 'removed', removed_reason = 'expired', removed_at = now(), panel_access = '{}', invite_code = null, updated_at = now()
                  where business_id = $1 and (status = 'invited' or (status = 'requested' and phone = $2))`, [bid, u.phone]);
  await c.query(`update door_staff set invite_expires_at = least(invite_expires_at, now()), updated_at = now() where business_id = $1 and status = 'invited'`, [bid]);
  if (b.owner && b.owner !== uid) await c.query(`update door_staff set status = 'removed', removed_at = now(), removed_by = $3::uuid, removed_reason = 'Cambió el dueño del negocio', invite_code = null where business_id = $1 and user_id = $2::uuid and status <> 'removed'`, [bid, b.owner, aprobo]);
  if (!ya && !suya) await c.query(
    `insert into business_members (business_id, user_id, kind, display_name, phone, panel_access, status)
     values ($1, $2, 'owner', $3, case when exists (select 1 from business_members o where o.business_id = $1 and o.phone = $4 and o.status = 'active') then null else $4 end, '{all}', 'active')`, [bid, uid, u.nombre, u.phone]);
  await c.query(`update businesses set owner_user_id = $2, origin = case when $3::text = 'claim' and origin is distinct from 'self' then 'claim' else origin end, updated_at = now() where id = $1`, [bid, uid, razon]);
  // Con otro dueño, ninguna tarjeta de antes paga más.
  if (b.owner !== uid) {
    await c.query(`update subscriptions set card_pm = null, payer_user_id = null, trial_choice = case when trial_choice = 'card' then 'none' else trial_choice end, updated_at = now()
                    where business_id = $1 and (payer_user_id is not null or card_pm is not null)`, [bid]);
    await (await import("./patrocinio")).soltarTarjetaDelAnterior(c, bid);
    await (await import("./patrocinio-evento")).soltarTarjetaDelAnteriorEvento(c, bid);
  }
  if (b.owner !== uid && (await c.query(
    `insert into payout_holds (business_id, cause, reason, held_by) select a.business_id, 'traspaso', 'Cambió el dueño: falta que confirme la cuenta de cobro', $2::uuid from stripe_accounts a where a.business_id = $1
     on conflict (business_id, cause) where released_at is null do nothing`, [bid, aprobo])).rowCount)
    avisos.push({ uid, tpl: "traspaso_cuenta_cobro", vars: { negocio: b.name }, href: `/panel/${bid}/cobros`, ref: ["business", bid] });
  if (b.owner !== uid) await (await import("./ayuda-de-quien")).pasarLoDeAntes(c, bid); // las ayudas de lo que se vendió antes las atiende el equipo
  await cerrarVivos(c, bid, aprobo, avisos);
  await volverAcceso(c, antes);
  return avisos;
}

/* Lo que un negocio tiene en curso, dicho para el equipo: con algo de esto no se fusiona ni se cierra por reincidencia (derechos de autor). */
const EN_CURSO: Record<string, [string, string]> = { order: ["pedidos", "orders"], market_order: ["pedidos de Market", "Market orders"], hold: ["apartados", "holds"], appointment: ["citas", "appointments"], party: ["fiestas", "parties"], private_event: ["eventos privados", "private events"], table: ["mesas", "tables"], night: ["noches", "nights"], trip: ["viajes", "trips"], enrollment: ["inscripciones", "enrollments"], visit: ["visitas", "visits"], tickets: ["compras de boletos", "ticket orders"], rental: ["rentas", "rentals"], plan: ["planes", "plans"] };
export async function enCurso(c: Pick<PoolClient, "query">, id: string): Promise<{ es: string; en: string }[]> {
  const L = (await c.query<{ k: string; n: number }>(`select kind as k, count(*)::int as n from operations where business_id = $1 and kind = any ($2::text[]) and status in ('pending', 'change_proposed', 'confirmed') group by kind order by kind`, [id, Object.keys(EN_CURSO)])).rows;
  const R = L.map((x) => ({ es: `${EN_CURSO[x.k]![0]}: ${x.n}`, en: `${EN_CURSO[x.k]![1]}: ${x.n}` }));
  if ((await c.query(`select 1 from subscriptions where business_id = $1 and status in ('active', 'past_due', 'canceling') limit 1`, [id])).rowCount) R.push({ es: "suscripción Pro", en: "Pro subscription" });
  return R;
}

/* Fusionar: `dup` se une a `queda`. Reseñas (las que no chocan con una de la misma persona en el que queda), seguidores y guardados pasan al que
   queda; el duplicado queda «merged» (sale de todo y su ficha redirige). Si el que queda no tiene dueño y el duplicado sí, el dueño pasa con él. */
export async function aplicarFusion(c: PoolClient, x: { queda: string; dup: string; aprobo: string; motivo: string }): Promise<Aplicado> {
  for (const id of [x.queda, x.dup].sort()) await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [id]); // E-4 · quien sale suelta sus citas: el mismo candado que reservar y confirmar, y antes que las filas
  for (const id of [x.queda, x.dup].sort()) await candadoEquipo(c, id); // S-71 · nadie da partes ni invita mientras cambia el dueño (después del de las citas, como al quitar a alguien)
  await tomarTraspasos(c, [x.queda, x.dup]); // después de los dos candados: quien los tiene escribe filas de este negocio, y al revés se esperarían uno al otro
  const L = (await c.query<{ id: string; name: string; status: string; owner: string | null; city_id: string }>(
    `select id, name, status, owner_user_id::text as owner, city_id from businesses where id = any($1::text[]) order by id for update`, [[x.queda, x.dup]])).rows;
  const q = L.find((b) => b.id === x.queda), d = L.find((b) => b.id === x.dup);
  if (!q || !d) return { ok: false, msg: "Uno de los dos negocios ya no existe." };
  if (!VIVO.includes(q.status) || !VIVO.includes(d.status)) return { ok: false, msg: "Uno de los dos ya está cerrado o fusionado." };
  if (q.city_id !== d.city_id) return { ok: false, msg: "Son de ciudades distintas: no se fusionan." };
  if (!q.owner && d.owner && await cobraPorLaApp(c, q.id)) return { ok: false, msg: COBRA_POR_LA_APP.es, en: COBRA_POR_LA_APP.en };
  if (q.owner && d.owner && q.owner !== d.owner) return { ok: false, msg: "Los dos tienen dueño distinto: que uno reclame o transfiera antes de fusionar." };
  if ((await c.query(`select 1 from operations where business_id = $1 and kind in ('order', 'market_order', 'hold', 'appointment', 'party', 'private_event', 'table', 'night', 'trip', 'enrollment', 'visit', 'tickets', 'rental', 'plan') and status in ('pending', 'change_proposed', 'confirmed') limit 1`, [d.id])).rowCount)
    return { ok: false, msg: "El duplicado tiene pedidos, citas o reservas abiertas: espera a que terminen." };
  if ((await c.query(`select 1 from subscriptions where business_id = $1 and status in ('active', 'past_due', 'canceling') limit 1`, [d.id])).rowCount)
    return { ok: false, msg: "El duplicado paga Pro: cancélalo en su pestaña Dinero antes de fusionar." };
  const movidas = (await c.query<{ id: string }>(
    `update reviews r set business_id = $1 where r.business_id = $2 and r.status <> 'removed'
        and not exists (select 1 from reviews k where k.business_id = $1 and k.user_id = r.user_id and k.status <> 'removed') returning r.id::text`, [q.id, d.id])).rows.map((r) => r.id);
  await (await import("./derechos")).alFusionar(c, q.id, d.id); // sus avisos de derechos de autor, y lo que cuentan, pasan al que queda
  // El historial de respuestas (review_reply_history) es solo inserción: queda con el negocio que respondió; se lee por la reseña.
  await c.query(`select reviews_stats($1)`, [q.id]);
  await c.query(`select reviews_stats($1)`, [d.id]);
  const seg = (await c.query(`insert into follows (follower_user_id, target_kind, target_id, created_at)
                                select follower_user_id, 'business', $1, created_at from follows where target_kind = 'business' and target_id = $2 and ended_at is null
                                on conflict do nothing`, [q.id, d.id])).rowCount ?? 0;
  const fav = (await c.query(`insert into favorites (user_id, kind, target_id, created_at)
                                select user_id, 'business', $1, created_at from favorites where kind = 'business' and target_id = $2
                                on conflict do nothing`, [q.id, d.id])).rowCount ?? 0;
  const pasaDueno = !q.owner && !!d.owner;
  const deDueno = pasaDueno ? await ponerDueno(c, q.id, d.owner!, "merged", x.aprobo) : [];
  await cerrarVivos(c, d.id, x.aprobo, deDueno, "fusion"); // el que se cierra ya no se puede pasar
  await c.query(`update business_members set status = 'removed', removed_reason = 'merged', removed_at = now(), panel_access = '{}', updated_at = now()
                  where business_id = $1 and status = 'active'`, [d.id]);
  await c.query(`update businesses set status = 'merged', merged_into = $2, status_reason = $3, status_at = now(), status_by = $4, updated_at = now() where id = $1`,
    [d.id, q.id, `Fusionado con ${q.name} · ${x.motivo}`.slice(0, 500), x.aprobo]);
  (await import("./video-archivo")).conciliarPronto(d.id); // S-47 · el video del que se cierra sale con él
  const avisos: Aviso[] = d.owner ? [{ uid: d.owner, tpl: "biz_fusionado", vars: { negocio: d.name, queda: q.name }, href: q.owner === d.owner || pasaDueno ? `/panel/${q.id}` : `/n/${q.id}`, ref: ["business", q.id] }, ...deDueno] : deDueno;
  return { ok: true, avisos, antes: { negocios: `${q.name} · ${d.name}` }, despues: { queda: q.name, fusionado: d.name, resenas: movidas.length, seguidores: seg, guardados: fav, dueno: pasaDueno ? "pasó con el duplicado" : "sin cambio", ref: { negocio: d.id } } };
}

/* Cambiar de categoría: cambian sus módulos en la ficha, sus filtros y «lo que importa» en reseñas. Las subcategorías se vacían (el dueño elige
   las de la nueva) y de los filtros quedan solo los que existen en la categoría nueva (o en todas). */
export async function aplicarCategoria(c: PoolClient, x: { id: string; a: string }): Promise<Aplicado> {
  await candados(c, x.id); // antes que el negocio, como la puerta
  await candadoEquipo(c, x.id); // JT · nadie da «Profesional» mientras cambia la categoría; antes que la fila del negocio
  const b = (await c.query<{ name: string; status: string; owner: string | null; cat: string }>(`select name, status, owner_user_id::text as owner, category_id as cat from businesses where id = $1 for update`, [x.id])).rows[0];
  if (!b || !VIVO.includes(b.status)) return { ok: false, msg: "El negocio ya no está activo." };
  if (b.cat === x.a) return { ok: false, msg: "Ya está en esa categoría." };
  const cat = (await c.query<{ es: string; en: string; antes: string }>(`select n.name->>'es' as es, n.name->>'en' as en, (select o.name->>'es' from categories o where o.id = $2) as antes from categories n where n.id = $1`, [x.a, b.cat])).rows[0];
  if (!cat) return { ok: false, msg: "Esa categoría no existe." };
  // Belleza, pieza A · Lo vivo de su categoría de antes sigue: queda por decidir en su Hoy y el dueño recibe el aviso con cuántas son.
  const g = await mirandoEn(c, x.id, () => c.query(`update businesses set category_id = $2, subcategory_ids = '{}',
                   filter_values = array(select v from unnest(filter_values) v where v in (select f.key from filter_options f where f.active and (f.category_id = $2 or f.category_id is null))),
                   updated_at = now() where id = $1`, [x.id, x.a]));
  await asegurarTarifa(c, x.id); // si pasa a Auto u Hogar: su tarifa por hora, la de fábrica (si ya la tuvo, la suya)
  await marcarDerivados(c, x.id); // si ya tuvo la herramienta de esa categoría, el barrido rehace su tarjeta y sus filtros
  const avisos: Aviso[] = b.owner ? [{ uid: b.owner, tpl: "biz_categoria_cambio", vars: { negocio: b.name, categoria: cat.es, categoria_en: cat.en }, href: `/panel/${x.id}`, ref: ["business", x.id] }] : [];
  if (b.owner && g.dentro.length) avisos.push({ uid: b.owner, tpl: "biz_por_decidir", vars: enPalabras(g.dentro), href: `/panel/${x.id}/hoy`, ref: ["business", x.id] });
  avisos.push(...(await quitarProfesional(c, x.id)));
  return { ok: true, dentro: g.dentro.length, avisos, antes: { categoria: cat.antes }, despues: { categoria: cat.es, subcategorias: "las elige el dueño" } };
}

/* Transferir el dueño: el nuevo entra al panel como dueño (todo el acceso) y el anterior sale; los dos reciben su aviso. La cuenta de cobro
   (Stripe) es del NEGOCIO: no cambia; sus envíos al banco esperan a que el nuevo dueño la confirme (ponerDueno).
   Si lo pidió el dueño (x.traspaso), se vuelve a mirar todo bajo los candados: el traspaso sigue aceptado por ESA persona, el dueño sigue siendo quien lo pidió y
   pasaron las 72 h desde que se le avisó. */
export const HORAS_AVISO = 72;
/* La cuenta de quien lo da no está suspendida ni baneada (una suspensión vencida ya no cuenta). Pedir su borrado no lo frena: el traspaso aceptado sigue. */
export async function daActiva(c: Pick<PoolClient, "query">, uid: string): Promise<boolean> {
  return !!(await c.query(`select 1 from users where id = $1::uuid and cuenta_estado(status, status_until) not in ('suspended', 'banned', 'deleted', 'merged')`, [uid])).rowCount;
}
const VIVO_TRASPASO = ["active", "temp_closed", "hidden"];
export async function aplicarTransferencia(c: PoolClient, x: { id: string; a: string; de?: string | null; traspaso?: string | null; aprobo?: string | null }): Promise<Aplicado> {
  const previo = await accesoPuesto(c);
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.id]); // E-4 · quien sale suelta sus citas: el mismo candado que reservar y confirmar, y antes que las filas
  await candadoEquipo(c, x.id); // S-71 · nadie da partes ni invita mientras cambia el dueño (después del de las citas, como al quitar a alguien)
  await tomarTraspasos(c, [x.id]); // después de los dos candados (igual en aplicarFusion)
  await ponerAcceso(c, { sistema: "traspaso" });
  const b = (await c.query<{ name: string; status: string; owner: string | null }>(`select name, status, owner_user_id::text as owner from businesses where id = $1 for update`, [x.id])).rows[0];
  if (!b || !(x.traspaso ? VIVO_TRASPASO : VIVO).includes(b.status)) return { ok: false, msg: "El negocio ya no está activo.", en: "The business is no longer active." };
  if (b.owner === x.a) return { ok: false, msg: "Esa persona ya es la dueña.", en: "That person is already the owner." };
  if (await cobraPorLaApp(c, x.id)) return { ok: false, msg: COBRA_POR_LA_APP.es, en: COBRA_POR_LA_APP.en };
  if (x.traspaso || x.de) {
    const t = (await c.query<{ st: string; a: string | null; de: string; faltan: number | null }>(
      `select status as st, to_user::text as a, from_user::text as de, ceil(extract(epoch from owner_notified_at + make_interval(hours => $3::int) - now()) / 3600)::int as faltan
         from negocio_traspasos where id = $1::bigint and business_id = $2 for update`, [x.traspaso ?? null, x.id, HORAS_AVISO])).rows[0];
    if (!t || t.st !== "accepted" || t.a !== x.a) return { ok: false, msg: "El traspaso ya no está aceptado por esa persona: no se aplica.", en: "The handover is no longer accepted by that person: it is not applied." };
    if (b.owner !== t.de || x.de !== t.de) return { ok: false, msg: "El dueño ya no es quien pidió el traspaso: no se aplica.", en: "The owner is no longer who asked for the handover: it is not applied." };
    if (!(await daActiva(c, t.de))) return { ok: false, msg: "La cuenta del dueño que lo da está suspendida o bloqueada: no se aplica.", en: "The account of the owner handing it over is suspended or banned: it is not applied." };
    if (t.faltan === null) return { ok: false, msg: "Al dueño no le salió ningún aviso a su teléfono: las 72 horas no empezaron.", en: "No notice went out to the owner’s phone: the 72 hours have not started." };
    if (t.faltan > 0) return { ok: false, msg: `El dueño tiene ${HORAS_AVISO} horas desde el aviso para cancelarlo. Faltan ${t.faltan} h.`, en: `The owner has ${HORAS_AVISO} hours from the notice to cancel it. ${t.faltan} h left.` };
  }
  const u = (await c.query<{ status: string; ok: boolean; borrandose: boolean }>(`select status, phone_verified_at is not null as ok, delete_at is not null as borrandose from users where id = $1 for update`, [x.a])).rows[0];
  if (!u || u.status !== "active" || !u.ok || u.borrandose) return { ok: false, msg: "La cuenta del nuevo dueño ya no está activa, se está borrando o no tiene el teléfono verificado.", en: "The new owner’s account is no longer active, is being deleted or does not have a verified phone." };
  const antes = await nombreDe(c, b.owner);
  const nuevo = await nombreDe(c, x.a);
  if (x.traspaso) await c.query(`update negocio_traspasos set status = 'applied', ended_at = now(), end_reason = 'aplicado' where id = $1::bigint and status = 'accepted'`, [x.traspaso]);
  const extra = await ponerDueno(c, x.id, x.a, "transfer", x.aprobo ?? null);
  const avisos: Aviso[] = [x.traspaso ? { uid: x.a, tpl: "traspaso_aplicado", vars: { negocio: b.name, ...nombresGente(await genteDe(c, x.id, x.a)) }, href: `/panel/${x.id}`, ref: ["business", x.id] }
    : { uid: x.a, tpl: "biz_transferido_nuevo", vars: { negocio: b.name }, href: `/panel/${x.id}`, ref: ["business", x.id] }];
  if (b.owner) avisos.push({ uid: b.owner, tpl: "biz_transferido_antes", vars: { negocio: b.name }, href: "/soporte", ref: ["business", x.id] });
  await volverAcceso(c, previo);
  return { ok: true, avisos: [...avisos, ...extra], antes: { dueno: antes ?? "sin dueño", ref: { usuario: b.owner } }, despues: { dueno: nuevo, ref: { usuario: x.a }, ...(x.traspaso ? { traspaso: x.traspaso } : {}) } };
}

/* Quién entra al panel y quién escanea en la puerta (lo ve quien recibe el negocio, antes de aceptar y al aplicarse). Sin el dueño que lo da. */
export type Gente = { nombre: string; panel: boolean; puerta: boolean };
export async function genteDe(c: Pick<PoolClient, "query">, negocio: string, menos: string): Promise<Gente[]> {
  return (await c.query<Gente>(
    `select m.display_name as nombre, true as panel, false as puerta from business_members m where m.business_id = $1 and m.status = 'active' and m.kind <> 'owner' and m.panel_off_at is null and cardinality(m.panel_access) > 0 and m.user_id is distinct from $2::uuid
     union all select d.display_name, false, true from door_staff d where d.business_id = $1 and d.status = 'active' and d.user_id is distinct from $2::uuid
     order by 2 desc, 1 limit 100`, [negocio, menos])).rows;
}
function nombresGente(G: Gente[]): { panel: string | Bi; puerta: string | Bi } {
  const de = (L: Gente[]): string | Bi => (!L.length ? { es: "nadie más", en: "no one else" } : L.length <= 5 ? L.map((x) => x.nombre).join(", ") : { es: `${L.length} personas`, en: `${L.length} people` });
  return { panel: de(G.filter((x) => x.panel)), puerta: de(G.filter((x) => x.puerta)) };
}
