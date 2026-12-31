"use client";
/* 30 dic (MG) · Escoger, apuntarse, llena y «no se ofrece», con el dibujo aprobado (interruptor cliente.limpio). Solo pinta: todo lo calculado y las acciones llegan de [id]/Oferta.tsx. */
import { Foto } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, FilaLf, DiceLf, Kv } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { AlergiaEscrita } from "../../n/[id]/pagar/AlergiaPedido";
import { conCentavos, sinPuntos } from "../../limpio/dinero";
import { MetodoPago, tarjetaL, type Tarjeta } from "../../pago/MetodoPago";
import { TarjetasLimpias } from "../../pago/limpio/Tarjetas";
import type { Pago } from "../piezas";
import { Alergias, Escoger, Raiz, Titulo } from "./Comun";

type Bi = { es: string; en: string };
type Plato = { id: string; nombre: Bi; descr: Bi; foto: string | null; alergenos: string[] };

export function Llena({ es, pantalla, nombre, pil, t, s, boton, volver, atras, foto, aviso }: { es: boolean; pantalla: string; nombre: string; pil: string; t: string; s: string; boton: { t: string; off: boolean; on: () => void }; volver: () => void; atras: string; foto: string; aviso: string | null }) {
  return (
    <Raiz es={es} pantalla={pantalla} titulo={nombre} volver={volver} atras={atras} aviso={aviso}>
      <div className="sm-llena"><Foto src={foto} alt="" sizes="(min-width: 1024px) 700px, 100vw" /><div><span className="lf-est">{pil}</span><h2>{t}</h2><p>{s}</p><button type="button" className="lc-gde" disabled={boton.off} onClick={boton.on}>{boton.t}</button></div></div>
    </Raiz>);
}

export function Escogiendo(p: { es: boolean; nombre: string; negocio: string; corte: string; volver: () => void; tamanos: { dias: number; precio: string }[]; dias: number; elegirTam: (d: number) => void; semana: string; platos: Plato[]; cuantos: Record<string, number>; suma: number; al: AlergiaEscrita; setAl: (a: AlergiaEscrita) => void; atiende: boolean; onCuantos: (x: Record<string, number>) => void; onLleno: () => void; precio: string; seguir: () => void; avisoAlergia: string | null; aviso: string | null }) {
  const { es, dias } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const escogidos = p.platos.filter((x) => p.cuantos[x.id]);
  const barra = <button type="button" className="lc-gde lf-reparte" onClick={p.seguir}><span>{E2("Seguir", "Continue")}</span><span className="lc-oculto"> · </span><span>{conCentavos(p.precio)}</span></button>;
  return (
    <Raiz es={es} pantalla="SEMANA-ESCOGER" titulo={p.nombre} volver={p.volver} atras={p.negocio} aviso={p.aviso} barra={barra}
      lado={<><h2>{E2("Tu semana", "Your week")}</h2>{escogidos.length ? escogidos.map((x) => <Kv key={x.id} k={`${p.cuantos[x.id]} ${es ? x.nombre.es : x.nombre.en}`} v="" />) : <p className="lc-gris">{E2("El menú de la cocina.", "The kitchen’s menu.")}</p>}<Kv total k={E2(`${dias} platos`, `${dias} meals`)} v={conCentavos(p.precio)} /></>}>
      <h2>{E2("¿Cuántos platos a la semana?", "How many meals a week?")}</h2>
      <div className="sm-tam" role="radiogroup" aria-label={E2("Platos por semana", "Meals per week")}>{p.tamanos.map((t) => <button key={t.dias} type="button" role="radio" aria-checked={t.dias === dias} onClick={() => p.elegirTam(t.dias)}><b>{t.dias}</b><span>{E2("platos", "meals")}</span><em>{t.precio}</em></button>)}</div>
      <Titulo t={p.semana} cuenta={E2(`${p.suma} de ${dias}`, `${p.suma} of ${dias}`)} lleno={p.suma === dias} />
      <p className="lc-gris">{p.corte}</p>
      <p className="lc-gris">{E2("Si una semana no escoges, va el menú de la cocina. Si ese menú lleva algo que marcaste como alergia, no se cobra hasta que escojas.", "If you don’t choose one week, you get the kitchen’s menu. If that menu has something you marked as an allergy, you aren’t charged until you choose.")}</p>
      <Escoger es={es} platos={p.platos} dias={dias} cuantos={p.cuantos} alergenos={p.al.alergenos} onCambio={p.onCuantos} onLleno={p.onLleno} />
      <Alergias es={es} negocio={p.negocio} atiende={p.atiende} al={p.al} onCambio={p.setAl} />
      {p.avisoAlergia ? <AvisoLf tono="av" t={p.avisoAlergia} d={E2("Ninguna cocina puede garantizar cero contacto con un alérgeno. Si tu alergia es grave, llama antes de pedir.", "No kitchen can guarantee zero contact with an allergen. If your allergy is severe, call before ordering.")} /> : null}
    </Raiz>);
}

export function Apuntando(p: {
  es: boolean; negocio: string; volver: () => void; atras: string; cuando: string; despues: string; recoge: { t: string; d: string }; zona: { t: string; d: string };
  pago: Pago; tarjetas: Tarjeta[]; t: Tarjeta | null; pm: string | null; hoja: boolean; setHoja: (v: boolean) => void; total: number; nota: string; usar: (t: Tarjeta) => void; ocupado: boolean;
  reglas: string[]; lleva: string[]; platosL: string; cargos: [string, string][]; totalT: string; acepto: boolean; alternar: () => void; aceptoT: string; acepta: boolean; apuntarme: () => void; aviso: string | null;
}) {
  const { es, pago } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const boton = <button type="button" className="lc-gde" disabled={p.ocupado || !pago} onClick={p.apuntarme}>{p.ocupado ? E2("Enviando…", "Sending…") : E2("Apuntarme", "Sign me up")}</button>;
  return (
    <Raiz es={es} pantalla="SEMANA-APUNTARSE" titulo={E2("Apuntarte", "Sign up")} volver={p.volver} atras={p.atras} aviso={p.aviso} barra={boton}
      hojas={p.hoja && pago ? <MetodoPago es={es} tarjetas={p.tarjetas} sel={p.pm} declinada={null} modo={pago.modo} pk={pago.pk} guardarSiempre nota={p.nota} onClose={() => p.setHoja(false)} onUsar={p.usar} Vista={TarjetasLimpias} /> : null}
      lado={<><h2>{E2("Cada semana", "Every week")}</h2><p className="lc-gris">{p.platosL}</p>{p.lleva.map((x) => <Kv key={x} k={x} v="" />)}<hr className="lf-kvl" />
        {p.cargos.map(([k, v]) => <Kv key={k} k={k} v={conCentavos(v)} />)}<Kv total k="Total" v={conCentavos(p.totalT)} />
        <button type="button" role="checkbox" aria-checked={p.acepto} className="sm-acepto" onClick={p.alternar}><i>{p.acepto ? <Ic n="ok" s={18} /> : null}</i><span>{p.aceptoT}</span></button>
        {p.acepta ? <p data-acepta-pedido className="lf-leg">{E2("Al apuntarte aceptas los ", "By signing up you accept To'Latino's ")}<a href="/terminos" target="_blank" rel="noopener">{E2("Términos", "Terms")}</a>{E2(" y la ", " and ")}<a href="/privacidad" target="_blank" rel="noopener">{E2("Privacidad", "Privacy policy")}</a>{E2(" de To'Latino.", ".")}</p> : null}</>}>
      <div className="lf-caja sm-hoy"><small>{E2("Hoy no pagas nada", "You pay nothing today")}</small><h2>{p.cuando}</h2><p className="lc-gris">{p.despues}</p></div>
      <div className="lf-gru"><FilaLf i="cal" t={p.recoge.t} d={p.recoge.d} /><FilaLf i="pin" t={p.zona.t} d={p.zona.d} />
        {pago ? <FilaLf i="tarj" t={p.t ? sinPuntos(tarjetaL(p.t)) : E2("Sin tarjeta", "No card")} d={E2("Se cobra ahí cada semana", "It’s charged there every week")} off={p.ocupado} onClick={() => p.setHoja(true)} der={<DiceLf>{p.t ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</DiceLf>} />
          : <p className="lf-err">{E2("El pago con tarjeta no está disponible ahora.", "Card payment is not available right now.")}</p>}</div>
      <ul className="sm-hech">{p.reglas.map((x) => <li key={x}><Ic n="ok" s={18} />{x}</li>)}</ul>
    </Raiz>);
}
