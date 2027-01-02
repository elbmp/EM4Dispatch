<?php
declare(strict_types=1);

// Befehle für Submods ab Code 500. Die Leitstelle schickt sie nur, wenn Adapter
// und Mod sie gemeldet haben. Alte Adapter und die originale AUBMP bekommen so
// nie etwas, das sie nicht kennen.

// 505 Klinik zuweisen, 506 Sprechaufforderung (J), 507 nächste Alarmierung ohne Sondersignal, 508 Status setzen. 501 schaltet frei.
// 509 ist kein Befehl: Beide Seiten zeigen damit, dass das 505 auch für Christoph Elbstadt gilt.
const GAME_FEATURE_RTH_HOSPITAL = 509;
const GAME_COMMAND_CODES = [505, 506, 507, 508, GAME_FEATURE_RTH_HOSPITAL];
// Länger still, und der Adapter gilt als weg: ein J käme sonst Minuten später an.
const GAME_COMMAND_ADAPTER_MAX_AGE = 15;
const GAME_COMMAND_SYNC_SECONDS = 30;
const GAME_COMMAND_FIELD_MAX = 64;

function game_command_enabled(array $session, int $code, DateTimeImmutable $now): bool {
    $status = adapter_status_view($session, $now);
    if ($status === null || $status['age'] > GAME_COMMAND_ADAPTER_MAX_AGE) return false;
    if (($status['game_command'] ?? 0) < 1) return false;
    return in_array($code, $status['game_features']['commands'] ?? [], true);
}

// Die Mod trennt Felder mit | und Befehle mit Zeilenumbrüchen.
function game_command_fields_valid(array $fields): bool {
    foreach ($fields as $field) {
        if (!is_int($field) && !is_string($field)) return false;
        $text = (string)$field;
        if (mb_strlen($text) > GAME_COMMAND_FIELD_MAX || preg_match('/[|\r\n]/', $text)) return false;
    }
    return true;
}

// Ein Abgleich: 501 mit den Codes, die beide Seiten können, danach jede offene
// Klinikvormerkung und jede Sperre (508 mit Status 6). Die Mod löscht beim 501 alle Klinik-Merker und setzt sie
// aus den folgenden 505 neu, so kommen auch Löschungen der Leitstelle an.
function game_sync_payloads(array $announced, array $reservations, array $locked = []): array {
    if (!in_array(501, $announced, true)) return [];
    $codes = array_values(array_intersect(GAME_COMMAND_CODES, $announced));
    // Ein Code je Feld, so liest die Mod sie mit demselben strtok wie alle Felder.
    $payloads = [['code' => 501, 'fields' => $codes]];
    if (in_array(508, $codes, true)) {
        foreach ($locked as $game_vehicle_id) $payloads[] = ['code' => 508, 'fields' => [(string)$game_vehicle_id, 6, 1]];
    }
    if (!in_array(505, $codes, true)) return $payloads;
    foreach ($reservations as $reservation) {
        if (($reservation['status'] ?? '') !== 'reserved') continue;
        $payloads[] = ['code' => 505, 'fields' => [(string)$reservation['game_vehicle_id'], $reservation['game_hospital_id'], (string)($reservation['bed_type'] ?? 'ward')]];
    }
    return $payloads;
}

// Beim adapter_log, höchstens alle 30 s je Sitzung. Bleibt der Abgleich aus,
// fällt die Mod nach 90 s auf das Verhalten der AUBMP zurück.
function send_game_sync(PDO $pdo, array $session, DateTimeImmutable $now): void {
    if (!game_command_enabled($session, 501, $now)) return;
    $sid = (int)$session['id'];
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM commands WHERE session_id = ? AND type = 'game_command'
        AND JSON_EXTRACT(payload, '$.code') = 501 AND created_at > NOW() - INTERVAL " . GAME_COMMAND_SYNC_SECONDS . " SECOND");
    $stmt->execute([$sid]);
    if ((int)$stmt->fetchColumn() > 0) return;

    $stmt = $pdo->prepare("SELECT v.game_vehicle_id, h.game_hospital_id, r.status, r.bed_type FROM hospital_reservations r
        JOIN vehicles v ON v.id = r.vehicle_id AND v.session_id = r.session_id
        JOIN hospitals h ON h.id = r.hospital_id AND h.session_id = r.session_id
        WHERE r.session_id = ? AND r.status = 'reserved'");
    $stmt->execute([$sid]);
    $status = adapter_status_view($session, $now);
    $locked = $pdo->prepare('SELECT game_vehicle_id FROM vehicles WHERE session_id = ? AND unavailable_override = 2');
    $locked->execute([$sid]);
    $payloads = game_sync_payloads($status['game_features']['commands'] ?? [], $stmt->fetchAll(), $locked->fetchAll(PDO::FETCH_COLUMN));
    // Eine Transaktion, damit 501 und die 505 im selben Abruf beim Adapter landen.
    $pdo->beginTransaction();
    foreach ($payloads as $payload) {
        insert_game_command($pdo, $sid, $payload['code'], $payload['fields']);
    }
    $pdo->commit();
}

// Klinikzuweisung ins Spiel, -1 nimmt sie zurück. Der Bettentyp zieht die
// Vormerkung im Spiel vom richtigen Bereich ab, alte Mods lesen nur zwei Felder.
function send_hospital_assignment(PDO $pdo, array $session, string $game_vehicle_id, string $game_hospital_id, ?string $bed_type = null): void {
    if (!game_command_enabled($session, 505, new DateTimeImmutable('now', app_time_zone()))) return;
    $fields = [$game_vehicle_id, $game_hospital_id];
    if ($bed_type !== null) $fields[] = $bed_type;
    insert_game_command($pdo, (int)$session['id'], 505, $fields);
}

// Lehnt das Spiel einen gesetzten Status ab, nennt es den Grund als Kürzel.
const STATUS_REFUSALS = [
    'patient' => 'Patient an Bord',
    'crew' => 'Besatzung nicht vollständig an Bord',
    'setup' => 'Fahrzeug ist noch aufgebaut oder Gerät im Einsatz',
    'desi' => 'Fahrzeug muss erst desinfiziert werden',
    'home' => 'Fahrzeug steht am Standort',
    'away' => 'Fahrzeug steht nicht am Standort',
    'station' => 'Fahrzeug ist nicht ausgerückt',
    'reserve' => 'Fahrzeug ist im Spiel gerade nicht verfügbar',
    'blocked' => 'Fahrzeug ist außer Dienst',
];

function status_refusal_message(array $m, string $label): array {
    if (!isset($m['refused_status'])) return $m;
    $m['message'] = 'Status abgelehnt'; // die Spalte fasst 20 Zeichen
    $m['long_message'] = 'Status ' . (int)$m['refused_status'] . ' für ' . $label . ' nicht übernommen: '
        . (STATUS_REFUSALS[(string)($m['reason'] ?? '')] ?? 'vom Spiel abgelehnt');
    return $m;
}

// Ohne Feld wie bisher mit Sondersignal, null heißt ungültig.
function assign_signal(array $data): ?int {
    if (!array_key_exists('signal', $data)) return 1;
    if (in_array($data['signal'], [1, true, '1'], true)) return 1;
    if (in_array($data['signal'], [0, false, '0'], true)) return 0;
    return null;
}

// 507 gilt für den folgenden Alarm des Fahrzeugs, deshalb direkt davor in derselben Transaktion.
function insert_assign_command(PDO $pdo, array $session, array $payload, int $signal): int {
    $game_vehicle_id = (string)($payload['game_vehicle_id'] ?? '');
    if ($signal === 0 && $game_vehicle_id !== ''
        && game_command_enabled($session, 507, new DateTimeImmutable('now', app_time_zone()))) {
        insert_game_command($pdo, (int)$session['id'], 507, [$game_vehicle_id]);
    }
    return insert_command($pdo, (int)$session['id'], 'assign', $payload);
}

function insert_game_command(PDO $pdo, int $session_id, int $code, array $fields): bool {
    if (!game_command_fields_valid($fields)) return false;
    insert_command($pdo, $session_id, 'game_command', ['code' => $code, 'fields' => array_values($fields)]);
    return true;
}
