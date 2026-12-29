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

# To run at the same time as another is bad; not to run at all, worse.
without() {
  echo "sin turno: falta flock o no se puede usar $lock. Otra orden pesada puede ir a la vez" >&2
  exec "$@"
}
(mkdir -p "$(dirname "$lock")" && : >>"$lock") 2>/dev/null || without "$@"

# The command inherits it open, and with it the turn.
exec 9>>"$lock"
flock -n 9 2>/dev/null
case $? in
  0) ;;
  1)
    # Whoever has it, by the file itself and not by how it was written: it may have been taken by hand. The oldest first,
    # because what it starts can have it too.
    what=
    for info in $(grep -rls '^lock:.*FLOCK' /proc/[0-9]*/fdinfo 2>/dev/null | sort -t/ -nk3); do
      holder=${info%/fdinfo/*}
      [ "$holder/fd/${info##*/}" -ef "$lock" ] || continue
      pid=$$
      while [ "${pid:-0}" -gt 1 ]; do
        # It is one of those that started this one: the turn is ours.
        [ "/proc/$pid" != "$holder" ] || { export TURN_TAKEN=1; exec "$@" 9>&-; }
        pid=$({ sed -n 's/^PPid:[^0-9]*//p' "/proc/$pid/status"; } 2>/dev/null)
      done
      name="${holder#/proc/}: $({ tr '\0' ' ' <"$holder/cmdline"; echo "($(readlink "$holder/cwd"))"; } 2>/dev/null)"
      # It can end at any moment. What was read only counts if it still has the turn afterwards.
      [ -n "$what" ] || [ ! "$holder/fd/${info##*/}" -ef "$lock" ] || what=$name
    done
    echo "esperando turno: lo tiene ${what:-otra orden pesada}" >&2
    start=$(date +%s)
    flock 9 || { echo 'error: la espera se ha cortado, y sin turno no se ejecuta' >&2; exit 1; }
    echo "turno tras $(($(date +%s) - start)) s de espera, que no cuentan en lo que se mide" >&2
    ;;
  *) without "$@" ;;
esac
export TURN_TAKEN=1
exec "$@"
