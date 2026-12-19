FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm install --omit=dev && npm cache clean --force
COPY backend/src ./src
COPY backend/migrations ./migrations
COPY backend/scripts ./scripts
COPY frontend/src/data/products.js /app/frontend/src/data/products.js
USER node
EXPOSE 3001
CMD ["node", "src/server.js"]
