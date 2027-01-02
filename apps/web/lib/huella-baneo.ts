import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PoolClient } from "pg";
import { llaveDerivada } from "./cifrado";
import { txAcceso } from "./acceso-db";
import { db } from "./db";
import { hoyEn } from "./fecha-local";
import { secretoAuth } from "./entorno";
import { MAX_APELACION, MIN_APELACION, type RevisionVista } from "./moderacion-comun";
import { zonaBuena } from "./zona";

/* 24 dic (decisión KR) · La huella del teléfono de una cuenta borrada que estaba baneada por fraude o seguridad. Es un HMAC con una llave propia (HKDF de la del servidor, con su
   etiqueta): sin la llave no dice de qué número es. La guarda solo la purga, al salir el teléfono, y se pregunta por UNA en las dos puertas donde un número entra a To'Latino
   (abrir la cuenta y cambiar de teléfono), siempre con el código de ese número ya probado: nadie averigua números ajenos. La base no deja listarlas (1344). Guardián huellaDeBaneo. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
const ETIQUETA = "telefono-baneado", FICHA_MIN = 30, OTRA_DIAS = 30, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const huellaDe = (tel: string) => createHmac("sha256", llaveDerivada(ETIQUETA, "v1")).update(tel).digest("hex");

/* Con la purga: el teléfono de esa cuenta ya salió en esta misma transacción. La base decide si deja huella (baneo grave vigente). */
export async function guardarHuella(c: Q, cuenta: string, tel: string): Promise<void> {
  // Sin baneo grave, ni se calcula. Si el teléfono salió y la base no pudo guardarla, la función lanza y la purga se deshace: nunca sale sin su huella.
  if ((await c.query(`select 1 where baneo_grave_de($1::uuid) is not null`, [cuenta])).rowCount) await c.query(`select baneo_huella_guardar($1::uuid, $2)`, [cuenta, huellaDe(tel)]);
}

export type Coincide = { id: string; numero: string | null; estado: "open" | "kept" | null; otra: string | null };
export async function mirarHuella(c: Q, tel: string): Promise<Coincide | null> {
  const r = (await c.query<{ id: string | null; revision: string | null; estado: string | null; decidida: Date | null }>(`select id::text, revision::text, estado, decidida from baneo_huella_buscar($1)`, [huellaDe(tel)])).rows[0];
  if (!r?.id) return null;
  const otra = r.estado === "kept" && r.decidida ? r.decidida.getTime() + OTRA_DIAS * 86400e3 : 0;
  return { id: r.id, numero: r.revision ? NUMERO(r.revision) : null, estado: r.estado === "open" || r.estado === "kept" ? r.estado : null, otra: otra > Date.now() ? new Date(otra).toISOString() : null };
}
export const NUMERO = (id: string) => `RN-${id}`;

/* Lo que lee la persona: neutral, igual en las dos puertas. */
export const TEXTO_NUMERO: Bi = { es: "No pudimos usar este número. Si es tuyo, pide que lo revisemos.", en: "We couldn’t use this number. If it’s yours, ask us to review it." };
/* `otra` sale como el DÍA en la zona de la persona (`zona`; sin ciudad segura, la casa): la pantalla lo escribe tal cual. */
export const vistaDe = (h: Coincide, dev: string | null, zona?: string): RevisionVista => ({ ficha: dev && h.estado !== "open" && !h.otra ? fichaDe(h.id, dev) : null, numero: h.numero, estado: h.estado, otra: h.otra ? hoyEn(zonaBuena(zona), new Date(h.otra)) : null });

/* La ficha: la da el servidor a quien acaba de probar ese número, 30 min y solo en ese aparato. */
const firma = (cuerpo: string, dev: string) => createHmac("sha256", secretoAuth()).update(`revisar-numero:${cuerpo}:${dev}`).digest("base64url");
function fichaDe(id: string, dev: string): string {
  const cuerpo = `${id}.${Math.floor(Date.now() / 1000) + FICHA_MIN * 60}`;
  return `${cuerpo}.${firma(cuerpo, dev)}`;
}
export function leerFicha(ficha: string, dev: string | null): string | null {
  const m = /^([0-9a-f-]{36})\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(String(ficha ?? ""));
  if (!m || !UUID.test(m[1]!) || !dev || !UUID.test(dev)) return null;
  const a = Buffer.from(m[3]!), b = Buffer.from(firma(`${m[1]}.${m[2]}`, dev));
  return a.length === b.length && timingSafeEqual(a, b) && Number(m[2]) * 1000 >= Date.now() ? m[1]! : null;
}

export async function pedirRevision(ficha: string, dev: string | null, texto: string): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  const id = leerFicha(ficha, dev), t = String(texto ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim();
  if (!id) return { ok: false, msg: { es: "Se acabó el tiempo. Pide otro código y vuelve a intentarlo.", en: "Time ran out. Ask for a new code and try again." } };
  if ([...t].length < MIN_APELACION || [...t].length > MAX_APELACION) return { ok: false, msg: { es: `Escribe entre ${MIN_APELACION} y ${MAX_APELACION} letras.`, en: `Write between ${MIN_APELACION} and ${MAX_APELACION} characters.` } };
  const n = await txAcceso({ sistema: "baneo-revision" }, async (c) => (await c.query<{ n: string | null }>(`select baneo_revision_pedir($1::uuid, $2)::text as n`, [id, t])).rows[0]!.n);
  return n ? { ok: true, numero: NUMERO(n) } : { ok: false, msg: { es: "Prueba a entrar otra vez con este número.", en: "Try signing in again with this number." } };
}

/* El caso para un Admin: sin el número (nadie lo tiene). `mia`: puso uno de esos baneos, o la cuenta era de su persona; sin botones (la base lo vuelve a exigir). */
export async function revisionDeCaso(staff: string, id: string) {
  if (!/^\d{1,18}$/.test(id)) return null;
  const r = (await db().query<{ id: string; texto: string; at: string; uid: string; clase: "fraude" | "seguridad"; motivo: string; por: string | null; desde: string; veces: number; mia: boolean }>(
    `select /* pantalla */ r.id::text, r.texto, r.at, s.target_id as uid, s.ban_class as clase, s.reason as motivo, s.starts_at as desde,
            nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as por,
            (select count(*)::int from baneo_revisiones x where x.caso = r.caso and x.id < r.id) as veces,
            exists (select 1 from baneo_casos(r.id) c join sanctions y on y.id = c where cuenta_que_queda($2::uuid) in (cuenta_que_queda(y.by_staff), cuenta_que_queda(uuid_o_nulo(y.target_id)))) as mia
       from baneo_revisiones r join sanctions s on s.id = r.caso left join users u on u.id = s.by_staff where r.id = $1::bigint and r.estado = 'open'`, [id, staff])).rows[0];
  return r ? { ...r, numero: NUMERO(r.id) } : null;
}
