# T003: Heathrow route specs, GPX/geo, and pedestrian access review

**Reviewed by:** Gemini  
**Date:** 2026-12-30  
**Scope:** Read-only review of:
- `routes/piccadilly-acton-town-heathrow-terminal-5.json` (+ `public/geo/`, `public/gpx/`)
- `routes/piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4.json` (+ `public/geo/`, `public/gpx/`)
- `routes/elizabeth-heathrow-terminal-5-hayes-and-harlington.json` (+ `public/geo/`, `public/gpx/`)
- `routes/elizabeth-heathrow-terminals-2-and-3-heathrow-terminal-4.json` (+ `public/geo/`, `public/gpx/`)
- Compared against `public/data/network.json`.

---

## 1. Executive summary

1. **Heathrow Terminals 2 & 3 (Central Terminal Area / CTA) has no legal public pedestrian access from outside the airport perimeter.** The main road tunnel under the northern runway is motor-vehicle only; auxiliary side bores are closed to pedestrians and cyclists, and *The Heathrow Airport – London Byelaws 2014* prohibit unauthorised pedestrian entry into tunnels and restricted roadways.
2. **All four draft routes silently fake the `heathrow-terminals-2-and-3` station coordinate at four different perimeter locations**, ranging from **1,067 m to 2,472 m** away from `network.json` (`51.471618, -0.454037`) — including placing `heathrow-terminals-2-and-3` at **Hatton Cross** and at **Heathrow Terminal 5** — and emit GPX `<wpt>` tags mislabelled `"Heathrow Terminals 2 & 3"` at those wrong coordinates.
3. **Terminal 4 and Terminal 5 sit on the airport perimeter** and are reachable on foot/by bike in principle via perimeter roads and local links, but specific perimeter road segments, A30/M4/Bath Road crossings, and terminal forecourt approaches are **unverified on the ground**. Draft BRouter routing does not prove safe or signed pedestrian access.
4. **Metadata state:** Placeholder blurbs (`"x"`, `"t"`) have already been cleared (`blurb: ""`, `highlights: []`), and all four specs currently carry two draft warnings noting that pedestrian access is unverified and the T2/3 approach is unresolved. Those warnings should stay in place until resolved and verified.

---

## 2. Primary sources & pedestrian access findings

### 2.1 Heathrow Terminals 2 & 3 (Central Terminal Area)
- **External access on foot is prohibited:** Direct walking or cycling through the main central road tunnels into the CTA is not permitted; the side bores previously used by non-motorised traffic are closed.
  - Heathrow cycling/active travel page: https://www.heathrow.com/transport-and-directions/by-bike (directs cyclists to the **Heathrow Cycle Hub** at Heathrow Academy, Newall Road, Hounslow, TW6 2AP, outside the tunnel restriction zone, with no direct cycle route into T2/3).
  - *The Heathrow Airport – London Byelaws 2014* (made under sections 63 and 64 of the Airports Act 1986): https://www.heathrow.com/company/about-heathrow/heathrow-byelaws (prohibits entering restricted areas/tunnels or ignoring "No Pedestrians" signage).
- **Internal walking between T2 and T3:** Landside walking *between* Terminal 2 and Terminal 3 is supported via a dedicated, step-free subterranean pedestrian walkway with travelators (~5–10 minutes), but this does not connect outside the CTA or to T4/T5.
  - Heathrow inter-terminal guide: https://www.heathrow.com/at-the-airport/airport-maps/travel-between-terminals
- **Legal public-transport ways to reach T2/3 for the station selfie:**
  - **Free inter-terminal rail transfer:** Elizabeth line and Heathrow Express trains between T2/3, T4, and T5 are free for inter-terminal transfers using Oyster/contactless or a free Inter-Terminal Transfer ticket from station machines (per Heathrow's `travel-between-terminals` page and TfL fares: https://tfl.gov.uk/fares/find-fares/tube-and-rail-fares). *Note:* the Piccadilly line is **not** free for general inter-terminal hops.
  - **TfL local buses:** Standard TfL bus fares apply from Bath Road / Heathrow Cycle Hub or Hatton Cross into Heathrow Central Bus Station (the former Heathrow Bus Free Travel Zone was withdrawn; see GLA/TfL policy at https://www.london.gov.uk). The free H30 bus links T4, T5, and the Cargo Area, **not** T2/3.

### 2.2 Heathrow Terminal 4
- **Perimeter access:** Terminal 4 lies on the southern perimeter, adjacent to Southern Perimeter Road and the A30. Heathrow's `by-bike` page confirms free cycle parking directly opposite the Terminal 4 arrivals forecourt, indicating landside non-motorised access to the terminal forecourt is supported.
- **Uncertainty flag:** Continuous footpath quality along Southern Perimeter Road, pedestrian permeability across the A30 / Terminal 4 roundabout system, and the exact footbridge (`51.459391, -0.443804`) to forecourt (`51.460228, -0.445959`) route are **unverified on the ground** and subject to roadworks/signage changes.

### 2.3 Heathrow Terminal 5
- **Perimeter access:** Terminal 5 lies on the western perimeter, reachable from Longford / Bath Road / Stanwell Moor Road / Western Perimeter Road. Heathrow's `by-bike` page confirms free cycle parking at either end of the Terminal 5 building.
- **Uncertainty flag:** Specific stretches of Western Perimeter Road, Southern Perimeter Road, and Bath Road / Stanwell Moor Road junctions (bus/cycle bridges, cargo/fuel-depot frontages, temporary works) are **unverified on the ground**.

---

## 3. Coordinate & asset comparison vs `public/data/network.json`

Reference coordinates in `public/data/network.json`:
- `heathrow-terminals-2-and-3`: `(51.471618, -0.454037)`
- `heathrow-terminal-4`: `(51.458396, -0.445617)`
- `heathrow-terminal-5`: `(51.470053, -0.490575)`

| Route ID | `straightKm` | `geo.km` | Points (`geo` / `gpx`) | `heathrow-terminals-2-and-3` override vs `network.json` | Other terminal overrides vs `network.json` | Closest GPX/geo trackpoint to true T2/3 | Track / metadata notes |
|---|---|---|---|---|---|---|---|
| `piccadilly-acton-town-heathrow-terminal-5` | 16.2 | 26.0 | 1050 / 1050 | `(51.45752, -0.4612)` → **1,644 m SSW** (Southern Perimeter Road) | `heathrow-terminal-5`: `(51.47, -0.4902)` → **27 m** | **1,628 m** `(51.45732, -0.4591)` | Minor street-snap overrides on 7 earlier stations (29–80 m). Max consecutive trackpoint gap: **755 m** between `(51.46596, -0.42432)` and `(51.46215, -0.43334)` SW of Hatton Cross. |
| `piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4` | 1.6 | 4.5 | 189 / 189 | `(51.466954, -0.423329)` → **2,189 m E** (**Hatton Cross**, 25 m from Hatton Cross in `network.json`) | `heathrow-terminal-4`: `(51.460228, -0.445959)` → **205 m N** (A30 footbridge / north forecourt approach) | **1,384 m** `(51.46023, -0.44596)` | Max consecutive trackpoint gap: **321 m** between `(51.45994, -0.43025)` and `(51.45746, -0.42788)`. |
| `elizabeth-heathrow-terminal-5-hayes-and-harlington` | 6.7 | 12.6 | 507 / 507 | `(51.481196, -0.453001)` → **1,067 m N** (Bath Road / Sipson Way, north of northern runway) | `heathrow-terminal-5`: `(51.4722, -0.48972)` → **246 m N**; `hayes-and-harlington`: **37 m** | **1,064 m** `(51.48119, -0.45389)` | Uses a different T5 coordinate (`51.4722, -0.48972`) than the Piccadilly T5 route (`51.47, -0.4902`). |
| `elizabeth-heathrow-terminals-2-and-3-heathrow-terminal-4` | 1.6 | 6.1 | 254 / 254 | `(51.4722, -0.48972)` → **2,472 m W** (**Heathrow Terminal 5** — identical coord to T5 in the other Elizabeth route) | `heathrow-terminal-4`: `(51.460228, -0.445959)` → **205 m N** | **1,384 m** `(51.46023, -0.44596)` | Starts at T5 (`51.4722, -0.48972`) while claiming to start at T2/3. |

### Key discrepancies
1. **Four incompatible proxies for T2/3:** Every Heathrow route places `heathrow-terminals-2-and-3` somewhere different (Southern Perimeter Road, Hatton Cross, Bath Road/Sipson Way, and Terminal 5), and writes a GPX `<wpt>` named `"Heathrow Terminals 2 & 3"` at that proxy coordinate.
2. **Two incompatible coordinates for T5:** `51.47, -0.4902` (Piccadilly, 27 m from `network.json`) vs `51.4722, -0.48972` (Elizabeth, 246 m N of `network.json`).
3. **Long straight-line GPX segments:** The **755 m** gap SW of Hatton Cross in `piccadilly-acton-town-heathrow-terminal-5` and **321 m** gap in `piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4` should be inspected against OSM/BRouter geometry to confirm they follow real footways rather than cutting across restricted land or unwalkable carriageways.

---

## 4. Concrete recommended corrections

1. **Challenge rule decision (Harry & Hal):** Decide the canonical convention for `heathrow-terminals-2-and-3` (e.g. run to a single consistent perimeter handover point such as Bath Road / Main Tunnel north portal or T4/T5, then take the free Elizabeth line / Heathrow Express transfer or a TfL bus into T2/3 for the station selfie).
2. **Stop mislabelling GPX `<wpt>` tags as `"Heathrow Terminals 2 & 3"`:** Once the convention is chosen, label perimeter handover points honestly (e.g. `"Bath Road (transfer for T2 & 3)"` or `"Hatton Cross (transfer for T2 & 3)"`) rather than dropping a `"Heathrow Terminals 2 & 3"` waypoint up to 2.47 km away from the terminals.
3. **Unify `heathrow-terminal-5` coordinates** across both T5 routes (`51.47, -0.4902` vs `51.4722, -0.48972`) after checking which sits at the actual public pedestrian entrance / cycle-rack forecourt.
4. **Verify T4 & T5 perimeter footways before removing warnings:** Check the A30 footbridge (`51.459391, -0.443804`) to T4 arrivals forecourt (`51.460228, -0.445959`), Southern Perimeter Road, and Western Perimeter Road against the official Heathrow Cycle Map and current Street View / on-the-ground recon.
5. **Keep draft warnings visible** in `public/data/routes.json` on all four routes until verified, and explicitly state that T2/3 cannot be entered on foot.
