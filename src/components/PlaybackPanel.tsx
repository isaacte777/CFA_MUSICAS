import { MixinConsolePanel } from '@/components/MixinConsolePanel';
import '@/components/playback-control.css';

export function PlaybackPanel({ inline = false }: { inline?: boolean }) {
  return <MixinConsolePanel />;
}
