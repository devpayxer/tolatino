/* A dónde regresa una pantalla con ?volver=: solo una ruta de To'Latino, con sus parámetros simples («/n/negocio/viaje?s=736»). Otro sitio, «//sitio», «\\» o un ancla = null. */
export const rutaPropia = (v: unknown): string | null => typeof v === "string" && v.length <= 300 && /^\/(?!\/)[a-z0-9/_-]*(\?[a-z0-9_-]+=[a-z0-9_.:-]*(&[a-z0-9_-]+=[a-z0-9_.:-]*)*)?$/i.test(v) ? v : null;
