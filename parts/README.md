# The parts library

Each part is one file, named after its `library` id in `gadget.json`. Every number has the maker's link and the words on that page. A number nobody could find is `null`, with what was missing.

## Price and job

- `price` is what one of it costs, or one pack, in US dollars without tax or shipping. `shop` is the shop from `shops` that showed it, and `read` is the day that page was read.
- `job` is only for parts that can take each other's place. Two parts with the same `job` do the same thing and work with the same code, so the app can offer one when the other is sold out. The checks still have to pass.

## Power and plugs

- `is` says whether a plug is a `"plug"` or a `"socket"`. Two sockets need a cable between them.
- `partUses` is how much of a power pin's current the part takes itself. Write `"nothing"` when `maxAmps` is all for other parts.
- `insteadOf` marks a number that isn't from the part's own maker, and says why it stands in.

## The model

`model` is a simple 3D copy of the part, made of boxes and rods. It uses the same positions as the rest of the file, in millimetres, so its outer limits are the part's real size. The maker's own 3D file is the best place to copy it from. Only the outer limits have to be exact.

- `from` and `to` are opposite corners of a shape: from the left, from the front, from the bottom.
- `round` makes it a rod that runs along `"x"`, `"y"` or `"z"`. `hole` is how wide a hole runs through it.
- `narrows` makes the top of a box smaller, by that much on each side.
- If nobody gives the part's size, write why in `missing`.

`goesOn` is for a loose part that sits on another one, like a knob on a dial. It names the other part, and says how far the loose part's underside is above the other part's lowest point. One goes in the middle of each of the other part's openings. This is only for drawing, so it may be worked out from the two models.

## Where things sit

Look down on the part with its top facing you. Every position is measured from the part's own outer limits, plugs and components included:

- `fromLeft` from its left edge
- `fromFront` from the edge nearest you
- `fromBottom` from its lowest point

A cable's `width` is the shortest it can be, and its `depth` and `height` are the thickness of one wire. For wire you cut yourself, `width` is how long it is when you buy it.

`inCase` uses those to say how the case holds the part. Write `"loose"` for a cable, or anything else the case doesn't hold.

- `outward` is the side that goes against the wall. Everything on that side gets a hole.
- `board` is where the underside and the top of the circuit board are, from the lowest point.
- `screwHoles` gives the middle and the size of each hole. Leave the list empty if there are none, and the case grips its edges.
- `openings` are holes for lights, keys and knobs, all on the `outward` side. Give `across` for a round one, or `width` and `height`.
- `sockets` gives the middle of each plug's socket, and the side it opens to.
- `loosePins` gives the middle of each loose pin, and the side its wire leaves from. For a plain hole, write the side facing into the case. If a pin is there twice, give one of them. A part with plugs may leave out its plain holes.
- `sticksOut` is how much of the height is a shaft or a knob that goes through the wall. Only a part whose `outward` is `"top"` can have one.
- `gap` is for a part that has to stay back from the wall, and `thickestWall` for one that only works with a thin wall.

`plugs/sizes.json` has the biggest plug of each kind, because the plug needs a bigger hole than the socket. `length` is the whole plug, front to back. It is needed when a cable plugs in inside the case.

A wire that goes on loose pins says what is on its ends in `wireEnds`: a name from `plugs/sizes.json`, or `"bare"` for a wire you solder.

A screw has `screw`: how wide its thread is, how long it is below the head, and how many come in a pack. OpenOhm uses it to work out which screws a gadget needs.

## Where a gadget puts a part

In `gadget.json`, `right` and `up` go from the middle of the wall to the middle of the part, seen from outside the case. `turn` is clockwise. On the top and bottom, `up` is towards the back.

`shows` is a picture of what a part lights up, straight on. A screen shows the whole picture. A part with several lights, like a key board, gets one dot for each light, in the order of its `openings`.

`count` is how many to get of a loose thing, like a screw or a key switch. A part that is wired up or sits on a wall has its own entry instead.
