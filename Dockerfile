# Build stage: needs devDependencies (esbuild) to bundle public/build/
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
COPY scripts ./scripts
RUN npm ci
COPY . .
RUN npm run build

# Runtime stage: production deps only
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package*.json ./
COPY scripts ./scripts
RUN npm ci --omit=dev
COPY --from=build /app/core ./core
COPY --from=build /app/server ./server
COPY --from=build /app/public ./public
EXPOSE 3000
USER node
CMD ["node", "server/index.js"]
