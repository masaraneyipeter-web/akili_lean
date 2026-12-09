# The single backend deployable (ADR-017). Build context: the repository root.
FROM node:22-bookworm-slim AS build
RUN corepack enable
WORKDIR /src
COPY . .
# An extra CA (a corporate TLS proxy) can be passed with --secret id=extra_ca,src=ca.pem; it is not kept in the image.
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -s /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; fi; \
    pnpm install --frozen-lockfile
RUN pnpm --filter @akili/platform build
# Production dependencies only, then the bundle and the migrations beside them.
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -s /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; fi; \
    pnpm --filter @akili/platform deploy --prod --legacy /out \
 && cp -r services/platform/dist services/platform/migrations /out/

FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s CMD node -e "fetch('http://127.0.0.1:4000/readyz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "--enable-source-maps", "dist/main.js"]
