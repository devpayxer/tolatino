/* Transporte TR-2 (regla 8) · «¿A dónde vas?» arriba de la lista, como el buscador de FlixBus: destino y día. Es un formulario normal (funciona sin JavaScript): va a la misma página
   con lo que ya estaba elegido. Los destinos y los días los da el servidor (lib/viajes-buscar.ts). */
type Op = { id: string; l: string };
const K = "font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60", campo = "h-11 w-full min-w-0 rounded-[13px] border border-ink/[.12] bg-white px-3 text-[13.5px] font-semibold";
export function BuscarViaje({ accion, destino, dia, destinos, dias, txt }: { accion: string; destino: string; dia: string; destinos: Op[]; dias: Op[];
  txt: { titulo: string; destino: string; dia: string; todos: string; cualquiera: string; buscar: string; nota: string } }) {
  const u = new URL(accion, "http://x");
  return (
    <form action={u.pathname} method="get" data-buscar-viaje key={`${destino}|${dia}`} className="flex flex-col gap-2.5 rounded-2xl border border-line-strong bg-white p-3.5">
      {[...u.searchParams].map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="font-display text-[16px] font-extrabold tracking-[-0.02em]">{txt.titulo}</div>
      <div className="grid grid-cols-2 items-end gap-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,200px)_auto]">
        <label className="col-span-2 flex min-w-0 flex-col gap-1.5 lg:col-span-1"><span className={K}>{txt.destino.toUpperCase()}</span>
          <select name="destino" defaultValue={destino} className={campo}><option value="">{txt.todos}</option>{destinos.map((x) => <option key={x.id} value={x.id}>{x.l}</option>)}</select></label>
        <label className="flex min-w-0 flex-col gap-1.5"><span className={K}>{txt.dia.toUpperCase()}</span>
          <select name="dia" defaultValue={dia} className={campo}><option value="">{txt.cualquiera}</option>{dias.map((x) => <option key={x.id} value={x.id}>{x.l}</option>)}</select></label>
        <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-full bg-ink px-5 text-[13.5px] font-bold text-white">{txt.buscar}</button>
      </div>
      {txt.nota ? <div className="text-[12px] font-medium text-ink/60">{txt.nota}</div> : null}
    </form>);
}
