import { useState } from "react";
import type { OpenedGadget } from "../preload";
import { GadgetPage, type Talk } from "./gadget/GadgetPage";
import { MakingPage } from "./gadget/MakingPage";
import { Home } from "./home/Home";
import { useAI } from "./hooks/useAI";
import { useNewGadget } from "./hooks/useNewGadget";
import { useSavedGadgets } from "./hooks/useSavedGadgets";
import { PlugIn } from "./plug-in/PlugIn";
import { Sidebar } from "./Sidebar";
import { Icon } from "./ui/Icon";
import { SmallSymbol } from "./ui/Logo";
import "./App.css";

type Page = { at: "home" } | { at: "making" } | { at: "gadget"; opened: OpenedGadget; talk?: Talk };

export function App() {
  const [ai, setAI] = useAI();
  const [pluggingIn, setPluggingIn] = useState(false);
  const [saved, lookForSaved] = useSavedGadgets();
  const [request, setRequest] = useState("");
  const [page, setPage] = useState<Page>({ at: "home" });
  const { making, make, forget } = useNewGadget();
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

  async function open(id: string, talk?: Talk) {
    const opened = await window.openohm.openGadget(id);
    await lookForSaved();
    return { at: "gadget", opened, talk } as const;
  }

  async function start(request: string) {
    setRequest(request);
    setPage({ at: "making" });
    setSidebarOpen(false);
    const end = await make(request);
    if (!("id" in end || "cancelled" in end)) return;
    const next =
      "id" in end ? await open(end.id, { request, says: end.says }) : ({ at: "home" } as const);
    setPage((now) => (now.at === "making" ? next : now));
    if ("id" in end) setRequest("");
    forget();
  }

  function leave() {
    setPage({ at: "home" });
    forget();
  }

  return (
    <div className="app">
      {sidebarOpen && (
        <Sidebar
          isOn={isOn}
          saved={saved}
          at={page.at === "gadget" ? page.opened.id : page.at}
          isMaking={making !== undefined}
          onHome={() => setPage({ at: "home" })}
          onMaking={() => setPage({ at: "making" })}
          onOpen={(id) => void open(id).then(setPage)}
          onHide={() => setSidebarOpen(false)}
        />
      )}
      <div className={sidebarOpen ? "app-page beside" : "app-page"}>
        {page.at === "gadget" ? (
          <GadgetPage
            key={page.opened.id}
            lead={lead}
            opened={page.opened}
            talk={page.talk}
            onChange={(opened) =>
              setPage((now) => (now.at === "gadget" ? { ...now, opened } : now))
            }
          />
        ) : page.at === "making" && making ? (
          <MakingPage
            lead={lead}
            making={making}
            onStop={() => void window.openohm.stopDesign()}
            onMake={(request) => void start(request)}
            onLeave={leave}
          />
        ) : (
          <>
            {lead && <header className="app-bar">{lead}</header>}
            <Home
              isOn={isOn}
              isMaking={making !== undefined && !making.end}
              request={request}
              onRequest={setRequest}
              onStart={(request) => void start(request)}
              onPlugIn={() => setPluggingIn(true)}
            />
          </>
        )}
      </div>
    </div>
  );
}
