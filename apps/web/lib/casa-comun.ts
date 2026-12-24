/* 23 dic · Hogar H-7 · Las opciones de una casa (las mismas de «Tu casa» al pedir un servicio, n/[id]/Oficios.tsx) y cómo se leen. Sin servidor. */
import { dosIdiomas } from "@/lib/dos-idiomas";
type L = [string, string, string][];
export const TIPO: L = [["casa", "Casa", "House"], ["apto", "Apartamento", "Apartment"], ["duplex", "Dúplex o twin", "Duplex or twin"], ["movil", "Casa móvil", "Mobile home"]];
export const DUENO: L = [["dueno", "Soy dueño", "I own"], ["inq", "Soy inquilino", "I rent"], ["land", "Tengo propiedades de renta", "I have rental properties"]];
export const ANIO: L = [["pre50", "Antes de 1950", "Before 1950"], ["50", "1950–1979", "1950–1979"], ["80", "1980–1999", "1980–1999"], ["00", "2000 o después", "2000 or later"]];
export const MASCOTAS: L = [["no", "No", "No"], ["perro", "Perro", "Dog"], ["gato", "Gato", "Cat"], ["otra", "Otra", "Other"]];
export const CALEF: L = [["caldera", "Caldera (agua o vapor)", "Boiler (water or steam)"], ["horno", "Horno de aire", "Furnace"], ["bomba", "Bomba de calor", "Heat pump"], ["zocalo", "Eléctrica de zócalo", "Electric baseboard"]];
export const CALENT: L = [["gas", "Gas", "Gas"], ["elec", "Eléctrico", "Electric"], ["sintanque", "Sin tanque", "Tankless"], ["aceite", "Aceite", "Oil"]];
export const EDAD: L = [["5", "Menos de 5 años", "Under 5 years"], ["10", "5 a 10", "5 to 10"], ["20", "10 a 20", "10 to 20"], ["mas", "Más de 20", "Over 20"], ["ns", "No sé", "Not sure"]];
export const lee = (l: L, k: string | null | undefined, es: boolean) => { const x = l.find((z) => z[0] === k); return x ? dosIdiomas(es, x[1], x[2]) : ""; };
type C = { kind: string; tenure: string; beds: number | null; baths: number | null };
export const metaCasa = (c: C, es: boolean) => [lee(TIPO, c.kind, es), c.beds != null ? dosIdiomas(es, `${c.beds} ${c.beds === 1 ? "cuarto" : "cuartos"}`, `${c.beds} ${c.beds === 1 ? "bedroom" : "bedrooms"}`) : "",
  c.baths ? dosIdiomas(es, `${c.baths} ${c.baths === 1 ? "baño" : "baños"}`, `${c.baths} ${c.baths === 1 ? "bath" : "baths"}`) : "", lee(DUENO, c.tenure, es)].filter(Boolean).join(" · ").toUpperCase();
