# London background geometry

T014 supplies `public/data/london.json` for the geographic map view. It is data only; this tool does not change the map renderer or visual design.

## Build

```sh
uv run tools/background/build.py
```

Python dependencies are declared in the script; `uv` provides the environment. The first build makes five sequential Overpass requests, with a pause between them. Raw results are cached in ignored `tools/background/cache/`. Rebuilding against that cache is deterministic. Use `--refresh` deliberately to fetch newer source data; `--endpoint URL` selects another compatible Overpass instance. HTTP/query failures stop the build rather than publishing incomplete data. Output is replaced atomically only after geometry and size validation.

Run `uv run tools/background/validate.py` for independent coverage, coordinate, size and geometry checks. The build also writes the ignored `tools/background/preview.png` for visual inspection.

## Contract

The output is a standard GeoJSON `FeatureCollection`. Coordinates are **longitude, latitude**, rounded to five decimal places (unlike the existing GPX-side `line` arrays, which use latitude, longitude). Both Polygon/MultiPolygon and LineString/MultiLineString must be handled by a consumer. Polygon holes are retained. Feature properties:

| Property | Meaning |
|---|---|
| `kind` | `park`, `water`, `river`, `canal` or `boundary` |
| `name` | Original OpenStreetMap name |
| `osm` | Source element references, e.g. `relation/123` or `way/456` |
| `width` | River/canal visual stroke width in metres; only on centrelines |
| `widthEstimated` | True: width is a display estimate, not surveyed bank geometry |

Top-level metadata records the geographic bounds, source data timestamp, simplification tolerance, attribution and licence. Bounds include Reading and the western Thames, Greater London, and the Lea/Epping area. Parks are a deliberately selected set of 64 large or recognisable green spaces, not an exhaustive land-cover layer. The configured candidate list is `parks.json`; administrative districts with matching names are excluded. Epping Forest uses its protected-area geometry, not the district boundary. Its OSM source notes that some forest areas are missing; this background does not assert completeness.

Simplification preserves polygon topology and uses an adaptive tolerance in degrees to stay below 150,000 bytes. Coordinates are snapped to 0.00001 degrees. All emitted geometries must remain valid and nonempty. The Thames, Lea and canals are real OSM centrelines, with explicitly estimated visual widths; they are not navigation or legal-access data. No invented basemap roads, park shapes or river bends are included.

## Source and licence

Source: [OpenStreetMap](https://www.openstreetmap.org), queried through [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API). This adapted map dataset is distributed under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The build script is project code; the dataset's ODbL licence applies to `public/data/london.json`.

Display **© OpenStreetMap contributors**, linked to [OpenStreetMap copyright](https://www.openstreetmap.org/copyright), on the map that uses this data. Keep the embedded licence and source metadata when redistributing the data. The existing route credits do not remove the need for attribution on a browsable map. No Google or TfL map artwork was used.
