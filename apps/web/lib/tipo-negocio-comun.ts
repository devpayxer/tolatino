/* 21 dic (catálogo abierto, CA-3 · docs/diseno/plan/catalogo-abierto.md punto 3 y revisión 4, 8 y 9) · El tipo de negocio sale de la base
   (subcategories.business_type, 0520), nunca del nombre de la subcategoría. El servidor lo lee en la misma consulta que trae el negocio
   (TIPO_SQL en lib/tipo-negocio.ts) y aquí solo se decide cuál vale: el tipo forzado por el Super Admin gana si es uno de los de ese motor;
   si no, el de sus subcategorías; si tampoco es de ese motor, el de fábrica. Sin acceso a la base (lo usa también el navegador).
   Guardián tipoNoPorNombre: ningún mapa nombre → tipo vuelve al código. */
export function tipoDe<K extends string>(validos: readonly K[], tipo: string | null | undefined, forzado: string | null | undefined, defecto: K): K {
  if (forzado && (validos as readonly string[]).includes(forzado)) return forzado as K;
  if (tipo && (validos as readonly string[]).includes(tipo)) return tipo as K;
  return defecto;
}
