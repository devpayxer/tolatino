// 24 dic (Doctores · DO-4) · Guardián saludFila: apartar un lugar en una clínica sin cita es un dato de salud de la persona.
//   (1) la persona ve y mueve solo su lugar; la clínica, con el permiso de Hoy; el equipo de To'Latino, solo cuántas hay;  (2) se aparta solo con la fila encendida, Pro y abierta, con tope y con candado;
//   (3) cada marca dice de qué estado sale: dos personas en el mostrador no llaman dos veces;  (4) los avisos y la auditoría no dicen quién, dónde ni para qué;
//   (5) la fila se borra al pasar el día;  (6) la tabla tiene RLS y solo la toca lib/salud-fila.ts.
// Al revés: pruebas/alreves/alrevesSaludFila.cjs. Lo que pasa de verdad: pruebas/e2e/doc-fila.cjs.
const G = "saludFila";
export const NOMBRE = G;
const L = "apps/web/lib/salud-fila.ts", AP = "apps/web/app/panel/acciones-fila-salud.ts", AC = "apps/web/app/(app)/n/[id]/fila/acciones.ts", FL = "apps/web/lib/barrido.ts", SA = "apps/web/app/sala/[llave]/page.tsx", RS = "apps/web/app/api/sala/[llave]/route.ts", CO = "apps/web/lib/salud-fila-comun.ts", SP = "apps/web/app/panel/acciones-salud-pro.ts", M = "packages/db/migrations/1092_doctores_fila_de_hoy.sql", MAPA = "packages/db/mapa-de-datos.json";
const fn = (t, n) => { const i = t.search(new RegExp(`(?:export )?async function ${n}\\(`)), r = t.slice(i + 1), j = r.search(/\n(?:export |async function |const |\/\*)/); return i < 0 ? "" : j < 0 ? r : r.slice(0, j); };
export function saludFila({ readFileSync, existsSync, codigo, falla, sinComent }) {
  for (const f of [L, AP, AC, FL, SP, M, MAPA, SA, RS, CO]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la fila de hoy (Doctores)");
  const t = sinComent(L), ap = fn(t, "apartar"), en = fn(t, "encendida"), mi = fn(t, "miLugar"), lu = fn(t, "lugarDeHoy"), mo = fn(t, "moverLugar"), co = fn(t, "filaConsultorio"), ma = fn(t, "marcarFila"), da = fn(t, "darNumero"), ce = fn(t, "avisarCerca"), ba = fn(t, "barrerFila"), sql = readFileSync(M, "utf8"), pa = sinComent(AP);
  // (1)
  if (!/\{ usuario: userId \},[\s\S]*?where q\.user_id = \$2 and q\.business_id = \$1/.test(mi) || !/\{ usuario: userId \},[\s\S]*?where q\.user_id = \$1/.test(lu)) falla(G, L, 0, "la persona ve solo su lugar");
  if (/SISTEMA/.test(mo) || (mo.match(/where id = \$1::bigint and user_id = \$2 and status/g) ?? []).length !== 2) falla(G, L, 0, "la persona mueve solo su lugar");
  if (!/case when u\.health_hidden then null else b\.name end/.test(lu)) falla(G, L, 0, "con «Ocultar lo de Doctores», sin el nombre del consultorio");
  if (!/llave: soloLectura\(\) \? null : llave, host: new URL\(BASE_URL\(\)\)\.host, L: soloLectura\(\) \? \[\] : L \}/.test(co)) falla(G, L, 0, "la vista del equipo recibe solo cuántas hay, nunca la lista");
  if (/phone|email|last_name(?!, ''\), 1\))/.test(co)) falla(G, L, 0, "la clínica ve el nombre y una inicial, nada más");
  if (!/await accesoPanel\(id, "ord"\)/.test(pa) || !/category_id === "NEG-SALUD" \? a : null/.test(pa) || !/\(await mismoOrigen\(\)\) && typeof id === "string"/.test(pa) || (pa.match(/const a = await entrar\(id\);\s*if \(!a\) return SIN_ACCESO;/g) ?? []).length !== (pa.match(/^export async function /gm) ?? []).length) falla(G, AP, 0, "cada acción de la fila pide el permiso de Hoy en un negocio de Doctores");
  if (!/where q\.business_id = \$1 and q\.day =/.test(co) || !/where id = \$2::bigint and business_id = \$1 and day =/.test(ma)) falla(G, L, 0, "cada clínica ve y marca solo su fila");
  // La pantalla de la sala (/sala/{código}): solo números, sin sesión, y con el tope de intentos por conexión.
  const fs = fn(t, "salaPorLlave"), ps = sinComent(SA), rs = sinComent(RS);
  if (!/`select q\.n, q\.status as st from health_queue q where q\.business_id = \$1 and q\.day = \$\{HOY\} and \(q\.status = 'here' or \(q\.status = 'called'/.test(fs) || !/and \$\{SIGUE\("q"\)\} order by/.test(fs) || /filaConsultorio|users u|items i/.test(fs) || !/export type FilaSala = \{ pasan: number\[\]; siguen: number\[\] \};/.test(sinComent(CO))) falla(G, L, 0, "la pantalla de la sala recibe solo números, nunca un nombre ni el servicio");
  if (!/if \(!LLAVE\.test\(k\)\) return null;/.test(fs) || !/where h\.screen_key = \$1 and b\.status = 'active'/.test(fs) || !/randomInt\(LETRAS\.length\)/.test(t)) falla(G, L, 0, "la pantalla de la sala abre solo con su código, hecho al azar");
  for (const [f, x] of [[SA, ps], [RS, rs]]) {
    if (!/\(await conexionPasa\(ip, false\)\) === "fallos"/.test(x) || !/if \(!x(?: && !lleno)?\)[ {]*await conexionFallo\(ip\)/.test(x)) falla(G, f, 0, "probar códigos de la sala tiene tope por conexión");
    if (/\byo\(|accesoPanel|filaConsultorio|miLugar/.test(x)) falla(G, f, 0, "la pantalla de la sala no usa la cuenta de nadie");
  }
  // (2)
  if (!/coalesce\(h\.walk_queue, false\)/.test(en) || !/negocio_abierto\(b\.id/.test(en) || !/b\.status = 'active'/.test(en) || !/await esProNegocio\(db\(\), negocio\)/.test(en) || !/\(await puedeEmpezarNuevo\(\{ negocio \}\)\)\.ok/.test(en)) falla(G, L, 0, "se aparta solo con la fila encendida, en Pro y con la clínica abierta");
  if (!/if \(!\(await encendida\(negocio\)\)\) return no\(/.test(ap) || !/if \(!\(await encendida\(negocio\)\)\) return no\(/.test(da) || !/puedeEmpezarNuevo\(\{ negocio, persona: userId \}\)\)\.ok\) return no\(/.test(ap)) falla(G, L, 0, "apartar y dar número miran que la fila esté encendida");
  if (!/i\.svc_kind = 'walk' and \$\{SERVICIO_VIVO\("i"\)\}/.test(ap)) falla(G, L, 0, "solo un servicio sin cita a la venta");
  if (!/await candado\(c, negocio\);[\s\S]*?hashtext\('persona:'[\s\S]*?k\.vivos >= FILA_MAX\) return no\([\s\S]*?k\.mios >= POR_DIA\) return no\([\s\S]*?insert into health_queue/.test(ap)) falla(G, L, 0, "los topes se cuentan con el candado puesto, antes de guardar");
  if (!/create unique index if not exists health_queue_una on health_queue \(user_id\) where status in \('coming', 'here', 'called'\);/.test(sql) || !/unique \(business_id, day, n\)/.test(sql)) falla(G, M, 0, "un lugar a la vez por persona y un número una sola vez al día");
  if (!/if \(p\?\.fila === true && !\(await esProNegocio\(c, a\.negocio\.id\)\)\) return no\(/.test(sinComent(SP))) falla(G, SP, 0, "la fila se enciende solo con Pro");
  // (3)
  if (!/llamar: \[\["here"\], "called"\]/.test(t) || !/await candado\(c, negocio\);/.test(ma) || !/and status = any\(\$4::text\[\]\) returning/.test(ma) || !/if \(!r\) return no\(/.test(ma)) falla(G, L, 0, "cada marca sale de su estado, con candado: el mismo número no se llama dos veces");
  // (4)
  if (!/avisar\(r\.uid, "sal_turno", \{\}, \{ href: "\/cuenta\/avisos" \}\)/.test(ma) || !/avisar\(x\.uid, "sal_turno_cerca", \{\}, \{ href: "\/cuenta\/avisos" \}\)/.test(ce)) falla(G, L, 0, "los avisos no llevan el consultorio ni el servicio (tampoco en el enlace)");
  const av = /insert into notif_templates[\s\S]*?on conflict/.exec(sql)?.[0] ?? "";
  if ((av.match(/true, true, 'cliente'/g) ?? []).length !== 2 || /\{\w+\}|consultorio|doctor|clinic|m[eé]dic/i.test(av)) falla(G, M, 0, "los avisos del turno no dicen que es de un consultorio");
  if (!/JSON\.stringify\(\{ numero: n \}\)/.test(pa) || (pa.match(/JSON\.stringify/g) ?? []).length !== 1) falla(G, AP, 0, "la auditoría dice el número, nunca quién ni para qué");
  // (5)
  if (!/`delete from health_queue q using businesses b, cities ci where b\.id = q\.business_id and ci\.id = b\.city_id and q\.day < \$\{DE_HOY\("ci\.timezone"\)\}`/.test(ba) || !/barrerFila\(\)/.test(sinComent(FL))) falla(G, L, 0, "la fila se borra al pasar el día, y el barrido la llama");
  if (!/const DE_HOY = \(tz: string\) => `\(now\(\) at time zone \$\{tz\} - interval '4 hours'\)::date`;/.test(t)) falla(G, L, 0, "la fila se borra al pasar el día: el día cambia a las 4 de la mañana del consultorio");
  if (!/uv\.status not in \('deleted_pending', 'deleted', 'merged', 'suspended', 'banned'\)/.test(t) || !/\$\{SIGUE\("q"\)\} order by/.test(co) || !/set status = 'left' where q\.status in \$\{VIVO\} and not \$\{SIGUE\("q"\)\}/.test(ba)) falla(G, L, 0, "una cuenta que se fue no sale en la fila");
  // (6)
  if (!/alter table health_queue force row level security;/.test(sql) || !/create policy acceso on health_queue to tolatino_app\s+using \(\(select acceso_ve_todo\(\)\) or user_id = \(select acceso_usuario\(\)\)\)/.test(sql)) falla(G, M, 0, "la fila lleva RLS: solo su persona");
  if (!/"health_queue": \{ "reglas": \[ \{ "col": "user_id", "accion": "borrar"/.test(readFileSync(MAPA, "utf8"))) falla(G, MAPA, 0, "borrar la cuenta borra sus lugares");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== L && /health_queue/.test(readFileSync(f, "utf8"))) falla(G, f, 0, "la fila de hoy solo se toca en lib/salud-fila.ts");
}
