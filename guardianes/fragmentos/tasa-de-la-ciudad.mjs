// 23 dic (carril PAÍS, DG; docs/diseno/plan/todo-el-pais.md §10; migración 0788) · Guardián tasaDeLaCiudad (dinero: CE, nace con su «al revés»).
// tax_rules y cities.tax_rate son de una ciudad y de SU estado: a un negocio con la dirección en otro no se le cobra con ellas. Reglas:
//   - Quien lea tax_rules en la app pregunta ciudad_da_tasa en la misma consulta. Las que no son un cobro van abajo, con su porqué y cuántas son.
//   - El estimado y la propuesta de evento privado se cortan si no hay tasa: nunca salen con 0.
//   - ciudad_da_tasa compara el estado del negocio con el de su ciudad, y el candado de la base no admite uno distinto.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesTasaDeLaCiudad.cjs.
const G = "tasaDeLaCiudad";
export const NOMBRE = G;
const M = "packages/db/migrations/0788_tasa_de_la_ciudad.sql", E = "apps/web/lib/estimados.ts", D = "apps/web/app/panel/acciones-direccion.ts", P = "apps/web/app/(app)/publica/acciones.ts", DM = "packages/db/migrations";
/* Leen la regla sin cobrarle a nadie: la gestión de las reglas y la firma que avisa que una cambió. */
const SIN_COBRO = { "apps/web/lib/admin-impuestos.ts": 2, "apps/web/lib/autos.ts": 1, "apps/web/lib/admin-dealer-estado.ts": 1, "apps/web/app/admin/acciones-planes.ts": 1 };
export function tasaDeLaCiudad({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent, codigo }) {
  for (const f of [M, E, D, P]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la tasa de la ciudad");
  for (const f of codigo) {
    if (!/^(apps|services|packages)\/.*\.(tsx?|jsx?|mjs|cjs)$/.test(f)) continue;
    const t = sinComent(f); if (!/\btax_rules\b/.test(t)) continue;
    const malas = [...t.matchAll(/\b(?:from|join)\s+tax_rules\b/gi)].filter((m) => { const a = t.lastIndexOf("`", m.index), b = t.indexOf("`", m.index); return !/ciudad_da_tasa\(/.test(t.slice(a, b)); });
    if (malas.length > (SIN_COBRO[f] ?? 0)) falla(G, f, t.slice(0, malas.at(-1).index).split("\n").length, "lee el impuesto de la ciudad sin preguntar si el negocio está en su estado: va con ciudad_da_tasa en la misma consulta");
  }
  const e = sinComent(E);
  if (!e.includes("return r.ok ? { p: r.p ?? 0, l: r.l ?? 0 } : null;") || (e.match(/if \(!tax\) (\{ await c\.query\("rollback"\); )?return SIN_TASA;/g) ?? []).length !== (e.match(/await tasaEstimado\(/g) ?? []).length) falla(G, E, 0, "un estimado sin la tasa de su estado no se manda (nunca con 0)");
  const q = ultimaFn("private_event_quotes_antes"), a = q.indexOf("if not ciudad_da_tasa(o.business_id) then raise exception 'evp: sin tasa de su estado'; end if;"), b = q.indexOf("from tax_rules t");
  if (a < 0 || b < a) falla(G, M, 0, "la propuesta de un evento privado pregunta por el estado antes de calcular el impuesto");
  if (!/function private_event_quotes_antes\(\) returns trigger language plpgsql security definer set search_path = public, pg_temp as/.test(readFileSync(M, "utf8"))) falla(G, M, 0, "private_event_quotes_antes corre como su dueño (0471)");
  if (!/select coalesce\(b\.state, c\.state\) = c\.state from businesses b join cities c on c\.id = b\.city_id where b\.id = p_business/.test(ultimaFn("ciudad_da_tasa"))) falla(G, M, 0, "ciudad_da_tasa: el estado del negocio es el de su ciudad");
  const k = ultimaFn("businesses_mismo_estado");
  if (!/if new\.state is distinct from \(select c\.state from cities c where c\.id = new\.city_id\) then\s+raise exception/.test(k)) falla(G, M, 0, "el candado: un negocio en otro estado que su ciudad no se admite");
  // El disparador sigue puesto, y las dos puertas del dueño lo dicen antes de guardar (también con una calle que no está en el mapa: cuenta su código postal).
  const T = readdirSync(DM).filter((x) => x.endsWith(".sql") && Number(x.slice(0, 4)) >= 788).sort().map((x) => [x, readFileSync(`${DM}/${x}`, "utf8").replace(/--[^\n]*/g, "")]), todo = T.map((x) => x[1]).join("\n");
  const PONE = "create trigger businesses_mismo_estado before insert or update of state, city_id on businesses for each row when (new.state is not null) execute function businesses_mismo_estado();", i = todo.lastIndexOf(PONE);
  if (i < 0 || /drop\s+trigger\s+(if\s+exists\s+)?businesses_mismo_estado|disable\s+trigger\s+(businesses_mismo_estado|all|user)\b/i.test(todo.slice(i + PONE.length).replace(/disable trigger[^;]*on (?!businesses)[^;]*;/gi, ""))) falla(G, M, 0, "el disparador del candado (businesses_mismo_estado) ya no está puesto");
  if (!sinComent(D).includes("if (u.estado && u.estado !== b.deCiudad) return no(")) falla(G, D, 0, "guardar la dirección ya no rechaza una de otro estado");
  const pp = sinComent(P); if (!pp.includes('return u.error ? null : u.estado && u.estado !== centro.state ? "otro"') || !pp.includes('if (pt === "otro") throw new AltaCatNo(')) falla(G, P, 0, "el alta ya no rechaza una dirección de otro estado");
  // Una función de la base que lea la regla pregunta también.
  for (const [x, t] of T) for (const m of t.matchAll(/create\s+or\s+replace\s+function\s+(\w+)[\s\S]*?\$\$([\s\S]*?)\$\$/gi)) if (/\b(from|join)\s+tax_rules\b/i.test(m[2]) && !/ciudad_da_tasa\(/.test(m[2])) falla(G, `${DM}/${x}`, 0, `${m[1]}: lee el impuesto de la ciudad sin preguntar si el negocio está en su estado`);
}
