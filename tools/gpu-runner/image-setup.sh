#!/usr/bin/env bash
# Runs as root on a fresh Ubuntu 24.04 NC4as_T4_v3 VM (build-image.sh sends it
# with `az vm run-command`). Installs what every GPU job needs so a runner VM is
# ready a minute after boot: the NVIDIA driver with Vulkan, Chrome, Node 26, the
# Actions runner, and a `runner` user with no sudo.
set -euxo pipefail
export DEBIAN_FRONTEND=noninteractive

apt-get update
apt-get -y upgrade
apt-get install -y --no-install-recommends \
  ubuntu-drivers-common vulkan-tools libvulkan1 mesa-utils \
  git jq zip unzip curl ca-certificates gnupg xz-utils libatomic1 ffmpeg \
  fonts-liberation fonts-noto-core fonts-noto-color-emoji

# NVIDIA's recommended driver for the T4, with its OpenGL/Vulkan libraries.
ubuntu-drivers install

# Google Chrome stable from Google's apt repository.
install -d -m 0755 /etc/apt/keyrings
curl -fsSL https://dl.google.com/linux/linux_signing_key.pub | gpg --dearmor -o /etc/apt/keyrings/google-chrome.gpg
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/google-chrome.gpg] https://dl.google.com/linux/chrome/deb/ stable main" \
  > /etc/apt/sources.list.d/google-chrome.list
apt-get update
apt-get install -y google-chrome-stable

# Node 26, checked against nodejs.org's published sums.
cd /tmp
curl -fsSLO https://nodejs.org/dist/latest-v26.x/SHASUMS256.txt
NODE_TAR=$(awk '/linux-x64\.tar\.xz$/ { print $2 }' SHASUMS256.txt)
curl -fsSLO "https://nodejs.org/dist/latest-v26.x/$NODE_TAR"
grep " $NODE_TAR\$" SHASUMS256.txt | sha256sum -c -
tar -xJf "$NODE_TAR" -C /usr/local --strip-components=1
node --version

# The Actions runner, owned by an unprivileged user so it can update itself.
id runner >/dev/null 2>&1 || useradd --create-home --shell /bin/bash runner
install -d -o runner -g runner /opt/actions-runner
RUNNER_URL=$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest |
  jq -r '.assets[] | select(.name | test("^actions-runner-linux-x64-[0-9.]+\\.tar\\.gz$")) | .browser_download_url')
curl -fsSL "$RUNNER_URL" | sudo -u runner tar -xz -C /opt/actions-runner
/opt/actions-runner/bin/installdependencies.sh

apt-get clean
rm -rf /tmp/* /var/lib/apt/lists/*
