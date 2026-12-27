// 24 dic (E-6 · 1250, docs/diseno/plan/carril-equipo.md) · Guardián misCitasSoloLoMio. Quien solo tiene «Mis citas» (own) ve y mueve las citas que atiende, y nada más:
//   (1) una regla (quienCita), y citaPaso la pregunta dentro de su transacción, con la cita ya leída y bloqueada; cerrar, que cobra antes, se corta antes;
//   (2) un lector (lib/citas-quien.ts), con su lista de llaves: sin dinero, sin historial, sin lo privado, y la dirección y el teléfono solo con la cita viva;
//   (2b) HGR-64: del trabajo que el cliente aprobó sale solo el nombre, y solo con la cita viva: su lector (lib/trabajo-aprobado.ts) no lee ninguna columna de dinero;
//   (3) la acción pide «own» y deja su auditoría; «Mis citas» y «Hoy y pedidos» no se guardan juntas (juntas saltaban la espera de los clientes reservados);
//   (3b) si el cliente avisó que no estaría, desde aquí se llama, se dice por qué y se manda la foto; «Llamar» solo da el teléfono de la cita que lleva;
//   (4) los avisos salen de la base (un disparador), no llevan al cliente, y no van a quien ya recibe los del negocio.
// Al revés: pruebas/alreves/alrevesMisCitas.cjs. Lo que pasa de verdad: pruebas/e2e/mis-citas.cjs.
const G = "misCitasSoloLoMio";
export const NOMBRE = G;
export function misCitasSoloLoMio({ falla, sinComent, ultimaFn, readFileSync }) {
  const M = "packages/db/migrations/1250_mis_citas.sql", R = "apps/web/lib/citas-quien-regla.ts", L = "apps/web/lib/citas-quien.ts", F = "apps/web/lib/citas-flujo.ts", A = "apps/web/app/panel/acciones-mias.ts", PE = "apps/web/lib/equipo-permisos.ts", EP = "apps/web/lib/equipo-partes.ts";
  const uno = (t) => t.replace(/\s+/g, " "), lee = (f) => uno(sinComent(f)), pide = (f, t, re, m) => { if (!re.test(t)) falla(G, f, 0, m); };
  const r = lee(R), l = lee(L), f = lee(F), a = lee(A), pe = lee(PE), ep = lee(EP), mig = uno(readFileSync(M, "utf8").replace(/--[^\n]*/g, ""));
  // (1)
  pide(R, r, /when equipo_hoy_puede\(\$1, \$2::uuid, '\{ord\}'\) then 'todo' when exists \(select 1 from equipo_hoy e where e\.member_id = \$3::uuid and e\.business_id = \$1 and e\.user_id = \$2::uuid and 'own' = any\(e\.partes\)\) then 'mia' end/, "la regla de quién decide una cita: «todo» con ord; «mia» solo si la atiende su fila del equipo de hoy, con own");
  pide(R, r, /PASOS_SUYOS: ReadonlySet<PasoCita> = new Set<PasoCita>\(\["llego", "camino", "llegue", "empezar", "listo", "nadie"\]\)/, "los pasos de quien atiende son seis: ni aceptar, ni mover, ni cancelar, ni cerrar");
  pide(F, f, /if \(paso === "nollego" \|\| paso === "nadie" \|\| paso === "entregado" \|\| paso === "terminada"\) \{ if \(actorId\) \{ const q = await quienCita\(db\(\), negocio, actorId, \{ mid: \(await db\(\)\.query<[^;]*\?\.m \?\? null \}\); if \(q !== "todo" && !\(q === "mia" && PASOS_SUYOS\.has\(paso\)\)\) return no\([^;]*; \} await cobrarAntesDeCerrar/, "cerrar una cita cobra antes de mirar si quien toca puede cerrarla");
  pide(F, f, /const o = await leerCita\(c, "o\.business_id = \$1 and o\.number = \$2", \[negocio, numero\], true\); if \(!o\) return no\([^;]*; const quien = actorId \? await quienCita\(c, negocio, actorId, o\) : "todo"; if \(!quien\) return no\("Esa cita no existe\."[^;]*; if \(quien === "mia"\) \{ if \(!PASOS_SUYOS\.has\(paso\)\) return no\(/, "citaPaso mira quién mueve la cita con ella ya bloqueada, y a quien solo tiene las suyas le deja sus pasos");
  // (2)
  pide(L, l, /const MIAS = `from operations o join equipo_hoy e on e\.member_id = o\.member_id and e\.business_id = o\.business_id and e\.user_id = \$2::uuid and 'own' = any\(e\.partes\)/, "la lista y el detalle usan la misma regla: la atiende su fila del equipo de hoy");
  if ((l.match(/\$\{MIAS[}.]/g) ?? []).length !== 3) falla(G, L, 0, "la lista, las terminadas y el detalle salen de la misma consulta (MIAS)");
  if (/_cents|op_private|note_enc|citas-panel|operation_events|payments|estimate/.test(l)) falla(G, L, 0, "el lector de «Mis citas» toca dinero, historial o lo privado");
  pide(L, l, /case when o\.status = 'confirmed' then u\.phone end as tel, case when o\.status = 'confirmed' then o\.customer_note end as nota/, "el teléfono y la nota salen solo con la cita viva");
  pide(L, l, /casa = r\.viva && r\.dom \? await direccionCita\([^;]*carro = r\.viva && r\.dom && r\.rubro === "auto" \? await lugarCita\(/, "la dirección sale solo con la cita viva y a domicilio");
  pide(L, l, /pide: reservado \? \[\] : .*?nota: reservado \? null : r\.nota/, "en Doctores, abogados y Niños sale lo que el cliente escribió");
  pide(L, l, /o\.done_at > now\(\) - interval '\$\{DIAS_TERMINADA\} days'/, "las terminadas se quedan para siempre en su agenda");
  // (2b)
  const TA = "apps/web/lib/trabajo-aprobado.ts", ta = lee(TA);
  if (/_cents|parts|labor|hours|final|\bwhy\b|payments|operations|l\.\*|select \*/.test(ta) || !/select l\.title->>'es' as es, coalesce\(nullif\(l\.title->>'en', ''\), l\.title->>'es'\) as en from estimate_lines l join/.test(ta)) falla(G, TA, 0, "del trabajo aprobado sale algo más que su nombre");
  pide(TA, ta, /where l\.operation_id = \$1::bigint and l\.decision = 'ok' and/, "a quien atiende le sale trabajo que el cliente no aprobó");
  pide(L, l, /aprobado: r\.viva && !reservado \? await trabajoAprobado\(r\.id\) : \[\]/, "el trabajo aprobado sale solo con la cita viva, y nunca en Doctores, abogados y Niños");
  // (3)
  // Cada acción de «Mis citas», por separado: pide su parte y deja su auditoría.
  const acc = a.split("export async function ").slice(1); if (acc.length < 2) falla(G, A, 0, "faltan las acciones de «Mis citas»: marcar y llamar");
  for (const x of acc) { const n = x.split("(")[0];
    pide(A, x, /await mismoOrigen\(\)\) && typeof id === "string" \? await accesoPanel\(id, "own"\) : null/, `${n}: marcar una cita suya pide la parte «Mis citas»`);
    pide(A, x, /insert into audit_entries/, `${n}: lo que marca no queda en la auditoría`); }
  pide(L, l, /if \(!PASOS_SUYOS\.has\(paso\)\) return \{ ok: false/, "un paso que no le toca llega hasta la cita");
  pide(L, l, /if \(paso === "nadie"\) await c\.query\(`insert into cita_avisos_cola \(operation_id, nadie\).*?if \(x\.nadie\) ok = await avisarNadie\(/, "«No había nadie» se queda el depósito sin que el dueño sepa quién lo marcó");
  pide(PE, pe, /return sinRepetir\(\[\.\.\.new Set\(x as Parte\[\]\)\]\.sort\(\)\)/, "«Mis citas» junto a «Hoy y pedidos» salta la espera de los clientes reservados");
  pide(PE, pe, /=> x\.every\(\(k\) => cubre\(yo, k\)\)/, "quien lleva «Hoy y pedidos» y Equipo no puede dar «Mis citas»");
  pide(EP, ep, /sinRepetir = [^;]*partes\.includes\("ord"\) \? partes\.filter\(\(k\) => k !== "own"\)/, "«Mis citas» junto a «Hoy y pedidos» salta la espera de los clientes reservados");
  // (3b) «No pude entrar» desde «Mis citas»: se puede dar lo que se pide, y llamar es solo a la suya.
  const NE = "apps/web/lib/no-pude-entrar.ts", MC = "apps/web/app/panel/MisCitas.tsx", ne = lee(NE), mc = lee(MC);
  pide(NE, ne, /if \(!o \|\| !aDom\(o\.det\) \|\| !\(await quienCita\(c, negocio, actorId, o\)\)\) return no\(.*?insert into operation_events/, "«Llamar» da el teléfono de una cita que no lleva quien toca");
  pide(L, l, /ausente = avisado \? await nadieAusente\(negocio, r\.numero\) : null/, "su pantalla no sabe que hay que decir por qué no pudo entrar: el botón no tiene salida");
  pide(MC, mc, /x\.ausente && !c\.d\.soloVer \? noPudeEntrar\(/, "«No había nadie» pide el motivo y la foto, y su pantalla no deja darlos");
  // (4)
  const t = uno(ultimaFn("cita_de_quien_atiende").replace(/--[^\n]*/g, ""));
  pide(M, t, /from equipo_hoy e where e\.member_id = old\.member_id and 'own' = any\(e\.partes\)/, "quien recibió «Mis citas» con citas de antes: la que se mueve saldría como nueva");
  pide(M, t, /insert into cita_avisos_cola \(operation_id\) values \(new\.id\) on conflict \(operation_id\) do update set v = cita_avisos_cola\.v \+ 1/, "un cambio que entra mientras se avisa se pierde");
  pide(M, mig, /create trigger operations_mis_citas after update of status, member_id, scheduled_at on operations/, "mover una cita no avisa a quien la atiende");
  pide(M, mig, /create trigger operations_mis_citas_nace after insert on operations/, "una cita que nace confirmada no avisa a quien la atiende");
  pide(L, l, /set intentos = intentos \+ 1 where/, "reintentar cambia la llave del aviso y repite los que sí salieron");
  pide(L, l, /d\.uid !== toca && !\(x\.estado === "confirmed" && d\.uid === x\.sigue\)/, "a quien la sigue atendiendo se le dice que la cita salió de su agenda");
  pide(M, t, /if exists \(select 1 from cita_avisos_cola q where q\.operation_id = new\.id\) or/, "un cambio que entra mientras se avisa se pierde");
  pide(L, l, /unaVez: `mia:\$\{x\.op\}:\$\{x\.llave\}:\$\{tpl\}`/, "un aviso de «Mis citas» se repite si el barrido se corta a mitad");
  pide(L, l, /delete from cita_avisos_cola where operation_id = \$1::bigint and v = \$2/, "un cambio que entra mientras se avisa se pierde");
  pide(L, l, /servicio: clienteReservado\(x\.cat, x\.subs\) \|\| !x\.svc\.es \? \{ es: "Cita", en: "Booking" \}/, "el aviso de un doctor o un abogado dice para qué es la cita");
  if (/\{cliente\}|\{telefono\}|\{nombre\}/.test((mig.match(/\('mi_cita_[^)]*\)/g) ?? []).join(" "))) falla(G, M, 0, "los avisos de «Mis citas» llevan al cliente");
}
