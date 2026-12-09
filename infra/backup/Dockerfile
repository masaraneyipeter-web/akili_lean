FROM alpine:3.22
# An extra CA (a corporate TLS proxy) can be passed with --secret id=extra_ca,src=ca.pem; it is used for this
# install only and not kept in the image.
RUN --mount=type=secret,id=extra_ca,required=false \
    cp /etc/ssl/certs/ca-certificates.crt /tmp/ca.orig; \
    if [ -s /run/secrets/extra_ca ]; then cat /run/secrets/extra_ca >> /etc/ssl/certs/ca-certificates.crt; fi; \
    apk add --no-cache postgresql17-client aws-cli gnupg bash tzdata; s=$?; \
    cp /tmp/ca.orig /etc/ssl/certs/ca-certificates.crt; rm /tmp/ca.orig; exit $s
COPY backup.sh restore-test.sh crontab /opt/akili/
RUN chmod +x /opt/akili/*.sh && crontab /opt/akili/crontab
CMD ["crond", "-f", "-l", "8"]
