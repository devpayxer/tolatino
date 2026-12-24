// Prueba al revés de derechosDeAutor (24 dic, carril Confianza, pieza 2): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/derechos-autor.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'derechosDeAutor', L = 'apps/web/lib', AD = 'apps/web/app/admin', DM = 'packages/db/migrations';
const DE = `${L}/derechos.ts`, AC = `${AD}/acciones-colas.ts`, M6 = `${DM}/1226_derechos_avisos.sql`, M7 = `${DM}/1227_derechos_retencion.sql`, FA = 'apps/web/app/(app)/dmca/acciones.ts';
// [archivo, texto, defecto, mensaje que tiene que salir]
const casos = [
  [M6, 'alter table dmca_private force row level security;', '', 'no tiene su RLS'],
  [`${DM}/1229_derechos_correo.sql`, "to_email = 'privado@tolatino.invalid' and", '', 'en claro un correo'],
  [`${L}/topes.ts`, '/* Suma uno', 'export const x = "dmca_private";\n/* Suma uno', 'fuera de lib/derechos.ts'],
  [DE, "[k.id, cifrar(d.nombre), cifrar(JSON.stringify(d))]", "[k.id, cifrar(d.nombre), JSON.stringify(d)]", 'entran sin cifrar'],
  [DE, 'idem: x.idem, privado: true }', 'idem: x.idem }', 'no va privado'],
  [FA, 'if (!(await mismoOrigen())) return FUERA;\n  const h', 'const h', 'no exige el mismo origen'],
  [DE, 'if (x.mio >= TOPES_DMCA.correoDia || x.todos >= TOPES_DMCA.dia) return null;', '', 'antes de guardar'],
  [DE, 'if (typeof p?.web === "string" && p.web.trim())', 'if (false)', 'antes de guardar'],
  ['apps/web/app/(app)/dmca/confirmar/page.tsx', 'return <Confirmar', 'await (await import("@/lib/derechos")).confirmarAviso(String(sp.t)); return <Confirmar', 'tiene que ser el botón'],
  [AC, "[huella(`dmca:${yo}`), q.subject_id]", '["", q.subject_id]', 'alguien que es parte'],
  [AC, 'update dmca_items set held = true', 'update dmca_items set detail = detail', 'aceptar no va en orden'],
  [AC, 'if (!s || s.role !== "admin") return no(E2("Esto lo decide solo', 'if (!s) return no(E2("Esto lo decide solo', 'solo de un Admin'],
  [M7, "('items', 'item', $q$new.", "('itemz', 'item', $q$new.", 'items no tiene el disparador'],
  [M7, 'create trigger derechos_no_purgar before update on media', 'create trigger derechos_no_purgar after update on media', 'no frena mostrar, purgar o apelar'],
  [`${AD}/acciones-comunidad.ts`, 'await noVuelve(c, "com_post", id, E2)', 'null', 'pubOcultar vuelve a mostrar'],
  [`${AD}/acciones-negocios.ts`, 'await noVuelve(c, "review", String(resena), E2)', 'null', 'resenaOcultar vuelve a mostrar'],
  [`${L}/apelaciones.ts`, 'await noVuelve(c, a.k, a.tid, E2)', 'null', 'decidirApelacion vuelve a mostrar'],
  [`${L}/fotos-revision-copia.ts`, '(await retenidoPor(c, "media", f.id))', 'false', 'devolverQuitada vuelve a mostrar'],
  [`${L}/ayuda-estafa.ts`, " and derechos_retenido('item', id::text) is null", '', 'reanudarPausa vuelve a mostrar'],
  [`${L}/datos/purgar.ts`, 'and not derechos_retiene_cuenta(u.id)', '', 'la purga borra'],
  [M6, 'mn := least(14, greatest(10, cfg_int', 'mn := least(14, greatest(1, cfg_int', 'no cuida los plazos'],
  [`${L}/barrido.ts`, '["derechos", async', '["derechosX", async', 'nadie corre los plazos'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${f}: no encontré «${a.slice(0, 60)}»`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg} · ${a.trim().slice(0, 50)}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
