/* 30 dic (MG) · A quién llamar, listo para pintar: el nombre, su teléfono y a qué distancia atiende. Sin estilos: lo usa también quien arma los datos. */
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ParaLlamar } from "@/lib/solicitudes";

export type FilaTel = { id: string; nombre: string; foto: string | null; telefono: string | null; dato: string };
export const deLlamar = (L: ParaLlamar[], es: boolean): FilaTel[] => L.map((x) => ({ ...x, dato: x.millas < 1 ? dosIdiomas(es, "Atiende 24/7, a menos de 1 mi", "On call 24/7, under 1 mi") : dosIdiomas(es, `Atiende 24/7, a ${x.millas} mi`, `On call 24/7, ${x.millas} mi`) }));
