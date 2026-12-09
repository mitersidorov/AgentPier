FROM node:22-alpine AS version
WORKDIR /app
COPY package.json .
RUN node -e "const fs = require('node:fs'); fs.writeFileSync('/version.json', JSON.stringify({ version: require('./package.json').version }))"

FROM nginx:1.27-alpine
COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY apps/frontend/public/ /usr/share/nginx/html/
COPY --from=version /version.json /usr/share/nginx/html/version.json
EXPOSE 80
