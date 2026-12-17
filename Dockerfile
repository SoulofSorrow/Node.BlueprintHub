FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATA_DIR=/data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
# Node 24 runs the TypeScript sources directly, so there is no build step.
COPY src ./src
COPY screens ./screens
COPY public ./public
COPY scripts ./scripts
COPY CHANGELOG.md THIRD_PARTY.md tsconfig.json ./
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "src/server.ts"]
