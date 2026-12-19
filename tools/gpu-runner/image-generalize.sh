#!/usr/bin/env bash
# Last step on the image VM: forget this machine's identity so each runner boots as new.
# Deprovisioning stops the Azure agent that runs this very script, and then the
# result never reaches Azure and the build hangs (a plain background job did
# too). So it runs as its own systemd unit two minutes later, after this result
# is reported, and powers the VM off when done; build-image.sh waits for that.
set -eux
cloud-init clean --logs
rm -f /root/.bash_history /home/*/.bash_history
systemd-run --unit=gpu-deprovision --on-active=120 \
  /bin/bash -c 'waagent -deprovision+user -force >/var/log/deprovision.log 2>&1; sync; systemctl poweroff'
