import "server-only";
import type { Staff } from "./admin";
import { db } from "./db";
import { envioConPersonas, envioEnLista, OPERACION_DELICADA } from "./delicado-equipo"; // S-99
import { qAcceso } from "./acceso-db";
import { costoLlamadas, llamadasDeTramos, type LlamadaVista } from "./llamada";
import { PASOS_CANCELABLES, PASOS_EN_CAMINO } from "./reparto-comun";
import { costoConnect } from "./repartidor-dinero";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 9w-9b · Lo que leen las pantallas del Super Admin para las funciones del reparto que ya existían (9w-2, 9w-4, 9w-5, 9w-6): el detalle del envío con sus tramos
   (la línea de la búsqueda, las llamadas, lo soltado antes de recoger, los cobros), los pagos fallidos, los Costos del mes (Connect y llamadas), lo que espera
   una persona del equipo en Papeles y Antecedentes, y los tramos de un repartidor (para un reclamo). TODO es lectura (5 dic, 9w-12d: la nota de quien revisa
   va en la misma transacción de su decisión, en repartidor-papeles.ts): cada cambio de dinero, de papeles o de despacho lo hace su función de siempre, con su permiso, su motivo y su auditoría. El servidor
   decide: ciudad del rol y permiso en cada lectura; la pantalla solo muestra. Nunca un teléfono, una dirección ni el archivo de un documento. */
type Bi = { es: string; en: string };
const ID = /^[0-9]{1,18}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const ciudades = (s: Staff) => (s.cities.length ? s.cities : null);
const nombre = (a: string, b: string) => `coalesce(nullif(trim(coalesce(${a}, '') || ' ' || left(coalesce(${b}, ''), 1)), ''), '—')`;

/* ════════════════════ Envíos y Mandao ════════════════════ */
// COD (QA de Mandao) · `bloqueado`: un tramo en la entrega con el código bloqueado y sin verificar (nunca el código): la fila lo dice y el filtro «Código bloqueado» los junta.
export type FilaEnvio = { numero: string; servicio: "envio" | "mandao"; tipo: string; ciudad: string; tz: string; negocio: string | null; creado: string; estados: string[]; cursor: string; bloqueado?: boolean; reservado?: boolean };
export const POR_PAGINA_ENVIOS = 25;
/* 9w-12q2 · Los filtros de la lista (por la URL, como leerFiltroDlv): el estado del tramo (uno de los 13 o un grupo), el servicio, la ciudad y el negocio (por
   parte del nombre). «nadie» = «Nadie lo tomó» (no_driver); «buscando» = buscando u ofrecido. Todo se valida aquí; lo que no cuadra se ignora. */
export const GRUPOS_ESTADO: Record<string, string[]> = { nadie: ["no_driver"], buscando: ["searching", "offered"], curso: ["accepted", "at_pickup", "picked_up", "at_dropoff", "returning"] };
export const ESTADOS_TRAMO = ["scheduled", "waiting_counterpart", "searching", "offered", "accepted", "at_pickup", "picked_up", "at_dropoff", "delivered", "returning", "returned", "no_driver", "cancelled"] as const;
export type FiltroEnvios = { estado: string; servicio: "" | "envio" | "mandao"; ciudad: string; negocio: string; repartidor: string };
const sinComodin = (x: string) => x.replace(/[%_\\]/g, "").trim().toLowerCase().slice(0, 40);
export function leerFiltroEnvios(sp: Record<string, string | undefined>): FiltroEnvios {
  const e = String(sp.estado ?? "");
  return { estado: e === CODIGO_BLOQUEADO || e in GRUPOS_ESTADO || (ESTADOS_TRAMO as readonly string[]).includes(e) ? e : "",
    servicio: sp.servicio === "envio" || sp.servicio === "mandao" ? sp.servicio : "", ciudad: /^[a-z0-9_-]{2,16}$/.test(String(sp.ciudad ?? "")) ? String(sp.ciudad) : "", negocio: sinComodin(String(sp.negocio ?? "")),
    // 9w-12r2 · El repartidor: el id de la PERSONA (el del 360°), solo si tiene forma de uuid; lo demás se ignora. Nunca texto libre en la consulta (va como $8::uuid).
    repartidor: UUID.test(String(sp.repartidor ?? "")) ? String(sp.repartidor).toLowerCase() : "" };
}
/* Las dos consultas de la lista (exportadas: la prueba corre EXPLAIN sobre ESTAS). Sin estado: se recorre shipments por su cursor (índices por ciudad y por negocio).
   Con estado: se recorre delivery_legs (status, operation_id desc; o con la ciudad primero, para un rol de una ciudad) y se une el envío (la ciudad del tramo es la del envío); un envío con dos tramos del mismo estado sale una vez (distinct on del envío, en el orden del cursor). */
const FILTROS_ENVIOS = (cur: string, ciu: string) => `($1::text[] is null or ${ciu} = any($1::text[])) and ($2::text is null or o.number = $2) and ($3::bigint is null or ${cur} < $3::bigint)
        and ($4::text is null or ${ciu} = $4) and ($5::text is null or sh.service = $5)
        and ($6::text is null or exists (select 1 from businesses bb where bb.id = sh.business_id and lower(bb.name) like '%' || $6 || '%'))`;
const SELECT_ENVIOS = `select o.id::text as op, ${OPERACION_DELICADA("o")} as reservado, o.number as numero, sh.service as servicio, sh.type as tipo, sh.city_id as ciudad, zona_ciudad(sh.city_id) as tz, b.name as negocio, ${ISO("sh.created_at")} as creado,
            array(select l2.status from delivery_legs l2 where l2.operation_id = o.id order by l2.seq) as estados,
            exists (select 1 from delivery_legs l3 join delivery_leg_codes k3 on k3.leg_id = l3.id where l3.operation_id = o.id and l3.status = 'at_dropoff' and k3.locked_at is not null and k3.verified_at is null) as bloqueado`;
export const SQL_ENVIOS = `${SELECT_ENVIOS}
       from shipments sh join operations o on o.id = sh.operation_id left join businesses b on b.id = sh.business_id
      where ${FILTROS_ENVIOS("sh.operation_id", "sh.city_id")}
      order by sh.operation_id desc limit $7`;
const POR_ESTADO = (estado: string) => `${SELECT_ENVIOS}
       from (select distinct on (l.operation_id) l.operation_id from delivery_legs l
              where ${estado} and ($1::text[] is null or l.city_id = any($1::text[])) and ($3::bigint is null or l.operation_id < $3::bigint) and ($4::text is null or l.city_id = $4)
              order by l.operation_id desc) x
       join shipments sh on sh.operation_id = x.operation_id join operations o on o.id = sh.operation_id left join businesses b on b.id = sh.business_id
      where ${FILTROS_ENVIOS("x.operation_id", "sh.city_id")}
      order by x.operation_id desc limit $7`;
/* Un solo estado (todo lo histórico: «Nadie lo tomó», entregados, devueltos, cancelados): `status = $8` deja que el índice (status, operation_id desc) entregue el orden del
   cursor sin ordenar aparte. Un grupo («Buscando», «En curso»: pocos tramos vivos) usa any(); ahí sí se ordena, y son pocos. */
export const SQL_ENVIOS_POR_ESTADO = `${POR_ESTADO("l.status = $8::text")}`;
export const SQL_ENVIOS_POR_GRUPO = `${POR_ESTADO("l.status = any($8::text[])")}`;
/* COD (QA de Mandao) · «Código bloqueado»: los envíos con un tramo en la entrega (pocos tramos vivos, por el índice de estado) cuyo código se bloqueó y no se verificó.
   El equipo lo abre desde el detalle («Abrir el código», 9w-12q1). Con el filtro de repartidor, este filtro no aplica (sale todo lo suyo). */
export const CODIGO_BLOQUEADO = "codigo";
/* Una sola condición para la lista y el conteo (el chip y la lista cuentan lo mismo): tramo en la entrega, código bloqueado sin verificar y la operación abierta. */
const TRAMO_CON_CODIGO_BLOQUEADO = `l.status = 'at_dropoff' and exists (select 1 from delivery_leg_codes k where k.leg_id = l.id and k.locked_at is not null and k.verified_at is null)
              and exists (select 1 from operations o2 where o2.id = l.operation_id and o2.status in ('pending', 'change_proposed', 'confirmed'))`;
export const SQL_ENVIOS_CODIGO_BLOQUEADO = `${POR_ESTADO(TRAMO_CON_CODIGO_BLOQUEADO)}`;
export const SQL_CONTEO_CODIGO_BLOQUEADO = `select count(distinct l.operation_id)::int as n from delivery_legs l
       where ${TRAMO_CON_CODIGO_BLOQUEADO} and ($1::text[] is null or l.city_id = any($1::text[]))`;
export async function conteoCodigosBloqueados(s: Staff): Promise<number> {
  if (!s.puede("tx", "ver")) return 0;
  return (await db().query<{ n: number }>(SQL_CONTEO_CODIGO_BLOQUEADO, [ciudades(s)])).rows[0]?.n ?? 0;
}
/* 9w-12r2 · Por repartidor: se recorren SUS tramos (índice delivery_legs_repartidor: driver_id, status; una persona puede tener varias filas de repartidor, una por
   equipo) y se une el envío, igual que por estado. $8 = el id de la persona; con un estado o grupo, $9. Las ciudades del rol siguen mandando ($1 y la del envío). */
const DEL_REPARTIDOR = `l.driver_id = any(array(select d.id from delivery_drivers d where d.user_id = $8::uuid))`;
export const SQL_ENVIOS_POR_REPARTIDOR = `${POR_ESTADO(DEL_REPARTIDOR)}`;
export const SQL_ENVIOS_POR_REPARTIDOR_Y_ESTADO = `${POR_ESTADO(`${DEL_REPARTIDOR} and l.status = any($9::text[])`)}`;
/* 9w-12q2 · La cabecera de la lista (plan §6.5, «Operación en vivo»): cuántos envíos tienen HOY un tramo «Nadie lo tomó» sin resolver (su operación sigue abierta: no cancelada ni terminada) y cuántos esperan repartidor (buscando u ofrecido), solo de las
   ciudades del rol. Sale de delivery_legs_ciudad_estado_cursor_12q2 / delivery_legs_estado_cursor_12q2 (solo los estados vivos: pocos, no el historial). */
const CUENTA = (est: string) => `select l.operation_id from delivery_legs l join operations o on o.id = l.operation_id
       where l.status = '${est}' and o.status in ('pending', 'change_proposed', 'confirmed') and ($1::text[] is null or l.city_id = any($1::text[]))`;
export const SQL_CONTEO_ENVIOS = `select (select count(distinct x.operation_id)::int from (${CUENTA("no_driver")}) x) as nadie,
       (select count(*)::int from (${CUENTA("searching")} union ${CUENTA("offered")}) u) as buscando`;
/* 9w-12r2 · El nombre de quien se filtra (para decirlo en la lista): solo de las ciudades del rol; null si no existe o no es de sus ciudades. */
export async function nombreDelFiltro(s: Staff, id: string): Promise<string | null> {
  if (!s.puede("tx", "ver") || !UUID.test(String(id))) return null;
  return (await db().query<{ n: string }>(`select ${nombre("u.first_name", "u.last_name")} as n from users u
     where u.id = $1::uuid and exists (select 1 from delivery_drivers d left join businesses b on b.id = d.business_id where d.user_id = u.id and ($2::text[] is null or coalesce(b.city_id, d.city_id) = any($2::text[]))) limit 1`, [id, ciudades(s)])).rows[0]?.n ?? null;
}
export async function conteoEnvios(s: Staff): Promise<{ nadie: number; buscando: number }> {
  if (!s.puede("tx", "ver")) return { nadie: 0, buscando: 0 };
  const r = await db().query<{ nadie: number; buscando: number }>(SQL_CONTEO_ENVIOS, [ciudades(s)]);
  return { nadie: r.rows[0]?.nadie ?? 0, buscando: r.rows[0]?.buscando ?? 0 };
}
export async function listaEnvios(s: Staff, q: string | null, antes: string | null, f: Partial<FiltroEnvios> = {}): Promise<{ filas: FilaEnvio[]; mas: string | null }> {
  if (!s.puede("tx", "ver")) return { filas: [], mas: null };
  const num = q && /^[A-Za-z0-9-]{2,24}$/.test(q.trim()) ? q.trim().replace(/^#/, "") : null;
  const cur = antes && ID.test(antes) ? antes : null;
  const est = f.estado ? (GRUPOS_ESTADO[f.estado] ?? ((ESTADOS_TRAMO as readonly string[]).includes(f.estado) ? [f.estado] : null)) : null;
  const neg = f.negocio && sinComodin(f.negocio).length >= 2 ? sinComodin(f.negocio) : null;
  // Un rol de UNA ciudad pasa su ciudad como igualdad ($4), no como arreglo ($1): así el índice (ciudad, estado, cursor) entrega el orden del cursor sin ordenar aparte. Si pide otra ciudad, no hay nada.
  const rol = ciudades(s), uno = rol && rol.length === 1 ? rol[0]! : null;
  const base = [uno ? null : rol, num, cur, uno ? (f.ciudad && f.ciudad !== uno ? "-" : uno) : f.ciudad || null, f.servicio === "envio" || f.servicio === "mandao" ? f.servicio : null, neg, POR_PAGINA_ENVIOS + 1];
  const rep = f.repartidor && UUID.test(f.repartidor) ? f.repartidor.toLowerCase() : null;
  const r = !rep && f.estado === CODIGO_BLOQUEADO ? await db().query<FilaEnvio & { op: string }>(SQL_ENVIOS_CODIGO_BLOQUEADO, base)
    : rep ? (est ? await db().query<FilaEnvio & { op: string }>(SQL_ENVIOS_POR_REPARTIDOR_Y_ESTADO, [...base, rep, est]) : await db().query<FilaEnvio & { op: string }>(SQL_ENVIOS_POR_REPARTIDOR, [...base, rep]))
    : !est ? await db().query<FilaEnvio & { op: string }>(SQL_ENVIOS, base)
    : est.length === 1 ? await db().query<FilaEnvio & { op: string }>(SQL_ENVIOS_POR_ESTADO, [...base, est[0]])
    : await db().query<FilaEnvio & { op: string }>(SQL_ENVIOS_POR_GRUPO, [...base, est]);
  const filas = r.rows.slice(0, POR_PAGINA_ENVIOS).map(({ op, ...x }) => envioEnLista({ ...x, cursor: op }));
  return { filas, mas: r.rows.length > POR_PAGINA_ENVIOS ? filas[filas.length - 1]!.cursor : null };
}

export type Busqueda = { id: string; inicio: string; vence: string; fin: string | null; resultado: string | null;
  ofrecidos: { oferta: string; fase: string | null; ronda: number | null; repartidor: string; eta: number | null; resultado: string | null; motivo: string | null; decidido: string | null }[] };
export type EventoTramo = { id: string; de: string | null; a: string; quien: string; papel: string; en: string; nota: string | null; suelta: boolean };
export type CobroTramo = { id: string; clase: string; monto: number; devuelto: number; estado: string; repartidor: string | null; simulado: boolean; porDevolver: number };
/* 9w-12h3 · La evidencia del tramo: la foto al recoger, en la puerta y al devolver (privadas) y el código verificado (sin su valor). `foto` es el id del medio
   (se abre por /api/entrega/foto/<id>, que revisa permiso y ciudad y deja el renglón de auditoría); `purgada`: el barrido ya la quitó (pasados los días de
   Configuración › Entrega) o el medio ya no está: sin «Ver foto» que daría 404 (revisión de 9w-12h3). */
export type PruebaTramo = { id: string; tipo: "recogida" | "codigo" | "puerta" | "devuelto"; foto: string | null; purgada: boolean; repartidor: string | null; en: string };
/* 9w-12l2 · Los mensajes fijos del viaje (delivery_leg_contacts, 0290): son los «intentos de contacto» que «Nadie recibe» exige (plan §3.6). Solo la clase del mensaje, a quién
   fue, en qué paso del tramo estaba el repartidor y cuándo; nunca un teléfono ni texto libre (no lo hay). */
/* 9w-12m2 · Los intentos de «Llegué» / «Nadie recibe» / «Devuelto» que la geocerca rechazó (delivery_geo_fallos, 0301): el paso, si fue «lejos» o «sin ubicación», el radio
   que regía y cuándo. Nunca una posición ni una distancia (no se guardan). */
export type FueraDeZona = { id: string; paso: "at_pickup" | "at_dropoff" | "returning" | "returned"; razon: "lejos" | "sin_ubicacion"; radio: number | null; repartidor: string | null; en: string };
export type ContactoTramo = { id: string; frase: "afuera" | "puerta" | "direccion" | "cinco" | "nadie"; para: "requester" | "business"; paso: string; repartidor: string | null; en: string };
/* 9w-12l2 · La calificación de un Mandao: solo las estrellas, cuándo y a qué repartidor (su nombre de pila e inicial); la nota escrita no sale (puede traer datos de
   la persona): solo se dice que la hay. */
export type CalificacionMandao = { estrellas: number; conNota: boolean; en: string; repartidor: string | null };
/* 9w-12l2 · «Cada semana» de un Mandao: la que nace de este (plantilla) o de la que este nació. */
export type CadaSemana = { id: string; estado: "active" | "paused" | "ended"; dia: number; desde: string; hasta: string; proxima: string | null; creado: string; termino: string | null; motivo: string | null; plantilla: boolean; numero: string };
export type TramoAdmin = {
  id: string; seq: number; estado: string; desde: string; repartidor: string | null; repartidorId: string | null; pagoRepartidor: number | null; cargoCliente: number | null;
  busquedas: Busqueda[]; eventos: EventoTramo[]; cobros: CobroTramo[]; llamadas: LlamadaVista[]; pruebas: PruebaTramo[]; contactos: ContactoTramo[]; fueraDeZona: FueraDeZona[]; puedeQuitar: boolean;
  // 9w-12i4 · «Volver a buscar» (nadie lo tomó y el tramo no tiene cobros de tarjeta: un Envío de negocio) y «se paga con tarjeta» (un Mandao: su dinero se
  // suelta solo al quedar «nadie lo tomó»; se dice por qué no se vuelve a buscar). Revisión de Opus: antes se ofrecía con lo «retenido» de la base.
  puedeRebuscar: boolean; conTarjeta: boolean;
  // 9w-12q1 · El código de entrega del tramo (nunca el código): `codigoBloqueado`, bloqueado y sin verificar con el tramo en la entrega; «Abrir el código» solo
  // así, con «Transacciones › aprobar», sin ser suyo y si nunca se abrió (tramo_codigo_abrir lo vuelve a exigir en la base). `codigoAbierto`: la apertura (quién, cuándo, por qué).
  codigoBloqueado: boolean; puedeAbrirCodigo: boolean; codigoAbierto: { por: string; en: string; motivo: string; intentos: number } | null;
};
/* 9w-12h3 · Los links del envío (de la otra persona o de quien lo sigue): nunca el token ni su huella; solo quién, cuándo vence y qué se hizo con él. */
export type LinkEnvio = { id: string; rol: "counterpart" | "origin" | "follow"; creado: string; vence: string; abierto: string | null; aperturas: number; actuo: boolean; revocado: string | null; vivo: boolean };
export type Envio = {
  numero: string; servicio: "envio" | "mandao"; tipo: string; ciudad: string; tz: string; negocio: string | null; creado: string; tramos: TramoAdmin[]; links: LinkEnvio[];
  calificacion: CalificacionMandao | null; cadaSemana: CadaSemana | null;
  suyo: boolean; puede: { devolver: boolean; quitar: boolean; llamadas: boolean; revocar: boolean; fotos: boolean; cancelar: boolean; cadaSemana: boolean }; enCamino: boolean;
};
/* 5 dic (revisión 9w-9b) · «Quitar y reasignar» sin elegir a quién (falta la pieza del diseño) solo tiene sentido con un repartidor puesto: aceptado o en la
   recogida. Buscando u ofrecido no hay a quién quitar (la función de siempre no movía nada, contestaba «bien» y dejaba una auditoría de algo que no pasó). */
export const PASOS_QUITABLES = new Set(["accepted", "at_pickup"]);

/* El detalle del envío por su número, solo de las ciudades del rol. Sin permiso de Transacciones › ver, nada. */
export async function envioDe(s: Staff, numero: string): Promise<Envio | null> {
  if (!s.puede("tx", "ver") || !/^[A-Za-z0-9-]{2,24}$/.test(String(numero ?? ""))) return null;
  const e = (await db().query<{ op: string; servicio: "envio" | "mandao"; tipo: string; ciudad: string; tz: string; negocio: string | null; negocioId: string | null; pide: string; creado: string; reservado: boolean }>(
    `select o.id::text as op, ${OPERACION_DELICADA("o")} as reservado, sh.service as servicio, sh.type as tipo, sh.city_id as ciudad, zona_ciudad(sh.city_id) as tz, b.name as negocio, sh.business_id as "negocioId", sh.requested_by::text as pide, ${ISO("sh.created_at")} as creado
       from shipments sh join operations o on o.id = sh.operation_id left join businesses b on b.id = sh.business_id
      where o.number = $1 and ($2::text[] is null or sh.city_id = any($2::text[]))`, [numero, ciudades(s)])).rows[0];
  if (!e) return null;
  const L = (await db().query<{ id: string; seq: number; estado: string; desde: string; repartidor: string | null; repartidorId: string | null; pago: number | null; cargo: number | null; usuario: string | null; tarjeta: boolean }>(
    `select l.id::text, l.seq, l.status as estado, ${ISO("l.status_at")} as desde, d.display_name as repartidor, d.id::text as "repartidorId", q.driver_pay_cents as pago, q.customer_fee_cents as cargo, d.user_id::text as usuario,
            exists (select 1 from leg_charges c where c.leg_id = l.id) as tarjeta
       from delivery_legs l left join delivery_drivers d on d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent') left join delivery_quotes q on q.id = l.quote_id
      where l.operation_id = $1::bigint order by l.seq`, [e.op])).rows;
  const personas = [e.pide, ...L.map((l) => l.usuario)];
  const marca = { suya: await esSuPersona(db(), s.id, ...personas), suyo: await esSuNegocio(db(), s.id, e.negocioId) };
  const suyo = marca.suya || marca.suyo;
  const aprobar = s.puede("tx", "aprobar") && !suyo;
  // 5 dic (revisión 9w-9b) · Sin N+1: la búsqueda, la línea, los cobros y las ofertas de TODOS los tramos en una consulta cada una (por tramo, con su tope);
  // 5 dic (9w-12d; revisión de Opus a 9w-9b) · las llamadas también, de su función por lote (llamadasDeTramos: leg_id = any).
  const ids = L.map((l) => l.id);
  const [bus, ev, co, ll, pr, lk, ct, fz, cal, cs, cd] = await Promise.all([
    db().query<{ tramo: string; id: string; inicio: string; vence: string; fin: string | null; resultado: string | null }>(
      `select x.tramo, x.id, x.inicio, x.vence, x.fin, x.resultado from (
         select b.leg_id::text as tramo, b.id::text, ${ISO("b.started_at")} as inicio, ${ISO("b.deadline_at")} as vence, ${ISO("b.ended_at")} as fin, b.outcome as resultado,
                row_number() over (partition by b.leg_id order by b.id desc) as n
           from delivery_searches b where b.leg_id = any($1::bigint[])) x where x.n <= 5 order by x.tramo, x.id::bigint desc`, [ids]),
    db().query<{ tramo: string; id: string; de: string | null; a: string; quien: string; papel: string; en: string; nota: string | null }>(
      `select x.tramo, x.id, x.de, x.a, x.quien, x.papel, x.en, x.nota from (
         select e.leg_id::text as tramo, e.id::text, e.from_status as de, e.to_status as a, ${nombre("u.first_name", "u.last_name")} as quien, e.actor_role as papel, ${ISO("e.at")} as en, e.note as nota,
                row_number() over (partition by e.leg_id order by e.id desc) as n
           from delivery_leg_events e left join users u on u.id = e.actor_id where e.leg_id = any($1::bigint[])) x where x.n <= 12 order by x.tramo, x.id::bigint desc`, [ids]),
    db().query<CobroTramo & { tramo: string }>(
      `select c.leg_id::text as tramo, c.id::text, c.kind as clase, c.amount_cents as monto, c.refunded_cents as devuelto, c.status as estado, d.display_name as repartidor, c.simulated as simulado,
              -- 9w-12p2 · Lo que falta por devolver (lo devuelto o en camino no cuenta; una fallida sí falta): lo que ofrecen «Devolver al cliente» y «Cancelar y devolver».
              case when c.status in ('captured', 'partially_refunded') and not tramo_en_disputa(c.id) then greatest(0, c.amount_cents - tramo_al_banco(c.id) - coalesce((select sum(r.amount_cents) from leg_charge_refunds r where r.charge_id = c.id and r.status not in ('failed', 'rejected')), 0))::int else 0 end as "porDevolver"
         from leg_charges c left join delivery_drivers d on d.user_id = c.driver_user and d.kind = 'independent' where c.leg_id = any($1::bigint[]) order by c.leg_id, c.id`, [ids]),
    llamadasDeTramos(s, ids),
    // 9w-12h3 · La evidencia: una consulta para todos los tramos (con su tope por tramo: son 4 clases como mucho, una por tramo y clase).
    db().query<PruebaTramo & { tramo: string }>(
      `select p.leg_id::text as tramo, p.id::text, p.kind as tipo, p.media_id::text as foto, (p.media_id is not null and (m.id is null or m.purged_at is not null or m.status <> 'visible')) as purgada, d.display_name as repartidor, ${ISO("p.at")} as en
         from delivery_leg_proofs p left join media m on m.id = p.media_id left join delivery_drivers d on d.id = p.driver_id and (d.business_id is not null or d.kind = 'independent') where p.leg_id = any($1::bigint[]) order by p.leg_id, p.id`, [ids]),
    // Los links del envío: lo más nuevo primero y con tope (un envío tiene pocos; el tope cuida el caso raro de uno que se reenvía mucho).
    db().query<LinkEnvio>(
      `select k.id::text, k.role as rol, ${ISO("k.created_at")} as creado, ${ISO("k.expires_at")} as vence, ${ISO("k.first_opened_at")} as abierto, k.opens as aperturas, k.acted_at is not null as actuo,
              ${ISO("k.revoked_at")} as revocado, (k.revoked_at is null and k.expires_at > now()) as vivo
         from shipment_links k where k.operation_id = $1::bigint order by k.id desc limit 20`, [e.op]),
    // 9w-12l2 · Los mensajes fijos del viaje (hasta 20 por tramo; el tope de mensajes por viaje es de Configuración, 20 como máximo).
    db().query<ContactoTramo & { tramo: string }>(
      `select x.tramo, x.id, x.frase, x.para, x.paso, x.repartidor, x.en from (
         select c.leg_id::text as tramo, c.id::text, c.kind as frase, c.to_role as para, c.leg_status as paso, d.display_name as repartidor, ${ISO("c.at")} as en,
                row_number() over (partition by c.leg_id order by c.id desc) as n
           from delivery_leg_contacts c left join delivery_drivers d on d.id = c.driver_id and (d.business_id is not null or d.kind = 'independent') where c.leg_id = any($1::bigint[])) x
       where x.n <= 20 order by x.tramo, x.id::bigint`, [ids]),
    // 9w-12m2 · Los intentos rechazados por la geocerca (hasta 20 por tramo, los más nuevos).
    db().query<FueraDeZona & { tramo: string }>(
      `select x.tramo, x.id, x.paso, x.razon, x.radio, x.repartidor, x.en from (
         select f.leg_id::text as tramo, f.id::text, f.step as paso, f.reason as razon, f.radius_m as radio, d.display_name as repartidor, ${ISO("f.at")} as en,
                row_number() over (partition by f.leg_id order by f.id desc) as n
           from delivery_geo_fallos f left join delivery_drivers d on d.id = f.driver_id and (d.business_id is not null or d.kind = 'independent') where f.leg_id = any($1::bigint[])) x
       where x.n <= 20 order by x.tramo, x.id::bigint desc`, [ids]),
    // La calificación (solo un Mandao): estrellas, cuándo y el repartidor por nombre e inicial; la nota no sale.
    e.servicio === "mandao"
      ? db().query<CalificacionMandao>(
        `select m.stars::int as estrellas, m.note is not null as "conNota", ${ISO("m.rated_at")} as en, ${nombre("u.first_name", "u.last_name")} as repartidor
           from mandao_orders m left join users u on u.id = m.rated_driver where m.operation_id = $1::bigint and m.stars is not null`, [e.op])
      : Promise.resolve({ rows: [] as CalificacionMandao[] }),
    // «Cada semana»: la que nace de este Mandao (su plantilla) o de la que este nació (shipments.recurrence_id).
    db().query<Omit<CadaSemana, "plantilla" | "numero"> & { fuente: string }>(
      `select r.id::text, r.status as estado, r.weekday::int as dia, to_char(r.window_start, 'HH24:MI') as desde, to_char(r.window_end, 'HH24:MI') as hasta, to_char(r.next_on, 'YYYY-MM-DD') as proxima,
              ${ISO("r.created_at")} as creado, ${ISO("r.ended_at")} as termino, r.ended_reason as motivo, r.source_operation_id::text as fuente
         from mandao_recurrences r where r.source_operation_id = $1::bigint or r.id = (select recurrence_id from shipments where operation_id = $1::bigint) order by (r.source_operation_id = $1::bigint) desc limit 1`, [e.op]),
    // 9w-12q1 · El estado del código de cada tramo (NUNCA el código) y su apertura, si la hubo: una consulta para todos los tramos.
    db().query<{ tramo: string; bloqueado: boolean; verificado: boolean; por: string | null; en: string | null; motivo: string | null; intentos: number | null }>(
      `select k.leg_id::text as tramo, k.locked_at is not null as bloqueado, k.verified_at is not null as verificado, ${nombre("u.first_name", "u.last_name")} as por, ${ISO("o.at")} as en, o.reason as motivo, o.attempts_before as intentos
         from delivery_leg_codes k left join delivery_leg_code_opens o on o.leg_id = k.leg_id left join users u on u.id = o.opened_by where k.leg_id = any($1::bigint[])`, [ids]),
  ]);
  const csf = cs.rows[0];
  const cadaSemana: CadaSemana | null = csf ? { id: csf.id, estado: csf.estado, dia: csf.dia, desde: csf.desde, hasta: csf.hasta, proxima: csf.proxima, creado: csf.creado, termino: csf.termino, motivo: csf.motivo, plantilla: csf.fuente === e.op, numero: csf.fuente === e.op ? numero : ((await db().query<{ n: string }>(`select number as n from operations where id = $1::bigint`, [csf.fuente])).rows[0]?.n ?? numero) } : null;
  const ofr = bus.rows.length
    ? (await db().query<{ busqueda: string; oferta: string; fase: string | null; ronda: number | null; repartidor: string; eta: number | null; resultado: string | null; motivo: string | null; decidido: string | null }>(
      `select o.search_id::text as busqueda, t.offer_id::text as oferta, o.phase as fase, o.round as ronda, coalesce(d.display_name, '—') as repartidor, t.eta_s as eta, t.outcome as resultado, t.reason as motivo, ${ISO("t.decided_at")} as decidido
         from delivery_offer_targets t join delivery_offers o on o.id = t.offer_id join delivery_drivers d on d.id = t.driver_id and (d.business_id is not null or d.kind = 'independent')
        where o.search_id = any($1::bigint[]) order by t.offer_id, t.driver_id`, [bus.rows.map((b) => b.id)])).rows
    : [];
  const tramos: TramoAdmin[] = L.map((l) => ({
    id: l.id, seq: l.seq, estado: l.estado, desde: l.desde, repartidor: l.repartidor, repartidorId: l.repartidorId, pagoRepartidor: l.pago, cargoCliente: l.cargo,
    busquedas: bus.rows.filter((b) => b.tramo === l.id).map(({ tramo: _t, ...b }) => ({ ...b, ofrecidos: ofr.filter((x) => x.busqueda === b.id).map(({ busqueda: _b, ...x }) => x) })),
    // «Soltó antes de recoger»: el repartidor la devolvió a «buscando» desde aceptado o en la recogida; es una línea con su motivo, NO una sanción.
    eventos: ev.rows.filter((x) => x.tramo === l.id).map(({ tramo: _t, ...x }) => ({ ...x, suelta: x.papel === "driver" && x.a === "searching" && (x.de === "accepted" || x.de === "at_pickup") })),
    cobros: co.rows.filter((x) => x.tramo === l.id).map(({ tramo: _t, ...x }) => x), llamadas: ll.get(l.id) ?? [],
    pruebas: pr.rows.filter((x) => x.tramo === l.id).map(({ tramo: _t, ...x }) => x),
    contactos: ct.rows.filter((x) => x.tramo === l.id).map(({ tramo: _t, ...x }) => x),
    fueraDeZona: fz.rows.filter((x) => x.tramo === l.id).map(({ tramo: _t, ...x }) => x),
    // Solo un tramo con repartidor (aceptado o en la recogida) se quita: sin «a quién», buscando u ofrecido no hay nadie que quitar.
    puedeQuitar: aprobar && PASOS_QUITABLES.has(l.estado) && !!l.repartidorId,
    // 9w-12i4 · «Volver a buscar» solo para «nadie lo tomó» sin cobros de tarjeta (volverABuscarEquipo lo vuelve a preguntar bajo el candado).
    puedeRebuscar: aprobar && l.estado === "no_driver" && !l.tarjeta, conTarjeta: l.estado === "no_driver" && l.tarjeta,
    ...(() => { const k = cd.rows.find((x) => x.tramo === l.id); const bloq = !!k && k.bloqueado && !k.verificado && l.estado === "at_dropoff";
      return { codigoBloqueado: bloq, puedeAbrirCodigo: aprobar && bloq && !k!.en,
        codigoAbierto: k?.en ? { por: k.por ?? "—", en: k.en, motivo: k.motivo ?? "", intentos: k.intentos ?? 0 } : null }; })(),
  }));
  return { numero, servicio: e.servicio, tipo: e.tipo, ciudad: e.ciudad, tz: e.tz, negocio: (await envioConPersonas({ negocio: e.negocio }, e.reservado)).negocio, creado: e.creado, tramos, links: lk.rows, calificacion: cal.rows[0] ?? null, cadaSemana, suyo,
    puede: { devolver: aprobar, quitar: aprobar, llamadas: s.puede("tx", "ver"), revocar: aprobar, fotos: s.puede("tx", "ver"), cadaSemana: aprobar && !!cadaSemana && cadaSemana.estado !== "ended", cancelar: aprobar && L.some((l) => PASOS_CANCELABLES.has(l.estado)) && !L.some((l) => !["delivered", "returned", "cancelled"].includes(l.estado) && !PASOS_CANCELABLES.has(l.estado)) },
    // Revisión de Opus (9w-12i4) · Con un repartidor en camino el equipo no cancela (le quitaría lo de la cancelación): la pantalla dice por qué.
    enCamino: aprobar && L.some((l) => PASOS_EN_CAMINO.has(l.estado)) };
}

/* ════════════════════ «Cada semana» (Mandaos repetidos) ════════════════════ */
/* 9w-12l2 · Todos los «Cada semana» de las ciudades del rol, para verlos y pausarlos o terminarlos (regla 8: lo que existe se gestiona en el Super Admin). Más nuevos
   primero, con cursor por id; filtro opcional por estado. De quien lo pidió solo su nombre de pila y la inicial; nunca un teléfono ni una dirección. */
export type FilaCadaSemana = { id: string; estado: "active" | "paused" | "ended"; ciudad: string; tz: string; persona: string; dia: number; desde: string; hasta: string; proxima: string | null; creado: string; termino: string | null; motivo: string | null; numero: string; suya: boolean };
export const POR_PAGINA_CADA_SEMANA = 25;
export async function listaCadaSemana(s: Staff, estado: string | null, antes: string | null): Promise<{ filas: FilaCadaSemana[]; mas: string | null }> {
  if (!s.puede("tx", "ver")) return { filas: [], mas: null };
  const est = estado === "active" || estado === "paused" || estado === "ended" ? estado : null;
  const cur = antes && ID.test(antes) ? antes : null;
  const r = await db().query<FilaCadaSemana>(
    `select r.id::text, r.status as estado, r.city_id as ciudad, zona_ciudad(r.city_id) as tz, ${nombre("u.first_name", "u.last_name")} as persona, r.weekday::int as dia, to_char(r.window_start, 'HH24:MI') as desde, to_char(r.window_end, 'HH24:MI') as hasta,
            to_char(r.next_on, 'YYYY-MM-DD') as proxima, ${ISO("r.created_at")} as creado, ${ISO("r.ended_at")} as termino, r.ended_reason as motivo, case when ${OPERACION_DELICADA("o")} then '' else o.number end as numero, (cuenta_que_queda(r.user_id) = cuenta_que_queda($5::uuid)) as suya
       from mandao_recurrences r join users u on u.id = r.user_id join operations o on o.id = r.source_operation_id
      where ($1::text[] is null or r.city_id = any($1::text[])) and ($2::text is null or r.status = $2) and ($3::bigint is null or r.id < $3::bigint)
      order by r.id desc limit $4`, [ciudades(s), est, cur, POR_PAGINA_CADA_SEMANA + 1, s.id]);
  const filas = r.rows.slice(0, POR_PAGINA_CADA_SEMANA);
  return { filas, mas: r.rows.length > POR_PAGINA_CADA_SEMANA ? filas[filas.length - 1]!.id : null };
}

/* ════════════════════ Dinero de los repartidores ════════════════════ */
/* 9w-12h3 · Pagos a repartidores: la corrida de cada lunes (pagos «weekly» por semana: cuántos, cuánto y en qué estado) y los «Cobrar ahora» de cada día
   (pagos «instant»: cuántos, cuánto y cuánto cargo). Solo sumas por semana y por día, nunca una persona: lo de alguien está en su 360°. Con las ciudades
   del rol; las 8 semanas y los 14 días más nuevos, y el resto con su cursor (por índice ordenado, 0296: el costo es el de la página). */
export type CorridaSemana = { semana: string; pagos: number; montoCents: number; pagados: number; enCamino: number; fallidos: number };
export type CobroDia = { dia: string; cobros: number; montoCents: number; cargoCents: number; fallidos: number };
/* 9w-12i4 · Con cursor («Ver más», como las demás listas del admin): las corridas de 8 en 8 semanas (cursor = la semana más vieja que ya se vio: «2099-W02») y
   los «Cobrar ahora» de 14 en 14 días (cursor = el día más viejo que ya se vio: «2026-12-04»). Una fila de más dice si hay otra página. Sin ventana de
   días (9w-12j4: el índice ordenado acota la lectura); lo de antes de la última página que se ve no se pierde: se pide con el cursor. */
export const POR_PAGINA_CORRIDAS = 8, POR_PAGINA_COBROS = 14, POR_PAGINA_TERMINOS = 20;   // y el SQL pide una fila de más: 9, 15 y 21
const SEMANA = /^\d{4}-W\d{2}$/, DIA = /^\d{4}-\d{2}-\d{2}$/;
export async function corridasYCobros(s: Staff, o: { semana?: string | null; dia?: string | null } = {}): Promise<{ corridas: CorridaSemana[]; cobros: CobroDia[]; masCorridas: string | null; masCobros: string | null } | null> {
  if (!s.puede("tx", "ver")) return null;
  const semana = o.semana && SEMANA.test(o.semana) ? o.semana : null, dia = o.dia && DIA.test(o.dia) ? o.dia : null;
  // 9w-12j4 · El costo es el de la PÁGINA, no el de la tabla: sin la ventana de 400 días (que agregaba toda la tabla en cada página), cada consulta recorre un índice
  // parcial ordenado como ella (0296: driver_payouts_corrida_semana y driver_payouts_instante_dia), el agrupado sale en orden y se detiene en la fila de más; el cursor
  // (semana < o día <) entra al índice y salta lo ya visto. Lo viejo no se pierde: se pide con el cursor. Guardián listasDelRepartoConCursor.
  const [c, i] = await Promise.all([
    db().query<CorridaSemana>(
      `select p.week as semana, count(*)::int as pagos, coalesce(sum(p.amount_cents), 0)::int as "montoCents", count(*) filter (where p.status = 'paid')::int as pagados,
              count(*) filter (where p.status in ('created', 'in_transit'))::int as "enCamino", count(*) filter (where p.status in ('failed', 'reversed'))::int as fallidos
         from driver_payouts p where p.kind = 'weekly' and ($1::text[] is null or p.city_id = any($1::text[])) and ($2::text is null or p.week < $2::text)
        group by p.week order by p.week desc limit 9`, [ciudades(s), semana]),
    db().query<CobroDia>(
      `select to_char(x.d, 'YYYY-MM-DD') as dia, x.cobros, x."montoCents", x."cargoCents", x.fallidos from (
         select (p.created_at at time zone 'America/New_York')::date as d, count(*)::int as cobros, coalesce(sum(p.amount_cents), 0)::int as "montoCents",
                coalesce(sum(p.fee_cents) filter (where p.fee_waived_at is null), 0)::int as "cargoCents", count(*) filter (where p.status in ('failed', 'reversed'))::int as fallidos
           from driver_payouts p where p.kind = 'instant' and ($1::text[] is null or p.city_id = any($1::text[]))
            and ($2::date is null or (p.created_at at time zone 'America/New_York')::date < $2::date)
          group by 1 order by 1 desc limit 15) x order by x.d desc`, [ciudades(s), dia]),
  ]);
  const corridas = c.rows.slice(0, POR_PAGINA_CORRIDAS), cobros = i.rows.slice(0, POR_PAGINA_COBROS);
  return { corridas, cobros, masCorridas: c.rows.length > POR_PAGINA_CORRIDAS ? corridas[corridas.length - 1]!.semana : null, masCobros: i.rows.length > POR_PAGINA_COBROS ? cobros[cobros.length - 1]!.dia : null };
}

/* 9w-12h3 · Los términos del fijo (lo acordado con su negocio: turno, pago por entrega, cada cuánto, quién paga): la vigente, la propuesta que espera, las
   rechazadas y las terminadas. Solo lectura. Con «Repartidores › ver» (el 360°) y «Transacciones › ver» (es dinero), en las ciudades del rol. Es lo que el
   NEGOCIO acordó con esa persona: To'Latino no lo paga ni lo cobra (se paga fuera de la app). */
export type TerminoFijo = { id: string; negocioId: string; negocio: string; turno: string; pagoCents: number; periodo: "weekly" | "biweekly" | "monthly"; estado: "vigente" | "propuesta" | "rechazada" | "terminada"; creado: string; respondido: string | null; termino: string | null; motivo: string | null; tz: string };
export async function terminosDe(s: Staff, userId: string, antes: string | null = null): Promise<{ filas: TerminoFijo[]; mas: string | null } | null> {
  if (!s.puede("dlv", "ver") || !s.puede("tx", "ver") || !UUID.test(String(userId))) return null;
  // 9w-12i4 · Por cursor (el id del término más viejo que ya se vio): de 20 en 20, con una fila de más que dice si hay otra página.
  const r = (await db().query<TerminoFijo>(
    `select t.id::text, t.business_id as "negocioId", b.name as negocio, t.shift as turno, t.pay_per_delivery_cents as "pagoCents", t.pay_period as periodo,
            case when t.rejected_at is not null then 'rechazada' when t.ended_at is not null then 'terminada' when t.accepted_at is not null then 'vigente' else 'propuesta' end as estado,
            ${ISO("t.created_at")} as creado, ${ISO("coalesce(t.accepted_at, t.rejected_at)")} as respondido, ${ISO("t.ended_at")} as termino, t.ended_reason as motivo, zona_ciudad(t.city_id) as tz
       from driver_terms t join delivery_drivers d on d.id = t.driver_id and (d.business_id is not null or d.kind = 'independent') join businesses b on b.id = t.business_id
      where d.user_id = $1::uuid and ($2::text[] is null or t.city_id = any($2::text[])) and ($3::bigint is null or t.id < $3::bigint) order by t.id desc limit 21`, [userId, ciudades(s), antes && /^[0-9]{1,18}$/.test(antes) ? antes : null])).rows;
  const filas = r.slice(0, POR_PAGINA_TERMINOS);
  return { filas, mas: r.length > POR_PAGINA_TERMINOS ? filas[filas.length - 1]!.id : null };
}
export type PagoFallido = { id: string; repartidorId: string; repartidor: string; clase: "weekly" | "instant"; monto: number; cargo: number; estado: string; codigo: string | null; fallo: string | null; revertido: string | null; ciudad: string; cursor: string };
export const POR_PAGINA_FALLIDOS = 30;
/* Los pagos que el banco devolvió (failed_at), de lo más nuevo a lo más viejo, por cursor (failed_at, id) sobre su índice (driver_payouts_fallidos). */
export async function pagosFallidos(s: Staff, despues: string | null = null): Promise<{ filas: PagoFallido[]; mas: string | null; enCamino: number }> {
  if (!s.puede("tx", "ver")) return { filas: [], mas: null, enCamino: 0 };
  const [ct, ci] = despues && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z\|\d{1,18}$/.test(despues) ? despues.split("|") : [null, null];
  const [f, c] = await Promise.all([
    db().query<PagoFallido>(
      `select p.id::text, p.user_id::text as "repartidorId", ${nombre("u.first_name", "u.last_name")} as repartidor, p.kind as clase, p.amount_cents as monto, case when p.fee_waived_at is null then p.fee_cents else 0 end as cargo, p.status as estado,
              p.failure_code as codigo, ${ISO("p.failed_at")} as fallo, ${ISO("p.reversed_at")} as revertido, p.city_id as ciudad,
              to_char(p.failed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || p.id as cursor
         from driver_payouts p join users u on u.id = p.user_id
        where p.failed_at is not null and ($1::text[] is null or p.city_id = any($1::text[]))
          and ($2::timestamptz is null or (p.failed_at, p.id) < ($2::timestamptz, $3::bigint))
        order by p.failed_at desc, p.id desc limit $4`, [ciudades(s), ct, ci, POR_PAGINA_FALLIDOS + 1]),
    db().query<{ n: number }>(`select count(*)::int as n from driver_payouts p where p.status in ('created', 'in_transit') and ($1::text[] is null or p.city_id = any($1::text[]))`, [ciudades(s)]),
  ]);
  const filas = f.rows.slice(0, POR_PAGINA_FALLIDOS);
  return { filas, mas: f.rows.length > POR_PAGINA_FALLIDOS ? filas[filas.length - 1]!.cursor : null, enCamino: c.rows[0]!.n };
}

export type Costos = { connect: { cuentas: number; pagos: number; instante: number; costo: number; tope: number }; llamadas: { llamadas: number; costo: number; tope: number; numero: number } };
/* Lo estimado del mes (Connect y la llamada oculta). Son costos de la plataforma entera, no de una ciudad: solo un rol de todas las ciudades (ciudadesRol vacío)
   con Transacciones › ver; un rol de una ciudad no ve lo de las demás. `numero`: lo fijo del mes del número de To'Latino (llamada_numero_mes_cents), que ya va
   dentro del costo de las llamadas (por eso «0 llamadas» no es «$0»); 5 dic (9w-12d) · lo devuelve costoLlamadas en la misma consulta. */
export async function costosDelMes(s: Staff): Promise<Costos | null> {
  if (!s.puede("tx", "ver") || (s.ciudadesRol ?? s.cities ?? []).length) return null;
  const [connect, llamadas] = await Promise.all([costoConnect(), costoLlamadas()]);
  return { connect, llamadas };
}

/* Cuántos papeles esperan revisión (la pestaña de Colas): un conteo con tope sobre su índice (driver_documents_por_revisar), sin traer las filas. */
export async function papelesPorRevisarN(s: Staff, tope = 99): Promise<number | null> {
  if (!s.puede("dlv", "ver")) return null;
  return (await qAcceso<{ n: number }>({ equipo: s.id },
    `select count(*)::int as n from (select 1 from driver_documents d where d.status = 'pending' and not papel_apartado('documento', d.id) and ($1::text[] is null or d.city_id = any($1::text[])) limit $2) x`, [ciudades(s), tope + 1])).rows[0]!.n;
}

/* El nombre de cada ciudad (las pantallas muestran «Hazleton», no «hzl»). */
export async function nombresCiudades(): Promise<Record<string, string>> {
  return Object.fromEntries((await db().query<{ id: string; name: string }>(`select id, name from cities`)).rows.map((c) => [c.id, c.name]));
}

/* Los tramos de un repartidor (para elegir de cuál es un reclamo): los últimos con un cobro suyo. */
export async function tramosDeRepartidor(s: Staff, userId: string): Promise<{ id: string; numero: string; en: string; monto: number }[]> {
  if (!s.puede("tx", "ver") || !UUID.test(String(userId))) return [];
  return (await db().query<{ id: string; numero: string; en: string; monto: number }>(
    `select c.leg_id::text as id, o.number as numero, ${ISO("c.captured_at")} as en, c.driver_cents as monto
       from leg_charges c join delivery_legs l on l.id = c.leg_id join operations o on o.id = l.operation_id
      where c.driver_user = $1::uuid and c.status in ('captured', 'partially_refunded', 'refunded') and ($2::text[] is null or c.city_id = any($2::text[])) order by c.id desc limit 15`, [userId, ciudades(s)])).rows;
}

/* ════════════════════ Papeles y antecedentes ════════════════════ */
export type AntecedenteFila = { cursor: string; id: string; persona: string; personaId: string; ciudad: string; tz: string; estado: string; resultado: string | null; previo: string | null; espera: string | null; esperaTermino: boolean;
  disputa: string | null; disputaCerrada: string | null; revisado: string | null; suya: boolean };
/* Lo que espera una decisión en Confianza (conf:ver): «consider» (aprobar o empezar la decisión adversa) y las adversas con disputa (aprobar o el aviso final).
   Solo estado y fechas: nunca el reporte. */
export const POR_PAGINA_ANT = 50;
export async function antecedentesPorDecidir(s: Staff, despues: string | null = null): Promise<{ filas: AntecedenteFila[]; mas: string | null }> {
  if (!s.puede("conf", "ver")) return { filas: [], mas: null };
  const [ct, ci] = despues && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z\|\d{1,18}$/.test(despues) ? despues.split("|") : [null, null];
  // «suya» en la misma consulta (la comparación de esSuPersona: cuenta_que_queda), sin una consulta por fila. Solo para mostrar: antDecidir y
  // decidirAntecedentes lo vuelven a preguntar con esSuPersona antes de escribir.
  const r = await qAcceso<AntecedenteFila>({ equipo: s.id },
    `select c.id::text, c.user_id::text as "personaId", p.display_name as persona, c.city_id as ciudad, zona_ciudad(c.city_id) as tz, c.status as estado, c.result as resultado, ${ISO("c.pre_adverse_at")} as previo,
            ${ISO("c.adverse_wait_until")} as espera, coalesce(c.adverse_wait_until <= now(), false) as "esperaTermino", ${ISO("c.disputed_at")} as disputa,
            ${ISO("c.dispute_closed_at")} as "disputaCerrada", c.revised_result as revisado,
            (cuenta_que_queda(c.user_id) = cuenta_que_queda($2::uuid)) is true as suya,
            to_char(c.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || c.id as cursor
       from driver_background_checks c join driver_profiles p on p.user_id = c.user_id
      where (c.status = 'consider' or (c.status = 'adverse_pending' and c.disputed_at is not null)) and ($1::text[] is null or c.city_id = any($1::text[]))
        and ($3::timestamptz is null or (c.created_at, c.id) > ($3::timestamptz, $4::bigint))
      order by c.created_at, c.id limit $5`, [ciudades(s), UUID.test(s.id) ? s.id : null, ct, ci, POR_PAGINA_ANT + 1]);
  const filas = r.rows.slice(0, POR_PAGINA_ANT);
  return { filas, mas: r.rows.length > POR_PAGINA_ANT ? filas[filas.length - 1]!.cursor : null };
}

/* Las partes de un tramo (quien lo pidió, quien lo lleva y el negocio): el equipo no actúa sobre lo suyo, y cada acción lo pregunta con esSuPersona y esSuNegocio. */
export async function partesDelTramo(tramo: string): Promise<{ pide: string; usuario: string | null; negocio: string | null } | null> {
  if (!ID.test(String(tramo))) return null;
  return (await db().query<{ pide: string; usuario: string | null; negocio: string | null }>(
    `select sh.requested_by::text as pide, d.user_id::text as usuario, sh.business_id as negocio from delivery_legs l join shipments sh on sh.operation_id = l.operation_id
       left join delivery_drivers d on d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent') where l.id = $1::bigint`, [tramo])).rows[0] ?? null;
}
export type { LlamadaVista, Bi };
