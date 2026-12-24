# La ayuda de cuentas y privacidad, como es hoy (segunda tanda, 24 dic)

Un solo commit, `ayuda-cuentas-y-privacidad.mbox`, junto a esta página, hecho sobre `claude/integracion` 267c39b3d (Paquete 4). Lleva 22
artículos de `docs/ayuda`, ES y EN, con las correcciones del cotejo de cuentas y privacidad contra el código que aprobó la coordinadora.

```sh
git am -3 docs/diseno/plan/ayuda-cuentas-y-privacidad.mbox
git rm docs/diseno/plan/ayuda-cuentas-y-privacidad.*   # no hacen falta después
node scripts/ayuda/indexar.mjs                         # después de juntar
```

**Artículos:**
- **Cuenta y entrada:** avisos-en-tu-telefono, cuenta-entrar, entrar-con-face-id, mi-cuenta, recuperar-negocio.
- **Comunidad y mensajes:** comunidad-reportar-y-apelar, comunidad-vecinos-seguir-bloquear-y-mensajes, mensajes, llamar-sin-ver-el-numero.
- **Correo y avisos:** correo, notificaciones, sms-de-promocion.
- **Direcciones y seguros:** direcciones, mis-direcciones, mis-seguros.
- **Datos y privacidad:** descargar-mis-datos, panel-exportar-los-datos, panel-terminos-y-privacidad, privacidad,
  privacidad-de-tus-datos-en-visitas.
- **Además:**
  - repartidor-cuenta: la calificación.
  - iglesias-horarios-y-ayuda: dice la pantalla en vez de una ruta.

**Lo que no lleva, porque espera a un arreglo de la app** (la frase de hoy se queda y su texto lo tiene el dueño):
- El STOP en los SMS de Mandao y lo que reciben Apple y Google en un aviso privado: Pendientes.
- Borrar la cuenta (borrar-mi-cuenta y la fila de cuenta-entrar): Arreglos, con CTA-2.
- Dar partes del panel y la invitación de noche: Equipo.
- Las horas de silencio y el teléfono apagado: Pendientes.
- El resultado de un reporte a una persona o conversación: Confianza.
- El correo que ve el equipo: con S-73.

**Comprobado sobre 267c39b3d con el commit puesto:**
- `git am -3` aplica limpio.
- `node guardianes/run.mjs` pasa entero, sin fallos (incluido `ayudaSinNotasInternas`).
- `node scripts/ayuda/indexar.mjs --revisar` da 309 artículos con la forma única.
- El indexador, contra la base local en una transacción que se deshace, no da errores.

Lo que de esto contradice `docs/legal` (borrado, ubicación, fotos de mensajes, permisos, reportar) se pasó a Apertura en una lista aparte.
