#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
set -- index.html better-stack.svg chip.svg favicon.svg favicon.ico apple-touch-icon.png \
  icon-96.png icon-192.png icon-512.png robots.txt sitemap.xml manifest.json \
  share/on-call.png share/on-call-square.png trailer/index.html trailer/player.js \
  trailer/captions.vtt trailer/on-call.mp4 licenses/three.txt licenses/inter.txt licenses/geist-mono.txt
for file do test -s "dist/$file" || { echo "Missing dist/$file" >&2; exit 1; }; done
test -d dist/assets
target=${ON_CALL_SSH_TARGET:-}
if [ -z "$target" ] && [ -f deploy/target.local ]; then
  target=$(cat deploy/target.local)
fi
: "${target:?Set ON_CALL_SSH_TARGET to the destination SSH host}"
# Stream only compiled, static files to the selected Cloud Test server.
COPYFILE_DISABLE=1 tar --no-xattrs -cf - -C dist "$@" assets |
  ssh -o StrictHostKeyChecking=yes -o BatchMode=yes -- "$target" '
    set -eu
    test "$(hostname)" = server-walk
    install -d /srv/server-walk
    cd /srv/server-walk
    dir=$(mktemp -d build-XXXXXXXX)
    tar xf - -C "$dir" --no-same-owner
    test -s "$dir/index.html"
    test -s "$dir/trailer/on-call.mp4"
    test -s "$dir/share/on-call.png"
    chmod 755 "$dir"
    ln -s "$dir" "$dir-link"
    mv -Tf "$dir-link" current
    printf "Published %s\n" "$dir"
  '
