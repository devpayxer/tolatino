// 24 dic · Guardián aDomicilioSinCalle (Seguridad · S-118; datos personales: CE, nace con su «al revés»). Quien solo va a domicilio no tiene local: su calle no la guarda nadie.
//   (1) La base la quita en cada escritura de businesses (0628), sea quien sea quien escribe, y lo deja «desde casa»; en Comida, que lo usa para su permiso, redondea el punto.
//   (2) El disparador corre antes que businesses_geo_publico (orden alfabético) y ninguna migración posterior lo quita ni lo apaga.
//   (3) El panel y el Super Admin lo dicen en vez de fingir que guardaron la calle.
//   (4) Una calle que no se veía solo se vuelve pública cuando la confirma el dueño: works_from_home pasa a falso en UN sitio (direccionGuardar, con «local», que exige ser el
//       dueño y que el equipo lo haya anotado); nadie más en la app lo escribe en falso ni con un valor que llega.
// Al revés: pruebas/alreves/alrevesADomicilioSinCalle.cjs. De verdad: pruebas/e2e/a-domicilio-sin-calle.cjs.
const G = "aDomicilioSinCalle", DM = "packages/db/migrations", M = `${DM}/0628_a_domicilio_sin_calle.sql`, N = "businesses_a_domicilio_sin_calle";
export const NOMBRE = G;
const u = (t) => t.replace(/--[^\n]*/g, " ").replace(/\s+/g, " ");
export function aDomicilioSinCalle({ readFileSync, readdirSync, existsSync, falla, sinComent, archivos }) {
  if (!existsSync(M)) return falla(G, M, 0, "falta la migración que quita la calle de quien solo va a domicilio");
  const L = readdirSync(DM).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort().map((f) => [`${DM}/${f}`, u(readFileSync(`${DM}/${f}`, "utf8"))]);
  const con = L.filter(([, t]) => t.includes(`create or replace function ${N}(`)).at(-1) ?? [M, ""], i = con[1].indexOf(`function ${N}(`), d = con[1].slice(i, con[1].indexOf("$$;", i));
  if (!/if new\.operation = 'casa' then new\.address := null; new\.address_ref := null;/.test(d)) falla(G, con[0], 0, "la base no quita la calle de quien solo va a domicilio");
  if (!/if new\.category_id = 'NEG-FOOD' then new\.geo := negocio_geo_publico\(new\.geo, true\); else new\.works_from_home := true; end if;/.test(d)) falla(G, con[0], 0, "su punto público saldría exacto");
  if (!L.some(([, t]) => t.includes(`create trigger ${N} before insert or update on businesses for each row execute function ${N}();`)) || !(N < "businesses_geo_publico")) falla(G, M, 0, "el disparador no corre en cada escritura, antes que el del punto público");
  for (const [f, t] of L) if (f !== M && new RegExp(`(drop trigger (if exists )?|disable trigger |drop function (if exists )?)${N}\\b`).test(t) || /disable trigger (all|user)\b/.test(t) && /alter table (only )?businesses /.test(t)) falla(G, f, 0, "apaga el disparador que quita la calle");
  const P = "apps/web/app/panel/acciones-direccion.ts", A = "apps/web/app/admin/acciones-negocios.ts";
  if (!sinComent(P).includes("works_from_home or operation = 'casa') as casa") || !sinComent(P).includes("const address = b.casa ? null :")) falla(G, P, 0, "«Dirección y mapa» guarda la calle de quien solo va a domicilio, en alguna categoría");
  if (!/works_from_home or operation = 'casa' as casa from businesses[^\n]*\n\s*if \(casa\) return E2\(/.test(sinComent(A))) falla(G, A, 0, "el Super Admin dice que guardó la calle de quien solo va a domicilio");
  const p = sinComent(P);
  if (!/const local = x\?\.local === true;\s*if \(local && acc\.kind !== "owner"\) return no\(/.test(p) || !/if \(local && !\(await c\.query\(`update businesses set works_from_home = false, [^`]*works_from_home and admin_edits->'cocina' \? 'espera'`, \[negocio\]\)\)\.rowCount\)\s*throw/.test(p)) falla(G, P, 0, "la calle de una cocina de casa se vuelve pública sin que la confirme el dueño");
  for (const f of archivos.filter((x) => /^(apps\/web|services)\/.*\.(tsx?|mjs|js|cjs)$/.test(x) && existsSync(x))) {
    const t = readFileSync(f, "utf8"); if (!t.includes("works_from_home")) continue;
    for (const m of sinComent(f).matchAll(/\bworks_from_home = (?!true\b|works_from_home\b|excluded\b)([^\s,`]+)/g)) if (!(f === P && m[1] === "false" && m.index === sinComent(f).indexOf("works_from_home = false"))) falla(G, f, 0, `escribe works_from_home = ${m[1]}: una calle que no se veía la muestra solo su dueño`);
  }
}
