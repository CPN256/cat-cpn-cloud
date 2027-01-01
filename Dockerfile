FROM node:20-alpine
ENV NODE_ENV=production
ENV PORT=3000
ENV CAT_DATABASE_PATH=/var/lib/cat-cpn/database
ENV CAT_STORAGE_PATH=/var/lib/cat-cpn/storage
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev && npm cache clean --force
COPY src ./src
RUN mkdir -p /var/lib/cat-cpn/database /var/lib/cat-cpn/storage && chown -R node:node /app /var/lib/cat-cpn
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/cloudRuntime.js"]
