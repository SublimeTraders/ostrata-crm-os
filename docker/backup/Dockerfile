FROM postgres:15-alpine

RUN apk add --no-cache bash tzdata \
  && mkdir -p /backups

COPY backup.sh /usr/local/bin/backup.sh
COPY crontab /etc/crontabs/root
RUN chmod +x /usr/local/bin/backup.sh \
  && chmod 0644 /etc/crontabs/root

CMD ["crond", "-f", "-l", "2"]
