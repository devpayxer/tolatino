"use client";
/* 30 dic (MG) · Las fotos del negocio en el diseño nuevo: mosaico limpio y visor a pantalla completa (como Airbnb y Yelp). La lógica es la de Galeria.tsx (useGaleria).
   Sin filtros: el servidor solo da las fotos del negocio, sin categorías. */
import "../limpio/ficha.css";
import "../limpio/flujo.css";
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { BarraLf, CampoLf, OpcionLf } from "@tolatino/ui/limpio-formas";
import { fotoFondo } from "@tolatino/ui";
import { useAncho } from "@/app/_ancho/Ancho";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { enFrase } from "../limpio/Comun";
import { useGaleria, type PropsGaleria } from "./Galeria";

export function GaleriaL(props: PropsGaleria) {
  const { es, g, t, motivos, rep, setRep, vi, setVi, enviando, falloRep, toque, n, ir, volver, x, yaReportada, pedirReporte, enviar } = useGaleria(props);
  const cerrarRep = () => setRep(null), desk = useAncho() >= 1024;
  return <div data-lc="" className="lf-raiz" data-pantalla="APP-NEG-GALERIA">
    <div className="lf-pag">
      <BarraLf t={desk ? t.titulo ?? g.nombre : g.nombre} atrasL={t.volver ?? ""} onAtras={volver} />
      <p className="lc-gris">{enFrase(t.ojo)}</p>
      <section className="lcf-tr"><h2>{enFrase(t.seccion)}</h2><p className="lc-gris">{t.seccionSub}</p>
        <div className="lcf-mosaico">{g.fotos.map((f, i) => <button key={f.id} type="button" aria-label={`${i + 1} / ${n}`} onClick={() => setVi(i)} style={{ backgroundImage: fotoFondo(f.chica, i ? 240 : 480) }} />)}</div></section>
    </div>
    {x ? <div data-lc="" role="dialog" aria-modal="true" data-escape="propio" aria-label={g.nombre} data-screen-label="Galería · foto" className="lcf-visor">
      <header><span><b>{g.nombre}</b><small>{enFrase(t.delNegocio)}, {vi + 1} / {n}</small></span><button type="button" className="lc-red" aria-label={t.cerrar} onClick={() => setVi(-1)}><Ic n="x" /></button></header>
      <div className="lcf-lienzo" style={{ backgroundImage: fotoFondo(x.grande, 800) }} onPointerDown={(e) => { toque.current = e.clientX; }}
        onPointerUp={(e) => { const dx = e.clientX - (toque.current ?? e.clientX); toque.current = null; if (Math.abs(dx) > 40) ir(dx < 0 ? 1 : -1); }} />
      <footer>{n > 1 ? <button type="button" className="lc-red" aria-label={t.anterior} onClick={() => ir(-1)}><Ic n="atras" /></button> : <span />}
        {yaReportada ? <small>{t.reportada}</small> : <button type="button" onClick={pedirReporte}>{t.reportar}</button>}{desk ? <small>{t.pista}</small> : null}
        {n > 1 ? <button type="button" className="lc-red" aria-label={t.siguiente} onClick={() => ir(1)}><Ic n="sig" /></button> : <span />}</footer>
    </div> : null}
    {rep ? <Hoja t={t.rpTitulo ?? ""} cerrarL={t.cerrar ?? ""} onCerrar={cerrarRep} pie={rep.sent ? <button type="button" className="lc-gde" onClick={cerrarRep}>{t.listo}</button>
      : <><button type="button" className="lc-b2" onClick={cerrarRep}>{t.cancelar}</button><button type="button" className="lc-gde" disabled={!rep.why || enviando} onClick={enviar}>{t.enviar}</button></>}>
      {rep.sent ? <div role="status"><h3>{t.enviadoT}</h3><p className="lc-gris">{t.enviadoS}</p></div> : <>
        <p className="lc-gris">{t.rpSub}</p>
        <div role="radiogroup" aria-label={t.rpTitulo}>{motivos.map((m) => <OpcionLf key={m.k} tipo="radio" nombre="rep-foto" on={rep.why === m.k} onCambio={() => setRep({ ...rep, why: m.k })} t={m.l} />)}</div>
        <CampoLf area l={enFrase(t.notaK)} value={rep.note} placeholder={t.notaPh} onChange={(e) => setRep({ ...rep, note: e.target.value.slice(0, 200) })} />
        {falloRep ? <p role="alert" className="lf-err">{dosIdiomas(es, falloRep.es, falloRep.en)}</p> : null}</>}
    </Hoja> : null}
  </div>;
}
