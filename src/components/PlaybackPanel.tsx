import { PlaybackAccess } from "@/components/PlaybackAccess";
import { PlaybackWorkspace } from "@/components/PlaybackWorkspace";

import { useQuery } from "@tanstack/react-query";
import { useAdminAuth } from "./AdminAuthProvider";
import { servicesOptions } from "@/lib/services-query";
import { serviceSongs, isServicePublished } from "@/lib/cfa-data";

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
    <PlaybackAccess musicianChildren={<Workspace key="monitor" musician year={year} />}>
      <Workspace key="admin" year={year} />
    </PlaybackAccess>
  );
}
