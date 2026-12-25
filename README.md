# NYC Shot List field map

A walking map for photographing New York. It shows where you are on real streets, what is worth shooting nearby, and the next stop on a planned list. Made for an iPhone in one hand.

- 4,200 places: designated landmarks, historic districts, named buildings and 62 themed lists
- Distance, direction and walking time from where you stand
- Which places have an active sidewalk-shed or scaffold permit
- Tick off shots, leave a note, flag a place to go back to
- Works without signal once opened: the lists stay, and so do map squares already viewed

## Privacy

There is no account and no server. Location, ticks, notes and imported lists stay in the browser on the phone. A list opened from a link travels in the part of the address after `#`, which browsers do not send to any server. The street map comes from OpenFreeMap, which can see which map squares are requested.

## Files

Plain HTML, CSS and JavaScript, with no build step. Any static host works.

| Path | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | The app |
| `sw.js` | Offline copy |
| `data/` | Places, district outlines and neighborhood outlines, written by `tools/export_places.py` |
| `vendor/`, `fonts/` | MapLibre GL JS 5.24.1, IBM Plex Sans and Archivo, with their licenses |

To try it locally:

```bash
python3 -m http.server 8000
```

To refresh the data from the shot list page:

```bash
python3 -I tools/export_places.py <shot list index.html> <sheds.json> data
```

## Sources

- Landmarks and districts: NYC Landmarks Preservation Commission, via NYC Open Data
- Scaffolding: NYC Department of Buildings permits, via NYC Open Data. A snapshot; its date is shown on each flag
- Neighborhoods: NYC Department of City Planning
- Street map: OpenFreeMap, OpenMapTiles, OpenStreetMap contributors
- Themed lists are hand-compiled. Pins can be a block off, and hours and access change, so check before a special trip
