#!/usr/bin/env bash
# Runs as root on the image VM after its reboot: the driver loaded and Vulkan sees the T4.
set -euxo pipefail
nvidia-smi
vulkaninfo --summary | tee /tmp/vulkan.txt
grep -qi nvidia /tmp/vulkan.txt
google-chrome --version
node --version
test -x /opt/actions-runner/run.sh
