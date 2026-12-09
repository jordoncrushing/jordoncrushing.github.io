# Rushing–McGowan Family Tree

A static family record for Jordon Rushing. There is no server and no build step. `index.html` at the repository root loads `data/family.json`, `css/styles.css`, and `js/app.js` with relative paths, so the same files work on your computer, on a project site such as `https://<user>.github.io/<repo>/`, and on a user site such as `https://jordoncrushing.github.io/`.

## Preview locally

From this folder:

```bash
python3 -m http.server
```

Open the address it prints. Opening `index.html` as a file will not load the data, because the page fetches `data/family.json`.

## Edit the family

Everything you can change is in `data/family.json`.

- `people` is one object per person. Set `living` to `true` for anyone who has no death date and could still be alive. For those people, keep only the name, relationship, confidence, and a short story. Do not add `birth`, `death`, a county, an address, or `sources`.
- `confidence` is one of `confirmed`, `confirmed-as-named`, `confirmed-published`, `likely`, `possible`, `lead`, `not-supported`, `ruled-out`, `not-linked`, `not-found`, `unproven`, or `no-evidence`. The chart uses a solid line for confirmed links, a dashed line for likely and lead, and a dotted line for possible and not-supported.
- `unions` lists partners and children. The confidence on each child is the confidence of that parent link, which can be weaker than the badge on the person.
- `notable` is a short label, such as `Town founder` or `Constable`. It appears on that person’s card.
- `notables` is the Notables list. `legends` is the unproven list. Legends are not drawn as ancestors.
- `sources` is the bibliography. Put a source id in a deceased person’s `sources` array to make it a link on their page.

Save the file and refresh the browser.

Deep links look like `#tree/charlie-thomas-rushing`, `#fan`, `#notables`, and `#sources`.

## GitHub Pages

This repository is ready to publish from the root.

1. Push the files to `main` on `https://github.com/jordoncrushing/jordoncrushing.github.io`.
2. In that repository, open Settings → Pages → Build and deployment → Deploy from a branch.
3. Choose `main` and `/ (root)`, then save.

The site will be at `https://jordoncrushing.github.io/`. `.nojekyll` is included so Pages does not skip files.

## What is withheld

Living relatives, including Jordon, Brent, Renee, his brothers, Bart, Sharon Adkins, Ernie, Jerry McGowan, Socorro “Lucky” McGowan, and anyone else with no death date who could still be alive, are shown by name and relationship only.
