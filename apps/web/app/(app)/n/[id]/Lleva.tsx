import { Tag } from "@tolatino/ui";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { esAlergeno } from "@/lib/unidad-venta";

/* 9m · Lo que el panel marca en «Lleva o es» (Menú › Para el cliente; las mismas claves que app/panel/Menu.tsx MTAGS).
   25 nov · Cada texto va como E2("…", "…") dentro de la lista (la recibe de la pantalla): así el extractor del CMS lo ve y se edita en Super Admin › Cadenas.
   CA-7a, porción C (regla 6) · Con el catálogo encendido, o en algo que salió de un sugerido (`contiene`), los alérgenos van aparte y dicen «Puede contener»; en lo demás, como siempre.
   Comparado (regla 4): Toast y Uber Eats (los alérgenos como dato del artículo, con el aviso de preguntarle al negocio). */
const LLEVA = <T,>(E2: (a: string, b: string) => T): [string, T][] => [["pica", E2("Picante", "Spicy")], ["veg", E2("Vegetariano", "Vegetarian")], ["sg", E2("Sin gluten", "Gluten-free")], ["mar", E2("Pescado o mariscos", "Fish or shellfish")], ["lac", E2("Lácteos", "Dairy")], ["hue", E2("Huevo", "Egg")], ["nuez", E2("Maní o nueces", "Peanuts or nuts")]];
export function Lleva({ tags, contiene, es }: { tags: string[]; contiene: boolean; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), L = LLEVA(E2).filter(([k]) => tags.includes(k));
  const G: [string, string, string[]][] = contiene
    ? [["contiene", E2("PUEDE CONTENER · LO MARCÓ EL NEGOCIO", "MAY CONTAIN · MARKED BY THE BUSINESS"), L.filter(([k]) => esAlergeno(k)).map(([, l]) => l)], ["lleva", E2("ES · LO MARCÓ EL NEGOCIO", "IT IS · MARKED BY THE BUSINESS"), L.filter(([k]) => !esAlergeno(k)).map(([, l]) => l)]]
    : [["lleva", E2("LLEVA O ES · LO MARCÓ EL NEGOCIO", "CONTAINS OR IS · MARKED BY THE BUSINESS"), L.map(([, l]) => l)]];
  const V = G.filter(([, , x]) => x.length);
  if (!V.length) return null;
  return (
    <>
      {V.map(([k, t, x]) => (
        <div key={k} data-bloque={k} className="mt-3">
          <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{t}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">{x.map((y) => <Tag key={y} tone="neutral">{y.toUpperCase()}</Tag>)}</div>
        </div>
      ))}
      <div className="mt-1.5 text-pretty text-[11.5px] leading-[1.45] text-ink/60">{E2("Si tienes una alergia, pregúntale al negocio antes de pedir.", "If you have an allergy, ask the business before ordering.")}</div>
    </>
  );
}
