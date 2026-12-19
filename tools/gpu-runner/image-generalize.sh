#!/usr/bin/env bash
# Last step on the image VM: forget this machine's identity so each runner boots as new.
# Deprovisioning stops the Azure agent that runs this very script, so it can never
# report back; it runs detached a few seconds after this script returns, and
# build-image.sh waits before it deallocates the VM.
set -eux
cloud-init clean --logs
rm -f /root/.bash_history /home/*/.bash_history
nohup bash -c 'sleep 10; waagent -deprovision+user -force; sync' >/var/log/deprovision.log 2>&1 &
