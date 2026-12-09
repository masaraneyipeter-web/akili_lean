FROM alpine:3.22
RUN apk add --no-cache postgresql17-client aws-cli gnupg bash tzdata
COPY backup.sh restore-test.sh crontab /opt/akili/
RUN chmod +x /opt/akili/*.sh && crontab /opt/akili/crontab
CMD ["crond", "-f", "-l", "8"]
