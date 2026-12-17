/* 17 dic · IconoCategoria — los iconos ilustrados de la página de categoría (C-018 → C-021): Creattie, estilo Z (decisión del fundador), tomados del
   Prototipo: los 69 `tgi-*` de la tabla ICN de tlcat.js y los de las plantillas de Comida (Qué se te antoja, Tipo de lugar), Belleza (Qué buscas,
   Tipo de lugar) y Hogar (Qué necesitas). Licencia de su plan Pro+, sin crédito, pero NO se reparten los archivos sueltos: van compilados aquí
   (iconos-categoria-datos.ts), nunca como .svg en public/.
   Peso: ~318 KB de texto. Por eso este es un componente de SERVIDOR (sin "use client") que pinta SOLO el icono pedido, en línea; el mapa vive en un
   módulo que nadie más importa y que ningún componente de cliente debe importar. Un id desconocido pinta «store» (nunca un error). Nueve iconos son
   provisionales y se cambiarán: nada depende de cuál es, solo del id (ver iconos-categoria-mapa.ts para subcategoría → id).
   Los ids son los del Prototipo sin «tgi-» (airplane, store…) y, de las plantillas: fc-taco, fc-lugar-rest, bc-corte, bc-lugar-spa, hc-plom… */
import type { CSSProperties } from "react";

/* Los datos se piden con import() DENTRO del componente asíncrono (de servidor): así, aunque el índice del paquete lo importe un componente de cliente, los 318 KB
   quedan en un trozo aparte que el navegador no descarga (y un uso desde cliente falla a la vista, porque un componente asíncrono no corre ahí). */
const GENERICO = "store";
const tiene = (o: Record<string, string>, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export async function IconoCategoria({ id, size = 56, titulo, style }: { id: string; size?: number; titulo?: string; style?: CSSProperties }) {
  const { ICONO_ALIAS, ICONO_CUERPOS } = await import("./iconos-categoria-datos");
  const resolver = (k: string): string => (tiene(ICONO_ALIAS, k) ? ICONO_ALIAS[k]! : k);
  const limpio = id.startsWith("tgi-") ? id.slice(4) : id;
  const clave = resolver(limpio);
  const cuerpo = tiene(ICONO_CUERPOS, clave) ? ICONO_CUERPOS[clave]! : ICONO_CUERPOS[resolver(GENERICO)]!;
  return (
    <svg viewBox="0 0 192 192" width={size} height={size} focusable="false" {...(titulo ? { role: "img", "aria-label": titulo } : { "aria-hidden": true })}
      data-icono={tiene(ICONO_CUERPOS, clave) ? limpio : GENERICO} style={{ flex: "none", display: "block", ...style }} dangerouslySetInnerHTML={{ __html: cuerpo }} />
  );
}
