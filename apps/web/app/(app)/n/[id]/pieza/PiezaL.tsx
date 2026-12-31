"use client";
/* 30 dic (MG) · «Preguntar por una pieza» en el diseño nuevo: tu vehículo arriba, la pieza, fotos y a quién (como RockAuto y eBay Motors). La lógica es la de Pieza.tsx (usePieza). */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { CampoLf, CantidadLf, FilaLf, OpcionLf, PildoraLf, AvisoLf, EstadoLf } from "@tolatino/ui/limpio-formas";
import { LL_PREF, LL_PREF_ETIQ, LL_TOPE, PZ_FOTOS_MAX, PZ_LADOS, PZ_LADO_ETIQ, PZ_NOTA_MAX, PZ_PARTE_MAX, PZ_PIEZA } from "@/lib/solicitudes-comun";
import { Flujo, Tramo } from "../limpio/Flujo";
import { FotosL } from "../limpio/FotosL";
import { PreguntasL } from "../limpio/PreguntasL";
import { HojaVehiculoL } from "../limpio/ServOficios";
import { SZ, vehMeta, vehName } from "../Oficios";
import { usePieza, type PropsPieza } from "./Pieza";

export function PiezaL(props: PropsPieza) {
  const { op, es, yo, maxN, pide, apagado, E2, router, v, s, nm, ll, setMedidaT, nLl, setNLl, pref, setPref, pieza, setPieza, parte, setParte, lado, setLado, vin, setVin, nota, setNota, rps, setRps, zSel, tamano, cands, sel, setSel, fotos, setFotos,
    subiendo, error, ocupado, P, vehM, vehU, cp, pideTam, pideVin, medida, miss, entrar, subir, enviar, n, hay, lugar, como } = usePieza(props);
  const titulo = ll ? E2("Preguntar precio de llantas", "Ask for tire prices") : E2("Preguntar por una pieza", "Ask about a part");
  const notaL = E2("Nota", "Note");
  const cuerpo = <>
    <FilaLf foto={s.foto} i="carro" t={nm(s.name)} d={<><span className="lcf-l">{E2("La misma pregunta a cada uno", "The same question to each")}</span><EstadoLf tono="ok">{E2("Gratis, no te compromete", "Free, no commitment")}</EstadoLf></>} />
    {apagado ? <AvisoLf tono="av" t={E2("Por ahora no se puede preguntar por una pieza en la app.", "Asking for a part in the app is not available right now.")} /> : null}
    {vehM !== "no" ? <Tramo t={E2("Tu vehículo", "Your vehicle")}>
      <FilaLf i="carro" t={vehU ? vehName(vehU, es) : E2("Agrega tu vehículo", "Add your vehicle")} onClick={() => v.setSheet("veh")}
        d={<>{vehU ? <span className="lcf-l">{vehMeta(vehU, es).replace(/ · /g, ", ")}</span> : <span className="lcf-l">{vehM === "opt" ? E2("Opcional", "Optional") : E2("Obligatorio", "Required")}</span>}{cp ? <span className="lcf-dice" data-tono={cp.ok ? "ok" : "ro"}><Ic n={cp.ok ? "ok" : "ale"} s={16} />{cp.t}</span> : null}</>}
        der={<span className="lc-b2">{vehU ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>} />
    </Tramo> : null}
    {pideTam ? <Tramo t={E2("Tamaño de tu carro", "Your car size")}><div className="lf-pils" role="group" aria-label={E2("Tamaño de tu carro", "Your car size")}>{(["c", "s", "v"] as const).map((k, i) => <PildoraLf key={k} on={zSel === i} onClick={() => tamano(i)}>{SZ(es)[k]!}</PildoraLf>)}</div></Tramo> : null}
    {ll ? <Tramo t={E2("¿Qué llantas necesitas?", "Which tires do you need?")} d={E2("El negocio te da el precio por llanta ya instalada.", "The business gives you the price per installed tire.")} data-llanta="">
      <CampoLf l={E2("Medida", "Size")} data-medida="" value={medida} onChange={(e) => setMedidaT(e.target.value.slice(0, 20))} placeholder="225/65R17" autoCapitalize="characters" autoComplete="off" ayuda={E2("Está en el costado de la llanta, por ejemplo 225/65R17.", "It is on the sidewall of the tire, for example 225/65R17.")} />
      <div className="lcf-cuan"><span><b>{E2("Cuántas llantas", "How many tires")}</b></span><div data-cant=""><CantidadLf q={nLl} menosL={E2("Una menos", "One less")} masL={E2("Una más", "One more")} onMenos={() => setNLl(Math.max(1, nLl - 1))} onMas={() => setNLl(Math.min(LL_TOPE, nLl + 1))} offMenos={nLl <= 1} offMas={nLl >= LL_TOPE} /></div></div>
      <div className="lcf-preg" role="group" aria-label={E2("Nuevas o usadas", "New or used")}><b>{E2("Nuevas o usadas", "New or used")}</b><div className="lf-pils">{LL_PREF.map((k) => <PildoraLf key={k} on={pref === k} onClick={() => setPref(k)}>{es ? LL_PREF_ETIQ[k].es : LL_PREF_ETIQ[k].en}</PildoraLf>)}</div></div>
      <CampoLf area l={E2("Nota (si quieres)", "Note (optional)")} aria-label={notaL} value={nota} onChange={(e) => setNota(e.target.value.slice(0, PZ_NOTA_MAX))} placeholder={E2("Ej.: las necesito esta semana; marca no importa…", "E.g. I need them this week; brand does not matter…")}
        ayuda={`${nota.length} / ${PZ_NOTA_MAX}. ${E2("No escribas direcciones ni teléfonos: el negocio te responde aquí y las recoges en su local.", "Don't write addresses or phone numbers: the business replies here and you pick them up at their shop.")}`} />
    </Tramo> : <Tramo t={E2("¿Qué pieza buscas?", "Which part do you need?")} d={E2("Mientras más exacta, mejor la respuesta.", "The more exact, the better the answer.")}>
      <CampoLf l={E2("Pieza", "Part")} value={pieza} onChange={(e) => setPieza(e.target.value.slice(0, PZ_PIEZA.max))} placeholder={E2("Ej.: alternador, faro delantero, radiador…", "E.g. alternator, front headlight, radiator…")} ayuda={`${[...pieza].length} / ${PZ_PIEZA.max}`} />
      <CampoLf l={E2("Número de parte (si lo sabes)", "Part number (if you know it)")} aria-label={E2("Número de parte", "Part number")} value={parte} onChange={(e) => setParte(e.target.value.slice(0, PZ_PARTE_MAX))} placeholder="Ej.: 31100-RNA-A01" />
      <div className="lcf-preg" role="group" aria-label={E2("Lado o posición", "Side or position")}><b>{E2("Lado o posición", "Side or position")}</b><div className="lf-pils">{PZ_LADOS.map((k) => <PildoraLf key={k} on={lado === k} onClick={() => setLado(lado === k ? null : k)}>{es ? PZ_LADO_ETIQ[k].es : PZ_LADO_ETIQ[k].en}</PildoraLf>)}</div></div>
      <CampoLf l={E2("VIN (si quieres)", "VIN (optional)")} aria-label="VIN" value={vin} onChange={(e) => setVin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17))} placeholder="1HGCM82633A004352" autoCapitalize="characters" ayuda={E2("Con el VIN dan con la pieza exacta. Solo lo ven los negocios a los que se lo mandas.", "With the VIN they find the exact part. Only the businesses you send it to see it.")} />
      <CampoLf area l={E2("Nota (si quieres)", "Note (optional)")} aria-label={notaL} value={nota} onChange={(e) => setNota(e.target.value.slice(0, PZ_NOTA_MAX))} placeholder={E2("Ej.: sirve usada si es buena; la necesito esta semana…", "E.g. used is fine if it is good; I need it this week…")}
        ayuda={`${nota.length} / ${PZ_NOTA_MAX}. ${E2("No escribas direcciones ni teléfonos: el negocio te responde aquí y la recoges en su local.", "Don't write addresses or phone numbers: the business replies here and you pick it up at their shop.")}`} />
    </Tramo>}
    {P && P.preguntas.length > 0 ? <Tramo t={E2("Sobre tu pedido", "About your request")}><PreguntasL es={es} pide={{ ...P, ask: { ...P.ask, seguro: false } }} resp={rps} setResp={setRps} seguro={null} setSeguro={() => {}} /></Tramo> : null}
    <Tramo t={E2("Fotos (si quieres)", "Photos (optional)")} d={ll ? E2("El costado de la llanta, para leer la medida.", "The sidewall of the tire, to read the size.") : E2("La pieza vieja o el lugar donde va.", "The old part or the place where it goes.")}>
      <p className="lcf-dice"><Ic n="escu" s={18} />{E2("Que no se vea la placa en las fotos.", "Make sure the plate isn't visible in the photos.")}</p>
      <p className="lf-leg">{fotos.length} / {PZ_FOTOS_MAX}</p>
      {yo ? <FotosL es={es} fotos={fotos} max={PZ_FOTOS_MAX} subiendo={subiendo} subir={subir} quitar={(id) => setFotos((L) => L.filter((z) => z.id !== id))} />
        : <div className="lcf-fts"><button type="button" className="lcf-ft" onClick={entrar}><Ic n="img" s={24} /><small>{E2("Foto", "Photo")}</small></button></div>}
    </Tramo>
    <Tramo t={E2(`¿A quién se lo mandas? (hasta ${maxN})`, `Who do you send it to? (up to ${maxN})`)}>
      {!lugar && hay ? <p className="lf-leg">{E2("Todos son de tu ciudad. Guarda un lugar en Mi cuenta para ver las millas.", "All are in your city. Save a place in My account to see the miles.")}</p> : null}
      {!hay ? <p className="lf-leg">{apagado ? E2("Por ahora no hay negocios para elegir.", "No businesses to pick right now.") : E2("Ahora no hay negocios de piezas que reciban esta pregunta. Prueba más tarde.", "No parts businesses are taking this request right now. Try later.")}</p> : null}
      <div role="group" aria-label={E2("¿A quién se lo mandas?", "Who do you send it to?")}>{cands.map((c) => { const on = sel.includes(c.id), full = !on && n >= maxN, off = !c.ok || full; return (
        <OpcionLf key={c.id} tipo="checkbox" on={on} off={off} onCambio={() => { if (!off) setSel(on ? sel.filter((x) => x !== c.id) : [...sel, c.id]); }} foto={c.foto ? c.foto : null} icono={c.foto ? undefined : "tienda"}
          t={`${c.nombre}${c.id === op.negocio.id ? E2(", el de la ficha", ", the one you were viewing") : ""}`} d={full ? E2(`Ya elegiste ${maxN}`, `You already picked ${maxN}`) : c.millas != null ? `${c.millas} mi` : E2("Misma ciudad", "Same city")} />); })}</div>
    </Tramo>
    <Tramo t={E2("Cómo funciona", "How it works")}><ol className="lcf-como">{como.map((t, i) => <li key={i}>{t}</li>)}</ol></Tramo>
  </>;
  return <Flujo es={es} pantalla="APP-NEG-AUTO-PIEZA" etiqueta="APP-NEG-AUTO-PIEZA" barraEtiqueta="Pieza · barra" titulo={titulo} sub={nm(s.name)} volver={() => router.push(`/n/${op.negocio.id}?tab=svc`)} error={error}
    pasos={[{ t: titulo, c: cuerpo }]} izq={cuerpo}
    lado={<section className="lcf-tr"><h2>{nm(s.name)}</h2><p className="lc-gris">{n ? E2(`Se lo mandas a ${n} de ${maxN}`, `Sending to ${n} of ${maxN}`) : E2(`Elige hasta ${maxN} negocios`, `Pick up to ${maxN} businesses`)}</p></section>}
    barra={{ cta: ocupado ? E2("Enviando…", "Sending…") : ll ? E2("Preguntar precio", "Ask for the price") : E2("Preguntar por la pieza", "Ask about the part"), al: enviar, off: miss.length > 0 || ocupado || apagado, falta: miss.length > 0 ? `${E2("Te falta: ", "Still needed: ")}${miss.map((x) => x.replace(/^./, (c) => c.toLowerCase())).join(", ")}` : null }}
    capas={<HojaVehiculoL v={v} vin={pideVin} />} />;
}
