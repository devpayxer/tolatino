// 31 dic · Guardián contactoDelRecomendado: el contacto que deja quien recomienda un negocio es solo para el equipo.
//   (1) recommendations.contact_phone lo guarda recomendar/acciones.ts y lo lee lib/admin-colas.ts (el caso del equipo); nadie más lo nombra;
//   (2) ninguna consulta de la app a seed_listings (los negocios sin reclamar) nombra «phone» ni pide todas las columnas: ni se copia al crearla ni viaja a una página;
//   (3) las dos pantallas que los pintan (SemillasComida y la Lista nueva) no llaman a nadie: no llevan «phone» ni «tel:».
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesContactoRecomendado.cjs. Lo que pasa de verdad: pruebas/e2e/ana9g.cjs (6) y rec1j.cjs (D).
const G = "contactoDelRecomendado";
export const NOMBRE = G;
const APP = "apps/web/app/(app)/", CON_CONTACTO = new Set([`${APP}recomendar/acciones.ts`, "apps/web/lib/admin-colas.ts"]);
const PANTALLAS = [`${APP}c/[slug]/SemillasComida.tsx`, `${APP}limpio/Lista.tsx`, `${APP}c/[slug]/Armazon.tsx`];
/* Los textos entre acentos graves que nombran la tabla (una consulta con otra adentro cuenta entera). */
const consultas = (t) => [...t.matchAll(/`[^`]*\bseed_listings\b[^`]*`/g)].map((m) => m[0]);

export function contactoDelRecomendado({ existsSync, falla, sinComent, archivos }) {
  for (const f of [...CON_CONTACTO, ...PANTALLAS]) if (!existsSync(f)) falla(G, f, 0, "falta un archivo que este guardián mira: si cambió de sitio, actualiza su lista");
  let vistas = 0;
  for (const f of archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x))) {
    const t = sinComent(f);
    if (/\brecommendations\b/.test(t) && /\bcontact_phone\b/.test(t) && !CON_CONTACTO.has(f)) falla(G, f, 0, "nombra recommendations.contact_phone: ese contacto lo guarda recomendar/acciones.ts y lo lee solo el caso del equipo (lib/admin-colas.ts)");
    if (!/\bseed_listings\b/.test(t)) continue;
    const C = consultas(t); vistas += C.length;
    if (!C.length) falla(G, f, 0, "nombra seed_listings fuera de una consulta entre acentos graves: así este guardián no la puede leer");
    for (const q of C) if (/\bphone\b|\bselect\s+(?:\w+\.)?\*|,\s*\w+\.\*|\breturning\s+(?:\w+\.)?\*|to_jsonb?\(/i.test(q)) falla(G, f, 0, "una consulta a seed_listings nombra «phone» o pide todas las columnas: un negocio sin reclamar no lleva ningún contacto");
  }
  if (vistas < 6) falla(G, "apps/web", 0, `solo encontró ${vistas} consultas a seed_listings: el guardián dejó de verlas`);
  for (const f of PANTALLAS) {
    if (!existsSync(f)) continue;
    const t = sinComent(f), L = f.endsWith("Armazon.tsx") ? (/semillas: \{[^;]*items:[^}]*\}/.exec(t)?.[0] ?? "phone") : t;
    if (/\bphone\b|tel:\$|["'`]tel:/.test(L)) falla(G, f, 0, "la pantalla de los negocios sin reclamar no lleva contacto ni llama: abre «Reclamar» (/publica?semilla=…)");
  }
}
