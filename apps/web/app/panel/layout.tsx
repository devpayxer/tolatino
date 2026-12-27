import { CompuertaApp } from "@/app/_cascara/Compuerta";
import { MomentoAvisos } from "@/app/_cascara/HojaPermiso";
import { idioma } from "@/lib/idioma";
import { anchoInicial } from "@/lib/ancho";
import { AnchoInicial } from "@/app/_ancho/Ancho";
import { titulo } from "@/lib/titulo";

export const generateMetadata = titulo("Panel · To'Latino", "Dashboard · To'Latino", { robots: { index: false, follow: false } });
export const dynamic = "force-dynamic";

/* El panel del negocio tiene su propio marco (sin el encabezado del sitio): barra del negocio en el teléfono, menú en
   escritorio. Cada página revisa la cuenta y la membresía en el servidor. */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  // 8a · Dentro de To'Latino Negocios: «Actualiza la app», la pausa o el aviso suave (en la web, nada).
  const [aviso, lang, w] = await Promise.all([CompuertaApp(), idioma(), anchoInicial()]);
  // 8c · En Negocios, al abrir el panel: la hoja previa de los avisos (una vez por teléfono).
  return <AnchoInicial w={w}>{aviso}{children}<MomentoAvisos es={lang === "es"} /></AnchoInicial>;
}
