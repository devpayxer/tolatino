// Prueba al revés de fusionLlevaLoPagado (23 dic, ADM-17 y ADM-18; guardianes/fragmentos/fusion-lleva-lo-pagado.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/fusion-boletos.cjs.
const ENT = require('../lib/entorno.cjs');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'fusionLlevaLoPagado', F = 'apps/web/lib/datos/fusionar.ts', GU = 'guardianes/fragmentos/fusion-lleva-lo-pagado.mjs';
const SOLO = (c) => ` and (to_jsonb(new) - '${c}') = (to_jsonb(old) - '${c}')`;
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [GU, 'cols: ["payment_methods.user_id", ', 'cols: [', 'payment_methods.user_id: es de una persona y nadie dijo si pasa'],
  [GU, 'cols: ["payment_methods.user_id", ', 'cols: ["payment_methods.user_id", "tickets.holder_user_id", ', 'tickets.holder_user_id: está dos veces'],
  [GU, 'cols: ["payment_methods.user_id", ', 'cols: ["payment_methods.user_id", "operations.user_id", ', 'operations.user_id: está en LO_VIVO o SE_QUEDA y el mapa ya la mueve'],
  [F, '{ tabla: "tickets", columna: "holder_user_id", t:', '{ tabla: "tickets", columna: "comp_by", t:', 'tickets.holder_user_id: lo pagado o apartado que sigue vivo pasa'],
  [GU, 'es: "Las monedas y los puntos se ganan en una cuenta y su libro no se reescribe."', 'es: ""', 'SE_QUEDA.monedas: falta su porqué'],
  [F, '  await candadosDeLoVivo(c, o.desde);\n', '', 'bloquea lo vivo antes que las cuentas'],
  [F, 'await c.query(`select aid_turnos_fusionar($1, $2)`, [o.desde, o.hacia]);', '', 'los turnos de una ayuda pasan con la persona'],
  [F, '  await moverLoVivo(c, o, tablas, quedan);\n', '', 'mueve lo vivo con tl.fusion encendida'],
  [archivoUltimaFn('tickets_antes'), `fusion_en_curso(old.holder_user_id, new.holder_user_id)${SOLO('holder_user_id')}`, 'fusion_en_curso(old.holder_user_id, new.holder_user_id)', 'tickets_antes: deja cambiar la persona solo dentro'],
  [archivoUltimaFn('ticket_transfers_antes'), `fusion_en_curso(old.from_user_id, new.from_user_id)${SOLO('from_user_id')}`, 'true', 'ticket_transfers_antes: deja cambiar la persona solo dentro'],
  [archivoUltimaFn('cup_fusionar'), 'if not fusion_en_curso(de, a) then raise exception', 'if false then raise exception', 'cup_fusionar solo corre dentro'],
  ['apps/web/lib/admin-colas.ts', '.resumenFusion(c, sc.target_id, sc.hacia_id!)', '.resumenFusion(c, sc.target_id, sc.target_id)', 'quien aprueba una fusión ve las dos cuentas'],
  [F, 'update tickets t set qr_ver = t.qr_ver + 1 where', 'update tickets t set qr_ver = t.qr_ver where', 'el boleto que pasa lleva QR nuevo'],
  [F, '  if (d.staff || h.staff) return { ok: false', '  if (d.staff && h.staff) return { ok: false', "equipo de To'Latino: frena la fusión y fusionar ya no lo mira"],
  [GU, '"ticket_scans.user_id", "door_staff.user_id", ', '"ticket_scans.user_id", ', 'door_staff.user_id (permiso de puerta y de pruebas)'],
  [F, '  { tabla: "rsvps", columna: "user_id", t:', '  { tabla: "door_staff", columna: "user_id", t: { es: "Puerta", en: "Door" }, vivo: `true` },\n  { tabla: "rsvps", columna: "user_id", t:', 'door_staff.user_id: un permiso de equipo o de dueño nunca pasa solo'],
  ['packages/db/migrations/1167_fusion_lleva_lo_vivo.sql', '\ncommit;', '\ncreate table if not exists gift_cards (id bigint);\ncommit;', 'gift_cards: algo de valor de una persona sin su línea'],
  [F, 'motivos = await U2.motivosParaNoUnir(c, o.desde, o.hacia)', 'motivos: Motivo[] = []', 'permiso de puerta y de pruebas: frena la fusión y fusionar ya no lo mira'],
  ['apps/web/app/admin/acciones-colas.ts', '  if (F) await avisar(F.uid, "cuenta_fusionada"', '  if (F) void (F.uid, "cuenta_fusionada"', 'la persona recibe el aviso de la fusión'],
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
