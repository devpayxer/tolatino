// Prueba al revés del guardián fogonSinSobreventa (26 dic, F-2: el motor del Fogón).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'fogonSinSobreventa';
const D = 'packages/db/migrations/', M = `${D}1400_fogon_venta_y_cantidad.sql`, ML = `${D}1402_fogon_liquidacion.sql`, F = 'apps/web/lib/fogon.ts', V = 'apps/web/lib/fogon-avisar.ts', P = 'apps/web/lib/fogon-panel.ts', Q = 'apps/web/lib/fogon-liquidacion.ts', N = 'apps/web/lib/fogon-enlace.ts', B = 'apps/web/lib/barrido.ts', C = 'apps/web/lib/fogon-cerrar.ts', T = 'apps/web/lib/pedido-tarde-comun.ts';
const { archivoUltimaFn: U } = require('../lib/ultima-fn.cjs');
const casos = [
  [M, 'check (apartado + vendido <= hay)', 'check (apartado >= 0)'],
  [U('fogon_apartar'), 'from fogon_productos where id = any(v_p) order by id for no key update', 'from fogon_productos where id = any(v_p)'],
  [U('fogon_apartar'), 'ahora := clock_timestamp()', 'ahora := now()'],
  [U('fogon_apartar'), 'ahora >= f.cierra_at', 'false'],
  [U('fogon_apartar'), 'ya + p_unidades > f.tope_persona', 'false'],
  [U('fogon_apartar'), 'when viejo.lineas = p_lineas and viejo.modo = p_modo then least(viejo.expires_at, ', 'when viejo.lineas = p_lineas and viejo.modo = p_modo then greatest(viejo.expires_at, '],
  [U('fogon_apartar'), 'else least(viejo.expires_at, ahora + make_interval(mins => f.reloj_min))', 'else viejo.expires_at'],
  [U('fogon_soltar'), "and coalesce(pagando_hasta, '-infinity') <= clock_timestamp()", ''],
  [U('fogon_pagando'), "<> p_llave then return 'otro'", "<> p_llave then return 'si'"],
  [U('fogon_vender'), 'o.user_id = a.user_id', 'true'],
  [U('operations_fogon_vuelve'), 'and vuelto_at is null for update', 'for update'],
  [U('fogon_ofrecer'), 'order by e.created_at, e.id limit', 'order by e.cant limit'],
  [F, 'await conTurno(() => guardar())', 'await conTurno(() => otra())'],
  [F, 'comision(db(), "fog", K.sub)', 'comision(db(), "ped", K.sub)'],
  [F, 'precioVistoVale(p.visto, precio)', 'true'],
  [F, 'await c.query(`select fogon_vender(', 'await pasarela.intento(pi); await c.query(`select fogon_vender('],
  [P, "set estado = 'cancelada'", "set estado = 'cerrada'"],
  [ML, 'operation_id   bigint primary key references operations(id)', 'operation_id   bigint not null references operations(id)'],
  [U('fogon_por_pagar'), "then 'reclamo'", 'then null'],
  [U('fogon_por_pagar'), "h.status = 'answered' and coalesce(h.reply_at, h.updated_at) > now() - interval '24 hours'", "h.status = 'answered'"],
  [U('fogon_por_pagar'), "(r.status = 'pending' and r.manual_at is null or", "(r.status = 'pending' or"],
  [U('fogon_anotar_reversas'), '(r.manual_at is not null or r.outside_at is not null)', 'false'],
  [Q, '|| NO_ES_RESPUESTA.has(codigo);', ';'],
  [P, "not exists (select 1 from notif_once n where n.key = case when f.cancelada_equipo then 'cx_equipo:' else 'enc_cx_neg:' end || o.id || ':' || o.user_id)", 'false'],
  [P, 'turnos = await W.ofrecerEn(c, id, min)', 'turnos = []'],
  [U('fogon_liquidacion_pedidos_antes'), 'fogon_terminado(new.operation_id) is not true then raise', 'false then raise'],
  [U('fogon_anotar_reversas'), 'x.neto_cents - m.neto - coalesce(v.ya, 0) > 0', 'x.neto_cents - m.neto > 0'],
  [Q, 'if (s.vieja && !(await preguntar(s))) return false;', ''],
  [Q, 'and not fogon_frenado(l.business_id)', ''],
  [Q, '`fog-rev-${id}`', '`fog-rev-${Date.now()}`'],
  [N, 'huella(t), para, por]', 't, para, por]'],
  [U('fogon_tomar'), "if a.user_id is not null then r := 'otro'", "if false then r := 'otro'"],
  // Integración, 26 dic: dinero movido en otro sitio del mismo archivo.
  [F, 'export async function pagarFogon(', 'export async function capturarYa(pi: string, n: number) { return pasarela.capturarPlataforma(pi, n); }\nexport async function pagarFogon('],
  [F, 'export async function pagarFogon(', 'export async function otroCobro(x: never) { return pasarela.retenerPlataforma(x); }\nexport async function pagarFogon('],
  [Q, 'export async function revertir(', 'export async function pagarAhora(n: number, d: string) { return pasarela.transferir({ centavos: n, destino: d } as never); }\nexport async function revertir('],
  [Q, 'export async function fogonCobros(', 'export async function quitar(tr: string, n: number) { return pasarela.revertirTransferencia(tr, n, `x-${Date.now()}`); }\nexport async function fogonCobros('],
  [P, 'export async function cerrarVenta(', 'export async function devolverUno(b: string, n: string, u: string) { return cancelarAceptadoNegocio({ negocio: b, numero: n, userId: u, motivo: "otro", texto: "x", puedeDrive: false }); }\nexport async function cerrarVenta('],
  [P, 'export async function cerrarVenta(', 'export async function porElEquipo(u: string, n: string) { return cancelarDeVentaEquipo(u, n, { m: "otro", t: null }); }\nexport async function cerrarVenta('],
  [V, 'if (!t.ok) return t;', ''],
  [V, "and o.status = 'confirmed' join fogon_horas h on h.id = a.hora_id\n      where v.id", 'join fogon_horas h on h.id = a.hora_id\n      where v.id'],
  [V, ', unaVez: `fog_aviso:${id}`', ''],
  [U('fogon_avisos_antes'), "if not found or f.business_id <> new.business_id then", 'if not found then'],
  [U('fogon_avisos_antes'), "if not new.al_cancelar and (select count(*) from fogon_avisos a where a.fogon_id = f.id and not a.al_cancelar) >= cfg_int('fogon_aviso_max') then", 'if false then'],
  [P, 'if (msj && !msj.ok) return msj;', ''],
  [P, 'const r = await txAcceso({ negocio }, async (c)', 'const r = await tx(async (c)'],
  [P, '!notaLinea(t, 500).ok', 'false'],
  ['apps/web/lib/consulta-pasarela.ts', '|| tabla === "fogon_reversas") ? await txAcceso({ sistema: "fogon" }, leer)', '|| tabla === "fogon_reversas") ? await leer(db())'],
  ['apps/web/lib/fogon-cliente.ts', "and n.created_at > now() - interval '24 hours'", ''],
  ['apps/web/lib/fogon-cliente.ts', 'and negocio_recibe(b.id) as ciudad', 'as ciudad'],
  ['pruebas/e2e/_fogon.cjs', "process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP'); DA.db()", 'DA.db()'],
  ['apps/web/lib/pedido-tarde-comun.ts', ' and not ${RECOGE_FOGON} and not camion_espera(o.id))', ' and not camion_espera(o.id))'],
  ['apps/web/lib/pedido-tarde-comun.ts', "or ${RECOGE_FOGON} and o.status = 'confirmed' and now() >= ${PROMETIDA_SQL} or", 'or'],
  [B, '["fogonLiquidar"', '["otraCosa"'],
  [U('operations_fogon_recoge'), 'e.fecha < (now() at time zone zona_ciudad(new.city_id))::date', 'true'],
  [T, '(f.cancelada_equipo or not exists (select 1 from operation_encargos te', '(true or not exists (select 1 from operation_encargos te'],
  [T, "f.estado = 'cancelada' and ${VUELVE_AL_CANCELAR_SQL}", 'false'],
  [C, 'if (r.ya) return no(', 'if (false) return no('],
  [P, 'if (n) return no(', 'if (false) return no('],
  [P, 'and ${VUELVE_AL_CANCELAR_SQL} and (', 'and ('],
  [C, 'if (o.disputa) return no(', 'if (false) return no('],
  [C, 'if (o.ayuda) return', 'if (false) return'],
  [C, 'if (r.ok) await avisarEntregadoDespues(o0.id);', ''],
  [C, 'if (!s.puede("tx", "aprobar"))', 'if (!s.puede("tx", "ver"))'],
  [C, 'if (await esSuNegocio(db(), s.id, o.biz))', 'if (false)'],
  ['apps/web/app/panel/acciones-fogon.ts', 'accesoPanel(a.negocio.id, "pay"))) return { ok: false, mensaje: { es: "Cerrar', 'accesoPanel(a.negocio.id, "ord"))) return { ok: false, mensaje: { es: "Cerrar'],
  ['apps/web/lib/disputas.ts', 'o.con === "negocio" || o.con === "equipo"', 'false'],
];
let bien = 0, total = 0;
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; } };
for (const [f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} al revés (${f.split('/').pop()}: ${a.slice(0, 50)})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
