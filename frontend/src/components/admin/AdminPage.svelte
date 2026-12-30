<script lang="ts">
  import { onMount } from 'svelte';
  import AdminHandbook from './AdminHandbook.svelte';
  import AdminDownloads from './AdminDownloads.svelte';
  import AdminInstalls from './AdminInstalls.svelte';
  import AdminLog from './AdminLog.svelte';
  import AdminMods from './AdminMods.svelte';
  import AdminSessions from './AdminSessions.svelte';
  import AdminStatistics from './AdminStatistics.svelte';
  import ConfirmDialog from '../ConfirmDialog.svelte';
  import FaIcon from '../FaIcon.svelte';
  import logo from '../../assets/logo.svg';
  import evening from '../../assets/elbstadt-abend.webp';
  import {
    adminLogout,
    discordLoginUrl,
    fetchAdminWhoami,
    loadOperatorKey,
    operatorPost,
    OperatorKeyError,
    onSessionExpired,
    saveOperatorKey,
  } from '../../lib/admin';
  import {
    BookOpen,
    ChartNoAxesCombined,
    ChevronDown,
    Discord,
    Download,
    FileText,
    Map as MapIcon,
    RadioTower,
    Upload,
  } from '../../lib/fontawesome-icons';
  import { app, setColorMode } from '../../lib/state.svelte';

  const allGroups = [
    {
      label: 'Mods',
      tabs: [
        { id: 'downloads', label: 'Versionen', icon: Upload, about: 'Versionen freigeben, Hinweise ändern und Zugänge vergeben.' },
        { id: 'installs', label: 'Downloads', icon: Download, about: 'Wie oft Mod und Hub geladen werden.' },
        { id: 'mods', label: 'Namen und Karten', icon: MapIcon, about: 'Anzeigename, Kartenbild und Straßennetz je Mod.' },
      ],
    },
    {
      label: 'Leitstelle',
      tabs: [
        { id: 'statistics', label: 'Statistik', icon: ChartNoAxesCombined, about: 'Runden, Einsätze und Alarme, ohne Namen.' },
        { id: 'sessions', label: 'Sitzungen', icon: RadioTower, about: 'Runden, die gerade auf dem Server liegen.' },
        { id: 'log', label: 'Logs', icon: FileText, about: 'Protokolle des Hubs und Absturzberichte.' },
      ],
    },
    {
      label: 'Website',
      tabs: [{ id: 'handbook', label: 'Handbuch', icon: BookOpen, about: 'Artikel bearbeiten, Entwürfe prüfen und freigeben.' }],
    },
  ] as const;
  const tabs = allGroups.flatMap((group) => [...group.tabs]);

  type TabId = (typeof tabs)[number]['id'];

  function tabFromHash(): TabId {
    // Der Reiter hieß früher Messwerte, alte Lesezeichen landen trotzdem richtig.
    const id = location.hash === '#metrics' ? 'statistics' : location.hash.replace('#', '');
    return tabs.some((tab) => tab.id === id) ? (id as TabId) : 'downloads';
  }

  const LOGIN_ERRORS: Record<string, string> = {
    denied: 'Dein Discord-Konto hat keine Betreiberrechte.',
    failed: 'Die Anmeldung mit Discord hat nicht geklappt. Bitte noch einmal versuchen.',
  };

  let key = $state(loadOperatorKey());
  let user = $state<{ name: string } | null>(null);
  let role = $state<'admin' | 'editor'>('admin');
  let discord = $state(false);
  let handbook = $state(false);
  let ready = $state(false);
  let showKey = $state(false);
  let input = $state('');
  let error = $state('');
  let checking = $state(false);
  let tab = $state<TabId>(tabFromHash());
  // Mit Discord-Sitzung bleibt der Schlüssel leer, der Server erkennt das Cookie.
  const signedIn = $derived(user !== null || key !== '');
  const groups = $derived(allGroups.filter((group) => (group.label === 'Website' ? handbook : role === 'admin')));
  const shownTab = $derived<TabId>(role === 'editor' ? 'handbook' : tab === 'handbook' && !handbook ? 'downloads' : tab);
  // Der Editor braucht die ganze Breite.
  let editing = $state(false);
  const current = $derived(tabs.find((entry) => entry.id === shownTab) ?? tabs[0]);
  const onWebsite = /^(www\.)?elbmp\.de$/.test(location.hostname);

  // Dieselbe Wahl wie auf der Website, dort heißt der Schlüssel seit dem Handbuch so.
  const SITE_THEME = 'handbuchFarbe';
  const siteTheme = localStorage.getItem(SITE_THEME);
  if (siteTheme) setColorMode(siteTheme === 'dunkel' ? 'dark' : 'light');

  function toggleTheme(): void {
    const dark = app.colorMode !== 'dark';
    setColorMode(dark ? 'dark' : 'light');
    localStorage.setItem(SITE_THEME, dark ? 'dunkel' : 'hell');
  }

  async function init(): Promise<void> {
    const login = new URLSearchParams(location.search).get('login');
    if (login !== null) {
      error = LOGIN_ERRORS[login] ?? '';
      history.replaceState(null, '', location.pathname + location.hash);
    }
    const who = await fetchAdminWhoami();
    user = who.user;
    role = who.role;
    discord = who.discord;
    handbook = who.handbook;
    ready = true;
    if (!user && key) await check(key);
  }

  async function logout(): Promise<void> {
    await adminLogout().catch(() => undefined);
    user = null;
  }

  // Ein Abruf prüft den Schlüssel, bevor die Bereiche ihn benutzen; sonst
  // zählt ein Tippfehler in jedem Bereich als eigener Fehlversuch.
  async function check(candidate: string): Promise<void> {
    checking = true;
    error = '';
    try {
      await operatorPost('admin_mods', candidate);
      key = candidate;
      saveOperatorKey(candidate);
    } catch (cause) {
      error = (cause as Error).message;
      if (cause instanceof OperatorKeyError) forget();
    } finally {
      checking = false;
    }
  }

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    const candidate = input.trim();
    input = '';
    if (candidate) void check(candidate);
  }

  function forget(): void {
    key = '';
    saveOperatorKey('');
  }

  function select(id: TabId): void {
    tab = id;
    editing = false;
    history.replaceState(null, '', `#${id}`);
  }

  onMount(() => {
    onSessionExpired(() => {
      user = null;
      error = 'Deine Anmeldung ist abgelaufen oder die Betreiberrechte fehlen. Bitte neu anmelden.';
    });
    void init();
    const onHashChange = (): void => {
      tab = tabFromHash();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      onSessionExpired(null);
    };
  });
</script>

<header class="bar">
  <a class="brand" href={onWebsite ? '/' : '../'}><img src={logo} alt="Elbstadt Modifikation" /></a>
  <span class="area">Verwaltung</span>
  <nav class="links" aria-label="Andere Seiten">
    <a href={onWebsite ? '/' : 'https://elbmp.de'}>Website</a>
    <a href={onWebsite ? 'https://lst.elbmp.de' : '../'}>Leitstelle</a>
  </nav>
  <button class="onblue round" title={app.colorMode === 'dark' ? 'Helle Ansicht' : 'Dunkle Ansicht'} aria-label="Dunkle Ansicht" aria-pressed={app.colorMode === 'dark'} onclick={toggleTheme}>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {#if app.colorMode === 'dark'}
        <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />
      {:else}
        <circle cx="12" cy="12" r="4" /><path
          d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
        />
      {/if}
    </svg>
  </button>
  {#if signedIn}
    <button class="onblue account" popovertarget="account"><i aria-hidden="true">{(user?.name ?? 'S')[0]!.toUpperCase()}</i><span>{user?.name ?? 'Schlüssel'}</span><FaIcon icon={ChevronDown} size={12} /></button>
    <div id="account" class="menu" popover>
      <p><b>{user?.name ?? 'Betreiberschlüssel'}</b>{user ? (role === 'admin' ? 'Admin, angemeldet mit Discord' : 'Handbuch-Team, angemeldet mit Discord') : 'Nur für diesen Tab gemerkt'}</p>
      <button onclick={user ? logout : forget}>{user ? 'Abmelden' : 'Schlüssel vergessen'}</button>
    </div>
  {/if}
</header>

<div class="shell" class:gate={ready && !signedIn} class:open={signedIn && !editing} class:wide={editing}>
{#if signedIn && !editing}
  <nav aria-label="Bereiche">
    {#each groups as group (group.label)}
      <div class="group">
        <h2>{group.label}</h2>
        {#each group.tabs as entry (entry.id)}
          <button class="tab" aria-current={shownTab === entry.id ? 'page' : undefined} onclick={() => select(entry.id)}>
            <FaIcon icon={entry.icon} size={17} />{entry.label}
          </button>
        {/each}
      </div>
    {/each}
  </nav>
{/if}
<main class="admin">
  {#if ready && !signedIn}
    <section class="login">
      <h1>Anmelden</h1>
      <p>Versionen, Downloads, Handbuch und Leitstelle. Zugang hat nur das Team.</p>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      {#if discord}
        <a class="discord" href={discordLoginUrl()}><FaIcon icon={Discord} size={20} />Mit Discord anmelden</a>
        {#if !showKey}
          <p class="fallback">
            Discord geht gerade nicht?
            <button class="link" onclick={() => (showKey = true)}>Mit Betreiberschlüssel anmelden</button>
          </p>
        {/if}
      {/if}
      {#if !discord || showKey}
        <form class="key-form" onsubmit={submit}>
          <label>
            <span>Betreiber-Schlüssel</span>
            <input type="password" bind:value={input} autocomplete="off" spellcheck="false" />
          </label>
          <button type="submit" class="primary" disabled={!input.trim() || checking}>Anmelden</button>
          <p>Der Schlüssel steht in der Backend-Konfiguration als OPERATOR_KEY. Er wird nur für diesen Tab gemerkt.</p>
        </form>
      {/if}
    </section>
    <img class="view" src={evening} alt="" width="1280" height="960" />
  {/if}

  {#if error && signedIn}<p class="error" role="alert">{error}</p>{/if}

  {#if signedIn}
    {#if !editing}
      <div class="title">
        <h1>{current.label}</h1>
        <p>{current.about}</p>
      </div>
    {/if}
    {#if shownTab === 'handbook'}
      <AdminHandbook {key} {role} onedit={(open) => (editing = open)} />
    {:else if tab === 'mods'}
      <AdminMods {key} />
    {:else if tab === 'downloads'}
      <AdminDownloads {key} />
    {:else if tab === 'installs'}
      <AdminInstalls {key} />
    {:else if tab === 'sessions'}
      <AdminSessions {key} />
    {:else if tab === 'statistics'}
      <AdminStatistics {key} />
    {:else}
      <AdminLog {key} />
    {/if}
  {/if}
</main>
</div>

{#if app.confirmDialog}
  <ConfirmDialog />
{/if}

<style>
  .bar {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 24px;
    background: var(--brand);
    color: #fff;
  }
  .brand {
    display: flex;
  }
  .brand img {
    height: 38px;
  }
  .area {
    margin-right: auto;
    padding-left: 14px;
    border-left: 1px solid rgb(255 255 255 / 30%);
    font-weight: 600;
  }
  .links {
    position: static;
    display: flex;
    gap: 4px;
  }
  .links a {
    padding: 7px 12px;
    border-radius: var(--radius-sm);
    color: #d3dce4;
    font-weight: 600;
    text-decoration: none;
  }
  .links a:hover {
    background: rgb(255 255 255 / 12%);
    color: #fff;
  }
  .onblue {
    border-color: transparent;
    background: transparent;
    color: #fff;
  }
  .onblue:hover {
    border-color: transparent !important;
    background: rgb(255 255 255 / 14%) !important;
  }
  .onblue svg {
    width: 20px;
    height: 24px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .round {
    justify-content: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border-radius: 50%;
  }
  .account {
    gap: 10px;
    height: 40px;
    padding: 0 12px 0 5px;
    border-radius: 20px;
    background: rgb(255 255 255 / 9%);
    font-weight: 600;
  }
  .account i {
    width: 30px;
    border-radius: 50%;
    background: #5865f2;
    font-style: normal;
    line-height: 30px;
  }
  .menu {
    position: fixed;
    inset: 64px 24px auto auto;
    min-width: 250px;
    margin: 0;
    padding: 8px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--text);
    box-shadow: 0 16px 44px rgb(0 0 0 / 34%);
    opacity: 0;
    transform: translateY(-6px);
    transition:
      opacity 150ms ease,
      transform 150ms cubic-bezier(0.23, 1, 0.32, 1),
      display 150ms allow-discrete;
  }
  .menu:popover-open {
    opacity: 1;
    transform: none;
    @starting-style {
      opacity: 0;
      transform: translateY(-6px);
    }
  }
  .menu p {
    display: grid;
    margin: 0 0 8px;
    padding: 6px 10px 12px;
    border-bottom: 1px solid var(--border);
    font-size: 15px;
    color: var(--text-dim);
  }
  .menu b {
    font-size: 17px;
    color: var(--text);
  }
  .menu button {
    justify-content: flex-start;
    width: 100%;
    border-color: transparent;
    background: none;
  }
  .menu button:hover {
    background: var(--bg-raised);
  }
  .shell {
    box-sizing: border-box;
    width: 100%;
    max-width: 1440px;
    margin: 0 auto;
    padding: 28px 24px 56px;
  }
  .shell.wide {
    max-width: none;
    padding: 16px 24px 24px;
  }
  .shell.open {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr);
    align-items: start;
    gap: 32px;
  }
  nav {
    position: sticky;
    top: 86px;
    display: grid;
    gap: 22px;
  }
  .group {
    display: grid;
    gap: 3px;
  }
  .group h2 {
    margin: 0 0 4px 12px;
    font-size: 14px;
    font-weight: 600;
    color: var(--text-dim);
  }
  .tab {
    justify-content: flex-start;
    gap: 11px;
    padding: 9px 12px;
    border-color: transparent;
    font-weight: 600;
  }
  .tab[aria-current] {
    background: var(--selected);
    color: #fff;
  }
  .admin {
    display: flex;
    flex-direction: column;
    gap: 18px;
    min-width: 0;
  }
  h1 {
    margin: 0;
    font-size: 30px;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }
  .title p {
    margin: 4px 0 0;
    color: var(--text-dim);
  }
  @media (max-width: 900px) {
    .shell {
      padding: 16px 16px 40px;
    }
    .shell.open {
      grid-template-columns: minmax(0, 1fr);
      gap: 20px;
    }
    nav {
      position: static;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .bar {
      gap: 10px;
      padding: 10px 16px;
    }
    .area,
    .account span,
    .account :global(svg),
    .links a:first-child {
      display: none;
    }
    .account {
      padding-right: 5px;
    }
    .menu {
      right: 16px;
    }
    .group {
      min-width: 0;
      align-content: start;
    }
    .group h2 {
      margin-left: 8px;
    }
    .tab {
      gap: 8px;
      min-width: 0;
      padding: 9px 8px;
      font-size: 15px;
    }
    .brand {
      margin-right: auto;
    }
    .brand img {
      height: 30px;
    }
  }
  .shell.gate {
    display: grid;
    max-width: none;
    /* Die Kopfzeile ist 60 px hoch. */
    height: calc(100dvh - 60px);
    min-height: 520px;
    padding: 0;
  }
  .gate .admin {
    display: grid;
    grid-template-columns: minmax(400px, 34%) minmax(0, 1fr);
    gap: 0;
    min-height: 0;
  }
  .view {
    display: block;
    width: 100%;
    height: 100%;
    min-height: 0;
    object-fit: cover;
    object-position: 30% 60%;
    animation: appear 700ms cubic-bezier(0.23, 1, 0.32, 1);
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  .login {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 14px;
    overflow: auto;
    padding: 32px clamp(24px, 4vw, 72px) 12vh;
    background: var(--panel);
  }
  .login h1 {
    font-size: 40px;
    letter-spacing: -0.02em;
  }
  .login > p:not(.error) {
    margin: 0 0 10px;
    max-width: 34ch;
    color: var(--text-dim);
  }
  .discord {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 11px;
    padding: 14px 18px;
    border-radius: var(--radius);
    background: #5865f2;
    color: #fff;
    font-weight: 600;
    font-size: 17px;
    text-decoration: none;
    transition:
      background 150ms ease,
      transform 150ms cubic-bezier(0.23, 1, 0.32, 1);
  }
  .discord:active {
    transform: scale(0.98);
  }
  .discord:hover,
  .discord:focus-visible {
    background: #4752c4;
  }
  .login > p.fallback {
    max-width: none;
    margin-top: 6px;
    font-size: 15px;
  }
  @media (max-width: 900px) {
    .shell.gate {
      height: auto;
      min-height: calc(100dvh - 60px);
    }
    .gate .admin {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: minmax(200px, 38dvh) 1fr;
    }
    .view {
      grid-row: 1;
    }
    .login {
      justify-content: flex-start;
      padding: 28px 20px 40px;
    }
    .login h1 {
      font-size: 32px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .discord:active {
      transform: none;
    }
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);
    text-decoration: underline;
    cursor: pointer;
  }
  .key-form {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 10px;
    max-width: 480px;
  }
  .key-form label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1 1 220px;
    font-size: 14px;
    color: var(--text-dim);
  }
  .key-form p {
    flex-basis: 100%;
    margin: 0;
    font-size: 14px;
    color: var(--text-dim);
  }
  .error {
    margin: 0;
    color: var(--danger-text);
    font-size: 15px;
  }
</style>
