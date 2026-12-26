# Relevo del carril Alta · 24 dic

Rama `claude/carril-alta`. Migraciones usadas: 1150 y 1151 (en el parche de S-100) y 1152. Libres del rango: 1153–1159.

| Pieza | Dónde | Estado |
|---|---|---|
| Seguridad · S-100 (con S-108, HGR-9 y HGR-43) | `docs/entregas/S-100.patch`, sobre `95e87a521` | Lo unió Auto en `6089267a3`, para «dinero de citas». El parche no va a `main` |
| Seguridad · S-94 | `1ac9b13af`, migración 1152 | Listo, espera turno; no entra en 5b+6 |
| Seguridad · S-116 | `de1325237` y `0632c9ecf`, sin migración | Listo, para el 7. Va encima de S-94 |

## Reglas de los códigos (`apps/web/lib/codigos.ts`)
- Cada aparato tiene su código, con su vencimiento y sus intentos. Pedir uno no apaga el de otro; usar uno los apaga todos.
- Código garantizado: los 5 aparatos conocidos usados más recientemente, uno por hora y 3 al día cada uno, 6 al día por cuenta.
- Fallos en una hora: 5 por código, 15 por aparato, 30 por red, 50 por teléfono (aparatos nuevos) y 50 por cuenta (conocidos).
- Guardián `codigoUnaSolaVez`; al revés `alrevesCodigoUnaSolaVez` (82 casos); prueba `codigos-una-vez`.

## Al unir
- Con Integración chocan `Privacidad.tsx` y `privacidad/page.tsx`: quedan `drive` y `salidos`. `cms-cadenas-e2.json` se regenera, y también los dos repartos.

## No empezado
- AUT-64 y AUT-86: pasan a Auto. HGR-50, HGR-45, costo de envío y «Lo que falta»: a LAUNCH.
