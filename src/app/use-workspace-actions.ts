import { useState } from "react";
import type { AppController } from "./types";

type PingTriggerSource = "menu" | "topbar";
type LabsTriggerSource = "menu" | "empty-canvas";

/** Shared state/actions for the top menus and custom App.renderActions entry points. */
export function useWorkspaceActions(controller: AppController) {
  const [catalog, setCatalog] = useState(false);
  const [save, setSave] = useState(false);
  const [networks, setNetworks] = useState(false);
  const [labs, setLabs] = useState(false);
  const [labsSource, setLabsSource] = useState<LabsTriggerSource>("menu");
  const [ping, setPing] = useState(false);
  const [pingSource, setPingSource] = useState<PingTriggerSource>("menu");
  const openPing = (source: PingTriggerSource = "menu") => {
    setCatalog(false);
    void controller.dispatch({ type: "connection.cancel" });
    setPingSource(source);
    setPing(true);
  };
  return {
    catalog, save, networks, labs, labsSource, ping, pingSource,
    setCatalog, setSave, setNetworks, setLabs, setPing,
    openCatalog: () => {
      setPing(false);
      void controller.dispatch({ type: "connection.cancel" });
      setCatalog(true);
    },
    startConnection: () => {
      setCatalog(false);
      setPing(false);
      return controller.dispatch({ type: "connection.start" });
    },
    openPing,
    togglePingFromTopbar: () => {
      if (ping) {
        setPing(false);
        return;
      }
      openPing("topbar");
    },
    openSave: () => {
      setCatalog(false);
      void controller.dispatch({ type: "issue.clear" });
      void controller.dispatch({ type: "simulation.play", enabled: false });
      setSave(true);
    },
    openNetworks: () => {
      setCatalog(false);
      void controller.dispatch({ type: "simulation.play", enabled: false });
      setNetworks(true);
    },
    openLabs: (source: LabsTriggerSource = "menu") => {
      setCatalog(false);
      void controller.dispatch({ type: "issue.clear" });
      void controller.dispatch({ type: "simulation.play", enabled: false });
      setLabsSource(source);
      setLabs(true);
    },
    toggleTutorial: () => controller.dispatch({
      type: "tutorial.set", enabled: !controller.getSnapshot().tutorial,
    }),
  };
}

export type WorkspaceActions = ReturnType<typeof useWorkspaceActions>;
