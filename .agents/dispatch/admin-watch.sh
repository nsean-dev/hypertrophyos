#!/usr/bin/env bash
# Admin tab: a sticky header of key metrics pinned to the top of the terminal,
# with the live decision log scrolling underneath it. The header redraws when
# something actually changes (a task moves, a limit is set, PAUSE toggles) via
# inotifywait, instead of repainting on a blind timer - same idea as Claude
# Code's own CLI, which updates on events rather than polling. Falls back to
# a slow poll only if inotify-tools isn't installed.
cd "$(dirname "$0")/../.." || exit 1
D=".agents/dispatch"

# Must match the exact number of lines `admin.sh header` prints.
HEADER_LINES=10
USAGE_REFRESH_SECS="${USAGE_REFRESH_SECS:-300}"

cleanup() {
  tput cnorm 2>/dev/null   # show cursor again
  local lines; lines=$(tput lines 2>/dev/null || echo 24)
  tput csr 0 $((lines - 1)) 2>/dev/null   # restore full-screen scroll region
  tput cup $((lines - 1)) 0 2>/dev/null
  echo
}
trap cleanup EXIT INT TERM

draw_header() {
  local i
  tput sc 2>/dev/null   # save cursor position (the log's current scroll spot)
  for ((i = 0; i < HEADER_LINES; i++)); do
    tput cup "$i" 0 2>/dev/null
    tput el 2>/dev/null
  done
  tput cup 0 0 2>/dev/null
  bash "$D/admin.sh" header
  tput rc 2>/dev/null   # back to where the log was
}

refresh_usage_loop() {
  while true; do
    bash "$D/status.sh" refresh >/dev/null 2>&1 || true
    sleep "$USAGE_REFRESH_SECS"
  done
}

lines=$(tput lines 2>/dev/null || echo 24)
if [ "$lines" -le $((HEADER_LINES + 3)) ]; then
  # Terminal too short for a sticky header to make sense - fall back to the
  # plain one-shot status + tail behavior instead of fighting for space.
  bash "$D/admin.sh" status
  echo
  echo "(terminal too small for the sticky header view - resize and restart to get it)"
  exec tail -f "$D/dispatch.log"
fi

clear
tput csr "$HEADER_LINES" $((lines - 1)) 2>/dev/null   # log scrolls only below the header
tput cup "$HEADER_LINES" 0
tput civis 2>/dev/null   # hide cursor - it just sits in the log region anyway

draw_header

(
  if command -v inotifywait >/dev/null 2>&1; then
    # Event-driven: block until something in the dispatch dir actually
    # changes (task moves between queue/active/done/failed, accounts.json
    # rewritten, dispatch.log appended, PAUSE created/removed), redraw only
    # then. -t 30 is just a safety-net timeout so the clock/reset-countdown
    # in the header still ticks forward during a long quiet stretch, not a
    # polling interval in the usual sense - most redraws happen on the real
    # event, not the timeout.
    while true; do
      inotifywait -q -t 30 -r -e modify,create,delete,move,move_self "$D" >/dev/null 2>&1
      draw_header
    done
  else
    # No inotify-tools (`sudo apt install inotify-tools` in WSL to get the
    # event-driven behavior above) - fall back to a slow poll instead of a
    # tight one so it's not constantly repainting.
    while true; do
      sleep 30
      draw_header
    done
  fi
) &
refresher_pid=$!
refresh_usage_loop &
usage_pid=$!
trap "kill $refresher_pid $usage_pid 2>/dev/null; cleanup" EXIT INT TERM

tail -n 15 -f "$D/dispatch.log"
