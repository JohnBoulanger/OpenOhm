import type { SavedGadget } from "../preload";
import { Icon } from "./ui/Icon";
import { Logo } from "./ui/Logo";

type Props = {
  isOn: boolean;
  saved: SavedGadget[];
  openId: string | undefined;
  isHome: boolean;
  onHome: () => void;
  onOpen: (id: string) => void;
  onHide: () => void;
};

export function Sidebar({ isOn, saved, openId, isHome, onHome, onOpen, onHide }: Props) {
  return (
    <aside className="oo-sidebar" aria-label="Sidebar">
      <div className="sidebar-top">
        <button
          type="button"
          className="oo-icon-button"
          aria-label="Hide the sidebar"
          onClick={onHide}
        >
          <Icon name="sidebar" />
        </button>
      </div>
      <div className="sidebar-logo">
        <Logo height={44} />
      </div>
      <nav aria-label="Main">
        <button
          type="button"
          className="oo-nav"
          aria-current={isHome ? "page" : undefined}
          onClick={onHome}
        >
          <Icon name="plus" />
          New gadget
        </button>
      </nav>
      <section className="sidebar-bench" aria-labelledby="bench">
        <h2 id="bench">On the bench</h2>
        {saved.length === 0 && <p>Your gadgets will wait here.</p>}
        <ul>
          {saved.map(({ id, name }) => (
            <li key={id}>
              <button
                type="button"
                className="oo-bench"
                aria-current={id === openId ? "page" : undefined}
                onClick={() => onOpen(id)}
              >
                <b>{name}</b>
              </button>
            </li>
          ))}
        </ul>
      </section>
      {!isOn && <div className="sidebar-ai">No AI plugged in</div>}
    </aside>
  );
}
