#!/bin/bash
# Runs the whole comparison on this Mac: about 7 minutes. Leave the windows alone meanwhile.
cd "$(dirname "$0")" || exit 1
# The program may have come as a download of its own, beside this folder.
if [ ! -f verdun-native ]; then
  if [ -f ../program/verdun-native ]; then
    cp ../program/verdun-native .
  elif [ -f ../verdun-native ]; then
    cp ../verdun-native .
  elif [ -f ../program.zip ]; then
    unzip -oq ../program.zip verdun-native
  fi
fi
if [ ! -f verdun-native ]; then
  echo "The program is missing. Put program.zip next to this folder, then run this again."
  exit 1
fi
# A download is held back by macOS until told otherwise; this is our own program.
xattr -dr com.apple.quarantine . 2>/dev/null
chmod +x verdun-native
echo "Plug the laptop in and close other heavy apps. The test opens and closes its own windows."
echo "Please don't use the computer until it says it is done (about 7 minutes)."
rm -rf results && mkdir results
{
  sw_vers
  sysctl -n machdep.cpu.brand_string
  pmset -g batt | head -1
  system_profiler SPDisplaysDataType | grep -E "Chipset|Resolution|UI Looks|Refresh"
} > results/system.txt 2>/dev/null
caffeinate -dims ./verdun-native --home . --out results "$@" 2>&1 | tee results/log.txt
if [ -f results/results.txt ]; then
  { cat results/results.txt; echo; cat results/system.txt; } | pbcopy
  echo
  echo "Done. The results are on the clipboard: paste them into the thread."
else
  echo
  echo "It stopped early. Please send results/log.txt from this folder."
fi
