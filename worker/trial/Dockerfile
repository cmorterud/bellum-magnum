# Made by `npm run trial:build` first: build/ holds the game's Worker and workerd.
FROM debian:trixie-slim
WORKDIR /srv
COPY build/workerd /usr/local/bin/workerd
COPY server.capnp ./
COPY build/coop.js build/
USER nobody
EXPOSE 8080
CMD ["workerd", "serve", "server.capnp"]
