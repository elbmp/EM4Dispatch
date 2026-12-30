import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, expect, it, vi } from 'vitest';
import AdminHandbook from './AdminHandbook.svelte';
import { answerConfirm, app } from '../../lib/state.svelte';

const draft = (id: number, status: string, updated_at: string): Record<string, unknown> => ({
  id, status, updated_at, version: '0.7.0', article: `a${id}`, title: `Artikel ${id}`, author: 'Team', note: 'Notiz', comment: '', base: '', mine: false,
});

function server(role: 'admin' | 'editor'): number[] {
  const published: number[] = [];
  let drafts = [draft(1, 'review', '2026-12-30 09:00:00'), draft(2, 'draft', '2026-12-30 09:10:00'), draft(3, 'review', '2026-12-30 09:20:00'), draft(4, 'review', '2026-12-30 09:30:00')];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: { body: string }) => {
    const { draft_id: id } = JSON.parse(init.body) as { draft_id?: number };
    if (!url.includes('admin_handbook_draft')) return new Response(JSON.stringify({ version: '0.7.0', versions: [{ version: '0.7.0', channel: 'Testing' }], groups: [], anchors: [], drafts, history: [] }));
    if (id === 3) return new Response(JSON.stringify({ error: 'Das Ziel fehlt.' }), { status: 422 });
    published.push(id!);
    drafts = drafts.filter((entry) => entry.id !== id);
    return new Response('{}');
  }));
  render(AdminHandbook, { key: '', role, onedit: () => {} });
  return published;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('gibt alle wartenden Entwürfe frei und nennt die abgelehnten', async () => {
  const published = server('admin');
  await fireEvent.click(await screen.findByRole('button', { name: /Entwürfe/ }));
  await fireEvent.click(screen.getByRole('button', { name: 'Alle freigeben' }));
  await waitFor(() => expect(app.confirmDialog?.message).toContain('3 Entwürfe'));
  expect(published).toEqual([]);
  answerConfirm(true);
  expect((await screen.findByRole('alert')).textContent).toBe('Nicht freigegeben: „Artikel 3“: Das Ziel fehlt.');
  expect(published).toEqual([1, 4]);
  expect(screen.getByText('Artikel 2')).toBeTruthy();
});

it('zeigt den Knopf nur Admins', async () => {
  server('editor');
  await fireEvent.click(await screen.findByRole('button', { name: /Entwürfe/ }));
  expect(screen.queryByRole('button', { name: 'Alle freigeben' })).toBeNull();
});
