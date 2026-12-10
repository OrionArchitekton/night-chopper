#!/usr/bin/env bash
set -euo pipefail

# Drop-in Uncle Dan Mission Control Voice Builder for Night Chopper: Afterlight.
# Usage:
#   bash dev/audio_bake/install_uncle_dan_voice.sh /path/to/uncle-dan-sample.wav
#
# Records or accepts a clean 10-20s mono/stereo WAV/MP3 of Uncle Dan speaking warmly,
# runs offline MIT chatterbox-tts 0.1.7 on atlas-01 (retaining Resemble PerTh watermark),
# bakes all 22 Mission Control radio clips, syncs them back into public/audio/radio/,
# updates manifest.json + AUDIO-PROVENANCE.md, and runs Gate 1 verify_audio_bank.py.

if [[ $# -lt 1 ]]; then
  echo "Usage: bash dev/audio_bake/install_uncle_dan_voice.sh <voice-sample.wav> [--device auto|cuda|cpu]" >&2
  exit 2
fi

SAMPLE_FILE="$1"
shift || true
DEVICE_FLAG="${1:-auto}"
if [[ "${DEVICE_FLAG}" == "--device" ]]; then
  DEVICE_FLAG="${2:-auto}"
fi

if [[ ! -f "${SAMPLE_FILE}" ]]; then
  echo "ERROR: Voice reference file not found: ${SAMPLE_FILE}" >&2
  exit 1
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REMOTE_HOST="${NC_AUDIO_HOST:-atlas-01}"
REMOTE_DIR="/tmp/night-chopper-voice-bake"
CHATTERBOX_PY="/data/raid/youtube-factory/entered-into-evidence/.venv-chatterbox/bin/python"

echo "[1/5] Preparing clean remote workspace on ${REMOTE_HOST}..."
ssh -o BatchMode=yes "${REMOTE_HOST}" "mkdir -p ${REMOTE_DIR}/dev/audio_bake ${REMOTE_DIR}/public/audio/radio ${REMOTE_DIR}/public/licenses"

echo "[2/5] Syncing voice prompt and build script to ${REMOTE_HOST}..."
rsync -az "${SAMPLE_FILE}" "${REMOTE_HOST}:${REMOTE_DIR}/voice-prompt.wav"
rsync -az "${REPO_ROOT}/dev/audio_bake/build_radio_pack.py" "${REMOTE_HOST}:${REMOTE_DIR}/dev/audio_bake/"
rsync -az "${REPO_ROOT}/public/licenses/AUDIO-PROVENANCE.md" "${REMOTE_HOST}:${REMOTE_DIR}/public/licenses/"

echo "[3/5] Synthesizing 22 Mission Control clips via chatterbox-tts 0.1.7 (device=${DEVICE_FLAG})..."
ssh -o BatchMode=yes "${REMOTE_HOST}" "HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 HF_HOME=/data/raid/models/hf ${CHATTERBOX_PY} ${REMOTE_DIR}/dev/audio_bake/build_radio_pack.py --mode chatterbox --device ${DEVICE_FLAG} --voice-prompt ${REMOTE_DIR}/voice-prompt.wav --persona 'Uncle Dan Mission Control'"

echo "[4/5] Syncing baked Opus radio clips, manifest, and provenance back..."
rsync -az --delete "${REMOTE_HOST}:${REMOTE_DIR}/public/audio/radio/" "${REPO_ROOT}/public/audio/radio/"
rsync -az "${REMOTE_HOST}:${REMOTE_DIR}/public/licenses/AUDIO-PROVENANCE.md" "${REPO_ROOT}/public/licenses/AUDIO-PROVENANCE.md"

echo "[5/5] Cleaning temporary voice reference on ${REMOTE_HOST} and verifying Gate 1..."
ssh -o BatchMode=yes "${REMOTE_HOST}" "rm -f ${REMOTE_DIR}/voice-prompt.wav"
python3 "${REPO_ROOT}/dev/audio_bake/verify_audio_bank.py"
echo "DONE: Uncle Dan Mission Control voice pack installed and Gate 1 verified."
