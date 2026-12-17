/* 17 dic · IconoCategoria — los iconos ilustrados de la página de categoría (C-018 → C-021): Creattie, estilo Z (decisión del fundador), tomados del
   Prototipo: los 69 `tgi-*` de la tabla ICN de tlcat.js y los de las plantillas de Comida (Qué se te antoja, Tipo de lugar), Belleza (Qué buscas,
   Tipo de lugar) y Hogar (Qué necesitas). Licencia de su plan Pro+, sin crédito, pero NO se reparten los archivos sueltos: van compilados aquí
   (iconos-categoria-datos.ts), nunca como .svg en public/.
   Peso: ~318 KB de texto. Por eso este es un componente de SERVIDOR (sin "use client") que pinta SOLO el icono pedido, en línea; el mapa vive en un
   módulo que nadie más importa y que ningún componente de cliente debe importar. Un id desconocido pinta «store» (nunca un error). Nueve iconos son
   provisionales y se cambiarán: nada depende de cuál es, solo del id (ver iconos-categoria-mapa.ts para subcategoría → id).
   Los ids son los del Prototipo sin «tgi-» (airplane, store…) y, de las plantillas: fc-taco, fc-lugar-rest, bc-corte, bc-lugar-spa, hc-plom… */
import { createElement, type CSSProperties, type ReactNode } from "react";

/* 17 dic · El dibujo se arma como elementos de React (nunca HTML crudo: regla semgrep tolatino-html-crudo). Los cuerpos son datos fijos del repo;
   igual, solo pasan estas etiquetas y atributos, y los id de recorte llevan la clave del icono delante (dos iconos en la misma página no chocan). */
const ETIQUETAS = new Set(["g", "path", "circle", "ellipse", "line", "polygon", "polyline", "rect", "defs", "clipPath"]);
const ATRIBUTOS = new Set(["d", "x1", "y1", "x2", "y2", "points", "cx", "cy", "r", "rx", "ry", "x", "y", "width", "height", "transform", "id", "fill-rule", "style", "clip-path"]);
const camello = (k: string) => k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
function estilo(css: string, pre: string): CSSProperties {
  const o: Record<string, string> = {};
  for (const par of css.split(";")) {
    const i = par.indexOf(":");
    if (i > 0) o[camello(par.slice(0, i).trim())] = par.slice(i + 1).trim().replace(/url\(#([^)]+)\)/g, (_, x: string) => `url(#${pre}-${x})`);
  }
  return o as CSSProperties;
}
function armar(svg: string, pre: string): ReactNode[] {
  const raiz: ReactNode[] = [];
  const pila: { tag: string; props: Record<string, unknown>; hijos: ReactNode[] }[] = [];
  const re = /<(\/?)([a-zA-Z]+)((?:\s+[a-zA-Z:-]+="[^"]*")*)\s*(\/?)>/g;
  let m: RegExpExecArray | null, n = 0;
  const poner = (el: ReactNode) => (pila.length ? pila[pila.length - 1]!.hijos : raiz).push(el);
  while ((m = re.exec(svg))) {
    const [, cierra, tag, attrs, sola] = m as unknown as [string, string, string, string, string];
    if (cierra) {
      const top = pila.pop();
      if (top && ETIQUETAS.has(top.tag)) poner(createElement(top.tag, top.props, ...top.hijos));
      continue;
    }
    const props: Record<string, unknown> = { key: n++ };
    for (const a of attrs.matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)) {
      const [k, v] = [a[1]!, a[2]!];
      if (!ATRIBUTOS.has(k)) continue;
      if (k === "style") props.style = estilo(v, pre);
      else if (k === "id") props.id = `${pre}-${v}`;
      else if (k === "clip-path") props.clipPath = v.replace(/url\(#([^)]+)\)/, (_, x: string) => `url(#${pre}-${x})`);
      else props[camello(k)] = v;
    }
    if (sola) { if (ETIQUETAS.has(tag)) poner(createElement(tag, props)); }
    else pila.push({ tag, props, hijos: [] });
  }
  return raiz;
}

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
      data-icono={tiene(ICONO_CUERPOS, clave) ? limpio : GENERICO} style={{ flex: "none", display: "block", ...style }}>{armar(cuerpo, `tgi-${clave}`)}</svg>
  );
}
