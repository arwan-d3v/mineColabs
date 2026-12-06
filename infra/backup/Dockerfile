FROM postgres:16-alpine

RUN apk add --no-cache rclone tzdata

COPY backup.sh /usr/local/bin/backup.sh
RUN chmod +x /usr/local/bin/backup.sh

# Default: run daily at 02:00 UTC
ENV BACKUP_CRON="0 2 * * *"

CMD ["/bin/sh", "-c", "echo \"${BACKUP_CRON} /usr/local/bin/backup.sh >> /var/log/backup.log 2>&1\" > /etc/crontabs/root && crond -f -l 2"]
