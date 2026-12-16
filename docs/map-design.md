# CLEAR Map Design

Design spec for the crisis map (`src/components/map/crisis-map.tsx`). Every
paint decision in the map code should trace back to a rule here. When a rule
changes, change it here first.

## Who the map serves, at which zoom

The map is not one product - it is four, indexed by zoom. Each persona
operates in a band, and every layer must be tuned per band, not globally.
Mapbox paint properties are zoom-interpolated; a treatment that reads at
z12 can be invisible at z6. **Always verify changes at the band that
matters, not at the zoom the browser happens to be at.**

| Band | Zoom | Persona / task | What MUST read |
|------|------|----------------|----------------|
| Region | 0-4 | Global Response Coordinator scanning multiple countries | country shapes, focus country, marker clusters |
| Country | 5-8 | Field Program Manager - **the default and primary band** | A1 state boundaries, trunk road corridors (supply routes), major settlements, water |
| Area | 9-11 | Emergency Programmes Specialist planning deployment | A2 districts, secondary roads, towns, airports, wadis |
| Site | 12+ | Area/Field Coordinator in the operational zone | street grid, neighbourhoods, airstrips, rivers |

The app opens on the Country band (Sudan at z5-6). Any layer that only
performs in the Site band is a decoration, not a feature.

## Base maps

Three exclusive modes, one design language. Product language:
**Simple** | **Topography** | **Satellite** — see `CONTEXT.md` and
[ADR-0004](adr/0004-topography-uses-mapbox-setterrain-not-cesium.md).
Layers labels the basemap **Topography** (not Terrain).

- **Simple** - NRC `CLEAR-light` (`nrc-syntrofi/cmxnqf8jr001v01r3cd02at3x`)
  in light mode, NRC `CLEAR-dark` (`nrc-syntrofi/cmxnqvchl001m01sgcyjrffn2`) in dark mode. The clean canvas for data overlays. Flat camera; no DEM mesh.
- **Topography** - **Hybrid Topography**: **same light/dark cartography as
  Simple** (no custom fog / void palette), plus subtle hillshade **and** a
  Mapbox `setTerrain` mesh on `mapbox-terrain-dem-v1`. NOT a separate Mapbox
  style: outdoors-v12 was tried and rejected (pale landcover, no dark
  variant, drowned our overlays). Differences vs Simple are the DEM mesh
  and Point altitude — world-view a11y must match Simple. Tilt and elevated
  pins are shared with Simple / Satellite.
  - **Pitch opt-in** — camera stays top-down (`pitch: 0`) until the analyst
    tilts; no auto-pitch on select; no dedicated Layers “3D” toggle. Tilt
    gestures work on Simple / Satellite / Topography; leaving Topography
    clears the mesh but preserves pitch. A one-time dismissible tilt hint
    (Topography only) teaches the gesture.
  - **Country-band exaggeration** — visual mesh boost after Mapbox’s
    globe→mercator morph settles (mesh off through z≤6, full by ~7.5),
    relaxing toward Site; hillshade still fades at far Region zoom.
    Detaching `setTerrain` during the morph avoids stacking DEM 3D on the
    sphere→plane unroll (Mapbox hardcodes that morph at z5–6). Paint/mesh
    only; **Point altitude** stays unexaggerated DEM metres.
  - **Elevated pins** — unclustered Event, Signal, and Crisis pins are
    stem-capable on Simple / Topography / Satellite, with a fixed ground
    anchor. Flat while pitch ≤ 45°; stem grows smoothly through ~70°
    (`pinElevationFactor`). Cluster donuts stay flat. Proposed location
    pins stay ghost discs.
  - **⌘+drag tilt** — same as Ctrl+drag / right-drag (meta→ctrl bridge on Mac).
  - **Globe projection** — Mapbox `globe` enabled at all zooms; Mapbox morphs
    globe↔mercator automatically. Static (no auto-spin); first `/map` visit
    starts at global view and flies to team country (800-1200ms).
  - **Point altitude** — approximate DEM elevation via
    `queryTerrainElevation` while Topography is active: orange ground probe
    under the cursor (fades over pitched sky) and a row on the open Marker
    detail panel beside Copyable coordinates. Soft “approx.” / DEM qualifier;
    not survey grade; not Access / Terrain hazards.
- **Satellite** - imagery (satellite-v9, or satellite-streets-v12 when
  Roads is on). Ground-truth mode for site assessment. Flat in this wedge
  (no DEM mesh / Point altitude).

Rules that hold across all three:

1. Overlay colors key off the **basemap's** lightness, not the app theme.
   Satellite is always a dark basemap, even in light mode.
2. Country-focus fills (mask/tint) insert **below the road layers**.
   Fills above roads bury the network (only symbols render above fills).
3. The blue focus tint exists only on Simple. On Topography/Satellite the
   focus is carried by border + outside mask, never a wash over imagery.
4. **Terrain mesh is Topography-only.** Simple and Satellite stay flat;
   do not drape DEM on those modes in this wedge.

## Roads = supply corridors

On humanitarian field maps roads are logistics infrastructure, not
navigation chrome. Mapbox's light/dark styles draw roads at 1-8% lightness
off the land color and 0-0.45px below z13 - deliberately camouflaged. The
Roads toggle therefore means **emphasis**, not existence: when ON, we
override paint on the style's road layers.

- **Corridors** (motorway/trunk/primary) - warm tan, the conventional
  supply-route color; must be clearly visible from z5, because "which
  corridor reaches this state" is a Country-band question.
- **Minor roads** (secondary and below) - neutral gray, fading in through
  the Area band, dense only in the Site band.
- Width curve is defined at z5/8/11/14/16 anchors - the z5 and z8 anchors
  are the ones that carry the humanitarian use case; never tune only the
  high end.
- Satellite: no paint override (satellite-streets styles its own roads);
  the toggle switches between satellite-v9 and satellite-streets-v12.

Map v2 does not override road paint. The NRC `CLEAR-light` and `CLEAR-dark`
styles draw the roads, in a Studio folder named **Roads** that is hidden by
default. The Roads switch shows and hides the layers in that folder, found by
name because each style gives it its own id. The folder holds road lines and
rail; bridges and tunnels sit in the style's Basemap folder and always show;
road names sit in its Labels folder and follow Labels. The corridor colours
and widths above apply to the old map (`crisis-map.tsx`) only.

## Blockages = access constraints

LogIE road/bridge constraints are **not** a restyle of the Roads overlay.
They are a movement-constraint channel and must survive every basemap,
including Satellite (always a dark canvas) and Roads-on (tan corridors).

Tokens live in `src/lib/map/blockages-paint.ts`. Tune there, not as
one-off numbers in `crisis-map.tsx`.

- **Status** — Not Passable `#B91C1C`; Restricted `#EA580C` (vivid orange,
  not the old `#D97706` that sat next to corridor tan). Color is the
  status encoding; do not invent a third hue family.
- **Casing** — `#FFFFFF` on every basemap. This is the contrast that
  keeps the core visible on imagery and on dark Simple/Topography.
- **Glow** — wide, low-opacity status wash under the casing so a
  Field Program Manager can scan corridors at z5–8 without hovering.
- **Width curve** — Country-band anchors (z6 core 4px / z8 5.5px) carry
  the use case. Do not tune only the Site end.
- **Fresh vs stale** — stale (≥15 days) stays painted: same width, solid vector
  (no dashes), 60% opacity. Fresh (<15 days) uses 100% opacity. Opacity is the
  primary staleness indicator. Never hide; never fade below readable.
- **Fill animation** — **Corridors stay thick always** (width never changes). On layer
  toggle: smooth opacity fade-in (0→1) over 800ms. On zoom changes: subtle opacity pulse
  (1→0.3→1) 2 seconds after stabilizing. Duration is zoom-adaptive: faster at country zoom,
  slower at high zoom to maintain constant perceived speed. Animation uses `line-opacity` only,
  not `line-trim-offset` or width changes. Very faint ghost track (0.12 opacity) hints at
  full extent. **Default resting state is always thick and fully opaque** — corridors remain
  prominent for navigation.
- **Cue chips** — bold text labels positioned above corridor center (`line-center`,
  offset -1.5) showing cause snippet or status + age (e.g. `Flooded · 12d`,
  `Not Passable · 42d·stale`). Solid color (red/orange, no halo) matching corridor
  status. Opacity matches corridor: 100% fresh, 60% stale. No marks or icons —
  the animated corridor + cue text is the full visual treatment.
- **Stack** — above Roads / population, below settlement labels.
- **Hover** — slim 3-line popup (title, status·age, optional remark). Dropped
  long stale essay, source footer, and reliability from the old hover card.

## Layer stack (bottom to top)

1. Basemap land / water / landuse
2. DEM terrain mesh (`setTerrain`) + hillshade (Topography only)
3. Focus mask (dims non-focus countries) + focus tint (Simple only)
4. Roads
5. Mapbox admin lines / A1 fallback borders
6. Backend admin boundaries (A1/A2 lines), focus country border
7. Population choropleth (opt-in)
8. **Blockages** (opt-in; ghost → glow → casing → core → cue text; point halo + circle for bridges)
9. Labels (style symbols; settlement labels relaxed inside focus country)
10. Markers, cluster donuts, marker detail (DOM); Point altitude probe (Topography)

## Color roles

| Role | On light basemap | On dark basemap (incl. satellite) |
|------|-----------------|-----------------------------------|
| Road corridor (old map) | hsl(28, 35%, 44%) | hsl(33, 30%, 56%) |
| Road minor (old map) | hsl(220, 6%, 70%) | hsl(0, 0%, 46%) |
| A1/A2 boundaries | #1D4ED8 | #60A5FA |
| Admin boundaries, Country (map v2) | #124DD9 @ .8, 2.5 px | same |
| Admin boundaries, States (map v2) | #3862CC, 1 px at z0 to 8 px at z16 | same |
| Admin boundaries, Districts (map v2) | #B1BDD8, 1 px at z0 to 6 px at z16 | #5C76B2 |
| A1 fallback (Mapbox tiles) | #475569 | #94A3B8 |
| Focus border | #1D4ED8 | #60A5FA |
| Focus tint (Simple only) | #1E40AF @ .35 | #1E3A5F @ .45 |
| Outside mask | #FFF @ .9 (Simple) / #000 @ .4 | #000 @ .55 (Simple) / #000 @ .4 |
| Canvas void (shell behind WebGL) | #FAFAFA | #111111 (Simple + Topography); #0a0a0a (Satellite) |
| Topography atmosphere | same as Simple (no custom `setFog`) | same — cartography matches Simple; tilt / mesh / Point altitude only |
| Markers | severity scale (critical red -> low green), orange accent rings; type glyph on unclustered pins; stems grow with pitch on Simple / Topography / Satellite (flat ≤45°, full ~70°); proposed pins stay flat | same |
| Blockage not passable | #B91C1C core + #FFF casing + status glow | same |
| Blockage restricted | #EA580C core + #FFF casing + status glow | same |

Boundaries are blue, corridors tan, markers orange/severity - three
distinguishable information channels at every zoom and theme. **Blockages**
are a fourth channel: they must not read as “another road color.” White
casing + glow + Country-band width + fill animation + cue chips are what separate them
from tan corridors and from severity pins. On the
point density band, severity stays the disc color and type is a white
SVG glyph (`resolveMarkerIconSlug` → `/images/ui-kit/signals/icons/`).
Heatmap and donut bands stay severity-only so glyphs do not fight
aggregation.

Map v2 admin boundary colours and widths come from the "Sudan" folder in the CLEAR-light and CLEAR-dark Studio styles. The folder itself stays hidden: the app draws the boundaries from clear-api, so they work for every country and on Satellite. The folder's country fill (it fades out by z4), the light halo around the country and the zoom-based level switch are not copied.

## Known limits / roadmap

- DEM + hillshade are real relief: central Sudan is flat and will stay
  visually quiet on Topography even with Country-band exaggeration. The
  relief shows in Jebel Marra, the Nuba Mountains, and the Red Sea Hills.
  If flat regions need texture, add a landcover tint - do not swap the
  base style.
- Point altitude is a readout only (approx. DEM metres). Do not derive
  passability or **Terrain hazards** from it in this wedge; Access /
  Blockages stay LogIE-sourced
  ([ADR-0003](adr/0003-logie-is-access-constraint-source.md)).
- The durable version of all of this is a custom Mapbox Studio style pair
  ("CLEAR Light"/"CLEAR Dark") with these rules baked in, replacing the
  runtime overrides. Runtime overrides are the tactical layer.
- Admin boundaries come from the backend (OCHA CODs); the Mapbox A1
  fallback is only for countries without loaded geometry.
