ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-alpine

WORKDIR /app

RUN chown node:node /app

COPY --chown=node:node package-lock.json package.json ./

ENV NODE_ENV=development

USER node 

RUN --mount=type=cache,target=/home/node/.npm,uid=1000,gid=1000 npm ci

COPY --chown=node:node . ./

LABEL version="1.0.2"
LABEL description="React application"

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
