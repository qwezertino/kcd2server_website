# SSH client that keeps the tunnel to the game's read-only profile bridge (compose service game-tunnel, AGENTS.md).
FROM alpine:3.22
RUN apk add --no-cache openssh-client-default
ENTRYPOINT ["/usr/bin/ssh"]
