import "server-only";
import { valor } from "./config";
import { db, tx } from "./db";
import { FRASES_CLIENTE, textoClienteLimpio, type BiC } from "./chat-cliente-frases";
import { NUM_REPARTO, repartoSql } from "./reparto-comun";

/* 9w-con (parte 3) · Chat del cliente con su repartidor (pantallas 46-47). TODO lo decide el servidor: el cliente es el de ESE pedido (o.user_id), la entrega está
   activa («confirmed») con un repartidor, el interruptor `reparto.chat_cliente` de la ciudad está encendido (la base lo vuelve a mirar: disparador
   delivery_messages_cliente_vivo) y hay un tope por pedido (el mismo de los mensajes del repartidor: Configuración › Repartidor). Nunca se dice el teléfono de nadie. */
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as BiC });
export type MsgHilo = { t: BiC; mio: boolean; at: string };

export async function chatClienteEncendido(ciudadId: string): Promise<boolean> {
  return (await db().query<{ on: boolean }>(`select flag_en_ciudad('reparto.chat_cliente', $1) as on`, [ciudadId])).rows[0]?.on === true;
}

/* El hilo de MI pedido (solo del cliente de ese pedido). `activo` = ¿se puede escribir ahora? (entrega activa, repartidor, interruptor y tope). */
export async function hiloDelCliente(userId: string, numero: string): Promise<{ activo: boolean; nombre: string; msgs: MsgHilo[]; restan: number } | null> {
  if (!NUM_REPARTO.test(String(numero))) return null;
  const o = (await db().query<{ id: string; activo: boolean; nombre: string | null; en: boolean }>(
    `select o.id::text, (o.status = 'confirmed' and o.driver_id is not null) as activo, d.display_name as nombre, flag_en_ciudad('reparto.chat_cliente', o.city_id) as en
       from operations o left join delivery_drivers d on d.id = o.driver_id and (d.business_id = o.business_id or d.kind = 'independent') where o.number = $2 and o.user_id = $1::uuid and ${repartoSql("o")}`, [userId, numero])).rows[0];
  if (!o || !o.en) return null;
  const r = (await db().query<{ kind: string; body: string | null; sender: string; at: string }>(
    `select kind, body, sender, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at from delivery_messages where operation_id = $1::bigint order by at, id`, [o.id])).rows;
  const msgs = r.map((x): MsgHilo => ({ mio: x.sender === "client", at: x.at,
    t: x.kind === "texto" ? { es: x.body ?? "", en: x.body ?? "" } : x.kind in FRASES_CLIENTE ? FRASES_CLIENTE[x.kind as keyof typeof FRASES_CLIENTE] : { es: x.kind, en: x.kind } }));
  const max = await valor("rep_mensajes_max");
  const mios = r.filter((x) => x.sender === "client").length;
  return { activo: o.activo, nombre: (o.nombre ?? "").split(" ")[0] || "", msgs, restan: Math.max(0, max - mios) };
}

export async function escribirAlRepartidor(userId: string, numero: string, kind: string, texto: string): Promise<{ ok: true } | { ok: false; msg: BiC }> {
  if (!NUM_REPARTO.test(String(numero)) || !(kind in FRASES_CLIENTE || kind === "texto")) return no("Elige qué decirle.", "Choose what to say.");
  const body = kind === "texto" ? textoClienteLimpio(texto) : null;
  if (kind === "texto" && !body) return no("Escribe un mensaje corto (hasta 160 letras), sin números de teléfono ni enlaces.", "Write a short message (up to 160 letters), without phone numbers or links.");
  const max = await valor("rep_mensajes_max");
  try {
    return await tx(async (c) => {
      const o = (await c.query<{ id: string; city: string; did: string }>(
        `select o.id::text, o.city_id as city, o.driver_id::text as did from operations o
          where o.number = $2 and o.user_id = $1::uuid and ${repartoSql("o")} and o.status = 'confirmed' and o.driver_id is not null for update of o`, [userId, numero])).rows[0];
      if (!o) return no("Este pedido ya no tiene entrega activa.", "This order no longer has an active delivery.");
      const n = (await c.query<{ n: number }>(`select count(*)::int as n from delivery_messages where operation_id = $1::bigint and sender = 'client'`, [o.id])).rows[0]!.n;
      if (n >= max) return no("Ya escribiste varias veces. Si necesitas algo más, llama al repartidor.", "You already wrote several times. If you need anything else, call the driver.");
      await c.query(`insert into delivery_messages (operation_id, city_id, driver_id, kind, body, sender) values ($1::bigint, $2, $3::bigint, $4, $5, 'client')`, [o.id, o.city, o.did, kind, body]);
      return { ok: true as const };
    });
  } catch (e) {
    if (/reparto\.chat_cliente|entrega activa/.test(String((e as Error)?.message))) return no("El chat todavía no está disponible aquí.", "Chat is not available here yet.");
    throw e;
  }
}

/* Lo que el cliente le escribió, para el repartidor de ESE pedido (lo lee quien lleva el pedido, lo filtra quien llama). */
export async function mensajesDelCliente(opId: string): Promise<{ t: BiC; at: string }[]> {
  const r = (await db().query<{ kind: string; body: string | null; at: string }>(
    `select kind, body, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at from delivery_messages where operation_id = $1::bigint and sender = 'client' order by at, id limit 20`, [opId])).rows;
  return r.map((x) => ({ at: x.at, t: x.kind === "texto" ? { es: x.body ?? "", en: x.body ?? "" } : FRASES_CLIENTE[x.kind as keyof typeof FRASES_CLIENTE] ?? { es: "", en: "" } }));
}
