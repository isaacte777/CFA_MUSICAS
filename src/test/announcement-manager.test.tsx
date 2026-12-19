import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnnouncementManager } from '@/components/AnnouncementManager';

const mocks = vi.hoisted(() => ({ list: vi.fn(), save: vi.fn(), remove: vi.fn() }));
vi.mock('@/lib/announcements', () => ({
  listAnnouncements: mocks.list,
  saveAnnouncement: mocks.save,
  deleteAnnouncement: mocks.remove,
}));

describe('Announcement manager save errors', () => {
  beforeEach(() => {
    mocks.list.mockResolvedValue([]);
    mocks.save.mockReset();
  });
  afterEach(cleanup);

  async function submitNotice() {
    render(<AnnouncementManager />);
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Ensayo' } });
    fireEvent.change(screen.getByLabelText('Mensaje'), { target: { value: 'Ensayo el sábado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar aviso' }));
  }

  it('explains when the announcements table is not configured', async () => {
    mocks.save.mockRejectedValue({ code: 'PGRST205', message: "Could not find the table 'public.announcements' in the schema cache" });

    await submitNotice();

    expect(await screen.findByRole('alert')).toHaveTextContent('La tabla de avisos no está configurada en Supabase');
  });

  it('explains when database permissions reject publishing', async () => {
    mocks.save.mockRejectedValue({ code: '42501', message: 'new row violates row-level security policy' });

    await submitNotice();

    expect(await screen.findByRole('alert')).toHaveTextContent('Verifica en Supabase que tu cuenta tenga los permisos de Owner');
  });
});
