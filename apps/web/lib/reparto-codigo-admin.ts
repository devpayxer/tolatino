import "server-only";
import { type Staff } from "./admin";
import { tx } from "./db";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 9w-12q1 · Super Admin › el detalle de un envío › «Abrir el código» (auditoría del triángulo de 9w, hueco 1: el código del tramo bloqueado, sin salida). El
   código de entrega de un tramo se bloquea al quinto equivocado y nadie lo podía abrir. El equipo con «Transacciones › aprobar», en las ciudades de su rol, lo
   abre con su motivo (3 a 200 letras), solo si el tramo está en la entrega, el código bloqueado y sin verificar, y una sola vez por tramo. La DECISIÓN y la
   auditoría son de la base (tramo_codigo_abrir, 0308: vuelve a exigir el permiso, la ciudad y lo suyo; candado; su renglón en delivery_leg_code_opens y en
   audit_entries en la misma transacción). Aquí: el permiso, la ciudad, lo suyo (su persona o un negocio suyo: lo decide otra persona del equipo, como las
   acciones vecinas), el mensaje claro y el aviso al repartidor. Nunca se lee ni se devuelve el código. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
const ID = /^[0-9]{1,18}$/;
// Lo que la base contesta con su mensaje claro (tramo_codigo_abrir): se traduce; cualquier otro error sube tal cual.
const DE_LA_BASE: [RegExp, Bi][] = [
  [/tramo_codigo_abrir: el motivo va de 3 a 200/, { es: "Escribe el motivo (de 3 a 200 letras).", en: "Write the reason (3 to 200 characters)." }],
  [/tramo_codigo_abrir: lo abre el equipo/, { es: "Tu rol no abre códigos.", en: "Your role does not open codes." }],
  [/tramo_codigo_abrir: ese tramo no existe/, { es: "Ese viaje no existe.", en: "That trip does not exist." }],
  [/tramo_codigo_abrir: en ese viaje está tu cuenta/, { es: "En ese viaje está tu cuenta o tu negocio: lo decide otra persona del equipo.", en: "Your account or business is part of that trip: another team member decides it." }],
  [/tramo_codigo_abrir: ese tramo no está en la entrega/, { es: "Ese tramo ya no está en la entrega: no hay código que abrir.", en: "That leg is no longer at the drop-off: there is no code to open." }],
  [/tramo_codigo_abrir: ese código no está bloqueado/, { es: "Ese código no está bloqueado.", en: "That code is not locked." }],
  [/tramo_codigo_abrir: ese código ya se abrió una vez/, { es: "Ese código ya se abrió una vez y no se abre otra. Si no puede entregar, el repartidor marca «Nadie recibe» y lo lleva de vuelta.", en: "That code was already opened once and does not open again. If the driver cannot deliver, they mark “No one is there” and take it back." }],
];

export async function abrirCodigoEquipo(s: Staff, legId: string, motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no abre códigos.", "Your role does not open codes.");
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim();
  if (m.length < 3 || m.length > 200) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");
  if (!ID.test(String(legId ?? ""))) return no("Ese viaje no existe.", "That trip does not exist.");
  let r: { ok: false; msg: Bi } | { ok: true; numero: string; repartidor: string | null };
  try {
    r = await tx(async (c) => {
      const k = (await c.query<{ ciudad: string; pide: string; negocio: string | null; repartidor: string | null }>(
        `select l.city_id as ciudad, sh.requested_by::text as pide, sh.business_id as negocio, (select d.user_id::text from delivery_drivers d where d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent')) as repartidor
           from delivery_legs l join shipments sh on sh.operation_id = l.operation_id
          where l.id = $1::bigint and ($2::text[] is null or l.city_id = any($2::text[])) for update of l`, [legId, s.cities.length ? s.cities : null])).rows[0];
      if (!k) return no("Ese viaje no existe.", "That trip does not exist.");
      if (await esSuPersona(c, s.id, k.pide, k.repartidor)) return no("En ese viaje está tu cuenta (lo pidió o lo lleva): lo decide otra persona del equipo.", "Your account is part of that trip (it requested it or delivers it): another team member decides it.");
      if (await esSuNegocio(c, s.id, k.negocio)) return no("Ese viaje es de un negocio tuyo: lo decide otra persona del equipo.", "That trip belongs to a business of yours: another team member decides it.");
      const j = (await c.query<{ j: { numero: string; repartidor: string | null } }>(`select tramo_codigo_abrir($1::bigint, $2::uuid, $3) as j`, [legId, s.id, m])).rows[0]!.j;
      return { ok: true as const, numero: j.numero, repartidor: j.repartidor };
    });
  } catch (e) {
    const msg = String((e as Error)?.message ?? "");
    const h = DE_LA_BASE.find(([re]) => re.test(msg));
    if (h) return { ok: false, msg: h[1] };
    throw e;
  }
  if (!r.ok) return r;
  // El aviso al repartidor: ya puede intentar otra vez. Un aviso que no sale no deshace la apertura (ya quedó en la base y en la auditoría).
  if (r.repartidor) {
    const { avisar } = await import("./avisos");
    await avisar(r.repartidor, "drv_codigo_abierto", { num: r.numero }, { href: "/repartidor", ref: ["leg", legId], unaVez: `codigo_abierto:${legId}` }).catch((e) => console.error(`[codigo] aviso del envío ${r.numero}:`, (e as Error)?.message));
  }
  return { ok: true };
}
