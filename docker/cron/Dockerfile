FROM alpine:3.20

RUN apk add --no-cache curl bash tzdata

COPY crontab /etc/crontabs/root
COPY run-job.sh /usr/local/bin/run-job.sh
RUN chmod +x /usr/local/bin/run-job.sh \
  && chmod 0644 /etc/crontabs/root

CMD ["crond", "-f", "-l", "2"]
