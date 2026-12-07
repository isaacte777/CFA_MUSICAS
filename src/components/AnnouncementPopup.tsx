import { useEffect, useState } from 'react';
import { Info, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { listAnnouncements, recordView, shouldShow, viewCount, type Announcement } from '@/lib/announcements';
import '@/components/announcements.css';

/** Shows active announcements over the page once per visit, honouring each one's display mode. */
export function AnnouncementPopup() {
  const [queue, setQueue] = useState<Announcement[]>([]);
  useEffect(() => {
    let cancelled = false;
    const visitKey = 'cfa-announcements-visit';
    listAnnouncements(true).then(items => {
      if (cancelled) return;
      const due = items.filter(a => shouldShow(a, viewCount(localStorage, a)));
      // Count one view per visit (tab session), not per re-render or route change.
      if (!sessionStorage.getItem(visitKey)) {
        due.forEach(a => recordView(localStorage, a));
        sessionStorage.setItem(visitKey, '1');
        setQueue(due);
      }
    }).catch(() => { /* table missing or offline: show nothing */ });
    return () => { cancelled = true; };
  }, []);
  const current = queue[0];
  if (!current) return null;
  const close = () => setQueue(q => q.slice(1));
  return <div className="overlay announcement-overlay" onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="login-card announcement-card" role="dialog" aria-modal="true" aria-labelledby="announcement-title">
      <Button variant="source" size="source" type="button" className="close-btn" aria-label="Cerrar aviso" onClick={close}><X className="icon" /></Button>
      <div className="login-logo"><Info className="icon" /></div>
      <h2 id="announcement-title">{current.title}</h2>
      <p className="announcement-body">{current.body}</p>
      <Button variant="source" size="source" className="primary-btn wide" onClick={close}>Entendido</Button>
    </div>
  </div>;
}
