// 23 dic (Seguridad · S-36) · Guardián cifrasDeOperaciones (datos personales): Analítica (tolatino_lectura) lee de una operación solo cifras.
//   (1) la vista operations_cifras (su última definición) saca exactamente las columnas y las claves de «details» de la lista cerrada de aquí: del seguro,
//       solo si lo aceptan; ninguna clave más, ni «details» entero;
//   (2) packages/db/lectura.json no tiene operations.details, ni nada con lo que se llama, escribe o encuentra a una persona en users u operations;
//   (3) ninguna otra vista de la lista de Analítica lee «details».
// Una clave nueva entra en las tres partes a la vez: la migración, esta lista y su uso. lecturaSoloAnalitica cuida que la lista sea lo que leen las consultas.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesCifrasOperaciones.cjs (también contra la base).
export const NOMBRE = "cifrasDeOperaciones";
const J = "packages/db/lectura.json", MD = "packages/db/migrations";
const COLUMNAS = ["id", "kind", "city_id", "business_id", "status", "status_detail", "mode", "pay_mode", "total_cents", "sent_at", "answer_from", "answered_at", "confirmed_at", "cancelled_by", "cancel_reason", "answer_from"];
const CLAVES = { "->>'rubro'": "rubro", "->>'k'": "k", "->>'item_id'": "item_id", "->>'svcid'": "svc_id", "->>'est_cents'": "est_cents", "->>'como'": "como", "->>'cobromitad'": "cobro_mitad", "->>'camino'": "camino" };
// Del seguro sale una sola cosa: si lo aceptan (nulo si la persona paga por su cuenta). Nunca de qué clase es, ni la aseguradora, ni el número.
const SEGURO = "case when coalesce(o.details->'seguro'->>'kind', '') <> 'none' then o.details->'seguro'->>'acepta' end as seguro_acepta";
// De mayoreo o no: solo si la clave está, nunca lo que dice.
const MAYOREO = "(o.details ? 'mayoreo') as mayoreo";
const PERSONA = /^(details|email|phone|first_name|last_name|nick|photo_url|customer_\w+|address_\w+|tow_dest|dest_geom|vehicle_id|door_code|client_key)$/;

export function cifrasDeOperaciones({ existsSync, readFileSync, archivos, falla }) {
  const G = NOMBRE;
  if (!existsSync(J)) return falla(G, J, 0, "falta la lista de lo que lee Analítica");
  const lista = JSON.parse(readFileSync(J, "utf8")).tablas ?? {}, vistas = new Map();
  for (const f of archivos.filter((x) => x.startsWith(`${MD}/`) && /\/\d{4}_.*\.sql$/.test(x) && existsSync(x)).sort()) {
    const t = readFileSync(f, "utf8").replace(/--[^\n]*/g, " ").toLowerCase().replace(/\s+/g, " ");
    for (const m of t.matchAll(/create (?:or replace )?(?:materialized )?view (?:if not exists )?(?:public\.)?"?(\w+)"?([^;]*);/g)) vistas.set(m[1], [f, m[2]]);
  }
  // (1)
  const v = vistas.get("operations_cifras");
  if (!v) return falla(G, MD, 0, "falta la vista operations_cifras (lo que Analítica lee de una operación)");
  const cuerpo = /^ as select (.+) from operations o ?$/.exec(v[1]);
  if (!cuerpo) falla(G, v[0], 0, "operations_cifras: «as select … from operations o», sin otra tabla, condición ni opción");
  else {
    const salen = cuerpo[1].split(/,(?![^(]*\))/).map((x) => x.trim()), deben = [...COLUMNAS.map((c) => `o.${c}`), ...Object.entries(CLAVES).map(([k, n]) => `o.details${k} as ${n}`), SEGURO, MAYOREO];
    for (const x of salen) if (!deben.includes(x)) falla(G, v[0], 0, `operations_cifras saca «${x}», que no está en la lista cerrada de cifras`);
    for (const x of deben) if (!salen.includes(x)) falla(G, v[0], 0, `operations_cifras ya no saca «${x}» y Analítica lo lee`);
  }
  // (2)
  for (const t of ["users", "operations"]) {
    if (!Array.isArray(lista[t]?.lee)) { falla(G, J, 0, `${t}: Analítica la lee por columnas`); continue; }
    for (const c of lista[t].lee) if (PERSONA.test(c)) falla(G, J, 0, `${t}.${c} no es una cifra: Analítica no la lee (lo que hace falta de una operación va por operations_cifras; a quién se le escribe, por la conexión de la app)`);
  }
  // (3)
  for (const t of Object.keys(lista)) if (t !== "operations_cifras" && /\bdetails\b/.test(vistas.get(t)?.[1] ?? "")) falla(G, vistas.get(t)[0], 0, `la vista ${t} está en la lista de Analítica y lee «details»: las claves de estadística salen solo por operations_cifras`);
}
