<?php
declare(strict_types=1);
date_default_timezone_set('Asia/Kolkata');
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

function connectHotel(): mysqli {
    $host = getenv('DB_HOST') ?: '';
    $local = in_array($host, ['127.0.0.1','localhost'], true) && !getenv('VERCEL');
    if (!$host || !getenv('DB_USER') || !getenv('DB_NAME')) {
        throw new RuntimeException('Missing database configuration');
    }
    $db = mysqli_init();
    $db->options(MYSQLI_OPT_CONNECT_TIMEOUT, 7);
    $flags = 0;
    if (!$local || getenv('DB_TLS') === '1') {
        $ca = getenv('DB_CA') ?: (PHP_OS_FAMILY === 'Windows'
            ? ini_get('curl.cainfo') : '/etc/pki/tls/certs/ca-bundle.crt');
        if (!is_file($ca)) $ca = '/etc/ssl/certs/ca-certificates.crt';
        $db->ssl_set(null, null, is_file($ca) ? $ca : null, null, null);
        $db->options(MYSQLI_OPT_SSL_VERIFY_SERVER_CERT, true);
        $flags = MYSQLI_CLIENT_SSL;
    }
    $db->real_connect($host, getenv('DB_USER'), (string)getenv('DB_PASSWORD'),
        getenv('DB_NAME'), (int)(getenv('DB_PORT') ?: 4000), null, $flags);
    $db->set_charset('utf8mb4');
    if ($flags && !$db->query("SHOW STATUS LIKE 'Ssl_cipher'")->fetch_row()[1]) {
        throw new RuntimeException('TLS required');
    }
    return $db;
}
function query(string $sql, array $values = []): mysqli_result|bool {
    global $db;
    return $db->execute_query($sql, $values);
}
function rows(string $sql, array $values = []): array {
    return query($sql, $values)->fetch_all(MYSQLI_ASSOC);
}
function one(string $sql, array $values = []): ?array {
    return query($sql, $values)->fetch_assoc();
}
function transaction(callable $work): mixed {
    global $db;
    $db->begin_transaction();
    try {
        $result = $work();
        $db->commit();
        return $result;
    } catch (Throwable $e) {
        $db->rollback();
        throw $e;
    }
}
