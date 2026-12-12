# The three staff apps and the chat widget, built for live mode and served by Caddy. Build context: the repository root.
FROM node:22-bookworm-slim AS build
RUN corepack enable
WORKDIR /src
COPY . .
# An extra CA (a corporate TLS proxy) can be passed with --secret id=extra_ca,src=ca.pem; it is not kept in the image.
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -s /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; fi; \
    pnpm install --frozen-lockfile
ENV VITE_AKILI_API=/
RUN pnpm --filter @akili/web-agent --filter @akili/web-supervisor --filter @akili/web-admin build \
 && pnpm --filter @akili/widget-web build:widget

FROM caddy:2.10-alpine
COPY infra/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/apps/web-agent/dist /srv/agent
COPY --from=build /src/apps/web-supervisor/dist /srv/supervisor
COPY --from=build /src/apps/web-admin/dist /srv/admin
COPY --from=build /src/apps/widget-web/dist-widget/widget.js /srv/widget/widget.js
