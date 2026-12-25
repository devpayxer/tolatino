// Prueba al revés del mandato C-2a (19 dic; 0494 y 0495): cotizar a hasta 3 talleres y preguntar por una pieza. Se inyecta el defecto, el guardián debe
// fallar; se restaura. Solo textos (sin base): detalleSoloDestinoVivo, cotizaAutoSinLugar, piezaRespuestaForma, pqTopesYUnaAbierta y lo nuevo de
// purgaDentroDeJson. Lo que pasa en la base y en el servidor de verdad está en pruebas/e2e/c2a-base.cjs, c2a-cotizar.cjs y c2a-pieza.cjs.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const FP = 'apps/web/lib/fotos-privadas.ts', S = 'apps/web/lib/solicitudes.ts', C = 'apps/web/lib/solicitudes-comun.ts', A = 'apps/web/lib/apartados.ts';
const M = 'packages/db/migrations/0494_auto_cotizar_y_piezas.sql', MI = 'packages/db/migrations/0495_solicitud_clave_unica.sql', MAPA = 'packages/db/mapa-de-datos.json';
const V = 'detalleSoloDestinoVivo', L = 'cotizaAutoSinLugar', F = 'piezaRespuestaForma', T = 'pqTopesYUnaAbierta', J = 'purgaDentroDeJson';
const CAND = "await c.query(`select pg_advisory_xact_lock(hashtext('pq:' || $1::text))`, [userId]);";
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  // ── detalleSoloDestinoVivo ──
  [V, FP, " and r.status = 'answered' and r.valid_until > now() and ${PRECIO_VALE})", " and r.status = 'answered' and ${PRECIO_VALE})"], // la cotización respondida, viva sin plazo
  [V, FP, " and (t.reply->>'hasta')::timestamptz > now())", ')'], // la pieza respondida, viva aunque su precio venció
  [V, FP, " and r.status in ('sent', 'answered') and r.respond_by > now())", " and r.status in ('sent', 'answered'))"], // el aviso sin responder, vivo fuera de su plazo
  [V, FP, "  or (t.status in ('used', 'taken') and not exists", "  or (t.status in ('used', 'taken', 'closed') and not exists"], // un destino cerrado cuenta como vivo
  [V, FP, "join request_targets t on t.request_id = r.id\n      where ${DESTINO_VIVO})`;", "join request_targets t on t.request_id = r.id)`;"], // la foto a cualquier destino
  [V, FP, "where x.id = $1::uuid and r.mode in ('pq', 'pz', 'tr')`", "where x.id = $1::uuid`"], // el equipo ve las fotos de cualquier solicitud
  [V, FP, 'if (S) return !e.ciudades.length || e.ciudades.includes(S.ciudad)', 'if (S) return true'], // el equipo de otra ciudad
  [V, S, "case when x.vivo then r.customer_answers end as resp", "r.customer_answers as resp"], // las respuestas con el destino cerrado
  [V, S, "case when x.vivo then r.form - 'casa' - 'acceso' end as form", "r.form as form"], // la nota y lo demás del formulario
  [V, S, "case when x.vivo then coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') else '' end as quien", "coalesce(nullif(u.first_name, ''), 'Cliente') as quien"], // el nombre
  [V, S, 'const fotos = r.vivo ? (await db()', 'const fotos = true ? (await db()'], // las fotos en el detalle
  [V, S, "cross join lateral (select ${DESTINO_VIVO} as vivo) x", "cross join lateral (select t.status <> 'closed' as vivo) x"], // el detalle con su propia idea de «vivo»
  [V, S, "case when ${DESTINO_VIVO} then coalesce(nullif(u.first_name, ''), 'Cliente')", "case when true then coalesce(nullif(u.first_name, ''), 'Cliente')"], // «Respondidas» con el nombre siempre
  [V, S, "when t.status in ('no', 'closed', 'lost', 'cancelled')", "when t.status in ('closed', 'lost', 'cancelled')"], // la que respondió «no» sale «vista»
  [V, A, 'const LINEA_PIEZA: Bi = { es: "Pieza", en: "Part" };', 'const LINEA_PIEZA: Bi = { es: "Pieza", en: "Part" };\nconst DESTINO_VIVO = "true";'], // otra definición de «vivo»
  [V, FP, 'export const DESTINO_VIVO = `', '// DESTINO_VIVO = `true`: lo de la persona, mientras el destino vive\nexport const DESTINO_VIVO = `', false], // control: un comentario
  // ── cotizaAutoSinLugar ──
  [L, M, 'and address_geom is null and tow_dest is null));', 'and tow_dest is null));'], // el punto de la persona en una cotización
  [L, M, "check ((mode = 'pz') = (number like 'Z-%') and (mode <> 'pz' or rubro = 'auto'));", "check ((mode = 'pz') = (number like 'Z-%'));"], // una pieza de otro rubro
  [L, M, "(mode in ('pq', 'pz') or address_geom is not null or status not in ('sent', 'answered'))));", "true));"], // la urgencia de Auto sin punto mientras busca
  [L, M, 'select tolatino_privilegios();\ncommit;', 'alter table service_requests drop constraint service_requests_auto_al_taller_chk;\nselect tolatino_privilegios();\ncommit;'], // se quita después
  // ── piezaRespuestaForma ──
  [F, M, "     or not pieza_entero(r->'precio', 1, 5000000)\n", ''], // precio libre
  [F, M, "     or coalesce(r->>'cond', '') not in ('nueva', 'usada', 'recon')\n", ''], // condición libre
  [F, M, "     or (new.status = 'con' and not pieza_entero(r->'dias', 1, 60))\n", ''], // «la consigo» sin días
  [F, M, "    if r is not null and (r ? 'precio' or r ? 'cond' or r ? 'gar' or r ? 'dias') then raise exception 'request_targets: «no» no lleva precio' using errcode = '23514'; end if;\n", ''], // «no la tengo» con precio
  [F, M, "    if new.status in ('ten', 'con') then raise exception 'request_targets: «%» es solo la respuesta de una pieza', new.status using errcode = '23514'; end if;\n", ''], // «la tengo» en una cotización
  [F, M, 'before insert or update of status, reply, request_id on request_targets', 'before insert on request_targets'], // la forma no se revisa al cambiar la respuesta
  [F, C, 'export const PZ_PRECIO_MAX = 5000000;', 'export const PZ_PRECIO_MAX = 50000000;'], // la regla común y la base dicen distinto
  [F, C, 'export const PZ_GAR_MAX = 3650;', 'export const PZ_GAR_MAX = 36500;'],
  [F, C, 'export const PZ_COND = ["nueva", "usada", "recon"] as const;', 'export const PZ_COND = ["nueva", "usada", "recon", "otra"] as const;'],
  [F, S, 'if (!formaPz(que, reply)) return no(', 'if (false) return no('], // el servidor guarda la respuesta sin revisarla
  [F, A, " and (t.reply->>'hasta')::timestamptz > now() and b.status = 'active'", " and b.status = 'active'"], // se aparta con el precio vencido
  [F, A, '${bloquear ? "for update of r, t" : ""}', '${bloquear ? "" : ""}'], // se aparta sin candado
  [F, A, "and t.status in ('ten', 'con')\n        and (t.reply", "and t.status in ('ten', 'con', 'no')\n        and (t.reply"], // se aparta un «no la tengo»
  [F, A, '[op, JSON.stringify(LINEA_PIEZA), v.precio, v.n]);', '[op, JSON.stringify({ es: v.pieza, en: v.pieza }), v.precio, v.n]);'], // el texto de la persona en la línea del apartado
  [F, A, 'export type ApartarPiezaIn = { numero: string;', 'export type ApartarPiezaIn = { precio?: number; numero: string;'], // el cliente manda el precio
  [F, A, '    if (v.precio !== o.precio || v.dias !== o.desde || v.n !== o.n) return NO_PIEZA;\n', ''], // la respuesta cambió entre mirar y apartar
  // ── pqTopesYUnaAbierta ──
  [T, S, CAND, 'void 0;'], // una puerta sin el candado de la persona
  [T, S, '    if (cuenta.hoy >= T.sol_pq_dia) return topePqDia(T.sol_pq_dia);\n', ''], // la cotización sin tope por día
  [T, S, '    if (cuenta.abiertas >= T.sol_pq_abiertas) return topePzAbiertas(T.sol_pq_abiertas);\n', ''], // la pieza sin tope de abiertas
  [T, S, 'const n = Math.min(3, await valor("sol_pq_n"));', 'const n = await valor("sol_pq_n");'], // a más de 3 si Configuración lo dijera
  [T, S, 'if ((await valor("sol_pq_auto")) !== 1) return PQ_APAGADO;', 'if (false) return PQ_APAGADO;'], // el interruptor de cotizar no apaga
  [T, S, 'if ((await valor("sol_pz")) !== 1) return PZ_APAGADO;', 'if (false) return PZ_APAGADO;'], // el de piezas tampoco
  [T, S, 'if ((await valor(pz ? "sol_pz" : "sol_pq_auto")) !== 1) return pz ? PZ_APAGADO : PQ_APAGADO;', ''], // mandar otra vez con el interruptor apagado
  [T, S, 'if (cuenta.hoy >= T.sol_pq_dia) return (pz ? topePzDia : topePqDia)(T.sol_pq_dia);', ''], // mandar otra vez sin tope por día
  [T, S, 'const abierta = await abiertaDe(c, userId, "pz", s.id, pieza, null);', 'const abierta = null;'], // dos abiertas de la misma pieza
  [T, S, '< ${cfgSql("sol_pq_max_neg")}', '< 1000000'], // un negocio sin tope del día
  [T, S, '    if (!claveRepetida(e)) throw e;\n', ''], // el choque de la clave tapa cualquier error
  [T, S, 'await laQueYaExiste(userId, f.clave, () => tx(', 'await sinClave(() => tx('], // un doble toque del pre-estimado da error
  [T, M, "('sol_pq_n', 1, 3, 3,", "('sol_pq_n', 1, 5, 3,"], // la base deja mandar a 5
  [T, M, "('sol_pz', 0, 1, 1,", "('sol_pz', 0, 9, 1,"], // un interruptor que no es 0 o 1
  [T, MI, 'create unique index concurrently if not exists service_requests_clave_uidx', 'create index concurrently if not exists service_requests_clave_uidx'], // la clave deja de ser única
  // ── purgaDentroDeJson: lo nuevo del mandato ──
  [J, MAPA, 'seguro.nombre,pieza,medida"', 'seguro.nombre,medida"'], // la pieza que escribió la persona queda en el apartado
  [J, MAPA, 'casa.dir,pieza,parte,lado,medida"', 'casa.dir,pieza,lado,medida"'], // el número de parte queda en la solicitud
];
let bien = 0;
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
