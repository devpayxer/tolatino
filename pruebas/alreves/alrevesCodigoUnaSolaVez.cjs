// Prueba al revés del guardián codigoUnaSolaVez (Seguridad · S-94, 24 dic): los códigos que salen a un teléfono se emiten y se gastan por una sola función.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([codigoUnaSolaVez]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'codigoUnaSolaVez', L = 'apps/web/lib/codigos.ts', C = 'apps/web/lib/cuenta.ts';
const casos = [
  [G, L, "and not garantizado)::int as juntos", ")::int as juntos"],
  [G, L, " || (x?.mia ?? 0) >= TOPES.conocido.dia / 2;", ";"],
  [G, L, "(x?.hora ?? 0) > 0 || (x?.gar", "(x?.gar"],
  [G, L, "MAX_GARANTIZADOS_DIA = 3", "MAX_GARANTIZADOS_DIA = 30"],
  // S-116 · Los 5 más recientes, 6 al día por cuenta, el código de cada aparato es suyo y los fallos cuentan también por cuenta.
  [G, L, "MAX_GARANTIZADOS_CUENTA_DIA = 6", "MAX_GARANTIZADOS_CUENTA_DIA = 60"],
  [G, L, "MAX_GARANTIZADOS_CUENTA_DIA = 6;", "MAX_GARANTIZADOS_CUENTA_DIA = 6 * 10;"],
  [G, L, "::int as cuenta", "::int as total"],
  [G, L, "b.lifted_at is null)\n     group by", "b.lifted_at is null) or true\n     group by"],
  [G, L, "    await c.query(`insert into otp_codes (", "    await c.query(`UPDATE otp_codes SET used_at = now() where phone = $1 and aparato <> $2`, [x.tel, ap]);\n    await c.query(`insert into otp_codes ("],
  [G, L, "    await c.query(`insert into otp_codes (", "    await anularCodigos(c, x.tel, x.fin);\n    await c.query(`insert into otp_codes ("],
  [G, L, "APARATOS_GARANTIZADOS = 5", "APARATOS_GARANTIZADOS = 50"],
  [G, L, "MAX_INTENTOS_CUENTA_HORA = 50", "MAX_INTENTOS_CUENTA_HORA = 500"],
  [G, L, " || (x?.gart ?? 0) >= MAX_GARANTIZADOS_CUENTA_DIA", ""],
  [G, L, "    if (!(await entreLosRecientes(c, tel, q.aparato))) return { codigo: \"demasiados\" };\n", ""],
  [G, L, "order by max(s.last_seen_at) desc", "order by max(s.last_seen_at) asc"],
  [G, L, "and s.device is not null and not s.blocked and", "and s.device is not null and"],
  [G, L, "(conocido && n.cuenta >= MAX_INTENTOS_CUENTA_HORA) || ", ""],
  [G, L, "and conocido and hora), 0)::int as cuenta", "and conocido and hora and aparato = $2), 0)::int as cuenta"],
  [G, L, "and purpose = $2 and aparato = $3 and used_at is null`, [x.tel, x.fin, ap]", "and purpose = $2 and used_at is null`, [x.tel, x.fin]"],
  [G, L, "    await c.query(`insert into otp_codes (", "    await c.query(`update otp_codes set used_at = now() where phone = $1 and aparato <> $2 and used_at is null`, [x.tel, ap]);\n    await c.query(`insert into otp_codes ("],
  [G, L, "    q.porGarantia?.(); return sinPlaza(", "    return sinPlaza("],
  // Los vivos: 3 por teléfono y fin (2 conocidos, 1 nuevo); con las plazas llenas el nuevo no sale. En lugar de los tres casos de MAX_VIVOS que apagaban el de otro.
  [G, L, "MAX_VIVOS = 3", "MAX_VIVOS = 30"],
  [G, L, "MAX_VIVOS_CONOCIDOS = 2", "MAX_VIVOS_CONOCIDOS = 3"],
  [G, L, "MAX_VIVOS_NUEVOS = 1", "MAX_VIVOS_NUEVOS = 99"],
  [G, L, "x.todos >= MAX_VIVOS || ", ""],
  [G, L, "if (!lleno) return sinPlaza(c, tel, fin, q.aparato, true);", "if (!lleno) return null;"],
  [G, L, "q.porGarantia?.(); return sinPlaza(c, tel, fin, q.aparato, true);", "q.porGarantia?.(); return null;"],
  [G, L, ": sinPlaza(c, tel, fin, q.aparato, false);", ": null;"],
  [G, L, "and aparato is distinct from $3 and used_at is null and expires_at > clock_timestamp() and attempts < $5", "and aparato = $3 and used_at is null and expires_at > clock_timestamp() and attempts < $5"],
  // La vía garantizada: solo si al emitir sigue siendo conocido, y 2 por hora entre todos.
  [G, L, "    if (conocido !== medido || (garantizado && !conocido)) return { codigo: \"espera\", seg: 1 };", "   "],
  [G, L, "if (conocido !== medido || (garantizado && !conocido))", "if (garantizado && !conocido)"],
  // Saltarse un tope por en medio, sin quitar su texto.
  [G, L, "  return x.todos >= MAX_VIVOS", "  if (aparato) return null;\n  return x.todos >= MAX_VIVOS"],
  [G, L, "  return (x?.hora ?? 0) >= t.tel", "  if (tel) return undefined as never;\n  return (x?.hora ?? 0) >= t.tel"],
  [G, L, "  if ((x?.fallos ?? 0) >= MAX_FALLOS_DIA) return", "  if (x) x.hora = 0;\n  if ((x?.fallos ?? 0) >= MAX_FALLOS_DIA) return"],
  [G, L, "  if (f.attempts >= MAX_INTENTOS_CODIGO", "  n.tel = 0; n.cuenta = 0;\n  if (f.attempts >= MAX_INTENTOS_CODIGO"],
  [G, L, "MAX_GARANTIZADOS_CUENTA_HORA = 2", "MAX_GARANTIZADOS_CUENTA_HORA = 5"],
  [G, L, " || (x?.garh ?? 0) >= MAX_GARANTIZADOS_CUENTA_HORA", ""],
  // Un ayudante que escriba con el esquema delante, o con comillas.
  [G, L, "/* Todos los vivos de ese teléfono y ese fin dejan de valer. */", "const apaga = (c: PoolClient, t: string) => c.query(`update public.otp_codes set used_at = now() where phone = $1`, [t]);\n/* x */"],
  [G, L, "/* Todos los vivos de ese teléfono y ese fin dejan de valer. */", "const apaga = (c: PoolClient, t: string) => c.query(`update only \"public\".\"otp_codes\" set used_at = now() where phone = $1`, [t]);\n/* x */"],
  [G, 'apps/web/lib/perfil.ts', "s.device is distinct from a.este and (signed_out_at is null or salio_solo)", "(signed_out_at is null or salio_solo)"],
  [G, 'apps/web/lib/perfil.ts', "where s.user_id = $2 and s.device = a.otro and", "where s.device = a.otro and"],
  [G, L, "    await candado(c, \"tel\", x.tel);\n", ""],
  [G, L, "    if (tope || !x.aparato) return tope;\n", ""],
  [G, L, "and purpose = $2 and aparato = $3 and used_at is null`, [x.tel", "and purpose = $2 and ($3 = $3) and used_at is null`, [x.tel"],
  [G, L, "x.canal, ap, conocido, CODIGO_MIN]", "x.canal, null, conocido, CODIGO_MIN]"],
  [G, L, "where phone = $1 and purpose = $2 and used_at is null`, [tel, fin]", "where phone = $1 and purpose = $2 and used_at is null and id = 0`, [tel, fin]"],
  [G, L, "  await candado(c, \"tel\", tel);\n", ""],
  [G, L, "purpose = $2 and aparato = $3 and used_at is null and expires_at", "($2 = $2) and aparato = $3 and used_at is null and expires_at"],
  [G, L, "and aparato = $3 and used_at is null and expires_at", "and ($3 = $3) and used_at is null and expires_at"],
  [G, L, " limit 1 for update`", " limit 1`"],
  [G, L, "f.attempts >= MAX_INTENTOS_CODIGO || ", ""],
  [G, L, "n.tel >= MAX_INTENTOS_TELEFONO_HORA || ", ""],
  [G, L, "n.aparato >= MAX_INTENTOS_APARATO_HORA || ", ""],
  [G, "apps/web/app/admin/acciones-usuarios.ts", "salio_solo = false where user_id = $1 and (signed_out_at is null or salio_solo)", "salio_solo = false where user_id = $1 and signed_out_at is null"],
  [G, "apps/web/lib/apelaciones.ts", "salio_solo = false where", "last_seen_at = last_seen_at where"],
  // Lo que fallan otros no puede dejar fuera al aparato que ya entró a la cuenta.
  [G, L, "(!conocido && (n.tel >= MAX_INTENTOS_TELEFONO_HORA || ", "n.tel >= MAX_INTENTOS_TELEFONO_HORA || (!conocido && ("],
  [G, L, "where phone = $1 and not conocido and hora)", "where phone = $1 and hora)"],
  [G, L, "attempts = attempts + 1, conocido = $2 where", "attempts = attempts + 1, conocido = conocido or $2 where"],
  [G, L, "n.red >= MAX_INTENTOS_RED_HORA || ", ""],
  [G, L, "set attempts = attempts + 1", "set attempts = attempts"],
  [G, L, "  await anularCodigos(c, tel, fin); // el usado", "  // el usado"],
  [G, L, "MAX_INTENTOS_CODIGO = 5", "MAX_INTENTOS_CODIGO = 500"],
  [G, L, "MAX_INTENTOS_APARATO_HORA = 15", "MAX_INTENTOS_APARATO_HORA = 999"],
  [G, L, "MAX_INTENTOS_RED_HORA = 30", "MAX_INTENTOS_RED_HORA = 999"],
  [G, L, "MAX_INTENTOS_TELEFONO_HORA = 50", "MAX_INTENTOS_TELEFONO_HORA = 9999"],
  [G, L, "MAX_INTENTOS_TELEFONO_HORA = 50", "MAX_INTENTOS_TELEFONO_HORA = 40"],
  [G, L, "normal: { tel: 5,", "normal: { tel: 500,"],
  [G, L, "conocido: { tel: 5,", "conocido: { tel: 500,"],
  [G, L, "juntos: 8,", "juntos: 999,"],
  [G, L, "juntos: 8,", "juntos: 10,"],
  [G, L, "dia: 24 }", "dia: 30 }"],
  [G, L, " || (x?.juntos ?? 0) >= TOPES.conocido.juntos", ""],
  [G, L, '    if (x.ip) await candado(c, "red", x.ip);\n', ""],
  [G, L, '  await candado(c, "aparato", q.aparato);\n', ""],
  [G, L, "[f.ip, q.ip].map(redDe)", "[q.ip].map(redDe)"],
  [G, L, " and s.expires_at > now() and", " and"],
  [G, C, 'codigoVivo(c, tel, "login", dev)', 'codigoVivo(c, tel, "login", String(h.get("x-aparato")))'],
  [G, C, "topeDePedir(db(), tel, proposito, { aparato, ip })", 'topeDePedir(db(), tel, proposito, { aparato: "x", ip })'],
  [G, L, " || n.dia >= MAX_FALLOS_DIA", ""],
  [G, L, "  x = { ...x, ip: redDe(x.ip) };\n", ""],
  [G, L, "  q = { ...q, ip: redDe(q.ip) };\n", ""],
  [G, L, ".slice(0, 4)", ""],
  [G, L, "MAX_FALLOS_DIA = 100", "MAX_FALLOS_DIA = 9999"],
  [G, L, "MAX_ENVIOS_RED_TELEFONO = 3", "MAX_ENVIOS_RED_TELEFONO = 5"],
  [G, L, " || (x?.mia ?? 0) >= MAX_ENVIOS_RED_TELEFONO", ""],
  [G, L, "if ((x?.fallos ?? 0) >= MAX_FALLOS_DIA) return", "if (false) return"],
  [G, L, "q.alLlegar?.(); ", ""],
  [G, L, " and not r.salio_solo)", " and false)"],
  [G, L, " and (s.signed_out_at is null or s.salio_solo)", ""],
  [G, L, "f.conocido && (await esConocido(c, tel, fin, q.aparato))", "f.conocido"],
  [G, C, '"equipo_intentos"', '"equipo_otra"'],
  [G, 'apps/web/lib/perfil.ts', "salio_solo = coalesce(s.device = a.este, false)", "salio_solo = true"],
  [G, L, "REENVIO_SEG = 30", "REENVIO_SEG = 1"],
  [G, L, '  if (fin === "claim_call") return false;\n', ""],
  [G, L, "where u.phone = $1 and s.device", "where ($1 = $1) and s.device"],
  [G, L, "and b.lifted_at is null) limit 1", "and false) limit 1"],
  [G, L, " and not conocido and created_at > now() - interval '1 day'", " and created_at > now() - interval '1 day'"],
  [G, C, "{ aparato: await dispositivo(false), ip: await ipCliente(),", '{ aparato: "x", ip: null,'],
  [G, C, 'sameSite: "lax", httpOnly: true, secure: await cookieSegura() });\n  return n;', 'sameSite: "lax", secure: await cookieSegura() });\n  return n;'],
  [G, 'apps/web/lib/banco-cobro.ts', 'export async function gastarCodigoBanco(', 'export const otraForma = async (t: string) => (await import("./codigos")).huellaCodigo(t, "1");\nexport async function gastarCodigoBanco('],
  [G, C, '  return consumirCodigo(c, tel, "claim_call", codigo);', '  await c.query("update otp_codes set used_at = now() where phone = $1", [tel]);\n  return "ok";'],
  [G, 'apps/web/lib/perfil.ts', '    const v = await consumirCodigo(c, tel, "phone_change", String(codigo ?? ""));\n    if (v !== "ok") return v;', '    const v = await consumirCodigo(c, tel, "phone_change", String(codigo ?? ""));\n    if (v !== "ok") throw new Error(v);'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
