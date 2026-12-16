FROM node:24-alpine AS build
WORKDIR /project
COPY pyfa_json ./pyfa_json
COPY web ./web
WORKDIR /project/web
RUN node scripts/build.mjs

FROM node:24-alpine
WORKDIR /app
COPY --from=build /project/web/dist ./dist
COPY --from=build /project/web/src ./src
COPY --from=build /project/web/internal ./internal
COPY --from=build /project/web/server.mjs ./server.mjs
COPY --from=build /project/web/package.json ./package.json
ENV PORT=5173
ENV HOST=0.0.0.0
ENV NODE_ENV=production
EXPOSE 5173
USER node
CMD ["node", "server.mjs"]
