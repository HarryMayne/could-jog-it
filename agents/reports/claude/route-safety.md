# Route safety

Checked 31 December against OpenStreetMap for Greater London (data of 30 December, 21:21 UTC). All 45 lines in `public/geo` were matched to the ways they follow. This is a desk check: nobody has walked it, and a gap in the map's tags is not proof that a path is open. No router or map server was used. The findings below describe the lines **before** the mends; what was then changed comes first.

| Result | Runs |
|---|---|
| Cannot be run exactly as drawn | 16 |
| Smaller finding, opening hours or a note | 14 |
| Clean | 13 |
| Wholly outside the data, not checked | 2 |

- Inside the data, every line follows mapped ways. None crosses water, a railway or a building off a mapped way.
- No motorway. Every trunk road used is tagged with a pavement. One short road tunnel has no pavement tag (Metropolitan, Uxbridge).
- "Way round" means the shortest path I found in the same data that avoids the problem. It respects access tags, but it has not been through `tools/route.sh` or looked at on a map.
- About 500 gates have no lock, access or hours tag. They were listed, not judged.

# What was changed on 31 December
92 stretches on 24 runs were rebuilt with the local walking router (`tools/route.sh patch`, OpenStreetMap file only, no BRouter). The rest of each line is as published. Heights on rebuilt stretches are interpolated, not measured. Km are on the line before mending. Each mend is kept in the spec under `local`. Nobody has walked them.

Ticket gates: before the mends, lines came within 1.5 m of a mapped gate 35 times. Now 7 times, all at Liverpool Street and King's Cross, where the gate is below the street the line uses.

- bakerloo-elephant-and-castle-harrow-and-wealdstone: Stop outside Warwick Avenue (10.95 to 11.06); Round Willesden Junction station, not through it (17.28 to 17.58); Finish outside the ticket gates (31.02 to 31.02)
- central-epping-west-ruislip-direct: Past Stratford station on the street, not through it (31.78 to 32.80); No detour to a gate in Victoria Park (34.37 to 34.53); Past Liverpool Street on the street, not through the station (41.58 to 41.93); Past Chancery Lane on the street, not through its subway (44.98 to 45.20); Past Holborn on the street, not through the ticket hall (46.03 to 46.17); Past Bond Street on the street, not through the station (48.87 to 49.14); Stop outside South Ruislip (80.23 to 80.27)
- circle-hammersmith-edgware-road: Stop outside Shepherd's Bush Market (1.62 to 1.74); Stop outside Wood Lane (2.42 to 2.49); Stop outside Ladbroke Grove (4.48 to 4.54); Stop outside Royal Oak (6.51 to 6.60); Round the gate between Loxham Street and Harrison Street (14.12 to 14.45); No dead end off Warner Street (15.37 to 15.43); Past Farringdon on the street, not through the ticket hall (15.88 to 16.15); Past Moorgate on the street, not through the ticket hall (17.86 to 18.04); Past Monument on the street, not through its subway (20.55 to 20.70); Stop outside Gloucester Road (30.02 to 30.12); Past Paddington on the street, not through the station (35.60 to 36.06)
- district-earls-court-kensington-olympia: Finish outside the ticket gates (4.27 to 4.27)
- district-edgware-road-wimbledon: Finish outside the ticket gates (18.99 to 18.99)
- district-upminster-richmond: Past Monument on the street, not through its subway (34.35 to 34.51); Past Embankment on the street, not through the station (37.34 to 37.60); Past St James's Park on the street, not through the station (39.35 to 39.51); Past Victoria on the street, not through the station (40.28 to 40.66); Past Earl's Court on Trebovir Road, not through the station (44.87 to 45.36); Stop outside Baron's Court (46.77 to 46.86); Stop outside Gunnersbury (53.03 to 53.22)
- dlr-lewisham-stratford: Finish outside the ticket gates (17.91 to 17.91)
- dlr-tower-gateway-shadwell: No detour down Wapping Lane (3.34 to 3.70)
- elizabeth-reading-abbey-wood: Round the locked gate at Little Venice (76.50 to 76.88); Past Paddington on the street, not through the station (77.79 to 78.08); Past Bond Street on the street, not through the station (80.42 to 80.80); Round the outside of Charterhouse Square (85.36 to 85.62); Past Moorgate on the street, not through the ticket hall (86.57 to 86.80); Past Liverpool Street on the street, not through the station (87.10 to 87.40); Round the private flats at Woolwich by the road (103.44 to 103.87)
- elizabeth-shenfield-whitechapel: Past Stratford station on the street, not through it (40.68 to 41.16); No detour in Victoria Park (43.15 to 43.31)
- hammersmith-city-barking-hammersmith: No detour at Barking Road (3.53 to 3.73); Past Plaistow on the street, not through the ticket hall (6.92 to 7.02); Stop outside West Ham (8.46 to 8.62); Stop outside Bromley-by-Bow (11.28 to 11.39); Past Liverpool Street on the street, not through the station (17.68 to 18.00); Past Moorgate on the street, not through the ticket hall (18.33 to 18.66); Past Farringdon on the street, not through the ticket hall (20.06 to 20.29); No extra loop at King's Cross (22.64 to 22.80); Stop outside Baker Street (26.95 to 27.04); Stop outside Royal Oak (29.95 to 30.05); Stop outside Ladbroke Grove (32.64 to 32.72); Stop outside Wood Lane (34.70 to 34.80); Stop outside Shepherd's Bush Market (35.46 to 35.51); Past Goldhawk Road on the street, not through the ticket hall (35.87 to 35.99)
- jubilee-stanmore-stratford: No detour at Queensbury station car park (3.68 to 3.77); Past West Wintergarden on the street (43.38 to 43.62); Round the closed Thames Path at Morden Wharf (47.60 to 48.30)
- lioness-euston-watford-junction: Off the closed path on Primrose Hill (2.95 to 3.20); Round Willesden Junction station, not through it (10.45 to 10.78); Round Harrow & Wealdstone by the road bridge, not over the platforms (23.37 to 23.80)
- metropolitan-chesham-aldgate: Round Pinner station by Marsh Road, not over the platforms (27.20 to 27.60); Stay in the subway at Northwick Park (33.28 to 33.31); Off the closed path on Primrose Hill (49.36 to 49.74); Past Farringdon on the street, not through the ticket hall (58.02 to 58.24); Past Moorgate on the street, not through the ticket hall (59.56 to 59.79); Past Liverpool Street on the street, not through the station (60.08 to 60.50)
- mildmay-stratford-clapham-junction: Round Willesden Junction station, not through it (25.05 to 25.34); Finish outside the ticket gates (42.05 to 42.05)
- northern-mill-hill-east-finchley-central: Round the locked gate into Stephens House gardens (4.34 to 4.52); Finish outside the ticket gates (5.18 to 5.18)
- northern-morden-high-barnet: Stop outside Colliers Wood (4.00 to 4.09); Stop outside Balham (9.62 to 9.73); Past Clapham South on the street, not through the ticket hall (11.09 to 11.14)
- piccadilly-acton-town-heathrow-terminal-5: Round the footway that is shut for building works (11.10 to 11.76)
- piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4: No detour off Hatton Road (1.09 to 1.87)
- piccadilly-uxbridge-cockfosters: Past Acton Town on the street, not through the ticket hall (27.09 to 27.21); Stop outside Baron's Court (34.26 to 34.35); Past Earl's Court on Trebovir Road, not through the station (35.75 to 36.20)
- suffragette-gospel-oak-barking-riverside: Start outside the ticket gates (0.00 to 0.03); Round the gate off Williamson Road (6.91 to 7.03); Stop outside Blackhorse Road (13.96 to 14.04)
- victoria-brixton-walthamstow-central: Past Vauxhall on the crossings, not through the subway (3.62 to 3.76); Past Pimlico on the street, not down its steps (4.47 to 4.64); Past Victoria station on the street, not through its subway (5.62 to 5.86); Round the outside of Berkeley Square (8.14 to 8.41); Round the outside of Lonsdale Square garden (14.43 to 14.58); Past Blackhorse Road station on the street, not through it (26.05 to 26.22)
- weaver-liverpool-street-cheshunt: Stop outside Edmonton Green (18.31 to 18.41)
- windrush-highbury-and-islington-west-croydon: Past Shadwell on the street, not through the ticket hall (9.40 to 9.60); Past Canada Water on the street, not through the station (15.13 to 15.36); Round the Horniman Animal Walk, which has its own gates (26.20 to 26.60)

Not fixed:
- elizabeth-heathrow-terminal-5-hayes-and-harlington, km 0.97 to 1.05: the bridge to Longford bans walkers, by tag and by sign. The only way round found is Western and Northern Perimeter Road, about 2 km longer. Most of it has no pavement tag and one piece is tagged as having none. The pavement on Stanwell Moor Road does not join up with Terminal 5 on the map. The line is unchanged, with a warning.
- weaver-liverpool-street-cheshunt, km 30.2: the New River gate is tagged no access, blocked by a barrier. No way round found in the data. The existing warning stays.
- Kept as public ways through station buildings or subways, not past gates: Canning Town, Notting Hill Gate, Euston Square, Barbican, St Pancras, Highgate. They shut when the station shuts.
- piccadilly-uxbridge-cockfosters, km 13.46: 12 m of South Hill Avenue is tagged private, bicycles allowed. Not changed.
- district-upminster-richmond and hammersmith-city-barking-hammersmith, by Solebay Street (51.52272,-0.03673): a gate tagged no access on an open footpath. Ambiguous, not changed.
- Stretches outside Greater London are still unchecked, as listed below.

Missed by the first check and found later: station interiors at Blackhorse Road, Victoria, Vauxhall, Monument, Moorgate, Farringdon and others. A later check that found no ticket gates was itself broken; a direct distance test then found Baker Street, South Ruislip, Clapham South, Gospel Oak and Finchley Central, now mended.

## Before 2 January: waterloo-city-waterloo-bank
Read from end to end. No private or closed path, no trunk road, no locked gate by tag, no spur. The line can be run as drawn.
- Tower Wharf, km 4.11 to 4.48 (51.50679,-0.07437 to 51.50816,-0.07868): gates at both ends, permissive path. The site already warns 07:00 to 19:00 and events. If shut: go round by Tower Hill, north of the Tower.
- Montague Close, km 2.66 to 2.73 (51.50637,-0.09021): the pavement passes a site mapped as "extensive rebuilding". The path is not tagged closed. Expect hoardings. If shut: use the streets on the other side of Southwark Cathedral.
- Leadenhall Market and Lime Street Passage: permissive, no hours mapped. If shut: use Gracechurch Street or Lime Street.
- Steps: km 0.40 (51.50574,-0.11803, 32 steps), km 3.75 up to Tower Bridge (51.50435,-0.07631), km 4.08 down from it (51.50677,-0.07463, 19 and 26 steps). Slippery if icy.

# Cannot be run exactly as drawn, worst first

## jubilee-stanmore-stratford
- **Thames Path closed, km 47.63 to 48.18** (51.49107,0.00254 to 51.49501,0.00195), 552 m. Tagged no access on foot from 27 April 2026 to 27 January 2027 for the Morden Wharf works, with a note that it may be extended. Fix: run it after it reopens, or follow the signed diversion. I found no legal way round within the data I cut out near the route, so it needs a proper reroute inland.
- **Bowater Road, km 53.64 to 53.98** (51.49421,0.03974 to 51.49415,0.04448): gates at both ends, open 06:00 to 21:00. Fix: add a warning.
- West Wintergarden, km 43.38 to 43.45 (51.50243,-0.02030): goes through a building, with 4 m tagged private by South Quay Footbridge. Ambiguous. Way round: Bank Street and the steps to the bridge, 224 m against 250 m.
- Queensbury station car park, km 3.71 (51.59472,-0.28612): in and out of a customers-only car park. Fix: drop it.
- Riverside gate at km 40.62 (51.50837,-0.04882): 09:00 to 21:00. Fix: add a warning.
- The locked gate at Pepper Street, km 44.37 (51.49628,-0.01724), looks like a vehicle gate on a public pedestrian street. Not a block.

## elizabeth-heathrow-terminal-5-hayes-and-harlington
- **No walking, km 0.97 to 1.05** (51.47843,-0.49360 to 51.47881,-0.49426): a cycle barrier, a crossing and the bus and cycle bridge over the rivers are all tagged no foot access, and a "Pedestrians prohibited" sign is mapped. Fix: find another way from Terminal 5 to Bath Road. I found none in the data near the route. If there is none, start outside the airport.
- Cranford Country Park, km 10.29 to 10.85 (51.49156,-0.42097): mapped 09:00 to 16:00. Fix: add a warning.

## elizabeth-reading-abbey-wood
- **Woolwich flats, km 103.62 to 103.66** (51.49434,0.06702 to 51.49418,0.06703): private path and locked gate, as already warned. Way round: riverside path, then Duke of Wellington Avenue, 242 m against 250 m.
- **Locked gate at Little Venice, km 76.71** (51.52136,-0.18472), on the steps up from the towpath. New. Way round: stay on the towpath to about 51.52227,-0.18743 and come back above it, 474 m against 250 m.
- **Charterhouse Square, km 85.38 to 85.49** (51.52068,-0.10009): the garden is mapped Tuesday to Sunday, 11:00 to 17:00. Already warned. Way round: Charterhouse Street, 168 m against 220 m.
- **Bond Street station, km 80.55 to 80.65** (51.51349,-0.14875): the line goes down the escalators and back. Fix: stop on Davies Street.
- East India Dock Basin gate, km 95.44 (51.51014,0.00097): 08:30 to 21:00. North Acton Playing Fields, km 68.60 (51.51951,-0.26869): 07:30 to 17:30 in winter. Gate at km 56.82 (51.50707,-0.39324): sunrise to sunset. Fix: add warnings.
- Gate at km 103.85 (51.49370,0.06955) is tagged locked but also open on foot. Ambiguous, probably for vehicles.
- Not checked: 48.5 km.

## weaver-liverpool-street-cheshunt
- **New River gate, km 30.20** (51.69203,-0.05084): tagged locked, no access, "path blocked off at this point" for works. A note on the path itself says it has reopened from Theobalds Lane to the M25, with a narrow stretch. The two conflict. The site already warns. Fix: confirm with Thames Water, or move this stretch to roads.
- Edmonton Green station, km 18.30 to 18.36 (51.62493,-0.06094): goes 30 m into a customers-only area and back. Fix: stop at the entrance.
- Weavers Fields, km 2.17 to 2.43: sunrise to sunset. Fix: add a warning.
- Not checked: 3.8 km.

## metropolitan-chesham-aldgate
- **Through Pinner station, km 27.27 to 27.41** (51.59289,-0.38076 to 51.59222,-0.38020): past the ticket gate, over the footbridge and out by a gate open only Monday to Friday, 06:30 to 21:00. Way round: Marsh Road and Cecil Park, 315 m against 300 m.
- Farringdon ticket gate, km 57.97 (51.52023,-0.10483). Fix: stay on Turnmill Street and Cowcross Street.
- Primrose Hill path, km 49.40 to 49.48 (51.53979,-0.15929): tagged "closed=yes", with no reason or date. Ambiguous. Fix: use a neighbouring path.
- Spa Fields, km 57.09 (08:00 to sunset) and Argyle Square, km 55.67 (07:30 to dusk). Fix: add warnings.
- Not checked: 21.4 km.

## windrush-highbury-and-islington-west-croydon
- **Through Shadwell station, km 9.45 to 9.52** (51.51139,-0.05692 to 51.51118,-0.05694): in through one ticket gate and out through another. Way round: Cable Street and Dellow Street, 78 m against 140 m.
- **Horniman Animal Walk, km 26.35 to 26.40** (51.44271,-0.06091): mapped 12:30 to 16:00 only, gated at both ends. Way round: Westwood Park and Horniman Drive, 253 m against 220 m, or the main garden path.
- New River Walk, km 0.84 (08:00 to sunset), Stonebridge Gardens, km 3.99 (07:30 to 21:30), Telegraph Hill Lower Park, km 20.50 (sunrise to sunset). Fix: add warnings.
- See "Earlier warnings to recheck" for South Norwood Lake.

## central-epping-west-ruislip-direct
- **Through Stratford station, km 31.81 to 32.11** (51.54243,-0.00463 to 51.54088,-0.00363): in at one ticket gate and out at another. Fix: go round outside. The one way round I found is long, 1.2 km by Westfield Avenue and Carpenters Road; look for a shorter one when rebuilding.
- **Bond Street station, km 48.88 to 48.98** (51.51349,-0.14876): down the escalators and back. Fix: stop on Davies Street.
- Victoria Park, km 34.38 (51.53913,-0.02805): 20 m to a private gate and back. Fix: remove the spur.
- Victoria Park (07:00 to dusk) and Weavers Fields, km 39.36 (sunrise to sunset). Fix: add warnings.
- The Epping station gate at km 0.1 is outside the data, so I could not confirm it.
- Not checked: 16.3 km.

## hammersmith-city-barking-hammersmith
- **Through Moorgate station, km 18.39 to 18.45** (51.51836,-0.08855 to 51.51827,-0.08901): in and out by ticket gates, then down an escalator at km 18.50. Way round: Moor Place and Moorfields, 55 m against 120 m.
- Short spurs through ticket gates or into customers-only areas: Bromley-by-Bow km 11.27, Farringdon 20.04, Royal Oak 29.90, Ladbroke Grove 32.55, Wood Lane 34.65, Shepherd's Bush Market 35.35, Goldhawk Road 35.83. Fix: stop at each entrance.
- A 76 m out and back at km 3.54 to 3.69 (51.53243,0.05503) serves no station. Fix: remove it.
- Tavistock Square, km 23.52 (07:30 to sunset) and Regent's Park, km 25.26 (05:00 to dusk). This run has no warnings at all. Fix: add them.

## district-upminster-richmond
- **Through Earl's Court station, km 44.88 to 45.19** (51.49209,-0.19319 to 51.49026,-0.19564): along the station passage and bridge, out by the Warwick Road ticket barrier. Way round: Trebovir Road, 411 m against 400 m.
- Embankment ticket gate, km 37.47 (51.50725,-0.12236): the passage beside it is open to walkers. Fix: keep to the passage.
- Gunnersbury ticket gate, km 53.08 (51.49202,-0.27536). Fix: stop outside.
- Gates mapped beside the line at Three Mills, km 25.05, and Solebay Street, km 29.08 (51.52272,-0.03673), are 1 to 2 m off it. Ambiguous, probably not on the route.
- Victoria Embankment Gardens, km 37.09: 08:30 to 16:30 in January. Fix: add a warning; the riverside pavement is the way round.

## piccadilly-uxbridge-cockfosters
- **Through Earl's Court station, km 35.81 to about 36.1** (51.49026,-0.19564 to 51.49209,-0.19319): the same passage. Way round: Trebovir Road, 422 m against 400 m.
- Oakwood Park, km 64.44: sunrise to sunset. Fix: add a warning.

## bakerloo-elephant-and-castle-harrow-and-wealdstone, lioness-euston-watford-junction, mildmay-stratford-clapham-junction
- **Through Willesden Junction station** (51.53216,-0.24361 to 51.53223,-0.24510): Bakerloo km 17.31 to 17.42, Lioness km 10.50 to 10.62, Mildmay km 25.09 to 25.21. Both entrances are tagged customers only. Whether the bridge can be used without a ticket is not clear from the tags. Way round: Station Approach, about 30 m longer.
- Bakerloo: Regent's Park, km 7.35 (05:00 to dusk). Fix: add a warning.
- Lioness: the Primrose Hill path at km 3.03 to 3.12 (51.53952,-0.15823) is tagged "closed=yes", with no reason. Ambiguous. Way round: a neighbouring path, 275 m against 250 m. Not checked: 5.9 km.
- Mildmay: Victoria Park, km 2.35 (07:00 to dusk) and Westfield Park, km 37.17 (07:30 to sunset). Fix: add warnings. Flask Walk, km 18.27, and Bathurst Gardens, km 24.26, have short stretches tagged no foot access beside a pavement. Use the pavement.

## elizabeth-shenfield-whitechapel
- **Stratford station ticket gate, km 40.94** (51.54243,-0.00463): the line goes through the station subway and out to Westfield. Way round: Meridian Steps and The Street, 312 m against 350 m.
- Victoria Park, km 43.10 (51.53913,-0.02805): 20 m to a private gate and back. Fix: remove the spur.
- Victoria Park, km 43.05 to 44.16: 07:00 to dusk. Fix: add a warning.
- London Road, km 21.45 to 21.79 (51.57336,0.15080), and Whalebone Lane North, km 22.71 to 22.86 (51.57491,0.14086), are main roads with no pavement tag either way. Probably just untagged. Fix: check on street photos.
- See "Earlier warnings to recheck" for Ardleigh Close and Valentines Park.
- Not checked: 6.8 km.

## dlr-lewisham-stratford
- **Ends inside Stratford station, km 17.91** (51.54243,-0.00463), past the ticket gate. Fix: finish outside.
- Port East passage, km 8.71 to 8.77 (51.50736,-0.02296): "Closed at night". Fix: add a warning.
- Pavement at km 10.08 to 10.10 (51.50741,-0.01832): 20 m tagged under construction. Ambiguous. Fix: check on the day.

## northern-mill-hill-east-finchley-central
- **Locked gate, km 4.40** (51.59673,-0.19460), into Stephens House gardens, surveyed December 2025. Way round: another path into the gardens from 51.59658,-0.19517, 197 m against 200 m. Avoiding the gardens altogether is safer, as they close at 16:00 in winter.
- Ends at the Finchley Central ticket barrier, km 5.18 (51.60077,-0.19274). Fix: finish outside.
- Dollis Road, km 1.88 to 2.01 (51.60491,-0.20198), has no pavement tag. Fix: check on street photos.

# Smaller findings

## piccadilly-acton-town-heathrow-terminal-5
- Footway at km 11.40 to 11.67 (51.47169,-0.36017 to 51.47120,-0.36360): a note says "closed for 2 years by Blenheim Centre developers. Should be public right of way". No date and no access tag. **Ambiguous, and it may be blocked.** Fix: check before running. Way round: Kingsley Road, Ellington Road and Alexandra Road, 1.2 km against 0.4 km.

## victoria-brixton-walthamstow-central
- Berkeley Square garden, km 8.20 to 8.33 (51.50904,-0.14507 to 51.50983,-0.14543): gates 10:00 to 17:00. Way round: the pavement, 198 m against 230 m.
- Vauxhall Park, km 3.16 (07:30 to dusk) and Lonsdale Square garden, km 14.48 (08:00 to sunset). Fix: add warnings.
- Midland Road, km 12.10 (51.53156,-0.12738): 36 m on a cycle track tagged no foot access. Use the pavement.

## circle-hammersmith-edgware-road
- Gate at km 14.25 (51.52762,-0.12120), Loxham Street to Harrison Street: 08:00 to 17:00. Way round: Argyle Street and Gray's Inn Road, 355 m against 150 m.
- Short spurs through ticket gates or into customers-only areas: Shepherd's Bush Market km 1.67, Ladbroke Grove 4.49, Royal Oak 6.52, Farringdon 16.06, Moorgate 17.92. Fix: stop at each entrance.
- Warner Street, km 15.37 (51.52319,-0.11062): dead end at a private gate. Fix: remove it.
- Victoria Embankment Gardens, km 23.48 to 23.72: mapped 08:30 to 16:30 in January, but the site says 7.30am. Fix: correct the warning.
- Paddington passage, km 35.78 (51.51715,-0.17638): 07:00 to 22:00. Regent's Park, km 10.03: 05:00 to dusk. Fix: add warnings.
- Midland Road, km 13.31, and Fann Street, km 16.93 (51.52169,-0.09563): a few metres on ways closed to walkers. Use the pavement.

## northern-morden-high-barnet
- Bunhill Fields, km 24.02 to 24.18 (51.52345,-0.08983): in winter Monday to Friday 08:00 to 16:00, weekends from 09:30. Fix: add a warning; Bunhill Row goes round it.
- Colliers Wood gate, km 4.04 (51.41813,-0.17805): no access, "entrance not in normal use". The pavement is beside it. Fix: move the line to the pavement.
- Kennington Park, km 17.67 to 18.09 (51.48275,-0.11126): 07:30 to dusk. Its gates are tagged "permit", which looks like a tagging quirk for a public park. Fix: add a warning. Way round: Kennington Park Road, 558 m against 600 m.
- Grafton Square, km 13.14: 07:30 to dusk. Fix: add a warning.

## northern-battersea-power-station-edgware
- Kennington Park, km 3.08 to 3.40: as above. Way round: 607 m against 500 m.
- Flask Walk, km 19.74 to 19.80 (51.55766,-0.17523): tagged no foot access but with pavements. Probably a mapping error. Use the pavement.
- Deansbrook Road, km 31.94 to 32.18 (51.60857,-0.26941), has no pavement tag. Fix: check on street photos.

## dlr-bank-woolwich-arsenal
- Riverside gate, km 4.45 (51.50837,-0.04882): 09:00 to 21:00. East India Dock Basin, km 9.94 to 10.29 (51.50807,0.00189): 08:30 to 21:00. Fix: add warnings.
- Pavement at km 7.86 to 7.88 (51.50741,-0.01832): 20 m tagged under construction. Ambiguous. Fix: check on the day.

## district-edgware-road-wimbledon
- Ends past the Wimbledon ticket barriers, km 18.95 (51.42137,-0.20656). Fix: finish on the forecourt.

## district-earls-court-kensington-olympia
- Ends at a ticket gate at Olympia, km 4.29 (51.49797,-0.20985). Fix: finish on Russell Road.

## piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4
- A 328 m out and back at km 1.13 to 1.79 (51.45996,-0.43031 to 51.45747,-0.42789) serves no station. Fix: remove it, which saves about 650 m.

## dlr-tower-gateway-shadwell
- A 136 m out and back down Wapping Lane at km 3.37 to 3.64 (turns at 51.50851,-0.05863), 315 m from Shadwell. Fix: remove it.

## windrush-surrey-quays-clapham-junction
- St Paul's Churchyard, Clapham, km 12.10 to 12.22 (51.46938,-0.14046): 07:30 to dusk. Fix: add a warning.

## metropolitan-uxbridge-harrow-on-the-hill
- North Way, km 1.13 (51.54887,-0.46559): 16 m road tunnel with no pavement tag. Ambiguous. Fix: check on street photos.

## suffragette-gospel-oak-barking-riverside
- Norlington Road, km 18.48 (51.56662,-0.00162): 4 m cycle gap tagged no foot access. Fix: use the path beside it.

# Clean
central-ealing-broadway-north-acton, central-hainault-woodford (3.6 km not checked), central-leytonstone-hainault, district-turnham-green-ealing-broadway, dlr-canning-town-beckton, dlr-canning-town-stratford-international, elizabeth-heathrow-terminals-2-and-3-heathrow-terminal-4, liberty-romford-upminster, mildmay-richmond-willesden-junction, weaver-edmonton-green-enfield-town, weaver-hackney-downs-chingford, windrush-surrey-quays-new-cross, windrush-sydenham-crystal-palace.

Clean means no blocked, private or oddly timed way by tag. Existing park warnings still apply, and steps and station out and backs are listed below.

# Could not be checked
| Run | km |
|---|---|
| elizabeth-reading-abbey-wood | 48.5 |
| metropolitan-chesham-aldgate | 21.4 |
| central-epping-west-ruislip-direct | 16.3 |
| metropolitan-watford-moor-park | 8.1, all of it |
| elizabeth-shenfield-whitechapel | 6.8 |
| lioness-euston-watford-junction | 5.9 |
| metropolitan-chalfont-and-latimer-amersham | 5.4, all of it |
| weaver-liverpool-street-cheshunt | 3.8 |
| central-hainault-woodford | 3.6 |

Fix: repeat this check with data for the counties around London.

# Earlier warnings to recheck
Four live warnings, from `routes-H.md`, look wrong or too strong in this data. Look at each before rebuilding a route to avoid it.
- South Norwood Lake (Windrush, km 34.5): the locked gate is 2 m to the side, on a private track. The line follows a public path. It does pass a gate with no tags at km 34.46 (51.40582,-0.07539).
- Ardleigh Close (Shenfield, km 13.7): the no-foot gate is at the end of the close, one point beyond where the line joins it from a footway.
- Valentines Park (Shenfield, km 29.9): the locked gate is on a service road beside the line. The line uses a footway gate with no lock tag.
- White City (Central, km 58): the line is on a path tagged open to walkers by permission, not private.

The Woolwich and Charterhouse Square warnings are right.

# Out and back spurs of 60 m or more each way
Measured from the line. It overstates places where the way out and the way back run side by side, such as Snaresbrook, Mile End, Barkingside, Manor Park and Custom House. Most lead to a station and are intended.

| Run | km | Turns at | Each way | Station |
|---|---|---|---|---|
| central-epping-west-ruislip-direct | 36.38 to 37.71 | 51.52532,-0.03370 | 664 m | mile-end |
| central-leytonstone-hainault | 12.84 to 14.11 | 51.58615,0.08810 | 632 m | barkingside |
| elizabeth-shenfield-whitechapel | 35.36 to 36.55 | 51.55254,0.04661 | 596 m | manor-park |
| central-epping-west-ruislip-direct | 23.64 to 24.78 | 51.58075,0.02120 | 572 m | snaresbrook |
| elizabeth-reading-abbey-wood | 97.1 to 98.08 | 51.50963,0.02661 | 488 m | custom-house |
| dlr-lewisham-stratford | 8.78 to 9.55 | 51.50929,-0.02660 | 384 m | westferry |
| piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4 | 1.13 to 1.79 | 51.45747,-0.42789 | 328 m | none |
| elizabeth-reading-abbey-wood | 103.87 to 104.35 | 51.49215,0.07056 | 240 m | woolwich |
| central-leytonstone-hainault | 15.96 to 16.39 | 51.59576,0.09076 | 216 m | fairlop |
| central-epping-west-ruislip-direct | 5.2 to 5.61 | 51.67177,0.10306 | 204 m | theydon-bois |
| central-epping-west-ruislip-direct | 81.83 to 82.19 | 51.56072,-0.41126 | 180 m | ruislip-gardens |
| suffragette-gospel-oak-barking-riverside | 13.82 to 14.13 | 51.58698,-0.04085 | 152 m | blackhorse-road |
| hammersmith-city-barking-hammersmith | 22.5 to 22.79 | 51.53022,-0.12340 | 144 m | kings-cross-st-pancras |
| dlr-tower-gateway-shadwell | 3.37 to 3.64 | 51.50851,-0.05863 | 136 m | none |
| central-hainault-woodford | 1.33 to 1.6 | 51.61342,0.09221 | 132 m | grange-hill |
| weaver-hackney-downs-chingford | 12.29 to 12.55 | 51.60817,-0.00006 | 128 m | highams-park |
| elizabeth-reading-abbey-wood | 25.52 to 25.77 | 51.51894,-0.72230 | 124 m | maidenhead |
| circle-hammersmith-edgware-road | 12.0 to 12.25 | 51.52584,-0.13579 | 124 m | euston-square |
| weaver-liverpool-street-cheshunt | 22.25 to 22.48 | 51.64885,-0.05212 | 112 m | southbury |
| dlr-lewisham-stratford | 9.69 to 9.87 | 51.50701,-0.02046 | 92 m | west-india-quay |
| piccadilly-uxbridge-cockfosters | 52.84 to 53.01 | 51.57071,-0.09620 | 88 m | manor-house |
| metropolitan-watford-moor-park | 2.91 to 3.09 | 51.64693,-0.44172 | 88 m | croxley |
| district-turnham-green-ealing-broadway | 6.45 to 6.63 | 51.51032,-0.28798 | 88 m | ealing-common |
| elizabeth-shenfield-whitechapel | 12.24 to 12.4 | 51.59281,0.23275 | 80 m | harold-wood |
| hammersmith-city-barking-hammersmith | 8.44 to 8.59 | 51.52800,0.00524 | 76 m | west-ham |
| hammersmith-city-barking-hammersmith | 3.54 to 3.69 | 51.53243,0.05503 | 76 m | none |
| hammersmith-city-barking-hammersmith | 2.74 to 2.89 | 51.53895,0.05125 | 72 m | east-ham |
| hammersmith-city-barking-hammersmith | 29.81 to 29.95 | 51.51910,-0.18837 | 68 m | royal-oak |
| dlr-bank-woolwich-arsenal | 5.46 to 5.58 | 51.51240,-0.03974 | 64 m | limehouse |
| district-upminster-richmond | 53.02 to 53.15 | 51.49201,-0.27535 | 64 m | gunnersbury |
| suffragette-gospel-oak-barking-riverside | 6.75 to 6.87 | 51.57709,-0.09859 | 60 m | harringay-green-lanes |
| mildmay-richmond-willesden-junction | 2.7 to 2.82 | 51.47721,-0.28586 | 60 m | kew-gardens |
| elizabeth-reading-abbey-wood | 47.03 to 47.15 | 51.50847,-0.50665 | 60 m | iver |
| dlr-canning-town-beckton | 4.34 to 4.46 | 51.50799,0.04553 | 60 m | royal-albert |

# Steps
Each flight as km (lat,lon). Pieces of one staircase count separately.
- bakerloo-elephant-and-castle-harrow-and-wealdstone (8): 3.07 (51.50573,-0.11800); 3.96 (51.50834,-0.12817); 5.55 (51.51517,-0.14179); 5.61 (51.51542,-0.14185); 9.79 (51.51798,-0.17554); 17.04 (51.53278,-0.24010); 18.61 (51.53624,-0.25717); 19.04 (51.53438,-0.26134)
- central-ealing-broadway-north-acton (1): 5.37 (51.52321,-0.26050)
- central-epping-west-ruislip-direct (25): 20.55 (51.59554,0.03268); 20.67 (51.59482,0.03191); 21.13 (51.59202,0.02758); 21.15 (51.59196,0.02755); 21.16 (51.59200,0.02741); 29.30 (51.55611,-0.00537); 37.73 (51.52815,-0.04008); 41.84 (51.51824,-0.08396); 44.93 (51.51826,-0.11108); 44.97 (51.51828,-0.11154); 47.93 (51.51546,-0.13923); 48.88 (51.51349,-0.14876); 48.98 (51.51349,-0.14879); 56.32 (51.50527,-0.21744); 56.36 (51.50497,-0.21753); 59.20 (51.51436,-0.23397); 59.45 (51.51565,-0.23563); 59.51 (51.51598,-0.23565); 59.53 (51.51601,-0.23577); 62.62 (51.52060,-0.26285); 64.35 (51.53438,-0.26134); 67.05 (51.52992,-0.29218); 67.13 (51.52994,-0.29281); 67.16 (51.52993,-0.29283); 72.78 (51.54266,-0.33892)
- central-hainault-woodford: none in the part checked
- central-leytonstone-hainault (4): 5.86 (51.57533,0.04375); 6.11 (51.57610,0.04594); 11.04 (51.57535,0.08816); 11.11 (51.57516,0.08912)
- circle-hammersmith-edgware-road (30): 1.67 (51.50568,-0.22647); 2.99 (51.50927,-0.21872); 3.00 (51.50930,-0.21856); 4.50 (51.51729,-0.21033); 6.53 (51.51910,-0.18837); 7.70 (51.51816,-0.17723); 7.73 (51.51837,-0.17695); 8.21 (51.51893,-0.17070); 9.65 (51.52258,-0.15695); 12.12 (51.52584,-0.13579); 12.47 (51.52736,-0.13449); 12.67 (51.52822,-0.13214); 13.48 (51.53201,-0.12584); 16.02 (51.52027,-0.10496); 16.02 (51.52034,-0.10495); 16.04 (51.52030,-0.10495); 16.04 (51.52037,-0.10498); 17.86 (51.51838,-0.08845); 17.86 (51.51844,-0.08841); 17.93 (51.51837,-0.08845); 17.94 (51.51844,-0.08842); 18.51 (51.51755,-0.08261); 19.70 (51.50989,-0.07657); 19.74 (51.50975,-0.07673); 19.76 (51.50961,-0.07677); 20.57 (51.51047,-0.08608); 20.62 (51.51076,-0.08653); 20.65 (51.51090,-0.08692); 21.61 (51.51096,-0.09850); 35.74 (51.51729,-0.17642)
- district-earls-court-kensington-olympia: none mapped
- district-edgware-road-wimbledon (11): 0.31 (51.51893,-0.17069); 4.44 (51.50912,-0.19661); 4.45 (51.50914,-0.19650); 4.46 (51.50903,-0.19640); 4.47 (51.50895,-0.19642); 4.48 (51.50893,-0.19653); 12.26 (51.46729,-0.20888); 12.27 (51.46719,-0.20891); 12.61 (51.46426,-0.21028); 16.82 (51.43530,-0.20275); 18.96 (51.42143,-0.20646)
- district-turnham-green-ealing-broadway (5): 1.95 (51.50075,-0.26825); 1.98 (51.50093,-0.26851); 3.92 (51.49741,-0.28195); 3.95 (51.49742,-0.28189); 4.00 (51.49727,-0.28223)
- district-upminster-richmond (17): 17.18 (51.53980,0.06700); 17.27 (51.53991,0.06607); 21.21 (51.53116,0.01795); 21.68 (51.52975,0.01284); 25.52 (51.52497,-0.01154); 34.38 (51.51046,-0.08606); 34.43 (51.51075,-0.08651); 34.46 (51.51089,-0.08691); 37.43 (51.50719,-0.12232); 37.44 (51.50729,-0.12221); 37.46 (51.50718,-0.12229); 37.49 (51.50719,-0.12213); 39.15 (51.50087,-0.13168); 49.21 (51.49138,-0.23520); 53.86 (51.48808,-0.28099); 53.89 (51.48793,-0.28106); 54.56 (51.48819,-0.28732)
- dlr-bank-woolwich-arsenal (21): 0.32 (51.51090,-0.08693); 0.36 (51.51076,-0.08644); 0.75 (51.50977,-0.08221); 2.88 (51.50763,-0.05955); 2.95 (51.50769,-0.05871); 3.92 (51.50921,-0.05477); 4.87 (51.50969,-0.04393); 4.87 (51.50970,-0.04382); 5.50 (51.51244,-0.03994); 5.54 (51.51244,-0.03999); 5.88 (51.51086,-0.03795); 6.40 (51.50878,-0.03308); 7.58 (51.50723,-0.02043); 9.13 (51.50921,-0.00627); 9.82 (51.50806,0.00044); 9.85 (51.50801,0.00070); 15.55 (51.50207,0.03206); 16.51 (51.50224,0.04502); 16.53 (51.50232,0.04516); 18.25 (51.50175,0.06292); 19.25 (51.49435,0.06286)
- dlr-canning-town-beckton (1): 2.24 (51.50749,0.02582)
- dlr-canning-town-stratford-international: none mapped
- dlr-lewisham-stratford (20): 0.78 (51.46910,-0.01659); 0.79 (51.46916,-0.01665); 0.82 (51.46903,-0.01674); 5.52 (51.49063,-0.01158); 5.53 (51.49074,-0.01157); 5.54 (51.49081,-0.01157); 6.00 (51.49321,-0.01430); 6.52 (51.49608,-0.01477); 6.57 (51.49604,-0.01443); 8.00 (51.50368,-0.01997); 8.74 (51.50753,-0.02291); 8.78 (51.50768,-0.02286); 9.17 (51.50929,-0.02660); 9.75 (51.50723,-0.02045); 9.81 (51.50723,-0.02043); 11.33 (51.51500,-0.01427); 11.35 (51.51510,-0.01398); 13.57 (51.52771,-0.02073); 16.39 (51.53528,-0.01354); 16.77 (51.53737,-0.01480)
- dlr-tower-gateway-shadwell (4): 0.24 (51.50896,-0.07410); 1.34 (51.50365,-0.06481); 1.35 (51.50365,-0.06472); 3.05 (51.50921,-0.05474)
- elizabeth-heathrow-terminal-5-hayes-and-harlington: none mapped
- elizabeth-heathrow-terminals-2-and-3-heathrow-terminal-4 (2): 2.80 (51.45807,-0.47088); 2.82 (51.45821,-0.47085)
- elizabeth-reading-abbey-wood (26): 62.04 (51.51119,-0.34358); 69.84 (51.51564,-0.25837); 72.84 (51.52597,-0.23464); 76.71 (51.52140,-0.18476); 77.16 (51.51967,-0.17955); 77.20 (51.51995,-0.17935); 77.56 (51.51818,-0.17719); 77.75 (51.51731,-0.17645); 80.55 (51.51349,-0.14875); 80.65 (51.51349,-0.14874); 86.55 (51.51807,-0.08916); 87.03 (51.51823,-0.08399); 91.46 (51.51084,-0.03795); 91.98 (51.50880,-0.03307); 97.38 (51.50835,0.02565); 97.80 (51.50835,0.02569); 98.09 (51.50791,0.02228); 98.19 (51.50790,0.02140); 100.32 (51.50207,0.03320); 100.33 (51.50201,0.03325); 100.34 (51.50195,0.03331); 103.18 (51.49435,0.06289); 104.54 (51.49514,0.07093); 105.01 (51.49596,0.07681); 108.85 (51.51118,0.11983); 110.90 (51.50079,0.12951)
- elizabeth-shenfield-whitechapel (5): 13.40 (51.58740,0.22351); 13.46 (51.58703,0.22362); 19.41 (51.57679,0.17745); 19.47 (51.57667,0.17683); 42.63 (51.54155,-0.02296)
- hammersmith-city-barking-hammersmith (30): 1.61 (51.53982,0.06699); 1.69 (51.53991,0.06609); 7.01 (51.53098,0.01832); 7.56 (51.52974,0.01283); 11.26 (51.52497,-0.01154); 11.29 (51.52483,-0.01187); 17.93 (51.51823,-0.08399); 18.38 (51.51840,-0.08844); 18.38 (51.51844,-0.08842); 18.50 (51.51805,-0.08908); 19.38 (51.52020,-0.09760); 19.40 (51.52027,-0.09762); 19.41 (51.52026,-0.09762); 20.05 (51.52027,-0.10496); 20.06 (51.52034,-0.10495); 20.07 (51.52037,-0.10498); 20.08 (51.52030,-0.10495); 26.87 (51.52253,-0.15677); 26.89 (51.52275,-0.15681); 26.93 (51.52255,-0.15678); 28.12 (51.51893,-0.17065); 28.60 (51.51837,-0.17696); 28.63 (51.51818,-0.17719); 29.87 (51.51910,-0.18837); 31.55 (51.52099,-0.20106); 32.56 (51.51729,-0.21034); 34.06 (51.50931,-0.21853); 34.07 (51.50928,-0.21869); 35.35 (51.50568,-0.22647); 35.80 (51.50201,-0.22671)
- jubilee-stanmore-stratford (28): 12.51 (51.55220,-0.23897); 13.02 (51.55567,-0.23907); 13.08 (51.55592,-0.23939); 17.72 (51.54708,-0.18878); 17.77 (51.54666,-0.18871); 19.06 (51.54361,-0.17551); 26.81 (51.50097,-0.11992); 26.82 (51.50104,-0.11991); 30.21 (51.50583,-0.08900); 35.13 (51.49996,-0.04917); 37.95 (51.50690,-0.07428); 40.00 (51.50829,-0.05462); 41.02 (51.50969,-0.04395); 41.03 (51.50970,-0.04383); 41.89 (51.50879,-0.03308); 43.09 (51.50409,-0.02173); 43.22 (51.50362,-0.02044); 43.23 (51.50361,-0.02038); 43.26 (51.50368,-0.01999); 43.41 (51.50253,-0.02019); 44.85 (51.49323,-0.01431); 50.45 (51.50102,0.00572); 54.59 (51.49472,0.05156); 54.59 (51.49472,0.05162); 55.46 (51.49428,0.06287); 57.71 (51.50230,0.04520); 57.73 (51.50224,0.04501); 61.92 (51.51358,0.01135)
- liberty-romford-upminster: none mapped
- lioness-euston-watford-junction (9): 0.20 (51.52735,-0.13451); 1.01 (51.52752,-0.14362); 1.03 (51.52751,-0.14385); 5.04 (51.53973,-0.18164); 5.79 (51.53762,-0.19018); 10.24 (51.53278,-0.24011); 18.51 (51.56295,-0.30343); 23.57 (51.59195,-0.33483); 23.66 (51.59240,-0.33434)
- metropolitan-chalfont-and-latimer-amersham: none in the part checked
- metropolitan-chesham-aldgate (16): 27.30 (51.59269,-0.38050); 27.31 (51.59264,-0.38041); 27.33 (51.59255,-0.38053); 27.33 (51.59259,-0.38063); 27.38 (51.59240,-0.38019); 27.39 (51.59236,-0.38009); 31.04 (51.57963,-0.34163); 31.56 (51.57911,-0.33719); 46.47 (51.54710,-0.18878); 46.51 (51.54667,-0.18871); 48.53 (51.54338,-0.16658); 48.56 (51.54332,-0.16627); 57.09 (51.52612,-0.10710); 58.59 (51.52021,-0.09760); 59.45 (51.51806,-0.08912); 59.92 (51.51824,-0.08397)
- metropolitan-uxbridge-harrow-on-the-hill (11): 0.02 (51.54642,-0.47845); 2.00 (51.55194,-0.45607); 2.02 (51.55176,-0.45602); 5.70 (51.56169,-0.44080); 8.72 (51.57135,-0.42220); 13.80 (51.57410,-0.36449); 16.15 (51.57526,-0.34207); 16.69 (51.57417,-0.33684); 16.69 (51.57421,-0.33693); 16.77 (51.57444,-0.33595); 17.02 (51.57623,-0.33494)
- metropolitan-watford-moor-park: none in the part checked
- mildmay-richmond-willesden-junction (11): 5.35 (51.48613,-0.28759); 5.59 (51.48809,-0.28761); 6.37 (51.48794,-0.28106); 6.40 (51.48808,-0.28099); 8.25 (51.49924,-0.27043); 8.27 (51.49922,-0.27053); 8.29 (51.49932,-0.27063); 11.36 (51.51509,-0.24951); 13.36 (51.52597,-0.23465); 14.22 (51.52770,-0.24554); 15.04 (51.53163,-0.24340)
- mildmay-stratford-clapham-junction (13): 4.98 (51.54722,-0.05057); 5.43 (51.54718,-0.05634); 11.07 (51.54180,-0.11767); 12.09 (51.53627,-0.12585); 20.49 (51.54741,-0.19091); 24.83 (51.53277,-0.24016); 26.98 (51.52597,-0.23467); 31.25 (51.50524,-0.21742); 33.70 (51.49780,-0.20965); 33.71 (51.49783,-0.20977); 33.74 (51.49767,-0.20999); 41.96 (51.46526,-0.17087); 42.09 (51.46437,-0.16995)
- northern-battersea-power-station-edgware (6): 7.34 (51.50574,-0.11802); 11.63 (51.52734,-0.13453); 11.91 (51.52824,-0.13211); 28.21 (51.59327,-0.23380); 28.26 (51.59323,-0.23433); 32.20 (51.60829,-0.27119)
- northern-mill-hill-east-finchley-central (2): 0.01 (51.60836,-0.20989); 4.48 (51.59704,-0.19391)
- northern-morden-high-barnet (12): 21.66 (51.50627,-0.08758); 25.64 (51.53401,-0.09412); 27.58 (51.53500,-0.11501); 28.25 (51.53515,-0.12430); 28.25 (51.53517,-0.12441); 30.09 (51.52735,-0.13450); 30.91 (51.52751,-0.14367); 30.92 (51.52751,-0.14384); 40.01 (51.57739,-0.14578); 40.05 (51.57771,-0.14571); 48.14 (51.61813,-0.18526); 48.16 (51.61817,-0.18554)
- piccadilly-acton-town-heathrow-terminal-5 (2): 9.85 (51.48105,-0.35255); 9.88 (51.48081,-0.35234)
- piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4: none mapped
- piccadilly-uxbridge-cockfosters (18): 11.53 (51.57410,-0.36446); 17.63 (51.54214,-0.32526); 19.79 (51.53915,-0.29995); 21.25 (51.53359,-0.29083); 21.26 (51.53354,-0.29088); 21.31 (51.53317,-0.29040); 22.28 (51.52694,-0.28385); 23.71 (51.51720,-0.28986); 23.71 (51.51723,-0.28986); 23.72 (51.51713,-0.28985); 27.10 (51.50317,-0.28006); 31.45 (51.49014,-0.24067); 46.32 (51.53518,-0.12447); 46.33 (51.53515,-0.12430); 50.53 (51.55672,-0.10634); 50.56 (51.55686,-0.10622); 61.69 (51.61916,-0.13048); 67.97 (51.65157,-0.15020)
- suffragette-gospel-oak-barking-riverside (11): 0.00 (51.55520,-0.15118); 5.66 (51.56994,-0.10424); 5.71 (51.56994,-0.10424); 11.35 (51.57312,-0.05898); 11.39 (51.57317,-0.05841); 19.11 (51.56399,0.00425); 19.18 (51.56377,0.00506); 25.68 (51.54102,0.05677); 25.75 (51.54068,0.05734); 26.50 (51.53991,0.06603); 26.58 (51.53982,0.06699)
- victoria-brixton-walthamstow-central (15): 3.72 (51.48621,-0.12447); 4.54 (51.48909,-0.13348); 4.56 (51.48924,-0.13355); 4.57 (51.48921,-0.13371); 5.66 (51.49571,-0.14326); 5.79 (51.49641,-0.14387); 5.80 (51.49648,-0.14386); 12.27 (51.53201,-0.12583); 13.06 (51.53562,-0.12247); 13.59 (51.53500,-0.11503); 24.11 (51.58419,-0.05640); 24.66 (51.58789,-0.05967); 24.67 (51.58786,-0.05970); 26.02 (51.58697,-0.04132); 26.03 (51.58698,-0.04121)
- waterloo-city-waterloo-bank (4): 0.40 (51.50574,-0.11803); 3.75 (51.50435,-0.07631); 4.08 (51.50677,-0.07463); 4.09 (51.50677,-0.07459)
- weaver-edmonton-green-enfield-town: none mapped
- weaver-hackney-downs-chingford (3): 6.98 (51.58160,-0.02357); 10.36 (51.59630,0.00770); 10.45 (51.59695,0.00842)
- weaver-liverpool-street-cheshunt (4): 11.70 (51.58321,-0.07247); 11.74 (51.58356,-0.07240); 18.31 (51.62482,-0.06116); 27.66 (51.67363,-0.05350)
- windrush-highbury-and-islington-west-croydon (19): 4.62 (51.53613,-0.07215); 6.24 (51.52624,-0.07483); 6.30 (51.52586,-0.07501); 8.13 (51.51925,-0.06137); 9.07 (51.51432,-0.05654); 9.48 (51.51138,-0.05699); 11.95 (51.50690,-0.07428); 12.35 (51.50433,-0.07626); 14.93 (51.49996,-0.04917); 17.29 (51.49014,-0.03735); 24.14 (51.45005,-0.04948); 24.23 (51.45000,-0.05075); 24.25 (51.45009,-0.05107); 24.28 (51.45020,-0.05161); 24.41 (51.45085,-0.05135); 27.29 (51.43909,-0.05357); 27.30 (51.43908,-0.05346); 27.33 (51.43904,-0.05300); 38.82 (51.38280,-0.09810)
- windrush-surrey-quays-clapham-junction (4): 7.06 (51.46675,-0.09223); 12.07 (51.46961,-0.14074); 12.08 (51.46952,-0.14063); 12.10 (51.46941,-0.14049)
- windrush-surrey-quays-new-cross: none mapped
- windrush-sydenham-crystal-palace (1): 3.37 (51.42174,-0.07476)
