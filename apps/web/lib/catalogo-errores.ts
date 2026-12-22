/* CA-4 · Lo que la base rechaza en el Catálogo del Super Admin, dicho en el idioma de quien mira (revisión adversaria de CA-4, hallazgos 1 y 2).
   Las reglas de la base (disparadores de la 0519 y la 0520) escriben su texto solo en español y con claves internas; un check de columna cualquiera
   trae además el nombre técnico de su restricción. Aquí se reconocen los casos conocidos y se dicen en ES/EN; cualquier otro check sale con un texto
   genérico ES/EN (nunca el mensaje de Postgres). Una clave repetida (23505: dos altas a la vez con el mismo nombre) dice lo que pasó en vez de un
   error suelto. Lo que no es una regla de la base devuelve null: quien llama lo deja subir. Sin importaciones salvo dosIdiomas (la prueba la carga real). */
import { dosIdiomas } from "@/lib/dos-idiomas";

type Par = readonly [string, string];
const REGLAS: readonly (readonly [RegExp, (m: RegExpExecArray) => Par])[] = [
  // 0519 · catalog_families_perfil: la familia del perfil no existe o la apagaron mientras se guardaba.
  [/^La familia «(.+)» no existe o está apagada en la categoría \S+ de la subcategoría \S+\.$/, (m) =>
    [`La familia «${m[1]}» no existe o está apagada en esta categoría: elige otra.`, `The family “${m[1]}” doesn’t exist or is off in this category: pick another one.`]],
  [/^La subcategoría \S+ cambió de categoría mientras se guardaba su perfil\.$/, () =>
    ["La subcategoría cambió de categoría mientras se guardaba: vuelve a abrirla.", "The subcategory changed category while it was being saved: open it again."]],
  [/^Las familias no se borran: se apagan\.$/, () => ["Las familias no se borran: se apagan.", "Families aren’t deleted: they’re turned off."]],
  // 0519 · catalog_families_en_uso: alguien le puso un perfil entre la comprobación de la pantalla y el guardado.
  [/^La familia «(.+)» de \S+ la usan (\d+) perfiles/, (m) =>
    [`No se puede apagar: la familia «${m[1]}» la usan ${m[2]} perfiles. Cámbialos de familia primero.`, `It can’t be turned off: ${m[2]} profiles use the family “${m[1]}”. Move them to another family first.`]],
  [/^La subcategoría \S+ tiene perfil, servicios sugeridos o servicios de negocios: no se mueve de categoría\.$/, () =>
    ["Esa subcategoría tiene perfil, servicios sugeridos o servicios de negocios: no se mueve de categoría.", "That subcategory has a profile, suggested services or businesses’ services: it can’t move to another category."]],
  [/^Este producto salió de los sugeridos y no tiene precio/, () =>
    ["Este producto salió de los sugeridos y no tiene precio: no se vende hasta que tenga precio.", "This product left the suggestions and has no price: it isn’t sold until it has one."]],
  // 0527 · charge_kinds_del_catalogo: una forma de cobro que no existe (o que no es del catálogo) en un perfil o un sugerido.
  [/^La forma de cobro «(.+)» no existe en el catálogo\.$/, (m) =>
    [`La forma de cobro «${m[1]}» no existe en el catálogo: elige otra.`, `The way to charge “${m[1]}” doesn’t exist in the catalog: pick another one.`]],
  // 0535 · las marcas (service_templates_marcas) y la edad que nadie exige todavía (catalogo_edad_en_espera).
  [/^La marca «(.+)» no existe en el catálogo\.$/, (m) => [`La marca «${m[1]}» no existe en el catálogo.`, `The mark “${m[1]}” doesn’t exist in the catalog.`]],
  [/^La categoría \S+ tiene (\d+) sugeridos con edad mínima y nadie la exige todavía: no se enciende\.$/, (m) =>
    [`No se puede encender: ${m[1]} de sus sugeridos piden edad mínima y la app todavía no la exige.`, `It can’t be turned on: ${m[1]} of its suggestions need a minimum age and the app doesn’t enforce it yet.`]],
  [/^Un sugerido con edad mínima no se enciende en una categoría encendida/, () =>
    ["No se puede encender: pide edad mínima y la app todavía no la exige.", "It can’t be turned on: it needs a minimum age and the app doesn’t enforce it yet."]],
  // 0571 · service_templates_en_espera: un sugerido apagado con su motivo (se cotiza, una barra con varias clases de alcohol, una renta).
  [/service_templates_en_espera/, () => ["No se enciende: está en espera porque la app todavía no lo puede vender como es.", "It can’t be turned on: it’s on hold because the app can’t sell it the way it works yet."]],
  // 0537 · subcategory_merges_control: fusionar o separar no quita el permiso de lo que se mueve.
  [/^Fusionar quitaría el permiso: «(.+)» lo pide y «(.+)» no pide el mismo\.$/, (m) =>
    [`No se fusiona: «${m[1]}» pide un permiso y «${m[2]}» no pide el mismo, así que lo suyo saldría sin comprobarlo. Pon primero el mismo permiso en «${m[2]}».`, `They can’t be merged: “${m[1]}” needs a permit and “${m[2]}” doesn’t need the same one, so its items would show unchecked. First set the same permit on “${m[2]}”.`]],
  [/^Fusionar daría más plazo: «(.+)» pide el permiso desde antes o con menos plazo que «(.+)»\.$/, (m) =>
    [`No se fusiona: «${m[1]}» pide el permiso desde antes o con menos plazo que «${m[2]}». Fusiona «${m[2]}» en «${m[1]}», o iguala el plazo.`, `They can’t be merged: “${m[1]}” has needed the permit for longer, or with a shorter deadline, than “${m[2]}”. Merge “${m[2]}” into “${m[1]}” instead, or match the deadline.`]],
  [/^Separar quitaría el permiso: «(.+)» lo pide desde que se fusionaron y «(.+)» no pide el mismo\.$/, (m) =>
    [`No se separa: a «${m[1]}» se le puso un permiso después de fusionarlas y «${m[2]}» no pide el mismo. Pon primero el mismo permiso en «${m[2]}».`, `They can’t be split: “${m[1]}” was given a permit after they were merged and “${m[2]}” doesn’t need the same one. First set the same permit on “${m[2]}”.`]],
  // 0570 · lo mismo para la que revisa un abogado.
  [/^Fusionar quitaría el control: «(.+)» la revisa un abogado y «(.+)» no\.$/, (m) =>
    [`No se fusiona: «${m[1]}» la revisa un abogado y «${m[2]}» no, así que lo suyo saldría sin revisar. Pon primero el mismo control en «${m[2]}».`, `They can’t be merged: “${m[1]}” is under legal review and “${m[2]}” isn’t, so its items would show unreviewed. First set the same control on “${m[2]}”.`]],
  [/^Fusionar daría más plazo: «(.+)» la revisa un abogado desde antes o con menos plazo que «(.+)»\.$/, (m) =>
    [`No se fusiona: «${m[1]}» la revisa un abogado desde antes o con menos plazo que «${m[2]}». Fusiona «${m[2]}» en «${m[1]}», o iguala el plazo.`, `They can’t be merged: “${m[1]}” has been under legal review for longer, or with a shorter deadline, than “${m[2]}”. Merge “${m[2]}” into “${m[1]}” instead, or match the deadline.`]],
  [/^Separar quitaría el control: «(.+)» la revisa un abogado desde que se fusionaron y «(.+)» no\.$/, (m) =>
    [`No se separa: «${m[1]}» quedó en revisión de un abogado después de fusionarlas y «${m[2]}» no lo está. Pon primero el mismo control en «${m[2]}».`, `They can’t be split: “${m[1]}” went under legal review after they were merged and “${m[2]}” isn’t. First set the same control on “${m[2]}”.`]],
  // 0520 · subcategories_tipo_ok: el tipo de la subcategoría tiene que ser uno encendido de su categoría.
  [/^subcategoría \S+: \S+ tiene tipos de negocio, el tipo no puede quedar vacío$/, () =>
    ["Esta categoría tiene tipos de negocio: la subcategoría necesita el suyo.", "This category has business types: the subcategory needs one."]],
  [/^subcategoría \S+: «(.+)» no es un tipo de negocio encendido de \S+$/, (m) =>
    [`El tipo «${m[1]}» no está encendido en esta categoría (lo acaban de apagar): elige otro.`, `The type “${m[1]}” isn’t on in this category (it was just turned off): pick another one.`]],
];

export function errorDelCatalogo(e: unknown, es: boolean): string | null {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const x = (e ?? null) as { code?: unknown; message?: unknown } | null;
  if (x?.code === "23505") return E2("Alguien acaba de guardar lo mismo: ya existe. Vuelve a abrir la pantalla para verlo.", "Someone just saved the same thing: it already exists. Open the screen again to see it.");
  if (x?.code !== "23514") return null;
  const msg = typeof x.message === "string" ? x.message : "";
  for (const [re, f] of REGLAS) {
    const m = re.exec(msg);
    if (m) { const [a, b] = f(m); return E2(a, b); }
  }
  return E2("La base rechazó el cambio: no cumple una regla del catálogo. Vuelve a abrir la pantalla y revisa los datos.", "The database rejected the change: it breaks a catalog rule. Open the screen again and check the data.");
}
