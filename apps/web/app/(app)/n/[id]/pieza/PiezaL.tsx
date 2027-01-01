"use client";
/* 30 dic (MG) · «Preguntar por una pieza» en el diseño nuevo: tu vehículo arriba, la pieza, fotos y a quién (como RockAuto y eBay Motors). La lógica es la de Pieza.tsx (usePieza). */
import { volverA } from "@/lib/volver-atras";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { CampoLf, FilaLf, OpcionLf, PildoraLf, AvisoLf } from "@tolatino/ui/limpio-formas";
import { LL_PREF, LL_PREF_ETIQ, LL_TOPE, PZ_FOTOS_MAX, PZ_LADOS, PZ_LADO_ETIQ, PZ_NOTA_MAX, PZ_PARTE_MAX, PZ_PIEZA } from "@/lib/solicitudes-comun";
import { horasTxt } from "@/lib/plazo-txt";
import { enFrase } from "../limpio/Comun";
import { Flujo, NotaL, QueEs, Tramo } from "../limpio/Flujo";
import { FotosL } from "../limpio/FotosL";
import { corto, FotosTr, GratisL, SiQ, UnaL } from "../limpio/Pide";
import { PreguntasL } from "../limpio/PreguntasL";
import { HojaVehiculoL } from "../limpio/ServOficios";
import { SZ, vehMeta, vehName } from "../Oficios";
import { usePieza, type PropsPieza } from "./Pieza";

const NUM = (es: boolean) => (es ? ["", "uno", "dos", "tres", "cuatro", "cinco"] : ["", "one", "two", "three", "four", "five"]);
export function PiezaL(props: PropsPieza) {
  const { op, es, yo, maxN, pide, apagado, E2, router, v, s, nm, ll, setMedidaT, nLl, setNLl, pref, setPref, pieza, setPieza, parte, setParte, lado, setLado, vin, setVin, nota, setNota, rps, setRps, zSel, tamano, cands, sel, setSel, fotos, setFotos,
    subiendo, error, ocupado, P, vehM, vehU, cp, pideTam, pideVin, medida, miss, entrar, subir, enviar, n, hay, lugar, plazoH, valeH } = usePieza(props), num = (x: number) => NUM(es)[x] ?? String(x);
  const titulo = E2("Pedir un precio", "Ask for a price");
  const cuerpo = <>
    <QueEs foto={s.foto} t={nm(s.name)} neg={op.negocio.nombre} ic="carro" />
    {apagado ? <AvisoLf tono="av" t={E2("Por ahora no se puede preguntar por una pieza en la app.", "Asking for a part in the app is not available right now.")} /> : null}
    {vehM !== "no" ? <Tramo t={E2("Tu carro", "Your car")}>
      <FilaLf i="carro" t={vehU ? vehName(vehU, es) : E2("Agrega tu vehículo", "Add your vehicle")} onClick={() => v.setSheet("veh")}
        d={<>{vehU ? <span className="lcf-l">{enFrase(vehMeta(vehU, es))}</span> : vehM === "opt" ? <span className="lcf-l">{E2("Si quieres", "Optional")}</span> : null}{cp ? <span className="lcf-dice" data-tono={cp.ok ? "ok" : "ro"}><Ic n={cp.ok ? "ok" : "ale"} s={16} />{cp.t}</span> : null}</>}
        der={<span className="lc-b2">{vehU ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>} />
    </Tramo> : null}
    {pideTam ? <Tramo t={E2("¿De qué tamaño es?", "What size is it?")}><UnaL l={E2("¿De qué tamaño es?", "What size is it?")} L={(["c", "s", "v"] as const).map((k, i) => ({ k, t: SZ(es)[k]!, on: zSel === i, al: () => tamano(i) }))} /></Tramo> : null}
    {ll ? <><div data-llanta=""><CampoLf l={E2("Medida", "Size")} data-medida="" value={medida} onChange={(e) => setMedidaT(e.target.value.slice(0, 20))} placeholder="225/65R17" autoCapitalize="characters" autoComplete="off" ayuda={E2("La lees al lado de la goma. Son tres números, como 225/65R17.", "It is on the side of the tire. Three numbers, like 225/65R17.")} /></div>
      <Tramo t={E2("¿Cuántas?", "How many?")}><div className="lcf-cu" data-cant="" role="group" aria-label={E2("¿Cuántas?", "How many?")}>{Array.from({ length: LL_TOPE }, (_, i) => i + 1).map((x) => <button key={x} type="button" aria-pressed={nLl === x} onClick={() => setNLl(x)}>{x}</button>)}</div></Tramo>
      <Tramo t={E2("¿Cómo las quieres?", "How do you want them?")}><UnaL l={E2("¿Cómo las quieres?", "How do you want them?")} L={LL_PREF.map((k) => ({ k, t: es ? LL_PREF_ETIQ[k].es : LL_PREF_ETIQ[k].en, on: pref === k, al: () => setPref(k) }))} /></Tramo></> : <><CampoLf l={E2("¿Qué pieza?", "Which part?")} value={pieza} maxLength={PZ_PIEZA.max} onChange={(e) => setPieza(e.target.value.slice(0, PZ_PIEZA.max))} placeholder={E2("Alternador", "Alternator")} />
      <Tramo t={<>{E2("¿De qué lado?", "Which side?")}<SiQ es={es} /></>}><div className="lf-pils" role="group" aria-label={E2("¿De qué lado?", "Which side?")}>{PZ_LADOS.map((k) => <PildoraLf key={k} on={lado === k} onClick={() => setLado(lado === k ? null : k)}>{es ? PZ_LADO_ETIQ[k].es : PZ_LADO_ETIQ[k].en}</PildoraLf>)}</div></Tramo>
      <NotaL l={E2("Número de parte", "Part number")} es={es} value={parte} onCambio={setParte} tope={PZ_PARTE_MAX} ph="81110-06E10" />
      <NotaL l="VIN" es={es} value={vin} onCambio={(x) => setVin(x.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17))} tope={17} ph={E2("17 letras y números", "17 letters and numbers")} ayuda={E2("Está en el tablero, del lado del chofer. Con él no se equivocan de pieza.", "It is on the dashboard, driver side. With it they get the exact part.")} /></>}
    {P && P.preguntas.length > 0 ? <PreguntasL es={es} pide={{ ...P, ask: { ...P.ask, seguro: false } }} resp={rps} setResp={setRps} seguro={null} setSeguro={() => {}} /> : null}
    <FotosTr es={es} pie={`${ll ? E2("De la goma o de la medida.", "Of the tire or the size.") : E2("De la pieza vieja o de la etiqueta.", "Of the old part or its label.")} ${E2("Que no se vea la placa.", "Make sure the plate is not visible.")}`}>
      {yo ? <FotosL es={es} fotos={fotos} max={PZ_FOTOS_MAX} subiendo={subiendo} subir={subir} quitar={(id) => setFotos((L) => L.filter((z) => z.id !== id))} />
        : <div className="lcf-fts"><button type="button" className="lcf-ft" onClick={entrar}><Ic n="img" s={24} /><small>{E2("Agregar foto", "Add photo")}</small></button></div>}
    </FotosTr>
    <NotaL l={E2("Nota", "Note")} es={es} value={nota} onCambio={setNota} tope={PZ_NOTA_MAX} ph={ll ? E2("Las necesito esta semana", "I need them this week") : E2("La necesito para el viernes", "I need it by Friday")} ayuda={E2("Sin teléfonos ni direcciones. Te contestan aquí mismo.", "No phone numbers or addresses. They reply right here.")} />
    <Tramo t={E2("¿A quién se la mandas?", "Who do you send it to?")} d={`${E2(`Hasta ${num(maxN)}.`, `Up to ${num(maxN)}.`)}${n ? E2(` Llevas ${num(n)}.`, ` You have ${num(n)}.`) : ""}`}>
      {!lugar && hay ? <p className="lf-leg">{E2("Todos son de tu ciudad. Guarda un lugar en Mi cuenta para ver las millas.", "All are in your city. Save a place in My account to see the miles.")}</p> : null}
      {!hay ? <p className="lf-leg">{apagado ? E2("Por ahora no hay negocios para elegir.", "No businesses to pick right now.") : E2("Ahora no hay negocios de piezas que reciban esta pregunta. Prueba más tarde.", "No parts businesses are taking this request right now. Try later.")}</p> : null}
      <div role="group" aria-label={E2("¿A quién se la mandas?", "Who do you send it to?")}>{cands.map((c) => { const on = sel.includes(c.id), full = !on && n >= maxN, off = !c.ok || full; return (
        <OpcionLf key={c.id} tipo="checkbox" on={on} off={off} onCambio={() => { if (!off) setSel(on ? sel.filter((x) => x !== c.id) : [...sel, c.id]); }} foto={c.foto ? c.foto : null} icono={c.foto ? undefined : "tienda"}
          t={c.nombre} d={full ? E2(`Ya escogiste ${num(maxN)}`, `You already picked ${num(maxN)}`) : c.millas != null ? E2(`A ${c.millas} mi`, `${c.millas} mi away`) : E2("Misma ciudad", "Same city")} />); })}</div>
    </Tramo>
  </>;
  return <Flujo es={es} pantalla="APP-NEG-AUTO-PIEZA" etiqueta="APP-NEG-AUTO-PIEZA" barraEtiqueta="Pieza · barra" titulo={titulo} volver={() => volverA(router, `/n/${op.negocio.id}?tab=svc`)} error={error}
    izq={cuerpo}
    lado={<GratisL es={es} pasos={[E2(`Contestan en ${horasTxt(plazoH, true)}`, `They reply within ${horasTxt(plazoH, false)}`), E2("Comparas precio y garantía", "You compare price and warranty"), ll ? E2("Apartas unas y las pagas allá", "You hold a set and pay there") : E2("Apartas una y la pagas allá", "You hold one and pay there")]} leg={`${ll ? E2("El precio es por llanta, ya instalada, y", "The price is per tire, installed, and") : E2("El precio", "The price")} ${E2(`vale ${horasTxt(valeH, true)}.`, `is good for ${horasTxt(valeH, false)}.`)} ${ll ? "" : E2("Tu VIN solo lo ven los negocios que escojas.", "Only the businesses you pick see your VIN.")}`} />}
    barra={{ cta: ocupado ? E2("Enviando…", "Sending…") : n > 1 ? E2(`Mandar a los ${num(n)}`, `Send to all ${num(n)}`) : E2("Mandar", "Send"), al: enviar, off: miss.length > 0 || ocupado || apagado, falta: corto(miss[0]) }}
    capas={<HojaVehiculoL v={v} vin={pideVin} />} />;
}
