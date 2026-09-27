  # A DATE-qualified reset, e.g. "or try again at Sep 10th, 2026 9:25 PM."
  #
  # Observed live 2026-08-18: an exhausted account reported a reset three WEEKS out. The
  # time-only branch above cannot match this (it requires digits straight after "at "), so the
  # caller fell through to cooldownMinutesDefault and re-tried a dead account every 5 hours.
  # Checked before the time-only branch so a dated reset is never mistaken for a same-day one.
  if [[ $tail =~ try\ again\ at\ ([A-Za-z]{3,9})[[:space:]]+([0-9]{1,2})(st|nd|rd|th)?,?[[:space:]]+([0-9]{4})[[:space:]]+([0-9]{1,2}):([0-9]{2})[[:space:]]*([AaPp][Mm]) ]]; then
    local mon="${BASH_REMATCH[1]}" day="${BASH_REMATCH[2]}" yr="${BASH_REMATCH[4]}"
    local hh="${BASH_REMATCH[5]}" mi="${BASH_REMATCH[6]}" apm="${BASH_REMATCH[7]}"
    now_epoch=$(date +%s)
    target_epoch=$(date -d "$mon $day $yr $hh:$mi $apm" +%s 2>/dev/null)
    # Only accept a reset in the future; a stale/past date must fall through, not yield 0.
    if [ -n "$target_epoch" ] && [ "$target_epoch" -gt "$now_epoch" ]; then
      echo $(( (target_epoch - now_epoch + 59) / 60 )); return
    fi
  fi

