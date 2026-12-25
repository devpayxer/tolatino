// Prueba al revés del guardián puertaTelefonoRevocado (Seguridad · S-67 · 1369): cada caso quita una de las reglas del teléfono revocado, y el guardián lo dice con SU mensaje.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const RZ = ENT.RAIZ, G = 'puertaTelefonoRevocado';
const M = 'packages/db/migrations/1369_puerta_telefono_revocado.sql', AP = 'apps/web/lib/puerta-aparatos.ts', PU = 'apps/web/lib/puerta.ts', PS = 'apps/web/lib/puerta-sync.ts', LL = 'apps/web/lib/llaves/llaves.ts', A = 'apps/web/app/panel/acciones-puerta.ts',
  PA = 'apps/web/app/(puerta)/puerta/acciones.ts', HK = 'apps/web/app/(puerta)/puerta/sin-conexion/usePuertaLocal.ts', AD = 'apps/web/app/admin/acciones-puerta-adm.ts';
const MAL_ADM = 'el Super Admin decide sin permiso', MAL_LLAVE = 'permitirConLlave: solo el dueño', MAL_PIDE = 'pedir permiso: solo quien tiene puerta', FUERA = 'se mete a alguien en la puerta';
const casos = [
  [M, 'after update of ended_by on door_sessions', 'after update of door_name on door_sessions', 'no deja fuera el teléfono'],
  [M, 'device = new.device and id <> new.id and ended_at is null', 'device = new.device and false', 'conserva otra puerta abierta'],
  [M, 'before insert on door_sessions for each row execute function door_sessions_aparato', 'before delete on door_sessions for each row execute function door_sessions_aparato', 'la base abre una puerta'],
  [M, 'r.lifted_at is null and r.device = new.device) then', 'false) then', 'la base abre una puerta'],
  [M, 'r.lifted_at is null and (r.device = p_device or r.device = (select device from s))', 'r.lifted_at is null and r.device = p_device', 'cambiando su marca o su sesión'],
  [M, 'where r.business_id = p_business and r.lifted_at is null and (', 'where r.business_id = p_business and r.user_id = p_user and r.lifted_at is null and (', 'pasa con otra cuenta'],
  [M, "q.status = 'allowed' and q.decided_at > r.at from", "q.status = 'allowed' from", 'un permiso de antes'],
  [M, "k.created_at < r.since - interval '24 hours' and ", '', 'podría ser el mismo teléfono'],
  [M, "!~ 'Chrome/|Firefox/'", "~ 'x'", 'pasa por una computadora'],
  [M, 'and not aparatos_distintos(v.user_agent, k.user_agent)', 'and false', 'podría ser el mismo teléfono'],
  [M, "else 'espera' end", "else 'ok' end", 'nunca «ok»'],
  [M, "raise exception 'un teléfono revocado no se borra: se levanta'", 'return old', 'se borra o se reescribe'],
  [M, "if old.status <> 'waiting' then raise exception", "if false then raise exception", 'una decisión se borra'],
  [M, "check (purpose not in ('data_export', 'account_delete', 'door_device') or user_id is not null)", "check (purpose not in ('data_export', 'account_delete') or user_id is not null)", 'nace sin cuenta'],
  [PU, " and puerta_acceso(s.id, $2) and puerta_aparato(s.business_id, $2, $3, $4::uuid) = 'ok'", ' and puerta_acceso(s.id, $2)', 'en cada petición'],
  [PU, " and puerta_aparato(e.business_id, $1, $2, $3::uuid) = 'ok' as abrible", ' as abrible', 'le ofrece la puerta'],
  [PU, " and puerta_aparato(s.business_id, $1, $2, $3::uuid) = 'ok' order by", ' order by', 'no borra lo guardado'],
  [PU, '      if (est !== "ok") return NO_ESTE(est);\n', '', 'no mira el aparato antes de abrir'],
  [PS, 'if (est === "revocado") return no(', 'if (est === "nunca") return no(', 'lo guardado sin señal sube'],
  [PS, 'if (est === "espera") return no(', 'if (est === "nunca") return no(', 'lo guardado sin señal sube'],
  [HK, 'soloLista ? L.soloCola(sesion) : L.borrarSesion(sesion)', 'soloLista ? Promise.resolve() : L.borrarSesion(sesion)', 'no borra lo guardado al quedar fuera'],
  [PA, 'await dispositivo(true));', 'await dispositivo(false));', 'sin saber en qué teléfono'],
  [A, 'null, await dispositivo(true));', 'null, await dispositivo(false));', 'sin saber en qué teléfono'],
  [PA, 'export async function puertaPedirPermiso', 'const _x = `insert into door_sessions (id)`;\nexport async function puertaPedirPermiso', 'solo con abrirPuerta'],
  [PA, 'export async function puertaPedirPermiso', "const _x = `update door_device_requests set status = 'allowed'`;\nexport async function puertaPedirPermiso", 'solo cambian en lib/puerta-aparatos.ts'],
  [AP, 'where id = $1 and owner_user_id = $2::uuid`, [id, u.id])).rowCount) return no("Solo el dueño', 'where id = $1`, [id])).rowCount) return no("Solo el dueño', MAL_LLAVE],
  [AP, 'if (e !== "espera") return e === "ok"', 'if (e === "ok") return e === "ok"', MAL_LLAVE],
  [AP, '    if (v !== "ok") return { ok: false as const, msg: v === "llave_nueva"', '    if (v === "no") return { ok: false as const, msg: v === "llave_nueva"', MAL_LLAVE],
  [AP, "select min(r.since) - interval '24 hours' from", 'select now() from', 'de antes de abrir la puerta'],
  [LL, 'if (proposito === "door_device" && !(antesDe', 'if (false && !(antesDe', 'guardada después de perder el teléfono'],
  [AP, 'select ${TIENE_PUERTA} as si', 'select true as si', MAL_PIDE],
  [AP, '    if (e === "revocado") return NO_ESTE(e);\n', '', MAL_PIDE],
  [AP, 'if (p.n >= 5) return no(', 'if (p.n >= 5e9) return no(', MAL_PIDE],
  [AP, 'if (!s.puede("evt", "aprobar")) return no(', 'if (!s.puede("evt", "ver")) return no(', MAL_ADM],
  [AP, 'if (m.length < 10) return no(', 'if (m.length < 0) return no(', MAL_ADM],
  [AP, 'if (await esSuNegocio(c, s.id, x.negocio)) return', 'if (false) return', MAL_ADM],
  [AP, 'if (await esSuPersona(c, s.id, x.uid)) return', 'if (false) return', MAL_ADM],
  [AP, 'if (d.ok) await auditar(c, {', 'if (!d.ok) await auditar(c, {', MAL_ADM],
  [AP, "and que = $3 and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))", 'and que = $3', MAL_ADM],
  [AD, /(export async function puertaTelefono\([\s\S]*?)requerir\("evt", "aprobar"\)/, '$1requerir("evt", "ver")', 'del Super Admin no pide permiso'],
  [PU, "      if (neg) await c.query(`select pg_advisory_xact_lock(hashtextextended('puerta-aparatos:' || $1, 0))`, [neg]);\n", '', 'abrir y revocar a la vez'],
  [HK, 'if (r.j.ajena) await L.soloCola(x.s); else if (r.j.cerrada) await L.borrarSesion(x.s);', '', 'las otras puertas guardadas'],
  ['apps/web/app/(puerta)/puerta/Puerta.tsx', 'await revisarGuardadas();', '', 'las otras puertas guardadas'],
  ...['evtPuertaHistorial', 'evtPuertaExportar', 'evtMesaLlegada', 'evtMesaEntregar'].map((n) => ['apps/web/app/panel/acciones-puerta-flujo.ts', new RegExp(`(export async function ${n}\\((?:(?!export async function )[\\s\\S])*?)  if \\(fuera\\) return bi\\(fuera\\.msg\\);\\n`), '$1', 'lee o marca la puerta']),
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', 'const puerta0 = det6 && !fuera ?', 'const puerta0 = det6 ?', 'enseña la puerta o la lista'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', 'quien: fuera ? [] : quien', 'quien', 'enseña la puerta o la lista'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', '.porterosDe(d.id).then((L) => (fuera ? [] : L))', '.porterosDe(d.id)', 'enseña la puerta o la lista'],
  ['apps/web/app/panel/acciones-eventos.ts', '  if (fuera) return { ok: false, mensaje: fuera.msg };\n', '', 'se dan entradas'],
  ['apps/web/app/panel/acciones-eventos.ts', 'if (!a || (await desdeFuera(a.negocio.id, a.yo.id))) return [];', 'if (!a) return [];', 'se leen los boletos'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', 'const fuera = !equipo && (await (await import("@/lib/puerta-aparatos")).desdeFuera(d.id, acc.yo.id));', 'const fuera = null as { msg: { es: string; en: string } } | null;', 'desde qué aparato se abre'],
  [A, 'export async function evtPuertaAbrir(', 'export async function evtPuertaNueva(negocio: string): Promise<Res> {\n  const a = await entrar(negocio);\n  return a ? { ok: true } : SIN_ACCESO;\n}\nexport async function evtPuertaAbrir(', 'evtPuertaNueva'],
  ['apps/web/app/api/puerta/vivo/route.ts', '?.si === true && (await estadoAparato(a.negocio.id, u.id, ap)) === "ok";', '?.si === true;', 'el Monitor en vivo'],
  ['apps/web/app/panel/acciones-equipo.ts', 'if (f) throw new NoToca(f.msg); }', '}', 'el equipo no mira'],
  ['apps/web/app/panel/acciones-equipo.ts', '    if (aceptar) await desdeDentro(c, a);\n', '', 'por el equipo'],
  ['apps/web/app/panel/acciones-equipo.ts', '    if (partes.some((x) => !m.partes.includes(x))) await desdeDentro(c, a);\n', '', 'por el equipo'],
  ...['equipoInvitar', 'equipoReenviar', 'equipoEnlace'].map((n) => ['apps/web/app/panel/acciones-equipo.ts', new RegExp(`(export async function ${n}\\((?:(?!export async function )[\\s\\S])*?) +await desdeDentro\\(c, a\\);\\n`), '$1', 'por el equipo']),
  [AP, 'return e === "ok" ? null : NO_ESTE(e);', 'return e !== "revocado" ? null : NO_ESTE(e);', 'desde qué aparato'],
  ...['evtPorteroInvitar', 'evtPorteroReenviar', 'evtPorteroAsignar', 'evtPorteroDevolver', 'evtPuertaRevocar', 'evtTelefonoDecidir', 'evtTelefonoReabrir', 'evtPuertaReglas', 'evtIncidenciaCerrar'].map((n) => [A, new RegExp(`(export async function ${n}\\((?:(?!export async function )[\\s\\S])*?)    if \\(fuera\\) return fuera;\\n`), '$1', FUERA]),
  [A, 'if (r.ok) await auditar(c, a, "puerta.telefono_reabrir"', 'if (!r) await auditar(c, a, "puerta.telefono_reabrir"', 'no queda en la auditoría'],
];
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: RZ, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stdout) + String(e.stderr); } };
let bien = 0;
const base = correr(); if (base) { console.log('  ✗ el guardián ya estaba rojo antes de empezar\n' + base.slice(0, 600)); process.exit(1); }
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(RZ, f), orig = fs.readFileSync(ruta, 'utf8'), roto = orig.replace(a, typeof a === 'string' ? () => b : b);
  if (roto === orig) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${String(a).slice(0, 80)}`); continue; }
  fs.writeFileSync(ruta, roto);
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const linea = r.split('\n').find((x) => x.includes(`[${G}]`) && x.includes(msg));
  if (linea) { bien++; console.log(`  ✓ ${path.basename(f)}: ${String(a).trim().slice(0, 60).replace(/\n/g, ' ')} → ${msg}`); } else console.log(`  ✗ ${path.basename(f)}: ${String(a).slice(0, 80)} → no lo dijo con «${msg}»\n${r.slice(0, 400)}`);
}
const limpio = require('../lib/alreves-fin.cjs')(RZ, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
