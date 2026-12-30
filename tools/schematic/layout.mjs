// Our own diagram, placed by hand on a grid (y down). A path is a list of tokens:
//   id          a station: at its fixed spot in FIXED if it has one, otherwise spaced evenly along the path
//   id#tag      the second (or third) stop of a capsule interchange
//   x,y         a corner
//   ~n          slot from here on: sideways shift in track widths, right of travel positive
//   [name] [-name]   a shared stretch, forwards or backwards
// A station the line does not serve is only passed (the line runs beside another there).
const F = `
paddington 54,40 paddington#e 54,44.5 edgware-road 59,40 baker-street 68,40 baker-street#b 68,42.5 great-portland-street 71.6,40 euston-square 76.4,40
kings-cross-st-pancras 89,40 kings-cross-st-pancras#t 89,35 farringdon 97,40 farringdon#e 97,38 barbican 99.7,40 moorgate 102,40 liverpool-street 111,47 liverpool-street#e 112.5,45.5
aldgate 114,53.5 tower-hill 111.5,61 monument 105,61 cannon-street 100.5,61 mansion-house 96,61 blackfriars 92,63 temple 88.5,66.5 embankment 83,68 westminster 78,68
st-jamess-park 72.4,68 victoria 68,68 sloane-square 62.5,68 south-kensington 57,68 gloucester-road 52.7,68 high-street-kensington 47,57 notting-hill-gate 47,50 bayswater 48,46
royal-oak 50.6,40 westbourne-park 45.8,40 ladbroke-grove 42.2,40 latimer-road 38.4,40 wood-lane 29,46.5 shepherds-bush-market 29,54 goldhawk-road 29,60 hammersmith 29,68
aldgate-east 120,52 whitechapel 126,52 whitechapel#e 126,50 stepney-green 135,50 mile-end 141,47 bow-road 150.5,47 bromley-by-bow 154.5,50.5 west-ham 158,53
plaistow 163,53 upton-park 167.5,53 east-ham 172.5,53 barking 180,53
wimbledon 33,101 earls-court 41,68 west-kensington 35,68 barons-court 32,68 ravenscourt-park 26,68 stamford-brook 23,68 turnham-green 20,68 chiswick-park 15.6,68 acton-town 11.5,68
ealing-common 9,61 ealing-broadway 4,50 ealing-broadway#e 4,47 gunnersbury 15,73 kew-gardens 12,81 richmond 12,85 kensington-olympia 37,60 west-brompton 37,74
west-acton 9.8,50 north-acton 15,50 east-acton 22,50 white-city 25.7,50 shepherds-bush 37,50 holland-park 42,50 queensway 51,50 lancaster-gate 56,50 marble-arch 61,50
bond-street 68,50 oxford-circus 75,50 tottenham-court-road 83,50 holborn 89,50 chancery-lane 93.5,50 st-pauls 98,52 bank 102,55
bethnal-green 124,41 stratford 158,35 leyton 162,31 leytonstone 166,27 snaresbrook 167,21.5 south-woodford 167,17 woodford 167,12 epping 167,-8
wanstead 170.5,27 redbridge 175,27 gants-hill 179.5,27 newbury-park 185,22 hainault 185,13 grange-hill 178,9 roding-valley 170.6,9 west-ruislip -11,24 hanger-lane 5.5,40.5
harrow-and-wealdstone 26,7 kenton 26,11 south-kenton 26,17.5 stonebridge-park 26,28 harlesden 26,31 willesden-junction 34,35 kensal-green 38.2,35 queens-park 42.2,35 kilburn-park 46.2,35 maida-vale 50.5,36.5
regents-park 72,42.5 edgware-road-bakerloo 59.2,42.5 marylebone 64.3,42.5 warwick-avenue 52.4,38.4 piccadilly-circus 76.5,57 charing-cross 83,64.5 waterloo 83,76 waterloo#j 87.5,76 lambeth-north 86.5,81.5 elephant-and-castle 95,85
watford-junction 26,-12 euston 79,35 euston#b 83,35 kilburn-high-road 51,31 south-hampstead 58.5,31
harrow-on-the-hill 22,14 rayners-lane 4,14 uxbridge -20,14 northwick-park 31,14 preston-road 37,14 wembley-park 45.5,14 finchley-road 64.5,29.5 moor-park 10.5,2.5 watford 10.5,-6
chalfont-and-latimer 1,-7 amersham -6,-7 chesham -4,-12 willesden-green 57,22 west-hampstead 61,26 swiss-cottage 68,34 st-johns-wood 68,37 stanmore 42.5,1 green-park 68,57
southwark 94,76 london-bridge 102,76 bermondsey 113,76 canada-water 126,76 canary-wharf 138,69.5 north-greenwich 149.5,69.5 canning-town 158,62
south-acton 18,60 acton-central 18,55 kensal-rise 40,26 gospel-oak 73,26 finchley-road-and-frognal 65.3,26 hampstead-heath 69.2,26 kentish-town-west 76.2,26 camden-road 86,26
caledonian-road-and-barnsbury 92.5,26 highbury-and-islington 98,26 canonbury 103,26 dalston-kingsland 108.3,26 hackney-central 118,26 homerton 126,26 hackney-wick 137,26 clapham-junction 46,95 imperial-wharf 37,80
camden-town 79,23 mornington-crescent 79,30.5 warren-street 79,44 goodge-street 81,47 leicester-square 83,56 kennington 83,88 nine-elms 77,88 battersea-power-station 70,88
oval 80.5,90.5 stockwell 78,93 clapham-north 75,96 morden 59,112 angel 94.5,35 old-street 99,35 borough 99,81 kentish-town 79,20 tufnell-park 79,17 archway 79,11 finchley-central 79,2
mill-hill-east 75,-3 high-barnet 79,-10 hampstead 69,13 edgware 62,-6 chalk-farm 76.6,20.6 belsize-park 71.7,15.7
finsbury-park 98,16 manor-house 98,13 turnpike-lane 98,8 cockfosters 98,-10 caledonian-road 90.5,23.5 russell-square 89,46 covent-garden 86,53 hyde-park-corner 64.3,60.7 knightsbridge 60.7,64.3
north-ealing 9,45.5 park-royal 9,41 south-harrow 9,21 south-ealing 7.5,68 northfields 3.5,68 hounslow-west -11,78 hatton-cross -15.5,78 heathrow-terminals-2-and-3 -21,78 heathrow-terminal-4 -21,84 heathrow-terminal-5 -28,78
walthamstow-central 126.5,8 blackhorse-road 118,8 blackhorse-road#s 118,10.5 tottenham-hale 113,8 seven-sisters 108,8 pimlico 68,73 vauxhall 68,82 brixton 82,100
upper-holloway 84,10.5 crouch-hill 89,10.5 harringay-green-lanes 94,10.5 south-tottenham 112.5,10.5 walthamstow-queens-road 129.5,10.5 leyton-midland-road 153,19 leytonstone-high-road 163.5,29.5 barking-riverside 180,59
wanstead-park 173,39 woodgrange-park 177,43
hackney-downs 112.5,23 stamford-hill 108,13 edmonton-green 108,-8 enfield-town 104,-14 cheshunt 108,-19 chingford 129,-3 london-fields 112.5,30 bethnal-green-overground 112.5,42 cambridge-heath 112.5,37.5
surrey-quays 126,81 dalston-junction 107,29 haggerston 109.8,31.8 hoxton 114.6,36.6 shoreditch-high-street 121.8,43.8 shadwell 126,62 wapping 126,66 rotherhithe 126,72 new-cross 129,88.5 new-cross-gate 126,88
sydenham 126,100 crystal-palace 119.5,105 west-croydon 126,112 queens-road-peckham 113,95 clapham-high-street 71,95
tower-gateway 118,62 limehouse 130.3,62 westferry 135,62 poplar 141,62 west-india-quay 138,66 heron-quays 138,72.5 island-gardens 138,85 cutty-sark 138,90 lewisham 138,102 blackwall 146.5,62 east-india 152,62
bow-church 148,42 pudding-mill-lane 150,37 all-saints 145,59 langdon-park 148,55 devons-road 148,51 stratford-high-street 158,40 star-lane 158,57.5 stratford-international 158,30.5
custom-house 171,62 custom-house#e 171,64.5 beckton 196,62 west-silvertown 170,68 pontoon-dock 174.2,68 london-city-airport 181,68 king-george-v 186,68 woolwich-arsenal 190,75
reading -26,20 west-drayton -18,47 hayes-and-harlington -12.5,47 acton-main-line 23,44.5 maryland 162,35 forest-gate 172.5,35 ilford 181.5,35 romford 193,22 shenfield 193,6 woolwich 182.5,74 abbey-wood 195,77 upminster 197,29
`.trim().split(/\s+/)
export const FIXED = Object.fromEntries(F.filter((_, i) => i % 2 === 0).map((id, i) => [id, F[i * 2 + 1].split(',').map(Number)]))

export const SHARED = {
  hammersmith: 'hammersmith goldhawk-road shepherds-bush-market wood-lane 29,40 latimer-road ladbroke-grove westbourne-park royal-oak paddington',
  north: 'baker-street great-portland-street euston-square kings-cross-st-pancras farringdon barbican moorgate 104,40 liverpool-street',
  aldgate: 'liverpool-street 114,50 aldgate',
  west: 'paddington bayswater 47,47 notting-hill-gate high-street-kensington',
  south: 'south-kensington sloane-square victoria st-jamess-park westminster embankment 87,68 temple blackfriars 94,61 mansion-house cannon-street monument tower-hill',
  east: 'aldgate-east whitechapel 133,52 stepney-green 138,47 mile-end bow-road 151,47 bromley-by-bow 157,53 west-ham plaistow upton-park east-ham barking',
  kensington: 'south-kensington gloucester-road earls-court west-kensington barons-court hammersmith ravenscourt-park stamford-brook turnham-green',
  acton: 'turnham-green chiswick-park acton-town',
  ealing: 'acton-town 11,68 9,66 ealing-common',
  uxbridge: 'rayners-lane eastcote ruislip-manor ruislip ickenham hillingdon uxbridge',
  wembley: 'wembley-park 49,14 neasden dollis-hill willesden-green kilburn west-hampstead finchley-road 68,33 swiss-cottage st-johns-wood baker-street',
  wealdstone: 'harrow-and-wealdstone kenton south-kenton north-wembley wembley-central stonebridge-park harlesden 26,32 29,35 willesden-junction kensal-green queens-park',
  richmond: '18,70 gunnersbury 12,76 kew-gardens richmond',
}
export const LINES = {
  bakerloo: ['~.5 [wealdstone] ~0 kilburn-park 49,35 maida-vale warwick-avenue paddington 56.5,42.5 edgware-road-bakerloo marylebone baker-street#b regents-park 72.5,42.5 75,45 oxford-circus 75,55.5 piccadilly-circus 83,63.5 ~.5 charing-cross embankment waterloo ~0 83,78 lambeth-north 90,85 elephant-and-castle'],
  central: ['west-ruislip ruislip-gardens south-ruislip northolt greenford perivale hanger-lane north-acton east-acton white-city shepherds-bush holland-park notting-hill-gate queensway lancaster-gate marble-arch bond-street oxford-circus tottenham-court-road holborn chancery-lane 96,50 st-pauls 101,55 bank 103,55 liverpool-street 117,41 bethnal-green 129,41 135,47 ~-1 138,47 mile-end ~0 146,47 stratford leyton leytonstone 167,26 snaresbrook south-woodford woodford buckhurst-hill loughton debden theydon-bois epping',
    'ealing-broadway west-acton north-acton', 'leytonstone wanstead redbridge gants-hill 183,27 185,25 newbury-park barkingside fairlop hainault 185,12 182,9 grange-hill chigwell roding-valley 170,9 woodford'],
  circle: ['~.5 [hammersmith] ~1 edgware-road', '~-.5 [west] ~0 47,63 52,68 ~1 gloucester-road ~-.5 [south] ~0 114,58.5 aldgate ~-.5 [-aldgate] ~-1 [-north] ~-.5 edgware-road'],
  district: ['~0 edgware-road paddington ~.5 [west] ~0 47,62 earls-court', 'kensington-olympia 41,64 earls-court 41,70 west-brompton 33,78 fulham-broadway parsons-green putney-bridge 33,87 east-putney southfields wimbledon-park wimbledon',
    'ealing-broadway 4,52 9,57 ealing-common ~.5 [-ealing] ~.5 [-acton] ~.5 [-kensington] ~.5 [south] ~0 114,61 117,58 117,55 aldgate-east ~.5 [east] ~0 182,53 upney becontree dagenham-heathway dagenham-east elm-park 197,38 hornchurch upminster-bridge upminster', 'turnham-green ~-.5 [richmond]'],
  dlr: ['bank 105,58 122,58 shadwell limehouse westferry poplar', 'tower-gateway shadwell', 'westferry 136,62 138,64 west-india-quay canary-wharf heron-quays south-quay crossharbour mudchute island-gardens cutty-sark greenwich deptford-bridge elverson-road lewisham', 'poplar 140,62 138,64 west-india-quay',
    'poplar blackwall east-india canning-town royal-victoria custom-house prince-regent royal-albert beckton-park cyprus gallions-reach beckton', 'canning-town 160,62 166,68 west-silvertown pontoon-dock london-city-airport king-george-v 187,68 190,71 woolwich-arsenal',
    '~.5 canning-town star-lane west-ham abbey-road stratford-high-street stratford', 'poplar 142,62 all-saints 148,56 langdon-park devons-road bow-church 148,39 pudding-mill-lane ~.5 152,35 stratford', 'stratford stratford-international'],
  elizabeth: ['reading twyford maidenhead taplow burnham slough langley iver -26,43 -22,47 west-drayton hayes-and-harlington southall hanwell west-ealing ealing-broadway#e 15,47 17.5,44.5 acton-main-line paddington#e 56,44.5 57.7,46.2 64.2,46.2 bond-street 69.5,51.5 oxford-circus# 79.5,51.5 81.5,51.5 tottenham-court-road 95,38 farringdon#e 105,38 liverpool-street#e 117,50 whitechapel#e 128,50 143,35 ~-.5 152,35 stratford ~0 maryland forest-gate manor-park ilford seven-kings goodmayes chadwell-heath 193,23.5 romford gidea-park harold-wood brentwood shenfield',
    'whitechapel#e 128,50 133,55 133,66 136.5,69.5 ~-.5 canary-wharf ~0 141,69.5 146,64.5 custom-house#e 173,64.5 woolwich 185.5,77 abbey-wood', '~.5 heathrow-terminal-5 heathrow-terminals-2-and-3 ~0 -21,55.5 hayes-and-harlington', '~.5 heathrow-terminals-2-and-3 heathrow-terminal-4'],
  'hammersmith-city': ['~-.5 [hammersmith] ~-1 edgware-road ~-.5 baker-street ~-1 [north] ~0 116,52 ~-.5 aldgate-east [east]'],
  jubilee: ['stanmore canons-park queensbury kingsbury 42.5,11 ~-.5 [wembley] ~0 bond-street green-park 68,58 westminster 86,76 waterloo#j southwark london-bridge bermondsey canada-water 128,76 134.5,69.5 ~.5 canary-wharf 141,69.5 ~0 north-greenwich 155.5,69.5 158,67 ~-.5 canning-town star-lane west-ham abbey-road stratford-high-street stratford'],
  liberty: ['romford 197,26 emerson-park upminster'],
  lioness: ['watford-junction watford-high-street bushey carpenders-park hatch-end headstone-lane ~-.5 [wealdstone] ~0 43,35 47,31 kilburn-high-road south-hampstead 75,31 euston'],
  metropolitan: ['chesham chalfont-and-latimer chorleywood rickmansworth moor-park northwood northwood-hills pinner north-harrow harrow-on-the-hill northwick-park preston-road ~.5 [wembley] ~0 [north] ~.5 [aldgate]', 'amersham chalfont-and-latimer', 'watford croxley moor-park', 'harrow-on-the-hill west-harrow ~.5 [uxbridge]'],
  mildmay: ['clapham-junction 37,86 imperial-wharf west-brompton kensington-olympia shepherds-bush 37,44 34,41 willesden-junction 34,32 kensal-rise brondesbury-park brondesbury west-hampstead finchley-road-and-frognal hampstead-heath gospel-oak kentish-town-west camden-road caledonian-road-and-barnsbury ~-.5 highbury-and-islington canonbury ~0 dalston-kingsland hackney-central homerton hackney-wick 149,26 stratford', '~-.5 [-richmond] ~0 south-acton acton-central 18,41 21,38 31,38 willesden-junction'],
  northern: ['high-barnet totteridge-and-whetstone woodside-park west-finchley finchley-central east-finchley highgate archway tufnell-park kentish-town camden-town 83,27 euston#b ~-.5 kings-cross-st-pancras#t ~0 angel old-street 100,35 102,37 moorgate bank london-bridge 102,78 borough elephant-and-castle 92,88 kennington oval stockwell clapham-north clapham-common clapham-south balham tooting-bec tooting-broadway colliers-wood south-wimbledon morden',
    'edgware burnt-oak colindale hendon-central 62,6 brent-cross golders-green hampstead belsize-park chalk-farm camden-town mornington-crescent euston ~.5 79,38.5 ~.5 warren-street ~0 79,45 goodge-street 83,49 tottenham-court-road leicester-square ~-.5 charing-cross embankment waterloo ~0 kennington nine-elms battersea-power-station', 'mill-hill-east 79,1 finchley-central'],
  piccadilly: ['cockfosters oakwood southgate arnos-grove bounds-green wood-green turnpike-lane manor-house finsbury-park arsenal holloway-road caledonian-road 89,25 kings-cross-st-pancras#t kings-cross-st-pancras russell-square holborn covent-garden leicester-square 82,57 piccadilly-circus green-park hyde-park-corner knightsbridge south-kensington ~0 gloucester-road ~.5 earls-court west-kensington barons-court hammersmith ravenscourt-park stamford-brook [acton] ~0 south-ealing northfields 1,68 boston-manor osterley hounslow-east hounslow-central -9,78 hounslow-west hatton-cross heathrow-terminals-2-and-3 ~-.5 heathrow-terminal-5',
    'acton-town ~.5 [ealing] ~0 north-ealing park-royal alperton sudbury-town sudbury-hill south-harrow 9,19 ~-.5 [uxbridge]', '~-.5 heathrow-terminals-2-and-3 heathrow-terminal-4'],
  suffragette: ['gospel-oak 73,20 82.5,10.5 upper-holloway crouch-hill harringay-green-lanes south-tottenham blackhorse-road#s walthamstow-queens-road 144.5,10.5 leyton-midland-road leytonstone-high-road wanstead-park woodgrange-park 180,46 barking barking-riverside'],
  victoria: ['brixton 82,97 stockwell 68,83 vauxhall pimlico victoria green-park oxford-circus 79,46 ~.5 warren-street 79,39 82,36 euston#b kings-cross-st-pancras#t ~0 91,35 98,28 highbury-and-islington finsbury-park 106,8 seven-sisters tottenham-hale blackhorse-road walthamstow-central'],
  'waterloo-city': ['waterloo#j 87.5,64 94,57.5 99.5,57.5 bank'],
  weaver: ['liverpool-street#e bethnal-green-overground cambridge-heath london-fields hackney-downs 112.5,21.5 rectory-road stoke-newington 108,17 stamford-hill seven-sisters bruce-grove white-hart-lane silver-street edmonton-green southbury turkey-street theobalds-grove cheshunt', 'enfield-town 104,-11 bush-hill-park 107,-8 edmonton-green', 'hackney-downs 112.5,22 clapton st-james-street walthamstow-central 129,5.5 wood-street highams-park chingford'],
  windrush: ['~.5 highbury-and-islington canonbury ~0 104,26 dalston-junction haggerston hoxton shoreditch-high-street 126,48 whitechapel#e whitechapel shadwell wapping rotherhithe canada-water surrey-quays new-cross-gate brockley honor-oak-park forest-hill sydenham penge-west anerley norwood-junction west-croydon', 'surrey-quays 126,83 129,86 new-cross', 'crystal-palace 121,105 sydenham', 'surrey-quays 126,82 queens-road-peckham peckham-rye denmark-hill clapham-high-street wandsworth-road clapham-junction'],
}
/** Label sides chosen by eye where the automatic choice is poor. */
export const SIDES = Object.fromEntries(`
royal-oak s westbourne-park s ladbroke-grove n latimer-road s kensal-green n queens-park n kilburn-park s maida-vale ne warwick-avenue e willesden-junction nw paddington s1 edgware-road n edgware-road-bakerloo s marylebone s baker-street nw regents-park se
great-portland-street n euston-square n euston ne1 farringdon n1 barbican s finchley-road e finchley-road-and-frognal n west-hampstead sw hampstead-heath s gospel-oak se kentish-town-west n camden-road s kilburn-high-road n south-hampstead n
south-kensington s sloane-square s victoria nw st-jamess-park n westminster sw embankment se gloucester-road sw ravenscourt-park n stamford-brook s turnham-green n hammersmith s barons-court n west-kensington s chiswick-park s acton-town n south-ealing s northfields n
east-acton n white-city s north-acton s west-acton s queensway n lancaster-gate s marble-arch n bond-street sw holborn ne chancery-lane s holland-park s
highbury-and-islington se canonbury n dalston-kingsland n dalston-junction sw caledonian-road w stratford se maryland n blackhorse-road n tottenham-hale n seven-sisters nw south-tottenham s stamford-hill w
`.trim().split(/\s+/).reduce((a, x, i, all) => i % 2 ? [...a, [all[i - 1], x]] : a, []))
// The Thames: matching reaches, ends pinned at landmarks. Real one from known bridge and bend positions (our own rough trace, lon,lat).
export const RIVER = {
  d: [
    [[-34, 106], [-8, 106], [12, 86], [9, 83], [9, 78], [12, 75]].slice(0, 0).concat([[-30, 98], [-2, 98], [5, 91], [5, 82], [8, 79]]), [[8, 79], [20, 79]],
    [[20, 79], [29, 88], [33, 88]], [[33, 88], [37, 84], [55, 84], [61, 78], [68, 78]], [[68, 78], [74, 78], [79.5, 72.5], [83, 72.5]],
    [[83, 72.5], [115, 72.5], [118.5, 69], [126, 69]], [[126, 69], [130, 69], [134, 73], [134, 84], [137.5, 87.5], [138, 87.5]],
    [[138, 87.5], [141, 87.5], [144.5, 84], [144.5, 69.5], [147, 67], [152, 67], [154, 69], [154, 70], [156, 72], [175, 72]], [[175, 72], [206, 72]],
  ],
  g: [
    [[-.985, 51.463], [-.955, 51.462], [-.913, 51.475], [-.9, 51.537], [-.84, 51.56], [-.77, 51.567], [-.705, 51.563], [-.702, 51.524], [-.695, 51.507], [-.61, 51.486], [-.577, 51.483], [-.565, 51.46], [-.56, 51.443], [-.515, 51.432], [-.487, 51.41], [-.486, 51.389], [-.455, 51.383], [-.417, 51.39], [-.41, 51.404], [-.37, 51.412], [-.342, 51.404], [-.33, 51.395], [-.308, 51.411], [-.32, 51.431], [-.325, 51.445], [-.312, 51.449], [-.307, 51.457], [-.322, 51.469], [-.312, 51.479], [-.302, 51.483], [-.287, 51.487]],
    [[-.287, 51.487], [-.279, 51.486], [-.27, 51.473], [-.253, 51.472], [-.246, 51.486]], [[-.246, 51.486], [-.23, 51.488], [-.226, 51.48], [-.226, 51.473], [-.21, 51.466]],
    [[-.21, 51.466], [-.193, 51.461], [-.181, 51.47], [-.172, 51.481], [-.15, 51.485], [-.137, 51.485], [-.129, 51.487]], [[-.129, 51.487], [-.1235, 51.494], [-.122, 51.501], [-.1185, 51.506]],
    [[-.1185, 51.506], [-.1165, 51.5085], [-.1045, 51.5095], [-.094, 51.509], [-.0877, 51.508], [-.0754, 51.5055], [-.06, 51.5025], [-.054, 51.5026]], [[-.054, 51.5026], [-.044, 51.5065], [-.035, 51.5075], [-.028, 51.504], [-.028, 51.498], [-.031, 51.491], [-.024, 51.4865], [-.0105, 51.4848]],
    [[-.0105, 51.4848], [0, 51.487], [.0015, 51.494], [-.001, 51.502], [.002, 51.5078], [.008, 51.507], [.0115, 51.5], [.022, 51.494], [.037, 51.4945]], [[.037, 51.4945], [.05, 51.4955], [.068, 51.4955], [.085, 51.503], [.09, 51.508], [.1, 51.511], [.125, 51.513], [.155, 51.511], [.18, 51.4945], [.19, 51.484], [.215, 51.483], [.245, 51.468], [.26, 51.463], [.3, 51.455]],
  ],
}
