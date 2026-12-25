// 23 dic (carril PAÍS, DG; docs/diseno/plan/todo-el-pais.md §9; migración 0782) · Guardián estadoDelNegocio (dinero y permisos: CE, nace con su «al revés»).
// El estado del negocio decide su impuesto, sus permisos y qué formas de vender tiene abiertas. Reglas:
//   - Solo lo escriben dos sitios del servidor, y los dos con el estado que da la dirección UBICADA (lib/direcciones.ts): el panel (direccionGuardar) y el alta (publicar).
//     Nunca un texto ni un campo que mande el dueño. Otro que lo escriba se añade aquí con lo que lo comprueba.
//   - Cambiarlo queda en la auditoría, con el de antes y el de después.
//   - En la base lo escribe solo la 0782, una vez, donde la dirección ya estaba en el mapa.
//   - estado_negocio es el suyo o, si no hay, el de su ciudad.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesEstadoNegocio.cjs.
const G = "estadoDelNegocio";
export const NOMBRE = G;
const D = "apps/web/app/panel/acciones-direccion.ts", P = "apps/web/app/(app)/publica/acciones.ts", M = "packages/db/migrations/0782_estado_del_negocio.sql", L = "apps/web/lib/direcciones.ts";
const ESCRIBE = {
  [D]: ["await c.query(`update businesses set state = $2::text where id = $1`, [negocio, estado]);", "const estado = u.hallada ? u.estado : b.estado;", "const u = await puntoFinal(c, calle, zip, pin);", "JSON.stringify({ address: b.address, estado: b.estado, lat: b.lat, lng: b.lng })", "JSON.stringify({ address, estado, lat: u.lat, lng: u.lng, calidad: u.calidad, ...(local ? { local: \"confirmado\" } : {}) })"],
  [P]: ["state = coalesce(state, $4::text) where id = $1`, [slug, pt.lng, pt.lat, pt.estado]", "u.lat != null && u.lng != null ? { lat: u.lat, lng: u.lng, estado: u.hallada ? u.estado : null } : null", "s.estado === centro.state ? { lat: s.lat, lng: s.lng, estado: s.estado } : null"],
};
/* Las veces que un texto escribe businesses.state: en el «set» de un update (hasta su where), o en las columnas de un insert. */
const escrituras = (t) => [...t.matchAll(/\bupdate\s+(?:only\s+)?(?:public\.)?businesses\b(?:\s+(?:as\s+)?(?!set\b)\w+)?\s+set\b([\s\S]*?)(?:\bwhere\b|`|;)/gi), ...t.matchAll(/\binsert\s+into\s+(?:public\.)?businesses\s*(?:as\s+\w+\s*)?\(([^)]*)\)/gi)]
  .filter((m) => /(?<![.\w])state\b\s*(?=[=,)]|$)/i.test(m[1])).map((m) => t.slice(0, m.index).split("\n").length);
export function estadoDelNegocio({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent, codigo }) {
  for (const f of [D, P, M, L]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del estado del negocio");
  for (const f of codigo) {
    if (!/^(apps|services|scripts|packages)\/.*\.(tsx?|jsx?|mjs|cjs)$/.test(f)) continue;
    const t = readFileSync(f, "utf8"); if (!/businesses/.test(t)) continue;
    const e = escrituras(sinComent(f)), n = ESCRIBE[f] ? 1 : 0;
    if (e.length > n) falla(G, f, e[e.length - 1], "escribe el estado de un negocio: decide su impuesto y sus permisos, y solo sale de su dirección ubicada (direccionGuardar o el alta)");
    if (ESCRIBE[f]) { const s = sinComent(f); if (e.length < 1) falla(G, f, 0, "ya no guarda el estado de la dirección ubicada"); for (const x of ESCRIBE[f]) if (!s.includes(x)) falla(G, f, 0, `el estado del negocio sale de la dirección que ubicó el servidor, y su cambio queda en la auditoría: falta «${x.slice(0, 90)}»`); }
  }
  const p = sinComent(L);
  if (!p.includes("from dir_resolver($1, $2)`, [street, zip])") || !p.includes("from geo_zips where zip = $1`, [zip])") || !p.includes("estado: u?.estado ?? z?.state ?? null, hallada: !!u }")) falla(G, L, 0, "puntoFinal: el estado es el de la dirección que encontró el mapa o el de su código postal, y dice si la calle se halló");
  const DM = "packages/db/migrations";
  for (const x of readdirSync(DM).filter((x) => x.endsWith(".sql"))) {
    const t = readFileSync(`${DM}/${x}`, "utf8").replace(/--[^\n]*/g, ""), e = escrituras(t);
    if (e.length > (`${DM}/${x}` === M ? 1 : 0)) falla(G, `${DM}/${x}`, e[e.length - 1], "una migración que escribe el estado de los negocios: sale de su dirección ubicada");
    if (Number(x.slice(0, 4)) >= 782 && /\bnew\.state\s*:?=/i.test(t) && /\bon\s+businesses\b/i.test(t)) falla(G, `${DM}/${x}`, 0, "un disparador que pone el estado del negocio: solo la dirección ubicada");
  }
  if (!readFileSync(M, "utf8").includes("where x.state is null and x.geo is not null and x.address ~ '[0-9]{5}(-[0-9]{4})?\\s*$'")) falla(G, M, 0, "lo que ya había toma el estado solo si su dirección está en el mapa");
  if (!/^\s*(?:[^$]*\$\$)?\s*select coalesce\(b\.state, c\.state\) from businesses b join cities c on c\.id = b\.city_id where b\.id = p_business\s*(?:\$\$)?;?\s*$/.test(ultimaFn("estado_negocio").replace(/^\s*begin return \(([\s\S]*)\); end\s*$/, "$1"))) falla(G, M, 0, "estado_negocio: el del negocio o, si no hay, el de su ciudad");
}
