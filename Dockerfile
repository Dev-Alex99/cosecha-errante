# The whole game in one process: the page and the games. What it needs from a host is in docs/PUBLICAR.md.
FROM node:22-slim AS build
WORKDIR /app
RUN corepack enable
# First what decides the dependencies, so that a change of code does not download them again.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/client/package.json packages/client/
COPY packages/server/package.json packages/server/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
# Node runs the server from its sources: of all that was installed, only what the server imports is left.
RUN rm -rf node_modules packages/*/node_modules && pnpm install --frozen-lockfile --offline --prod --filter @ce/server

FROM node:22-slim
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages/shared packages/shared
COPY --from=build /app/packages/server packages/server
COPY --from=build /app/packages/client/dist packages/client/dist
# The only folders where the server writes. Whoever wants the villages to outlive the container mounts a disk in theirs.
RUN mkdir recordings villages && chown node:node recordings villages
ENV VILLAGES_DIR=/app/villages
USER node
# There is no git inside: whoever builds says which commit it is, for the recordings of the rooms that fail.
ARG CODE_VERSION=unknown
ENV CODE_VERSION=$CODE_VERSION
EXPOSE 8787
# Without pnpm or a shell in between, which would keep the signals for themselves.
CMD ["node", "packages/server/src/index.ts"]
