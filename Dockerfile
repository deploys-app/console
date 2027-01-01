FROM registry.deploys.app/public/builder

WORKDIR /workspace
ADD .tool-versions ./
RUN asdf install

ADD package.json bun.lock ./
RUN bun install --frozen-lockfile
ADD . .
RUN bun run build
# Keep the h2c entrypoint. The ingress speaks h2c with prior knowledge, and
# adapter-node's index.js is HTTP/1.1. Compile that entry, and embed the files
# the handler reads from disk. prerendered is empty in the current build; the
# directory is created so the embed still succeeds.
RUN cp server.js build/server.js \
    && mkdir -p build/prerendered \
    && bun compile ./build/server.js --asset build/client --asset build/prerendered --outfile /workspace/console

FROM gcr.io/distroless/base-nossl-debian13

ENV NODE_ENV=production
ENV BODY_SIZE_LIMIT=Infinity
ENV ADDRESS_HEADER=X-Real-Ip

WORKDIR /app
COPY --from=0 /workspace/console /app/console
ENTRYPOINT ["/app/console"]
