#!/usr/bin/env bash
set -euo pipefail
if [[ $EUID != 0 ]]; then echo "Run with sudo" >&2; exit 1; fi
image=${1:-}
[[ "$image" =~ ^[a-z0-9-]+-docker\.pkg\.dev/[a-z0-9-]+/[a-z0-9_-]+/sql-academy@sha256:[a-f0-9]{64}$ ]] || { echo "Invalid immutable Artifact Registry image" >&2; exit 2; }
root=/opt/sql-academy
test -f "$root/.env"
test -f "$root/allowed-image-prefix"
prefix=$(cat "$root/allowed-image-prefix")
[[ "$image" == "$prefix"@sha256:* ]] || { echo "Image is outside the allowed project/repository" >&2; exit 2; }
exec 9>"$root/deploy.lock"; flock -n 9
# Mount the persistent disk at this path before the first deploy.
mountpoint -q "$root/persist" || { echo "Persistent disk is not mounted" >&2; exit 3; }
mkdir -p "$root/persist/data" "$root/persist/backups"
chown 1000:1000 "$root/persist/data"
docker pull "$image"
name=sql-academy
old=sql-academy-previous
docker rm -f "$old" >/dev/null 2>&1 || true
if docker container inspect "$name" >/dev/null 2>&1; then
  docker stop -t 30 "$name"
  docker rename "$name" "$old"
fi
snapshot="$root/persist/backups/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$snapshot"
cp -a "$root/persist/data/." "$snapshot/"
# No automatic database restore: preserve all payment and progress records if a new migration fails.
run_new() {
  docker run -d --name "$name" --restart unless-stopped --env-file "$root/.env" \
    --read-only --tmpfs /tmp:rw,nosuid,nodev,size=64m --cap-drop ALL \
    --security-opt no-new-privileges --publish 127.0.0.1:8080:8080 \
    --mount type=bind,src="$root/persist/data",dst=/data "$image"
}
if run_new; then
  for i in {1..40}; do
    if curl -fsS --max-time 3 http://127.0.0.1:8080/healthz >/dev/null; then echo "Deployment healthy: $image"; exit 0; fi
    sleep 2
  done
fi
docker logs "$name" --tail 50 || true
docker rm -f "$name" || true
if docker container inspect "$old" >/dev/null 2>&1; then
  docker rename "$old" "$name"
  docker start "$name"
fi
echo "Deployment failed; previous container restarted if available. Database backup: $snapshot. Review before restoring." >&2
exit 1
