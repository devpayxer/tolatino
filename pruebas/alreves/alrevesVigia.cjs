// Prueba al revés de vigiaPorOidc (14 dic · Seguridad · S-13 y S-12). Cada caso quita o afloja una protección (el filtro de origen de nginx y su mapa
// sobre el par real, el mapa que existe siempre y avisa, los puertos de docker en 127.0.0.1; los flujos que piden al sandbox rutas cerradas sin la
// vigía o sin su token; la audiencia, el repo, la rama, el evento, el flujo y el jti de un uso de la vigía; sus rutas) y el guardián tiene que fallar
// con SU mensaje; después se restaura y los guardianes quedan limpios. La verificación de verdad: pruebas/infra/vigia-oidc.test.sh.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'vigiaPorOidc';
const NG = 'infra/pruebas/nginx-pruebas.conf', DE = 'infra/pruebas/deploy.sh', DC = 'infra/pruebas/docker-compose.yml', PUB = 'infra/pruebas/access-publicas.json';
const O = 'apps/web/lib/tiendas/oidc.ts', T = 'apps/web/lib/tiendas/tuberia.ts', MG = 'packages/db/migrations/0465_vigia_oidc.sql';
const WE = '.github/workflows/estado-sandbox.yml', WA = '.github/workflows/ayuda-ediciones.yml';
const LV = 'apps/web/lib/vigia.ts', FW = '.github/workflows/sandbox-firewall.yml';
const RE = 'apps/web/app/api/vigia/estado/route.ts', RA = 'apps/web/app/api/vigia/ayuda/route.ts';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const S13 = 'Seguridad · S-13', S12 = 'Seguridad · S-12';
const casos = [
  // S-13 · el filtro de origen
  [NG, '    if ($tolatino_desde_cf = 0) { return 444; }\n', '', S13],
  [NG, '    if ($tolatino_desde_cf = 0) { return 444; }\n', '    if ($tolatino_desde_cf = 2) { return 444; }\n', S13],
  [DE, "printf 'geo $realip_remote_addr $tolatino_desde_cf {\\n    default 0;", "printf 'geo $remote_addr $tolatino_desde_cf {\\n    default 0;", S13],
  [DE, '    default 0;\\n    127.0.0.1/32 1;', '    default 1;\\n    127.0.0.1/32 1;', S13],
  [DE, 'filtro_origen || aviso "Seguridad · S-13: no se pudo preparar el filtro de origen"\n', '', S13],
  [DE, 'aviso "Seguridad · S-13: el filtro de origen quedó ABIERTO (ver /estado/filtro-origen.txt)"', 'true', S13],
  [DC, '      - "127.0.0.1:3000:3000"', '      - "3000:3000"', S13],
  // S-12 · los flujos y la lista de rutas públicas
  [WA, 'https://pruebas.tolatino.com/api/vigia/ayuda', 'https://pruebas.tolatino.com/api/ayuda/ediciones', S12],
  [WA, '&audience=tolatino-vigia"', '&audience=tolatino-tiendas"', S12],
  [WE, 'curl -s -o /dev/null -m 30 -w "$p %{http_code}', 'curl -s -L -o /dev/null -m 30 -w "$p %{http_code}', S12],
  [WE, 'curl -s -o /dev/null -m 30 -w "/api/salud %{http_code} %{time_total}s\\n" https://pruebas.tolatino.com/api/salud', 'curl -s -m 30 https://pruebas.tolatino.com/estado/diag.txt', S12],
  [PUB, '"/.well-known/*",\n    "/api/vigia/*"', '"/.well-known/*"', S12],
  // S-12 · la vigía
  [O, 'export const AUDIENCIA_VIGIA = "tolatino-vigia";', 'export const AUDIENCIA_VIGIA = "tolatino-tiendas";', S12],
  [O, 'if (c.aud !== AUDIENCIA_VIGIA && !(Array.isArray', 'if (c.aud !== AUDIENCIA && !(Array.isArray', S12],
  [O, '  if (c.repository !== REPO.nombre || String(c.repository_id) !== REPO.id) return { ok: false, motivo: "repo", c };\n  if (c.repository_owner !== REPO.dueno || String(c.repository_owner_id) !== REPO.duenoId) return { ok: false, motivo: "dueno", c };\n  if (c.environment)',
    '  if (c.repository_owner !== REPO.dueno || String(c.repository_owner_id) !== REPO.duenoId) return { ok: false, motivo: "dueno", c };\n  if (c.environment)', S12],
  [O, 'if (c.ref_type !== "branch" || !esperado.ramas.includes(c.ref)) return { ok: false, motivo: "rama", c };\n  if (c.sub', 'if (c.ref_type !== "branch") return { ok: false, motivo: "rama", c };\n  if (c.sub', S12],
  [O, 'export const EVENTOS_VIGIA = ["schedule", "workflow_dispatch"] as const;', 'export const EVENTOS_VIGIA = ["schedule", "workflow_dispatch", "pull_request"] as const;', S12],
  [O, '  if (!flujo) return { ok: false, motivo: "flujo", c };\n', '', S12],
  [O, 'if (typeof c.jti !== "string" || !/^[A-Za-z0-9._:-]{8,200}$/.test(c.jti) || !/^[a-f0-9]{40}$/.test(String(c.sha)) || !/^[0-9]{1,20}$/.test(String(c.run_id))) return { ok: false, motivo: "jti", c };\n  return { ok: true, c, flujo };',
    'if (!/^[a-f0-9]{40}$/.test(String(c.sha)) || !/^[0-9]{1,20}$/.test(String(c.run_id))) return { ok: false, motivo: "jti", c };\n  return { ok: true, c, flujo };', S12],
  [T, '(PROD ? [] : ["refs/heads/main", "refs/heads/pruebas"])', '(PROD ? [] : ["refs/heads/main", "refs/heads/pruebas", "refs/heads/parche"])', S12],
  [T, '  if (!nuevo) return no("jti_repetido", c);\n  await anotar(true, "ok", "vigia"', '  await anotar(true, "ok", "vigia"', S12],
  [T, "'vigia') on conflict (jti) do nothing returning jti", "'vigia') on conflict (jti) do update set exp = excluded.exp returning jti", S12],
  [T, '    return { ok: false, status: motivo === "limite" ? 429 : 401, motivo };', '    return { ok: false, status: 200, motivo };', S12],
  [MG, "'archivo', 'vigia'));\nalter table ci_oidc_log", "'archivo', 'vigia', 'otro'));\nalter table ci_oidc_log", S12],
  [RE, '  const a = await autenticarVigia(req, ["estado-sandbox"], "estado");\n  if (!a.ok) return new NextResponse(null, { status: a.status, headers: NO_CACHE });\n', '', S12],
  [RA, 'export const dynamic = "force-dynamic";', '', S12],
  // S-12 · lo que lee la vigía (lib/vigia.ts) y los topes
  [LV, 'filtro: "filtro-origen.txt" } as const;', 'filtro: "filtro-origen.txt", llave: "llave.txt" } as const;', S12],
  [LV, 'redirect: "manual", cache', 'redirect: "follow", cache', S12],
  [LV, '  if (u.origin !== BASE) return null;\n', '', S12],
  [LV, 'if ((ruta.startsWith("/api/") || ruta === "/api") && ruta !== "/api/salud") return null;', 'if (ruta === "/api") return null;', S12],
  [LV, 'ruta.startsWith("/medios/") || ', '', S12],
  [LV, 'ruta.startsWith("/_next/") || ruta === "/_next" || ', '', S12],
  [LV, '  if (/https?:|%3a|\\/\\/|%2f%2f/i.test(u.search)) return null;\n', '', S12],
  [T, "where not ok and para = 'vigia' and at", 'where not ok and at', S12],
  [T, "where not ok and para <> 'vigia' and at", 'where not ok and at', S12],
  // S-12 · el log público solo lleva el resumen
  [WE, `print(f"{k}: {'ok' if d.get(k) else 'vacío'}")`, `print(f"{k}: {d.get(k) or 'vacío'}")`, S12],
  [WE, '          print("== Secciones")\n', '          print("== Secciones"); print(d.get("diag"))\n', S12],
  // S-13 · la vuelta atrás del firewall
  [FW, 'if [ -n "$id" ] && hapi POST "/firewalls/$id/actions/remove_from_resources" "$(printf', 'if false && hapi POST "/firewalls/$id/actions/remove_from_resources" "$(printf', S13],
  [FW, 'corre este flujo con QUITAR"; fi\n          exit 1\n', 'corre este flujo con QUITAR"; fi\n          exit 0\n', S13],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
// Cada caso es único y cada texto que se cambia está UNA vez en su archivo (si no, el caso no sabe qué rompe).
{ const vistos = new Set(); for (const [f, a, b] of casos) { const k = `${f}|${a}|${b}`; if (vistos.has(k)) { total++; console.log(`  ✗ caso repetido en ${f}: ${a.slice(0, 70)}`); } vistos.add(k); } }
for (const [f, a] of casos) { const t = fs.readFileSync(path.join(R, f), 'utf8'); if (t.split(a).length !== 2) { total++; console.log(`  ✗ el texto a cambiar no está exactamente una vez en ${f}: ${a.slice(0, 70)}`); } }
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(f)}: «${a.trim().split('\n')[0].slice(0, 60)}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
