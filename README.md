# Chennai Berlin Ride

A 3D bicycle delivery game on real streets: Chennai (Ripon Building, Central, Marina, Mylapore, Saidapet) and Berlin Steglitz (Lepsiusstraße, Schloßstraße, Botanischer Garten).

It is a static site. There is no build step.

    python3 -m http.server 8000    # then open http://localhost:8000

Add `?q=low`, `?q=mid` or `?q=high` to choose the graphics level. `#berlin` opens Berlin directly.

## Files

| Path | What it does |
| --- | --- |
| `js/main.js` | Start-up, light, menu, jobs, controls, frame loop |
| `js/world.js`, `js/tile-worker.js` | Streams 256 m map tiles and turns them into buildings, roads and trees |
| `js/landmarks.js`, `js/models.js` | Hand-made landmarks, vehicles, people, trees |
| `js/materials.js` | Façade and ground textures, painted at start-up |
| `js/traffic.js`, `js/rider.js` | Traffic, pedestrians, bicycle and camera |
| `js/missions.js` | Delivery jobs: edit this to add your own |
| `map/` | Map data per city |
| `tools/` | Script that builds `map/` from Overture Maps |

Sources and licences are in `credits.txt`.
