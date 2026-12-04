# LEFF editorial suite demo

A desktop festival programming board for testing the editorial workflow with fictional films and people.
Use a browser window at least 1024 CSS pixels wide.
Narrow and touch-only screens show a desktop availability notice.
Open **simulate co-writting** for a simulated editing session on *What Water Keeps*.
Remy refines the Dutch synopsis while Lena translates the full description into English.
Focus either field to take over.
The [co-writing demo link](https://woshibide.github.io/leff-suite/?demo=cowriting) opens the session directly.
Each browser keeps its own session.
Use **Reset demo** to start again.

## Run locally

From the repository root, run:

```sh
python3 -m http.server 8000 --directory docs
```

Open `http://localhost:8000`.
GitHub Pages serves the static files from the `docs` directory on `main`.

## Editor walkthrough

1. Suggest a film with its working title and director, choose an assigned editor, and send it for review.
   Add a screener and a rating when they become available.
   Switch on **Compact** in the board toolbar to fit more cards and columns on screen.
2. Open a Written film and compare its Dutch and English copy.
3. Check which materials are still needed for Prepared.
4. Preview a selected-contacts export and try another edition.

Use fictional material throughout the demo.
