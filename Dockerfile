FROM node:22-slim AS build

# Corepack installs the pnpm that package.json names in "packageManager".
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml *.tgz ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json ./
COPY src ./src
RUN pnpm build && pnpm prune --prod --ignore-scripts

FROM node:22-slim

ENV NODE_ENV=production
WORKDIR /app

# package.json is read at start: the server announces its version.
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

# Data goes to /home/node/.ots-mcp unless OTS_MCP_DATA_DIR says otherwise.
USER node

ENTRYPOINT ["node", "dist/index.js", "serve"]
