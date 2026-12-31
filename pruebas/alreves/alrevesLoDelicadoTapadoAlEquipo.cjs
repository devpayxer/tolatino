// Prueba al revés de loDelicadoTapadoAlEquipo (24 dic, Seguridad · S-99; guardianes/fragmentos/lo-delicado-tapado-al-equipo.mjs): un defecto por regla; el guardián tiene que
// fallar con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/s99-delicado.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'loDelicadoTapadoAlEquipo';
(async () => {
  const { REGLAS } = await import(path.join(R, 'guardianes/fragmentos/lo-delicado-tapado-al-equipo.mjs'));
  let bien = 0;
  for (const [f, t, msg] of REGLAS) {
    const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(t)) { console.log(`  ✗ ${msg} → el texto ya no está`); continue; }
    fs.writeFileSync(ruta, orig.replace(t, () => 'zzdefecto'));
    let l = [];
    try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
    const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
    console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
  }
  // El recorrido: un archivo nuevo que lee para el equipo sin pasar por la regla, y uno de los que pasan que deja de hacerlo.
  const nuevo = path.join(R, 'apps/web/lib/zz-lector.ts'), viejo = path.join(R, 'apps/web/lib/admin-negocios.ts'), v0 = fs.readFileSync(viejo, 'utf8'), MSG = 'sin pasar por lib/delicado-equipo';
  const corre = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr); } };
  try {
    fs.writeFileSync(nuevo, 'import type { Staff } from "./admin";\nexport const zz = (s: Staff) => `select u.first_name from operations o join users u on u.id = o.user_id where ${s.id}`;\n');
    const x = corre(); if (x.includes(MSG) && x.includes('zz-lector.ts')) bien++; else console.log('  ✗ un lector nuevo sin la regla → el guardián no falló');
  } finally { fs.rmSync(nuevo, { force: true }); }
  try { fs.writeFileSync(viejo, v0.replace(/from "\.\/delicado-equipo"/, 'from "./operacion-delicada"')); const x = corre(); if (x.includes(MSG) && x.includes('admin-negocios.ts')) bien++; else console.log('  ✗ un lector que deja la regla → el guardián no falló'); } finally { fs.writeFileSync(viejo, v0); }
  // S-155 · La clasificación de los renglones de la auditoría: un renglón nuevo, uno que se calcula, una clase que sale de la lista o entra dos veces, una cola recortada.
  const REG = 'apps/web/lib/delicado-equipo.ts', SIN = 'no está clasificada: ponle su regla', ZZ = 'apps/web/lib/zz-renglon.ts';
  const CLASIF = [
    ['un renglón nuevo (insert) sin clasificar', ZZ, null, 'export const a = "insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id) values (\'staff\', $1, \'zz\', \'zz_nueva\', $2)";\n', `«zz_nueva» de la auditoría ${SIN}`],
    ['un renglón nuevo (auditar) sin clasificar', ZZ, null, 'export const a = (c: never) => auditar(c, { actor: "x", action: "zz", targetKind: "zz_otra", targetId: "1" });\n', `«zz_otra» de la auditoría ${SIN}`],
    ['una de las dos clases de una condición', ZZ, null, 'export const a = (c: never, x: boolean) => auditar(c, { actor: "x", action: "zz", targetKind: x ? "category" : "zz_dos", targetId: "1" });\n', `«zz_dos» de la auditoría ${SIN}`],
    ['la primera de tres ramas', ZZ, null, 'export const a = (c: never, x: boolean, y: boolean) => auditar(c, { actor: "x", action: "zz", targetKind: x ? "zz_tres" : y ? "category" : "plan", targetId: "1" });\n', `«zz_tres» de la auditoría ${SIN}`],
    ['la segunda fila de un insert', ZZ, null, 'export const a = "insert into audit_entries (actor_kind, target_kind) values (\'staff\', \'category\'), (\'staff\', \'zz_fila\')";\n', `«zz_fila» de la auditoría ${SIN}`],
    ['otro renglón calculado igual en el mismo archivo', 'apps/web/lib/semana-panel.ts', 'const rastro = ', 'export const zz = "insert into audit_entries (actor_kind, actor_id, target_kind) values (\'user\', $1, $3)";\nconst rastro = ', 'se calcula en 2 renglones y CALCULADAS dice 1'],
    ['un renglón nuevo cuya clase se calcula', ZZ, null, 'export const a = (c: never, k: string) => auditar(c, { actor: "x", action: "zz", targetKind: k, targetId: "1" });\n', 'se calcula (k): anótala en CALCULADAS'],
    ['un renglón sin la lista de columnas', ZZ, null, 'export const a = "insert into audit_entries select * from zz";\n', 'se calcula (sin leer): anótala en CALCULADAS'],
    ['una clase que se quita de SIN_RESERVA', REG, `"'class_group'"`, `"'zz_group'"`, `«class_group» de la auditoría ${SIN}`],
    ['una clase con regla que también se da por libre', REG, `"'class_group'"`, `"'class_group', 'rental'"`, '«rental» de la auditoría está clasificada dos veces'],
    ['una clase libre sin su porqué', REG, /\["[^"]*", LIBRES_GRUPOS\]/, '["", LIBRES_GRUPOS]', 'LIBRES_GRUPOS están en SIN_RESERVA sin decir por qué'],
    ['una clase nueva en el tipo de donde se calculan', 'apps/web/lib/consulta-pasarela.ts', 'export type Tabla = ', 'export type Tabla = "zz_tabla" | ', `«zz_tabla» de la auditoría ${SIN}`],
    ['una llamada que no se puede leer', 'apps/web/lib/boletos-deuda.ts', '"disputa.devuelta", "dispute"', '"disputa.devuelta", zz', 'no se pudieron leer todas las clases que se calculan'],
    ['una alerta nueva sin clasificar', ZZ, null, 'export const a = async (id: string) => (await import("./dinero-alertas")).alertar("hold_stuck", `zz-nueva:${id}`, {} as never);\n', 'la alerta «zz-nueva:» no está clasificada'],
    ['una alerta nueva dentro de una transacción', ZZ, null, 'export const a = async (c: never, id: string) => (await import("./dinero-alertas")).alertarEnTx(c, "hold_stuck", `zz-otra:${id}`, {} as never);\n', 'la alerta «zz-otra:» no está clasificada'],
    ['una alerta cuyo sujeto no lleva su nombre', ZZ, null, 'export const a = async (id: string) => (await import("./dinero-alertas")).alertar("hold_stuck", id, {} as never);\n', 'anótalo en SUJETO_SUELTO'],
    ['un recordatorio diario sin clasificar', ZZ, null, 'export const a = async (id: string) => (await import("./dinero-alertas")).recordarCadaDia("driver_hold", `zz-diaria:${id}`, {} as never);\n', 'la alerta «zz-diaria:» no está clasificada'],
    ['una tabla nueva de la pasarela', 'apps/web/lib/consulta-pasarela.ts', 'export type Tabla = ', 'export type Tabla = "zz_tabla" | ', 'la alerta de la tabla «zz_tabla» no está clasificada'],
    ['una alerta escrita por fuera', ZZ, null, 'export const a = "insert into money_alerts (kind) values (1)";\n', 'money_alerts se escribe solo desde lib/dinero-alertas.ts'],
    ['un sujeto que sale de la regla', REG, "'^rebaja:", "'^zz:", 'la alerta «rebaja:» no está clasificada'],
    ['un cobro de tramo que sale de la regla', REG, "'^(mdo-vence|tramo-cancelado|asiento-viejo|captura-tramo|", "'^(asiento-viejo|captura-tramo|", 'la alerta «tramo-cancelado:» no está clasificada'],
    ['la auditoría de «case» sin la cola de firmar', REG, "'entrega', 'firmar')) from queue_items qa", "'entrega')) from queue_items qa", 'no pierde ninguna cola'],
    ['la disputa de Colas solo por el negocio', REG, 'CASO_DELICADO("dr.operation_id", "dr.business_id")', 'NEGOCIO_DELICADO("dr.business_id")', 'las disputas de Colas se miran por su operación'],
  ];
  for (const [que, f, t, por, msg] of CLASIF) {
    const ruta = path.join(R, f), orig = t === null ? null : fs.readFileSync(ruta, 'utf8'), mal = orig === null ? por : orig.replace(t, () => por);
    let x = '';
    try { fs.writeFileSync(ruta, mal); x = mal === orig ? '' : corre(); } finally { if (orig === null) fs.rmSync(ruta, { force: true }); else fs.writeFileSync(ruta, orig); }
    if (x.includes(msg)) { bien++; console.log(`  ✓ ${que}`); } else console.log(`  ✗ ${que} → ${mal === orig ? 'el texto ya no está' : x.split('\n').find((l) => l.includes(`[${G}]`))?.trim().slice(0, 240) ?? 'el guardián no falló'}`);
  }
  const TOTAL = REGLAS.length + 2 + CLASIF.length;
  const limpio = require('../lib/alreves-fin.cjs')(R);
  console.log(`${bien}/${TOTAL} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  process.exit(bien === TOTAL && limpio ? 0 : 1);
})();
