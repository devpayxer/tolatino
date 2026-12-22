// 22 dic (CA-7a, porción C, C-a; docs/diseno/plan/ca7a-c.md, reglas 3, 4, 5, 7, 11 y 14) · Guardián sugeridoDeProducto: lo que un plato o producto sugerido lleva llega a
// la fila del negocio y ninguna pantalla lo baja.
//   (1) plantillasCat no devuelve alcohol (salvo al editor de alcohol) ni lo que está en espera, y hay UN solo insert de lo sugerido, con edad, «solo en la tienda»,
//       restricción y EBT; sin precio y sin vender;
//   (2) agregarSugerido con alcohol solo se llama desde alcSugerido, que exige permiso, medida y licencia vigente dentro de la transacción; la clase la dice la plantilla;
//   (3) platoGuardar lee la fila y completa lo que no llega; el tabaco es 21+ y de la tienda; lo que fija el sugerido no se baja; la unidad se conserva;
//   (4) la clase de impuesto solo entra donde hay catálogo o plantilla;
//   (5) la línea de un pedido guarda la unidad por la base (0574).
// Al revés: pruebas/alreves/alrevesSugeridoDeProducto.cjs. Prueba: pruebas/e2e/sugerido-de-producto.cjs.
const G = "sugeridoDeProducto";
export const NOMBRE = G;
const AC = "apps/web/lib/onb/alta-catalogo.ts", AL = "apps/web/app/panel/acciones-alcohol.ts", AS = "apps/web/app/panel/acciones-sugeridos.ts", AM = "apps/web/app/panel/acciones-menu.ts", M = "packages/db/migrations/0574_unidad_en_la_linea.sql";
const u = (t) => t.replace(/\s+/g, " ");

export function sugeridoDeProducto({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [AC, AL, AS, AM, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de los sugeridos de producto");
  const lee = (f) => u(sinComent(f)), debe = (f, t, x, msg) => { if (!t.includes(x)) falla(G, f, 0, msg); };
  const ac = lee(AC), al = lee(AL), as = lee(AS), am = lee(AM);
  // (1)
  debe(AC, ac, "t.hold_reason is null and (case when $3::boolean then t.alcohol_class is not null else t.alcohol_class is null and t.restricted is distinct from 'alcohol' end)", "plantillasCat sugiere alcohol o algo que está en espera");
  if (ac.split("insert into items").length !== 2) falla(G, AC, 0, "lo sugerido se inserta en más de un sitio (o en ninguno): cada uno puede olvidar la edad");
  debe(AC, ac, "is_extra, age_min, in_store_only, restricted, ebt, tags, size_label, alcohol_class, alcohol_ml, alcohol_abv)", "el insert de lo sugerido no copia la edad, la tienda, la restricción y EBT");
  debe(AC, ac, "coalesce(r.edad, 0), coalesce(r.tienda, false), r.restr, coalesce(r.ebt, false),", "el insert de lo sugerido no escribe la edad, la tienda, la restricción y EBT de su plantilla");
  debe(AC, ac, "coalesce(r.ebt, false), '{}'::text[], r.label,", "una marca de la lista (un alérgeno) entra al artículo como si la hubiera declarado el negocio");
  if (/\bmarks\b/.test(ac)) falla(G, AC, 0, "una marca de la lista (un alérgeno) entra al artículo como si la hubiera declarado el negocio");
  debe(AC, ac, "coalesce(r.unit, 'u'), r.sk, false,", "lo sugerido nace a la venta o sin su unidad");
  debe(AC, ac, "sk: t.sk, reglas: t.reglas }", "la fila de un sugerido no lleva las reglas de su plantilla");
  debe(AC, ac, 'reglas: { ...t.reglas, edad: 21, tienda: true, restr: "alcohol", ebt: false }', "una bebida sugerida no nace 21+, solo en la tienda y sin EBT");
  debe(AC, ac, "(t.alcohol_class is not null) = $3::boolean", "«Agregar» contesta por una bebida, o el editor de alcohol por algo que no lo es");
  // (2)
  const i = al.indexOf("export async function alcSugerido("), f = i < 0 ? "" : al.slice(i, al.indexOf("export async function ", i + 10));
  const lic = f.indexOf("if (!(await licenciaAlcoholVigente(c, a.negocio.id))) return SIN_LICENCIA;"), agr = f.indexOf("agregarSugerido(c, a.negocio.id, mod, String(tpl ?? \"\"), { ml: m.ml, abv: m.abv })");
  if (lic < 0 || agr < lic) falla(G, AL, 0, "alcSugerido agrega una bebida sin mirar la licencia vigente");
  if (!f.includes('const a = await entrar(id, "cat"); if (!a) return SIN_ACCESO; if (a.soloVer) return SIN_ACCESO;')) falla(G, AL, 0, "alcSugerido no exige el permiso de «Lo que vendes»");
  if (!f.includes("const m = leerMedida(x); if (!m.ok) return m.res;")) falla(G, AL, 0, "alcSugerido agrega una bebida sin sus mililitros");
  if (!/agregarSugerido\(c, a\.negocio\.id, mod, String\(tpl \?\? ""\)\)/.test(as)) falla(G, AS, 0, "«Agregar sugerido» puede crear alcohol");
  // (3)
  debe(AM, am, "const p = prev ? completar(entra, prev) : entra;", "un campo que no llega borra lo guardado del plato");
  debe(AM, am, 'const restLlega = p?.rest === undefined ? undefined : prev?.t_restr === "tabaco" ? "tabaco" :', "el editor puede quitarle la marca de tabaco a un sugerido de tabaco");
  debe(AM, am, "let edad = tabaco ? 21 :", "un tabaco se guarda sin 21+");
  debe(AM, am, "edad = tabaco || Number(S?.edad) === 21 ? 21 : 0;", "un producto de tabaco se guarda sin 21+");
  debe(AM, am, "edad = Math.max(edad, prev?.t_edad ?? 0); tienda = tienda || (prev?.t_tienda ?? false) || edad > 0; ebt = ebt && edad === 0;", "el editor baja la edad o la tienda que fija su sugerido");
  debe(AM, am, "const vende = tienda && !(prev?.alc && !sh) ? false : sell;", "algo que solo se compra en la tienda queda «se pide en línea»");
  debe(AM, am, 'const unit = sh ? (sh.k === "peso" ? "lb" : prev && prev.unit !== "lb" ? prev.unit : "u") : prev?.unit ?? "u";', "guardar un plato por persona lo pasa a por unidad");
  // (4)
  debe(AM, am, "if (clase !== (prev?.clase ?? null) && !prev?.tpl && !(await catalogoOn(c, a.negocio.category_id))) return no(", "la clase de impuesto se puede poner con la categoría apagada");
  // (5)
  const m = u(readFileSync(M, "utf8"));
  debe(M, m, "create trigger operation_lines_unidad before insert on operation_lines for each row when (new.item_id is not null) execute function operation_lines_unidad();", "la línea del pedido no guarda su unidad");
}
