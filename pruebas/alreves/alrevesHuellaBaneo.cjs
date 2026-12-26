// Prueba al revés de huellaDeBaneo (24 dic, decisión KR; guardianes/fragmentos/huella-de-baneo.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). De punta a punta: pruebas/e2e/huella-baneo.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'huellaDeBaneo', M = 'packages/db/migrations/1344_huella_de_baneo.sql', H = 'apps/web/lib/huella-baneo.ts', C = 'apps/web/lib/cuenta.ts', PF = 'apps/web/lib/perfil.ts', P = 'apps/web/lib/datos/purgar.ts';
const AC = 'apps/web/app/admin/acciones-confianza.ts', CO = 'apps/web/app/admin/acciones-colas.ts', AD = 'apps/web/lib/admin-colas.ts', AP = 'apps/web/lib/apelaciones.ts', RT = 'apps/web/app/api/cuenta/revisar/route.ts', LS = 'apps/web/lib/crecimiento/lista.ts';
// [archivo, texto (una vez; vacío = al final del archivo), defecto, mensaje que tiene que salir]
const casos = [
  [M, "  at     timestamptz not null default now(),\n  unique", "  at     timestamptz not null default now(),\n  phone  text,\n  unique", 'solo la huella, la clase, el caso y la fecha'],
  [M, 'revoke all on baneo_huellas, baneo_revisiones from public;', '', 'nadie tiene permiso'],
  [M, 'then grant select on baneo_revisiones to tolatino_app;', 'then grant select on baneo_revisiones, baneo_huellas to tolatino_app;', 'nadie recibe permiso sobre baneo_huellas'],
  [M, 'baneo_huella_buscar(text), baneo_revision_pedir(uuid, text), baneo_revision_decidir(bigint, uuid, boolean, text), sanctions_suelta_huella() from public;', 'baneo_revision_pedir(uuid, text), baneo_revision_decidir(bigint, uuid, boolean, text), sanctions_suelta_huella() from public;', 'no son de public'],
  [M, 'where h.huella = p_huella order by', 'where true order by', 'ninguna función las lista'],
  [LS, '', '\nexport const x = () => db().query("select * from baneo_huellas");\n', 'la app no toca la tabla'],
  [LS, '', '\nexport const x = () => db().query("insert into users (phone) values ($1)", [""]);\n', 'otra puerta no miraría la huella'],
  [LS, '', '\nexport const x = () => db().query("update users set phone = $1", [""]);\n', 'cambia solo en cambiarTelefono'],
  [H, 'createHmac("sha256", llaveDerivada(ETIQUETA, "v1")).update(tel)', 'createHash("sha256").update(tel)', 'nunca un hash simple'],
  [M, "coalesce(current_setting('tl.purga', true), '') <> 'si'", 'false', 'solo la guarda la purga'],
  [M, "and s.ban_class in ('fraude', 'seguridad')\n", '\n', 'solo un baneo vigente por fraude o seguridad'],
  [M, 'order by s.id for update;', 'order by s.id;', 'con el candado del baneo'],
  [M, '  delete from baneo_huellas where caso = new.id;\n', '', 'al levantarse el baneo'],
  [P, '  if (u.phone) await (await import("../huella-baneo")).guardarHuella(c, cuenta, u.phone);\n', '', 'la purga guarda la huella'],
  [C, 'marcado = x.nuevo ? await H.mirarHuella(c, tel) : null;', 'marcado = null;', 'abrir la cuenta mira la huella'],
  [PF, 'if (h) { await c.query("rollback to savepoint cambio"); return h; }', '', 'cambiar de teléfono mira la huella'],
  [LS, '', '\nexport { mirarHuella } from "../huella-baneo";\n', 'nadie averigua uno ajeno'],
  [H, 'es: "No pudimos usar este número.', 'es: "Este número está baneado.', 'el texto es neutral'],
  [H, 'timingSafeEqual(a, b) && Number(m[2]) * 1000 >= Date.now()', 'timingSafeEqual(a, b)', 'la ficha va firmada'],
  [RT, '    if (!(await mismoOrigen())) throw new ErrorCuenta("origen");\n', '', 'exige el mismo origen'],
  [M, "m.status = 'active' and m.role = 'admin')", "m.status = 'active')", 'decide un Admin que no puso el baneo'],
  [M, "texto = null, decided_by = p_staff", 'decided_by = p_staff', 'lo escrito se vacía'],
  [AC, "  if (!s || s.role !== \"admin\") return no(E2(\"Lo decide un Admin.\"", "  if (!s) return no(E2(\"Lo decide un Admin.\"", 'decidirNumero: un Admin'],
  [AC, 'if (q.subject_kind !== "appeal") return', 'if (false) return', 'no se decide como apelación'],
  [AD, '[SOLO_ADMIN, "baneo_revision"].includes(kind)', '[SOLO_ADMIN].includes(kind)', 'lo decide solo un Admin'],
  [CO, "and ($4::text <> 'baneo_revision' or m.role = 'admin')", '', 'lo decide solo un Admin'],
  [AC, ' || casoSoloAdmin(s, q.subject_kind)', '', 'lo decide solo un Admin'],
  ['apps/web/lib/reporte-diario.ts', " and q.subject_kind <> 'baneo_revision'", '', 'nadie más lo cuenta'],
  ['apps/web/app/admin/acciones-usuarios.ts', 'if (fuera && s.role !== "admin") return', 'if (false) return', 'el baneo lo levanta un Admin'],
  // caso_partes vive en su última definición: la 1377 (el mes de un plan) la volvió a escribir entera.
  ['packages/db/migrations/1377_caso_partes_mes_de_plan.sql', "    when 'baneo_revision' then", "    when 'baneo_otra' then", 'de quién es'],
  [AP, 'if (s.kind === "ban" && !s.clase) throw', 'if (false) throw', 'sin decir la clase'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = a ? orig.split(a).length - 1 : 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, a ? orig.replace(a, () => b) : orig + b);
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
