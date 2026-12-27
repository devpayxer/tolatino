/* F-3 · «Tu código para recoger» (dibujo fogon-listo): el mismo bloque en el confirmado y, encima, en la pantalla de siempre. */
export function CodigoRecoger({ codigo, es }: { codigo: string; es: boolean }) {
  return (
    <div data-codigo-recoger className="rounded-[18px] border border-ink/[.07] bg-white p-[15px]">
      <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{es ? "TU CÓDIGO PARA RECOGER" : "YOUR PICKUP CODE"}</div>
      <div className="mt-2 font-mono text-[34px] font-bold leading-none tracking-[0.3em]">{codigo}</div>
      <div className="mt-2 text-[12px] font-medium leading-[1.45] text-ink/60">{es ? "Dilo al recibir tu pedido." : "Say it when you get your order."}</div>
    </div>
  );
}
