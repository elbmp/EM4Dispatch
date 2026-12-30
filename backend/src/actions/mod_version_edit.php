<?php
declare(strict_types=1);

// Einzelne Versionen in der Verwaltung: Dateien vergleichen, Entwürfe ändern, die
// Veröffentlichung planen und die Installation ohne AUBMP freigeben.

const MOD_NOTE_MAX = 2000;
const MOD_SCHEDULE_MAX_DAYS = 365;

function mod_version_row(PDO $pdo, int $id): array {
    $stmt = $pdo->prepare('SELECT v.*, c.name AS channel_name FROM mod_versions v JOIN mod_channels c ON c.id = v.channel_id WHERE v.id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) throw new ModRequestError(404, 'Die Version gibt es nicht mehr.');
    return $row;
}

function mod_version_manifest(array $row): array {
    $manifest = json_decode((string)@gzdecode((string)$row['manifest']), true);
    if (!is_array($manifest)) throw new ModRequestError(500, "Die Dateiliste von {$row['version']} ist nicht lesbar.");
    return $manifest;
}

// Kleingeschriebener Pfad => [Pfad, Größe, SHA-256], weil Windows die Schreibweise nicht unterscheidet.
function mod_version_files(array $row): array {
    $files = [];
    foreach (mod_version_manifest($row)['files'] as $file) {
        $files[mb_strtolower($file['path'])] = [$file['path'], $file['size'], $file['sha256']];
    }
    return $files;
}

// Womit sich eine Version ohne Auswahl vergleicht: mit der, die vor ihr herauskam.
function mod_version_before(PDO $pdo, array $row): ?array {
    $stmt = $pdo->prepare("SELECT id FROM mod_versions WHERE mod_id = ? AND version <> ? AND published_at IS NOT NULL AND published_at < ?
        ORDER BY published_at DESC, id DESC LIMIT 1");
    // Eine beförderte Version trägt ein späteres Datum als ihr erstes Erscheinen.
    $first = $pdo->prepare('SELECT MIN(published_at) FROM mod_versions WHERE mod_id = ? AND version = ?');
    $first->execute([$row['mod_id'], $row['version']]);
    $stmt->execute([$row['mod_id'], $row['version'], $first->fetchColumn() ?: '9999-12-31 00:00:00']);
    $id = $stmt->fetchColumn();
    return $id !== false ? mod_version_row($pdo, (int)$id) : null;
}

function mod_version_compare(array $old, array $new): array {
    $entry = static fn(array $file): array => ['path' => $file[0], 'size' => $file[1]];
    $result = ['changed' => [], 'added' => [], 'removed' => []];
    foreach ($new as $key => $file) {
        if (!isset($old[$key])) $result['added'][] = $entry($file);
        elseif ($old[$key][2] !== $file[2]) $result['changed'][] = $entry($file) + ['old_size' => $old[$key][1]];
    }
    foreach (array_diff_key($old, $new) as $file) $result['removed'][] = $entry($file);
    return $result;
}

// Was der Server beim Löschen frei bekäme: Dateien, die keine andere Version braucht.
function mod_version_own_bytes(PDO $pdo, array $row): int {
    $own = array_fill_keys(array_filter(explode(',', (string)$row['mod_hashes'])), true);
    $others = $pdo->prepare('SELECT mod_hashes FROM mod_versions WHERE id <> ?');
    $others->execute([$row['id']]);
    while ($own && ($hashes = $others->fetchColumn()) !== false) {
        foreach (explode(',', (string)$hashes) as $sha) unset($own[$sha]);
    }
    $others->closeCursor();
    return mod_stored_bytes($pdo, array_keys($own));
}

// Platz der Dateien auf dem Server, gepackt soweit schon geschehen.
function mod_stored_bytes(PDO $pdo, array $hashes): int {
    $bytes = 0;
    foreach (array_chunk($hashes, 500) as $chunk) {
        $stmt = $pdo->prepare('SELECT COALESCE(SUM(COALESCE(packed_bytes, size)), 0) FROM mod_files WHERE sha256 IN (' . implode(',', array_fill(0, count($chunk), '?')) . ')');
        $stmt->execute($chunk);
        $bytes += (int)$stmt->fetchColumn();
    }
    return $bytes;
}

function mod_version_detail(PDO $pdo, int $id, int $compare_id = 0): array {
    $row = mod_version_row($pdo, $id);
    $other = $compare_id > 0 ? mod_version_row($pdo, $compare_id) : mod_version_before($pdo, $row);
    if ($other !== null && $other['mod_id'] !== $row['mod_id']) throw new ModRequestError(400, 'Vergleichen geht nur innerhalb einer Mod.');
    $installs = $pdo->prepare('SELECT kind, SUM(installs) FROM mod_installs WHERE mod_id = ? AND version = ? GROUP BY kind');
    $installs->execute([$row['mod_id'], $row['version']]);
    $counts = $installs->fetchAll(PDO::FETCH_KEY_PAIR);
    return [
        'folder' => (string)$row['folder'],
        'base_folder' => (string)$row['base_folder'],
        'stored_bytes' => mod_stored_bytes($pdo, array_filter(explode(',', (string)$row['mod_hashes']))),
        'own_bytes' => mod_version_own_bytes($pdo, $row),
        'installs' => ['new' => (int)($counts['new'] ?? 0), 'update' => (int)($counts['update'] ?? 0)],
        'compared_with' => $other !== null ? ['id' => (int)$other['id'], 'version' => (string)$other['version'], 'channel' => (string)$other['channel_name']] : null,
        'files' => $other !== null ? mod_version_compare(mod_version_files($other), mod_version_files($row)) : null,
    ];
}

function action_admin_mod_version_detail(PDO $pdo): void {
    require_operator_key($pdo);
    mod_respond(static function () use ($pdo): void {
        $data = get_json_input();
        respond_json(200, mod_version_detail($pdo, (int)($data['version_id'] ?? 0), (int)($data['compare_id'] ?? 0)));
    });
}

// Dateien aus AUBMP, die der Hub sonst beim Spieler kopiert: Hash => Größe.
function mod_manifest_base_hashes(array $manifest): array {
    $hashes = [];
    foreach ($manifest['files'] as $file) {
        if ($file['origin'] === 'base') $hashes[$file['sha256']] = $file['size'];
    }
    return array_diff_key($hashes, mod_manifest_mod_hashes($manifest));
}

// Liegen auch die Dateien aus AUBMP auf dem Server, gehören sie mit zur Version. Sonst
// räumt cleanup_mod_store sie weg. Liefert, wie viele noch fehlen.
function mod_version_attach_base(PDO $pdo, int $id): int {
    $row = mod_version_row($pdo, $id);
    if ($row['base_bytes'] !== null) return 0;
    $manifest = mod_version_manifest($row);
    $base = mod_manifest_base_hashes($manifest);
    if ($missing = mod_missing_files($pdo, $base)) return count($missing);
    $pdo->prepare('UPDATE mod_versions SET base_bytes = ?, mod_hashes = ? WHERE mod_id = ? AND version = ?')
        ->execute([array_sum($base), implode(',', array_keys(mod_manifest_mod_hashes($manifest) + $base)), $row['mod_id'], $row['version']]);
    return 0;
}

function mod_version_set_standalone(PDO $pdo, array $row, bool $on): void {
    if ($on && ($missing = mod_version_attach_base($pdo, (int)$row['id']))) {
        throw new ModRequestError(409, "Auf dem Server fehlen noch $missing Dateien aus {$row['base_folder']}. Lade sie im Hub unter Veröffentlichen mit hoch.");
    }
    // Das Manifest gilt für die Version in jedem Kanal.
    $pdo->prepare('UPDATE mod_versions SET standalone = ? WHERE mod_id = ? AND version = ?')->execute([$on ? 1 : 0, $row['mod_id'], $row['version']]);
}

function mod_version_schedule(string $value, DateTimeImmutable $now): string {
    $zone = app_time_zone();
    $at = DateTimeImmutable::createFromFormat('!Y-m-d\TH:i', $value, $zone);
    if ($at === false || $at->format('Y-m-d\TH:i') !== $value) throw new ModRequestError(400, 'Der Zeitpunkt ist ungültig.');
    if ($at <= $now) throw new ModRequestError(400, 'Der Zeitpunkt liegt in der Vergangenheit.');
    if ($at > $now->modify('+' . MOD_SCHEDULE_MAX_DAYS . ' days')) throw new ModRequestError(400, 'Der Zeitpunkt liegt mehr als ein Jahr entfernt.');
    return $at->format('Y-m-d H:i:s');
}

function mod_version_update(PDO $pdo, array $data, DateTimeImmutable $now): void {
    $row = mod_version_row($pdo, (int)($data['version_id'] ?? 0));
    $set = [];
    if (array_key_exists('internal_note', $data)) {
        $note = trim((string)$data['internal_note']);
        if (mb_strlen($note) > MOD_NOTE_MAX) throw new ModRequestError(400, 'Die Notiz ist zu lang.');
        $set['internal_note'] = $note === '' ? null : $note;
    }

    // Hubs vergleichen Nummern und merken sich ihren Kanal: Was draußen ist, behält beides.
    if (array_intersect_key($data, ['version' => 1, 'channel_id' => 1, 'publish_at' => 1, 'publish_quiet' => 1]) && $row['status'] !== 'draft') {
        throw new ModRequestError(409, 'Nummer, Kanal und Termin lassen sich nur bei einem Entwurf ändern.');
    }
    if (array_key_exists('version', $data)) {
        $version = trim((string)$data['version']);
        if (!mod_version_valid($version)) throw new ModRequestError(400, 'Die Versionsnummer darf nur Buchstaben, Ziffern, Punkt, Minus und Unterstrich enthalten.');
        $taken = $pdo->prepare('SELECT 1 FROM mod_versions WHERE mod_id = ? AND version = ? AND id <> ?');
        $taken->execute([$row['mod_id'], $version, $row['id']]);
        if ($taken->fetchColumn()) throw new ModRequestError(409, "Version $version gibt es schon.");
        $set['version'] = $version;
    }
    if (array_key_exists('channel_id', $data)) {
        $channel = mod_channel_row($pdo, (int)$data['channel_id']);
        if ($channel['mod_id'] !== $row['mod_id']) throw new ModRequestError(400, 'Der Kanal gehört zu einer anderen Mod.');
        $set['channel_id'] = (int)$channel['id'];
    }
    if (array_key_exists('publish_at', $data)) {
        $at = trim((string)$data['publish_at']);
        $set['publish_at'] = $at === '' ? null : mod_version_schedule($at, $now);
    }
    if (array_key_exists('publish_quiet', $data)) $set['publish_quiet'] = (bool)$data['publish_quiet'] ? 1 : 0;

    if (array_key_exists('standalone', $data)) mod_version_set_standalone($pdo, $row, (bool)$data['standalone']);
    if ($set) {
        $pdo->prepare('UPDATE mod_versions SET ' . implode(', ', array_map(static fn(string $c): string => "$c = ?", array_keys($set))) . ' WHERE id = ?')
            ->execute([...array_values($set), $row['id']]);
    }
}

function action_admin_mod_version_update(PDO $pdo): void {
    require_operator_key($pdo);
    mod_respond(static function () use ($pdo): void {
        mod_version_update($pdo, get_json_input(), new DateTimeImmutable('now', app_time_zone()));
        respond_json(200, ['ok' => true]);
    });
}

// Läuft im Aufräumjob, ein Termin gilt also auf fünf Minuten genau.
function publish_due_versions(PDO $pdo, DateTimeImmutable $now, ?callable $post = null): int {
    $due = $pdo->prepare("SELECT id, publish_quiet FROM mod_versions WHERE status = 'draft' AND publish_at IS NOT NULL AND publish_at <= ? ORDER BY publish_at, id");
    $due->execute([$now->setTimezone(app_time_zone())->format('Y-m-d H:i:s')]);
    $rows = $due->fetchAll(PDO::FETCH_ASSOC);
    foreach ($rows as $row) mod_publish_version($pdo, (int)$row['id'], $post, (bool)$row['publish_quiet']);
    return count($rows);
}
