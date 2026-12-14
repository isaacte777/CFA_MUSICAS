import { PlaybackAccess } from "@/components/PlaybackAccess";
import { PlaybackWorkspace } from "@/components/PlaybackWorkspace";

export function PlaybackPanel(_props: { inline?: boolean }) {
  return (
    <PlaybackAccess musicianChildren={<PlaybackWorkspace key="monitor" musician />}>
      <PlaybackWorkspace key="admin" />
    </PlaybackAccess>
  );
}
