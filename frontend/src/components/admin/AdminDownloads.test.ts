import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminDownloads from './AdminDownloads.svelte';
import type { AdminModReleases, AdminModVersion, DiscordRole, ModVersionDetail } from '../../lib/admin';
import { answerConfirm } from '../../lib/state.svelte';

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as unknown as Response;
}

function actionOf(call: unknown[]): string {
  return new URL(String(call[0]), 'http://localhost').searchParams.get('action') ?? '';
}

function bodyOf(action: string): unknown {
  const call = fetchMock.mock.calls.find((c) => actionOf(c) === action);
  return call ? JSON.parse(call[1].body) : undefined;
}

async function sent(action: string): Promise<unknown> {
  await vi.waitFor(() => expect(fetchMock.mock.calls.map(actionOf)).toContain(action));
  return bodyOf(action);
}

function version(id: number, number: string, status: AdminModVersion['status'], notes = ''): AdminModVersion {
  return {
    id,
    version: number,
    base_label: '1.1',
    notes,
    status,
    file_count: 12,
    total_bytes: 2_000_000_000,
    download_bytes: 180 * 1024 * 1024,
    created_at: '2026-12-09 21:00:00',
    published_at: status === 'draft' ? null : '2026-12-09 21:05:00',
    discord_error: null,
    internal_note: '',
    publish_at: null,
    publish_quiet: false,
    standalone: false,
    base_bytes: null,
  };
}

const detail: ModVersionDetail = {
  stored_bytes: 90 * 1024 * 1024,
  own_bytes: 0,
  installs: { new: 3, update: 14 },
  compared_with: { id: 4, version: '0.4.0', channel: 'Testing' },
  files: {
    changed: [{ path: 'Units/WLF.e4p', size: 2048, old_size: 1024 }],
    added: [{ path: 'Sounds/gong.wav', size: 4096 }],
    removed: [],
  },
};

async function openVersion(number: string): Promise<void> {
  await screen.findByText('Mirco');
  const row = [...document.querySelectorAll<HTMLElement>('tr, .draft')].find((node) => node.textContent?.includes(number))!;
  await fireEvent.click(within(row).getByRole('button', { name: 'Bearbeiten' }));
  await screen.findByRole('heading', { name: number });
}

let releases: AdminModReleases;
let roles: DiscordRole[];

beforeEach(() => {
  releases = {
    enabled: true,
    store: { files: 496, bytes: 63 * 1024 * 1024 },
    uploads: 0,
    mod_names: { AUBPlus: 'Auenburg+' },
    channels: [
      { id: 1, mod_id: 'AUBPlus', name: 'Stabil', public: true, codes: [], discord_role_id: null, versions: [version(3, '0.4.0', 'published')] },
      {
        id: 2,
        mod_id: 'AUBPlus',
        name: 'Testing',
        public: false,
        codes: [{ id: 7, label: 'Mirco', created_at: '2026-12-02 10:00:00', last_used_at: null }],
        discord_role_id: null,
        versions: [version(6, '0.4.2', 'draft'), version(5, '0.4.1', 'published', '# Neu\n- Busbahnhof'), version(4, '0.4.0', 'published')],
      },
    ],
  };
  roles = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) => {
    const action = actionOf([url]);
    if (action === 'admin_mod_releases') return Promise.resolve(jsonResponse(200, releases));
    if (action === 'admin_mod_version_detail') return Promise.resolve(jsonResponse(200, detail));
    if (action === 'admin_discord_roles') return Promise.resolve(jsonResponse(200, { roles }));
    if (action === 'admin_mod_code_create') return Promise.resolve(jsonResponse(200, { ok: true, code: 'K7QM-2XPA-9DFR' }));
    return Promise.resolve(jsonResponse(200, { ok: true }));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Downloads in der Zentrale', () => {
  it('zeigt Mod, Entwurf, Kanäle und Codes', async () => {
    render(AdminDownloads, { key: 'geheim' });

    await screen.findByRole('heading', { name: 'Auenburg+' });
    expect(screen.getByText(/Entwurf/).textContent).toContain('0.4.2 für Beta');
    expect(screen.getAllByRole('switch').map((node) => node.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    expect(screen.getByText('Mirco')).toBeTruthy();
    expect(screen.getByText('noch nie')).toBeTruthy();
    expect(screen.getByText('auch in Stable')).toBeTruthy();
  });

  it('veröffentlicht einen Entwurf aus dem Hub', async () => {
    render(AdminDownloads, { key: 'geheim' });
    await screen.findByText(/Entwurf/);

    await fireEvent.click(screen.getByRole('button', { name: 'Veröffentlichen' }));

    expect(await sent('admin_mod_version_status')).toEqual({ operator_key: 'geheim', version_id: 6, status: 'published', quiet: false });
  });

  it('erzeugt einen benannten Code und zeigt ihn einmal', async () => {
    render(AdminDownloads, { key: 'geheim' });
    await screen.findByText('Mirco');

    await fireEvent.input(screen.getByLabelText('Name für den neuen Code in Beta'), { target: { value: 'Tim' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Code erzeugen' }));

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Code für Tim: K7QM-2XPA-9DFR');
    expect(bodyOf('admin_mod_code_create')).toEqual({ operator_key: 'geheim', channel_id: 2, label: 'Tim' });
  });

  it('sperrt einen Code erst nach Rückfrage', async () => {
    render(AdminDownloads, { key: 'geheim' });
    await screen.findByText('Mirco');

    await fireEvent.click(screen.getByRole('button', { name: 'Sperren' }));
    expect(fetchMock.mock.calls.map(actionOf)).not.toContain('admin_mod_code_delete');
    answerConfirm(true);

    expect(await sent('admin_mod_code_delete')).toEqual({ operator_key: 'geheim', code_id: 7 });
  });

  it('wählt die Discord-Rolle aus der Liste des Servers', async () => {
    roles = [{ id: '123456789012345678', name: 'Tester' }];
    render(AdminDownloads, { key: 'geheim' });

    const select = await screen.findByLabelText('Discord-Rolle für Beta');
    await fireEvent.change(select, { target: { value: '123456789012345678' } });

    expect(await sent('admin_mod_channel_update')).toEqual({ operator_key: 'geheim', channel_id: 2, discord_role_id: '123456789012345678' });
  });

  it('nimmt ohne Bot die Rollen-ID von Hand', async () => {
    render(AdminDownloads, { key: 'geheim' });

    const input = await screen.findByLabelText('Discord-Rolle (ID) für Beta');
    await fireEvent.input(input, { target: { value: '123456789012345678' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

    expect(await sent('admin_mod_channel_update')).toEqual({ operator_key: 'geheim', channel_id: 2, discord_role_id: '123456789012345678' });
  });

  it('befördert eine Testversion nach Stabil', async () => {
    render(AdminDownloads, { key: 'geheim' });
    await screen.findByText('Mirco');

    await fireEvent.click(screen.getByRole('button', { name: 'Nach Stable' }));
    answerConfirm(true);

    expect(await sent('admin_mod_version_copy')).toEqual({ operator_key: 'geheim', version_id: 5, channel_id: 1, quiet: false });
  });

  it('ändert Hinweise mit Vorschau', async () => {
    render(AdminDownloads, { key: 'geheim' });
    await openVersion('0.4.1');
    const preview = screen.getByLabelText('Vorschau');
    expect(within(preview).getByRole('heading', { name: 'Neu' })).toBeTruthy();
    expect(within(preview).getByText('Busbahnhof')).toBeTruthy();

    await fireEvent.input(screen.getByLabelText('Versionshinweise'), { target: { value: '# Behoben\n- WLF' } });
    expect(within(preview).getByRole('heading', { name: 'Behoben' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Hinweise speichern' }));

    expect(await sent('admin_mod_version_notes')).toEqual({ operator_key: 'geheim', version_id: 5, notes: '# Behoben\n- WLF' });
  });

  it('zeigt geänderte Dateien und filtert sie', async () => {
    render(AdminDownloads, { key: 'geheim' });
    await openVersion('0.4.1');

    expect(await screen.findByText('Units/WLF.e4p')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Neu 1' }));
    expect(screen.getByText('Sounds/gong.wav')).toBeTruthy();
    await fireEvent.input(screen.getByLabelText('Dateien filtern'), { target: { value: 'wlf' } });
    expect(screen.getByText('Keine Datei gefunden.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Entwurf' })).toBeNull();
  });

  it('plant einen Entwurf und verliert Ungespeichertes nicht ohne Rückfrage', async () => {
    render(AdminDownloads, { key: 'geheim' });
    await openVersion('0.4.2');

    await fireEvent.input(screen.getByLabelText('Automatisch veröffentlichen'), { target: { value: '2027-01-02T05:00' } });
    await fireEvent.change(screen.getByLabelText('Kanal'), { target: { value: '1' } });
    await fireEvent.click(await screen.findByLabelText('Ohne Meldung bei Discord'));

    await fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    answerConfirm(false);
    await fireEvent.click(await screen.findByRole('button', { name: 'Entwurf speichern' }));
    expect(await sent('admin_mod_version_update')).toEqual({
      operator_key: 'geheim',
      version_id: 6,
      version: '0.4.2',
      channel_id: 1,
      publish_at: '2027-01-02T05:00',
      publish_quiet: true,
    });
  });

  it('erlaubt die Installation ohne AUBMP erst nach Rückfrage', async () => {
    render(AdminDownloads, { key: 'geheim' });
    await openVersion('0.4.1');

    await fireEvent.click(screen.getByRole('switch', { name: 'Erlaubt' }));
    answerConfirm(false);
    await vi.waitFor(() => expect(screen.getByRole('switch', { name: 'Erlaubt' })).toHaveProperty('disabled', false));
    expect(bodyOf('admin_mod_version_update')).toBeUndefined();

    await fireEvent.click(screen.getByRole('switch', { name: 'Erlaubt' }));
    answerConfirm(true);
    expect(await sent('admin_mod_version_update')).toEqual({ operator_key: 'geheim', version_id: 5, standalone: true });
  });

  it('legt einen Kanal an und benennt die Mod um', async () => {
    render(AdminDownloads, { key: 'geheim' });
    await screen.findByText('Mirco');

    await fireEvent.click(screen.getByRole('button', { name: 'Kanal anlegen' }));
    await fireEvent.input(screen.getByLabelText('Name des neuen Kanals'), { target: { value: 'Beta' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Anlegen' }));
    expect(await sent('admin_mod_channel_create')).toEqual({ operator_key: 'geheim', mod_id: 'AUBPlus', name: 'Beta' });

    const head = screen.getByRole('heading', { name: 'Auenburg+' }).parentElement!;
    await fireEvent.click(within(head).getByRole('button', { name: 'Umbenennen' }));
    const form = screen.getByLabelText('Anzeigename').closest('form')!;
    await fireEvent.input(within(form).getByLabelText('Anzeigename'), { target: { value: 'Auenburg Plus' } });
    await fireEvent.click(within(form).getByRole('button', { name: 'Speichern' }));
    expect(await sent('mods_put')).toEqual({ operator_key: 'geheim', mod_id: 'AUBPlus', name: 'Auenburg Plus' });
  });

  it('löscht eine Version erst nach Rückfrage', async () => {
    render(AdminDownloads, { key: 'geheim' });
    await screen.findByText('Mirco');

    const row = screen.getByText('0.4.1').closest('tr')!;
    await fireEvent.click(within(row).getByRole('button', { name: 'Löschen' }));
    expect(fetchMock.mock.calls.map(actionOf)).not.toContain('admin_mod_version_delete');
    answerConfirm(true);

    expect(await sent('admin_mod_version_delete')).toEqual({ operator_key: 'geheim', version_id: 5 });
  });

  it('sendet eine fehlgeschlagene Discord-Meldung erneut', async () => {
    releases.channels[0].versions[0].discord_error = 'Discord antwortet 503';
    render(AdminDownloads, { key: 'geheim' });

    await screen.findByText(/Discord-Meldung fehlgeschlagen: Discord antwortet 503/);
    await fireEvent.click(screen.getByRole('button', { name: 'Erneut senden' }));

    expect(await sent('admin_mod_version_announce')).toEqual({ operator_key: 'geheim', version_id: 3 });
  });
});
