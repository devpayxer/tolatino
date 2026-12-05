/* 9w-11 · El Compa en Mandao SOLO PREPARA el asistente (plan repartidor-envios-mandao.md §6.2; guardián compaSoloPrellena).
   «Mándale el sancocho a abuela y que traigan el táper» → un BORRADOR: qué quiere hacer, para quién, qué es y si trae algo de vuelta, y el asistente se abre
   en el paso que falta. Este archivo es puro: no tiene red, ni base, ni sesión, ni nada que pague, cree un envío o confirme algo; lo que devuelve es un
   borrador que la persona revisa y paga ELLA en el último paso («Pedir Mandao»). Hoy corre con reglas (como el simulador del Compa); cuando el modelo
   escriba el borrador, su respuesta entra por esta misma forma y su gasto cuenta en el tope de El Compa. */
export type GenteCompa = { id: string; nombre: string; apodo: string }[];
export type Borrador = { tipo: "send" | "fetch"; gente: string | null; categoria: "comida" | "llaves" | "documentos" | "ropa" | "regalo" | null; que: string; vuelta: boolean; paso: 1 | 2 };
const sin = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const CATEGORIAS: [Borrador["categoria"], RegExp][] = [["llaves", /llave|keys?\b/], ["comida", /comida|sancocho|almuerzo|cena|arroz|habichuela|food|lunch|dinner/], ["documentos", /papel|documento|document|paper/], ["ropa", /ropa|camisa|vestido|clothes|shirt|dress/], ["regalo", /regalo|cumple|gift|birthday/]];
const COSAS: [RegExp, string][] = [[/sancocho/, "Sancocho"], [/llave|keys?\b/, "Llaves"], [/papel|documento|document|paper/, "Documentos"], [/ropa|clothes/, "Ropa"], [/regalo|gift/, "Regalo"], [/comida|food/, "Comida casera"]];
export function prellenarMandao(texto: string, gente: GenteCompa): Borrador | null {
  const t = sin(String(texto ?? "")).trim().slice(0, 300);
  if (t.length < 3) return null;
  const tipo: Borrador["tipo"] = /traeme|traiganme|traigame|recoge|recoger|buscame|bring me|pick up|fetch/.test(t) ? "fetch" : "send";
  // «para quién»: el nombre o el apodo de alguien de «tu gente» (la palabra entera, sin importar mayúsculas ni tildes).
  const quien = gente.find((g) => [g.apodo, g.nombre.split(" ")[0] ?? ""].some((n) => { const k = sin(n).trim(); return k.length >= 3 && new RegExp(`(^|[^a-z])${k.replace(/[^a-z0-9 ]/g, "")}([^a-z]|$)`).test(t); })) ?? null;
  const categoria = CATEGORIAS.find(([, r]) => r.test(t))?.[0] ?? null;
  const cosa = COSAS.find(([r]) => r.test(t))?.[1] ?? "";
  return { tipo, gente: quien?.id ?? null, categoria, que: cosa, vuelta: /taper|de vuelta|devuelv|devuelve|back|return/.test(t), paso: quien ? 2 : 1 };
}
