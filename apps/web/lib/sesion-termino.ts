/* 23 dic (ADM-11) · La sesión del Super Admin que vence a media acción. Antes la acción redirigía a /entrar y se perdía lo escrito. Ahora falla con esta marca, conRed
   (lib/con-red.ts) la lee y la pantalla se queda como estaba. Aparte porque la usan el servidor (lib/admin.ts) y el teléfono. Nada se hizo: se corta antes de tocar la base. */
export const SESION_TERMINO = "TL_SESION_TERMINO";
/* La ruta que se estaba abriendo en /admin la pone el middleware (siempre encima de lo que mande el navegador) para volver a ella después de entrar. */
export const RUTA_ADMIN = "x-tl-ruta-admin";
export const entrarYVolver = (ruta: string | null) => (ruta && /^\/admin(?:[/?]|$)/.test(ruta) ? `/entrar?volver=${encodeURIComponent(ruta)}` : "/entrar");
