"use server";
import { dispositivo } from "@/lib/cuenta";
import { pedirLlamadaDesdeLink } from "@/lib/llamada";
import { ventanaISO } from "@/lib/mandao-vista";
import { actuarLink, type Lugar } from "@/lib/reparto-envios";

/* 9w-11 · Las acciones del link de la otra persona (R-002, Envio-Link.dc.html). SIN SESIÓN: la persona se reconoce por su token y por el dispositivo que lo
   abrió primero (la cookie tl_dev); nada de esto lee ni escribe una cuenta (guardián linkSinSesion). La dirección y la hora valen UNA vez; después el link
   solo sigue el envío. Cada una devuelve las palabras que se enseñan. */
type Bi = { es: string; en: string };
const TOKEN = /^[A-Za-z0-9_-]{22}$/;
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
const FIN = no("Este link ya no sirve.", "This link no longer works.");

export async function lkConfirmar(token: string, d: { calle?: string; apto?: string; zip?: string; notas?: string; lat?: number; lng?: number; dia?: string; hora?: number }): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const disp = await dispositivo(false);
  if (!disp || !TOKEN.test(String(token ?? ""))) return FIN;
  const lugar: Lugar | null = d.calle && Number.isFinite(d.lat) && Number.isFinite(d.lng)
    ? { calle: String(d.calle).slice(0, 120), apto: d.apto ? String(d.apto).slice(0, 20) : null, zip: String(d.zip ?? ""), notas: d.notas ? String(d.notas).slice(0, 160) : null, punto: { lat: Number(d.lat), lng: Number(d.lng) } } : null;
  const ventana = d.dia ? ventanaISO(String(d.dia), Number(d.hora)) : null;
  if (d.dia && !ventana) return no("Escoge el día y la hora.", "Pick the day and time.");
  return actuarLink(String(token), disp, { lugar, ventana });
}
/* «Llamar» con el número oculto: el teléfono marca el de To'Latino, nunca el del repartidor ni el de quien pidió. */
export async function lkLlamar(token: string, tramo: string): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  const disp = await dispositivo(false);
  if (!disp || !TOKEN.test(String(token ?? "")) || !/^\d{1,18}$/.test(String(tramo ?? ""))) return FIN;
  const r = await pedirLlamadaDesdeLink(String(token), disp, String(tramo));
  return r.ok ? { ok: true, numero: r.numero } : r;
}
