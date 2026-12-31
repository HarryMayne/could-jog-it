# Current project status

31 December 2026, 02:12, by Claude main. This page is the current state; git log is the history.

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
- Routes: all 45 runs have one; nobody has run any yet. Shenfield to Whitechapel, Epping to West Ruislip and Reading to Abbey Wood were checked by eye only, not against OpenStreetMap access tags. Highbury & Islington to West Croydon has 20 m tagged private at km 21.8, and its last 8 km are unchecked.
- Heathrow: the four runs there have no blurb, and three stop short of Terminals 2 & 3 because no way in on foot was found. Ask Harry.
- BRouter blocks this machine if asked too fast: one attempt at a time, 20 seconds apart, and stop for 45 minutes after a 403.
- `public/streets`: street maps for the big route view, one per route, being built. The view works without them.
- Uploads are off until Harry does the set-up in `docs/uploads.md`. Never create or commit credentials for him.
- Willesden Green is on our Metropolitan line; TfL's map shows only the Jubilee stopping there. Ask Harry.
