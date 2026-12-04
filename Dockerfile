FROM node:22-slim

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm install --no-audit --no-fund

COPY . .

RUN npx prisma generate

EXPOSE 3000

CMD ["sh", "-c", "npm install --no-audit --no-fund && npm run dev"]
