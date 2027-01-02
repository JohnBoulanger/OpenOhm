<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
    <img src="docs/brand/logo.svg" width="420" alt="OpenOhm">
  </picture>
</p>

OpenOhm will be a free, open source desktop app that takes beginners from an idea to a finished gadget, like a desk scoreboard that shows live football scores.

**Status: just started.** The app opens, but it can't build anything yet and there is nothing to download. You can see mockups of it at [openohm.app](https://openohm.app), and [every finished screen](docs/design/README.md) in this repo.

## How it will work

1. **Describe it.** Type what you want to build. OpenOhm makes a 3D model, and you ask for changes until it looks right.
2. **Order the parts.** OpenOhm lists everything you need and helps you order it.
3. **Load the code.** The AI writes the code, and OpenOhm loads it onto the gadget's controller.
4. **Wire it up.** The instructions cover one connection at a time, with a picture.
5. **Plug it in.** Close the case and connect the power.

The AI will suggest the parts, wiring and code. Ordinary tests will then check them, because a beginner can't be expected to spot a wrong wire.

## Your own AI

OpenOhm will work with an AI subscription you already have. A model of its own, made for electronics and running on your computer, is planned for later.

## What comes first

The whole app comes first, every step from typing an idea to plugging in the finished gadget. Then comes the real test: making the desk scoreboard from start to finish with only the app. Anything that goes wrong there gets fixed in the app.

The [task board](https://github.com/JohnBoulanger/OpenOhm/milestones?direction=asc&sort=title&state=open) has all the work, in order.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev
```

`npm run check` runs every check that a pull request has to pass.

The tests use saved replies from Claude, so they need no AI and no internet. `npm run record` asks Claude again and saves the new replies, using the Claude Code you are signed in to. Add part of a test file's name to record only that one, like `npm run record -- ask`.

## Questions and ideas

Post them in [Discussions](https://github.com/JohnBoulanger/OpenOhm/discussions).

## Licence

OpenOhm is licensed under the [AGPL-3.0](LICENSE). You can use, change and share it. If you share a version of it, or let people use a changed version over a network, you have to make its source code available under the same licence.
