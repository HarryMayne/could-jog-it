// Our own diagram, placed by hand on a grid (y down). A path is a list of tokens:
//   id          a station: at its fixed spot in FIXED if it has one, otherwise spaced evenly along the path
//   id#tag      the second (or third) stop of a capsule interchange
//   x,y         a corner
//   ~n          slot from here on: sideways shift in track widths, right of travel positive
//   [name] [-name]   a shared stretch, forwards or backwards
// A station the line does not serve is only passed (the line runs beside another there).
const F = `
paddington#e 41,39.6 paddington 41,36 paddington#d 41,36.777 paddington#b 41,33 edgware-road 51,36 edgware-road#d 51,36.777 baker-street 62,36 baker-street#b 62,39 great-portland-street 69.5,36 euston-square 77.5,36
kings-cross-st-pancras 95.3,36 kings-cross-st-pancras#t 95.3,32.8 farringdon 104.5,43.8 barbican 108.3,47.6 moorgate 113,51 liverpool-street 120,51 liverpool-street#e 122.4,48.6
aldgate 129,56 tower-hill 123,63 monument 118,63 cannon-street 105.4,65.6 mansion-house 102,69 blackfriars 98.6,72.4 temple 92.8,75 embankment 83,75 westminster 77,75 westminster#j 77,72
st-jamess-park 71,75 victoria 65,75 sloane-square 57.5,75 south-kensington 50,75 gloucester-road 45,75 high-street-kensington 38,66 notting-hill-gate 38,58 bayswater 38,47
royal-oak 32.4,42.2 westbourne-park 29.8,44.8 ladbroke-grove 27.2,47.4 latimer-road 20.6,54 wood-lane 18,61 shepherds-bush-market 18,64.5 goldhawk-road 18,67.5 hammersmith 18,75
aldgate-east 136,51 whitechapel 142,51 whitechapel#e 142,48.6 stepney-green 151,51 mile-end 160,51 mile-end#m 160,50.223 mile-end#c 160,49.446 bow-road 168,51 bromley-by-bow 178.3,51 west-ham 184,51 west-ham#v 184,50.6115
plaistow 189.5,51 upton-park 195,51 east-ham 200.5,51 barking 206,51 upminster 232,27
wimbledon 30,114 earls-court 34,75 west-kensington 26,75 barons-court 22,75 ravenscourt-park 13,75 stamford-brook 8,75 turnham-green 3,75 chiswick-park -6,75 acton-town -13,75
ealing-common -17,68 ealing-broadway -20,58 gunnersbury -3,81 kew-gardens -11.5,89.5 richmond -15,93 kensington-olympia 30,64 west-brompton 30,82 putney-bridge 30,94 east-putney 30,102
west-acton -8,58 north-acton 3,58 east-acton 7.5,58 white-city 13,58 shepherds-bush 30,58 holland-park 34,58 queensway 45.5,58 lancaster-gate 51,55.5 marble-arch 58,50
bond-street 62,50 bond-street#e 62,47.4 oxford-circus 73,50 tottenham-court-road 83,50 tottenham-court-road#e 83,47.4 holborn 92,54 chancery-lane 100.5,58 st-pauls 107,58 bank 113,58
bethnal-green 146,44 stratford#c 183.5,32.5 stratford 184,33 stratford#d 184.55,33.55 leyton 186.6,29.4 leytonstone 195,21 woodford 195,5 buckhurst-hill 195,-1 epping 207,-18
gants-hill 211,21 newbury-park 216.5,16.5 hainault 216.5,7 grange-hill 211.5,2 roding-valley 200.5,2 west-ruislip -37.5,-3 ruislip-gardens -37.5,7 northolt -37.5,16 perivale -21,34 hanger-lane -15,40
harrow-and-wealdstone 16,-6 kenton 16,-2 south-kenton 16,5.5 willesden-junction 16,20 kensal-green 16,24.55 queens-park 18.5,28 kilburn-park 21.2,30.7 maida-vale 28,33 warwick-avenue 34,33
edgware-road-bakerloo 46,33 marylebone 52.5,33 regents-park 66.5,43.5 piccadilly-circus 77,60 charing-cross 83,66 waterloo 83,82 lambeth-north 89,90 elephant-and-castle 95,96
watford-junction 16,-28 euston 87,32.8 euston#b 91.5,32.8 kilburn-high-road 40,28 south-hampstead 66,28
harrow-on-the-hill 0,2 rayners-lane -21,2 west-harrow -10,2 ruislip -34.5,2 ickenham -40.5,2 uxbridge -49.5,2 northwick-park 9,2 preston-road 22,2 wembley-park 28,2 moor-park -17.5,-15.5 watford -17.5,-26
chalfont-and-latimer -30,-28 amersham -38,-28 chesham -35,-33 willesden-green 38.8,12.8 kilburn 42.4,16.4 west-hampstead 46.2747,20.2747 west-hampstead#m 46.549,20 finchley-road 51,25 swiss-cottage 56.1,30.1 st-johns-wood 59.5,33.5 stanmore 28,-16 green-park 65,60
southwark 94,85 london-bridge 113,78 bermondsey 121,78 canada-water 142,81.5 canary-wharf 162,74 north-greenwich 177,74 canning-town 184,63
acton-central -1,64 south-acton -1,69.5 kensal-rise 22.5,20 brondesbury-park 29.5,20 brondesbury 37,20 finchley-road-and-frognal 56,20 hampstead-heath 66,20 gospel-oak 83,12 kentish-town-west 89.5,12 camden-road 98.5,17
caledonian-road-and-barnsbury 104.5,17 highbury-and-islington 120,17 canonbury 126,17 dalston-kingsland 134,17 hackney-central 153,17 homerton 159.5,17 hackney-wick 166,17 clapham-junction 55,107 imperial-wharf 37,89
camden-town 87,22 mornington-crescent 87,27.5 warren-street 83,40 goodge-street 83,42.7 leicester-square 83,60 kennington 82.6115,96 nine-elms 59.5,96 battersea-power-station 54,96
oval 79.5,99.1115 stockwell 73,105.6115 clapham-north 69,109.6115 morden 47,131.6115 angel 105,36.8 old-street 111.5,38.3 borough 104,87 kentish-town 95,8.5 tufnell-park 95,4.5 archway 95,-5 finchley-central 95,-15.5
mill-hill-east 91,-19.5 high-barnet 95,-29.5 hampstead 72.5,7.5 edgware 49,-16 chalk-farm 83.5,18.5 belsize-park 80,15
finsbury-park 120,5 manor-house 120,0 turnpike-lane 120,-14 cockfosters 120,-32 caledonian-road 103,22 holloway-road 112.5,12.5 arsenal 116.5,8.5 russell-square 95.3,40.4 covent-garden 89,57 hyde-park-corner 61,64 knightsbridge 56,69
north-ealing -17,52 park-royal -17,46 south-harrow -17,9 south-ealing -19,75 northfields -24,75 hatton-cross -45,93 heathrow-terminals-2-and-3 -50,98 heathrow-terminal-4 -50,104 heathrow-terminal-5 -55,103
walthamstow-central 165.5,-6 blackhorse-road 157,-6 tottenham-hale 147,-6 seven-sisters 138,-6 pimlico 65,81.5 vauxhall 67,99.6115 brixton 80,112.6115
upper-holloway 99,-4 crouch-hill 111,-10 harringay-green-lanes 127,-10 south-tottenham 147,-10 walthamstow-queens-road 165.5,2.5 leyton-midland-road 173,10 leytonstone-high-road 181.5,18.5 wanstead-park 200,37 woodgrange-park 203.5,40.5 barking-riverside 212,60.5
hackney-downs 148,11.5 rectory-road 145,8.5 stoke-newington 142,5.5 stamford-hill 138,-1 bruce-grove 138,-14 edmonton-green 138,-23 enfield-town 138,-32 cheshunt 150,-35 clapton 152,7.5 st-james-street 157,2.5 chingford 165.5,-24
london-fields 148,25 cambridge-heath 148,29.5 bethnal-green-overground 148,34
surrey-quays 142,86.5 dalston-junction 131.5,22.5 haggerston 136.5,27.5 hoxton 142,36 shoreditch-high-street 142,41 shadwell 142,63 wapping 142,67.3 rotherhithe 142,76.5 new-cross 145.5,94 new-cross-gate 142,93.5
sydenham 142,107.5 crystal-palace 136,113.5 west-croydon 142,121.5 queens-road-peckham 117,107 clapham-high-street 66,107 wandsworth-road 60.5,107 peckham-rye 102,107 denmark-hill 87,107
tower-gateway 132.5,63 limehouse 149,63 westferry 157,63 poplar 167,63 west-india-quay 162,68 heron-quays 162,79 island-gardens 162,93 cutty-sark 162,101 lewisham 162,115 blackwall 173,63 east-india 177.5,63
bow-church 172,48.5 pudding-mill-lane 177.8,40.3 all-saints 169.5,60.5 langdon-park 172,56.6 devons-road 172,54.4 stratford-high-street 184,40 star-lane 184,57 stratford-international 184,24.5 royal-victoria 195,63
custom-house 203,67 prince-regent 211,73 beckton 211,90.5 west-silvertown 190,73 king-george-v 190,88 woolwich-arsenal 190,97
reading -50,12 west-drayton -50,49 hayes-and-harlington -40,58 acton-main-line -3,41 maryland 192.3,33 forest-gate 200.5,33 ilford 210,33 romford 225,20 shenfield 237,8 woolwich 206,95.2 abbey-wood 214,101
`.trim().split(/\s+/)
export const FIXED = Object.fromEntries(F.filter((_, i) => i % 2 === 0).map((id, i) => [id, F[i * 2 + 1].split(',').map(Number)]))

export const SHARED = {
  hammersmith: 'hammersmith goldhawk-road shepherds-bush-market wood-lane',
  ladbroke: 'latimer-road ladbroke-grove westbourne-park royal-oak',
  north: 'baker-street great-portland-street euston-square kings-cross-st-pancras 96.7,36 farringdon barbican 111.7,51 moorgate liverpool-street',
  aldgate: 'liverpool-street 127,51 129,53 aldgate',
  south: 'south-kensington sloane-square victoria st-jamess-park westminster embankment temple 96,75 blackfriars mansion-house cannon-street 108,63 monument tower-hill',
  east: 'aldgate-east whitechapel stepney-green mile-end bow-road bromley-by-bow west-ham plaistow upton-park east-ham barking',
  kensington: 'earls-court west-kensington barons-court hammersmith ravenscourt-park stamford-brook turnham-green',
  acton: 'turnham-green chiswick-park acton-town',
  ealing: 'acton-town -17,71 ealing-common',
  uxbridge: 'rayners-lane eastcote ruislip-manor ruislip ickenham hillingdon uxbridge',
  wembley: 'wembley-park neasden dollis-hill willesden-green kilburn west-hampstead finchley-road swiss-cottage st-johns-wood baker-street',
  wealdstone: 'harrow-and-wealdstone kenton south-kenton north-wembley wembley-central stonebridge-park harlesden willesden-junction kensal-green 16,25.5 queens-park',
  richmond: '-1,79 gunnersbury kew-gardens richmond',
}
export const LINES = {
  bakerloo: ['~.5 [wealdstone] ~0 kilburn-park 23.5,33 maida-vale warwick-avenue paddington#b edgware-road-bakerloo marylebone 56,33 baker-street#b regents-park oxford-circus 73,56 piccadilly-circus charing-cross ~-.5 embankment waterloo 83,84 ~0 lambeth-north elephant-and-castle'],
  central: ['west-ruislip ruislip-gardens south-ruislip northolt -37.5,17.5 greenford perivale hanger-lane north-acton east-acton white-city shepherds-bush holland-park notting-hill-gate queensway 48.5,58 lancaster-gate 56.5,50 marble-arch bond-street oxford-circus tottenham-court-road 88,50 holborn 96,58 chancery-lane st-pauls bank liverpool-street liverpool-street#e 127,44 bethnal-green 150.5,44 155.946,49.446 mile-end#c 166.554,49.446 ~-.09 stratford#c leyton leytonstone ~0 snaresbrook south-woodford woodford buckhurst-hill 195,-6 loughton debden theydon-bois epping',
    'ealing-broadway west-acton north-acton', 'leytonstone wanstead redbridge gants-hill 213.5,21 216.5,18 newbury-park barkingside fairlop hainault 216.5,5 213.5,2 grange-hill chigwell roding-valley 198,2 woodford'],
  circle: ['~.5 [hammersmith] 18,56.6 ~0 [ladbroke] 38.6,36 paddington edgware-road', '~-1 paddington#d 39.471,36.777 ~-.5 38,38.248 bayswater notting-hill-gate high-street-kensington 38,71 42,75 ~0 gloucester-road south-kensington ~-.5 [south] 126,63 129,60 ~0 aldgate [-aldgate] [-north] edgware-road'],
  district: ['~0 edgware-road#d paddington#d 39.471,36.777 ~.5 38,38.248 bayswater notting-hill-gate high-street-kensington 38,71 ~0 earls-court', 'kensington-olympia 34,68 earls-court 34,78 west-brompton fulham-broadway parsons-green putney-bridge east-putney southfields wimbledon-park wimbledon',
    'ealing-broadway -17,61 ~.5 [-ealing] [-acton] [-kensington] ~.5 42,75 ~1 gloucester-road south-kensington ~.5 [south] 126,63 129,60 ~1 129,57 ~0 135,51 [east] 208,51 upney becontree dagenham-heathway dagenham-east elm-park hornchurch upminster-bridge upminster', 'turnham-green [richmond]'],
  dlr: ['bank 137,58 shadwell limehouse westferry poplar', 'tower-gateway shadwell', 'westferry west-india-quay canary-wharf heron-quays south-quay crossharbour mudchute island-gardens cutty-sark greenwich deptford-bridge elverson-road lewisham', 'poplar west-india-quay',
    'poplar blackwall east-india canning-town royal-victoria 199,63 custom-house 208,67 211,70 prince-regent royal-albert beckton-park cyprus gallions-reach beckton', 'canning-town 190,69 west-silvertown pontoon-dock london-city-airport king-george-v woolwich-arsenal',
    '~.5 canning-town star-lane west-ham#v abbey-road stratford-high-street stratford', 'poplar all-saints 172,58 langdon-park devons-road bow-church 172,46.1 pudding-mill-lane stratford#d', 'stratford stratford-international'],
  elizabeth: ['reading twyford maidenhead taplow burnham slough langley iver west-drayton -50,54 -46,58 hayes-and-harlington southall hanwell west-ealing ealing-broadway acton-main-line -1.6,39.6 paddington#e 44.6,39.6 52.4,47.4 bond-street#e oxford-circus# tottenham-court-road#e 90.4,47.4 94,43.8 farringdon 117.6,43.8 liverpool-street#e whitechapel#e 145,48.6 153.6,40 177,40 stratford ~0 maryland forest-gate manor-park ilford 212,33 seven-kings goodmayes chadwell-heath romford gidea-park harold-wood brentwood shenfield',
    'whitechapel#e 145,48.6 153.5,57.1 153.5,65.5 canary-wharf ~-.5 165,74 ~0 172,67 custom-house 206,70 woolwich 206,97 210,101 abbey-wood', '~.5 heathrow-terminal-5 heathrow-terminals-2-and-3 ~0 -50,68 hayes-and-harlington', '~.5 heathrow-terminals-2-and-3 heathrow-terminal-4'],
  'hammersmith-city': ['~-.5 [hammersmith] 18,56.6 ~-1 [ladbroke] 38.6,36 paddington edgware-road [north] [east]'],
  jubilee: ['stanmore canons-park queensbury kingsbury wembley-park ~-.5 [wembley] ~0 baker-street#b bond-street#e bond-street 62,57 green-park westminster#j westminster 77,76 waterloo 86,85 southwark 101,85 108,78 london-bridge bermondsey 126,78 129.5,81.5 canada-water 154.5,81.5 canary-wharf ~.5 north-greenwich 179.5,74 ~0 184,69.5 canning-town ~-.5 star-lane west-ham#v abbey-road stratford-high-street stratford'],
  liberty: ['romford emerson-park upminster'],
  lioness: ['watford-junction watford-high-street bushey carpenders-park hatch-end headstone-lane harrow-and-wealdstone ~-.5 [wealdstone] ~0 kilburn-high-road south-hampstead 80.8,28 85.6,32.8 euston'],
  metropolitan: ['chesham chalfont-and-latimer chorleywood rickmansworth moor-park northwood northwood-hills pinner north-harrow harrow-on-the-hill northwick-park preston-road wembley-park ~.5 [wembley] ~1 [north] [aldgate]', 'amersham chalfont-and-latimer', 'watford croxley moor-park', 'harrow-on-the-hill west-harrow rayners-lane ~.5 [uxbridge]'],
  mildmay: ['clapham-junction imperial-wharf west-brompton kensington-olympia shepherds-bush 4,32 4,23 7,20 ~.5 willesden-junction ~0 kensal-rise brondesbury-park brondesbury west-hampstead#m finchley-road-and-frognal hampstead-heath 68,20 76,12 gospel-oak kentish-town-west 91.5,12 96.5,17 ~-.5 camden-road caledonian-road-and-barnsbury highbury-and-islington canonbury ~0 dalston-kingsland hackney-central homerton hackney-wick 168,17 stratford', '~-1 [-richmond] ~0 south-acton acton-central -1,23 2,20 ~-.5 willesden-junction'],
  northern: ['high-barnet totteridge-and-whetstone woodside-park west-finchley finchley-central east-finchley highgate archway tufnell-park kentish-town 95,14 camden-town 91.5,26.5 ~.5 euston#b kings-cross-st-pancras#t 96.9,32.8 ~0 100.9,36.8 angel 110,36.8 old-street 113,39.8 moorgate bank london-bridge borough elephant-and-castle kennington oval stockwell clapham-north clapham-common clapham-south balham tooting-bec tooting-broadway colliers-wood south-wimbledon morden',
    'edgware burnt-oak colindale hendon-central brent-cross golders-green hampstead belsize-park chalk-farm camden-town mornington-crescent euston 87,36 ~.5 warren-street ~0 goodge-street tottenham-court-road#e tottenham-court-road leicester-square charing-cross ~.5 embankment waterloo 83,96 ~0 kennington nine-elms battersea-power-station', 'mill-hill-east finchley-central'],
  piccadilly: ['cockfosters oakwood southgate arnos-grove bounds-green wood-green turnpike-lane manor-house finsbury-park arsenal holloway-road caledonian-road 95.3,29.7 kings-cross-st-pancras#t kings-cross-st-pancras russell-square 95.3,50.7 holborn covent-garden 86,60 leicester-square piccadilly-circus green-park hyde-park-corner knightsbridge south-kensington ~1 gloucester-road 42,75 ~.5 earls-court [kensington] [acton] ~0 south-ealing northfields -27,75 boston-manor osterley hounslow-east hounslow-central hounslow-west hatton-cross ~0 heathrow-terminals-2-and-3 ~.5 heathrow-terminal-5',
    'acton-town ~.5 [ealing] north-ealing park-royal alperton sudbury-town sudbury-hill south-harrow -17,6 ~0 rayners-lane ~-.5 [uxbridge]', '~-.5 heathrow-terminals-2-and-3 heathrow-terminal-4'],
  suffragette: ['gospel-oak upper-holloway 105,-10 crouch-hill harringay-green-lanes south-tottenham 153,-10 blackhorse-road walthamstow-queens-road leyton-midland-road leytonstone-high-road wanstead-park woodgrange-park 206,43 barking 206,54.5 barking-riverside'],
  victoria: ['brixton stockwell vauxhall 65,97.6115 pimlico victoria green-park 65,58 oxford-circus warren-street ~.5 90.2,32.8 ~-.5 euston#b kings-cross-st-pancras#t 112,32.8 ~0 120,24.8 highbury-and-islington finsbury-park 131,-6 seven-sisters tottenham-hale blackhorse-road walthamstow-central'],
  'waterloo-city': ['waterloo 95,82 109.7,67.3 109.7,61.3 bank'],
  weaver: ['liverpool-street#e 122.4,42.6 127,38 146,38 148,36 bethnal-green-overground cambridge-heath london-fields hackney-downs rectory-road stoke-newington 138,1.5 stamford-hill seven-sisters bruce-grove white-hart-lane silver-street edmonton-green southbury turkey-street theobalds-grove cheshunt', 'enfield-town bush-hill-park edmonton-green', 'hackney-downs clapton st-james-street walthamstow-central wood-street highams-park chingford'],
  windrush: ['~.5 highbury-and-islington canonbury ~0 dalston-junction haggerston 142,33 hoxton shoreditch-high-street whitechapel#e whitechapel shadwell wapping rotherhithe canada-water surrey-quays new-cross-gate brockley honor-oak-park forest-hill sydenham penge-west anerley norwood-junction west-croydon', 'surrey-quays 145.5,90 new-cross', 'crystal-palace sydenham', 'surrey-quays 121.5,107 queens-road-peckham peckham-rye denmark-hill clapham-high-street wandsworth-road clapham-junction'],
}
/** Label sides chosen by eye where the automatic choice is poor. */
export const SIDES = Object.fromEntries(`ruislip-manor n hanger-lane e south-kenton w upton-park s euston sw bromley-by-bow s west-ham ne embankment ne all-saints e stratford se temple s devons-road e swiss-cottage e st-johns-wood e kensal-green e willesden-junction sw:-0.1,0.04 canning-town ne heron-quays e south-quay e crossharbour e mudchute e island-gardens e oxford-circus se victoria nw
`.trim().split(/\s+/).reduce((a, x, i, all) => i % 2 ? [...a, [all[i - 1], x]] : a, []))
// The Thames: matching reaches, ends pinned at landmarks. Real one from known bridge and bend positions (our own rough trace, lon,lat).
export const RIVER = {
  d: [
    [[-62, 115], [-34, 115], [-26, 107], [-26, 94], [-18, 86], [-10, 86]], [[-10, 86], [12, 86], [16, 90]],
    [[16, 90], [24, 98], [30, 98]], [[30, 98], [43, 98], [49, 92], [58, 92]], [[58, 92], [61, 92], [73.2, 79.8], [73.4, 79.6]],
    [[73.4, 79.6], [73.6, 79.4], [95.4, 79.4], [103.8, 71], [120, 71]], [[120, 71], [152.5, 71], [155, 73.5], [155, 97], [162, 97]],
    [[162, 97], [173, 97], [173, 72], [175, 70], [181.5, 70], [184, 72.5], [184, 89], [187, 92], [196, 92]], [[196, 92], [244, 92]],
  ],
  g: [
    [[-.985, 51.463], [-.955, 51.462], [-.913, 51.475], [-.9, 51.537], [-.84, 51.56], [-.77, 51.567], [-.705, 51.563], [-.702, 51.524], [-.695, 51.507], [-.61, 51.486], [-.577, 51.483], [-.565, 51.46], [-.56, 51.443], [-.515, 51.432], [-.487, 51.41], [-.486, 51.389], [-.455, 51.383], [-.417, 51.39], [-.41, 51.404], [-.37, 51.412], [-.342, 51.404], [-.33, 51.395], [-.308, 51.411], [-.32, 51.431], [-.325, 51.445], [-.312, 51.449], [-.307, 51.457], [-.322, 51.469], [-.312, 51.479], [-.302, 51.483], [-.287, 51.487]],
    [[-.287, 51.487], [-.279, 51.486], [-.27, 51.473], [-.253, 51.472], [-.246, 51.486]], [[-.246, 51.486], [-.23, 51.488], [-.226, 51.48], [-.226, 51.473], [-.21, 51.466]],
    [[-.21, 51.466], [-.193, 51.461], [-.181, 51.47], [-.172, 51.481], [-.15, 51.485], [-.137, 51.485], [-.129, 51.487]], [[-.129, 51.487], [-.1235, 51.494], [-.122, 51.501], [-.1185, 51.506]],
    [[-.1185, 51.506], [-.1165, 51.5085], [-.1045, 51.5095], [-.094, 51.509], [-.0877, 51.508], [-.0754, 51.5055], [-.06, 51.5025], [-.054, 51.5026]], [[-.054, 51.5026], [-.044, 51.5065], [-.035, 51.5075], [-.028, 51.504], [-.028, 51.498], [-.031, 51.491], [-.024, 51.4865], [-.0105, 51.4848]],
    [[-.0105, 51.4848], [0, 51.487], [.0015, 51.494], [-.001, 51.502], [.002, 51.5078], [.008, 51.507], [.0115, 51.5], [.022, 51.494], [.037, 51.4945]], [[.037, 51.4945], [.05, 51.4955], [.068, 51.4955], [.085, 51.503], [.09, 51.508], [.1, 51.511], [.125, 51.513], [.155, 51.511], [.18, 51.4945], [.19, 51.484], [.215, 51.483], [.245, 51.468], [.26, 51.463], [.3, 51.455]],
  ],
}

/** On shared track but nothing to change to: a mark across the lines, as on any station with one line, instead of a ring. */
export const PLAIN = 'great-portland-street barbican aldgate aldgate-east stepney-green bayswater high-street-kensington gloucester-road sloane-square st-jamess-park temple mansion-house royal-oak westbourne-park ladbroke-grove latimer-road shepherds-bush-market goldhawk-road plaistow upton-park east-ham bromley-by-bow ruislip ruislip-manor eastcote ickenham hillingdon south-kenton north-wembley wembley-central stonebridge-park harlesden kensal-green kenton willesden-green'.split(' ')

/** Real map: where one line lay on another and the two now run side by side: the two lines, then the stations along the stretch. Only clean gains, none that makes a ring longer in the middle of town or bends a smooth line. */
export const BESIDE = [
  ['central', 'elizabeth', 'bond-street oxford-circus tottenham-court-road holborn'], ['central', 'elizabeth', 'ealing-broadway'], ['jubilee', 'metropolitan', 'wembley-park neasden'], ['metropolitan', 'piccadilly', 'rayners-lane eastcote'],
  ['district', 'mildmay', 'gunnersbury kew-gardens'], ['suffragette', 'victoria', 'blackhorse-road'], ['piccadilly', 'victoria', 'finsbury-park arsenal'], ['mildmay', 'windrush', 'canonbury'],
  ['dlr', 'elizabeth', 'custom-house'], ['bakerloo', 'lioness', 'queens-park'],
].map(([a, b, at]) => ({ lines: [a, b], at: at.split(' ') }))
/** Track within about 600 m of these stays just where it was. */
export const STILL = ['paddington', 'baker-street', 'euston', 'euston-square', 'kings-cross-st-pancras', 'farringdon']
