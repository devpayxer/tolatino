"use client";
/* 23 dic (Br-2) · «Creo que me discriminaron»: qué es, cómo quejarse ante el gobierno (HUD) y cómo contárselo a To'Latino sin que el negocio sepa quién fue.
   Comparado (regla 4): Zillow y Redfin lo dejan en un pie con el enlace a HUD; Airbnb tiene su propio camino para reportar discriminación, con una persona que contesta. Se toma lo de los
   dos: el gobierno primero y a la vista, y aquí mismo el reporte. Diseño: los bloques de «Reportar un problema». Todo lo decide el servidor. */
import { volverA } from "@/lib/volver-atras";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ComponentType, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { uuid } from "@/lib/uuid";
import { reportarVivienda } from "./acciones";

type Bi = { es: string; en: string };
const HUD_TEL = "1-800-669-9777", HUD_WEB = "https://www.hud.gov/fairhousing/fileacomplaint";
export type PropsDiscri = Parameters<typeof Discriminacion>[0];
export type CtxDiscri = {
  es: boolean; conSesion: boolean; lugar: { negocio: string; nombre: string; item: string | null; propiedad: Bi | null } | null; horario: Bi; dib?: ReactNode;
  txt: string; setTxt: (v: string) => void; err: string; hecho: string | null; pend: boolean; enviar: () => void; atras: () => void; verCaso: () => void; escribir: () => void;
  tel: string; llamar: () => void; hud: () => void;
};
export function Discriminacion({ es, conSesion, lugar, horario, Vista, dib }: { Vista?: ComponentType<CtxDiscri>; dib?: ReactNode; es: boolean; conSesion: boolean; lugar: { negocio: string; nombre: string; item: string | null; propiedad: Bi | null } | null; horario: Bi }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const [txt, setTxt] = useState(""), [err, setErr] = useState(""), [hecho, setHecho] = useState<string | null>(null), [clave] = useState(() => uuid()), [pend, start] = useTransition(), [desk, setDesk] = useState(false);
  useEffect(() => { const f = () => setDesk(window.innerWidth >= 1024); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  // Lo escrito se guarda en ESTE teléfono si hay que entrar primero, y se borra al enviarlo.
  const cajon = lugar ? `tl-discr-${lugar.negocio}` : "";
  useEffect(() => { if (cajon) try { const t = sessionStorage.getItem(cajon); if (t) setTxt(t.slice(0, 800)); } catch { /* sin guardado: nada */ } }, [cajon]);
  const aqui = `/soporte/discriminacion${lugar ? `?negocio=${encodeURIComponent(lugar.negocio)}${lugar.item ? `&item=${lugar.item}` : ""}` : ""}`;
  const atras = () => volverA(router, lugar ? `/n/${lugar.negocio}${lugar.item ? `?item=${lugar.item}` : ""}` : "/soporte");
  function enviar() {
    if (!lugar) return;
    if (txt.replace(/\s+/g, "").length < 10) { setErr(E2("Cuéntanos un poco más (10 letras o más).", "Tell us a bit more (10 characters or more).")); return; }
    if (!conSesion) { try { sessionStorage.setItem(cajon, txt); } catch { /* sin guardado: lo escribe otra vez */ } router.push(`/entrar?volver=${encodeURIComponent(aqui)}`); return; }
    setErr("");
    start(async () => {
      const r = await reportarVivienda({ negocio: lugar.negocio, item: lugar.item, texto: txt, clave }).catch(() => null);
      if (!r) { setErr(E2("No se pudo enviar. Revisa tu conexión y prueba otra vez.", "It could not be sent. Check your connection and try again.")); return; }
      if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); return; }
      try { sessionStorage.removeItem(cajon); } catch { /* nada */ }
      setHecho(r.numero ?? "");
    });
  }
  const gobierno: Bloque[] = [
    { type: "rows", k: E2("QUEJARTE ANTE EL GOBIERNO ES GRATIS", "FILING WITH THE GOVERNMENT IS FREE"), items: [
      { icon: "phone", t: E2(`Llama a HUD: ${HUD_TEL}`, `Call HUD: ${HUD_TEL}`), s: E2("El departamento federal de vivienda. Pide a alguien que hable español.", "The federal housing department. You can ask for Spanish."), onClick: () => { window.location.href = `tel:${HUD_TEL.replace(/-/g, "")}`; } },
      { icon: "globe", t: E2("Pon tu queja en hud.gov", "File your complaint at hud.gov"), s: E2("Tienes un año desde que pasó.", "You have one year from when it happened."), onClick: () => window.open(HUD_WEB, "_blank", "noopener") }] },
  ] as Bloque[];
  const B = (hecho !== null ? [
    { type: "head", eye: E2("VIVIENDA JUSTA", "FAIR HOUSING"), t: E2("Recibimos tu reporte", "We got your report"), onBack: atras, h1: desk ? 28 : 22 },
    { type: "note", tone: "ok", icon: "check", t: E2(`Tu reporte es el ${hecho}. Una persona del equipo lo lee (${horario.es}) y te contesta en Ayuda y soporte. El negocio no sabe que lo mandaste.`, `Your report is ${hecho}. A person on the team reads it (${horario.en}) and replies in Help and support. The business doesn’t know you sent it.`) },
    ...gobierno,
    { type: "acts", items: [{ l: E2("Ver el caso", "See the case"), v: "primary", icon: "chat", onClick: () => router.push(`/soporte?caso=${hecho}`) }, { l: E2("Listo", "Done"), v: "secondary", onClick: atras }] },
  ] : [
    { type: "head", eye: E2("VIVIENDA JUSTA", "FAIR HOUSING"), t: E2("Creo que me discriminaron", "I think I was discriminated against"),
      s: E2("Nadie puede negarte una casa, ponerte otras condiciones ni mentirte sobre si está disponible por tu raza, color, religión, sexo, país de origen, una discapacidad o porque tienes niños. Es la ley federal, tengas o no papeles.", "No one can deny you a home, set different terms or lie about whether it’s available because of your race, color, religion, sex, national origin, a disability or having children. It’s federal law, whatever your immigration status."), onBack: atras, h1: desk ? 28 : 22 },
    ...gobierno,
    ...(lugar ? [
      { type: "field", k: E2("CUÉNTASELO A TO’LATINO", "TELL TO’LATINO"), val: txt, area: true, rows: 5, max: 800, count: `${txt.length}/800`, ph: E2("Qué te dijeron, quién y qué día…", "What they said, who and what day…"), onChange: (v: string) => { setTxt(v); setErr(""); },
        help: E2(`Sobre ${lugar.propiedad ? `${lugar.propiedad.es}, de ` : ""}${lugar.nombre}. No escribas tu estatus migratorio ni tu seguro social: no hacen falta.`, `About ${lugar.propiedad ? `${lugar.propiedad.en}, from ` : ""}${lugar.nombre}. Don’t write your immigration status or social security number: they’re not needed.`) },
      { type: "note", tone: "info", icon: "lock", t: E2("El negocio no se entera de tu reporte ni de quién lo mandó. Guarda los mensajes y las fechas: sirven para tu queja.", "The business isn’t told about your report or who sent it. Keep the messages and dates: they help your complaint.") },
      err ? { type: "note", tone: "danger", icon: "warning", t: err } : null,
      { type: "acts", items: [{ l: pend ? E2("Enviando…", "Sending…") : conSesion ? E2("Enviar", "Send") : E2("Entrar y enviar", "Sign in and send"), v: "primary", icon: "check", off: pend, onClick: enviar }, { l: E2("Cancelar", "Cancel"), v: "secondary", off: pend, onClick: atras }] }]
      : [{ type: "acts", items: [{ l: E2("Escríbenos", "Write to us"), v: "primary", icon: "chat", onClick: () => router.push("/soporte?nuevo=1&tema=negocio") }] }]),
  ]).filter(Boolean) as Bloque[];
  if (Vista) return <Vista {...{ es, conSesion, lugar, horario, dib, txt, err, hecho, pend, enviar, atras }} tel={HUD_TEL} setTxt={(x) => { setTxt(x); setErr(""); }}
    verCaso={() => router.push(`/soporte?caso=${hecho}`)} escribir={() => router.push("/soporte?nuevo=1&tema=negocio")}
    llamar={() => { window.location.href = `tel:${HUD_TEL.replace(/-/g, "")}`; }} hud={() => window.open(HUD_WEB, "_blank", "noopener")} />;
  return (
    <div data-pantalla="APP-DISCRIMINACION" data-screen-label={`Creo que me discriminaron · ${desk ? "desktop" : "móvil"}`} className="min-h-full bg-paper text-ink">
      <div className="mx-auto flex flex-col gap-4" style={{ maxWidth: desk ? 640 : "none", padding: desk ? "26px 30px 64px" : "16px 16px 110px" }}><PanelBloques bloques={B} h1={desk ? 28 : 22} /></div>
    </div>
  );
}
