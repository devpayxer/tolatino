// Prueba al revés de velorioSeBorra (Ig-7, 23 dic; guardianes/fragmentos/velorio-se-borra.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/fe-velorio.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'velorioSeBorra';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  ["apps/web/lib/velorio.ts", "rev_llave = null, purged_at = now() where", "rev_llave = null where", "su fila queda purgada"],
  ["apps/web/lib/avisos.ts", "const VISIBLE_AVISO = `n.title <> '' and (", "const VISIBLE_AVISO = `(", "no se ve ni se cuenta en la campana"],
  ["apps/web/lib/almacen-huerfanas.ts", "if (suyas.some((r) => r.purgada)) return { d: \"sacar\", motivo: \"purgada\" };\n", "", "no saldría"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "else ult end + 30;", "else ult end + 90;", "la última fecha + 30"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "if old.status = 'closed' then raise exception", "if false then raise exception", "cerrado es final"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "  if w.closes_on > hoy then return false; end if;\n", "", "vuelve a mirar la fecha"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "  delete from wake_services s where s.notice_id = p_id;\n", "", "los lugares"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "  delete from wake_saves s where s.notice_id = p_id;\n", "", "se borra los guardados"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "first_name = null, last_name = null, photo_id = null, photo_ok_id", "photo_id = null, photo_ok_id", "el nombre y la foto"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "  if w.published_at is not null then\n    insert into wake_consents_kept", "  if true then\n    insert into wake_consents_kept", "de un borrador, nada"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "k.closed_on < (now() - make_interval(months => cfg_int('velorio_permiso_meses')))::date", "false", "vence con su plazo de Configuración"],
  ["packages/db/migrations/1031_iglesias_velorio_cola.sql", "\"es\":\"Valor provisional. ", "\"es\":\"", "se dice provisional"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "where id = old.photo_id and owner_kind = 'wake'", "where false and owner_kind = 'wake'", "queda para salir del almacén"],
  ["apps/web/lib/velorio.ts", "      if (llave) await borrarConVariantes(llave, m.w, m.var_widths);", "      if (llave) await borrarConVariantes(llave);", "sale con sus variantes"],
  ["apps/web/lib/velorio.ts", "  await B.uno(\"olvidar\", () => qAcceso(S, `select velorio_olvidar()`));\n", "", "olvida el permiso"],
  ["apps/web/lib/velorio.ts", "=== false) await devolver(); else n++;", "=== false) n--; else n++;", "se devuelve la marca"],
  ["apps/web/lib/barrido.ts", "        [\"velorios\", async () => (await import(\"./velorio\")).barrerVelorios()],\n", "", "el barrido corre"],
  ["packages/db/rls.json", "\"wake_removals\": { \"clase\": \"documentos\", \"politica\": \"sistema\"", "\"wake_removals\": { \"clase\": \"documentos\", \"politica\": \"negocio\"", "los ve solo el equipo"],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
