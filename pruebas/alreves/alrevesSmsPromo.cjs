// Prueba al revés del interruptor de los SMS de promoción (decisión del fundador, 10 dic; migración 0320, lib/sms/index.ts). El guardián nuevo:
// smsPromoConInterruptor (la clave apagada de fábrica en Configuración › Avisos y canales; la lista de plantillas de promoción y el check del grupo mkt;
// sms_promo_cortado pregunta el interruptor; enviarSms lo pregunta ANTES de encolar e intentar ANTES de reclamar; cada enviarSms con su plantilla; el aviso
// «sin_promo»; la campaña por SMS en la lista; Mi cuenta › Avisos dice la verdad). Solo textos (sin base): cada caso siembra un defecto de la clase y el
// guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// De punta a punta: pruebas/e2e/sms9p.cjs.
// Uso: node pruebas/alreves/alrevesSmsPromo.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const M = 'packages/db/migrations/0320_sms_promociones.sql', S = 'apps/web/lib/sms/index.ts', A = 'apps/web/lib/avisos.ts', MA = 'apps/web/lib/mandao-avisos.ts';
const CO = 'apps/web/lib/sms/codigo.ts', CC = 'apps/web/lib/crecimiento/comun.ts', UA = 'apps/web/app/(app)/cuenta/avisos/Avisos.tsx', UP = 'apps/web/app/(app)/cuenta/avisos/page.tsx';
const NV = 'apps/web/lib/novedades.ts', G = 'smsPromoConInterruptor';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) La base: el interruptor, la lista y la pregunta.
  [G, 'el interruptor viene ENCENDIDO de fábrica', M, "('sms_promociones', 0, 1, 0, ", "('sms_promociones', 0, 1, 1, ", true],
  [G, 'el interruptor en otra sección (no en Avisos y canales)', M, "'{\"es\":\"1 = salen · 0 = apagados\",\"en\":\"1 = sent · 0 = off\"}', 'avisos',", "'{\"es\":\"1 = salen · 0 = apagados\",\"en\":\"1 = sent · 0 = off\"}', 'crecimiento',", true],
  [G, 'el interruptor no se cambia en Configuración (solo lectura)', M, '    true, null, null, 967)', "    false, '{\"es\":\"x\",\"en\":\"x\"}', null, 967)", true],
  [G, 'la campaña por SMS fuera de la lista de promoción', M, "where key in ('mkt_campana_sms', ", "where key in (", true],
  [G, 'invitar a reclamar un negocio fuera de la lista', M, "'reclamar_invita', ", '', true],
  [G, 'pedir reseña fuera de la lista', M, "'resena_pedir', ", '', true],
  [G, 'un recordatorio de la prueba Pro fuera de la lista', M, "'pro_d20', ", '', true],
  [G, 'el grupo mkt con SMS no queda de promoción', M, "update notif_templates set sms_promo = true where grp = 'mkt' and sms and not sms_promo;\n", '', true],
  [G, 'sin el check que obliga al grupo mkt con SMS', M, "check (grp <> 'mkt' or not sms or sms_promo) not valid", "check (true) not valid", true],
  [G, 'sms_promo_cortado sin mirar el interruptor', M, "select coalesce(cfg_int('sms_promociones'), 0) = 0\n       and ", 'select ', true],
  [G, 'sms_promo_cortado solo mira la lista (una plantilla mkt nueva con SMS se cuela)', M, '(select (t.sms_promo or (t.grp = \'mkt\' and t.sms)) and t.grp', '(select (t.sms_promo) and t.grp', true],
  [G, 'sms_promo_cortado corta también lo crítico', M, " and t.grp <> 'crit' from notif_templates t", ' from notif_templates t', true],
  [G, 'sms_promo_cortado corta el código para entrar', M, "if p_tpl is null or p_tpl = 'cuenta_codigo' then return false; end if;", 'if p_tpl is null then return false; end if;', true],
  [G, 'sms_promo_cortado lanza si falta la clave (sin su excepción)', M, "  exception when others then\n    v := p_tpl in ('mkt_campana_sms', 'rec_negocio', 'reclamar_invita', 'resena_pedir', 'pro_d20', 'pro_d25', 'pro_ultimo') or p_tpl like 'mkt\\_%';\n", '', true],
  [G, 'sms_promo_cortado ante un error corta todo', M, "    v := p_tpl in ('mkt_campana_sms', 'rec_negocio', 'reclamar_invita', 'resena_pedir', 'pro_d20', 'pro_d25', 'pro_ultimo') or p_tpl like 'mkt\\_%';", '    v := true;', true],
  [G, 'sms_promo_cortado puede devolver null', M, '  return coalesce(v, false);', '  return v;', true],
  // (2) El único punto que corta.
  [G, 'enviarSms no pregunta el interruptor', S, '    if (await promoCortada(x.tpl ?? null)) return { id: null, estado: "sin_promo" };\n', '', true],
  [G, 'enviarSms pregunta DESPUÉS de encolar', S, '    if (await promoCortada(x.tpl ?? null)) return { id: null, estado: "sin_promo" };\n    const baja = await hashEnBaja(huella(tel), x.origen);',
    '    const baja = await hashEnBaja(huella(tel), x.origen);', true],
  [G, 'intentar manda lo de promoción que ya estaba en la cola', S, '  if (pr?.tpl && (await promoCortada(pr.tpl))) return cortarPromo(id);\n', '', true],
  [G, 'si la base no contesta, se corta TODO (también el código para entrar)', S, '  } catch { /* la base no contestó: decide la lista fija */ }\n  return promoFija(tpl);', '  } catch { return true; }\n  return true;', true],
  [G, 'si la base devuelve null, se corta todo', S, '    if (v === true || v === false) return v;', '    return v !== false;', true],
  [G, 'si la base no contesta, no se corta nada (la promoción se cuela)', S, '  return promoFija(tpl);\n}', '  return false;\n}', true],
  [G, 'el código para entrar en la lista fija', S, 'const NUNCA_PROMO = new Set(["cuenta_codigo"]);', 'const NUNCA_PROMO = new Set<string>([]);', true],
  [G, 'la lista fija pierde pedir reseña', S, '"reclamar_invita", "resena_pedir", "pro_d20"', '"reclamar_invita", "pro_d20"', true],
  [G, 'la lista fija sin «mkt_»', S, 'PROMO_FIJA.has(tpl) || tpl.startsWith("mkt_");', 'PROMO_FIJA.has(tpl);', true],
  [G, 'intentar lee la plantilla fuera de try (una fila tumba el barrido)', S, "  try { pr = (await db().query<{ tpl: string | null }>", "  pr = (await db().query<{ tpl: string | null }>", true],
  [G, 'una fila que falla corta el barrido', S, '  for (const x of L) { try { await intentar(x.id); } catch { /* se salta */ } intentos++; }', '  for (const x of L) { await intentar(x.id); intentos++; }', true],
  [G, 'promoCortada decide en la app (una lista fija) y no en la base', S, 'select sms_promo_cortado($1) as v', "select $1 = 'mkt_campana_sms' as v", true],
  [G, 'cortarPromo deja el aviso como estaba', S, "    await db().query(`update notifications set sms_status = 'sin_promo' where sms_id = $1::bigint and sms_status in ('pendiente', 'pruebas', 'enviado', 'sin_proveedor')`, [id]);\n", '', true],
  [G, 'cortarPromo cierra sin su motivo', S, "error_code = 'promo_apagado'", "error_code = null", true],
  // (3) Cada enviarSms con su plantilla.
  [G, 'un SMS del Mandao sin su plantilla', MA, 'const sms = { tel, ciudad, tpl: "mandao_link", texto:', 'const sms = { tel, ciudad, texto:', true],
  [G, 'el código para entrar sin su plantilla', CO, 'tpl: negocio ? "traspaso_codigo" : "cuenta_codigo", origen: { kind: "codigo",', 'origen: { kind: "codigo",', true],
  [G, 'un SMS nuevo por fuera, sin plantilla', NV, 'import "server-only";', 'import "server-only";\nexport async function promoPorFuera(tel: string) { await (await import("./sms")).enviarSms({ tel, texto: "Oferta de hoy", origen: { kind: "telefono" } }); }', true],
  // (4) El aviso dice la verdad.
  [G, 'el aviso del SMS cortado dice «en modo pruebas»', A, '  const anotar = () => pruebas && !sinPromo', '  const anotar = () => pruebas', true],
  [G, 'el estado sin_promo no llega al aviso', A, ', sin_promo: "sin_promo", baja: "baja" };', ', baja: "baja" };', true],
  // (5) La campaña por SMS con una plantilla de la lista.
  [G, 'la campaña por SMS con otra plantilla', CC, 'sms: "mkt_campana_sms"', 'sms: "mkt_campana_texto"', true],
  // (6) Mi cuenta › Avisos.
  [G, 'Novedades promete SMS con el interruptor apagado', UA, 'smsPromo ? E2("APAGADO DE FÁBRICA · NUNCA DE NOCHE · CON TOPE POR SEMANA", "OFF BY DEFAULT · NEVER AT NIGHT · WEEKLY LIMIT")\n      : E2("APAGADO DE FÁBRICA · SIN SMS · NUNCA DE NOCHE · CON TOPE POR SEMANA", "OFF BY DEFAULT · NO TEXTS · NEVER AT NIGHT · WEEKLY LIMIT")',
    'E2("APAGADO DE FÁBRICA · NUNCA DE NOCHE · CON TOPE POR SEMANA", "OFF BY DEFAULT · NEVER AT NIGHT · WEEKLY LIMIT")', true],
  [G, 'la pantalla supone el interruptor en vez de leerlo', UP, 'smsPromo={cfg.sms_promociones === 1}', 'smsPromo={false}', true],
  // (7) Panel › Pedidos › Pedir reseña.
  [G, 'Pedir reseña promete el SMS sin preguntar al interruptor', 'apps/web/app/panel/Pedidos.tsx', ': z.sms ? E2(`${n1} recibe «¿Cómo estuvo?» en su campana y, si no abre la app, por SMS.`', ': E2(`${n1} recibe «¿Cómo estuvo?» en su campana y, si no abre la app, por SMS.`', true],
  [G, 'el estado de Pedir reseña supone el SMS', 'apps/web/lib/resena-pedir.ts', "select not sms_promo_cortado('resena_pedir') as sms,", 'select true as sms,', true],
  // Controles: no deben caer.
  [G, 'control: un comentario más en lib/sms', S, 'import { simularEnvio } from "./simulador";', 'import { simularEnvio } from "./simulador"; // control', false],
  [G, 'control: El Compa sigue sin plantilla (contesta a quien escribió)', 'apps/web/lib/compa/canales.ts', 'const s = await enviarSms({ tel: o.tel, texto, origen: { kind: "compa", id: conf ? `${CONFIRMA_STOP}:${o.inboundId}` : id }, ciudad: o.ciudad, de: o.n.address, venceSeg: conf ? 300 : null });',
    'const s = await enviarSms({ tel: o.tel, texto, origen: { kind: "compa", id: conf ? `${CONFIRMA_STOP}:${o.inboundId}` : id }, ciudad: o.ciudad, de: o.n.address, venceSeg: conf ? 300 : null }); // control', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada defecto de la clase lo caza el guardián de los SMS de promoción (0320)');
  for (const [g, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
