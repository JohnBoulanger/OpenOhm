# Working on OpenOhm

OpenOhm guides beginners through wiring real hardware, so a wrong answer can break parts or hurt someone.

## Commands

The app isn't started yet, so none of these exist. They arrive with the first app code.

- Install: `npm ci`
- Open the app: `npm run dev`
- Run one test file: `npm test -- path/to/file.test.ts`
- Check the files you changed: `npm run check:fast`
- Check everything, as GitHub does: `npm run check`

## Comments

Don't write comments, except for a hardware fact or an outside bug, with a link to the source.

## Gadgets and parts

- Pins, voltages, currents and sizes come from the maker's datasheet, with the link saved beside the number. If you can't find one, leave it empty and say so. Don't estimate.
- A check that couldn't run reports "not checked", which doesn't count as a pass.
- Replies from the person's AI are untrusted. Check them against the gadget format before using them, and don't run any of them as a command.
- Words in the app are for someone who has never held a resistor. Say what happened and what to do next.

## Tests

- A bug fix comes with a test that fails without the fix.
- If an existing test looks wrong, stop and say why instead of changing it.
- Report an unreliable test instead of rerunning it until it passes.
- Tests use recorded AI replies, not a live AI.

## Ask the maintainer before changing

- the gadget file format
- anything about power, wiring or safety
- sign-in and API key handling
- dependencies
- GitHub workflows, check scripts and release files
- the agent files, `.claude/` and the software factory's rules

## Pull requests

- Run `npm run check` before you open one, and fix what fails.
- Don't force-push, and don't throw away uncommitted work.
- Say what you ran and show its output, then say what you did not check.
- Write "passes the checks", not "works", unless a person built the gadget.
- Record a choice between real alternatives in `docs/decisions/`.
