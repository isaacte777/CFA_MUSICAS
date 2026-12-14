import { PlaybackAccess } from "@/components/PlaybackAccess";
import { PlaybackWorkspace } from "@/components/PlaybackWorkspace";

import { useEffect, useState } from "react";
import { Tablet } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAdminAuth } from "./AdminAuthProvider";
import { servicesOptions } from "@/lib/services-query";
import { serviceSongs, isServicePublished } from "@/lib/cfa-data";

function PlaybackMobileTip() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!window.matchMedia("(max-width: 760px)").matches) return;
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 5000);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <p className="pb-mobile-tip" role="status">
      <Tablet size={14} aria-hidden="true" />
      Para mayor comodidad, usa una tablet o laptop.
    </p>
  );
}

function Workspace({ musician = false, year }: { musician?: boolean; year: number }) {
  const auth = useAdminAuth();
  const church = auth.multiTenantReady ? auth.activeChurchId : null;
  const { data = [] } = useQuery(servicesOptions(year, church));
  const calendar = data
    .filter((row) => isServicePublished(row.content))
    .flatMap((row) =>
      serviceSongs(row.content).map((song) => ({ date: row.date, title: song.name })),
    );
  return (
    <PlaybackWorkspace
      musician={musician}
      calendar={calendar}
      scope={JSON.stringify([church, musician ? "musician" : auth.email])}
    />
  );
}

export function PlaybackPanel({
  year = new Date().getFullYear(),
}: {
  inline?: boolean;
  year?: number;
}) {
  return (
    <>
      <PlaybackMobileTip />
      <PlaybackAccess musicianChildren={<Workspace key="monitor" musician year={year} />}>
        <Workspace key="admin" year={year} />
      </PlaybackAccess>
    </>
  );
}
