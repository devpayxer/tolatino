// Prueba al revés de llaveDeSubidaUnaVez (apps listas para tiendas, pieza A): cada caso quita una comprobación y el guardián tiene que fallar; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'llaveDeSubidaUnaVez';
const RT = 'apps/web/app/api/tiendas/llave/route.ts', S = 'apps/web/lib/tiendas/llave-subida.ts', A = 'apps/web/lib/tiendas/almacen.ts', L = 'apps/web/lib/tiendas/llavero.ts';
const { archivoUltimaFn, archivoUltimaRestriccion } = require('../lib/ultima-fn.cjs');
const QUIEN = archivoUltimaRestriccion('store_secrets_quien_check'), PARA = archivoUltimaRestriccion('ci_oidc_log_para_check'), CERTS = archivoUltimaFn('store_secrets_retira_certs'), ANTES = archivoUltimaFn('app_signing_certs_antes');
const casos = [
  [RT, '  if (!a.ok) return NextResponse.json({ ok: false, motivo: a.motivo }, { status: a.status, headers: NO_CACHE });\n', ''],
  [RT, 'autenticar(req, "llave")', 'autenticar(req, "llaves")'],
  [S, 'from store_secrets where kind = $1`;', 'from store_secrets where kind = $1 and retired_at is null`;'],
  [S, '      await candadoLlave(cx, TIPO);\n', ''],
  [S, '      if (h !== "ninguna") return h;\n', ''],
  [S, '  if (hay !== "ninguna") return ya(hay);\n', ''],
  [S, '  if (x.version !== version) return mal(409,', '  if (false) return mal(409,'],
  [S, '`almacén: ${a.motivo}`', '`almacén: ${a.motivo} ${clave}`'],
  [L, '    if (!a?.ok) throw new LlaveNoSirve(PORQUE_ALMACEN', '    if (!a) throw new LlaveNoSirve(PORQUE_ALMACEN'],
  [L, '  if (cert) await c.query(`insert into app_signing_certs', '  if (cert && x.actor) await c.query(`insert into app_signing_certs'],
  [L, "values ('system', $1, 'llavero.crear'", "values ('staff', $1, 'llavero.crear'"],
  [A, 'if (llaves.length !== 1 || certs.length !== 1) throw new No("entradas");', 'if (!llaves.length || !certs.length) throw new No("entradas");'],
  [A, '    if (llaves[0]!.alias !== ALIAS_SUBIDA) throw new No("alias");\n', ''],
  [A, 'export const BITS_MIN = 2048;', 'export const BITS_MIN = 1024;'],
  [A, '    if (!cert.checkPrivateKey(privada)) throw new No("certificado");\n', ''],
  [A, '|| !(hasta >= ahora + VIGENCIA_MIN_MS)) throw new No("vigencia");', '|| !(hasta >= ahora)) throw new No("vigencia");'],
  [A, 'createSecureContext({ pfx: b, passphrase: clave });', 'void createSecureContext;'],
  [QUIEN, "(kind = 'android_upload_keystore' and version = 1)", "(kind = 'android_upload_keystore')"],
  [PARA, "add constraint ci_oidc_log_para_check check (para in ('llaves', 'build', 'archivo', 'vigia', 'llave'))", "add constraint ci_oidc_log_para_check check (para in ('llaves', 'build', 'archivo', 'vigia', 'llave', 'otro'))"],
  [CERTS, '  if old.retired_at is null and new.retired_at is not null then\n    update app_signing_certs', '  if false then\n    update app_signing_certs'],
  [ANTES, "  if tg_op = 'DELETE' then raise exception 'app_signing_certs: una huella no se borra (se retira, con motivo)'; end if;\n", ''],
];
let bien = 0;
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), corto = a.trim().split('\n')[0].slice(0, 70);
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto a cambiar no está exactamente una vez en ${f}: ${corto}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; } finally { fs.writeFileSync(ruta, orig); }
  if (l) bien++;
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: «${corto}»)${l ? ' → ' + l.trim().slice(0, 170) : ' → el guardián no falló'}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
