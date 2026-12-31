// The one place names and repos live.
export const SITE = {
  name: 'Could Jog It',
  owner: 'HarryMayne', repo: 'could-jog-it', dataRepo: 'could-jog-it-photos',
}
/** Photos and log.json live in their own repo, so uploads never touch the code. */
export const DATA_BASE = `https://raw.githubusercontent.com/${SITE.owner}/${SITE.dataRepo}/main/`
export const PEOPLE = ['Harry', 'Hal']
/** On the board until somebody edits it. This file is public: the name they go by and nothing else. */
export const GUESTS = ['Dom', 'Griffiths', 'Dowie', 'Alfie']
