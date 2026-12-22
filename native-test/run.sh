#!/bin/bash
# Runs the whole comparison on this Mac: about 7 minutes. Leave the windows alone meanwhile.
cd "$(dirname "$0")" || exit 1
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
