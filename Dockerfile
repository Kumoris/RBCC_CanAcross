FROM node:22.19.0-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --include=dev
COPY merchant/package*.json ./merchant/
RUN npm --prefix merchant ci --include=dev
COPY . .
RUN npm run build:merchant && npm run build && npm prune --omit=dev

FROM node:22.19.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/backend ./backend
COPY --from=build /app/src ./src
COPY --from=build /app/dist ./dist
CMD ["node", "backend/host.mjs"]
