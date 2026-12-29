# Made by `npm run battles:build` first: build/ holds the room's Worker and workerd.
FROM debian:trixie-slim
WORKDIR /srv
COPY build/workerd /usr/local/bin/workerd
COPY server.capnp ./
COPY build/inside.js build/
USER nobody
EXPOSE 8080
CMD ["workerd", "serve", "server.capnp"]
