// Prueba al revés de bordeSueltaLoBorrado (s1, 0311 · LAUNCH «Una foto borrada sigue en el borde de Cloudflare» y «La foto oculta por reportes sigue en
// el borde de Cloudflare»): todo camino que saca del almacén un archivo que puede ser público lo anota ANTES (encolarBorde) y le pide al borde que lo
// suelte DESPUÉS (purgarBordeYa); la purga (lib/borde.ts): solo lo público, idempotente, lotes de 100, sin llave no gasta, tope → agotada con aviso, el
// 429 no gasta, la dirección del simulador solo por origenDePruebas, el token nunca escrito; el barrido; la base (0311); el llavero y «Probar»; la
// dirección del simulador prohibida y pasada por servir.sh; Sistema › Salud; y la prueba fot-purga.
// Cada caso mete el defecto y el guardián tiene que fallar con SU mensaje; después se restaura y los guardianes quedan limpios.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'bordeSueltaLoBorrado';
const BO = 'apps/web/lib/borde.ts', PG = 'apps/web/lib/datos/purgar.ts', FR = 'apps/web/lib/fotos-revision.ts', AH = 'apps/web/lib/almacen-huerfanas.ts', FP = 'apps/web/lib/fotos-privadas.ts',
  FV = 'apps/web/lib/fotos-variantes.ts', FC = 'apps/web/lib/fotos-revision-copia.ts', BR = 'apps/web/lib/barrido.ts', MIG = 'packages/db/migrations/0311_purga_del_borde_s1.sql',
  NUEVO = 'apps/web/lib/zz-alreves-poda.ts', RT = 'apps/web/app/api/admin/llavero/route.ts', SJ = 'infra/comun/secretos.json', SV = 'pruebas/servir/servir.sh', SS = 'apps/web/app/admin/SistemaSalud.tsx', LP = 'apps/web/lib/llaves-probar.ts', E2E = 'pruebas/e2e/fot-purga.cjs';
const ANTES = 'sin anotar antes su dirección para el borde de Cloudflare', DESPUES = 'no se le pide al borde de Cloudflare que lo suelte después';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // (1) Cada camino que borra: sin anotar antes, sin pedir después, pedir ANTES de borrar, una llave «privada» sin serlo.
  [PG, '    const borde = await encolarBorde([clave, ...clavesVariantes(clave, f.w, f.var_widths)], "cuenta");\n', '    const borde: string[] = [];\n', ANTES],
  [PG, '    purgarBordeYa([...borde, ...(f.w != null ? await encolarBorde(clavesVariantes(clave, f.w, f.var_widths), "cuenta") : [])]);\n', '', DESPUES],
  [FR, '    const borde = await encolarBorde([clave, ...clavesVariantes(clave, f.w, hechos)], "ocultar");\n', '    const borde: string[] = [];\n', ANTES],
  [AH, '    const borde = await encolarBorde([clave], "ocultar");\n', '    const borde: string[] = [];\n', ANTES],
  [AH, '            await borrarObjeto(x.clave);\n            purgarBordeYa(borde);\n', '            await borrarObjeto(x.clave);\n', DESPUES],
  [FP, '  const borde = publica ? await encolarBorde([publica, ...clavesVariantes(publica, f.w, f.var_widths)], "privada") : [];\n', '  const borde: string[] = [];\n', ANTES],
  [FV, '      await Promise.all(vs.map((v) => borrarObjeto(claveVariante(uuid, v.width)).catch(() => undefined)));\n      purgarBordeYa(borde);\n',
    '      purgarBordeYa(borde);\n      await Promise.all(vs.map((v) => borrarObjeto(claveVariante(uuid, v.width)).catch(() => undefined)));\n', DESPUES],
  [FC, '    // borde: privado — la copia de revisión vive en privado/rev/ (llaveRevision): nunca se sirve por /medios/.\n', '', ANTES],
  [BR, '        ["almacenHuerfanas", async () => (await import("./almacen-huerfanas")).barrerHuerfanas()],\n',
    '        ["almacenHuerfanas", async () => (await import("./almacen-huerfanas")).barrerHuerfanas()],\n        ["podar", async () => { const { borrarObjeto } = await import("./medios"); await borrarObjeto("n/x.jpg"); }],\n', ANTES],
  // (2) La purga misma.
  [BO, 'const PUBLICA = new RegExp(`^(?:n/${UUID}', 'const PUBLICA = new RegExp(`^(?:(?:n|privado/[a-z]+)/${UUID}', 'solo se anota lo público de n/'],
  [BO, ' on conflict (path) where state = \'pendiente\' do update set next_at = greatest(edge_purges.next_at, excluded.next_at)', '', 'encolarBorde es idempotente'],
  [BO, 'export const LOTE_CF = 100;', 'export const LOTE_CF = 500;', 'los lotes de la purga son de LOTE_CF = 100'],
  [BO, '  if (!k || !S.length) { out.sinLlave = true; return out; }', '  if (!S.length) { out.sinLlave = true; return out; }', 'sin las llaves de Cloudflare no se toma nada'],
  [BO, "then 'agotada' else 'pendiente' end", "then 'pendiente' else 'pendiente' end", 'al tope queda «agotada»'],
  [BO, '    } else if (r.limite) {', '    } else if (false && r.limite) {', 'el límite de Cloudflare (429) no gasta intento'],
  [BO, 'unaVez: `borde_sin_purgar:${ultima}:${gu}`', 'unaVez: undefined', 'las agotadas avisan a los Admins una vez'],
  // Revisión de 41f2c1c0: (5) un camino nuevo que borra; un encolarBorde de OTRA llave cerca; la purga de después que no pide lo anotado.
  [NUEVO, null, 'import { borrarObjeto } from "./medios";\nexport async function podarFoto(clave: string) {\n  await borrarObjeto(clave);\n}\n', ANTES],
  [AH, '            const borde = await encolarBorde([x.clave], "huerfana");\n', '            const borde = await encolarBorde([x.otra], "huerfana");\n', 'lo que se anota para el borde no es lo que se borra'],
  [FR, '    const borde = await encolarBorde([clave, ...clavesVariantes(clave, f.w, hechos)], "ocultar");\n', '    const borde = await encolarBorde([f.url], "ocultar");\n', 'lo que se anota para el borde no es lo que se borra'],
  [AH, '    await borrarObjeto(clave);\n    purgarBordeYa(borde);\n', '    await borrarObjeto(clave);\n    purgarBordeYa([]);\n', 'la purga de después no pide lo que se anotó'],
  // (2) y (3): la generación, los borrados abiertos, el orden; (1) revivir las agotadas; (4) Salud sin llave.
  [BO, ', gen = edge_purges.gen + 1,\n', ',\n', 'anotar otra vez una dirección pendiente sube su generación'],
  [BO, 'from unnest($1::text[]) r order by r\n', 'from unnest($1::text[]) r\n', 'encolarBorde anota en orden de ruta'],
  [BO, 'from unnest($1::bigint[], $3::int[]) as c(id, gen) where e.id = c.id and e.gen = c.gen and e.state = \'pendiente\'`, [ids, S, gens]', 'from unnest($1::bigint[], $3::int[]) as c(id, gen) where e.id = c.id and e.state = \'pendiente\'`, [ids, S, gens]', 'una purga solo cierra lo que tomó en su generación'],
  [BO, ' or id = any($1::bigint[]) and abiertos = 0)', ' or id = any($1::bigint[]))', 'una purga solo cierra lo que tomó en su generación'],
  [BO, "set state = 'pendiente', attempts = 0, next_at = now()", "set state = 'pendiente', next_at = now()", 'las agotadas reviven'],
  [LP, '  if (r.ok && (tipo === "cloudflare_purga_token" || tipo === "cloudflare_zona_id")) await (await import("./borde")).revivirAgotadas(actor, "probar");\n', '', 'cuando «Probar» de Cloudflare sirve, las agotadas reviven'],
  [RT, '  if (tipo === "cloudflare_purga_token" || tipo === "cloudflare_zona_id") await (await import("@/lib/borde")).revivirAgotadas(s.id, "llave");\n', '', 'al guardar una llave de Cloudflare, las agotadas reviven'],
  [SS, 'boMal = bo.agotadas > 0 || !bo.conLlave,', 'boMal = bo.agotadas > 0 || (bo.pendientes > 0 && !bo.conLlave),', 'sin la llave de Cloudflare, Sistema › Salud muestra el borde sin configurar'],
  [BO, 'origenDePruebas(process.env.CLOUDFLARE_API_BASE)?.origin ?? "https://api.cloudflare.com"', 'process.env.CLOUDFLARE_API_BASE ?? "https://api.cloudflare.com"', 'la purga va por API_CF()'],
  [BO, '    out.pedidos++;\n', '    out.pedidos++; console.error(`purga ${k.token}`);\n', 'el token de Cloudflare nunca se escribe'],
  [BR, '        ["bordePurga", async () => { await (await import("./borde")).barrerBorde(); }],\n', '', 'el barrido reintenta la purga del borde'],
  // (4) La base.
  [MIG, "create unique index if not exists edge_purges_pendiente_uq on edge_purges (path) where state = 'pendiente';", "create index if not exists edge_purges_pendiente_uq on edge_purges (path) where state = 'pendiente';", 'una sola pendiente por dirección'],
  [MIG, 'create trigger edge_purges_sin_borrar before delete on edge_purges', 'create trigger edge_purges_sin_borrar before truncate on edge_purges', 'edge_purges no se borra'],
  [MIG, "('borde_sin_purgar', 'mod', null, false, 'nunca',", "('borde_sin_purgar', 'mod', null, true, 'siempre',", 'la plantilla del aviso a los Admins (borde_sin_purgar), sin SMS'],
  // (5) Llavero, «Probar», simulador aislado.
  [LP, 'case "cloudflare_purga_token": case "cloudflare_zona_id": return (await import("./borde")).probarCloudflare();', 'case "cloudflare_purga_token": return (await import("./borde")).probarCloudflare();', '«Probar» de Cloudflare prueba el token y la zona juntos'],
  [SJ, '"CLOUDFLARE_API_BASE": { "origen": "prohibida" }', '"CLOUDFLARE_API_BASE": { "origen": "config" }', 'CLOUDFLARE_API_BASE tiene que estar «prohibida»'],
  [SV, 'VARS+=(CLOUDFLARE_API_BASE=http://127.0.0.1:$P_PROVCLOUDFLARE)\n', '', 'servir.sh le pasa CLOUDFLARE_API_BASE'],
  // (6) Sistema › Salud. (7) La prueba.
  [SS, 'key: "borde-agotadas"', 'key: "borde-otra"', 'Sistema › Salud muestra la cola del borde'],
  [E2E, 'en lotes de 100: 130 rutas', 'en tandas: 130 rutas', 'fot-purga ya no comprueba «en lotes de 100: »'],
  [E2E, "queda agotada (no se reintenta sola)", "queda así (no se reintenta sola)", 'fot-purga ya no comprueba «queda agotada'],
  [E2E, "cada archivo público estaba anotado ANTES de salir del almacén", "cada archivo público estaba anotado", 'fot-purga ya no comprueba «ANTES de salir del almacén»'],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  if (a === null) { // un archivo nuevo (un camino que borra y que nadie había visto): se crea, se corre el guardián y se quita
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: ${f} ya existe`); continue; }
    fs.writeFileSync(ruta, b);
    let lineas; try { lineas = correr(); } finally { fs.rmSync(ruta, { force: true }); }
    const l = lineas.find((x) => x.includes(msg) && x.includes(f));
    caso(!!l, `${G} al revés (un archivo nuevo que borra: ${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
    continue;
  }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(path.dirname(f))}/${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
