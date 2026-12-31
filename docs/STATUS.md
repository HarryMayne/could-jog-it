# Current project status

31 December 2026, 04:12, by Claude main. This page is the current state; git log is the history.

## Live
- Home: the station count, then one card for the next run: its route, who is coming (tap Add), Download, See more, Mark as done. Every selfie follows once there are any.
- Runs: all 45 in order. They open in place; the map goes to the open one and comes back when it closes. Scrolling the list never moves the map.
- Guests: the board of people. Invites are made by tapping faces.
- Map: redrawn diagram, real parks and water, and a switch between them that keeps the centre and zoom where they were. With Reduce Motion on, it fades instead of moving.
- A first visit shows the page within about 1.2 seconds even if the photo store is slow; the log fills in when it arrives.

## Data
- 45 runs, 420 stations, 770 km station to station in straight lines. All station positions were compared with OpenStreetMap on 31 December: Custom House, Heathrow Terminal 5 and Blackfriars were corrected.
- People, planned dates (with who is coming) and photos live in `could-jog-it-photos`.

## Not finished
- Routes: all 45 runs have one; nobody has run any yet.
- Locked gates or private paths were found on Highbury & Islington to West Croydon, Shenfield to Whitechapel, Epping to West Ruislip and Reading to Abbey Wood. The live versions carry warnings. Corrected specs are in the working tree but not built: do not publish them until each is rebuilt, looked at and checked, or the warnings vanish while the line still goes through the gate. Fixes and coordinates: agents/reports/claude/routes-H.md.
- Waterloo to Bank (2 January) had its final check: the live file is right, the paths are public, and Tower Wharf is open 07:00 to 19:00.
- Private paths: the 16 runs with a street map were checked against OpenStreetMap tags on 31 December and are clear, apart from 15 m of cycle lane on Midland Road (Victoria). That check does not cover gates. The other 25 still need it. The street map server (overpass.private.coffee) began refusing connections about 02:25: still refusing at 04:11. Make one more attempt after 07:00; if that fails, stop and ask Harry about downloading the Greater London OpenStreetMap file, which needs no server.
- Heathrow: the four runs there have no blurb, and three stop short of Terminals 2 & 3 because no way in on foot was found. Ask Harry.
- BRouter refused this machine at 00:56, 02:22 and 03:09 on 31 December, twice after a 45-minute wait. Send nothing before 07:00, then one attempt at one route (Windrush). If that is refused, leave it for the day and tell Harry. If it works, do the other three 20 seconds apart.
- `public/streets`: street maps for the big route view, one per route, being built. The view works without them.
- Uploads are off until Harry does the set-up in `docs/uploads.md`. Never create or commit credentials for him.
- Willesden Green is on our Metropolitan line; TfL's map shows only the Jubilee stopping there. Ask Harry.
