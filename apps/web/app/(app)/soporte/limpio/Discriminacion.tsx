"use client";
/* «Creo que me discriminaron» en la app nueva. Solo pinta: los textos de la ley y el envío son los de ../discriminacion/Discriminacion.tsx. */
import "@tolatino/ui/limpio-ayuda.css";
import { BarraAtras, Grupo, Renglon } from "@tolatino/ui/limpio-mas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxDiscri } from "../discriminacion/Discriminacion";

export function DiscriVista(c: CtxDiscri) {
  const E2 = (a: string, b: string) => dosIdiomas(c.es, a, b), { lugar } = c;
  const gobierno = <Grupo t={E2("Quejarte ante el gobierno es gratis", "Filing with the government is free")}>
    <Renglon ic="tel" t={E2(`Llama a HUD: ${c.tel}`, `Call HUD: ${c.tel}`)} d={E2("El departamento federal de vivienda. Pide a alguien que hable español.", "The federal housing department. You can ask for Spanish.")} al={c.llamar} />
    <Renglon ic="comp" t={E2("Pon tu queja en hud.gov", "File your complaint at hud.gov")} d={E2("Tienes un año desde que pasó.", "You have one year from when it happened.")} al={c.hud} />
  </Grupo>;
  return (
    <div data-lc="" data-ayn="" data-pantalla="APP-DISCRIMINACION" data-screen-label="Creo que me discriminaron" className="lc-pag"><div className="lc-ayp">
      <BarraAtras t={E2("Vivienda justa", "Fair housing")} volver={E2("Volver", "Back")} al={c.atras} h1={false} />
      {c.hecho !== null ? <>
        <div className="lc-nada" data-numero={c.hecho}>{c.dib}<h1 className="lc-hola">{E2("Recibimos tu reporte", "We got your report")}</h1>
          <p>{E2(`Tu reporte es el ${c.hecho}. Una persona del equipo lo lee (${c.horario.es}) y te contesta en Ayuda y soporte. El negocio no sabe que lo mandaste.`, `Your report is ${c.hecho}. A person on the team reads it (${c.horario.en}) and replies in Help and support. The business doesn’t know you sent it.`)}</p>
          <button type="button" className="lc-gde" onClick={c.verCaso}>{E2("Ver el caso", "See the case")}</button><button type="button" className="lc-b2" onClick={c.atras}>{E2("Listo", "Done")}</button></div>
        {gobierno}
      </> : <>
        <h1 className="lc-hola">{E2("Creo que me discriminaron", "I think I was discriminated against")}</h1>
        <p>{E2("Nadie puede negarte una casa, ponerte otras condiciones ni mentirte sobre si está disponible por tu raza, color, religión, sexo, país de origen, una discapacidad o porque tienes niños. Es la ley federal, tengas o no papeles.", "No one can deny you a home, set different terms or lie about whether it’s available because of your race, color, religion, sex, national origin, a disability or having children. It’s federal law, whatever your immigration status.")}</p>
        {gobierno}
        {lugar ? <>
          <Grupo t={E2("Cuéntaselo a To’Latino", "Tell To’Latino")}>
            <label className="lc-campo"><b>{E2("Qué te dijeron, quién y qué día", "What they said, who and what day")}</b>
              <textarea className="lc-tex" rows={4} maxLength={800} value={c.txt} onChange={(e) => c.setTxt(e.target.value)} placeholder={E2("Qué te dijeron, quién y qué día…", "What they said, who and what day…")} /></label>
            <small className="lc-cta">{c.txt.length}/800</small>
            <p className="lc-gris lc-baj">{E2(`Sobre ${lugar.propiedad ? `${lugar.propiedad.es}, de ` : ""}${lugar.nombre}. No escribas tu estatus migratorio ni tu seguro social: no hacen falta.`, `About ${lugar.propiedad ? `${lugar.propiedad.en}, from ` : ""}${lugar.nombre}. Don’t write your immigration status or social security number: they’re not needed.`)}</p>
            <p className="lc-gris lc-baj">{E2("El negocio no se entera de tu reporte ni de quién lo mandó. Guarda los mensajes y las fechas: sirven para tu queja.", "The business isn’t told about your report or who sent it. Keep the messages and dates: they help your complaint.")}</p>
          </Grupo>
          <div className="lc-barra">
            {c.err ? <p role="alert" className="lc-err">{c.err}</p> : null}
            <button type="button" className="lc-gde" disabled={c.pend} onClick={c.enviar}>{c.pend ? E2("Enviando…", "Sending…") : c.conSesion ? E2("Enviar", "Send") : E2("Entrar y enviar", "Sign in and send")}</button>
            <button type="button" className="lc-b2" disabled={c.pend} onClick={c.atras}>{E2("Cancelar", "Cancel")}</button>
          </div>
        </> : <div className="lc-barra"><button type="button" className="lc-gde" onClick={c.escribir}>{E2("Escríbenos", "Write to us")}</button></div>}
      </>}
    </div></div>
  );
}
