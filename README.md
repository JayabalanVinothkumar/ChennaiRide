# Chennai Berlin Ride

A 3D bicycle delivery game on real streets: Chennai (Ripon Building, Central, Marina, Mylapore, Saidapet) and Berlin Steglitz (Lepsiusstraße, Schloßstraße, Botanischer Garten).

It is a static site. There is no build step.

    python3 -m http.server 8000    # then open http://localhost:8000

Add `?q=low`, `?q=mid` or `?q=high` to choose the graphics level, or pick it in the settings. `#berlin` opens Berlin directly.

## Files

| Path | What it does |
| --- | --- |
| `js/main.js` | Start-up, light, home camera, jobs, controls, frame loop |
| `js/ui.js` | Everything over the 3D view: home screen, sheets, ride display, hints, results |
| `js/motion.js` | Spring animations, shape morphing and the opening between places |
| `js/art.js` | Delivery pictures, shapes and icons |
| `js/world.js`, `js/tile-worker.js` | Streams 256 m map tiles and turns them into buildings, roads and trees |
| `js/landmarks.js`, `js/models.js` | Hand-made landmarks, trains, palms, street furniture |
| `js/people.js`, `js/vehicles.js`, `js/trees.js`, `js/sky.js` | Load and draw the detailed models and skies in `assets/` |
| `js/materials.js` | Façade and ground textures: photographs from `assets/surfaces/` with windows and trim painted on top |
| `js/traffic.js`, `js/rider.js` | Traffic, pedestrians, bicycle and camera |
| `js/greens.js` | Grass, fallen leaves, pebbles and paper scraps on the ground near the rider |
| `js/nightlight.js` | Street lamp pools, headlight beams and the bicycle lamp at night |
| `js/post.js` | Lens stage: contact shadows, wet street mirror, sun shafts, haze, bloom, tone curve |
| `js/missions.js` | Delivery jobs: edit this to add your own, with a picture in `js/art.js` |
| `assets/` | People, vehicles, trees, skies, surfaces (sources in `credits.txt`) |
| `map/` | Map data per city |
| `tools/` | Script that builds `map/` from Overture Maps |

Sources and licences are in `credits.txt`.
