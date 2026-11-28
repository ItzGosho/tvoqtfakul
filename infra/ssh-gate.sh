#!/usr/bin/env bash
# Ограничава ключа на GitHub Actions до две команди: качване на код и пускане.
# В /home/deploy/.ssh/authorized_keys:
#   command="/opt/tvoqtfakul/infra/ssh-gate.sh",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding ssh-ed25519 AAAA… github-deploy
set -euo pipefail
cmd=${SSH_ORIGINAL_COMMAND:-}
case "$cmd" in
  "git-receive-pack 'tvoqtfakul.git'" | "git-receive-pack '/home/deploy/tvoqtfakul.git'")
    exec git-receive-pack /home/deploy/tvoqtfakul.git ;;
  deploy\ *)
    sha=${cmd#deploy }
    [[ $sha =~ ^[0-9a-f]{40}$ ]] || { echo "невалиден sha" >&2; exit 1; }
    exec /opt/tvoqtfakul/infra/deploy.sh "$sha" ;;
  *)
    echo "забранено: $cmd" >&2
    exit 1 ;;
esac
