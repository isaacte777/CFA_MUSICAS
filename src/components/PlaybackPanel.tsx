import { PlaybackAccess } from '@/components/PlaybackAccess';
import '@/components/playback-control.css';

export function PlaybackPanel({ inline = false }: { inline?: boolean }) {
  return (
    <PlaybackAccess
      musicianChildren={<></>}
    >
      <></>
    </PlaybackAccess>
  );
}
