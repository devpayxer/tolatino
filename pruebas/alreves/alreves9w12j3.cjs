// Prueba al revés de linkTopePorConexion y ajusteVenceYCola (9w-12j3: el tope por conexión de los links de Envíos y Mandao; los ajustes al saldo que
// vencen, su cola global y la llave repetida que dice lo que pasó). Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura. Los
// controles (un cambio inocente) NO deben hacerlo fallar.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const LI = 'apps/web/lib/link-ip.ts', LK = 'apps/web/app/envio/[token]/acciones.ts', PG = 'apps/web/app/envio/[token]/page.tsx', BA = 'apps/web/lib/barrido.ts',
  MIG = 'packages/db/migrations/0295_links_por_ip_y_ajustes_vencen.sql', MAPA = 'packages/db/mapa-de-datos.json', RD = 'apps/web/lib/repartidor-dinero.ts',
  AA = 'apps/web/lib/admin-ajustes.ts', AT = 'apps/web/app/admin/AjustesTx.tsx';
// [guardián, archivo, texto, defecto, qué es, debe caer]
const casos = [
  // El tope por conexión.
  ['linkTopePorConexion', LI, '  return red ? huella(`link-ip:${red}`) : null;', '  return red;', 'a la base va la red en claro, no su huella', true],
  ['linkTopePorConexion', LI, '  return red ? huella(`link-ip:${red}`) : null;', '  return ip;', 'a la base va la IP en claro', true],
  ['linkTopePorConexion', LI, '  if (!red && process.env.TOLATINO_ENTORNO === "produccion") return huella("link-ip:sin-ip");\n', '', 'en producción, una petición sin IP queda sin tope por conexión', true],
  ['linkTopePorConexion', LI, '  if (!red && process.env.TOLATINO_ENTORNO === "produccion") return huella("link-ip:sin-ip");', '  if (!red && process.env.TOLATINO_ENTORNO === "produccion") return "sin-ip";', 'sin IP, a la base va un texto que no es una huella', true],
  ['linkTopePorConexion', LI, '  return `v6:${g.slice(0, 4)', '  return `v6:${g.slice(0, 8)', 'de IPv6 la dirección entera (se esquiva cambiando el final)', true],
  ['linkTopePorConexion', LI, '    return r === "ok" || r === "acciones" ? r : "fallos";\n  } catch {\n    return "fallos";', '    return r === "ok" || r === "acciones" ? r : "fallos";\n  } catch {\n    return "ok";', 'sin base, el tope se abre', true],
  ['linkTopePorConexion', LK, '  const ip = await conexionLink(), paso = await conexionPasa(ip, true);\n  if (paso !== "ok") return { ok: false, espera: ESPERA_CONEXION[paso] };\n', '  const ip = await conexionLink();\n', 'abrir el link sin el tope de la conexión', true],
  ['linkTopePorConexion', LK, '  if (!ok) await conexionFallo(ip);\n', '', 'abrir un link que no abre no suma un fallo', true],
  ['linkTopePorConexion', LK, '  if ((await mirarLink(String(token), disp)) !== "suyo") { await conexionFallo(ip); return FIN; }\n  const r = await pedirLlamadaDesdeLink(', '  const r = await pedirLlamadaDesdeLink(', 'llamar sin mirar el link (ni sumar el fallo)', true],
  ['linkTopePorConexion', PG, '  if (!espera && m === "no") await conexionFallo(ip);\n', '', 'la página no suma los links que no abren', true],
  ['linkTopePorConexion', PG, '  const m = espera ? "no" : await mirarLink(token, disp);', '  const m = await mirarLink(token, disp);', 'la página mira el link con la conexión ya bloqueada', true],
  ['linkTopePorConexion', MIG, "  if f >= cfg_int('link_ip_fallos_hora') then return 'fallos'; end if;\n", '', 'la base no mira los fallos de la hora', true],
  ['linkTopePorConexion', MIG, "where kind = 'fallo' and ip_hash = p_ip and window_start > clock_timestamp() - interval '1 hour';", "where kind = 'fallo' and ip_hash = p_ip and window_start > clock_timestamp() - interval '1 minute';", 'los fallos cuentan un minuto, no una hora', true],
  ['linkTopePorConexion', MIG, "  with x as (delete from link_ip_counts where window_start < clock_timestamp() - interval '2 hours' returning 1)", "  with x as (delete from link_ip_counts where window_start < clock_timestamp() - interval '200 days' returning 1)", 'las huellas se guardan meses', true],
  ['linkTopePorConexion', MIG, "  ip_hash      text not null check (ip_hash ~ '^[0-9a-f]{64}$'),\n", "  ip_hash      text not null check (ip_hash ~ '^[0-9a-f]{64}$'),\n  ip           inet,\n", 'la tabla guarda la IP', true],
  ['linkTopePorConexion', MIG, "('link_ip_fallos_hora', 5, 200, 30,", "('link_ip_fallos_hora', 5, 99999, 30,", 'el tope de Configuración sin límite', true],
  ['linkTopePorConexion', BA, '        ["linksConexion", async () => (await import("./link-ip")).purgarConexiones()],\n', '', 'el barrido no purga las huellas', true],
  ['linkTopePorConexion', MAPA, '    "link_ip_counts": {', '    "link_ip_otra": {', 'la tabla fuera del mapa de datos', true],
  ['linkTopePorConexion', LK, '  if (paso !== "ok") return { ok: false, msg: ESPERA_CONEXION[paso] };\n  if ((await mirarLink(String(token), disp)) !== "suyo") { await conexionFallo(ip); return FIN; }\n  if (!(await dentroDelTope(',
    '  if (paso !== "ok") return { ok: false, msg: ESPERA_CONEXION[paso] };\n  // control\n  if ((await mirarLink(String(token), disp)) !== "suyo") { await conexionFallo(ip); return FIN; }\n  if (!(await dentroDelTope(', 'control: un comentario', false],
  // Los ajustes vencen; la cola; la llave repetida.
  ['ajusteVenceYCola', MIG, "  if ajuste_vencido(old.created_at) then raise exception 'ajuste: el pedido venció'; end if;\n", '', 'un pedido vencido se aprueba si el barrido no pasó', true],
  ['ajusteVenceYCola', MIG, "    if not ajuste_vencido(old.created_at) then raise exception 'ajuste: todavía no vence'; end if;\n", '', 'un pedido vence antes de su plazo', true],
  ['ajusteVenceYCola', MIG, "  select p_creado <= now() - make_interval(days => cfg_int('reparto_ajuste_vence_dias'))", "  select p_creado <= now() - interval '7 days'", 'el plazo fijo en el código, no en Configuración', true],
  ['ajusteVenceYCola', MIG, "    update driver_adjust_requests set status = 'expired' where status = 'pending' and ajuste_vencido(created_at)", "    update driver_adjust_requests set status = 'rejected' where status = 'pending' and ajuste_vencido(created_at)", 'el barrido los marca como rechazados (otra persona no los rechazó)', true],
  ['ajusteVenceYCola', MIG, "('reparto_ajuste_vence_dias', 1, 30, 7,", "('reparto_ajuste_vence_dias', 1, 3650, 7,", 'el plazo de Configuración sin límite', true],
  ['ajusteVenceYCola', BA, '        ["ajustesVencer", async () => (await import("./repartidor-dinero")).vencerAjustes()],\n', '', 'el barrido no vence los ajustes', true],
  ['ajusteVenceYCola', RD, '      if (p.vencido) {', '      if (false) {', 'decidirAjuste decide un pedido vencido', true],
  ['ajusteVenceYCola', RD, "(select case when r.status = 'pending' and ajuste_vencido(r.created_at) then 'expired' else r.status end from driver_adjust_requests r where r.idempotency_key = $2) as pedido",
    "exists (select 1 from driver_adjust_requests r where r.idempotency_key = $2) as pedido", 'repetir la llave no mira el estado del pedido', true],
  ['ajusteVenceYCola', RD, '        if (t.pedido) return { pedido: t.pedido };', '        if (t.pedido) return { porAprobar: true as const, nuevo: null };', 'repetir la llave de un pedido cerrado dice «quedó por aprobar»', true],
  ['ajusteVenceYCola', RD, "      where r.user_id = $1::uuid and r.status = 'pending' and not ajuste_vencido(r.created_at) order by", "      where r.user_id = $1::uuid and r.status = 'pending' order by", 'el 360° ofrece aprobar un pedido vencido', true],
  ['ajusteVenceYCola', AA, '  if (!s.puede("tx", "ver")) return null;\n', '', 'la cola sin permiso', true],
  ['ajusteVenceYCola', AA, 'const CIUD = "(cardinality($1::text[]) = 0 or r.city_id = any($1::text[]))";', 'const CIUD = "true";', 'la cola de todas las ciudades', true],
  ['ajusteVenceYCola', AA, "  pendientes: \"r.status = 'pending' and not ajuste_vencido(r.created_at)\",", "  pendientes: \"r.status = 'pending'\",", 'la cola ofrece aprobar pendientes vencidos', true],
  ['ajusteVenceYCola', AT, '      acts: a.estado === "pending" && d.puedeDecidir && !a.mio && !a.suyo ? [', '      acts: a.estado === "pending" && d.puedeDecidir ? [', 'la cola le ofrece aprobar a quien lo pidió', true],
  ['ajusteVenceYCola', AT, 'E2("Revisé el motivo y está bien", "I checked the reason and it’s fine"), E2("Confirmado con el repartidor"', 'E2("Revisé el motivo y todo bien", "I checked the reason and it’s fine"), E2("Confirmado con el repartidor"', 'control: otras palabras', false],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que, cae] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0] === cae;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${cae ? 'al revés' : 'control'} (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
