<?php
declare(strict_types=1);

require_once __DIR__ . '/../handbook.php';
require_once __DIR__ . '/admin_login.php';
require_once __DIR__ . '/system.php';

function handbook_available(): bool {
    return HANDBOOK_GITHUB_TOKEN !== '' && str_contains(HANDBOOK_REPO, '/');
}

/** Admins und das Handbuch-Team. Das Hub-Token zählt hier nicht. */
function require_handbook_user(PDO $pdo): array {
    if (!handbook_available()) respond_json(404, ['error' => 'Der Handbuch-Editor ist nicht eingerichtet (HANDBOOK_GITHUB_TOKEN fehlt).']);
    $user = admin_page_user($pdo, discord_config(), $_COOKIE, time());
    if ($user !== null) return $user;
    require_operator_key($pdo);
    return ['discord_id' => '', 'name' => 'Betreiber', 'role' => 'admin'];
}

function handbook_book(array $state, mixed $version): array {
    $book = is_string($version) ? ($state['versions'][$version] ?? null) : null;
    return $book ?? throw new ModRequestError(404, 'Diese Version des Handbuchs gibt es nicht.');
}

function handbook_overview(PDO $pdo, array $state, array $user, string $version): array {
    $versions = [];
    foreach ($state['versions'] as $number => $book) {
        $beta = preg_match("/KANAL = 'Beta'/", $book['files']['daten.js'] ?? '') === 1;
        $versions[] = ['version' => (string)$number, 'channel' => $beta ? 'Testing' : 'Stabil'];
    }
    if (!isset($state['versions'][$version])) $version = $versions[0]['version'];
    $book = $state['versions'][$version];
    $drafts = $pdo->prepare('SELECT * FROM handbook_drafts WHERE version = ? ORDER BY updated_at DESC');
    $drafts->execute([$version]);
    $history = $pdo->prepare('SELECT commit_sha, version, article, title, author, approved_by, note, created_at FROM handbook_changes WHERE version = ? ORDER BY id DESC LIMIT 200');
    $history->execute([$version]);
    return [
        'version' => $version,
        'versions' => $versions,
        'groups' => handbook_structure($book),
        'anchors' => array_map('strval', array_keys($book['anchors'])),
        'drafts' => array_map(static fn(array $row): array => handbook_draft_view($row, $user), $drafts->fetchAll()),
        'history' => array_map(static fn(array $row): array => ['id' => $row['commit_sha']] + array_diff_key($row, ['commit_sha' => 0]), $history->fetchAll()),
    ];
}

function handbook_draft_view(array $row, array $user): array {
    $view = ['id' => (int)$row['id'], 'mine' => $user['discord_id'] !== '' && $row['author_id'] === $user['discord_id']];
    foreach (['version', 'article', 'title', 'author', 'status', 'note', 'comment', 'base', 'updated_at'] as $key) $view[$key] = (string)$row[$key];
    return $view;
}

function handbook_draft(PDO $pdo, string $where, array $values): ?array {
    $select = $pdo->prepare("SELECT * FROM handbook_drafts WHERE $where");
    $select->execute($values);
    return $select->fetch() ?: null;
}

function handbook_article(PDO $pdo, array $state, array $user, string $version, string $article): array {
    $published = handbook_content(handbook_book($state, $version), $article) ?? throw new ModRequestError(404, 'Diesen Artikel gibt es nicht.');
    $row = handbook_draft($pdo, 'version = ? AND article = ?', [$version, $article]);
    return [
        'published' => $published,
        'base' => handbook_hash($published),
        'draft' => $row === null ? null : handbook_draft_view($row, $user) + ['content' => json_decode($row['content'], true), 'revision' => (int)$row['revision']],
    ];
}

function handbook_save(PDO $pdo, array $state, array $user, array $data, int $now): array {
    $version = (string)($data['version'] ?? '');
    $article = (string)($data['article'] ?? '');
    $book = handbook_book($state, $version);
    // Ein zurückgeholter Stand darf Rechner und Karten enthalten, die damals im Artikel standen.
    $old = $pdo->prepare('SELECT content_before FROM handbook_changes WHERE version = ? AND article = ?');
    $old->execute([$version, $article]);
    $known = array_map(static fn(string $json): array => json_decode($json, true), $old->fetchAll(PDO::FETCH_COLUMN));
    $content = json_encode(handbook_clean($book, $article, $data['content'] ?? null, $known), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    $base = (string)($data['base'] ?? '');
    if (!preg_match('/^[0-9a-f]{40}$/D', $base)) $base = handbook_hash(handbook_content($book, $article));
    $revision = (int)($data['revision'] ?? 0);
    $time = gmdate('Y-m-d H:i:s', $now);
    $conflict = new ModRequestError(409, 'Jemand anderes hat diesen Entwurf inzwischen geändert. Öffne ihn neu, sonst ginge die Änderung verloren.');
    $row = handbook_draft($pdo, 'version = ? AND article = ?', [$version, $article]);
    if ($row === null) {
        if ($revision !== 0) throw new ModRequestError(409, 'Der Entwurf wurde inzwischen freigegeben oder gelöscht. Öffne den Artikel neu.');
        $title = $article === HANDBOOK_STRUCTURE ? 'Menü und Kategorien' : handbook_articles($book)[$article]['title'];
        try {
            $pdo->prepare('INSERT INTO handbook_drafts (version, article, title, author, author_id, base, content, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
                ->execute([$version, $article, $title, $user['name'], $user['discord_id'], $base, $content, $time]);
        } catch (PDOException $error) {
            // Zwei Fenster haben gleichzeitig angefangen.
            if ((string)$error->getCode() === '23000') throw $conflict;
            throw $error;
        }
        return ['id' => (int)$pdo->lastInsertId(), 'revision' => 1];
    }
    $authors = explode(', ', $row['author']);
    if (!in_array($user['name'], $authors, true)) $authors[] = $user['name'];
    $update = $pdo->prepare("UPDATE handbook_drafts SET content = ?, base = ?, author = ?, status = 'draft', comment = '', revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?");
    $update->execute([$content, $base, mb_substr(implode(', ', $authors), 0, 500), $time, $row['id'], $revision]);
    if ($update->rowCount() === 0) throw $conflict;
    return ['id' => (int)$row['id'], 'revision' => $revision + 1];
}

/** @param callable(): array $load Holt den frischen Stand aus dem Repo, nur wenn ihn die Aktion braucht. */
function handbook_decide(PDO $pdo, callable $load, array $user, array $data, int $now, callable|string $http = 'discord_request'): void {
    $row = handbook_draft($pdo, 'id = ?', [(int)($data['draft_id'] ?? 0)]) ?? throw new ModRequestError(404, 'Diesen Entwurf gibt es nicht mehr.');
    $action = $data['do'] ?? '';
    $text = mb_substr(trim(is_string($data['text'] ?? null) ? $data['text'] : ''), 0, $action === 'return' ? 500 : 200);
    $admin = $user['role'] === 'admin';
    if ($action === 'discard') {
        if (!$admin && !handbook_draft_view($row, $user)['mine']) throw new ModRequestError(403, 'Fremde Entwürfe löschen nur Admins.');
        $pdo->prepare('DELETE FROM handbook_drafts WHERE id = ?')->execute([$row['id']]);
        return;
    }
    if ($action === 'return') {
        if (!$admin) throw new ModRequestError(403, 'Zurückgeben können nur Admins.');
        $pdo->prepare("UPDATE handbook_drafts SET status = 'returned', comment = ? WHERE id = ?")->execute([$text, $row['id']]);
        return;
    }
    if (!in_array($action, ['submit', 'publish'], true)) throw new ModRequestError(400, 'Unbekannte Aktion.');
    if ($action === 'publish' && !$admin) throw new ModRequestError(403, 'Veröffentlichen können nur Admins.');

    $note = $text !== '' ? $text : $row['note'];
    if ($note === '') throw new ModRequestError(422, 'Schreib dazu, was sich geändert hat.');
    $state = $load();
    ['version' => $version, 'article' => $article] = $row;
    $book = handbook_book($state, $version);
    $content = json_decode($row['content'], true);
    $before = handbook_content($book, $article) ?? throw new ModRequestError(404, 'Diesen Artikel gibt es nicht mehr.');
    if (handbook_hash($before) !== $row['base']) {
        throw new ModRequestError(409, 'Der Artikel wurde auf der Website geändert, seit dieser Entwurf entstand. Öffne ihn im Editor und sieh unter „Änderungen“ nach, was sich unterscheidet.');
    }
    $files = handbook_files($book, $article, $content);
    if ($action === 'submit') {
        $pdo->prepare("UPDATE handbook_drafts SET status = 'review', note = ?, comment = '', updated_at = ? WHERE id = ?")
            ->execute([$note, gmdate('Y-m-d H:i:s', $now), $row['id']]);
        return;
    }
    foreach ($files as $name => $html) {
        $removed = basename($name, '.html');
        if ($html === null && handbook_draft($pdo, 'version = ? AND article = ?', [$version, $removed]) !== null) {
            throw new ModRequestError(409, 'Zu einem gelöschten Artikel gibt es noch einen Entwurf. Gib ihn erst frei oder lösche ihn.');
        }
    }
    $sha = handbook_commit($state, $version, $files, "Edit \"{$row['title']}\" in the $version handbook",
        "$note\n\nWritten by {$row['author']}, approved by {$user['name']} in the Verwaltung.", $http);
    // Der Commit steht. Scheitert die Datenbank jetzt, bleibt der Entwurf liegen und lässt sich löschen.
    $pdo->beginTransaction();
    $pdo->prepare('INSERT INTO handbook_changes (commit_sha, version, article, title, author, approved_by, note, content_before, content_after, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$sha, $version, $article, $row['title'], $row['author'], $user['name'], $note, json_encode($before, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $row['content'], gmdate('Y-m-d H:i:s', $now)]);
    $pdo->prepare('DELETE FROM handbook_drafts WHERE id = ? AND revision = ?')->execute([$row['id'], $row['revision']]);
    $pdo->commit();
}

function handbook_diff(PDO $pdo, callable $load, array $data): array {
    if (isset($data['draft_id'])) {
        $row = handbook_draft($pdo, 'id = ?', [(int)$data['draft_id']]) ?? throw new ModRequestError(404, 'Diesen Entwurf gibt es nicht mehr.');
        $before = handbook_content(handbook_book($load(), $row['version']), $row['article']) ?? throw new ModRequestError(404, 'Diesen Artikel gibt es nicht mehr.');
        return ['before' => $before, 'after' => json_decode($row['content'], true)];
    }
    $select = $pdo->prepare('SELECT content_before, content_after FROM handbook_changes WHERE commit_sha = ?');
    $select->execute([(string)($data['change_id'] ?? '')]);
    $row = $select->fetch() ?: throw new ModRequestError(404, 'Diese Änderung gibt es nicht.');
    return ['before' => json_decode($row['content_before'], true), 'after' => json_decode($row['content_after'], true)];
}

/** @param callable(array $user, array $data): array $task */
function handbook_respond(PDO $pdo, callable $task): never {
    $user = require_handbook_user($pdo);
    try {
        respond_json(200, $task($user, get_json_input()));
    } catch (ModRequestError $error) {
        // Ohne Schlüssel hält die Seite ein 403 für eine abgelaufene Anmeldung.
        respond_json($error->status === 403 ? 409 : $error->status, ['error' => $error->getMessage()]);
    }
}

function action_admin_handbook(PDO $pdo): void {
    handbook_respond($pdo, static fn(array $user, array $data): array => handbook_overview($pdo, handbook_load(), $user, (string)($data['version'] ?? '')));
}

function action_admin_handbook_article(PDO $pdo): void {
    handbook_respond($pdo, static fn(array $user, array $data): array => handbook_article($pdo, handbook_load(), $user, (string)($data['version'] ?? ''), (string)($data['article'] ?? '')));
}

function action_admin_handbook_save(PDO $pdo): void {
    handbook_respond($pdo, static fn(array $user, array $data): array => handbook_save($pdo, handbook_load(), $user, $data, time()));
}

function action_admin_handbook_draft(PDO $pdo): void {
    handbook_respond($pdo, static function (array $user, array $data) use ($pdo): array {
        handbook_decide($pdo, static fn(): array => handbook_load('discord_request', true), $user, $data, time());
        return ['ok' => true];
    });
}

function action_admin_handbook_diff(PDO $pdo): void {
    handbook_respond($pdo, static fn(array $user, array $data): array => handbook_diff($pdo, 'handbook_load', $data));
}
