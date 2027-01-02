"use client";
/* Seguridad · S-65 · La llave en la pantalla: la da el servidor (lib/llave-servidor.ts) y aquí solo se lleva. Sin llave no se manda nada. Con lo último hecho y sin ver, tampoco:
   se enseña lo que ya se hizo y la persona decide si hace otro. */
import { pedirLlave, verLlave } from "@/app/(app)/llave/acciones";
import { conRed } from "./con-red";
import { fechaEn } from "./zona";
import type { ClaseLlave, Como, Hecho } from "./llave-servidor";

type Bi = { es: string; en: string };
export const YA_HECHO: Bi = { es: "Ya lo pediste. Mira lo que hiciste o toca «Hacer otro».", en: "You already placed it. See what you did or tap “Make another”." };
const YA_EQUIPO = (h: Hecho, tz: string | null): Bi => {
  const f = (es: boolean) => fechaEn(h.cuando, es, tz, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return { es: `Lo último que mandaste aquí sí quedó hecho (${f(true)}). Revísalo; si quieres hacer otro, toca otra vez.`, en: `The last one you sent here did go through (${f(false)}). Check it; to make another, tap again.` };
};
export type Llave = ReturnType<typeof llaveDe>;
export function llaveDe(clase: ClaseLlave, sobre: string, alHecho: (h: Hecho) => void = () => undefined) {
  const clave = { current: "" }, tz = { current: null as string | null };
  let hecho: Hecho | null = null, ultima = "", avisado = false, cola: Promise<unknown> = Promise.resolve();
  // Una petición detrás de otra: quien llega con una en vuelo espera su resultado.
  const pedir = (como: () => Como | undefined): Promise<Bi | null> => {
    const p = cola.then(async (): Promise<Bi | null> => {
      const x = como();
      if (x === undefined) return null;
      const r = await conRed(() => pedirLlave(clase, sobre, x), { repetible: true });
      if (!r.ok) return r.msg;
      clave.current = r.clave ?? ""; hecho = r.hecho; tz.current = r.tz;
      if (!hecho) return null;
      alHecho(hecho);
      return YA_HECHO;
    });
    cola = p.catch(() => undefined);
    return p;
  };
  const mostrar = () => { if (hecho) alHecho(hecho); return YA_HECHO; };
  const l = {
    clave, tz,
    /** Antes de mandar (y al abrir): null si hay llave; si no, por qué no se manda. */
    lista: async (): Promise<Bi | null> => (await cola, hecho ? mostrar() : pedir(() => (clave.current || hecho ? undefined : null))),
    /** Un «no» definitivo, o cambió lo que se manda: el servidor da otra (o enseña lo que esta ya hizo). */
    otra: (): Promise<Bi | null> => { const no = clave.current || ultima; ultima = ""; return no ? pedir(() => ({ no })) : l.lista(); },
    /** La persona vio lo que hizo y quiere hacer otro. */
    hacerOtro: (): Promise<Bi | null> => { hecho = null; return pedir(() => ({ otro: true })); },
    /** El servidor dijo que lo de esta llave ya estaba hecho, y no es lo que la persona mandaba ahora: se enseña, y no se manda nada hasta que decida. */
    yaEstaba: (h: Hecho) => { hecho = h; alHecho(h); },
    /** Llegó una respuesta. Un «no» (o sin señal): el próximo envío le vuelve a preguntar al servidor qué llave va. false: era un «hecho» que otra pantalla ya había enseñado (se enseña aquí también, no se sigue como si fuera nuevo). */
    contesto: async (r: { ok: boolean; numero?: unknown; verificar?: unknown }, ver: string | null = null): Promise<boolean> => {
      if (!clave.current || (!r.ok && r.verificar)) return true;
      const k = clave.current; clave.current = "";
      if (!r.ok) { ultima = k; return true; }
      const v = await Promise.race([verLlave(k).catch(() => null), new Promise<null>((s) => setTimeout(() => s(null), 2500))]);
      if (!v?.antes) return true;
      hecho = { numero: typeof r.numero === "string" ? r.numero : null, cuando: new Date().toISOString(), ver };
      alHecho(hecho);
      return false;
    },
    /** Las hojas del equipo y del panel: con lo último hecho y sin ver, el primer toque lo dice y el segundo hace otro. otraTrasNo: el cobro no lleva la tarjeta en su llave: tras un «no», otra. */
    mandar: async <T extends { ok: boolean }, F>(fn: (clave: string) => Promise<T>, no: (m: Bi) => F, otraTrasNo = false): Promise<T | F> => {
      const falta = avisado ? await l.hacerOtro() : await l.lista(), h = hecho as Hecho | null;
      avisado = !!falta && !!h;
      if (falta) return no(h ? YA_EQUIPO(h, tz.current) : falta);
      const r = await fn(clave.current);
      // Un «no» conserva la llave (el mismo toque sigue lo que quedó a medias); un «hecho» que ya se había enseñado no se dice como nuevo.
      if (r.ok) { if (!(await l.contesto(r)) && hecho) { avisado = true; return no(YA_EQUIPO(hecho as Hecho, tz.current)); } }
      else if ((otraTrasNo || (r as { otra?: unknown }).otra) && !(r as { verificar?: unknown }).verificar) await l.otra(); // otra: el servidor dijo que ese intento terminó sin salir
      return r;
    },
  };
  return l;
}
/* La hoja del equipo pide su llave al abrirse. */
export function abrirLlave(clase: ClaseLlave, sobre: string): Llave { const l = llaveDe(clase, sobre); void l.lista(); return l; }
