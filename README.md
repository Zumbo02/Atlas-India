# ATLAS INDIA

An interactive map-first platform for exploring climate, clean energy and smart-city infrastructure across India.

## Run locally

1. Extract this folder.
2. Open the `atlas-india` folder in VS Code.
3. Open **Terminal → New Terminal**.
4. Run:

```powershell
npm.cmd install
npm.cmd run dev
```

5. Open the localhost URL printed in the terminal.

## Current features

- Full-screen OpenStreetMap / terrain map.
- Collapsible navigation drawer, closed by default.
- Hover-expanding map filter bubbles with multi-select and clear-all.
- Search for Indian cities and places.
- Map overlays for mapped solar/wind plants, air-monitoring points, rivers/water, parks/forests, public transport, EV charging, industry/utilities and cycleways.
- Home, work and favourite place shortcuts saved in this browser.
- Local profile/sign-in stand-in.
- Responsive layout and motion effects.

## Data and account notes

Map tiles, place search and feature overlays use public OpenStreetMap services and require an internet connection. Coverage depends on what contributors have mapped; public endpoints can occasionally be busy or rate-limited.

The sign-in is a local profile stand-in stored in this browser. It is not secure authentication and does not sync between devices. Home, work and favourites are also stored locally.

Climate measurements, energy generation/consumption statistics, forecasts and project impact metrics are not presented as live values yet. The current map shows mapped infrastructure features; future data integrations should identify each source and its update time.


## Current limits

- Map layers load from public Overpass servers for the visible area only, from zoom 9.
- The base map is 2D vector tiles from OpenFreeMap. Water, green cover, transit, industry and cycling come from those tiles; solar, wind, air and EV come from Overpass. There is no backend.
- Search is limited to places in India (Photon).

Run the logic tests with `node --test`.

## Access gaps (main feature)

Scores 500 m cells that contain residential streets, within 4 km of a city centre. For each need, the penalty rises from 0 at the distance limit (green 500 m, transit 500 m, EV 3 km) to 1 at twice the limit; the score is the weighted average, 0 to 100. Limits are planning assumptions, not official standards. Distances are straight-line and there is no population data.

### Presentation (about 3 minutes)
1. Before the event, run Bhopal once and check a few red cells against satellite imagery. The data is then saved in that browser.
2. Problem: city-wide averages hide which neighbourhoods are under-served.
3. Run Access gaps, show the three percentages, open the top cell.
4. Change a weight, run again, and explain why the ranking changes.
5. Download the brief. State the limits.

### Deploy
`npm install && npm run build`, then host `dist/` on any static HTTPS host. Public map, search and data services are not suitable for heavy traffic, and Open-Meteo's free tier is non-commercial.

## Release checks
Passed: `node --test`, a static check for undefined and unused names, and a browser pass with mocked map and APIs at four screen sizes.
Not run: `npm run build`, `npm run lint`, `npm audit`, live services, real map rendering, other browsers.
Before release: run those, verify boundaries, confirm the data services' terms and replace the placeholder costs.
