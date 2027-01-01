"use client";
/* 30 dic (MG) · «¿Puede hacerlo por ley?» con el diseño nuevo: qué permite la licencia, qué no, quién la dio y dónde comprobarla. Como Zocdoc y Angi. Los textos y el estado salen de Licencia.tsx. */
import { volverA } from "@/lib/volver-atras";
import { AvisoLf, FilaLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { enFrase } from "../limpio/Comun";
import { Flujo, NotasL, ResumenL, Tramo } from "../limpio/Flujo";
import { comoLic, estadoLic, fechaTz, noPuede, type PropsLicencia } from "./Licencia";

export function LicenciaL({ l, tz, lang }: PropsLicencia) {
  const es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b), r = useRouter(), L = (x: { es: string; en: string } | null) => (x ? x[lang] || x.es : "");
  const fija = <div data-screen-label="Licencia · línea fija"><AvisoLf t={E2("Nadie te garantiza un resultado.", "No one can guarantee you a result.")} d={E2("Si alguien te promete que aprueban tu caso o que te devuelven más impuestos, desconfía. La licencia dice lo que puede hacer, no cómo va a salir.", "If someone promises your case will be approved or a bigger tax refund, be wary. A license says what they can do, not how it will turn out.")} /></div>;
  const c = <><p className="lc-gris">{E2("Lo que su licencia le permite, quién la emitió y cómo la verificas tú mismo.", "What their license allows, who issued it and how to check it yourself.")}</p>{fija}
    {l.licencias.map((x, i) => { const st = estadoLic(x, E2, fechaTz(x.checked, es, tz)), no = noPuede(l.cant, L(x.cannot), i), ok = x.status === "valid";
      return <Tramo key={x.id} t={L(x.title)} data-screen-label="Licencia · tarjeta"><p className="lcf-est" data-tono={ok ? "ok" : x.status === "review" ? "av" : "ro"}>{enFrase(st.ok)}</p><h3>{E2("Lo que puede hacer", "What they can do")}</h3><p>{L(x.can)}</p>{no ? <AvisoLf tono="av" t={E2("Lo que no puede", "What they cannot do")} d={no} /> : null}
        <ResumenL filas={[[E2("Emitida por", "Issued by"), L(x.issuer)], [E2("Número", "Number"), x.number ? `${x.label} ${x.number}` : "—"], [E2("Estado", "Status"), st.l], [E2("Próxima revisión", "Next check"), ok ? fechaTz(x.next, es, tz) : "—"]]} />
        <FilaLf i="escu" href={x.url} fuera t={x.local ? E2("Busca la autoridad de tu estado", "Find your state’s authority") : E2("Verifícala tú en el registro oficial", "Check it yourself in the official registry")} d={x.site} /></Tramo>; })}
    <NotasL titulo={E2("Cómo la verificamos", "How we verify it")} l={comoLic(l, E2).map((t) => ["ok", t])} /></>;
  return <Flujo es={es} pantalla="APP-NEG-LICENCIA" etiqueta={`APP-NEG-LICENCIA · ${l.id}`} titulo={E2("¿Puede hacerlo por ley?", "Are they allowed by law?")} sub={l.nombre} volver={() => volverA(r, `/n/${l.id}`)} izq={c} barra={null} />;
}
