FROM node:24-bookworm-slim

LABEL org.opencontainers.image.title="TinkerFlow" \
      org.opencontainers.image.description="Self-hosted workflow automation for homelabs and MSPs" \
      org.opencontainers.image.source="https://github.com/Nerdy-Technician/TinkerFlow" \
      org.opencontainers.image.licenses="AGPL-3.0-or-later"

# python3 is only used by Python code steps, which stay off unless PYTHON_SANDBOX_UID is set.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "start"]
