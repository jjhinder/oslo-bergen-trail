#!/usr/bin/env python3
"""GPX -> data/route.json (Delta-kodiert). Aufruf: tools/build_route.py route.gpx "Route 2027" [route.json]"""
import json, re, sys
from pathlib import Path

gpx, name = Path(sys.argv[1]).read_text(), sys.argv[2]
pts = re.findall(r'<trkpt lat="([-\d.]+)" lon="([-\d.]+)">\s*<ele>([-\d.]+)', gpx)
out, prev = [], (0, 0, 0)
for lat, lon, ele in pts:
    cur = (round(float(lat) * 1e5), round(float(lon) * 1e5), round(float(ele)))
    out += [c - p for c, p in zip(cur, prev)]
    prev = cur
target = Path(__file__).parent.parent / "data" / (sys.argv[3] if len(sys.argv) > 3 else "route.json")
target.write_text(json.dumps({"name": name, "d": out}, separators=(",", ":")))
print(len(pts), "Punkte,", target.stat().st_size // 1024, "KB")
