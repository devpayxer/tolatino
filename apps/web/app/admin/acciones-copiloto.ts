"use server";
/* 7g · Super Admin › Soporte y Colas › Ayuda con pedidos y citas: «Sugerir respuesta con El Compa» (el copiloto del equipo). Mismo origen, la
   persona del equipo de la SESIÓN (nunca un id del navegador) y el permiso de la acción que el borrador alimenta: en un caso TK-, Soporte ›
   editar (Enviar); en una ayuda escalada, Colas › aprobar (Resolver con un mensaje). lib/compa/contexto-copiloto.ts vuelve a revisar el caso con
   las lecturas de la ficha (su rol y sus ciudades). Devuelve un BORRADOR: nunca envía, nunca devuelve dinero, nunca cambia el caso. */
import { staff } from "@/lib/admin";
import type { BorradorCopiloto } from "@/lib/compa/copiloto";
import { mismoOrigen } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { db } from "@/lib/db";
import { partesSop } from "@/lib/soporte-equipo";
import { esSuNegocio, esSuPersona, partesDelCaso } from "@/lib/su-persona";

export async function copilotoSugerir(x: { caso?: string | null; cola?: string | null }): Promise<BorradorCopiloto> {
  // 9f · El resumen y el siguiente paso salen en el idioma de quien usa el Super Admin (cookie tl_lang); el borrador, en el de la persona.
  const lang = await idioma(), E2 = (a: string, b: string) => dosIdiomas(!(lang === "en"), a, b);
  if (!(await mismoOrigen())) return { ok: false, msg: E2("Abre Super Admin desde To'Latino.", "Open Super Admin from To'Latino.") };
  const s = await staff();
  if (!s) return { ok: false, msg: E2("Entra con tu cuenta del equipo.", "Sign in with your team account.") };
  const caso = typeof x?.caso === "string" ? x.caso.slice(0, 20) : null, cola = !caso && typeof x?.cola === "string" ? x.cola.slice(0, 20) : null;
  if (caso && !(s.puede("sop", "ver") && s.puede("sop", "editar"))) return { ok: false, msg: E2("Tu rol solo puede ver Soporte.", "Your role can only view Support.") };
  if (cola && !s.puede("colas", "aprobar")) return { ok: false, msg: E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue.") };
  if (!caso && !cola) return { ok: false, msg: E2("Ese caso no existe o ya se cerró.", "That case does not exist or is already closed.") };
  // 2 dic (revisión de Fable de 326c626, S3) · Lo suyo (de su persona o de un negocio suyo) lo atiende otra persona del equipo: El Compa no le escribe un
  // borrador. Las partes del caso de Soporte (las de abrirAjeno, PARTES_SOP) o las de la ayuda de Colas (caso_partes), leídas de la base antes de pedirlo.
  // Guardián equipoNoActuaSobreSuNegocio.
  const k = caso ? (await partesSop(s, caso)) ?? { cuentas: [], negocios: [] } : await partesDelCaso(null, s.id, String(cola));
  if (await esSuPersona(db(), s.id, ...k.cuentas)) return { ok: false, msg: E2("Este caso es tuyo (tu cuenta o una que se juntó con la tuya): lo atiende otra persona del equipo; El Compa no te sugiere la respuesta.", "This case is yours (your account or one merged with yours): another team member handles it; El Compa doesn’t suggest your reply.") };
  if (await esSuNegocio(db(), s.id, ...k.negocios)) return { ok: false, msg: E2("Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo atiende otra persona del equipo; El Compa no te sugiere la respuesta.", "This case is about a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member handles it; El Compa doesn’t suggest your reply.") };
  const { borrador } = await import("@/lib/compa/copiloto");
  return borrador(s, { caso, cola }, lang);
}
