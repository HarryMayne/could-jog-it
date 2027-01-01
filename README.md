# Could Jog It

Harry and Hal are running every London Tube, DLR, Overground and Elizabeth line, and taking a selfie at every station. That is 45 runs and 420 stations, from Bank to Waterloo (2 km) to Reading to Abbey Wood (79 km).

**[See the map](https://harrymayne.github.io/could-jog-it/)**, or [see it with made-up runs filled in](https://harrymayne.github.io/could-jog-it/?demo).

## How the runs are worked out

Take a line. Run the longest trip a train really makes on it. Remove it, then run the longest real trip in what is left, and carry on until nothing is. Track shared by several lines gets run once for each of them.

## Working on it

```bash
npm install
npm run dev
```

[CLAUDE.md](CLAUDE.md) explains how it is put together, for people and for coding agents. [docs/uploads.md](docs/uploads.md) covers switching on photo uploads.

## Credits

Unofficial, and not connected with Transport for London. Powered by TfL Open Data. Contains OS data © Crown copyright and database rights 2016 and Geomni UK Map data © and database rights 2019. Route and map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, routed with BRouter.
