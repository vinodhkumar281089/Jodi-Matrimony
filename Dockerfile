# Works on Hugging Face Spaces (Docker SDK), Render, Railway, Fly.io and any Docker host.
FROM node:20-alpine
WORKDIR /app
COPY package.json server.js ./
COPY public ./public
# Hugging Face expects port 7860 by default. Other hosts can override PORT.
ENV PORT=7860 PUBLIC_MODE=1
EXPOSE 7860
# The node image's built-in user has uid 1000, which Hugging Face requires.
USER node
CMD ["node", "server.js"]
