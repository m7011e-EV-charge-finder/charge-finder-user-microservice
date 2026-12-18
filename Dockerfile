FROM node:26-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY drizzle ./drizzle
COPY openapi.yaml ./

EXPOSE 3000
CMD ["npm", "start"]
