# Production image for the frontend (F014). Built by CI on `vX.Y.Z` tags (and `vX.Y.Z-rc.N`,
# ADR 0032) only; can also be built locally for the docker-compose.prod.yml smoke test:
#   docker build -t my-finances-frontend:local frontend
# Native dev (F001) runs `npm run dev`; the dev compose `frontend` service (ADR 0018,
# `--profile full`) builds only the `nodejs` stage below, so the Node tag is pinned once, here.
#
# `nodejs`: Node alone, the base of `build` and of the dev compose service.
FROM node:24.22.3-alpine AS nodejs

FROM nodejs AS build
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci

COPY . .
# .env.production supplies VITE_API_BASE_URL; Vite picks it up automatically for a production
# build (`vite build` defaults to --mode production) and inlines it at build time.
RUN npm run build

# Runtime stage: nginx serving the static build output only, no Node in the final image. The
# -alpine-slim variant omits the full image's extra modules and their libraries (curl, libpng,
# libxml2, ...), which nothing here uses and which carried most of the scan findings (issue #174).
FROM nginx:1.30.8-alpine-slim AS runtime

# Alpine security fixes newer than the pinned base image, so the image scan (ADR 0031) passes.
# nginx is ignored: Alpine's package can carry the same version as the image's and replace it,
# with a different nginx.conf that rejects ours.
RUN apk upgrade --no-cache --ignore nginx

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
