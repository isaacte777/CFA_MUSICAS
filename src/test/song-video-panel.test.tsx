import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SongVideoPanel } from '@/components/SongVideoPanel';

afterEach(cleanup);

describe('Video presentation', () => {
  it('opens expanded and visible without requiring user action', () => {
    render(<SongVideoPanel video="test-video" name="Fue por amor" />);
    expect(screen.getByRole('button', { name: 'Ocultar video' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Achicar video' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Ampliar video' })).toBeNull();
  });

  it('preserves the player and its source through manual compact, hidden and restored states', () => {
    render(<SongVideoPanel video="test-video" name="Fue por amor" />);
    const player = screen.getByTitle('Video de Fue por amor');
    fireEvent.click(screen.getByRole('button', { name: 'Achicar video' }));
    expect(screen.getByRole('button', { name: 'Ampliar video' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar video' }));
    expect(screen.getByRole('button', { name: 'Mostrar video' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTitle('Video de Fue por amor')).toBe(player);
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar video' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar video' }));
    expect(screen.getByTitle('Video de Fue por amor')).toBe(player);
    expect(player).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/test-video?rel=0');
    expect(screen.getByRole('button', { name: 'Achicar video' })).toBeEnabled();
  });
});