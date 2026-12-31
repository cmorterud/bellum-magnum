# Telling players what's new

Each file in `lines/` is one change a player will notice, in one plain sentence. The line by **Play**, the home page and [bellummagnum.com/whats-new/](https://bellummagnum.com/whats-new/) are made from them at each build (`tools/whats-new.mjs`), so a line goes live with the change it tells of.

Add one in the pull request that makes the change:

- **Name:** `YYYY-MM-DD-HHMM-a-few-words.txt`, with the time now in Detroit. The newest is the one by Play.
- **Text:** one sentence of at most 110 letters, for somebody who has never played. Say what is different for them, not what was done: "Artillery smoke clears about twice as fast." No names from the code.
- **Leave out** what players don't notice: tests, tools, the owner's pages, and trials that are off or behind a link. Write the line when the trial is given to everybody.
- **When a player asked for it**, add a second line: `Asked by a player: ` and where, such as `playtest, 25 December (PR 861)`. The website then shows "A player asked for this". Only when it is true and you can point to it. Never write who asked or their words: this repository is public.

When nothing has been added for two weeks the website stops showing a date by itself.
