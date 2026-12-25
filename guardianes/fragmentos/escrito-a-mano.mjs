// 24 dic (IX) · Guardián escritoAMano. La clase: algo que el catálogo aprobado retiene (abogado, permiso, licencia) salía publicado porque el negocio lo escribió a mano en vez de tocar la sugerencia.
// Al revés: pruebas/alreves/alrevesEscritoAMano.cjs. De punta a punta: pruebas/e2e/escrito-a-mano.cjs. Afirma:
// (1) Todo el que crea o renombra algo de lo que vende un negocio (insert into items, update items set … name) pasa por revisarEscritos en la misma función, o está en EXENTOS con su porqué.
// (2) La función: candado, lo que ocultó el equipo no se toca, lo aprobado no se vuelve a preguntar, solo «claro» oculta, y la decisión sale de la base (escrito_a_mano).
// (3) Las licencias que verifica el equipo (Colas, la ficha del negocio y la de licor) vuelven a mirar lo que esperaba; decidir toma los candados en el orden del panel.
// (4) El dueño lo lee: al guardar (aviso), en los cuatro editores (notaMano) y en «Lo que sigue».
import { execSync } from "node:child_process";
export const NOMBRE = "escritoAMano";
const W = "apps/web/", LIB = W + "lib/escrito-a-mano.ts", M = "packages/db/migrations/1146_escrito_a_mano.sql";
const EXENTOS = {
  "lib/autos.ts": "el nombre es el vehículo (año, marca y modelo)", "lib/inmuebles.ts": "el nombre es la propiedad y tiene su propia revisión (vivienda justa)",
  "lib/onb/alta-lista.ts": "lo llama publicar(), que revisa después", "lib/onb/alta-catalogo.ts": "lo llama publicar(), que revisa después",
};
export function escritoAMano({ readFileSync, existsSync, falla, sinComent }) {
  const no = (f, t) => falla(NOMBRE, f, 0, t);
  for (const f of [LIB, M]) if (!existsSync(f)) return no(f, "falta el archivo");
  // (1)
  const F = execSync(`git ls-files -z -co --exclude-standard "${W}app/*.ts" "${W}app/*.tsx" "${W}lib/*.ts"`, { encoding: "utf8" }).split("\0").filter(Boolean);
  let sitios = 0;
  for (const f of F) {
    if (!existsSync(f) || !/\bitems\b/.test(readFileSync(f, "utf8"))) continue;
    const s = sinComent(f), corto = f.slice(W.length);
    for (const m of s.matchAll(/insert into items\b|update items (?:\w+ )?set\b[^`]*?\bname\s*=/g)) {
      sitios++;
      if (Object.hasOwn(EXENTOS, corto)) continue;
      const sig = s.slice(m.index).search(/\n(?:export )?(?:async )?function /), cuerpo = sig < 0 ? s.slice(m.index) : s.slice(m.index, m.index + sig);
      if (!/await revisarEscritos\(c, /.test(cuerpo)) no(f, `crea o renombra algo de lo que vende un negocio y no lo pasa por revisarEscritos (${m[0].slice(0, 40).replace(/\s+/g, " ")}…)`);
    }
  }
  if (sitios < 12) no(LIB, `solo encontré ${sitios} sitios que crean o renombran lo que se vende: el guardián no está mirando bien`);
  const pub = sinComent(W + "app/(app)/publica/acciones.ts"), rev = pub.indexOf("await revisarEscritos(c, slug,");
  if (rev < 0 || ["altaLista(c,", "altaCatalogo(c,", "altaAuto(c,"].some((x) => pub.lastIndexOf(x) > rev)) no(W + "app/(app)/publica/acciones.ts", "publicar() tiene que revisar lo escrito a mano después de crear sus filas");
  // (2)
  const lib = sinComent(LIB), sql = readFileSync(M, "utf8");
  for (const [re, q] of [[/from items where id = any\(\$1::bigint\[\]\) and business_id = \$2 order by id for update/, "el candado sobre las filas"], [/left join lateral escrito_a_mano\(i\.business_id, i\.name->>'es', i\.name->>'en', i\.descr->>'es'\)/, "la decisión de la base, con el nombre en los dos idiomas y la descripción"],
    [/if \(f\.status === "hidden" && !suyo\) continue;/, "dejar quieto lo que ocultó el equipo"], [/const grado = f\.grado && f\.antes === "ok" \? null : f\.grado && f\.antes === "no" \? "claro" : f\.grado/, "recordar lo que decidió el equipo: aprobado no se pregunta, «no» se queda oculto"], [/o\.business_id = i\.business_id and o\.template_id = r\.template_id\s+and \(\(o\.estado = 'ok' and o\.frase = n\.frase\) or \(o\.estado = 'no' and split_part\(o\.frase, ' \/ ', 1\) = n\.es\)\) order by o\.closed_at desc/, "que lo decidido sea de ese negocio, ese nombre (ES y EN) y ese parecido"],
    [/if \(grado === "claro"\) \{/, "que solo lo claro se oculte"], [/f\.template_id = i\.template_id and f\.frase = n\.es\) and \(n\.en = '' or exists \(select 1 from catalogo_frases f where f\.template_id = i\.template_id and f\.frase = n\.en\)/, "comparar también lo que salió del catálogo con otro nombre, en los dos idiomas"], [/insert into queue_items \(queue, subject_kind, subject_id, business_id, city_id, priority\) values \('mano'/, "la cola"]])
    if (!re.test(lib)) no(LIB, `falta ${q}`);
  if ((lib.match(/status = 'live'/g) ?? []).length !== 2 || !/if \(x\.ok && suyo && !aviso\) await/.test(lib)) no(LIB, "solo puede volver a salir lo que ocultó esta revisión");
  for (const [re, q] of [[/when t\.control = 'abogado' then 'abogado'/, "abogado no lo levanta ninguna licencia"], [/permiso_vigente\(p_business, t\.license_need\)/, "el permiso se lee vigente"], [/l\.status = 'valid' and l\.member_id is null and not k\.alcohol and k\.key not like 'seguro%' and k\.key not in \('irs_501c3', 'pa_hic'\)/, "la licencia cuenta verificada, del negocio, y no es la de licor, un seguro ni un registro (0833)"],
    [/if x\.suya_ret then return query select case when x\.suya_claro and not x\.suya_ok and not espera then 'claro' else 'duda' end/, "con dos lecturas en sus especialidades, una sola palabra de la calle o nada que subir, duda"], [/espera := k = 'licencia' and control_camino\(p_business, x\.id\) = 'nada'/, "no ocultar pidiendo una licencia que ahí no se puede subir"], [/if x\.suya_ok or \(x\.cat_ok and \(x\.cat_ok_nom or not x\.cat_ret_nom\)\) then return; end if;/, "lo que existe en normal no se frena"], [/if x\.otra_ret and not x\.hay_ok then return query select 'duda'/, "de otra categoría, solo duda"], [/select 'duda'::text, z\.id, z\.c from/, "lo que solo lo contiene, duda"]])
    if (!re.test(sql)) no(M, `falta la regla: ${q}`);
  // (3)
  for (const f of ["app/admin/acciones-colas.ts", "app/admin/acciones-negocios.ts"]) if (!/revisarAbiertos\(c, [bq]\.(?:id|business_id)\)/.test(sinComent(W + f))) no(W + f, "al decidir una licencia no se vuelve a mirar lo escrito a mano que la esperaba (revisarAbiertos)");
  if (!/\.revisarAbiertos\(c, l\.negocio\)/.test(sinComent(W + "lib/alcohol-licencia.ts"))) no(W + "lib/alcohol-licencia.ts", "al verificar la licencia de licor no se vuelve a mirar lo que la esperaba (revisarAbiertos)");
  if (/\brestricted\b/.test(lib)) no(LIB, "lo que marca el dueño (restricted) no puede eximir de la revisión");
  const dm = sinComent(W + "app/admin/acciones-colas.ts").split("export async function decidirMano")[1] ?? "", c1 = dm.indexOf("from items where id = (select q.subject_id::bigint"), c2 = dm.indexOf("await abrir(c, s, id)");
  if (c1 < 0 || c2 < c1) no(W + "app/admin/acciones-colas.ts", "decidirMano toma primero el artículo y después su caso, como el panel (si no, se cruzan los candados)");
  // (4)
  for (const f of ["Servicios.tsx", "Oficios.tsx", "Menu.tsx", "RentaArticulo.tsx"]) if (!/if \(mano\) out\.push\(/.test(sinComent(W + "app/panel/" + f)) || !/notaMano\(/.test(sinComent(W + "app/panel/" + f))) no(W + "app/panel/" + f, "el editor no dice que está en revisión ni cómo seguir (notaMano)");
  if (!/(?:run|guardaHorario)\(async \(\) => e\.apply\(e\.F\.d, ok\)\.then\(\(r\) => confP\(e\)\.con\(async \(\) => r\)\), \(r\) => \(r\?\.aviso \?/.test(sinComent(W + "app/panel/Panel.tsx"))) no(W + "app/panel/Panel.tsx", "al guardar se dice «ya se ve» aunque quedó oculto: enseña r.aviso");
  if (!/\.\.\.\(await sigueRevision\(negocio\)\)/.test(sinComent(W + "lib/onb/alta-sigue.ts"))) no(W + "lib/onb/alta-sigue.ts", "«Lo que sigue» no dice lo que quedó en revisión");
}
