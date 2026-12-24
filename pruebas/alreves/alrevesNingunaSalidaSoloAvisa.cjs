// Prueba al revés del guardián ningunaSalidaSoloAvisa (S-82, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'ningunaSalidaSoloAvisa', L = 'apps/web/lib/', P = L + 'encendido-pendiente.ts', D = L + 'devolucion-sola.ts', F = L + 'citas-flujo.ts', S = L + 'citas-salidas.ts';
let bien = 0, total = 0;
const casos = [
  [F, 'const L = await saldar(llaveSalida(numero)); await avisarCliente(numero, "cita_no"', 'const s = await soltarRetencion(o.id, {} as never), L = await saldar(llaveSalida(numero)); await avisarCliente(numero, "cita_no"', 'por su cuenta'],
  [P, 'salidas: 3 },', 'salidas: 4 },', 'solo encoge'],
  [P, '{ archivo: "viajes"', '{ archivo: "citas-flujo", dueno: "X", categorias: ["NEG-BELL"], salidas: 1 },\n  { archivo: "viajes"', 'solo encoge'],
  [P, '["NEG-NOCHE"]', '[]', 'no se deja leer'],
  [L + 'viajes.ts', 'await soltarRetencion(', 'await otra(', 'baja su número'],
  ['apps/web/app/admin/acciones-catalogo.ts', 'if (faltan.length) return E2(', 'if (false) return E2(', 'se podría encender'],
  [F, "returning o.id, o.number), d as (${SE_DEBE_SQL(\"$4\")}) select", 'returning o.id, o.number) select', 'en la misma sentencia'],
  [F, 'if (!ok) await seDebe(c, {', 'if (!ok) void ({', 'el rechazo del negocio'],
  [S, 'o.held) await seDebe(c, {', 'o.held) void ({', 'no escribe su deuda dentro de la transacción'],
  [S, '  await dicho(llaveSalida(x.number));\n', '', 'la da por dicha'],
  [S, 'if (o.decide && !o.visto) {', 'if (false) {', 'se devolvería sola'],
  [S, "h.status in ('answered', 'resolved'))`;", "h.status = 'answered')`;", 'contaría como silencio'],
  [S, "h.reason <> 'noatendio' and h.agreed_state", "h.reason <> 'noatendio' and h.status in ('open', 'escalated') and h.agreed_state", 'contaría como silencio'],
  [F, 'yaDijeron(o.det) === "si") return no(', 'false) return no(', 'se quedaría el depósito'],
  [F, 'if (!(await negocioDiceQueNo(c, o.id))) return { ok: true };', '', 'no lo pasaría al equipo'],
  [S, 'if ((callan && o.v === 1 && o.hay) || o.held)', 'if ((callan && o.hay) || o.held)', 'se devolvería sola'],
  [S, '  const L = await saldar(llaveSalida(x.number)), t =', '  await soltarRetencion(x.id, {} as never);\n  const L = await saldar(llaveSalida(x.number)), t =', 'por su cuenta'],
  [L + 'pedidos.ts', 'if (!enc) await seDebe(c, {', 'if (!enc) void ({', 'el pedido que venció'],
  [L + 'pedidos.ts', 'if (paso === "rechazar" && !o.enc) await seDebe(c, {', 'if (paso === "rechazar" && !o.enc) void ({', 'que rechazó el negocio'],
  [L + 'pedidos.ts', 'await seDebe(c, { opId: o.id, idem: llaveSalida(numero), motivo: { es: "El cliente canceló', 'void ({ opId: o.id, idem: llaveSalida(numero), motivo: { es: "El cliente canceló', 'que canceló el cliente'],
  [L + 'pedidos.ts', 'const k = llaveSalida(numero), L = await saldar(k)', 'await soltarRetencion(r.op, {} as never); const k = llaveSalida(numero), L = await saldar(k)', 'por su cuenta'],
  [L + 'mercado.ts', 'await seDebe(c, { opId: o.id, idem: llaveSalida(numero), motivo: { es: "El mercado no puede', 'void ({ opId: o.id, idem: llaveSalida(numero), motivo: { es: "El mercado no puede', '«El mercado no puede» no escribe su deuda'],
  [L + 'mercado.ts', 'const L = await saldar(llaveSalida(numero)), n = dineroNegocio(L)', 'const L = [await soltarRetencion(o.id, SWEEP)] as DevCancelar[], n = dineroNegocio(L)', 'suelta la retención por su cuenta'],
  [L + 'mercado.ts', 'await dicho(llaveSalida(numero));\n        };', 'void 0;\n        };', '«El mercado no puede» no dice y anota'],
  [L + 'mercado.ts', 'debe as (${SE_DEBE_SQL(`$${v.length + 1}`)})', 'debe as (select $${v.length + 1}::jsonb)', 'que venció no escribe su deuda'],
  [L + 'mercado.ts', 'const L = await saldar(llaveSalida(x.number));', 'const L = [await soltarRetencion(x.id, SWEEP)] as DevCancelar[];', 'suelta la retención por su cuenta'],
  [L + 'mercado.ts', 'await dicho(llaveSalida(x.number));', '', 'que venció no escribe su deuda'],
  [L + 'mercado.ts', 'await seDebe(c, { opId: x.id,', 'void ({ opId: x.id,', 'que canceló el cliente no escribe su deuda'],
  [L + 'mercado.ts', 'if (await avisarSuDinero(k, L)) await dicho(k);', '', 'que canceló el cliente no escribe su deuda'],
  [L + 'mercado.ts', 'await seDebe(c, { opId, idem, motivo: { es: "El mercado no tenía', 'void ({ opId, idem, motivo: { es: "El mercado no tenía', 'se cierra sin nada no escribe su deuda'],
  [L + 'mercado.ts', '  if (!NADIE_ABRIO(o)) await deberMercado(c, opId);', '', 'cancelar uno aceptado, o no poder llevarlo'],
  [L + 'mercado.ts', '  if (!NADIE_ABRIO(o)) await deberMercado(c, opId);', '  await deberMercado(c, opId);', 'cancelar uno aceptado, o no poder llevarlo'],
  [L + 'mercado.ts', '  await soltarDeMas(opId);\n  if (idem)', '  if (idem)', 'con lo de más ya suelto'],
  [L + 'mercado.ts', 'cobro_en_duda(p.id) is not null) and not ${DEL_EQUIPO_SQL}', 'cobro_en_duda(p.id) is not null)', 'nunca lo que el equipo ya resolvió'],
  [L + 'mercado.ts', "const SALIDA_SQL = `(o.kind = 'market_order' and not o.mayoreo and", "const SALIDA_SQL = `(o.kind = 'market_order' and", 'nunca de mayoreo'],
  [L + 'mercado.ts', 'if (z.st === "done" && z.deben.length) await', 'if (false) await', 'se abre otra vez'],
  [L + 'mercado.ts', '  await saldarSalida(o.id, {', '  void ({', 'mientras se aprobaba el peso'],
  [L + 'mercado.ts', '    await saldarSalida(x.op);', '    await soltarDeMas(x.op);', 'la reparación no escribe la deuda'],
  [L + 'mercado.ts', '${COBRADO_SIN_VOLVER} and not ${DEL_EQUIPO_SQL}', '${COBRADO_SIN_VOLVER}', 'toca lo que el equipo ya resolvió'],
  [L + 'mercado.ts', '      await yaToca(c, opId);', '', 'espera su turno'],
  [L + 'mercado.ts', '  await soltarDeMas(opId);\n  if (idem)', '  await soltarSuelta("pi", {} as never); await soltarDeMas(opId);\n  if (idem)', 'en un lugar nuevo'],
  [L + 'pedido-cancelar.ts', 'if (o.merc) await dicho(llaveDeuda(o.id));', '', 'lo repetiría el barrido'],
  [L + 'encargo-no-entregado.ts', ': llaveDeuda(op);', ': llaveSegun(op, o.kind);', 'lo repetiría el barrido'],
  [D, "case when p.status = 'released' and p.failure_code is not distinct from 'soltar' then 'held' else p.status end as st", 'p.status as st', 'contaría como suelta'],
  [D, 'idem: `${d.idem}-p${p.id}`', 'idem: d.idem', 'su propia llave'],
  [D, 'limit 1`, [p.id, d.op])).rowCount) throw new Disputada();', 'limit 1`, [p.id, d.op])).rowCount) return;', 'con el candado del cobro'],
  [D, 'p.disp || p.espera || p.mia || p.duda) continue', 'p.disp || p.mia || p.duda) continue', 'no se pide otra'],
  [D, ' - p.fuera - p.perd', ' - p.fuera', 'lo que devolvió el banco'],
  [D, '!deben.length && !viva ? "done"', '!deben.length ? "done"', 'no falta nada'],
  [L + 'disputas.ts', 'warning_closed: "won"', 'warning_closed: "lost"', 'sin contracargo'],
  [L + 'barrido.ts', '.barrerDeudas()', '.dicho("")', 'a medias'],
  [P, 'ENTORNO === "produccion" && PENDIENTE', 'false && PENDIENTE', 'cobraría un motor'],
  [P, '{ ...x, cuenta: null } : x', 'x : x', 'prometería un depósito'],
  [P, 'meta[k] != null && espera(archivo)', 'meta[k] === "" && espera(archivo)', 'no reconoce el cobro'],
  [P, 'trip: "viajes"', 'viaje: "viajes"', 'sin la marca'],
  [L + 'fiestas-reservas.ts', 'meta: { party: numero', 'meta: { fiesta: numero', 'sin la marca'],
  [L + 'viajes.ts', 'sinCobro("viajes", await contexto(c, negocio, ["NEG-TRANS"]))', 'await contexto(c, negocio, ["NEG-TRANS"])', 'sin pasar por sinCobro'],
  [L + 'envios.ts', 'sinCobro("viajes", await contexto(c, o.biz, ["NEG-TRANS"]))', 'await contexto(c, o.biz, ["NEG-TRANS"])', 'sin pasar por sinCobro'],
  [L + 'fiestas-publico.ts', 'enLugar("fiestas-reservas") ? 0 : ', '', 'la ficha promete el depósito'],
  [L + 'noche-reservas.ts', 'return sinCobro("noche-reservas", ', 'return (', 'sin pasar por sinCobro'],
  [L + 'pagos/pasarela.ts', 'if (metaSinCobro(x.meta)) return', 'if (false) return', 'retiene para un motor'],
  [L + 'disputas.ts', 'if (st !== "warning_closed") {', 'if (false) {', 'sin que el banco haya dicho'],
  [L + 'cobros.ts', 'if (c.debe && !c.tarde) return', 'if (false) return', 'devolver a mano'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${Z.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
