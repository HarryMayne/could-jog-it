# Switching on uploads

Harry and Hal add runs from their phones with one shared password. The password unlocks a GitHub token that can change the photo repo and nothing else. You need Node 22.18 or newer.

## 1. Make the token
1. The public repo `could-jog-it-photos` must exist, with a `main` branch.
2. On GitHub: your picture, Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token.
3. Name: `could-jog-it uploads`. Resource owner: `HarryMayne`.
4. Expiration: up to a year. Put the date in your calendar, because uploads stop that day.
5. Repository access: **Only select repositories**, then choose `could-jog-it-photos` and nothing else.
6. Permissions, Repository permissions: **Contents: Read and write**. Metadata: read-only is added for you. Leave everything else at no access.
7. Generate it and copy it. Do not save it anywhere.

The script cannot tell whether you ticked extra repos or permissions, so check steps 5 and 6 twice.

## 2. Lock it with a password
```
node tools/set-password.mjs
```
Paste the token, then type the password twice. Nothing shows as you type. Use four or more random words, at least 16 characters.

### Or leave it open
```
node tools/set-password.mjs open
```
No password: the site opens the token by itself. **Anyone who finds the site can then add, change or delete runs, people and photos**, and can dig the token out and use it on the photo repo. To add a password later, make a new token, run the script without `open`, commit `vault.json`, and delete the old token on GitHub.

When someone changes their photo, the old one stays in the photo repo until the next change. Removing them deletes both.

## 3. Switch it on
```
git add public/data/vault.json
git commit -m "Set the upload password"
git push
```
When the site has redeployed, open `#/add` on your phone and type the password. Tell Hal the password privately, never in the repo.

## Changing the password
Make a new token (step 1), run the script, commit `vault.json`, then **delete the old token on GitHub**. The old `vault.json` stays in git history, so the old password still opens the old token until that token is deleted. Phones that were remembered will ask for the new password.

## Turning it off
GitHub, Settings, Developer settings, Fine-grained tokens, choose the token, Delete. Uploads stop at once for everyone. The site and photos stay up. Do this if a phone is lost or the password gets out.

## What the password protects, and what it does not
- Anyone with the password can add, change or delete anything in the photo repo, including its history. They cannot reach the site's code, your other repos or your account, as long as the token was made as above.
- A normal bad edit can be undone from the photo repo's git history. Somebody determined could rewrite that history too, so keep a clone of the photo repo now and then. A ruleset on `main` that blocks force pushes and deletions makes this much harder: the photo repo, Settings, Rules, Rulesets.
- `vault.json` is public, so people can guess at it offline for as long as they like. A million rounds of PBKDF2 makes each guess slow, but the length and randomness of the password are what keep it safe.
- "Remember on this phone" keeps the unlocked token in that browser. Any other site under `harrymayne.github.io` shares that storage, so only publish pages there that you trust. "Forget the password on this phone" clears it.
- Commits appear on GitHub under Harry's token, whoever did the upload.
- Photos are resized and stripped of location and camera data on the phone, before upload. What is visible in the picture is still public. A deleted photo leaves the site but stays in the repo's history.
