FROM node:22-alpine
ENV NODE_ENV=production TZ=Europe/Madrid
RUN apk add --no-cache tzdata
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/api/salud || exit 1
CMD ["node", "src/server.js"]
