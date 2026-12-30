#!/usr/bin/env bash
set -euo pipefail
out="${1:?destination jar}"
curl --fail --location --silent --show-error --retry 2 \
  https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar -o "$out"
printf '%s  %s\n' a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29 "$out" | sha256sum --check
