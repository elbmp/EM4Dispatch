<?php
declare(strict_types=1);

require_once __DIR__ . '/discord.php';
require_once __DIR__ . '/actions/mod_downloads.php';

// Das Handbuch der Website liegt im Repo HANDBOOK_REPO unter quellen/handbuch/<Version>/.
// Diese Datei liest es über GitHub, prüft Entwürfe und schreibt Freigaben als Commit.
// Die Seiten baut danach eine GitHub Action. Was hier durchkommt, muss deshalb bauen:
// Ein fehlerhafter Artikel hielte auch jede spätere Änderung auf.

const HANDBOOK_DIR = 'quellen/handbuch';
const HANDBOOK_CACHE_SECONDS = 60;
const HANDBOOK_MAX_BYTES = 200000;
const HANDBOOK_STRUCTURE = '@menue';
// Seiten, die der Bau selbst anlegt.
const HANDBOOK_RESERVED = ['index', 'alles', 'aenderungen', 'versionen', 'latest'];

// Steht auch so in schema.sql.
function handbook_tables(): array {
    return [
        "CREATE TABLE IF NOT EXISTS handbook_drafts (
            id INT AUTO_INCREMENT PRIMARY KEY,
            version VARCHAR(20) NOT NULL,
            article VARCHAR(100) NOT NULL,
            title VARCHAR(200) NOT NULL,
            author VARCHAR(500) NOT NULL,
            author_id VARCHAR(20) NOT NULL,
            status ENUM('draft','review','returned') NOT NULL DEFAULT 'draft',
            note VARCHAR(200) NOT NULL DEFAULT '',
            comment VARCHAR(500) NOT NULL DEFAULT '',
            base CHAR(40) NOT NULL,
            content MEDIUMTEXT NOT NULL,
            revision INT NOT NULL DEFAULT 1,
            updated_at DATETIME NOT NULL,
            UNIQUE KEY uniq_handbook_draft (version, article)
        ) ENGINE=InnoDB",
        "CREATE TABLE IF NOT EXISTS handbook_changes (
            id INT AUTO_INCREMENT PRIMARY KEY,
            commit_sha CHAR(40) NOT NULL,
            version VARCHAR(20) NOT NULL,
            article VARCHAR(100) NOT NULL,
            title VARCHAR(200) NOT NULL,
            author VARCHAR(500) NOT NULL,
            approved_by VARCHAR(100) NOT NULL,
            note VARCHAR(200) NOT NULL,
            content_before MEDIUMTEXT NOT NULL,
            content_after MEDIUMTEXT NOT NULL,
            created_at DATETIME NOT NULL,
            INDEX idx_handbook_change (version, id),
            INDEX idx_handbook_change_sha (commit_sha)
        ) ENGINE=InnoDB",
    ];
}

// ---------------------------------------------------------------- GitHub

function handbook_github(string $query, array $variables, callable|string $http): array {
    $reply = $http('POST', HANDBOOK_GITHUB_API, [
        'Authorization: Bearer ' . HANDBOOK_GITHUB_TOKEN,
        'Content-Type: application/json',
        'User-Agent: EM4Dispatch',
    ], json_encode(['query' => $query, 'variables' => $variables], JSON_THROW_ON_ERROR));
    $errors = $reply['body']['errors'] ?? [];
    if ($reply['status'] === 200 && $errors === [] && is_array($reply['body']['data'] ?? null)) return $reply['body']['data'];
    $text = (string)($errors[0]['message'] ?? $reply['body']['message'] ?? $reply['error'] ?? '');
    error_log('[aublst] Handbuch: GitHub antwortet ' . $reply['status'] . ' ' . mb_substr($text, 0, 300));
    if (($errors[0]['type'] ?? '') === 'STALE_DATA') {
        throw new ModRequestError(409, 'Im Repo des Handbuchs hat sich gerade etwas geändert. Bitte noch einmal versuchen.');
    }
    throw new ModRequestError(502, 'GitHub hat die Anfrage nicht angenommen. Der Grund steht im Log des Servers.');
}

/** Quellen und Sprungziele aller Versionen: head, versions[Nummer] = files[Name => Text], anchors[Ziel => Artikel]. */
function handbook_load(callable|string $http = 'discord_request', bool $fresh = false): array {
    $cache = sys_get_temp_dir() . '/aublst-handbuch-' . sha1(HANDBOOK_REPO) . '.json';
    if (!$fresh && $http === 'discord_request' && is_file($cache) && filemtime($cache) > time() - HANDBOOK_CACHE_SECONDS) {
        $state = json_decode((string)file_get_contents($cache), true);
        if (is_array($state)) return $state;
    }
    [$owner, $name] = explode('/', HANDBOOK_REPO, 2);
    $repo = ['owner' => $owner, 'name' => $name];
    $data = handbook_github('query($owner:String!,$name:String!){repository(owner:$owner,name:$name){
        ref(qualifiedName:"refs/heads/main"){target{oid}}
        object(expression:"main:' . HANDBOOK_DIR . '"){... on Tree{entries{name object{... on Tree{entries{name object{... on Blob{text}}}}}}}}}}', $repo, $http);
    $head = $data['repository']['ref']['target']['oid'] ?? null;
    if (!is_string($head)) throw new ModRequestError(502, 'Das Repo des Handbuchs ist nicht lesbar.');
    $versions = [];
    foreach ($data['repository']['object']['entries'] ?? [] as $entry) {
        if (!preg_match('/^\d+\.\d+\.\d+$/', $entry['name'])) continue;
        $files = array_column($entry['object']['entries'] ?? [], 'object', 'name');
        $files = array_filter(array_map(static fn(?array $blob): ?string => $blob['text'] ?? null, $files), 'is_string');
        if (isset($files['wachen.json'], $files['aufbau.json'])) $versions[$entry['name']] = ['files' => $files, 'anchors' => []];
    }
    if ($versions === []) throw new ModRequestError(502, 'Im Repo liegt kein Handbuch, das die Verwaltung lesen kann.');
    uksort($versions, static fn(string $a, string $b): int => version_compare($b, $a));

    $fields = '';
    foreach (array_keys($versions) as $index => $version) {
        $fields .= " v$index:object(expression:\"$head:seiten/handbuch/$version/anker.json\"){... on Blob{text}}";
    }
    $data = handbook_github("query(\$owner:String!,\$name:String!){repository(owner:\$owner,name:\$name){{$fields}}}", $repo, $http);
    foreach (array_keys($versions) as $index => $version) {
        $versions[$version]['anchors'] = json_decode((string)($data['repository']["v$index"]['text'] ?? ''), true) ?: [];
    }
    $state = ['head' => $head, 'versions' => $versions];
    if ($http === 'discord_request') @file_put_contents($cache, json_encode($state), LOCK_EX);
    return $state;
}

/** @param array<string, ?string> $files Inhalt je Datei, null löscht sie. */
function handbook_commit(array $state, string $version, array $files, string $title, string $body, callable|string $http): string {
    $changes = ['additions' => [], 'deletions' => []];
    foreach ($files as $name => $text) {
        $path = HANDBOOK_DIR . "/$version/$name";
        if ($text === null) $changes['deletions'][] = ['path' => $path];
        else $changes['additions'][] = ['path' => $path, 'contents' => base64_encode($text)];
    }
    $data = handbook_github('mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid}}}', ['input' => [
        'branch' => ['repositoryNameWithOwner' => HANDBOOK_REPO, 'branchName' => 'main'],
        'message' => ['headline' => $title, 'body' => $body],
        'expectedHeadOid' => $state['head'],
        'fileChanges' => $changes,
    ]], $http);
    @unlink(sys_get_temp_dir() . '/aublst-handbuch-' . sha1(HANDBOOK_REPO) . '.json');
    return (string)$data['createCommitOnBranch']['commit']['oid'];
}

// ---------------------------------------------------------------- Inhalte

// So schreibt auch der Bau der Website, damit ein Commit nur die geänderten Zeilen zeigt.
function handbook_json(array $data): string {
    return json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) . "\n";
}

function handbook_decode(array $book, string $file): array {
    return json_decode($book['files'][$file], true, 512, JSON_THROW_ON_ERROR);
}

function handbook_station_title(array $station): string {
    $own = in_array($station['id'] ?? '', ['1', '2', '3', '4'], true);
    return $station['name'] . ($own ? ' ' . $station['ort'] : '');
}

function handbook_structure(array $book): array {
    $stations = array_column(handbook_decode($book, 'wachen.json'), null, 'anker');
    return array_map(static fn(array $group): array => ['name' => $group['name'], 'articles' => array_map(static function (array $article) use ($book, $stations): array {
        $id = $article['id'];
        if (isset($stations[$id])) return ['id' => $id, 'title' => handbook_station_title($stations[$id]), 'text' => '', 'kind' => 'station'];
        return ['id' => $id, 'title' => $article['titel'], 'text' => $article['text'] ?? '', 'kind' => 'text'] + (isset($book['files']["$id.html"]) ? [] : ['empty' => true]);
    }, $group['artikel'])], handbook_decode($book, 'aufbau.json'));
}

/** Artikel nach ihrer Adresse. */
function handbook_articles(array $book): array {
    return array_column(array_merge(...array_column(handbook_structure($book), 'articles')), null, 'id');
}

function handbook_content(array $book, string $article): ?array {
    if ($article === HANDBOOK_STRUCTURE) return ['structure' => handbook_structure($book)];
    foreach (handbook_decode($book, 'wachen.json') as $station) {
        if ($station['anker'] === $article) return ['station' => $station];
    }
    if (isset($book['files']["$article.html"])) return ['html' => trim(str_replace("\r", '', $book['files']["$article.html"]))];
    return isset(handbook_articles($book)[$article]) ? ['html' => ''] : null;
}

/** Alles, worin Links stehen können. */
function handbook_source(array $content): string {
    $station = $content['station'] ?? null;
    if ($station === null) return $content['html'];
    return implode("\n", [...$station['text'], $station['poolText'] ?? '', ...array_column([...$station['fz'], ...$station['ab'] ?? []], 3)]);
}

function handbook_hash(array $content): string {
    return sha1(json_encode($content, JSON_THROW_ON_ERROR));
}

// ---------------------------------------------------------------- Prüfen

function handbook_refuse(string $message): never {
    throw new ModRequestError(422, $message);
}

/** Elemente der obersten Ebene, wie splitHtml in handbook-text.ts. */
function handbook_blocks(string $html): array {
    $blocks = [];
    for ($rest = trim($html); $rest !== ''; $rest = ltrim($rest)) {
        $line = strpos($rest, "\n");
        $end = $line === false ? strlen($rest) : $line + 1;
        if (preg_match('/^<([a-z]\w*)/', $rest, $tag)) {
            if ($tag[1] === 'hr') $end = strpos($rest, '>') + 1;
            else {
                $depth = 0;
                preg_match_all('/<(\/?)' . $tag[1] . '\b[^>]*>/', $rest, $found, PREG_SET_ORDER | PREG_OFFSET_CAPTURE);
                foreach ($found as $match) {
                    $depth += $match[1][0] === '/' ? -1 : 1;
                    if ($depth === 0) {
                        $end = $match[0][1] + strlen($match[0][0]);
                        break;
                    }
                }
            }
        }
        $blocks[] = rtrim(substr($rest, 0, $end));
        $rest = substr($rest, $end);
    }
    return $blocks;
}

/** Nur die Auszeichnungen, die der Editor schreibt, richtig verschachtelt. */
function handbook_inline_safe(string $html): bool {
    $open = [];
    $rest = preg_replace_callback('~<(/?)(b|i|code|kbd|span|a)((?: [^<>]*)?)>~', static function (array $tag) use (&$open): string {
        [, $close, $name, $attributes] = $tag;
        if ($close !== '') return $attributes === '' && array_pop($open) === $name ? '' : '<';
        $open[] = $name;
        return match ($name) {
            'a' => preg_match('~^ href="(?:#[\w-]+|/[\w./#-]*|https://[^\s"<>]+)"$~D', $attributes) === 1,
            'span' => $attributes === ' class="nur-web"',
            default => $attributes === '',
        } ? '' : '<';
    }, $html);
    return $open === [] && !preg_match('/[<>\n]/', $rest);
}

/** Ein Block, wie ihn toHtml in handbook-text.ts schreibt. */
function handbook_block_safe(string $block): bool {
    if ($block === '<hr>') return true;
    if (preg_match('~^<(p|h2|hinweis|tipp|wichtig)((?: [^<>]*)?)>(.+)</\1>$~D', $block, $m)) {
        $attributes = match ($m[1]) {
            'p' => '~^(?: class="nur-web")?$~D',
            'h2' => '~^(?: id="[\w-]+")?$~D',
            default => '~^(?: titel="[^"<>]+")?$~D',
        };
        return preg_match($attributes, $m[2]) === 1 && handbook_inline_safe($m[3]);
    }
    if (preg_match('~^<ul class="check">\n((?:  <li><label><input type="checkbox"> [^\n]*</label></li>\n)+)</ul>$~D', $block, $m)) $pattern = '~<label><input type="checkbox"> (.*)</label></li>$~m';
    elseif (preg_match('~^<(?:ul class="punkte"|ol class="schritte")>\n((?:  <li>[^\n]*</li>\n)+)</(?:ul|ol)>$~D', $block, $m)) $pattern = '~^  <li>(.*)</li>$~m';
    elseif (preg_match('~^<blockquote>\n((?:  <p>[^\n]*</p>\n|  <footer>[^\n]*</footer>\n)+)</blockquote>$~D', $block, $m)) $pattern = '~^  <(?:p|footer)>(.*)</(?:p|footer)>$~m';
    elseif (preg_match('~^<table class="liste">\n  <thead>(<tr>(?:<th>[^\n]*</th>)+</tr></thead>\n  <tbody>\n(?:    <tr>(?:<td>[^\n]*</td>)+</tr>\n)*)  </tbody>\n</table>$~D', $block, $m)) $pattern = '~<t[dh]>(.*?)</t[dh]>~';
    else return false;
    preg_match_all($pattern, $m[1], $texts);
    foreach ($texts[1] as $text) if (!handbook_inline_safe($text)) return false;
    return true;
}

/**
 * Macht aus dem, was der Browser schickt, einen Inhalt, den die Vorschau und der Bau bedenkenlos einsetzen.
 * Rechner und Karten sind freies HTML. Sie gehen nur durch, wenn sie Zeichen für Zeichen schon im Artikel standen ($known).
 */
function handbook_clean(array $book, string $article, mixed $content, array $known = []): array {
    $published = handbook_content($book, $article) ?? throw new ModRequestError(404, 'Diesen Artikel gibt es nicht.');
    if (!is_array($content) || strlen((string)json_encode($content)) > HANDBOOK_MAX_BYTES) handbook_refuse('Der Artikel ist zu groß oder unlesbar.');
    if (isset($published['structure'])) return ['structure' => handbook_clean_structure($book, $content['structure'] ?? null)];
    if (isset($published['station'])) return ['station' => handbook_clean_station($published['station'], $content['station'] ?? null)];
    if (!is_string($content['html'] ?? null)) handbook_refuse('Der Text fehlt.');
    $html = trim(str_replace("\r", '', $content['html']));
    $fixed = array_merge(handbook_blocks($published['html']), ...array_map(static fn(array $old): array => handbook_blocks($old['html'] ?? ''), $known));
    foreach (handbook_blocks($html) as $block) {
        if (!handbook_block_safe($block) && !in_array($block, $fixed, true)) handbook_refuse('Der Text enthält HTML, das im Handbuch nicht erlaubt ist.');
    }
    return ['html' => $html];
}

/** Rufname, Bild und Lage bleiben, daran hängen Karte und Rechner. */
function handbook_clean_station(array $station, mixed $sent): array {
    // Besonderheiten dürfen verlinken, siehe 2-WLF-K-1.
    $html = static fn(mixed $text): string => is_string($text) && handbook_inline_safe($text) ? $text : handbook_refuse('Ein Text der Wache enthält HTML, das nicht erlaubt ist.');
    $plain = static fn(mixed $text): string => is_string($text) && !preg_match('/[<>"\n]/', $text) ? trim($text) : handbook_refuse('Die Besatzung darf keine Anführungszeichen, spitzen Klammern oder Umbrüche enthalten.');
    if (!is_array($sent) || !is_array($sent['text'] ?? null) || count($sent['text']) !== count($station['text'])) handbook_refuse('Die Absätze der Wache passen nicht mehr.');
    $station['text'] = array_map($html, array_values($sent['text']));
    if (isset($station['poolText'])) $station['poolText'] = $html($sent['poolText'] ?? null);
    foreach (['fz', 'ab'] as $list) {
        foreach ($station[$list] ?? [] as $index => $vehicle) {
            $new = $sent[$list][$index] ?? null;
            if (!is_array($new) || ($new[0] ?? null) !== $vehicle[0]) handbook_refuse('Die Fahrzeuge der Wache haben sich geändert. Bitte neu laden.');
            if ($list === 'fz') $station[$list][$index][2] = $plain($new[2] ?? null);
            $station[$list][$index][3] = trim($html($new[3] ?? null));
        }
    }
    return $station;
}

function handbook_clean_structure(array $book, mixed $groups): array {
    $before = handbook_articles($book);
    $text = static function (mixed $value, string $what, int $max, bool $empty = false): string {
        $value = is_string($value) ? trim($value) : '';
        if ($value === '' && !$empty) handbook_refuse("$what fehlt.");
        if (mb_strlen($value) > $max || preg_match('/[<>&"\n]/', $value)) handbook_refuse("$what ist zu lang oder enthält eins der Zeichen < > & \".");
        return $value;
    };
    if (!is_array($groups) || $groups === []) handbook_refuse('Das Menü ist leer.');
    $seen = [];
    $clean = [];
    foreach (array_values($groups) as $group) {
        $name = $text($group['name'] ?? null, 'Der Name einer Kategorie', 60);
        if (in_array($name, array_column($clean, 'name'), true)) handbook_refuse("Die Kategorie „{$name}“ gibt es zweimal.");
        $articles = [];
        foreach (is_array($group['articles'] ?? null) ? array_values($group['articles']) : [] as $article) {
            $id = $article['id'] ?? null;
            if (!is_string($id) || !preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D', $id) || strlen($id) > 80) handbook_refuse('Die Adresse eines Artikels ist ungültig.');
            $title = $text($article['title'] ?? null, 'Der Titel eines Artikels', 80);
            if (isset($seen[$id])) handbook_refuse("Den Artikel „{$title}“ gibt es zweimal.");
            // Als Sprungziel vergeben: Zwei gleiche Ziele hielten den Bau an.
            if (!isset($before[$id]) && (in_array($id, HANDBOOK_RESERVED, true) || isset($book['anchors'][$id]))) handbook_refuse("Der Titel „{$title}“ ist im Handbuch schon vergeben, zum Beispiel als Überschrift. Bitte einen anderen wählen.");
            $seen[$id] = true;
            $articles[] = ($before[$id]['kind'] ?? '') === 'station' ? $before[$id]
                : ['id' => $id, 'title' => $title, 'text' => $text($article['text'] ?? null, "Die Kurzbeschreibung von „{$title}“", 300, true), 'kind' => 'text']
                    + (isset($before[$id]) && empty($before[$id]['empty']) ? [] : ['empty' => true]);
        }
        $clean[] = ['name' => $name, 'articles' => $articles];
    }
    foreach ($before as $id => $article) {
        if ($article['kind'] === 'station' && !isset($seen[$id])) handbook_refuse("„{$article['title']}“ hängt an Karte und Rechner und bleibt im Menü.");
    }
    return $clean;
}

/** Sprungziele, die im Text selbst stehen: ausdrückliche und die aus Überschriften, wie im Bau. */
function handbook_ids(string $html): array {
    preg_match_all('/ id="([^"]+)"/', $html, $explicit);
    preg_match_all('~<h2>(.*?)</h2>~', $html, $headings);
    $derived = array_map(static function (string $title): string {
        $plain = str_replace('&nbsp;', "\u{a0}", preg_replace('/<[^>]*>/', '', $title));
        $plain = strtr($plain, ['ä' => 'ae', 'ö' => 'oe', 'ü' => 'ue', 'ß' => 'ss', 'Ä' => 'Ae', 'Ö' => 'Oe', 'Ü' => 'Ue']);
        return strtolower(preg_replace('/\W+/', '-', $plain));
    }, $headings[1]);
    return [$explicit[1], $derived];
}

/** Alles, was den Bau anhielte oder ins Leere führte. Gibt die geänderten Dateien zurück, null löscht eine. */
function handbook_files(array $book, string $article, array $content): array {
    $text = json_encode($content, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    if (preg_match('/[–—]/u', $text)) handbook_refuse('Gedankenstriche nutzt das Handbuch nicht, der Bau der Website bricht daran ab.');
    if (isset($content['structure'])) return handbook_structure_files($book, $content['structure']);

    $articles = array_filter(handbook_articles($book), static fn(array $entry): bool => empty($entry['empty']));
    $targets = $book['anchors'] + $articles;
    if (isset($content['station'])) {
        $stations = handbook_decode($book, 'wachen.json');
        foreach ($stations as $index => $station) if ($station['anker'] === $article) $stations[$index] = $content['station'];
        $source = handbook_source($content);
        if (preg_match('/@\w+@/', $source)) handbook_refuse('Text zwischen zwei @ hält der Bau für einen Baustein.');
        $files = ['wachen.json' => handbook_json($stations)];
    } else {
        $source = $content['html'];
        if ($source === '') handbook_refuse('Der Artikel hat noch keinen Text.');
        $before = handbook_content($book, $article)['html'];
        $blocks = handbook_blocks($source);
        foreach ($blocks as $block) {
            if (handbook_block_safe($block) && preg_match('/@\w+@/', $block)) handbook_refuse('Text zwischen zwei @ hält der Bau für einen Baustein.');
        }
        foreach (handbook_blocks($before) as $block) {
            // Die Skripte der Seite suchen diese Teile.
            if (!handbook_block_safe($block) && preg_match('/@\w+@| id="/', $block) && !in_array($block, $blocks, true)) handbook_refuse('Rechner, Karten und Tabellen aus den Fahrzeugdaten lassen sich verschieben, aber nicht entfernen.');
        }
        [$explicit, $derived] = handbook_ids($source);
        [$oldExplicit, $oldDerived] = handbook_ids($before);
        if (count(array_unique($derived)) < count($derived)) handbook_refuse('Zwei Überschriften im Artikel heißen gleich.');
        foreach ($explicit as $index => $id) {
            if (in_array($id, array_slice($explicit, 0, $index), true) || isset($articles[$id]) || ($book['anchors'][$id] ?? $article) !== $article) handbook_refuse("Das Sprungziel #{$id} gibt es zweimal.");
        }
        $prefixed = static fn(array $ids): array => array_map(static fn(string $id): string => "$article-$id", $ids);
        $own = [...$explicit, ...$derived, ...$prefixed($derived), $article];
        $gone = array_filter(array_diff([...$oldExplicit, ...$oldDerived, ...$prefixed($oldDerived)], $own), static fn(string $id): bool => ($book['anchors'][$id] ?? '') === $article);
        $targets = array_diff_key($targets, array_flip($gone)) + array_flip($own);
        foreach ($gone as $id) {
            $from = handbook_links_to($book, $id, [$article]);
            if ($from !== null) handbook_refuse("Auf die Überschrift #{$id} verweist „{$from}“. Ändere erst den Link dort oder lass die Überschrift stehen.");
        }
        $files = ["$article.html" => $source . "\n"];
    }
    preg_match_all('/href="#([^"]+)"/', $source, $links);
    foreach ($links[1] as $id) if (!isset($targets[$id])) handbook_refuse("Das Ziel #{$id} gibt es im Handbuch nicht.");
    return $files;
}

/** Titel des ersten Artikels, der auf das Ziel verweist. */
function handbook_links_to(array $book, string $id, array $except): ?string {
    foreach (handbook_articles($book) as $article) {
        if (in_array($article['id'], $except, true) || !empty($article['empty'])) continue;
        $content = handbook_content($book, $article['id']);
        $source = handbook_source($content);
        if (str_contains($source, "href=\"#$id\"")) return $article['title'];
    }
    return null;
}

function handbook_structure_files(array $book, array $groups): array {
    $before = handbook_articles($book);
    // Bild, Kurztitel, Zeichen und Querverweise kennt der Editor nicht, sie bleiben.
    $fields = array_column(array_merge(...array_column(handbook_decode($book, 'aufbau.json'), 'artikel')), null, 'id');
    $kept = array_column(array_merge(...array_column($groups, 'articles')), null, 'id');
    $files = [];
    $gone = array_map('strval', array_keys(array_diff_key($before, $kept)));
    foreach (array_diff_key($before, $kept) as $id => $article) {
        if (!empty($article['empty'])) continue;
        $html = $book['files']["$id.html"];
        if (preg_match('/@\w+@|<(?!h2\b)\w+[^>]* id="/', $html)) handbook_refuse("„{$article['title']}“ enthält Rechner oder Karten und lässt sich nicht löschen.");
        [$explicit, $derived] = handbook_ids($html);
        foreach ([$id, ...$explicit, ...$derived, ...array_map(static fn(string $part): string => "$id-$part", $derived)] as $target) {
            if (($book['anchors'][$target] ?? $id) !== $id) continue;
            $from = handbook_links_to($book, $target, $gone);
            if ($from !== null) handbook_refuse("„{$article['title']}“ lässt sich nicht löschen, darauf verweist noch „{$from}“.");
        }
        $files["$id.html"] = null;
    }
    $structure = array_map(static fn(array $group): array => ['name' => $group['name'], 'artikel' => array_map(static function (array $article) use ($fields, $kept, $before): array {
        $id = $article['id'];
        if ($article['kind'] === 'station') return ['id' => $id];
        $entry = array_merge(['id' => $id, 'titel' => ''], $fields[$id] ?? []);
        // Der Kurztitel gehört zum alten Titel.
        if (isset($before[$id]) && $before[$id]['title'] !== $article['title']) unset($entry['kurz']);
        $entry['titel'] = $article['title'];
        $entry['text'] = $article['text'];
        if (isset($entry['siehe'])) {
            $entry['siehe'] = array_values(array_filter($entry['siehe'], static fn(string $other): bool => isset($kept[$other])));
            if ($entry['siehe'] === []) unset($entry['siehe']);
        }
        return $entry;
    }, $group['articles'])], $groups);
    return $files + ['aufbau.json' => handbook_json($structure)];
}
