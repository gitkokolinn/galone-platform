FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node package.json bot.mjs controlUi.mjs walletUi.mjs roundUi.mjs groupDirectory.mjs tiltedVideo.mjs hosting.mjs migrationAuth.mjs ./
ENV NODE_ENV=production
CMD ["node", "hosting.mjs"]
