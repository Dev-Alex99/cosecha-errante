#!/bin/sh
# `sh scripts/turn.sh <command>`: runs a heavy command when no other is running on this machine, whatever worktree it
# comes from. The scripts of package.json go through here. The kernel gives the turn back when the command ends, however
# it ends: there is nothing to clean up.
lock="${TURN_LOCK:-$HOME/.cache/claude-scratch/cosecha-errante/heavy.lock}"

# CI has the machine for itself, and a command that another one started already has its turn.
[ -z "$CI$TURN_TAKEN" ] || exec "$@"
case "$*" in
  # These only read or explain.
  'node scripts/ver.ts' | 'node scripts/ver.ts clip'* | 'node scripts/sonidos.ts' | 'node scripts/sonidos.ts partir'*) exec "$@" ;;
esac
command -v flock >/dev/null || exec "$@"

# Whoever writes `flock <the same file> pnpm verify` has already taken it for us.
pid=$$
while [ "${pid:-0}" -gt 1 ] && [ -r "/proc/$pid/comm" ]; do
  read -r name <"/proc/$pid/comm"
  case "$name $(tr '\0' ' ' <"/proc/$pid/cmdline")" in
    'flock '*" $lock "*) TURN_TAKEN=1 exec "$@" ;;
  esac
  pid=$(sed -n 's/^PPid:[^0-9]*//p' "/proc/$pid/status")
done

mkdir -p "$(dirname "$lock")"
# Not emptied: it says who has the turn. The command inherits it open, and with it the turn.
exec 9<>"$lock"
if ! flock -n 9; then
  read -r holder what <"$lock"
  # If that one has ended, the turn belongs to somebody who did not write it down.
  kill -0 "${holder:-0}" 2>/dev/null && [ -n "$holder" ] || what='otra orden pesada'
  echo "esperando turno: lo tiene $what" >&2
  start=$(date +%s)
  flock 9
  echo "turno tras $(($(date +%s) - start)) s de espera, que no cuentan en lo que se mide" >&2
fi
echo "$$ $* ($PWD)" >"$lock"
export TURN_TAKEN=1
exec "$@"
