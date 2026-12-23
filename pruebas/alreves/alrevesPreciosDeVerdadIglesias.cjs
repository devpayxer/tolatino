// Prueba al revés de preciosDeVerdadIglesias (23 dic; guardianes/fragmentos/precios-de-verdad-iglesias.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/fe-precios.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'preciosDeVerdadIglesias', SV = 'apps/web/lib/servicios.ts', AC = 'apps/web/app/panel/acciones-servicios.ts', AN = 'apps/web/lib/admin-negocios.ts', CO = 'apps/web/lib/fe-comun.ts', PU = 'apps/web/lib/fe-publico.ts', SE = 'apps/web/lib/fe.ts',
  FI = 'apps/web/app/(app)/n/[id]/Fe.tsx', M = 'packages/db/migrations/1021_iglesias_precio_de_caja_y_piezas.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [SV, 'if (familia !== undefined && familia !== FAMILIA_DE_FORMA[forma])', 'if (false)', 'solo la puede usar'],
  [CO, '{ pcaja: "tienda", pieza: "fun" }', '{ pcaja: "misa", pieza: "fun" }', '«pcaja» en «misa»'],
  [SV, 'if (familia === "tienda" && forma !== "gratis")', 'if (familia === "tienda" && forma === "curso")', 'una tienda no guarda «don»'],
  [SV, '    a.fe = forma; return { ok: true, k: FE.formas[forma], a, cents };', '    a.dur = bi(x.dur, 40) ?? undefined; a.fe = forma; return { ok: true, k: FE.formas[forma], a, cents };', 'sin «cuándo» ni depósito'],
  [AC, 'p?.a, fun, familia)', 'p?.a, fun)', 'le dice a limpiarFe la familia'],
  [M, "and case forma when 'pcaja' then 'tienda'", "and case forma when 'pcaja' then 'culto'", 'fe_forma_cabe'],
  [M, "coalesce(new.deposit_cents, 0) <> 0 or new.is_extra", 'new.is_extra', 'items_fe_forma rechaza'],
  [M, 'create trigger items_fe_forma before insert or update', 'create trigger items_fe_forma before insert', 'nadie lo quita'],
  [M, 'create trigger negocio_fe_formas after update', '-- create trigger negocio_fe_formas after update', 'falta el disparador negocio_fe_formas'],
  [SE, 'if (r.sub && r.sub !== "tienda" && r.sub !== "fun") return r.sub;', '', 'primero la subcategoría del servicio'],
  [CO, 'if (!util.every((x) => ACTO.has(x) || TRAS_ACTO.has(x) || SANAR.has(x) || tipo(x))) return null;', '', 'es un producto'],
  [CO, 'if (SACR_ES.has(p0) || AYUDA_ES.has(p0)) return tipo(p0);', 'if (P.length === 1 && SACR_ES.has(p0)) return tipo(p0);', 'es un sacramento o una ayuda'],
  [CO, '&& !nombreSacro(x.name);', ';', 'se enseña como precio solo en una tienda'],
  [M, '(old.sell or not new.sell) and ', '', 'vuelve a encender'],
  [M, 'template_id, sell on items', 'template_id on items', 'nadie lo quita'],
  [M, 'or not fe_item_cabe(new.business_id', 'or not fe_forma_cabe(new.business_id', 'items_fe_forma rechaza'],
  [AC, "in ('pcaja', 'pieza') and not fe_item_cabe(", "in ('pcaja', 'pieza') and not fe_mal(", '«Mostrar» dice claro'],
  [AC, 'cents2 > 0 && (antes0?.cents !== cents2 ||', 'cents2 > 0 && (true ||', 'cambia solo con un precio'],
  [SE, '(forma === "curso" || forma === "don") && r.mixta', 'forma === "curso" && r.mixta', '«Apoyo al coro» en «tienda e iglesia» (a mano): sale como donativo y no se deja guardar así'],
  [CO, 'h.kind === "tienda" && !h.mixta)', 'h.kind === "tienda")', 'se enseña como precio solo en una tienda'],
  [CO, 'x.tipo === "tienda" && h.conCaja', 'x.tipo === "tienda" && h.kind === "tienda"', '«Medalla antigua» en «iglesia y tienda» (tienda): sale como donativo'],
  [SE, '  if (s) return s;', '', 'no lleva precio de caja'],
  [CO, 'return uno(R, true);', 'return null;', '«Intención de misa» es un sacramento'],
  [AC, "return no(\"Ese precio es de una tienda", "no(\"Ese precio es de una tienda", '«Mostrar» dice claro'],
  [AC, "and not fe_item_cabe(", "and fe_item_cabe(", '«Mostrar» dice claro'],
  [PU, 'cajaAlLeer(h, { ...x, k, fe: fe0, tipo }) ? "pcaja" : fe0', 'fe0', 'ficha, panel y 360'],
  [SV, 'fe && cajaAlLeer(fe,', 'fe && false && cajaAlLeer(fe,', 'ficha, panel y 360'],
  [AN, 'hFe && CFe.cajaAlLeer(hFe,', 'hFe && !CFe.cajaAlLeer(hFe,', 'ficha, panel y 360'],
  [M, "rep_countries jsonb not null default '[]'::jsonb", `rep_countries jsonb not null default '[{"p":"DO","a":5,"b":7}]'::jsonb`, 'nacen vacíos'],
  [FI, 'const pide = (s: SvcFePub) => !conPrecio(s) && (', 'const pide = (s: SvcFePub) => (', 'no pide fecha'],
  [FI, 'v: fp.lista ? E2("Sí, precio claro", "Yes, clear price") : E2("Pregunta el precio", "Ask for the price")', 'v: E2("Sí, precio claro", "Yes, clear price")', 'sale solo si hay lista'],
  [PU, 'lista: listaAl(h.preciosAl, servicios.filter(', 'lista: h.hoy && listaAl(h.hoy, servicios.filter(', 'sale de listaAl'],
  [SE, 's.rep_countries as paises', 's.rep_days as paises', 'nunca unos de fábrica'],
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
