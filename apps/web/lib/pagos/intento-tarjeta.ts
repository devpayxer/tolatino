import "server-only";
import { db } from "../db";
import { qAcceso } from "../acceso-db";
import type { Consulta, Retencion } from "./pasarela";

/* ADM-50 (24 dic, 1143) · La llave de cada intento de pagar con tarjeta con la persona en la app. Stripe contesta lo mismo a la misma llave durante 24 h: un «no» del banco se repetía
   al volver a probar. Una sola regla para todos los motores, dentro de la pasarela (retener y retenerPlataforma):
   (1) Un «no» definitivo del banco cierra el intento y el siguiente estrena llave, con otra tarjeta o con la misma.
   (2) Un doble toque, un corte de red o volver de la verificación del banco es el MISMO intento: conserva su llave y Stripe contesta lo que ya hizo. Nunca se retiene dos veces.
   (3) Si se retuvo y después se soltó (la reserva no se pudo guardar), volver a pagar también es otro intento.
   (4) Con otra tarjeta (u otro monto) mientras el intento anterior del mismo pago no tiene respuesta, primero se pregunta qué pasó: si quedó retenido se suelta; si no se sabe, se pide
       esperar. Lo mismo con lo que quedó retenido sin compra o con el banco verificando: se cancela antes de retener con la otra. Por eso la pantalla NO estrena clave tras un «no»: la clave dice de qué pago es, y de los intentos lleva la cuenta el servidor.
   Lo que cobra sin la persona delante lleva sus propias intenciones (offsession_charges, subscription_charges, leg_charges) y no pasa por aquí. */
const EN_VUELO_S = 20; // más que lo que se espera a Stripe (15 s): antes de eso, el otro toque sigue en camino
const BUSQUEDA_S = 120; // la búsqueda de Stripe tarda hasta ~1 min en ver lo nuevo
export const ESPERA_BANCO = { es: "Tu banco no contestó el intento anterior. Estamos viendo qué pasó: espera un par de minutos y vuelve a pagar. No se te cobra dos veces.",
  en: "Your bank did not answer the previous attempt. We are checking what happened: wait a couple of minutes and pay again. You will not be charged twice." };

export const BANCO_MUDO = { es: "Tu banco no contestó y todavía no sabemos si retuvo el dinero. Si lo retuvo, se suelta solo: no se te cobra dos veces. Vuelve a intentarlo en un momento.",
  en: "Your bank did not answer and we do not know yet whether it held the money. If it did, the hold is released on its own: you will not be charged twice. Try again in a moment." };

type Pago = { idem: string; pago?: string; pm: string; centavos: number; destino?: string; usuario?: { id: string }; fuera?: boolean; meta: Record<string, string> };
type Mirar = { intento(pi: string): Promise<{ estado: string } | null>; buscar(ref: string, pm: string): Promise<Consulta>; soltar(pi: string, x: { monto: number; persona: string }): Promise<boolean>; simulada(pm: string): boolean };
export type Intento = { id: string | null; idem: string; meta: Record<string, string> };
type Fila = { id: string; n: number; st: string; pi: string | null; meta: Record<string, string>; uid: string; monto: number; destino: string | null };

/* El pago sin su tarjeta: los intentos con distintas tarjetas del mismo pago comparten grupo. Sin la tarjeta en la llave, este registro no aplica. */
// S-100 · Con `pago` (la llave lleva además el monto o la línea) el grupo es ese principio: lo que quedó sin respuesta por otro monto u otra pregunta también se averigua antes.
const grupoDe = (idem: string, pm: string, pago?: string) => { const cola = pm.slice(-24); return /^pm_[A-Za-z0-9_]{3,200}$/.test(pm) && idem.length <= 240 && idem.includes(cola) ? (pago && pago.length >= 8 && idem.startsWith(pago) ? `${pago}*` : idem.replace(cola, "*")) : null; };
const NADA_SALIO = new Set(["modo", "apagado"]); // la pasarela no mandó nada (tarjeta de otro lado, pago apagado)
const CERRADO = new Set(["no", "soltado"]);

const HORAS_LLAVE = 23; // Stripe recuerda la llave un día: pasado eso no se manda otra vez sin preguntar antes
type Abierto = { id: string; pm: string; st: string; hace: number };

const conCompra = async (L: string[]): Promise<string[]> => !L.length ? [] : (await qAcceso<{ pi: string }>({ sistema: "cobros" },
  `select stripe_payment_intent as pi from payments where stripe_payment_intent = any($1::text[]) union all select pi from sponsorship_payments where pi = any($1::text[])`, [L])).rows.map((r) => r.pi);

/* ¿Qué pasó con un intento que nadie contestó? Rechazado o nunca llegó → «no»; retenido → se suelta, salvo el que ya respalda una compra. Falso: todavía no se sabe. */
async function resolver(o: Abierto, persona: string, m: Mirar): Promise<boolean> {
  if (o.st === "enviado" && o.hace < EN_VUELO_S) return false;
  const q = await m.buscar(`card_attempts:${o.id}`, o.pm);
  if (!q.ok) return false;
  const L = "varios" in q ? q.varios : q.hallado ? [q.hallado] : [];
  if (!L.length && !m.simulada(o.pm) && o.hace < BUSQUEDA_S) return false;
  const vivos = L.filter((h) => h.estado !== "fallido"), compras = await conCompra(vivos.map((h) => h.id));
  // Todo lo vivo que no respalda una compra se suelta, también si otra retención del mismo intento sí la respalda: nadie más volvería a mirarla. Si una no se suelta, se vuelve a preguntar.
  for (const h of vivos) if (!compras.includes(h.id) && !(await m.soltar(h.id, { monto: h.centavos, persona }))) return false;
  // La que respalda una compra (se guardó la compra y no la respuesta del intento) se anota como lo que es y no se toca.
  if (compras.length) return !!(await db().query(`update card_attempts set status = 'retenido', payment_intent = $2 where id = $1::bigint and status not in ('no', 'soltado')`, [o.id, compras[0]])).rowCount;
  await cerrar(o.id, vivos.length ? "soltado" : "no", L[0]?.id ?? null);
  return true;
}

/* Antes de ir a la pasarela. `llave` es la base, o la que sigue a una verificación que no terminó (-v<n>). */
export async function empezarIntento(x: Pago, llave: string, m: Mirar): Promise<{ ok: true; i: Intento } | { ok: false; codigo: string; mensaje: { es: string; en: string } }> {
  const grp = x.usuario && !x.fuera && !x.meta.tl_intencion ? grupoDe(x.idem, x.pm, x.pago) : null;
  if (!grp) return { ok: true, i: { id: null, idem: llave, meta: x.meta } };
  const espera = { ok: false as const, codigo: "sin_respuesta", mensaje: ESPERA_BANCO };
  // (4) Los intentos de este mismo pago que nadie contestó: con otra tarjeta, de otro monto o con la llave gastada, o de hace casi un día.
  const abiertos = (await db().query<Abierto>(
    `select id::text, pm, status as st, extract(epoch from now() - sent_at)::int as hace from card_attempts
      where grp = $1 and user_id = $3::uuid and status in ('enviado', 'sin_respuesta', 'revisar') and (status = 'revisar' or base_idem <> $2 or amount_cents <> $4 or destination is distinct from $5 or created_at < now() - make_interval(hours => ${HORAS_LLAVE})) order by card_attempts.id`,
    [grp, x.idem, x.usuario!.id, x.centavos, x.destino ?? null])).rows;
  for (const o of abiertos) if (!(await resolver(o, x.usuario!.id, m))) return espera;
  // La que ya respalda una compra no se toca: con `pago`, el grupo junta varias preguntas de la misma cita (dos «Algo más») y la primera ya tiene su cobro.
  // (4) Con otra tarjeta: lo que la anterior dejó retenido o verificándose se cancela antes. Quien llama tiene tomada la llave del envío: si hubiera compra, ya habría contestado con ella.
  const otras = (await qAcceso<{ id: string; pi: string | null; monto: number }>({ sistema: "cobros" },
    `select id::text, payment_intent as pi, amount_cents as monto from card_attempts where grp = $1 and user_id = $3::uuid and status in ('retenido', 'accion') and base_idem <> $2
        and not exists (select 1 from payments p where p.stripe_payment_intent = card_attempts.payment_intent) and not exists (select 1 from sponsorship_payments s where s.pi = card_attempts.payment_intent) order by card_attempts.id`, [grp, x.idem, x.usuario!.id])).rows;
  for (const o of otras) {
    const st = o.pi ? (await m.intento(o.pi))?.estado : null;
    if (!st || (st !== "canceled" && st !== "failed" && !(await m.soltar(o.pi!, { monto: o.monto, persona: x.usuario!.id })))) return espera;
    await cerrar(o.id, st === "failed" ? "no" : "soltado", o.pi);
  }
  const ultima = async () => (await db().query<Fila>(`select id::text, n, status as st, payment_intent as pi, meta, user_id::text as uid, amount_cents as monto, destination as destino from card_attempts where base_idem = $1 order by n desc limit 1`, [x.idem])).rows[0];
  let f = await ultima();
  if (f && f.uid !== x.usuario!.id) return espera; // la llave de otra persona nunca se usa
  // (3) Lo retenido que ya se soltó, o la verificación que el banco no aceptó, no sirven para otro pago.
  if (f && (f.st === "retenido" || f.st === "accion") && f.pi) {
    const st = (await m.intento(f.pi))?.estado;
    if (!st) return espera; // sin saber cómo está, no se da por retenido
    if (st === "canceled" || (f.st === "accion" && (st === "requires_payment_method" || st === "failed"))) { await cerrar(f.id, st === "canceled" ? "soltado" : "no", f.pi); f = { ...f, st: "soltado" }; }
    // 24 dic · Su llave ya se gastó (cobros › soltarSuelta: se mandó soltar) y el banco la sigue teniendo: se suelta antes de retener de nuevo. Nunca se reusa ni quedan dos.
    else if ((await db().query(`select 1 from payment_actions where pi = $1 and status = 'soltada'`, [f.pi])).rowCount) { if (!(await m.soltar(f.pi, { monto: f.monto, persona: f.uid }))) return espera; await cerrar(f.id, "soltado", f.pi); f = { ...f, st: "soltado" }; }
    // Retenido por otro monto (o para la cuenta del dueño anterior) y sin compra que lo use: se suelta antes de retener el nuevo.
    else if (f.monto !== x.centavos || (f.destino && f.destino !== (x.destino ?? null))) { if (!(await m.soltar(f.pi, { monto: f.monto, persona: f.uid }))) return espera; await cerrar(f.id, "soltado", f.pi); f = { ...f, st: "soltado" }; }
  }
  if (!f || CERRADO.has(f.st)) {
    await db().query(`insert into card_attempts (base_idem, grp, n, user_id, pm, amount_cents, meta, destination) values ($1, $2, $3, $4::uuid, $5, $6, $7::jsonb, $8) on conflict (base_idem, n) do nothing`,
      [x.idem, grp, f ? f.n + 1 : 0, x.usuario!.id, x.pm, x.centavos, JSON.stringify(x.meta), x.destino ?? null]);
    f = (await ultima())!;
  // 25 dic · Se sigue con el mismo intento y se renueva su hora: el barrido (sinRespuesta) no lo toma mientras se guarda la compra. Si ya lo tomó para soltarlo ('revisar'), se pide esperar.
  } else if (!(await db().query(`update card_attempts set status = case when status in ('retenido', 'accion') then status else 'enviado' end, sent_at = now() where id = $1::bigint and status in ('enviado', 'sin_respuesta', 'retenido', 'accion')`, [f.id])).rowCount) return espera;
  // Los datos son los de la primera vez (el número de la orden cambia en cada toque): con la misma llave y otros datos, Stripe no contesta lo que ya hizo.
  return { ok: true, i: { id: f.id, idem: f.n ? `${llave}-r${f.n}` : llave, meta: { ...f.meta, tl_intencion: `card_attempts:${f.id}` } } };
}

async function cerrar(id: string, st: "no" | "soltado", pi: string | null) {
  await db().query(`update card_attempts set status = $2, payment_intent = coalesce($3, payment_intent), done_at = now() where id = $1::bigint and status not in ('no', 'soltado')`, [id, st, pi]);
}
/* Después de la pasarela. Solo un «no» definitivo cierra el intento: sin respuesta sigue siendo el mismo. Si la anotación falla, el intento queda «enviado» (el siguiente toque usa la
   misma llave) y lo que contestó el banco llega igual a quien llamó: una retención hecha nunca se pierde por no poder anotarla. */
export async function cerrarIntento(i: Intento, r: Retencion): Promise<Retencion> {
  if (!i.id) return r;
  // Sin un «sí» ni un «no» del banco no se dice que no se cobró: puede haber quedado retenido. Aquí, para todos los que retienen (el barrido de card_attempts lo suelta).
  if (!r.ok && !r.definitivo && !NADA_SALIO.has(r.codigo) && r.codigo !== "otro_monto") r = { ...r, sinSaber: true, mensaje: BANCO_MUDO };
  try {
    if (r.ok) await db().query(`update card_attempts set status = $2, payment_intent = $3 where id = $1::bigint and status not in ('no', 'soltado')`, [i.id, r.estado, r.pi]);
    else if (r.definitivo || NADA_SALIO.has(r.codigo)) await cerrar(i.id, "no", null);
    // La misma llave con otros datos (también si ya había retenido: otro destino u otra comisión): esa llave ya hizo algo y no sirve más; el siguiente toque pregunta primero qué fue y lo suelta.
    else await db().query(`update card_attempts set status = $2 where id = $1::bigint and (status = 'enviado' or ($3::boolean and status in ('retenido', 'accion')))`, [i.id, r.otraLlave ? "revisar" : "sin_respuesta", !!r.otraLlave]);
  } catch { /* queda «enviado» */ }
  return r;
}

/* 25 dic · El banco no contestó y la persona no volvió a intentarlo: nadie preguntaba qué pasó y, si se había retenido, el dinero seguía apartado sin compra ni alerta. El barrido lo
   pregunta con la regla de siempre (resolver): lo retenido sin compra se suelta. Primero se toma ('revisar'), así un toque que llega a la vez espera. Lo que sigue sin saberse se pregunta otra vez.
   También lo que quedó retenido sin compra porque el proceso murió antes de guardarla (últimos 2 días). La hora que cuenta es la del último toque: la compra que se está guardando aún no se ve. */
export const SIN_RESPUESTA_MIN = 10;
export async function sinRespuesta(m: Mirar): Promise<number> {
  const V = (await qAcceso<{ id: string; hace: number }>({ sistema: "cobros" },
    `select i.id::text, extract(epoch from now() - i.sent_at)::int as hace from card_attempts i where i.sent_at < now() - make_interval(mins => ${SIN_RESPUESTA_MIN})
        and ((i.status in ('enviado', 'sin_respuesta', 'revisar') and i.created_at > now() - interval '10 days')
          or (i.status = 'retenido' and i.sent_at > now() - interval '2 days' and i.payment_intent is not null
            and not exists (select 1 from payments p where p.stripe_payment_intent = i.payment_intent) and not exists (select 1 from sponsorship_payments s where s.pi = i.payment_intent)
            and not exists (select 1 from payment_actions v where v.pi = i.payment_intent and v.status in ('pendiente', 'verificada'))))
        order by i.sent_at, i.id limit 30`)).rows;
  // Se toman de una vez y solo los que siguen quietos: un toque que llegó entre medias ya renovó su hora, y otro barrido no toma el mismo.
  const L = !V.length ? [] : (await db().query<Omit<Abierto, "hace"> & { uid: string }>(
    `update card_attempts set status = 'revisar', sent_at = now() where id = any($1::bigint[]) and status in ('enviado', 'sin_respuesta', 'revisar', 'retenido') and sent_at < now() - make_interval(mins => ${SIN_RESPUESTA_MIN})
      returning id::text, pm, status as st, user_id::text as uid`, [V.map((v) => v.id)])).rows.map((o) => ({ ...o, hace: V.find((v) => v.id === o.id)?.hace ?? 0 }));
  let n = 0;
  for (const o of L) try { if (await resolver(o, o.uid, m)) n++; } catch (e) { console.error(`[intento] ${o.id}: no se pudo averiguar (se vuelve a preguntar): ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
  return n;
}
