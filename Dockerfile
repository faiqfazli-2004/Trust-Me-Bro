FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY client ./client
COPY public ./public
COPY index.html vite.config.js ./
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install --no-install-recommends -y poppler-utils libreoffice-impress fonts-liberation fonts-crosextra-carlito fonts-dejavu-core && rm -rf /var/lib/apt/lists/* && mkdir /data && chown node:node /data
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY server ./server
COPY package.json ./
USER node
ENV HOST=0.0.0.0 PORT=3270 DATA_DIR=/data SOFFICE=/usr/bin/soffice NODE_ENV=production
VOLUME ["/data"]
EXPOSE 3270
CMD ["node","server/index.js"]
