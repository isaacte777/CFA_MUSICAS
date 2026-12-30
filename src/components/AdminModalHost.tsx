import { useState, type MouseEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { AdminDialog } from './AdminDialog';
import { AnnouncementManager } from './AnnouncementManager';
import { Button } from '@/components/ui/button';
import { useAdminAuth } from './AdminAuthProvider';
import { useDialog } from '@/lib/use-dialog';
import { useBackPanel } from '@/lib/use-back-panel';

/** Opens the administrator sign-in as a floating window when the header "Administrar" link is pressed. */
export function AdminModalHost({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [announcementsOpen, setAnnouncementsOpen] = useState(false);
  const auth = useAdminAuth();
  const adminBack = useBackPanel(open, setOpen);
  const announcementsBack = useBackPanel(announcementsOpen, setAnnouncementsOpen);
  function capture(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element) || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (event.target.closest('a.message-btn')) {
      event.preventDefault();
      if (auth.isSuperAdmin) announcementsBack.show();
      return;
    }
    if (!event.target.closest('a.admin-btn')) return;
    event.preventDefault();
    adminBack.show();
  }
  return <div className="admin-modal-host" onClickCapture={capture}>
    {children}
    {open && <AdminModal onClose={adminBack.hide} />}
    {announcementsOpen && auth.isSuperAdmin && <AnnouncementModal onClose={announcementsBack.hide} />}
  </div>;
}

function AdminModal({ onClose }: { onClose: () => void }) {
  const ref = useDialog(onClose);
  return <div className="overlay admin-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={ref} className="admin-modal" role="dialog" aria-modal="true" aria-label="Acceso de administrador"><AdminDialog onClose={onClose} initialMode="musician" /></div>
  </div>;
}

function AnnouncementModal({ onClose }: { onClose: () => void }) {
  const ref = useDialog(onClose);
  return <div className="overlay announcement-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={ref} className="announcement-dialog" role="dialog" aria-modal="true" aria-labelledby="announcement-manager-title">
      <Button variant="source" size="source" type="button" className="announcement-close" aria-label="Cerrar mensajes" onClick={onClose}>
        <X className="icon" />
      </Button>
      <AnnouncementManager />
    </div>
  </div>;
}
