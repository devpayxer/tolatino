import "server-only";
import { randomUUID } from "node:crypto";
import { huella } from "./cifrado";
import { db, tx } from "./db";

/* 9b-3 · Los topes por minuto y los corta-circuitos, COMPARTIDOS entre procesos (rate_counters, 0133). Antes vivían en la memoria de cada
   proceso de la app: con varias réplicas cada una contaba por su cuenta (el tope se multiplicaba) y cada una cortaba por su cuenta.
   Guardián topeCompartido: ningún tope por minuto ni corte en la memoria de un proceso; todo pasa por aquí.
   - La clave nunca es el dato (dirección, teléfono, cookie): es su huella con la llave del entorno (lib/cifrado).
   - Una sola sentencia por tope (tope_sumar): dos procesos nunca leen la misma cuenta.
   - Si la base no responde, el tope dice «no» (cerrado): lo que cuida un tope no se abre porque falte el contador. */

export type Scope = "errores" | "errores_dev" | "errores_ip" | "errores_descartados" | "errores_servidor" | "pase_ws" | "ruta_pos" | "qr" | "lista" | "dir" | "vivo" | "vitales" | "vitales_ip" | "vitales_descartados" | "dmca_intentos" | "dmca_ip_hora" | "dmca_ip_dia" | "ayuda_ediciones"
  // 9w-12h2 · cotizar un Mandao (por persona) y confirmar el link de la otra persona (por link): cada vez el servidor mide la ruta y deja una cotización
  | "mandao_cotizar" | "link_confirmar"
  // 10 dic (E4) · intentos FALLIDOS del código de arranque del primer Admin, por persona y por conexión (lib/admin.ts › arrancar)
  | "arranque_usuario" | "arranque_ip"
  // 9dd-3 · «Probar» la llave de DoorDash (pocas por minuto: no gasta el límite de la cuenta que usan las entregas)
  | "drive_probar"
  // 14 dic (Seguridad · S-19) · «Probar» cualquier llave de Integraciones: pocas por minuto por proveedor, compartido entre procesos
  | "llave_probar"
  // 14 dic (Seguridad · S-14) · mapas de fuente NUEVOS abiertos para simbolizar errores, en todo el sistema (lib/errores/simbolizar.ts)
  | "errores_mapas"
  // 24 dic (Seguridad · S-75) · cambiar lo escrito en un buscador por su llave, por persona (app/_buscar/acciones.ts)
  | "buscar_llave"
  // 16 dic (mandato «Comunidad») · conexiones a la Comunidad en vivo por persona y minuto (/api/comunidad/vivo)
  | "com_vivo"
  // 16 dic (revisión del mandato «Comunidad») · ediciones de comentarios por persona y hora (cada edición avisa en vivo a quien mira el hilo)
  | "com_editar"
  // 18 dic · conexiones a la campana en vivo por persona (/api/avisos/vivo; ventana de 10 min, como «vivo»)
  | "avisos_vivo"
  // 23 dic (Seguridad · S-36) · «¿este lugar queda en la zona?» (zonaCarro), por persona y por conexión, ventana de 10 min
  | "zona_usuario" | "zona_ip"
  // 23 dic (A-2) · conexiones al panel en vivo por persona (/api/panel/vivo; ventana de 10 min, como «vivo»)
  | "panel_vivo"
  // 24 dic (Seguridad · S-78) · lib/sms/baja.ts, por día (topes_purgar los guarda 25 h, 0826)
  | "baja_tel" | "baja_mandao" | "codigo_baja" | "codigo_baja_total"
  // 23 dic (C-6) · fotos de la carta que sube una persona de un negocio (ventana de 10 min: topes_purgar la guarda eso)
  | "carta_subir"
  // 23 dic (Seguridad · S-45) · cambios de correo pedidos por persona (también los que no se guardan; lib/perfil.ts, ventana de 10 min)
  | "correo_cambiar"
  // 23 dic (Seguridad · S-45) · la misma búsqueda sin resultado del Super Admin se anota una vez por ventana (lib/admin-busqueda-rastro.ts)
  | "admin_busqueda"
  // 23 dic (Seguridad · S-45) · lo que se siguió escribiendo en esa caja: lo de a medio escribir no se anota aparte
  | "admin_busqueda_sigue"
  // 14 dic (Seguridad · S-08) · constancias RAMP subidas por persona y por hora (ventana de una hora; topes_purgar la guarda 70 min, 0451)
  | "ramp_subir";
const clave = (k: string) => huella(`tope:${k}`).slice(0, 40);

/* Suma uno (o n) a la ventana de este minuto (o de ventanaS segundos) y devuelve la cuenta. */
export async function sumarTope(scope: Scope, k: string, o: { ventanaS?: number; n?: number } = {}): Promise<number> {
  const r = await db().query<{ n: number }>(`select tope_sumar($1, $2, $3::int, $4::int) as n`, [scope, clave(k), o.ventanaS ?? 60, o.n ?? 1]);
  return r.rows[0]?.n ?? Number.MAX_SAFE_INTEGER;
}

/* Lo mismo para varias claves a la vez, en una sola sentencia. */
export async function sumarTopes(scope: Scope, ks: string[], ventanaS: number): Promise<void> {
  if (ks.length) await db().query(`select tope_sumar($1, k, $3::int, 1) from unnest($2::text[]) k order by k`, [scope, [...new Set(ks.map(clave))], ventanaS]);
}

/* ¿Entra uno más? Suma y compara (lo que se pasa también cuenta: quien insiste sigue afuera hasta el minuto siguiente). */
export async function dentroDelTope(scope: Scope, k: string, tope: number, ventanaS = 60): Promise<boolean> {
  try {
    return (await sumarTope(scope, k, { ventanaS })) <= tope;
  } catch {
    return false;
  }
}

/* La cuenta de la ventana actual SIN sumar (para los topes que solo cuentan los fallos). Si la base no responde, «lleno» (cerrado). */
export async function cuentaTope(scope: Scope, k: string, ventanaS = 60): Promise<number> {
  try {
    const r = await db().query<{ n: number }>(`select tope_cuenta($1, $2, $3::int) as n`, [scope, clave(k), ventanaS]);
    return r.rows[0]?.n ?? Number.MAX_SAFE_INTEGER;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

/* Lo sumado en las últimas horas (lo que el barrido todavía no purgó: 24 h para errores_descartados, 10 min para lo demás). */
export async function sumaReciente(scope: Scope, k: string, horas = 24): Promise<number> {
  const r = await db().query<{ n: number }>(`select tope_suma($1, $2, $3::int) as n`, [scope, clave(k), horas]).catch(() => null);
  return r?.rows[0]?.n ?? 0;
}

/* ── Corta-circuito compartido ──
   cerrado = se llama · abierto = no se llama (responde al instante sin servicio) · prueba = pasó el corte y ESTE proceso prueba una vez (los
   demás siguen viendo abierto mientras tanto). Si la base no responde, se llama igual (el servicio tiene su propio límite de tiempo). */
export type Corte = "traductor" | "moderacion_img" | "doordash" | "doordash_reportes";
export async function estadoCorte(nombre: Corte, corteMs: number): Promise<"cerrado" | "abierto" | "prueba"> {
  const r = await db().query<{ e: "cerrado" | "abierto" | "prueba" }>(`select corte_estado($1, $2::int) as e`, [nombre, Math.ceil(corteMs / 1000)]).catch(() => null);
  return r?.rows[0]?.e ?? "cerrado";
}
export async function resultadoCorte(nombre: Corte, ok: boolean, fallasParaCortar: number): Promise<void> {
  await db().query(`select corte_resultado($1, $2, $3::int)`, [nombre, ok, fallasParaCortar]).catch(() => undefined);
}
/* Para el Super Admin: ¿está cortado ahora? (sin tomar la prueba). */
export async function corteAbierto(nombre: Corte, corteMs: number): Promise<boolean> {
  const r = await db().query<{ a: boolean }>(
    `select exists (select 1 from rate_counters where scope = 'corte' and key_hash = $1 and window_start > clock_timestamp() - make_interval(secs => $2::int)) as a`,
    [nombre, Math.ceil(corteMs / 1000)]).catch(() => null);
  return r?.rows[0]?.a ?? false;
}

/* ── Cupo compartido: cuántos trabajos caros (un video procesándose) puede haber A LA VEZ entre todos los procesos ──
   Cada turno es una fila de rate_counters (scope del cupo, key_hash = una ficha al azar, window_start = hasta cuándo vale, n = 1). Tomar uno es
   una transacción con un candado del cupo (pg_advisory_xact_lock): se cuentan los turnos vigentes y, si hay lugar, se agrega uno; dos procesos
   nunca toman el último lugar a la vez. Quien lo tiene lo renueva mientras trabaja (renovarCupo) y lo suelta al terminar (soltarCupo: vence
   ahora; el barrido lo purga como cualquier ventana vieja, nada se borra a mano). Si el proceso se cae, su turno vence solo en `plazoS`.
   Si la base no responde, no hay turno (cerrado: el cupo cuida la máquina). 9t · Medios en flujo (lib/video-negocio.ts turnoVideo). */
export type Cupo = "video_cupo";
export async function tomarCupo(scope: Cupo, tope: number, plazoS: number): Promise<string | null> {
  const ficha = randomUUID().replace(/-/g, "");
  try {
    return await tx(async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtext('cupo:' || $1))`, [scope]);
      const n = (await c.query<{ n: number }>(`select count(*)::int as n from rate_counters where scope = $1 and window_start > clock_timestamp()`, [scope])).rows[0]?.n ?? tope;
      if (n >= tope) return null;
      await c.query(`insert into rate_counters (scope, key_hash, window_start, n) values ($1, $2, clock_timestamp() + make_interval(secs => $3::int), 1)`, [scope, ficha, plazoS]);
      return ficha;
    });
  } catch {
    return null;
  }
}
export async function renovarCupo(scope: Cupo, ficha: string, plazoS: number): Promise<boolean> {
  const r = await db().query(`update rate_counters set window_start = clock_timestamp() + make_interval(secs => $3::int) where scope = $1 and key_hash = $2 and window_start > clock_timestamp()`, [scope, ficha, plazoS]).catch(() => null);
  return !!r?.rowCount;
}
export async function soltarCupo(scope: Cupo, ficha: string): Promise<void> {
  await db().query(`update rate_counters set window_start = clock_timestamp() - interval '1 second' where scope = $1 and key_hash = $2`, [scope, ficha]).catch(() => undefined);
}

/* El barrido: las ventanas viejas se purgan (topes_purgar, 0133; los cortes no: los cierra el primer éxito). */
export async function purgarTopes(): Promise<number> {
  return (await db().query<{ n: number }>(`select topes_purgar() as n`)).rows[0]?.n ?? 0;
}
