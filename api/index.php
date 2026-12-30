<?php
declare(strict_types=1);

ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
require __DIR__.'/../includes/db.php';
require __DIR__.'/../includes/reserve.php';

class HotelError extends Exception {}

function ensure(bool $condition,string $message,int $code=422): void {
    if (!$condition) throw new HotelError($message,$code);
}
function field(string $key, int $limit, bool $required=true): string {
    global $input;
    $value=$input[$key]??'';
    ensure(is_string($value) && strlen($value)<=$limit && (!$required || trim($value)!==''),
        "Check the $key field (up to $limit bytes).");
    return trim($value);
}
function number(string $key,int $min,int $max): int {
    global $input;
    $value=filter_var($input[$key]??null,FILTER_VALIDATE_INT);
    ensure($value!==false && $value>=$min && $value<=$max,"Choose $key between $min and $max.");
    return $value;
}
function emailField(): string {
    $email=strtolower(field('email',190));
    ensure((bool)filter_var($email,FILTER_VALIDATE_EMAIL),'Enter a valid email address.');
    return $email;
}
function throttle(string $action,int $limit): void {
    $now=time();
    $address = getenv('VERCEL') ? ($_SERVER['HTTP_X_VERCEL_FORWARDED_FOR']??$_SERVER['REMOTE_ADDR']) : $_SERVER['REMOTE_ADDR'];
    $bucket=hash('sha256',$action.'|'.$address.'|'.intdiv($now,600));
    query('INSERT INTO au_limits(bucket,attempts,expires) VALUES(?,1,?) ON DUPLICATE KEY UPDATE attempts=attempts+1',[$bucket,$now+601]);
    ensure(one('SELECT attempts FROM au_limits WHERE bucket=?',[$bucket])['attempts']<=$limit,'Please try again in 10 minutes.',429);
    if (random_int(1,30)===1) {
        query('DELETE FROM au_limits WHERE expires<?',[$now]);
        query('DELETE FROM au_sessions WHERE expires<?',[$now]);
    }
}
function cookieToken(): string {
    return hash('sha256',(string)($_COOKIE['aurea']??''));
}
function userInfo(): ?array {
    if (empty($_COOKIE['aurea'])) return null;
    return one("SELECT u.id,u.name,u.email,u.role FROM au_sessions s JOIN au_users u ON u.id=s.user_id
        WHERE s.token=? AND s.expires>?",[cookieToken(),time()]);
}
function setLogin(?array $user): array {
    $expires=$user ? time()+($user['role']==='staff' ? 43200 : 1209600) : 1;
    $token=$user ? bin2hex(random_bytes(32)) : '';
    if (!empty($_COOKIE['aurea'])) query('DELETE FROM au_sessions WHERE token=?',[cookieToken()]);
    if ($user) query('INSERT INTO au_sessions(token,user_id,expires) VALUES(?,?,?)',[hash('sha256',$token),$user['id'],$expires]);
    setcookie('aurea',$token,['expires'=>$expires,'path'=>'/','httponly'=>true,
        'secure'=>(bool)getenv('VERCEL') || !empty($_SERVER['HTTPS']),'samesite'=>'Lax']);
    return ['user'=>$user];
}
function authenticate(bool $new): array {
    global $input;
    throttle('login',25);
    $email=emailField();
    $pw=$input['password']??'';
    ensure(is_string($pw) && strlen($pw)>=8 && strlen($pw)<=72 && !str_contains($pw,"\0"),'Enter a password of 8 to 72 bytes.');
    if ($new) {
        $name=field('name',100);
        try {
            query('INSERT INTO au_users(name,email,password_hash,created_at) VALUES(?,?,?,?)',
                [$name,$email,password_hash($pw,PASSWORD_DEFAULT),time()]);
        } catch (mysqli_sql_exception $e) {
            if ($e->getCode()===1062) throw new HotelError('That email is already registered. Sign in to continue.',409);
            throw $e;
        }
    }
    $u=one('SELECT id,name,email,role,password_hash FROM au_users WHERE email=?',[$email]);
    ensure($u && password_verify($pw,$u['password_hash']),'Email or password is incorrect.',401);
    unset($u['password_hash']);
    return setLogin($u);
}
function dispatch(): array {
    $op=field('op',24);
    if ($op==='register' || $op==='login') return authenticate($op==='register');
    if ($op==='logout') return setLogin(null);
    if ($op==='availability') return availability();
    if ($op==='contact') {
        throttle('message',6);
        query('INSERT INTO au_messages(name,email,message,created_at) VALUES(?,?,?,?)',
            [field('name',100),emailField(),field('message',1500),time()]);
        return ['ok'=>true];
    }
    $u=userInfo();
    $staff=($u['role']??'')==='staff';
    if ($op==='init') {
        return ['user'=>$u,'today'=>date('Y-m-d'),'now'=>date('H:i'),'times'=>TIMES,
            'offers'=>rows('SELECT * FROM au_offers'.($staff?'':' WHERE active=1'))];
    }
    ensure((bool)$u,'Please sign in again to continue.',401);
    if ($op==='reserve') return reserve($u);
    if ($op==='change') return changeBooking($u);
    if ($op==='mine') return ['bookings'=>rows('SELECT b.*,o.name,o.kind FROM au_bookings b JOIN au_offers o ON o.code=b.offer WHERE user_id=? ORDER BY b.created_at DESC',[$u['id']])];
    ensure($staff,'Front desk access required.',403);
    if ($op==='desk') return [
        'bookings'=>rows('SELECT b.*,o.name,o.kind FROM au_bookings b JOIN au_offers o ON o.code=b.offer ORDER BY b.created_at DESC'),
        'units'=>rows("SELECT u.*,o.kind,o.name FROM au_units u JOIN au_offers o ON o.code=u.offer ORDER BY u.label"),
        'messages'=>rows('SELECT * FROM au_messages ORDER BY resolved,created_at DESC'),
        'offers'=>rows('SELECT * FROM au_offers ORDER BY kind,rate')
    ];
    if ($op==='upkeep') return updateUnit();
    if ($op==='offer') {
        $code=field('offer',24);
        $o=one('SELECT kind FROM au_offers WHERE code=?',[$code]);
        ensure((bool)$o,'Unknown service.');
        query('UPDATE au_offers SET rate=?,active=? WHERE code=?',[number('rate',$o['kind']==='dining'?0:1,10000000),number('active',0,1),$code]);
        return ['ok'=>true];
    }
    if ($op==='resolve') {
        query('UPDATE au_messages SET resolved=? WHERE id=?',[number('resolved',0,1),number('id',1,PHP_INT_MAX)]);
        return ['ok'=>true];
    }
    throw new HotelError('Unknown request.',404);
}

try {
    // No cross-origin preflight allowed. All requests require a non-simple header, including sign-in.
    ensure($_SERVER['REQUEST_METHOD']==='POST' && ($_SERVER['HTTP_X_AUREA']??'')==='1'
        && str_starts_with($_SERVER['CONTENT_TYPE']??'','application/json')
        && in_array($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin',['same-origin','none'],true),'Invalid request.',403);
    $input=json_decode(file_get_contents('php://input',false,null,0,16384),true);
    ensure(is_array($input),'Invalid data.');
    $db=connectHotel();
    echo json_encode(dispatch(),JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
} catch (HotelError $e) {
    http_response_code($e->getCode() ?: 422);
    echo json_encode(['error'=>$e->getMessage()]);
} catch (Throwable $e) {
    $conflict=in_array($e->getCode(),[1062,1213,1205,9007],true);
    error_log('Hotel API '.get_class($e).' '.$e->getCode().' at '.basename($e->getFile()).':'.$e->getLine());
    http_response_code($conflict ? 409 : 503);
    echo json_encode(['error'=>$conflict?'Availability changed. Please check again.':'The reservation service is unavailable. Please try again shortly.']);
}
