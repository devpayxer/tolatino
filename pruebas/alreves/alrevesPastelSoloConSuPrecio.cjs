// Prueba al revés del guardián pastelSoloConSuPrecio (27 dic, C-7c: el pastel a la medida).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'pastelSoloConSuPrecio';
const { archivoUltimaFn: U } = require('../lib/ultima-fn.cjs');
const F = 'apps/web/lib/medida.ts', P = 'apps/web/lib/medida-panel.ts', E = 'apps/web/lib/medida-equipo.ts', A = 'apps/web/app/panel/acciones-medida.ts', M = 'packages/db/migrations/1431_pastel_a_la_medida.sql';
const casos = [
  [U('medidas_antes'), "coalesce(current_setting('tl.medida_paga', true), '') <> new.id::text then raise", 'false then raise'],
  [U('medidas_antes'), "if old.estado = 'pagada' then raise", 'if false then raise'],
  [U('medidas_antes'), 'and new.version <> old.version + 1 then', 'and false then'],
  [U('medidas_antes'), 'and medida_lleno(old.pastel_id, old.fecha))', ')'],
  [U('medidas_antes'), "if new.estado = 'pidiendo' and new.version > old.version then\n      perform medida_tope(new.user_id, new.id);", "if new.estado = 'pidiendo' and new.version > old.version then"],
  [U('medida_tope'), ">= cfg_int('medida_dia_max')", '>= 100000'],
  [U('medida_tope'), "perform pg_advisory_xact_lock(hashtextextended('medida:' || p_persona, 0));", ''],
  [F, 'if (!D0?.dias[0]?.horas.includes(m.hora))', 'if (false)'],
  [F, 'f as (update medida_fotos x set quitada_at = now() from v', 'f as (update medida_fotos x set quitada_at = now() from w'],
  [P, 'if (min && x.cents < min) return no(', 'if (false) return no('],
  [A, 'accesoPanel(id, parte)', 'accesoPanel(id, "ord")'],
  [A, 'const a = await entrar(negocio, "cat");', 'const a = await entrar(negocio);'],
  ['apps/web/lib/encargos-ciclo.ts', 'await P.alNegocio(id, "biz_med_pago"', 'void (id, "biz_med_pago"'],
  [U('medida_precios_antes'), 'new.version <> m.version then raise', 'false then raise'],
  [U('medida_precio_vigente'), 'and x.version = m.version', ''],
  [U('medida_precio_vigente'), 'order by p.id desc limit 1', 'order by p.cents limit 1'],
  [U('medida_pagar'), 'v.clave <> p_clave then raise', 'false then raise'],
  [U('medida_pagar'), 'or o.subtotal_cents <> v.cents', ''],
  [U('medida_pagar'), 'o.user_id is distinct from m.user_id or', ''],
  [U('medida_pagar'), 'perform encargo_candado(m.business_id, m.fecha);', ''],
  [M, 'new.answered_by is not null and medida_pagando(new.operation_id) then', 'new.answered_by is not null and medida_de(new.operation_id) then'],
  [M, "m.id = nullif(current_setting('tl.medida_paga', true), '')::uuid)", 'true)'],
  [M, "'aceptada', v.de, now());\n  end if;\n  perform set_config('tl.medida_paga', '', true);", "'aceptada', v.de, now());\n  end if;"],
  [M, 'before delete on medida_pastel_fotos for each row', 'before truncate on medida_pastel_fotos for each statement'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', '.test(r[2]!)))) ruta = { sec: "mod", sub: "pasteles"', '.test(r[2]!)))) ruta = { sec: "hoy", sub: "pasteles"'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', ': ord ? "entrada" : "sin")', ': "entrada")'],
  [P, 'if (que === "ajustes" || que === "sin") return', 'if (que === "sin") return'],
  [U('medida_foto_de'), "case when m.estado in ('pidiendo', 'precio') then m.business_id end", 'm.business_id'],
  [U('operations_fogon_recoge'), 'med := medida_de(new.id)', 'med := false'],
  [M, "mia := 'coalesce((select acceso_texto()) like ''sistema:%'', false) or", "mia := '(select acceso_ve_todo()) or"],
  [F, 'v.clave !== p.clave', 'false'],
  [F, 'm.user_id = $2::uuid for update of m`', 'true for update of m`'],
  [F, '|| !precioVistoVale(p.visto, precio)', ''],
  [F, 'total: K.total, subtotal: K.sub, pm', 'total: p.visto.total, subtotal: K.sub, pm'],
  [F, 'export async function retirar(', 'export async function cobrarYa(x: never) { return retenerPedido(x, x); }\nexport async function retirar('],
  [F, 'if ((await c.query<{ x: boolean }>(`select medida_lleno(', 'if ((await c.query<{ x: boolean }>(`select otra_cosa('],
  [F, '(await tomarFotoNueva(c, f, userId)) &&', 'true &&'],
  [F, "o.user_id = $2::uuid and o.status = 'confirmed' and o.mode = 'pickup' and (medida_de(o.id) or semana_de(o.id) or camion_de(o.id))`", "o.status = 'confirmed' and (medida_de(o.id) or semana_de(o.id) or camion_de(o.id))`"],
  [P, 'select k.intentos as n,', 'select k.cliente as c, k.intentos as n,'],
  [A, 'parte: "ord" | "cat" = "ord"', 'parte: "ord" | "cat" = "cat"'],
  [A, 'const a = await entrar(negocio);', 'const a = { negocio: { id: negocio }, yo: { id: "x" } };'],
  ['apps/web/lib/pedidos.ts', 'select medida_de($1::bigint) or semana_de($1::bigint) or camion_de($1::bigint) as si', 'select semana_de($1::bigint) or camion_de($1::bigint) as si'],
  ['apps/web/lib/fotos-privadas.ts', "medida_foto_de(m.id) f where m.owner_kind = 'medida'", "medida_foto_de(m.id) f where true"],
  [E, 's.puede("neg", "retirar")', 's.puede("neg", "ver")'],
  [E, 'if (await esSuNegocio(c, s.id, v.biz)) return SUYO;', ''],
  [E, 'await auditar(c,', 'await nada(c,'],
  [E, 'from medidas m join cities c on c.id = m.city_id left join operations', 'from medidas m join medida_datos dd on dd.medida_id = m.id join cities c on c.id = m.city_id left join operations'],
  ['apps/web/lib/barrido.ts', 'vaciarMedidas', 'nadaMedidas'],
];
let bien = 0, total = 0;
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; } };
for (const [f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replaceAll(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} al revés (${f.split('/').pop()}: ${a.slice(0, 50)})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
