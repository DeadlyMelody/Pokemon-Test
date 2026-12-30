FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci || npm install
COPY . .
RUN npm run build && npm prune --omit=dev
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist-server ./dist-server
COPY --from=build /app/dist-client ./dist-client
COPY --from=build /app/package.json ./package.json
RUN mkdir -p /app/data/sprite-cache && chown -R node:node /app/data
USER node
EXPOSE 3000
CMD ["node", "dist-server/index.js"]
