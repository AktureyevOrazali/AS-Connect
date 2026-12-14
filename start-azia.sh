#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/start-local.ps1
