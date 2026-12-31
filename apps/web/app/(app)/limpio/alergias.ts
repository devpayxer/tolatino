/* Los nueve alérgenos en el orden y con los nombres del dibujo aprobado (cliente.limpio). Las claves son las de lib/dieta.ts: aquí solo se dicen. */
import { NOMBRES, type NUEVE } from "@/lib/dieta";
import { dosIdiomas } from "@/lib/dos-idiomas";

type Alergeno = (typeof NUEVE)[number];
export const ALERGIAS_L: readonly Alergeno[] = ["mani", "nueces", "leche", "huevo", "trigo", "soya", "pescado", "mariscos", "sesamo"];
export const alergiaL = (k: Alergeno, es: boolean) => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return k === "sesamo" ? E2("Ajonjolí", "Sesame") : E2(NOMBRES[k].n.es, NOMBRES[k].n.en); };
