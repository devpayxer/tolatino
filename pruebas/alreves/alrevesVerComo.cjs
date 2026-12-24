// Prueba al revés de verComoTapado (23 dic, S-73; guardianes/fragmentos/ver-como-tapado.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y
// al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad con cada papel: pruebas/e2e/ver-como-tapado.cjs. El panel del negocio: alreves9n23.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'verComoTapado', L = 'apps/web/lib/', J = L + 'ver-como.json', V = L + 'ver-como.ts', A = 'apps/web/app/admin/acciones-usuarios.ts', K = L + 'compa/admin-compa.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [J, '"mensajes_con_negocios": {"tabla": "chat_messages", "pide": "conf:ver|sop:ver", "ve": ["created_at"]', '"mensajes_con_negocios": {"tabla": "chat_messages", "pide": "conf:ver|sop:ver", "ve": ["created_at", "body"]', 'es lo que alguien escribió'],
  [J, '"guardados": {"tabla": "favorites"', '"guardados": {"tabla": "users"', 'no es de la tabla'],
  [J, '"ve": ["brand", "status", "created_at"]', '"ve": ["brand", "status", "created_at", "stripe_pm_id"]', 'no está en lo que sale'],
  [V, 'tapada: "privado" }); continue; }', 'tapada: "privado" }); }', 'sin entrada'],
  [V, 'tapada: "rol" }); continue; }', 'tapada: null }); }', 'sin el permiso de la matriz'],
  [V, '`select ${cols} from', '`select * from', 'una por una'],
  [A, 'c)), c, s);', 'c)), c, { puede: () => true });', 'con el permiso de quien mira'],
  [A, '{ vistaPrevia } = await import("@/lib/ver-como");', '{ vistaPrevia } = await import("@/lib/datos/exportar");', 'la app no usa la vista previa'],
  [L + 'admin-usuarios.ts', 'import "server-only";', 'import "server-only";\nexport const zz = `select body from chat_messages`;', 'solo desde su caso'],
  [L + 'admin-colas.ts', 'const msjs = conReporte ? (await', 'const msjs = q.status === "open" ? (await', 'con el caso y un reporte abiertos'],
  [L + 'admin-dm.ts', '.rastroLectura(staff, { kind: "dm_thread"', '.rastroLectura(staff, { kind: "dm_message"', 'entre vecinos reportada deja su rastro'],
  [L + 'admin-dm.ts', '.rastroLectura(staff, { kind: "dm_message"', '.rastroLectura(staff, { kind: "dm_thread"', 'el mensaje apelado deja su rastro'],
  [L + 'soporte-equipo.ts', '.rastroLectura(s.id, { kind: "support_thread"', '.rastroLectura(s.id, { kind: "chat_thread"', 'abrir un caso de Soporte deja su rastro'],
  [K, 'where m.conversation_id = $1::bigint and ${CASO_COMPA("c")} order by', 'where m.conversation_id = $1::bigint order by', 'el hilo de El Compa se lee solo con un caso'],
  [K, "k.status in ('new', 'in_progress', 'waiting', 'reopened')", "k.status <> 'merged'", 'cuenta solo si está abierto'],
  [J, '"$no": ["seguros"]', '"$no": []', 'ni la cuenta'],
  [J, '"ve": ["number", "kind", "status", "sent_at"]', '"ve": ["number", "kind", "status", "sent_at", "business_id"]', 'puede ser de salud'],
  [V, 'if (NO_SALEN.has(sinCarpeta(q.nombre))) continue;', '', 'no lleva ni la cuenta'],
  [V, '(select case when not coalesce(t."__delicada__", true) then b.name end from businesses b', '(select b.name from businesses b', 'el nombre de un negocio delicado'],
  [A, 'vistaPrevia(paraElEquipo(await datosDeCuenta(u.id, c)), c, s)', 'vistaPrevia(await datosDeCuenta(u.id, c), c, s)', 'por paraElEquipo'],
  [L + 'admin-notif.ts', 'select n.id::text, n.tpl, ', 'select n.id::text, n.tpl, n.body, ', 'no lee el texto de los avisos'],
  [L + 'admin-notif.ts', 'select id::text, tpl, to_email', 'select id::text, tpl, html, to_email', 'no lee el texto de los avisos'],
  [L + 'nombre-equipo.ts', 'right(${u}.phone, 2)', '${u}.phone', 'el teléfono sale tapado'],
  [L + 'admin-planes.ts', '${nombreOTel("u")}', "coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), u.phone)", 'va por nombreOTel'],
  [L + 'admin-colas.ts', '.rastroLectura(s.id, { kind: "help_request"', '.rastroLectura(s.id, { kind: "chat_thread"', 'una ayuda deja su rastro'],
  [L + 'admin-colas.ts', 'case when not ${AYUDA_TAPADA} then h.body end as body', 'h.body', 'una ayuda deja su rastro'],
  [L + 'admin-colas.ts', 'where g.staff_id = $2 and g.target_kind = \'help_request\' and g.target_id = h.id::text and g.expires_at > now()))`', 'where g.target_kind = \'help_request\' and g.target_id = h.id::text))`', 'el motivo vigente de quien mira'],
  [L + 'rastro-lectura.ts', 'if (!ya) await auditar(', 'if (ya) await auditar(', 'queda en la auditoría'],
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
