"use client";
/* C-018 · El buscador del header busca DENTRO de la categoría (como en las otras páginas de categoría: Categoria.tsx). No pinta nada. */
import { usarBuscadorPagina } from "../../BuscadorPagina";

export function BuscarEnCategoria({ ph, slug, label }: { ph: string; slug: string; label: string }) {
  usarBuscadorPagina(ph, `/buscar?cat=${slug}`, { slug, label });
  return null;
}
