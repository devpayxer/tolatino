# Relevo · Bienes Raíces y Venta de Autos (24 dic 2026)

Plan aprobado: `bienes-raices-completa.md` y `venta-autos-completa.md` (decisiones GT y GU). Rama `claude/carril-inmuebles`. Las dos categorías siguen apagadas.

## Hecho
- **Br-1:** cuota estimada con fecha y fuente, que se mueve; depósito, solicitud y pagos aparte por estado; «Gratis» solo si se marca; confirmar «Rentada». Migraciones 1040 y 1047.
- **Br-2:** vivienda justa en lo que escribe el negocio, motivos cerrados, «Creo que me discriminaron», reglas por estado y licencias por subcategoría. Migraciones 1041 a 1046 y 1048.
- Entregado a Integración en `be740e067` (Paquete 6). Tipos, guardianes, «al revés» y pruebas nuevas en verde, también sobre base recién sembrada.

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
- Autos: el tope del cargo del dealer en PA para 2026 está sin confirmar en la fuente oficial (Apertura tiene el enlace); va como dato por estado, año y forma de trámite.

## Para retomar
- Migraciones libres: 1049 a 1069. Letras usadas: IA a ID; libre: IE.
- País añadió `lib/formas-lugar.ts` (0787) y tocó `itemDe` y `pedirVisita`: una puerta nueva lleva su fila en `guardianes/fragmentos/formas-por-lugar.mjs`.
- `pruebas/reparto.json` lo regenera Integración: no se sube desde aquí.
