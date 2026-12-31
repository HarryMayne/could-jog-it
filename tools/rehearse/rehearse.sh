#!/bin/zsh
# Dress rehearsal of a run day, before a release. About sixteen minutes. Nothing reaches the real GitHub: every request is answered here.
#   tools/rehearse/rehearse.sh               builds HEAD and plays every scene
#   tools/rehearse/rehearse.sh .             the working tree as it is
#   tools/rehearse/rehearse.sh <ref> night   another commit, and only some scenes
# One scene has a phone with an older page still open: OLD_REF, or what was last pushed to main.
# Ends with a list of what went wrong, and exit code 1 if anything did. Screenshots are in $WORK/shots.
set -e
repo=${0:a:h:h:h}; ref=${1:-HEAD}; [ $# -gt 0 ] && shift
export WORK=${WORK:-${TMPDIR:-/tmp}/could-jog-it-rehearsal}; mkdir -p $WORK
build() {   # <ref> <folder>
  local to=$WORK/$2; rm -rf $to; mkdir -p $to
  if [ $1 = . ]; then (cd $repo; tar c --exclude ./node_modules --exclude ./.git --exclude ./dist .) | tar x -C $to; else git -C $repo archive $1 | tar x -C $to; fi
  ln -s $repo/node_modules $to/node_modules; echo "Building $1"; (cd $to; npx vite build >build.log 2>&1) || { tail -20 $to/build.log; exit 2 }
}
build $ref site; build ${OLD_REF:-origin/main} old
SITE=site OLD=old node $repo/tools/rehearse/rehearsal.mjs "$@"
