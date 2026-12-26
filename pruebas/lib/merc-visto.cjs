// MER-0a (Seguridad · S-48) · Las e2e del mercado que no prueban lo visto mandan lo que el servidor enseña, como hace la pantalla: el primer toque sin monto trae el
// de ahora (`vigente`) y el segundo lo manda. Lo que sí lo prueba (mer0-dinero, impuesto-cobro) llama directo o pasa su propio `visto`.
module.exports = (MER) => ({
  ...MER,
  async aprobarPeso(u, n, visto) { const r = await MER.aprobarPeso(u, n, visto); return visto === undefined && r.vigente ? MER.aprobarPeso(u, n, r.vigente) : r; },
  async crearPedidoMercado(u, p, e) {
    const r = await MER.crearPedidoMercado(u, p, e);
    return !('visto' in p) && r.vigente ? MER.crearPedidoMercado(u, { ...p, visto: { envio: 0, total: r.vigente.total, retener: r.vigente.deposito ?? 0 } }, e) : r;
  },
});
