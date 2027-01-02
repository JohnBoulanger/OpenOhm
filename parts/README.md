# The parts library

Each part is one file, named after its `library` id in `gadget.json`. Every number has the maker's link and the words on that page. A number nobody could find is `null`, with what was missing.

## Power and plugs

- `is` says whether a plug is a `"plug"` or a `"socket"`. Two sockets need a cable between them.
- `partUses` is how much of a power pin's current the part takes itself. Write `"nothing"` when `maxAmps` is all for other parts.
- `insteadOf` marks a number that isn't from the part's own maker, and says why it stands in.

## Where things sit

Look down on the part with its top facing you. Every position is measured from the part's own outer limits, plugs and components included:

- `fromLeft` from its left edge
- `fromFront` from the edge nearest you
- `fromBottom` from its lowest point

A cable's `width` is the shortest it can be, and its `depth` and `height` are the thickness of one wire.

`inCase` uses those to say how the case holds the part. Write `"loose"` for a cable, or anything else the case doesn't hold.

- `outward` is the side that goes against the wall. Everything on that side gets a hole.
- `board` is where the underside and the top of the circuit board are, from the lowest point.
- `screwHoles` gives the middle and the size of each hole. Leave the list empty if there are none, and the case grips its edges.
- `openings` are holes for lights, keys and knobs, all on the `outward` side. Give `across` for a round one, or `width` and `height`.
- `sockets` gives the middle of each plug's socket, and the side it opens to.
- `loosePins` gives the middle of each loose pin, and the side its wire leaves from. For a plain hole, write the side facing into the case. If a pin is there twice, give one of them.
- `gap` is for a part that has to stay back from the wall, and `thickestWall` for one that only works with a thin wall.

`plugs/sizes.json` has the biggest plug of each kind, because the plug needs a bigger hole than the socket. `length` is the whole plug, front to back. It is needed when a cable plugs in inside the case.

A wire that goes on loose pins says what is on its ends in `wireEnds`: a name from `plugs/sizes.json`, or `"bare"` for a wire you solder.

## Where a gadget puts a part

In `gadget.json`, `right` and `up` go from the middle of the wall to the middle of the part, seen from outside the case. `turn` is clockwise. On the top and bottom, `up` is towards the back.
