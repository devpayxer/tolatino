# Relevo · Bienes Raíces y Venta de Autos (24 dic 2026)

Plan aprobado: `bienes-raices-completa.md` y `venta-autos-completa.md` (decisiones GT y GU). Rama `claude/carril-inmuebles`. Las dos categorías siguen apagadas.

## Hecho
- **Br-1:** cuota estimada con fecha y fuente, que se mueve; depósito, solicitud y pagos aparte por estado; «Gratis» solo si se marca; confirmar «Rentada». Migraciones 1040 y 1047.
- **Br-2:** vivienda justa en lo que escribe el negocio, motivos cerrados, «Creo que me discriminaron», reglas por estado y licencias por subcategoría. Migraciones 1041 a 1046 y 1048.
- Entregado a Integración en `be740e067` (Paquete 6). Tipos, guardianes, «al revés» y pruebas nuevas en verde, también sobre base recién sembrada.

- **Va-1, las cuentas de Venta de Autos** (D1 a D3, D5 a D10, D12 y S12; migraciones 1049 a 1053), más AUT-4 a 6, 45, 48 a 52, 54 y 56 a 58:
  - la garantía, la inspección, las placas y el plan de pago los dice el dealer, carro por carro; sin dato no se inventa ninguno;
  - el tope del cargo y la tasa máxima son dato de cada estado, con fecha y fuente (Catálogo › Cargo del dealer). Sin la regla no hay cargo nuevo ni pago, y la base tampoco lo deja;
  - sin el impuesto de su ciudad el carro queda en borrador y sale solo cuando el equipo lo pone;
  - el estimado «para tu estado y con tu carro a cambio», aparte del total del anuncio.

## Al unir con otros carriles
- La licencia al día es la función de Confianza (`licencia_vale`, `anuncio_permitido`, `ANUNCIO_OK`). Donde `lib/licencias.ts` compara fechas o estado para «verificada», manda la suya. Los carros los
  conecta Confianza; los lectores de propiedades, Br-5.
- `CONTROL_OK` oculta un negocio con todas sus subcategorías en permiso, sin los 10 días de renovación: en propiedades hay que decidir cuál manda.
- Pruebas que hay que volver a correr si se tocan `autos.ts` o `autos-publico.ts`: autos4ic, fic4id, sqlsq2-autos, dealer-reglas-estado, autos-para-ti y autos-para-ti-pantalla.

## Sin probar
- Los 9 dispositivos y la dirigida del CI.
- `alrevesOcultarConMotivo` (Planes): dos casos de punta a punta sin confirmar desde un worktree.

## Condiciones para encender Bienes Raíces
- Br-6: quien publica dice «es mía» o «la represento».
- Br-5: qué pasa con lo publicado cuando vence una licencia, la tarjeta de hipoteca según su licencia, y los sellos con `licencia_vale` (1234, Confianza).
- El abogado: lista de frases, último mes dentro del tope del depósito y reglas de PA marcadas «muestra, por revisar».

## Falta, en orden
- **Br-3** (7 a 9 horas): S2 a S4 y S7 a S11 del plan. Además, aviso a la persona cuando la marcan «No vino» (POR-10, `lib/visitas-inm.ts` › `marcarVisita`) y las visitas en «Clientes» del panel (`lib/citas-panel.ts` solo lee citas). Mover una visita puede seguir `lib/visitas-cambio.ts`. `lib/llamada.ts` hoy solo sirve para el reparto.
- **Br-4**, después **Venta de Autos**, y luego Br-5 a Br-10.
- **Venta de Autos**, después de Br-3 y Br-4: Va-2 a Va-10 del plan. De la revisión quedan AUT-9 (va en Va-3), 28, 30 (en parte), 53, 55 y 59.
  - AUT-53, «Cambiar hora»: está decidido y sin empezar. Reserva la hora nueva y suelta la vieja en un solo paso; si la nueva ya no está libre, la vieja se queda; el negocio recibe un solo aviso. Sirve
    también a Bienes Raíces (`visitas-inm.ts`, `visitas-cambio.ts`).

## Condiciones para encender Venta de Autos
- El equipo pone, con su fuente, las tres reglas de cada estado donde haya dealers: tope del cargo, tasa máxima e impuesto de carros. Sin ellas los carros salen sin pago de ejemplo y con el cargo en $0.
- El abogado o el contador miran las de Pennsylvania. El tope de 2026 sale de la lista oficial del Departamento de Estado ($409 en papel, $490 electrónico). La tasa (18 % y 21 %) y los impuestos de
  Pennsylvania y New Jersey son muestra de la semilla: se leyeron en resúmenes, no en la fuente entera.
- Si alguien del equipo cambió el techo de la app, sigue en su valor ($477 en el sandbox): se sube en la misma pantalla para que quepa el tope electrónico.

## Para retomar
- Migraciones libres: 1054 a 1069. Letras usadas: IA a ID; libre: IE.
- País añadió `lib/formas-lugar.ts` (0787) y tocó `itemDe` y `pedirVisita`: una puerta nueva lleva su fila en `guardianes/fragmentos/formas-por-lugar.mjs`.
- `pruebas/reparto.json` lo regenera Integración: no se sube desde aquí.
