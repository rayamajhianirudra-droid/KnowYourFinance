# ---------- Stage 1: build the static site ----------
FROM node:22-alpine AS build
WORKDIR /app

# Dependencies first, so this layer is reused until package-lock.json changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# Leave this unset to call the API at /api on the same address (the
# nginx proxy below handles that). Set it only to point at another server.
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npm run build

# ---------- Stage 2: serve it with nginx ----------
FROM nginx:1.31-alpine
# The image fills these into the config template when the container
# starts. The defaults suit Docker Compose; the cloud host overrides
# PORT and KYF_BACKEND_URL. NGINX_ENTRYPOINT_LOCAL_RESOLVERS makes the
# image read the DNS server from /etc/resolv.conf into NGINX_LOCAL_RESOLVERS,
# so the same image works in Compose and in the cloud. The filter keeps
# every other variable, and nginx's own $host style names, untouched.
ENV PORT=80 \
    KYF_BACKEND_URL=http://backend:8080 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER="PORT|KYF_BACKEND_URL|NGINX_LOCAL_RESOLVERS"
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
# Kept outside conf.d so nginx loads it only where the config includes it.
COPY security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
# The commit this image was built from, so a deploy can check that the
# new version is the one actually being served. Last, so it does not
# invalidate the cached layers above.
ARG GIT_SHA=dev
RUN echo "$GIT_SHA" > /usr/share/nginx/html/version.txt
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q --spider "http://127.0.0.1:${PORT}/" || exit 1
