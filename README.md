# Could Jog It

There's a perfectly good train. We're running it anyway.

Harry and Hal are running every London Tube, DLR, Overground and Elizabeth line, and taking a selfie at every station. That is 43 runs, 420 stations and 771 km, from Waterloo & City (2 km) to Reading to Shenfield (95 km).

**[See the map](https://harrymayne.github.io/could-jog-it/)**, or [see it with made-up runs filled in](https://harrymayne.github.io/could-jog-it/?demo).

## How the runs are worked out

Take a line. Run the longest unbroken stretch. Remove it, then run the longest stretch of what is left, and carry on until nothing is. Track shared by several lines gets run once for each of them.

## Working on it

```bash
npm install
npm run dev
```

[CLAUDE.md](CLAUDE.md) explains how it is put together, for people and for coding agents. [docs/uploads.md](docs/uploads.md) covers switching on photo uploads.

## Credits

Unofficial, and not connected with Transport for London. Powered by TfL Open Data. Contains OS data © Crown copyright and database rights 2016 and Geomni UK Map data © and database rights 2019. Route data © OpenStreetMap contributors, routed with BRouter.
