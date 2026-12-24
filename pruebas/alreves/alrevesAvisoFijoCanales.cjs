// Prueba al revés de avisoFijoCanales (24 dic, 1230): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/aviso-fijo-canales.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'avisoFijoCanales', K = 'apps/web/lib/compa/canales.ts', A = 'apps/web/app/admin/acciones-notif.ts', M = 'packages/db/migrations/1230_aviso_fijo_911_988.sql';
const LINEA = '  if (negocio && (await frenoMensajes(negocio))) return { result: await avisoFijo(e, n, tel) };\n', CR = '  const crisis = esCrisisCompa(texto);\n';
// [archivo, [[texto (una vez), defecto]…], mensaje que tiene que salir]
const casos = [
  [K, [[LINEA, '']], 'no pasa por el aviso fijo'],
  [K, [[LINEA, ''], [CR, CR + LINEA]], 'el aviso fijo va antes de esCrisisCompa('],
  [K, [['  if (await enBaja()) return { result: "en_baja" };', '  if (false) return { result: "en_baja" };']], 'el STOP se mira antes'],
  [K, [["(select body from notif_templates where key = 'canal_aviso_fijo') as t,", "(select body from notif_templates where key = 'canal_aviso_fijo') as t, (select i.body from compa_inbound i where i.id = $3::bigint) as dijo,"]], 'lee lo que escribió la persona'],
  [K, [['kind: "aviso", texto: r.lang ?', 'kind: "aviso", lang: idiomaDe(""), texto: r.lang ?']], 'lee lo que escribió la persona'],
  [K, [["select b.status = 'active'\n", 'select true\n']], 'un negocio que no está activo'],
  [K, [['(s.business_id is null or s.business_id = $2)', 's.business_id = $2']], 'a quien pidió no recibir mensajes'],
  [K, [["o.kind = 'aviso' and o.status in ('pendiente', 'simulado', 'enviado', 'entregado') and o.created_at >= ini.at", 'false']], 'se repite en la misma racha'],
  [K, [["v.estado in ('recibido', 'procesando') and v.received_at", "v.estado in ('recibido') and v.received_at"]], 'a la vez salen dos'],
  [K, [[" and v.received_at > now() - interval '10 minutes'", '']], 'uno atascado deja a la persona sin el aviso'],
  [K, [["and not exists (select 1 from compa_canal_consent s", "and exists (select 1 from compa_canal_consent s"]], 'a quien pidió no recibir mensajes'],
  [K, [['    if (negocio && (await frenoMensajes(negocio))) await avisoFijo(e, n, tel);', '']], '«ayuda» de primero'],
  [K, [['antes < received_at - make_interval(days => $4::int)', 'false']], 'no vuelve a salir'],
  [K, [['if (!r?.toca || !r.t) return "auto_nada";', 'if (!r?.t) return "auto_nada";']], 'sale aunque no toque'],
  [K, [['"alta", "soporte", "aviso"];', '"alta", "soporte"];']], 'lleva la marca de El Compa'],
  [K, [['`${r.t.es} ${r.t.en}`, respuestaDe', '`${n.business_id}: ${r.t.es} ${r.t.en}`, respuestaDe']], 'sin nombrar al negocio'],
  [K, [['    if (b && numeroRealDeNegocio(prov)) return', '    if (false) return']], 'se conecta un número real de un negocio'],
  [K, [['(ENTORNO === "produccion" || hayLlaves(prov))', 'hayLlaves(prov)']], 'se conecta un número real de un negocio'],
  [A, [['String(key) === "canal_aviso_fijo" && !(/\\b911\\b/.test(t) && /\\b988\\b/.test(t))', 'String(key) === "canal_aviso_fijo" && !/\\b911\\b/.test(t)']], 'se puede guardar sin el 911 o el 988'],
  [M, [["and body->>'en' ~ '\\m988\\M'", '']], 'la base deja el aviso fijo sin el 988 (en)'],
];
const guardian = () => { try { return execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }).toString(); } catch (e) { return `${e.stdout}${e.stderr}`; } };
let bien = 0;
for (const [f, cambios, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); let t = orig, falta = false;
  for (const [de, a] of cambios) { if (t.split(de).length !== 2) falta = true; t = t.replace(de, () => a); }
  if (falta) { console.log(`  ✗ ${msg} → el texto del caso no está una vez en ${f}`); continue; }
  let g = ''; try { fs.writeFileSync(ruta, t); g = guardian(); } finally { fs.writeFileSync(ruta, orig); }
  const si = g.includes(`[${G}]`) && g.includes(msg); if (si) bien++;
  console.log(`  ${si ? '✓' : '✗'} ${msg}${si ? '' : ' → el guardián no falló'}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
