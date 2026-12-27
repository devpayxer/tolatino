# Imagen de la app web (Next.js standalone). Se construye en el servidor de pruebas por deploy.sh (y con la misma receta en producción y en el CI).
# 22 nov · El contexto es la lista blanca del .dockerignore de la raíz (solo lo que el build lee; guardián imagenSoloLoQueUsa) y el commit NO entra al
# build: la app lo lee en ejecución (TOLATINO_COMMIT en environment, /api/salud). Así, una subida que no cambia nada de lo que entra en la imagen
# acierta la caché entera (y deploy.sh ni siquiera la construye: huella_imagen).
# 23 nov · Un cambio de una pantalla reconstruía TODO next build (243 s de 269 s en local, ~261 s medidos en el sandbox): «COPY . .» cambia y la capa
# del build empieza de cero, sin la caché de Next. Ahora dos cachés de BuildKit que sobreviven entre construcciones (no entran en la imagen ni cambian
# lo que se despliega): el almacén de pnpm (un lockfile nuevo no baja todo otra vez) y .next/cache de la app (la caché de compilación de webpack y la de
# tipos incremental de Next): un cambio de pantalla recompila solo lo que cambió. sharing=locked: dos construcciones a la vez no se pisan la caché.
# Si la caché se pierde (disco_liberar la borra pasado el 85 %), la construcción sale igual, solo que entera. Guardián imagenConCache.
# La llave de las acciones del servidor: dentro de Docker, Next inventa una nueva en cada build y esa llave entra en la versión de su caché de webpack
# («serverReferenceHashSalt»), así que la caché NUNCA servía (medido: 109 s de compilación con y sin caché). La llave vive en la MISMA caché de BuildKit
# del servidor (nunca en el repo ni en la imagen más de lo que ya estaba: Next la escribe en el build), nace sola la primera vez y se renueva a los 14
# días (como hace Next fuera de Docker). Con llave estable: 109 s → 50 s de compilación para un cambio de un .tsx. Si la caché se borra, nace otra.
# 24 nov (decisión AR) · TOLATINO_TIPOS_YA_REVISADOS=1: el build de la imagen no vuelve a revisar los tipos (30–60 s menos por despliegue). Ya se
# revisaron antes de llegar aquí: «tipos» en cada subida (scripts/ci/subir.mjs) y en el CI de cada push (pnpm typecheck y el build del trabajo «web»,
# que sí los revisa). Producción construye con esta misma receta después de la confirmación completa. Guardián tiposAntesDeLaImagen.
# 24 dic · El sandbox no servía el paquete 5: la imagen salía en el CI y no en su máquina (8 GB). Sin tope escrito, Node se pone el suyo (2096 MB,
# medido con 8 GB) y la app ya lo roza: sin caché, la versión anterior construye y esta muere con «JavaScript heap out of memory». El tope va ESCRITO
# (3072 MB), igual en todas las máquinas: si un día la app tampoco cabe en él, el CI lo dice antes de subir. Medido con 3072: 4,1 GB de pico con todos
# los procesos del build. Subirlo exige volver a medir que cabe en 8 GB con la base y la app encendidas. Guardián imagenConTopeDeMemoria.
# 27 dic · La imagen del paquete 14 no salió: sin caché, la app ya llegaba a los 3072 MB. El build ya no usa la caché de webpack (apps/web/next.config.ts): pide un 25 % menos
# y sale lo mismo, pero un cambio de pantalla compila todo (medido fuera de Docker: ~110 s en vez de ~50). Lo que sigue en .next/cache es la llave de las acciones, que
# tiene que ser estable. Cada build deja su pico en .next/pico-memoria. Guardián imagenAvisaAntesDelTope.
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /repo

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY patches patches/
COPY apps/web/package.json apps/web/
COPY packages/ui/package.json packages/ui/
RUN --mount=type=cache,id=tolatino-pnpm,target=/pnpm/store,sharing=locked \
    pnpm install --frozen-lockfile --store-dir /pnpm/store

FROM deps AS build
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN --mount=type=cache,id=tolatino-next,target=/repo/apps/web/.next/cache,sharing=locked \
    K=/repo/apps/web/.next/cache/tl-acciones.llave; \
    { [ -s "$K" ] && [ -z "$(find "$K" -mtime +13)" ]; } || head -c 32 /dev/urandom | base64 > "$K"; \
    NODE_OPTIONS=--max-old-space-size=3072 TOLATINO_TIPOS_YA_REVISADOS=1 NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$(cat "$K")" pnpm --filter @tolatino/web build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /repo/apps/web/.next/standalone ./
COPY --from=build --chown=app:app /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=app:app /repo/apps/web/public ./apps/web/public
COPY --from=build --chown=app:app /repo/apps/web/.next/pico-memoria ./apps/web/.next/pico-memoria
USER app
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
