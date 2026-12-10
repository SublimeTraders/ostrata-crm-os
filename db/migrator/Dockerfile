FROM postgres:15-alpine

RUN apk add --no-cache bash coreutils

WORKDIR /migrations
COPY migrate.sh /usr/local/bin/migrate.sh
RUN chmod +x /usr/local/bin/migrate.sh

ENTRYPOINT ["/usr/local/bin/migrate.sh"]
