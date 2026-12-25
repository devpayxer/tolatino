// Prueba al revés del guardián salidaQueVio (0770, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'salidaQueVio', L = 'apps/web/lib/', RO = L + 'urgencia-ronda.ts', S = L + 'solicitudes.ts', M = 'packages/db/migrations/0770_salida_que_vio.sql', A = 'apps/web/app/(app)/emergencia/';
let bien = 0, total = 0;
const casos = [
  [M, "old.status in ('expired', 'lost') and new.status = 'sent'", 'true', 'la base deja mover'],
  [RO, 'item_id = $3::bigint, precio_visto_cents = $4::int where', 'item_id = $3::bigint where', 'ponerRonda guarda'],
  [S, 'x.item, k++, x.salida]', 'x.item, k++, f.visto?.hi]', 'pedirEm guarda'], // el precio lo pondría la pantalla
  [S, '    const sube = visto && subioEm(L, visto.hi);\n    if (sube) return subio(sube);\n    const city', '    const city', 'se para antes de crear nada'],
  [S, '      if (sube) return subio(sube);\n      await plazoEm', '      await plazoEm', 'pide el sí antes'],
  [RO, 'hi = Math.max(...P)', 'hi = Math.min(...P)', 'el más caro'],
  [RO, 'coalesce(least(t.precio_visto_cents, nullif(i.price_cents, 0)), 0)', 'coalesce(t.precio_visto_cents, i.price_cents)', 'el menor entre'], // si el negocio lo bajó, no le llega
  [S, 'i.name, ${SALIDA_EM} as cents,', 'i.name, i.price_cents as cents,', 'leído del destino después de ganar'],
  [S, ' and ($6::int is null or i.price_cents <= $6::int)', '', 'el techo se mira'],
  [S, 'punto, { ...de, techo })', 'punto, de)', 'sale sola a quien hoy pide más'],
  [S, '${SALIDA_EM}) as salida,', 'i.price_cents) as salida,', 'antes de aceptar'],
  [S, "::int, t.precio_visto_cents, i.price_cents) else i.price_cents end as precio", '::int, i.price_cents) else i.price_cents end as precio', '/pre enseña'],
  [S, '`i.template_id is null and item_sub', '`item_sub', 'por ser el más barato'], // el fallo de origen (AUT-75): la recuperación de $75 salía como remolque
  [S, ' and item_subcategoria(g.id) = item_subcategoria(i.id)', ' and false', 'por ser el más barato'],
  [S, ' and ${GRUA_SIN_MARCAR} end', ' end', 'por ser el más barato'],
  [S, 'ek, SOLO_DE(ek), punto.ciudad', 'ek, EMER_AUTO[ek]![2], punto.ciudad', 'por ser el más barato'], // un paso de corriente salía como gasolina
  [S, '!s.tpl && !!s.sub && ', '!!s.sub && ', 'la misma regla que candEm'],
  [L + 'oficios-publico.ts', 'gruaSinMarcarVale(s, gruas)', 'true', 'que no saldría'],
  [L + 'oficios.ts', '!gruaSinMarcarVale(s, gruas)', 'false', 'que no saldría'],
  [A + 'acciones.ts', ', visto: vistoEm(x.visto)', '', 'deja caer'],
  [A + 'EmergenciaAuto.tsx', 'visto: si ?? (o?.n ? { lo: o.lo, hi: o.hi } : null)', 'visto: null', 'el rango que enseñó'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); }
  catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `falló por otra cosa: ${Z[0] ?? String(e.stderr).slice(0, 160)}`]; }
  finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
let limpio = true; try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { limpio = false; console.log(String(e.stderr).slice(0, 900)); }
console.log(`${G} al revés: ${bien}/${total} · limpio después: ${limpio ? 'sí' : 'NO'}`); process.exit(bien === total && limpio ? 0 : 1);
