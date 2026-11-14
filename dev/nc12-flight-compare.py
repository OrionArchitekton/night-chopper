"""Verify matched NC-12 flights and assemble a 1x split-screen High MP4 and screenshot sheets.

Usage: python dev/nc12-flight-compare.py RAW EVIDENCE
RAW/{before,after}/{high,performance,reduced} holds nc12-flight-capture.py output.
Requires Pillow, ffmpeg, ffprobe and DejaVu Sans. Screenshot originals, receipts
and both on-screen and shadow-inclusive counts are copied to the evidence folder.
"""
import argparse
import csv
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

MODES = {"high": "High", "performance": "Performance", "reduced": "High · reduced motion"}
LANDMARKS = [("offices", "Dock offices and warehouses"),
             ("freight-yard", "Rail freight yard"), ("berth", "Ship berth")]
LIGHT, MUTED, AMBER = "#e7edea", "#a7bbc7", "#f5b77e"
DARK = "#0d1d29"


def font(size, bold=False):
    return ImageFont.truetype("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf", size)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_pair(raw, out, mode, writer):
    records = []
    for side in ("before", "after"):
        source = raw / side / mode
        dest = out / "observations" / side / mode
        dest.mkdir(parents=True, exist_ok=True)
        r = json.loads((source / "receipt.json").read_text())
        shutil.copyfile(source / "receipt.json", dest / "receipt.json")
        assert not r["pageErrors"] and r["scriptedFrameMs"] == 50
        for name, view in r["views"].items():
            path = source / (name + ".png")
            assert view["imageSha256"] == sha(path)
            shutil.copyfile(path, dest / path.name)
        records.append(r)
    before, after = records
    assert before["buildFiles"] != after["buildFiles"]
    assert before["schedule"] == after["schedule"] and before["frameCount"] == after["frameCount"]
    assert before["positions"] == after["positions"]
    for record in records:
        cameras = record["viewMatrices"]
        assert len(cameras) == record["frameCount"] and all(len(m) == 16 for m in cameras)
        # A static or identity camera would invalidate a purported moving-flight match.
        assert max(m[12] for m in cameras) - min(m[12] for m in cameras) > 100
    # This compares actual follow-camera transforms for every presented frame.
    delta = max(abs(v - w) for ma, mb in zip(before["viewMatrices"], after["viewMatrices"])
                for v, w in zip(ma, mb))
    assert delta < 1e-5, f"{mode}: camera matrices diverged by {delta}"
    for name in before["views"]:
        entries = [r["views"][name] for r in records]
        a, b = entries
        for key in ("step", "timeSeconds", "position", "crew", "health", "clock", "district",
                    "objective", "labels", "quality", "reduced", "aircraft", "buffer", "dpr",
                    "focused", "visibility", "glError", "renderer"):
            assert a[key] == b[key], (mode, name, key, a[key], b[key])
        for region in ("canvas", "offscreen", "full"):
            def count(view, key):
                if region == "full":
                    return sum(p[key] for p in view["passes"].values())
                return view["passes"][region][key]
            bc, ac = [count(v, "calls") for v in entries]
            bt, at = [count(v, "triangles") for v in entries]
            writer.writerow([mode, name, a["timeSeconds"], region, bc, ac, ac-bc, bt, at, at-bt])
    assert after["views"]["berth"]["crew"] == "1 / 3"
    return before, after, delta


def contact_sheet(raw, out, mode, before, after):
    width, height = 1600, 500
    header, strip = 84, 42
    sheet = Image.new("RGB", (width, header + len(LANDMARKS) * (height + strip)), DARK)
    draw = ImageDraw.Draw(sheet)
    draw.text((18, 6), "HARBOR LIGHTS   /   " + MODES[mode].upper(), fill=AMBER, font=font(27, True))
    for side, label in enumerate(("BEFORE   /   APPROVED SIGNAL HOUSE", "AFTER   /   WORKING HARBOR")):
        draw.text((18 + side * width // 2, 53), label, fill=LIGHT, font=font(18, True))
    for idx, (key, title) in enumerate(LANDMARKS):
        y = header + idx * (height + strip)
        draw.text((18, y + 9), title + "    ·    " + f"{after['views'][key]['timeSeconds']:.2f} s",
                  font=font(20), fill=AMBER)
        for side, name in enumerate(("before", "after")):
            path = raw / name / mode / (key + ".png")
            with Image.open(path) as image:
                resized = image.resize((width // 2, height), Image.Resampling.LANCZOS)
                sheet.paste(resized, (side * width // 2, y+strip))
    sheet.save(out / ("Harbor-" + ("High" if mode == "high" else "Performance") + ".jpg"),
               quality=94, subsampling=0, optimize=True)


def make_movie(raw, out, receipt):
    width, height = receipt["viewport"]["width"], receipt["viewport"]["height"]
    fps, band = 1000 // receipt["videoSampleMs"], 54
    stride = receipt["videoSampleMs"] // receipt["scriptedFrameMs"]
    labels = ("BEFORE   /   APPROVED SIGNAL HOUSE", "AFTER   /   WORKING HARBOR")
    top = Image.new("RGB", (width*2, band), DARK)
    for col, label in enumerate(labels):
        ImageDraw.Draw(top).text((width*col + 24, 12), label, font=font(23, True), fill=LIGHT)
    phase = [(14, "Base departure"), (94, "Dock offices and warehouses"),
             (145, "Orange crane approach"), (207, "Rescue 02 · Signal house"),
             (278, "Freight yard"), (9999, "Ship berth")]
    movie = out / "Harbor-flight-1x.mp4"
    command = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "rawvideo",
               "-pix_fmt", "rgb24", "-s", f"{2*width}x{height+2*band}", "-r", str(fps),
               "-i", "pipe:0", "-an", "-c:v", "libx264", "-threads", "3", "-preset", "veryfast",
               "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(movie)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for step in range(stride, receipt["frameCount"]+1, stride):
            frame = Image.new("RGB", (width*2, height+2*band), DARK)
            frame.paste(top)
            for col, side in enumerate(("before", "after")):
                with Image.open(raw / side / "high" / "frames" / f"{step:04d}.jpg") as pic:
                    assert pic.size == (width, height)
                    frame.paste(pic, (col*width, band))
            draw = ImageDraw.Draw(frame)
            title = next(name for stop, name in phase if step <= stop)
            draw.text((24, height+band+10), title, font=font(25, True), fill=AMBER)
            draw.text((2*width-24, height+band+12), f"High   ·   1× playback   ·   {step*receipt['scriptedFrameMs']/1000:05.2f} s",
                      anchor="ra", font=font(21), fill=MUTED)
            encoder.stdin.write(frame.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("ffmpeg failed")
    stream = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height,r_frame_rate,nb_frames,duration", "-of", "json", str(movie)]))["streams"][0]
    assert int(stream["nb_frames"]) == receipt["frameCount"]//stride and stream["r_frame_rate"] == f"{fps}/1", stream
    assert abs(float(stream["duration"]) - receipt["frameCount"]/stride/fps) < .001, stream
    return stream


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("raw", type=Path)
    p.add_argument("output", type=Path)
    args = p.parse_args()
    out = args.output
    out.mkdir(parents=True, exist_ok=True)
    summary = {}
    with (out / "renderer-counts.csv").open("w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["mode","view","seconds","pass","before_draws","after_draws","delta_draws",
                         "before_triangles","after_triangles","delta_triangles"])
        for mode in MODES:
            before, after, delta = check_pair(args.raw, out, mode, writer)
            summary[mode] = {"framesCompared": after["frameCount"], "maxViewMatrixElementDelta": delta,
                             "identicalRadarPositions": True, "matchingHudAndQualityAtEveryCheckpoint": True}
            if mode != "reduced":
                contact_sheet(args.raw, out, mode, before, after)
            if mode == "high":
                high = after
    summary["movie"] = make_movie(args.raw, out, high)
    (out / "matching.json").write_text(json.dumps(summary, indent=2) + "\n")


if __name__ == "__main__":
    main()
