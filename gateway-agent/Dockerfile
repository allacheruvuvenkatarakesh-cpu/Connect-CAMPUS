# CampusConnect LED gateway agent. Runs ON THE COLLEGE NETWORK next to the LED controller,
# never in the cloud. Configuration: .env + controllers.json mounted into /app (see README.md).
FROM node:22-alpine
ENV NODE_ENV=production GATEWAY_DATA_DIR=/app/data GATEWAY_PREVIEW_PORT=0
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src ./src
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
CMD ["node", "src/index.js"]
