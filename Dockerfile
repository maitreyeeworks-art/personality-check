FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
RUN npm ci --omit=dev

COPY server ./server

ENV NODE_ENV=production
ENV PORT=3001
ENV DATABASE_PATH=/data/assessment.sqlite

EXPOSE 3001

CMD ["npm", "run", "start", "--workspace", "server"]
