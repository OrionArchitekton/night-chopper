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

case "${DEVICE_FLAG}" in
  auto|cuda|cpu) ;;
  *)
    echo "ERROR: Unsupported --device value '${DEVICE_FLAG}' (expected auto, cuda, or cpu)" >&2
    exit 2
    ;;
esac

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REMOTE_HOST="${NC_AUDIO_HOST:-atlas-01}"
CHATTERBOX_PY="/data/raid/youtube-factory/entered-into-evidence/.venv-chatterbox/bin/python"
REMOTE_DIR=""
LOCAL_STAGE=""
LOCAL_BACKUP=""
PUBLISH_IN_PROGRESS=0

rollback_local() {
  trap '' INT TERM
  echo "ERROR: Voice bank publish/verification failed or interrupted; rolling back working tree..." >&2
  if [[ -d "${LOCAL_BACKUP}/radio" ]]; then
    rm -rf -- "${REPO_ROOT}/public/audio/radio"
    cp -a "${LOCAL_BACKUP}/radio" "${REPO_ROOT}/public/audio/radio"
  fi
  if [[ -f "${LOCAL_BACKUP}/AUDIO-PROVENANCE.md" ]]; then
    cp -a "${LOCAL_BACKUP}/AUDIO-PROVENANCE.md" "${REPO_ROOT}/public/licenses/AUDIO-PROVENANCE.md"
  fi
}

cleanup_all() {
  if [[ "${PUBLISH_IN_PROGRESS}" -eq 1 ]]; then
    rollback_local
    PUBLISH_IN_PROGRESS=0
  fi
  if [[ -n "${REMOTE_DIR}" ]]; then
    ssh -o BatchMode=yes "${REMOTE_HOST}" "rm -rf -- '${REMOTE_DIR}'" >/dev/null 2>&1 || true
  fi
  if [[ -n "${LOCAL_STAGE}" && -d "${LOCAL_STAGE}" ]]; then
    rm -rf -- "${LOCAL_STAGE}" >/dev/null 2>&1 || true
  fi
  if [[ -n "${LOCAL_BACKUP}" && -d "${LOCAL_BACKUP}" ]]; then
    rm -rf -- "${LOCAL_BACKUP}" >/dev/null 2>&1 || true
  fi
}
trap 'exit 130' INT
trap 'exit 143' TERM
trap cleanup_all EXIT

echo "[1/6] Preparing private temporary workspaces..."
LOCAL_STAGE="$(mktemp -d)"
LOCAL_BACKUP="$(mktemp -d)"
REMOTE_DIR="$(ssh -o BatchMode=yes "${REMOTE_HOST}" "mktemp -d /tmp/night-chopper-voice-XXXXXX")"
case "${REMOTE_DIR}" in
  /tmp/night-chopper-voice-*) ;;
  *)
    echo "ERROR: Unexpected remote temp dir path: ${REMOTE_DIR}" >&2
    REMOTE_DIR=""
    exit 1
    ;;
esac
ssh -o BatchMode=yes "${REMOTE_HOST}" "chmod 700 '${REMOTE_DIR}' && mkdir -p '${REMOTE_DIR}/dev/audio_bake' '${REMOTE_DIR}/public/audio/radio' '${REMOTE_DIR}/public/licenses'"

echo "[2/6] Syncing voice prompt (0600) and build script to ${REMOTE_HOST}..."
rsync -az --chmod=F600 "${SAMPLE_FILE}" "${REMOTE_HOST}:${REMOTE_DIR}/voice-prompt.wav"
rsync -az "${REPO_ROOT}/dev/audio_bake/build_radio_pack.py" "${REMOTE_HOST}:${REMOTE_DIR}/dev/audio_bake/"
rsync -az "${REPO_ROOT}/public/licenses/AUDIO-PROVENANCE.md" "${REMOTE_HOST}:${REMOTE_DIR}/public/licenses/"

echo "[3/6] Synthesizing 22 Mission Control clips via chatterbox-tts 0.1.7 (device=${DEVICE_FLAG})..."
ssh -o BatchMode=yes "${REMOTE_HOST}" "HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 HF_HOME=/data/raid/models/hf '${CHATTERBOX_PY}' '${REMOTE_DIR}/dev/audio_bake/build_radio_pack.py' --mode chatterbox --device '${DEVICE_FLAG}' --voice-prompt '${REMOTE_DIR}/voice-prompt.wav' --persona 'Uncle Dan Mission Control'"

echo "[4/6] Downloading baked bank into local staging directory for pre-publish verification..."
mkdir -p "${LOCAL_STAGE}/radio"
rsync -az "${REMOTE_HOST}:${REMOTE_DIR}/public/audio/radio/" "${LOCAL_STAGE}/radio/"
rsync -az "${REMOTE_HOST}:${REMOTE_DIR}/public/licenses/AUDIO-PROVENANCE.md" "${LOCAL_STAGE}/AUDIO-PROVENANCE.md"

echo "[5/6] Verifying staged manifest, hashes, budget, and provenance before touching checkout..."
python3 - "${LOCAL_STAGE}" <<'PYEOF'
import hashlib, json, sys
from pathlib import Path
stage = Path(sys.argv[1])
radio = stage / "radio"
manifest = json.loads((radio / "manifest.json").read_text(encoding="utf-8"))
prov = (stage / "AUDIO-PROVENANCE.md").read_text(encoding="utf-8")
assert manifest.get("containsSyntheticMedia") is True, "missing synthetic media disclosure"
assert "PerTh" in str(manifest.get("watermark", "")), "missing PerTh watermark disclosure"
clips = manifest.get("clips", [])
assert len(clips) >= 22, f"expected >= 22 clips, got {len(clips)}"
total = 0
for c in clips:
    p = radio / c["file"]
    assert p.exists(), f"missing staged clip {c['file']}"
    raw = p.read_bytes()
    assert len(raw) == int(c["bytes"]), f"size mismatch for {c['file']}"
    digest = hashlib.sha256(raw).hexdigest()
    assert digest == c["sha256"], f"sha256 mismatch for {c['file']}"
    assert digest in prov, f"missing sha256 in staged AUDIO-PROVENANCE.md for {c['file']}"
    total += len(raw)
assert total == int(manifest["totalBytes"]), f"totalBytes mismatch {total} != {manifest['totalBytes']}"
assert total <= 240 * 1024, f"staged radio bank {total} exceeds 240 KiB budget"
print(f"STAGED_RADIO_VERIFY_OK clips={len(clips)} totalBytes={total}")
PYEOF

echo "[6/6] Acquiring publish lock, backing up working bank, merging verified files, and running Gate 1..."
mkdir -p "${REPO_ROOT}/public/audio"
exec 9>"${REPO_ROOT}/public/audio/.publish.lock"
flock -x 9

if [[ -d "${REPO_ROOT}/public/audio/radio" ]]; then
  cp -a "${REPO_ROOT}/public/audio/radio" "${LOCAL_BACKUP}/radio"
fi
if [[ -f "${REPO_ROOT}/public/licenses/AUDIO-PROVENANCE.md" ]]; then
  cp -a "${REPO_ROOT}/public/licenses/AUDIO-PROVENANCE.md" "${LOCAL_BACKUP}/AUDIO-PROVENANCE.md"
fi

PUBLISH_IN_PROGRESS=1
publish_staged_bank() {
  mkdir -p "${REPO_ROOT}/public/audio/radio" || return 1
  rsync -az --delete "${LOCAL_STAGE}/radio/" "${REPO_ROOT}/public/audio/radio/" || return 1
  cmp -s "${LOCAL_STAGE}/radio/manifest.json" "${REPO_ROOT}/public/audio/radio/manifest.json" || return 1
  python3 - "${LOCAL_STAGE}/AUDIO-PROVENANCE.md" "${REPO_ROOT}/public/licenses/AUDIO-PROVENANCE.md" <<'PYMERGE' || return 1
import sys
from pathlib import Path
staged_text = Path(sys.argv[1]).read_text(encoding="utf-8")
target_path = Path(sys.argv[2])
marker = "## Optional VHF Radio Dispatch Voice Pack"
idx_new = staged_text.find(marker)
assert idx_new != -1, "staged AUDIO-PROVENANCE.md missing radio section"
new_radio_block = staged_text[idx_new:].rstrip() + "\n"
cur_text = target_path.read_text(encoding="utf-8") if target_path.exists() else ""
idx_cur = cur_text.find(marker)
merged = (cur_text[:idx_cur].rstrip() + "\n\n" + new_radio_block) if idx_cur != -1 else (cur_text.rstrip() + "\n\n" + new_radio_block)
target_path.write_text(merged, encoding="utf-8")
PYMERGE
  python3 "${REPO_ROOT}/dev/audio_bake/verify_audio_bank.py" || return 1
  cmp -s "${LOCAL_STAGE}/radio/manifest.json" "${REPO_ROOT}/public/audio/radio/manifest.json" || return 1
}
if ! publish_staged_bank; then
  rollback_local
  PUBLISH_IN_PROGRESS=0
  exit 1
fi
PUBLISH_IN_PROGRESS=0
flock -u 9
echo "DONE: Uncle Dan Mission Control voice pack installed and Gate 1 verified."
