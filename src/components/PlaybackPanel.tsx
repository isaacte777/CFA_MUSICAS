import { ShieldCheck } from 'lucide-react';
import { PlaybackAccess } from '@/components/PlaybackAccess';
import { MixinConsolePanel } from '@/components/MixinConsolePanel';
import '@/components/playback-control.css';

export function PlaybackPanel({ inline = false }: { inline?: boolean }) {
  return (
    <PlaybackAccess
      musicianChildren={
        <>
          {!inline && (
            <div className="pb-page-intro">
              <div>
                <p className="pb-eyebrow">CFA ARTES · MIXIN</p>
                <h2>Mixing Station</h2>
              </div>
            </div>
          )}
          <MixinConsolePanel />
        </>
      }
    >
      <>
        {!inline && (
          <div className="pb-page-intro">
            <div>
              <p className="pb-eyebrow">CFA ARTES · MIXIN</p>
              <h2>Mixing Station</h2>
              <p>Control de Consolas y Mezcla</p>
            </div>
            <span className="pb-admin-badge"><ShieldCheck className="icon" />Administrador</span>
          </div>
        )}

        <MixinConsolePanel />
      </>
    </PlaybackAccess>
  );
}
