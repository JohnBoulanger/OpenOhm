import { useState } from "react";
import type { OpenedGadget } from "../preload";
import { GadgetPage } from "./gadget/GadgetPage";
import { Home } from "./home/Home";
import { useAI } from "./hooks/useAI";
import { useSavedGadgets } from "./hooks/useSavedGadgets";
import { PlugIn } from "./plug-in/PlugIn";
import { Sidebar } from "./Sidebar";
import { Icon } from "./ui/Icon";
import { SmallSymbol } from "./ui/Logo";
import "./App.css";

export function App() {
  const [ai, setAI] = useAI();
  const [pluggingIn, setPluggingIn] = useState(false);
  const [saved, lookForSaved] = useSavedGadgets();
  const [opened, setOpened] = useState<OpenedGadget>();
  const [sidebarOpen, setSidebarOpen] = useState(() => matchMedia("(min-width: 1280px)").matches);

  if (!ai) return <div className="app" />;

  if (ai === "first-time" || pluggingIn)
    return (
      <PlugIn
        onLeave={(chosen) => {
          setAI(chosen);
          setPluggingIn(false);
        }}
      />
    );

  const isOn = ai === "claude";
  const lead = !sidebarOpen && (
    <>
      <button
        type="button"
        className="oo-icon-button"
        aria-label="Show the sidebar"
        onClick={() => setSidebarOpen(true)}
      >
        <Icon name="sidebar" />
      </button>
      <SmallSymbol height={28} />
    </>
  );

  async function open(id: string) {
    setOpened(await window.openohm.openGadget(id));
    await lookForSaved();
  }

  return (
    <div className="app">
      {sidebarOpen && (
        <Sidebar
          isOn={isOn}
          saved={saved}
          openId={opened?.id}
          isHome={!opened}
          onHome={() => setOpened(undefined)}
          onOpen={(id) => void open(id)}
          onHide={() => setSidebarOpen(false)}
        />
      )}
      <div className={sidebarOpen ? "app-page beside" : "app-page"}>
        {opened ? (
          <GadgetPage key={opened.id} lead={lead} opened={opened} onChange={setOpened} />
        ) : (
          <>
            {lead && <header className="app-bar">{lead}</header>}
            <Home isOn={isOn} onPlugIn={() => setPluggingIn(true)} />
          </>
        )}
      </div>
    </div>
  );
}
