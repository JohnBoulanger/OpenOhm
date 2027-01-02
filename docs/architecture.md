# How OpenOhm is organised

This is the plan. The app isn't started yet, so only `docs/` and `website/` exist, and none of the checks below do. Each arrives with the code it covers.

OpenOhm works on one thing: a gadget. A gadget is a folder that holds its parts, connections, sizes, code, case and build steps. Each screen shows a different side of it.

## Where things go

```
src/
  gadget/       what a gadget is, and the checks on it
  main/         files, USB, other programs, the person's AI
  preload/      the named actions screens may ask for
  renderer/
    home/  design/  parts/  code/  build/     one folder per screen
    ui/         shared buttons, cards and colours
    hooks/      shared React hooks
parts/          one file per electronic part: pins, power, size, shops
gadgets/        finished gadgets, starting with desk-scoreboard/
cad/            the program that makes the case
e2e/            one test per screen, run in the real app
website/        openohm.app
docs/           this file, decisions and the logo
```

Unit tests sit beside the file they test.

## From a sentence to a gadget

1. The person types what they want, and the screen passes it to `src/main/`.
2. `src/main/` asks the person's AI for a gadget.
3. `src/gadget/` checks the answer: known parts, no pin used twice, matching voltages.
4. If a check fails, the AI gets the reasons and tries again. The person only sees a gadget that passed.
5. `cad/` makes the case from the real sizes in `parts/`.

## Rules

| Rule | Checked by |
| --- | --- |
| `src/gadget/` imports nothing else in the app, and no Electron or React | lint |
| Screens import only `src/gadget/`, `ui/`, `hooks/` and the action types in `src/preload/`, never each other | lint |
| Only `src/main/` touches files, USB, other programs or the AI | lint |
| `useEffect` is used only in `hooks/` | lint |
| Colours come only from `ui/` | lint |
| Every screen has a test in `e2e/` | `npm run check` |
| Screens run sandboxed, with no access to Node | a test in `e2e/` |
| `src/main/` refuses requests it doesn't recognise | unit tests |
| Code the AI writes runs on the gadget's board, never on the computer | nothing yet |
| Every folder named in this file exists | `npm run check` |
