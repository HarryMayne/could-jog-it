// node tools/set-password.mjs         asks for a password
// node tools/set-password.mjs open    no password: anyone who opens the site can add, change and delete
// Locks the GitHub upload token with the shared password and writes public/data/vault.json.
// Asks for both with hidden typing. The token is never printed, saved in the clear, or taken as an argument.
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { SITE } from '../src/lib/config.ts'
import { lock, unlock, tidyPassword, toBase64, MIN_PASSWORD } from '../src/lib/upload/vault.ts'

const OUT = fileURLToPath(new URL('../public/data/vault.json', import.meta.url))
const REPO = `${SITE.owner}/${SITE.dataRepo}`
const stop = msg => { console.error(`\n${msg}\nNothing was written.`); process.exit(1) }

const open = process.argv[2] === 'open' && process.argv.length === 3
if (process.argv.length > 2 && !open) stop('The only thing that can follow the command is the word open. If you just typed a token, it is now in your shell history: revoke it on GitHub and make a new one.')
if (!process.stdin.isTTY) stop('Run this in a terminal, so that what you type can be hidden.')

function ask(label) {
  return new Promise(done => {
    let s = ''
    process.stdout.write(label)
    process.stdin.setRawMode(true); process.stdin.setEncoding('utf8'); process.stdin.resume()
    const on = chunk => {
      // Terminals wrap pasted text in these markers.
      for (const c of chunk.replace(/\x1b\[20[01]~/g, '')) {
        if (c === '\r' || c === '\n') { process.stdin.off('data', on); process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write('\n'); return done(s) }
        if (c === '\x03' || c === '\x04') { process.stdin.setRawMode(false); stop('Stopped.') }
        if (c === '\x7f' || c === '\b') s = [...s].slice(0, -1).join('')
        else if (c === '\x15') s = ''
        else if (c >= ' ') s += c
      }
    }
    process.stdin.on('data', on)
  })
}
const github = (token, path, init = {}) => fetch(`https://api.github.com/repos/${REPO}${path}`, {
  ...init, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'upload-password-script' },
}).catch(() => stop('Could not reach GitHub. Check your connection.'))

console.log(`This locks a GitHub token for ${REPO} with the upload password.\nNothing shows as you type or paste.\n`)
const token = (await ask('Fine-grained token: ')).trim()
if (/^gh[a-z]_/.test(token)) stop('That is a classic token, which can reach every repo you have. Make a fine-grained one: see docs/uploads.md.')
if (!/^github_pat_\w{20,}$/.test(token)) stop('That does not look like a fine-grained token. They start with github_pat_.')

console.log('Checking it with GitHub')
const seen = await github(token, '')
if (seen.status === 401) stop('GitHub does not accept that token. It may have expired or been cut short.')
if (!seen.ok) stop(`That token cannot read ${REPO} (${seen.status}). Does the repo exist, and did you select it when making the token?`)
// Any token can read a public repo, so reading proves little. This stores a loose scrap of text that belongs to
// no commit and shows up nowhere, which only works with Contents: read and write.
const wrote = await github(token, '/git/blobs', { method: 'POST', body: JSON.stringify({ content: 'upload check', encoding: 'utf-8' }) })
if (wrote.status === 409) console.log('It can read the repo, which is still empty, so writing could not be checked. The first upload will show whether it works.')
else if (!wrote.ok) stop(`That token can read ${REPO} but not write to it (${wrote.status}). It needs Contents: read and write, on that repo.`)
else console.log('It can read and write the photo repo.')

let password = open ? toBase64(crypto.getRandomValues(new Uint8Array(18))) : ''
if (!open) console.log(`\nNow the shared password. The locked file is public, so anyone can try to guess it for as long as they like.\nUse at least ${MIN_PASSWORD} characters. Four or more random, unrelated words are strong and easy to type on a phone.\nDo not use anything about running or trains, or a password from anywhere else.\n`)
while (!open) {
  password = tidyPassword(await ask('Password: '))
  if (password.length < MIN_PASSWORD) { console.log(`That is ${password.length} characters. It needs at least ${MIN_PASSWORD}.`); continue }
  if (new Set(password).size < 8) { console.log('That repeats itself too much. Try several random words.'); continue }
  if (tidyPassword(await ask('Same again: ')) === password) break
  console.log('Those did not match. Try again.')
}
const vault = { ...await lock(token, password), ...open && { open: password } }
if (await unlock(vault, password) !== token) stop('The locked file did not open again, which should never happen.')
await writeFile(OUT, JSON.stringify(vault, null, 1) + '\n')
console.log(open ? '\nWrote public/data/vault.json. Once it is pushed, anyone who opens the site can add, change and delete things in the photo repo.\nTo stop that, delete the token on GitHub.'
  : '\nWrote public/data/vault.json. It is safe to commit. Commit and push it to switch uploads on.\nTell Hal the password in person or in a private message, never in the repo.')
