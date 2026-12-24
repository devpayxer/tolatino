import { usd } from "./dinero-comun";
/* Free y Pro: las cifras del producto (PLAN §2 «Página del negocio» y «Pro / Free»; TLOnbNeg en el prototipo).
   Un solo lugar: la ficha, el panel, Publica y el Super Admin leen de aquí. Cuando el Super Admin edite el plan
   (platform_config, Fase 2), estas son las de fábrica. El techo de Free (pedidos o citas en línea al mes) ya vive en Sistema ›
   Configuración (free_ops_cap, 10 de fábrica; 9n-6): se lee con valor()/cfgSql() de lib/config.ts, nunca una copia aquí. */
/* DO-1 (GL-1) · Las citas de un consultorio no tienen tope al mes en Free. Sus pedidos de productos sí (free_ops_cap). Los textos del panel, Publica y el
   Super Admin y el servidor preguntan aquí. */
export const citasSinTope = (cat: string | null | undefined) => cat === "NEG-SALUD";
export const PRECIO_PRO = 14.99;
/* 24 dic · Cambiar el precio es cambiar esa cifra: quien ya paga sigue con lo que aceptó y la subida se le avisa con estos días de antelación (lib/suscripcion.ts › avisarSubidasPro). */
export const AVISO_SUBIDA_DIAS = 30;
export const PRUEBA_DIAS = 30;
// 9n · Los límites Free/Pro (ítems y fotos que se ven con Free, fotos de un Pro, personas del equipo con Free) son valores de Configuración
// (free_items, free_fotos, pro_fotos, free_equipo; 0179) que un Admin cambia en Catálogo › Módulos y Free/Pro: se leen con valor()/cfgSql()
// de lib/config.ts, nunca una copia aquí (guardián limitesDelPlan).
// 26 nov · n está en DÓLARES (PRECIO_PRO = 14.99); usd recibe centavos: × 100 explícito.
export const dinero = (n: number) => usd(Math.round(n * 100));
