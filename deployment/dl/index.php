<?php
declare(strict_types=1);

// Einstieg für dl.aublst.de. Apache leitet jede Anfrage /<sha256>?e=..&s=..
// hierher (siehe .htaccess), die Datei prüft nur die Signatur und gibt die
// Auslieferung per X-Sendfile an Apache zurück. Pfad zum Backend anpassen.
const AUBLST_BACKEND = '/var/www/aublst/backend';

require AUBLST_BACKEND . '/config.php';
require AUBLST_BACKEND . '/src/mod_link.php';

$sha256 = (string)($_GET['h'] ?? '');
if (!mod_link_valid($sha256, (string)($_GET['e'] ?? ''), (string)($_GET['s'] ?? ''), DL_SIGNING_KEY, time())) {
    http_response_code(403);
    exit;
}
$packed = mod_store_packed_path(MOD_STORE_DIR, $sha256);
$path = is_file($packed) ? $packed : mod_store_path(MOD_STORE_DIR, $sha256);
if (MOD_STORE_DIR === '' || !is_file($path)) {
    http_response_code(404);
    exit;
}
if (!is_file(mod_store_pack_marker(MOD_STORE_DIR))) @touch(mod_store_pack_marker(MOD_STORE_DIR));
header('Content-Type: application/octet-stream');
header('Cache-Control: private, max-age=3600');
if ($path === $packed) {
    // Hubs vor 2.0 und ein Browser ohne gzip bekommen die Datei entpackt.
    if (!str_contains(strtolower((string)($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '')), 'gzip')) {
        readgzfile($packed);
        exit;
    }
    // mod_xsendfile verwirft Content-Encoding, deshalb setzt es die .htaccess anhand dieser Zeile.
    header('X-Gepackt: 1');
}
header('X-Sendfile: ' . $path);
