// 24 dic (Doctores · DO-3) · Guardián saludEspera: esperar una hora en un consultorio es un dato de salud de la persona.
//   (1) la lee y la quita solo la persona; el consultorio y el equipo, solo cuántas esperan;  (2) solo se entra a un día lleno, con tope y sin perder el turno al repetirlo;
//   (3) el aviso mira la agenda de verdad, sale en orden, nunca a más personas que horas libres, de día, y es neutro;  (4) la fila se borra al pasar el día y al pedir la cita;
//   (5) la tabla tiene RLS y solo la tocan lib/salud-espera.ts y el envío de la cita.
// Al revés: pruebas/alreves/alrevesSaludEspera.cjs. Lo que pasa de verdad: pruebas/e2e/doc-espera.cjs.
const G = "saludEspera";
export const NOMBRE = G;
const L = "apps/web/lib/salud-espera.ts", CS = "apps/web/lib/citas-salud.ts", FL = "apps/web/lib/barrido.ts", M = "packages/db/migrations/1091_doctores_lista_de_espera.sql", MAPA = "packages/db/mapa-de-datos.json";
const fn = (t, n) => { const i = t.indexOf(`export async function ${n}(`), j = t.indexOf("\nexport ", i + 1); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };
export function saludEspera({ readFileSync, existsSync, codigo, falla, sinComent }) {
  for (const f of [L, CS, FL, M, MAPA]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la lista de espera (Doctores)");
  const t = sinComent(L), es = fn(t, "esperar"), aq = fn(t, "esperasAqui"), mi = fn(t, "misEsperasSalud"), qu = fn(t, "quitarEspera"), co = fn(t, "esperasDelConsultorio"), ba = fn(t, "barrerEsperas"), sql = readFileSync(M, "utf8");
  // (1)
  for (const [f, x] of [[es, /usuario: userId/], [aq, /\{ usuario: userId \}[^\n]*where user_id = \$1/], [mi, /\{ usuario: userId \}[\s\S]*where w\.user_id = \$1/], [qu, /\{ usuario: userId \}, `delete from health_waits where id = \$1::bigint and user_id = \$2`/]])
    if (!x.test(f) || /SISTEMA/.test(f)) falla(G, L, 0, "una espera la lee y la quita solo la persona");
  if (!/case when u\.health_hidden then null else b\.name end/.test(mi)) falla(G, L, 0, "con «Ocultar lo de Doctores», sin el nombre del consultorio");
  if (!/select w\.day::text as ymd, count\(\*\)::int as n from health_waits/.test(co) || /user_id|item_id|member_id/.test(co.replace(/u\.id = w\.user_id/, ""))) falla(G, L, 0, "el consultorio y el equipo ven solo cuántas esperan, nunca quiénes ni por qué servicio");
  // (2)
  if (!/await libresSalud\(negocio, svc, con, ymd\);\s*if \(!h\) return no\([\s\S]*?if \(h\.libres\) return no\(/.test(es)) falla(G, L, 0, "solo se espera un día que de verdad está lleno");
  if (!/pg_advisory_xact_lock\(hashtext\('persona:' \|\| \$1\)\)/.test(es) || !/if \(n >= ESPERAS_MAX\) return no\(/.test(es)) falla(G, L, 0, "hasta ESPERAS_MAX días a la vez, contados con el candado de la persona");
  if (!/asked_at = now\(\), notified_at = null\s+where health_waits\.notified_at is not null or health_waits\.item_id <> excluded\.item_id or/.test(es)) falla(G, L, 0, "repetirlo no pierde el turno; pedir otra cosa va al final de la fila");
  // (3)
  if (!/await libresSalud\(g\.biz, w\.svc, w\.con, g\.ymd\)/.test(ba) || !/if \(!libres \|\| turno >= libres\) continue;/.test(ba)) falla(G, L, 0, "sin una hora libre de verdad no hay aviso");
  if (!/w\.notified_at is null order by w\.asked_at, w\.id`/.test(ba)) falla(G, L, 0, "se avisa en el orden en que lo pidieron");
  if (!/pg_advisory_xact_lock\(hashtext\('espera:'/.test(ba) || !/where id = \$1::bigint and notified_at is null\s+and \(select count\(\*\) from health_waits z where z\.business_id = \$2 and z\.day = \$3::date and z\.notified_at > now\(\) - make_interval\(mins => \$4::int\)\) < \$5::int`/.test(ba)) falla(G, L, 0, "nunca más avisados que horas libres, aunque corran dos barridos");
  if (!/topeSolicitudes\(db\(\), w\.uid/.test(ba) || !/puedeEmpezarNuevo\(\{ negocio: g\.biz \}\)\)\.ok\) return;/.test(ba) || !/if \(!\(await puedePedir\(w\.uid, g\.biz\)\)\) continue;/.test(ba) || !/if \(!\(await puedePedir\(userId, negocio\)\)\) return no\(/.test(es) || !/!P\.x\.mods\.includes\("citas"\) \|\| P\.x\.off\.citas \|\| P\.x\.off\.svc\) return null;/.test(fn(sinComent(CS), "libresSalud"))) falla(G, L, 0, "no se espera ni se avisa a quien no puede pedir la cita en línea");
  if (!/between 8 and 19/.test(ba) || !/VIVA = `u\.status not in \('deleted_pending', 'deleted', 'merged'\)`/.test(t) || !/\$\{VIVA\}/.test(ba) || !/\$\{VIVA\}/.test(co)) falla(G, L, 0, "de día en su ciudad, y nunca a una cuenta borrada");
  if (!/avisar\(w\.uid, "sal_hora_libre", \{\}, \{ href: "\/cuenta\/avisos" \}\)\) === false\) await qAcceso\(SISTEMA, `update health_waits set notified_at = null/.test(ba)) falla(G, L, 0, "el aviso no lleva el consultorio, el servicio ni el día (tampoco en el enlace), y el que no quedó vuelve a intentarse");
  const av = /'sal_hora_libre'[\s\S]*?;/.exec(sql)?.[0] ?? "";
  if (!/true, true, 'cliente'/.test(av) || /\{\w+\}|consultorio|doctor|clinic|m[eé]dic/i.test(av)) falla(G, M, 0, "el aviso de la hora libre no dice que es de un consultorio");
  // (4)
  if (!/delete from health_waits w using businesses b, cities ci where b\.id = w\.business_id and ci\.id = b\.city_id and w\.day < \(now\(\) at time zone ci\.timezone\)::date`/.test(ba) || !/barrerEsperas\(\)/.test(sinComent(FL))) falla(G, L, 0, "la fila se borra al pasar el día, y el barrido la llama");
  if (!/delete from health_waits where user_id = \$1 and business_id = \$2 and day = \$3::date`, \[userId, x\.id, ymd\]/.test(fn(sinComent(CS), "enviarCitaSalud"))) falla(G, CS, 0, "quien ya pidió su cita ese día deja de esperar");
  if (!/`delete from health_waits w where \$\{CON_CITA\}`/.test(ba) || !/o\.sent_at > w\.asked_at/.test(t)) falla(G, L, 0, "quien ya tiene cita ahí ese día no ocupa un turno");
  // (5)
  if (!/alter table health_waits force row level security;/.test(sql) || !/create policy acceso on health_waits to tolatino_app\s+using \(\(select acceso_ve_todo\(\)\) or user_id = \(select acceso_usuario\(\)\)\)/.test(sql)) falla(G, M, 0, "la lista de espera lleva RLS: solo su persona");
  if (!/"health_waits": \{ "reglas": \[ \{ "col": "user_id", "accion": "borrar"/.test(readFileSync(MAPA, "utf8"))) falla(G, MAPA, 0, "borrar la cuenta borra sus esperas");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== L && f !== CS && /health_waits/.test(readFileSync(f, "utf8").replace(f === "apps/web/lib/datos/fusionar.ts" ? /^  "health_waits\.user_id": \{ columnas: \{ business_id: NEGOCIO_PASA, item_id: NEGOCIO_PASA, member_id: NEGOCIO_PASA \} \},$/m : /$^/, ""))) falla(G, f, 0, "la lista de espera solo se toca en lib/salud-espera.ts");
}
