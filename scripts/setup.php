<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require __DIR__.'/../includes/db.php';
$db = connectHotel();
foreach (explode(';', file_get_contents(__DIR__.'/../database/schema.sql')) as $statement) {
    if (trim($statement) !== '') $db->query($statement);
}
$inventory = [
    ['garden','rooms','Garden Terrace Room',2,8500,['101','102','103','104']],
    ['ocean','rooms','Ocean View Suite',3,14500,['201','202','203']],
    ['villa','rooms','Private Pool Villa',4,24500,['301','302']],
    ['family','rooms','Family Residence',6,19500,['401','402']],
    ['tide','dining','Tide • Seafront dining',4,0,['Sea 1','Sea 2','Sea 3','Sea 4']],
    ['grove','dining','The Palm Courtyard',8,0,['Palm 1','Palm 2','Palm 3']],
    ['pavilion','events','The Grand Pavilion',150,125000,['Pavilion']],
    ['terrace','events','Sunset Terrace',60,75000,['Terrace']],
    ['dabolim','transfers','Dabolim Airport',3,2200,['Sedan A','Sedan B']],
    ['mopa','transfers','Manohar Airport, Mopa',3,3800,['Sedan C','Sedan D']]
];
transaction(function() use ($inventory) {
    foreach ($inventory as [$code,$kind,$name,$max,$price,$units]) {
        query('INSERT IGNORE INTO au_offers(code,kind,name,capacity,rate) VALUES(?,?,?,?,?)',
              [$code,$kind,$name,$max,$price]);
        foreach ($units as $unit) query('INSERT IGNORE INTO au_units(label,offer) VALUES(?,?)',[$unit,$code]);
    }
});
if ($email = getenv('ADMIN_EMAIL')) {
    $pw = (string)getenv('ADMIN_PASSWORD');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pw)<12 || strlen($pw)>72) {
        exit("Supply a valid admin email and 12–72 byte password.\n");
    }
    // Never promote an existing public registration by email.
    if (!one('SELECT id FROM au_users WHERE email=?',[$email])) {
        query("INSERT INTO au_users(name,email,password_hash,role,created_at) VALUES('Front Desk',?,?,'staff',?)",
              [strtolower($email),password_hash($pw,PASSWORD_DEFAULT),time()]);
        echo "Created staff account.\n";
    } else {
        echo "Existing account left unchanged.\n";
    }
}
echo "Auréa database ready.\n";
