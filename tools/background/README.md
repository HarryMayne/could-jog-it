# The real map's parks and water

`public/data/london.json` holds the green space, water and names behind the "Real map" view. How to draw it: `agents/reports/claude/real-map-data.md`.

## Build

```sh
uv run tools/background/extract.py    # slow, once: about 450 MB of OpenStreetMap county extracts from Geofabrik
uv run tools/background/build.py      # under a minute: chooses, cleans, simplifies, names, writes london.json
uv run tools/background/validate.py   # independent checks on the file the site loads
uv run tools/background/preview.py out.png -0.12 51.51 9   # longitude, latitude, pixels per 200 m
```

`extract.py --pbf DIR` keeps the downloads somewhere else. Everything downloaded or worked out on the way sits in `cache/`, which Git ignores; delete `cache/pbf` to fetch newer data. `build.py` writes nothing if the result is over 395,000 bytes gzipped.

| File | What |
|---|---|
| `extract.py` | Cuts each county to parks, woods, water and waterways, joins the cuts, then assembles the shapes. Joining first matters: the Thames and Epping Forest cross county borders and are incomplete in any one extract |
| `build.py` | Size limits by distance from the track, simplification, overlaps, labels, the zoomed-out copy |
| `places.json` | Hand-kept lists: names to change, names by OpenStreetMap id, well-known places, words that rule a place out, which rivers to draw |

## What is in and out

The nearer the track, the smaller the park that gets in: half a hectare in central London, 3 ha within 2 km of a line, 12 ha within 6 km, 120 ha beyond. Woods need more. Sports clubs, schools, golf courses, most cemeteries and places tagged private are left out. Outlines move by at most 4 m in the centre, 6.5 m near the track and 32 m far away, up to 1.8 times that for woods; the Thames above the estuary stays within 8 m.

No two parks overlap, and no two waters: the engine fills each as one even-odd path, so an overlap would show as a hole.

## Source and licence

[OpenStreetMap](https://www.openstreetmap.org), from [Geofabrik](https://download.geofabrik.de) extracts. `london.json` is under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Show **© OpenStreetMap contributors**, linked to the [copyright page](https://www.openstreetmap.org/copyright), on any map that uses it.
