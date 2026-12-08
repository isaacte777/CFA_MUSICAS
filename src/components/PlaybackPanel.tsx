import { PlaybackAccess } from '@/components/PlaybackAccess';
import { MixinConsolePanel } from '@/components/MixinConsolePanel';
import '@/components/playback-control.css';

export function PlaybackPanel({ inline = false }: { inline?: boolean }) {
  return (
    <PlaybackAccess
      musicianChildren={<MixinConsolePanel />}
    >
      <MixinConsolePanel />
    </PlaybackAccess>
  );
}
