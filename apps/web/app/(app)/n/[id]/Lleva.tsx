import { Tag } from "@tolatino/ui";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { NOMBRES, NUEVE, conOpciones, desdeTags, loDicho, type Dietary } from "@/lib/dieta";

/* 9m · Lo que el negocio dijo que un plato lleva o es (Menú › Alergias y dieta).
   C-6, pieza 1 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 1 a 4) · Tres estados: lo que lleva, lo que no lleva y lo que el negocio NO ha dicho, que se dice tal cual y nunca se
   convierte en un «no lleva». Sin `d` (un producto de Mercado) se lee de las marcas, y sin marcas no sale nada, como siempre. `elegidas` es lo que declaran las opciones elegidas: si añaden algo, o no lo dicen, el «no lleva» del plato ya no vale y se avisa.
   CA-7a, porción C (regla 6) · Con el catálogo encendido, o en algo que salió de un sugerido (`contiene`), lo que lleva va aparte y dice «Puede contener»; en lo demás, como siempre.
   Comparado (regla 4): Toast y Uber Eats (los alérgenos como dato del artículo y de sus opciones, con el aviso de preguntarle al negocio). */
export function Lleva({ d: dicho, tags, contiene, es, elegidas = [] }: { d?: Dietary; tags: string[]; contiene: boolean; es: boolean; elegidas?: Dietary[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), d = dicho ?? desdeTags(tags), D = loDicho(d, tags), bi = (x: { es: string; en: string }) => E2(x.es, x.en);
  const G: [string, string, string[]][] = [
    ...(contiene ? [["contiene", E2("PUEDE CONTENER · LO MARCÓ EL NEGOCIO", "MAY CONTAIN · MARKED BY THE BUSINESS"), D.lleva.map(bi)], ["lleva", E2("ES · LO MARCÓ EL NEGOCIO", "IT IS · MARKED BY THE BUSINESS"), D.es.map(bi)]] as [string, string, string[]][]
      : [["lleva", E2("LLEVA O ES · LO MARCÓ EL NEGOCIO", "CONTAINS OR IS · MARKED BY THE BUSINESS"), [...D.es, ...D.lleva].map(bi)]] as [string, string, string[]][]),
    ["no", E2("NO LLEVA · LO DICE EL NEGOCIO", "DOES NOT CONTAIN · SAID BY THE BUSINESS"), D.no.map(bi)],
  ];
  const o = conOpciones(d, elegidas), lista = (L: string[]) => L.join(", ").toLowerCase();
  const nada = D.sinDecir.length === NUEVE.length && !D.lleva.length;
  if (!dicho && !G.some(([, , x]) => x.length)) return null;
  return (
    <>
      {G.filter(([, , x]) => x.length).map(([k, t, x]) => (
        <div key={k} data-bloque={k} className="mt-3">
          <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{t}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">{x.map((y) => <Tag key={y} tone="neutral">{y.toUpperCase()}</Tag>)}</div>
        </div>
      ))}
      {(o.lleva.length > 0 || o.duda.length > 0) && (
        <div data-bloque="opciones" role="status" className="mt-3 rounded-[13px] bg-action/[.07] px-[13px] py-[11px] text-pretty text-[12.5px] font-semibold leading-[1.5] text-action-hover">
          {o.lleva.length > 0 && <div>{E2(`Con lo que elegiste, también lleva: ${lista(o.lleva.map((k) => bi(NOMBRES[k].n)))}.`, `With your choices, it also contains: ${lista(o.lleva.map((k) => bi(NOMBRES[k].n)))}.`)}</div>}
          {o.duda.length > 0 && <div>{E2(`Una opción que elegiste no dice si cumple: ${lista(o.duda.map((k) => bi(NOMBRES[k][d[k]!])))}. Pregúntale al negocio.`, `One of your choices does not say if it still is: ${lista(o.duda.map((k) => bi(NOMBRES[k][d[k]!])))}. Ask the business.`)}</div>}
        </div>
      )}
      <div data-bloque="sin-decir" className="mt-2 text-pretty text-[11.5px] leading-[1.45] text-ink/60">
        {!dicho ? null : nada ? E2("El negocio no ha dicho qué alérgenos lleva.", "The business has not said which allergens it contains.")
          : D.sinDecir.length ? E2(`El negocio no ha dicho nada de: ${lista(D.sinDecir.map(bi))}.`, `The business has said nothing about: ${lista(D.sinDecir.map(bi))}.`) : null}
        {" "}{E2("Si tienes una alergia, pregúntale al negocio antes de pedir.", "If you have an allergy, ask the business before ordering.")}
      </div>
    </>
  );
}
