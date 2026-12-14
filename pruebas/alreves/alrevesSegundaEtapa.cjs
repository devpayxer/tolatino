// Prueba al revés del bloque 9dd-5 (11 dic; decisión BN; plan doordash-drive.md §7): el guardián segundaEtapaApagada. La segunda etapa del reparto (repartidor
// independiente de To'Latino, Envíos y Mandao, con la llamada oculta, el chat del cliente y «Cobrar ahora») queda APAGADA con la etapa 1. Se inyecta cada defecto,
// el guardián debe fallar con SU mensaje ([segundaEtapaApagada]) y se restaura. Tres familias: (1) una entrada de la segunda etapa que no pregunta la etapa (una
// acción de Mandao, del link, del panel de Envíos, del alta del independiente, de «Cobrar ahora», de la llamada o el chat, una ruta de subida, una página, cambiarFlag),
// o una acción NUEVA en esos archivos sin la pregunta; (2) la base: flag_en_ciudad / flag_para sin el candado, el trigger quitado, la lista de los seis cambiada;
// (3) una migración o semilla que enciende uno de los seis o pone otra etapa, y código del producto que escribe reparto_etapa. Más un control: el árbol de hoy está verde.
// Uso: node pruebas/alreves/alrevesSegundaEtapa.cjs   (sin base: solo textos)
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'segundaEtapaApagada';
const A = "apps/web/";
const PIDE = '  if (!(await segundaEtapaAbierta())) return null;\n';
const casos = [
  // ── (1) Las entradas ──
  [A + 'app/(app)/mandao/acciones.ts', PIDE, '', 'Mandao: quien() sin preguntar la etapa'],
  [A + 'app/(app)/mandao/acciones.ts', 'export async function mCotizar(e: Entrada): Promise<Cot> {\n  const u = await quien();', 'export async function mCotizar(e: Entrada): Promise<Cot> {\n  const u = await yo();', 'Mandao: mCotizar sin pasar por quien()'],
  [A + 'app/panel/acciones-envios.ts', '  if (!(await segundaEtapaAbierta())) return null; // 9dd-5', '  // 9dd-5', 'panel de Envíos: entrar() sin preguntar la etapa'],
  [A + 'app/panel/acciones-envios.ts', '|| !(await segundaEtapaAbierta())) return SIN_ACCESO; // 9dd-5', ') return SIN_ACCESO; // 9dd-5', 'panel de Envíos: «Si no hay repartidor» sin preguntar la etapa'],
  [A + 'app/envio/[token]/acciones.ts', '  if (!(await segundaEtapaAbierta())) return FIN; // 9dd-5 · segunda etapa\n  const disp = await dispositivo(false);\n  if (!disp || !TOKEN.test(String(token ?? "")) || !/^\\d{1,18}$/', '  const disp = await dispositivo(false);\n  if (!disp || !TOKEN.test(String(token ?? "")) || !/^\\d{1,18}$/', 'link de Envíos: lkLlamar sin preguntar la etapa'],
  [A + 'app/envio/[token]/page.tsx', '  if (!(await segundaEtapaAbierta())) return <EnvioLink', '  if (false) return <EnvioLink', 'link de Envíos: la página sin preguntar la etapa'],
  [A + 'app/(app)/mandao/page.tsx', '  if (!(await segundaEtapaAbierta())) {', '  if (false) {', '/mandao: la página sin preguntar la etapa'],
  [A + 'app/_llamada/acciones.ts', '  if (!(await segundaEtapaAbierta())) return { ok: false, msg: ETAPA1_MSG }; // 9dd-5 · la llamada oculta y el chat del cliente son de la segunda etapa\n  const u = await yo();\n  if (!u) return { ok: false, msg: { es: "Entra para escribir.", en: "Sign in to write." } };\n  return (await import("@/lib/chat-cliente")).escribirAlRepartidor', '  const u = await yo();\n  if (!u) return { ok: false, msg: { es: "Entra para escribir.", en: "Sign in to write." } };\n  return (await import("@/lib/chat-cliente")).escribirAlRepartidor', 'chat del cliente: chatEscribir sin preguntar la etapa'],
  [A + 'app/api/llamada/route.ts', '  if (!(await segundaEtapaAbierta())) return err(403', '  if (false) return err(403', 'llamada oculta: POST sin preguntar la etapa'],
  [A + 'app/api/mandao/foto/route.ts', '  if (!(await segundaEtapaAbierta())) return no(); // 9dd-5 · segunda etapa\n', '', 'Mandao: la foto (GET) sin preguntar la etapa'],
  [A + 'app/api/repartidor/documento/route.ts', '  if (!(await segundaEtapaAbierta())) return err(403', '  if (false) return err(403', 'alta del independiente: subir un documento sin preguntar la etapa'],
  [A + 'app/repartidor/acciones.ts', '  if (!u) return NO as Mal;\n  if (!(await segundaEtapaAbierta())) return ETAPA1;\n  if (await soloFijo(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · el fijo sin alta de independiente no tiene cobros ni movimientos de To\'Latino\n  const r = await cobrarAhora(', '  if (!u) return NO as Mal;\n  if (await soloFijo(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · el fijo sin alta de independiente no tiene cobros ni movimientos de To\'Latino\n  const r = await cobrarAhora(', '«Cobrar ahora» sin preguntar la etapa'],
  [A + 'app/repartidor/acciones.ts', '  if (!(await segundaEtapaAbierta())) return ETAPA1;\n  const { ubicacion } = await import("@/lib/ubicacion");', '  const { ubicacion } = await import("@/lib/ubicacion");', 'alta del independiente: repAltaVehiculo sin preguntar la etapa'],
  [A + 'lib/sistema/flags.ts', '  if (c.enabled && esClaveSegundaEtapa(key) && !(await segundaEtapaAbierta())) return mal(ETAPA1_MSG.es, ETAPA1_MSG.en);\n', '', 'Super Admin: cambiarFlag enciende uno de los seis con la etapa 1'],
  [A + 'lib/reparto-etapa.ts', '"reparto.chat_cliente", ', '', 'lista de los seis en el servidor sin el chat del cliente'],
  [A + 'app/repartidor/acciones.ts', '  if (!(await segundaEtapaAbierta())) return ETAPA1; // 9dd-5 · las cuentas Stripe Connect', '  // 9dd-5 · las cuentas Stripe Connect', 'cuentas de pago del independiente (repCuentaPagos) sin preguntar la etapa'],
  [A + 'app/admin/acciones-reparto.ts', '  if (!(await segundaEtapaAbierta())) return no(es ? ETAPA1_MSG.es : ETAPA1_MSG.en); // 9dd-5', '  // 9dd-5', 'ajuste del libro del independiente (repAjuste) sin preguntar la etapa'],
  [A + 'lib/reparto-etapa.ts', ', "repartidor.dinero"]', ']', 'lista de la segunda etapa en el servidor sin repartidor.dinero'],
  ['infra/pruebas/semilla/0067_reparto_etapa.sql', "  where exists (select 1 from platform_config where key = 'entorno' and value = '\"pruebas\"'::jsonb)\n", '', 'la semilla abre la etapa 2 en cualquier base, no solo en la de pruebas'],
  [A + 'lib/reparto-etapa.ts', 'return (await etapaReparto()) >= 2;', 'return true;', 'segundaEtapaAbierta siempre abierta'],
];
// Una acción NUEVA en un archivo de la segunda etapa que nadie hizo preguntar; una ruta nueva; y migraciones, semillas y código nuevos.
const agregar = [
  [A + 'app/(app)/mandao/acciones.ts', '\nexport async function mZz(): Promise<number> {\n  return 1;\n}\n', 'Mandao: una acción nueva sin la pregunta'],
  [A + 'app/panel/acciones-envios.ts', '\nexport async function envZz(): Promise<number> {\n  return 1;\n}\n', 'panel de Envíos: una acción nueva sin la pregunta'],
  [A + 'app/envio/[token]/acciones.ts', '\nexport async function lkZz(): Promise<number> {\n  return 1;\n}\n', 'link de Envíos: una acción nueva sin la pregunta'],
  [A + 'app/_llamada/acciones.ts', '\nexport async function chatZz(): Promise<number> {\n  return 1;\n}\n', 'llamada y chat: una acción nueva sin la pregunta'],
];
const crear = [
  ['packages/db/migrations/9999_zz_enciende.sql', "begin;\nupdate feature_flags set enabled = true, scope = 'all' where key = 'reparto.mandao';\ncommit;\n", 'migración que enciende Mandao'],
  ['packages/db/migrations/9999_zz_enciende2.sql', "begin;\ninsert into feature_flags (key, enabled) values ('reparto.independientes', true) on conflict (key) do nothing;\ncommit;\n", 'migración que inserta los independientes encendidos'],
  ['infra/pruebas/semilla/9999_zz_enciende.sql', "begin;\nupdate feature_flags set enabled = true where key in ('reparto.envios', 'repartidor.cobrar_ahora');\ncommit;\n", 'semilla que enciende Envíos y «Cobrar ahora»'],
  ['packages/db/migrations/9999_zz_etapa.sql', "begin;\nupdate platform_config set value = '2'::jsonb where key = 'reparto_etapa';\ncommit;\n", 'migración que pone la etapa 2 sin la decisión'],
  ['packages/db/migrations/9999_zz_flag.sql', "begin;\ncreate or replace function flag_en_ciudad(k text, ciudad text) returns boolean language sql stable as $$\n  select coalesce((select f.enabled and case f.scope when 'all' then true when 'city' then ciudad = any (f.cities) else false end from feature_flags f where f.key = k), false)\n$$;\ncommit;\n", 'migración que vuelve flag_en_ciudad sin el candado de etapa'],
  ['packages/db/migrations/9999_zz_flagpara.sql', "begin;\ncreate or replace function flag_para(k text, u uuid) returns boolean language sql stable as $$\n  select coalesce((select f.enabled from feature_flags f where f.key = k), false)\n$$;\ncommit;\n", 'migración que vuelve flag_para sin el candado de etapa'],
  ['packages/db/migrations/9999_zz_trigger.sql', "begin;\ndrop trigger if exists feature_flags_segunda_etapa on feature_flags;\ncommit;\n", 'migración que quita el trigger que no deja encenderlos'],
  ['packages/db/migrations/9999_zz_lista.sql', "begin;\ncreate or replace function reparto_segunda_etapa_clave(k text) returns boolean language sql immutable as $$\n  select k = any (array['reparto.independientes', 'reparto.envios', 'reparto.mandao'])\n$$;\ncommit;\n", 'migración que saca tres de la lista de la segunda etapa'],
  ['packages/db/migrations/9999_zz_dinero.sql', "begin;\ncreate or replace function reparto_segunda_etapa_clave(k text) returns boolean language sql immutable as $$\n  select k = any (array['reparto.independientes', 'reparto.envios', 'reparto.mandao', 'reparto.llamada_oculta', 'reparto.chat_cliente', 'repartidor.cobrar_ahora'])\n$$;\ncommit;\n", 'migración que saca repartidor.dinero de la lista de la segunda etapa'],
  ['packages/db/migrations/9999_zz_candado_config.sql', "begin;\ndrop trigger if exists platform_config_reparto_etapa on platform_config;\ncommit;\n", 'migración que quita el candado de platform_config.reparto_etapa'],
  ['packages/db/migrations/9999_zz_apaga.sql', "begin;\nalter table feature_flags disable trigger feature_flags_segunda_etapa;\ncommit;\n", 'migración que apaga el trigger'],
  ['apps/web/lib/zzEtapa.ts', 'import "server-only";\nimport { db } from "./db";\nexport const abrir = () => db().query(`update platform_config set value = \'2\'::jsonb where key = \'reparto_etapa\'`);\n', 'código del producto que escribe reparto_etapa'],
  ['scripts/zz-etapa.sh', "#!/bin/bash\npsql -c \"insert into platform_config (key, value) values ('reparto_etapa', '2') on conflict (key) do update set value = excluded.value\"\n", 'un script que escribe reparto_etapa'],
];
let bien = 0, total = 0;
const correr = (g = G) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
// Antes de inyectar nada, el árbol tiene que estar limpio para este guardián (si no, todo «caería» por otra cosa).
total++; { const [f] = correr(); if (!f) { bien++; console.log(`  ✓ ${G} en verde sobre el árbol de hoy`); } else console.log(`  ✗ ${G} ya falla sin defecto inyectado: los casos de abajo no dicen nada`); }
for (const [f, a, b, que] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  informe(que, r);
}
for (const [f, c, que] of agregar) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  fs.writeFileSync(ruta, orig + c);
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  informe(que, r);
}
for (const [f, c, que] of crear) {
  const ruta = path.join(R, f);
  fs.writeFileSync(ruta, c);
  let r; try { r = correr(); } finally { fs.unlinkSync(ruta); }
  informe(que, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
