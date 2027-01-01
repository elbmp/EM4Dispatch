<?php
declare(strict_types=1);

// Zählt, wie oft Mod und Hub geladen werden. Der Hub meldet jede fertige Installation,
// gespeichert wird nur die Summe je Tag und Version: keine Namen, keine Adressen.

const MOD_INSTALL_KINDS = ['new', 'update'];
const HUB_RELEASES_URL = 'https://api.github.com/repos/elbmp/EM4DispatchHub/releases?per_page=100';
const HUB_RELEASES_REFRESH_SECONDS = 3600;
// Unter diesem Namen führt die Statistik die Mod, siehe STATISTICS_MOD_ALIASES.
const PUBLIC_STATS_MOD = 'ELBMP';
const PUBLIC_STATS_DAYS = 30;
// Der Hub meldet sich spätestens alle fünf Sekunden, solange das Spiel läuft.
const PUBLIC_STATS_RUNNING_MINUTES = 3;

// Steht auch so in schema.sql.
function mod_install_tables(): array {
    return [
        "CREATE TABLE IF NOT EXISTS mod_installs (
            day DATE NOT NULL,
            mod_id VARCHAR(64) NOT NULL,
            version VARCHAR(32) NOT NULL,
            channel VARCHAR(40) NOT NULL,
            kind ENUM('new','update') NOT NULL,
            installs INT NOT NULL DEFAULT 0,
            PRIMARY KEY (day, mod_id, version, channel, kind)
        ) ENGINE=InnoDB",
        "CREATE TABLE IF NOT EXISTS hub_releases (
            version VARCHAR(32) PRIMARY KEY,
            published_at DATETIME NOT NULL,
            downloads INT NOT NULL DEFAULT 0,
            fetched_at DATETIME NOT NULL
        ) ENGINE=InnoDB",
    ];
}

function mod_install_record(PDO $pdo, string $mod_id, string $version, string $channel, string $kind, DateTimeImmutable $now): void {
    $key = [$now->setTimezone(app_time_zone())->format('Y-m-d'), $mod_id, $version, $channel, $kind];
    $add = $pdo->prepare('UPDATE mod_installs SET installs = installs + 1 WHERE day = ? AND mod_id = ? AND version = ? AND channel = ? AND kind = ?');
    $add->execute($key);
    if ($add->rowCount() > 0) return;
    try {
        $pdo->prepare('INSERT INTO mod_installs (day, mod_id, version, channel, kind, installs) VALUES (?, ?, ?, ?, ?, 1)')->execute($key);
    } catch (PDOException $e) {
        // Zwei Hubs zugleich: die Zeile gibt es inzwischen.
        if ((string)$e->getCode() !== '23000') throw $e;
        $add->execute($key);
    }
}

// shortcut: Wer die Route kennt, kann die Zahl hochtreiben. Reicht für eine Anzeige;
// hängt einmal etwas daran, braucht die Meldung eine Einmal-Kennung aus dem Manifest.
function action_mod_installed(PDO $pdo): void {
    mod_respond(static function () use ($pdo): void {
        $data = get_json_input();
        $kind = $data['kind'] ?? null;
        if (!in_array($kind, MOD_INSTALL_KINDS, true)) throw new ModRequestError(400, 'kind muss new oder update sein.');
        $version = mod_published_version($pdo, mod_path_param('mod_id'), mod_path_param('version'), mod_request_codes(), mod_request_login($pdo)['roles']);
        if (!$version) throw new ModRequestError(404, 'Diese Version gibt es nicht oder der Zugangscode fehlt.');
        // Eine beförderte Version steht in mehreren Kanälen, der Hub nennt seinen.
        $channel = $pdo->prepare("SELECT c.name FROM mod_versions v JOIN mod_channels c ON c.id = v.channel_id
            WHERE v.mod_id = ? AND v.version = ? AND v.status = 'published' AND c.name = ?");
        $channel->execute([$version['mod_id'], $version['version'], is_string($data['channel'] ?? null) ? $data['channel'] : '']);
        mod_install_record($pdo, (string)$version['mod_id'], (string)$version['version'],
            (string)($channel->fetchColumn() ?: $version['channel_name']), $kind, new DateTimeImmutable());
        respond_json(200, ['ok' => true]);
    });
}

// Läuft im Aufräumjob. GitHub zählt jede geladene exe, auch die Updates des Hubs selbst.
function refresh_hub_releases(PDO $pdo, DateTimeImmutable $now, callable|string $http = 'discord_request'): void {
    $now = $now->setTimezone(app_time_zone());
    $fetched = $pdo->query('SELECT MAX(fetched_at) FROM hub_releases')->fetchColumn();
    if ($fetched && (string)$fetched > $now->modify('-' . HUB_RELEASES_REFRESH_SECONDS . ' seconds')->format('Y-m-d H:i:s')) return;
    $reply = $http('GET', HUB_RELEASES_URL, ['User-Agent: EM4Dispatch', 'Accept: application/vnd.github+json'], null);
    if ($reply['status'] !== 200 || !is_array($reply['body'])) {
        error_log("[aublst] Hub-Downloads: GitHub antwortet {$reply['status']}");
        return;
    }
    $update = $pdo->prepare('UPDATE hub_releases SET published_at = ?, downloads = ?, fetched_at = ? WHERE version = ?');
    $exists = $pdo->prepare('SELECT 1 FROM hub_releases WHERE version = ?');
    $insert = $pdo->prepare('INSERT INTO hub_releases (published_at, downloads, fetched_at, version) VALUES (?, ?, ?, ?)');
    foreach ($reply['body'] as $release) {
        $version = is_array($release) ? ltrim((string)($release['tag_name'] ?? ''), 'v') : '';
        $published = strtotime((string)($release['published_at'] ?? ''));
        if (!mod_version_valid($version) || $published === false || !empty($release['draft'])) continue;
        $row = [
            $now->setTimestamp($published)->format('Y-m-d H:i:s'),
            array_sum(array_map(static fn($asset): int => (int)($asset['download_count'] ?? 0), (array)($release['assets'] ?? []))),
            $now->format('Y-m-d H:i:s'),
            $version,
        ];
        $exists->execute([$version]);
        ($exists->fetchColumn() ? $update : $insert)->execute($row);
    }
}

function mod_install_summary(PDO $pdo, int $days, DateTimeImmutable $now): array {
    $end = $now->setTimezone(app_time_zone())->setTime(0, 0);
    $start = $end->modify('-' . ($days - 1) . ' days');
    $rows = $pdo->prepare('SELECT day, mod_id, version, channel, kind, installs FROM mod_installs WHERE day >= ? AND day <= ? ORDER BY day, version');
    $rows->execute([$start->format('Y-m-d'), $end->format('Y-m-d')]);
    $before = $pdo->prepare('SELECT kind, SUM(installs) FROM mod_installs WHERE day >= ? AND day < ? GROUP BY kind');
    $before->execute([$start->modify("-$days days")->format('Y-m-d'), $start->format('Y-m-d')]);
    $previous = $before->fetchAll(PDO::FETCH_KEY_PAIR);
    return [
        'start' => $start->format('Y-m-d'),
        'end' => $end->format('Y-m-d'),
        'since' => $pdo->query('SELECT MIN(day) FROM mod_installs')->fetchColumn() ?: null,
        'installs' => array_map(static fn(array $r): array => [
            'mod' => (string)$r['mod_id'],
            'version' => (string)$r['version'],
            'channel' => (string)$r['channel'],
            'day' => (string)$r['day'],
            'kind' => (string)$r['kind'],
            'count' => (int)$r['installs'],
        ], $rows->fetchAll(PDO::FETCH_ASSOC)),
        'previous' => ['new' => (int)($previous['new'] ?? 0), 'update' => (int)($previous['update'] ?? 0)],
        'hub' => array_map(static fn(array $r): array => [
            'version' => (string)$r['version'],
            'published_at' => (string)$r['published_at'],
            'downloads' => (int)$r['downloads'],
        ], $pdo->query('SELECT version, published_at, downloads FROM hub_releases ORDER BY published_at DESC')->fetchAll(PDO::FETCH_ASSOC)),
    ];
}

function action_admin_mod_installs(PDO $pdo): void {
    require_operator_key($pdo);
    $days = (int)(get_json_input()['days'] ?? 30);
    if (!in_array($days, STATISTICS_RANGES, true)) $days = 30;
    respond_json(200, mod_install_summary($pdo, $days, new DateTimeImmutable()));
}

// Zahlen für die Startseite von Elbstadt: nur Summen, nur Runden mit Elbstadt.
function public_stats(PDO $pdo, DateTimeImmutable $now): array {
    $end = $now->setTimezone(app_time_zone())->setTime(0, 0);
    $start = $end->modify('-' . (PUBLIC_STATS_DAYS - 1) . ' days');
    $mods = [PUBLIC_STATS_MOD, ...array_keys(STATISTICS_MOD_ALIASES, PUBLIC_STATS_MOD, true)];
    $in = implode(',', array_fill(0, count($mods), '?'));
    $one = static function (string $sql, array $values) use ($pdo): int {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($values);
        return (int)$stmt->fetchColumn();
    };
    $from = $start->format('Y-m-d H:i:s');

    $events = $pdo->prepare("SELECT SUBSTR(e.created_at, 1, 10) AS day, COUNT(*) FROM stat_events e
        JOIN stat_sessions s ON s.session_id = e.session_id
        WHERE e.created_at >= ? AND s.mod_id IN ($in) GROUP BY SUBSTR(e.created_at, 1, 10)");
    $events->execute([$from, ...$mods]);
    $by_day = $events->fetchAll(PDO::FETCH_KEY_PAIR);
    $days = [];
    for ($i = 0; $i < PUBLIC_STATS_DAYS; $i++) {
        $day = $start->modify("+$i days")->format('Y-m-d');
        $days[] = ['day' => $day, 'events' => (int)($by_day[$day] ?? 0)];
    }
    return [
        'downloads' => [
            'mod' => $one("SELECT COALESCE(SUM(installs), 0) FROM mod_installs WHERE mod_id IN ($in)", $mods),
            'hub' => $one('SELECT COALESCE(SUM(downloads), 0) FROM hub_releases', []),
        ],
        'days' => $days,
        'rounds' => $one("SELECT COUNT(*) FROM stat_sessions WHERE started_at >= ? AND mod_id IN ($in)", [$from, ...$mods]),
        'alarms' => $one("SELECT COUNT(*) FROM stat_alarms a JOIN stat_sessions s ON s.session_id = a.session_id
            WHERE a.created_at >= ? AND s.mod_id IN ($in)", [$from, ...$mods]),
        'running' => $one("SELECT COUNT(*) FROM sessions WHERE last_activity_at >= ? AND mod_id IN ($in)",
            [$now->setTimezone(app_time_zone())->modify('-' . PUBLIC_STATS_RUNNING_MINUTES . ' minutes')->format('Y-m-d H:i:s'), ...$mods]),
    ];
}

function action_public_stats(PDO $pdo): void {
    header('Access-Control-Allow-Origin: *');
    respond_json(200, public_stats($pdo, new DateTimeImmutable()));
}
