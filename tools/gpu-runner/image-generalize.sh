#!/usr/bin/env bash
# Last step on the image VM: forget this machine's identity so each runner boots as new.
set -eux
cloud-init clean --logs
rm -f /root/.bash_history /home/*/.bash_history
waagent -deprovision+user -force
