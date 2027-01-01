# To'Latino v2 — Dónde estamos / cómo retomar

_Actualizado: 1 ene 2027._

## Ahora (léelo primero: ≤60 líneas; lo de antes está en `docs/archivo/PROGRESS-historia.md`)
- **Si eres la que organiza:** sigue por `docs/diseno/plan/relevo-organizar.md` (quién lleva qué, qué entra en la próxima subida y lo que espera al fundador). Si eres un carril, tu encargo manda.
- **Servido en el sandbox:** 8a1231b5d (paquete 23), 959 migraciones; `main` = `pruebas`, en verde. Qué llevó cada subida, en `docs/SUBIDAS.md`. Producción sigue sin encender.
- **Encendido solo en el sandbox, para que el fundador lo pruebe:** el panel nuevo del negocio (`panel.limpio`, MM) y la app nueva del cliente (`cliente.limpio`, MQ). Ninguno de los dos es todavía su OK para producción.
- **En curso:** paquete 24 (`claude/carril-paquete-24`): cinco pruebas con la app nueva encendida, las fechas de los avisos con el mes en letras, dos demos que no cargan y los ajustes que mande el fundador.
- **Después, cada uno en sesión nueva (MP):** paquetes 2 a 4 del panel, con sus ajustes en una tanda (MO); Belleza, en dos partes (KY); recorrido final de Comida.
- **Hecho y apagado, a la espera de sus dibujos:** Comida, partes 3 y 4 (MH, MJ).
- **Sistema de diseño:** el modelo «Limpio» aprobado, que se copia tal cual (MJ, MK); fuente del cliente en `docs/diseno/entrega/cliente-limpio/`.
- **Lo que falta para abrir:** `docs/LAUNCH-CHECKLIST.md`. Los huecos de seguridad abiertos no se escriben aquí: van al documento privado del fundador.

## Ramas (léelo antes de nada)
- **`main`** = la rama de trabajo de la v2 y la que debe ser **rama por defecto** del
  repo (toda sesión nueva arranca de ahí). Si una sesión arranca y ve código de
  Next.js + Supabase de la v1 (`apps/web`, `supabase/migrations/0157…`), está en
  la rama equivocada: hacer `git checkout main` y seguir.
- **`pruebas`** = lo que corre en el sandbox; debe apuntar al mismo contenido que
  `main` (más `infra/pruebas/deploy.sh` cuando exista).
- **`produccion`** = no existe todavía (fase 9).
- `archivo/v1-*` = el código viejo, solo referencia. `archivo/v1-pruebas-sesion-5nov`
  = lo que una sesión hizo por error sobre la v1 el 5 nov (descartado).
- **Incidente 5 nov:** una sesión nueva arrancó desde la rama por defecto vieja
  (`claude/tolatino-repo-setup-1efdil` = v1), leyó el `CLAUDE.md` de la v1 e hizo
  una «Fase 0» de la v1 sobre `pruebas`. Causa: no se había cambiado la rama por
  defecto a la v2. Corregido el 5 nov: `main` creada y puesta como rama por defecto por el
  fundador; `pruebas` borrada y recreada desde `main` (5a47a56). Las ramas
  `claude/*` viejas siguen existiendo pero no se usan.

## Historia
Lo anterior (del 5 nov en adelante: fases 0 a 9, sandbox, incidentes) está en `docs/archivo/PROGRESS-historia.md`, sin cambios.
