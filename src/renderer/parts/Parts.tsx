import { useId, useState } from "react";
import type { Gadget } from "../../gadget/gadget";
import { library } from "../../gadget/parts";
import { basket, shoppingList, type Item } from "../../gadget/shoppingList";
import { useDrawer } from "../hooks/useDrawer";
import { useSwaps } from "../hooks/useSwaps";
import { Icon } from "../ui/Icon";
import { CasePicture } from "./CasePicture";
import { PartPicture } from "./PartPicture";
import "./Parts.css";

const words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const dollars = (amount: number) =>
  amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
const about = (amount: number) =>
  amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const list = new Intl.ListFormat("en-US");
const day = (date: string) =>
  new Date(date).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });

const priceOf = (id: string, count: number) => {
  const { price } = library[id]!;
  return "usDollars" in price ? dollars(price.usDollars * count) : "No price yet";
};

type SwapProps = { item: Item; others: string[]; onSwap: (to: string) => Promise<boolean> };

function Swap({ item, others, onSwap }: SwapProps) {
  const menu = useId();
  const [state, setState] = useState<"ready" | "checking" | "refused">("ready");

  return (
    <>
      <button
        type="button"
        className="oo-button quiet small"
        popoverTarget={menu}
        disabled={state === "checking"}
      >
        {state === "checking" ? "Checking it fits" : "Swap"}
      </button>
      <div id={menu} popover="auto" className="oo-menu parts-swap" aria-label="Parts that also fit">
        {others.map((id) => (
          <button
            key={id}
            type="button"
            popoverTarget={menu}
            popoverTargetAction="hide"
            onClick={() => {
              setState("checking");
              void onSwap(id).then((swapped) => setState(swapped ? "ready" : "refused"));
            }}
          >
            <span>
              <b>{library[id]!.name}</b>
              <span>From {library[id]!.maker}</span>
            </span>
            {priceOf(id, item.count)}
          </button>
        ))}
      </div>
      {state === "refused" && <p role="alert">That one doesn’t fit any more.</p>}
    </>
  );
}

type Props = { id: string; gadget: Gadget; onChange: (gadget: Gadget) => void };

export function Parts({ id, gadget, onChange }: Props) {
  const [drawer, setDrawer] = useDrawer();
  const swaps = useSwaps(gadget);
  if (!drawer) return null;

  const items = shoppingList(gadget, library, drawer);
  const { kinds, usDollars, unpriced, oldest } = basket(items);

  async function swapFor(from: string, to: string) {
    const changed = await window.openohm.swapPart(id, from, to);
    if (changed) onChange(changed);
    return !!changed;
  }

  return (
    <main className="parts-page">
      <div>
        <h2>{words[items.length] ?? items.length} parts, and you may have some</h2>
        <p className="parts-lead">Tell me what’s in your drawer and I’ll only count the rest.</p>
        <ul className="parts-grid" aria-label="Parts">
          {items.map((item) => {
            const isOwned = item.toBuy === 0;
            const others = swaps?.[item.id];
            const some = item.count - item.toBuy;
            return (
              <li key={item.id} className="oo-part">
                <div className="oo-picture">
                  <PartPicture id={item.id} />
                </div>
                <div className="words">
                  <div className="top">
                    <h3>
                      {item.count > 1 && `${item.count} × `}
                      {item.name}
                    </h3>
                    <span>{priceOf(item.id, item.count)}</span>
                  </div>
                  <p className="oo-soft">{item.does}</p>
                  {some > 0 && !isOwned && (
                    <p>
                      You have {some}, so there {item.toBuy === 1 ? "is 1" : `are ${item.toBuy}`} to
                      buy.
                    </p>
                  )}
                </div>
                <div className="parts-choices">
                  <button
                    type="button"
                    className="oo-chip"
                    aria-pressed={isOwned}
                    onClick={() =>
                      void window.openohm
                        .putInDrawer(item.id, isOwned ? 0 : item.count)
                        .then(setDrawer)
                    }
                  >
                    <Icon name="check" size={17} weight={2.8} />
                    {isOwned ? "In my drawer" : item.count > 1 ? "I have these" : "I have this"}
                  </button>
                  {others && !isOwned && (
                    <Swap item={item} others={others} onSwap={(to) => swapFor(item.id, to)} />
                  )}
                </div>
              </li>
            );
          })}
          <li className="oo-part">
            <div className="oo-picture">
              <CasePicture gadget={gadget} />
            </div>
            <div className="words">
              <div className="top">
                <h3>Printed case</h3>
                <span>No price yet</span>
              </div>
              <p className="oo-soft">Print it, or have it printed.</p>
            </div>
          </li>
        </ul>
      </div>
      <aside className="oo-panel oo-basket" aria-label="What is left to buy">
        {kinds > 0 ? (
          <div>
            <span className="oo-soft">
              {kinds} {kinds === 1 ? "part" : "parts"} to buy, about
            </span>
            <div className="total">{about(usDollars)}</div>
          </div>
        ) : (
          <h3>You have every part</h3>
        )}
        <p className="oo-soft">
          {unpriced.length > 0
            ? `${list.format([...unpriced, "the printed case"])} aren’t counted, because they have no price yet.`
            : "The printed case isn’t counted, because it has no price yet."}
        </p>
        {oldest && (
          <p className="oo-soft">
            In US dollars, before tax and shipping. Shops change their prices, and the oldest one
            here is from {day(oldest)}.
          </p>
        )}
      </aside>
    </main>
  );
}
