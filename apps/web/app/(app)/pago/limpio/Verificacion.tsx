"use client";
/* 30 dic (LV, MG) · «Tu banco pide confirmar», con el dibujo nuevo (cliente.limpio). Solo pinta: abrir el banco, comprobar en el servidor y volver a enviar siguen en ../Verificacion.tsx. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { AvisoLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";

export type VistaVerificacion = { es: boolean; fin: string; monto: string; texto: string; pie: string; prueba: boolean; error: string; ocupado: boolean; confirmar: () => void; noFuiYo: () => void; cerrar: () => void };
export function VerificacionL({ es, fin, monto, texto, pie, prueba, error, ocupado, confirmar, noFuiYo, cerrar }: VistaVerificacion) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <Hoja data-screen-label="Verificación del banco" data-pantalla="PAGO-3DS" t={fin ? E2("La verificación terminó", "The verification is over") : E2("Tu banco pide confirmar", "Your bank asks you to confirm")} cerrarL={E2("Cerrar", "Close")} onCerrar={cerrar}
      pie={fin ? <button type="button" className="lc-gde" onClick={cerrar}>{E2("Volver", "Go back")}</button> : <>
        <button type="button" className="lc-gde" disabled={ocupado} onClick={confirmar}>{ocupado ? E2("Esperando a tu banco…", "Waiting for your bank…") : E2("Confirmar con mi banco", "Confirm with my bank")}</button>
        {prueba ? <button type="button" className="lc-b2" disabled={ocupado} onClick={noFuiYo}>{E2("No fui yo", "It was not me")}</button> : null}</>}>
      {fin ? <p role="alert" data-pieza="verificacion-terminada">{fin}</p> : <>
        <h2>{monto}</h2><p>{texto}</p>
        {prueba ? <AvisoLf tono="av" t={E2("Banco de prueba", "Test bank")} d={E2("Así se ve la pregunta de un banco de verdad. Elige qué contesta tu banco.", "This is how a real bank's question looks. Choose what your bank answers.")} /> : null}
        {error ? <p role="alert" className="lf-err">{error}</p> : null}<p className="lc-gris">{pie}</p></>}
      <p className="lc-gris">{E2("Pago seguro con Stripe, 3D Secure", "Secured by Stripe, 3D Secure")}</p>
    </Hoja>);
}
