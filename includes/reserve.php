<?php
declare(strict_types=1);

const TIMES = [
    'rooms'=>['night'],
    'dining'=>['08:00','09:30','11:00','12:30','14:00','15:30','17:00','18:30','20:00','21:30'],
    'events'=>['10:00','17:00'],
    'transfers'=>['00:00','03:00','06:00','09:00','12:00','15:00','18:00','21:00']
];

function serviceDate(string $key): string {
    $date = field($key,10);
    $parsed = DateTimeImmutable::createFromFormat('!Y-m-d',$date);
    ensure($parsed && $parsed->format('Y-m-d') === $date && $date >= date('Y-m-d')
        && $date <= date('Y-m-d',strtotime('+400 days')), 'Choose a valid date within the next 400 days.');
    return $date;
}

function requestDetails(): array {
    $kind = field('kind',16);
    ensure(isset(TIMES[$kind]),'Select a service.');
    $rooms = $kind === 'rooms';
    $arrival = serviceDate('arrival');
    $departure = $rooms ? serviceDate('departure') : $arrival;
    $nights = $rooms ? (int)((strtotime($departure)-strtotime($arrival))/86400) : 1;
    ensure($nights >= 1 && $nights <= 30,'Choose a stay of 1 to 30 nights.');
    $slot = $rooms ? 'night' : field('slot',12);
    ensure(in_array($slot,TIMES[$kind],true),'Choose an available time.');
    ensure($rooms || strtotime("$arrival $slot") > time(),'That time has passed. Choose a later time.');
    $quantity = $rooms ? number('quantity',1,4) : 1;
    $guests = number('guests',$quantity,150);
    return compact('kind','arrival','departure','slot','nights','quantity','guests');
}

function freeUnits(array $d, ?string $code=null): array {
    $end = $d['kind']==='rooms' ? $d['departure'] : date('Y-m-d',strtotime($d['arrival'].' +1 day'));
    $sql = "SELECT u.offer,u.label FROM au_units u JOIN au_offers o ON o.code=u.offer
            WHERE o.kind=? AND o.active=1 AND u.upkeep <> 'Maintenance'
            AND o.capacity * ? >= ? AND NOT EXISTS (
                SELECT 1 FROM au_occupancy a WHERE a.unit=u.label AND a.service_date>=?
                  AND a.service_date<? AND a.slot=?
            )";
    $args = [$d['kind'],$d['quantity'],$d['guests'],$d['arrival'],$end,$d['slot']];
    if ($code) {
        $sql .= ' AND o.code=?';
        $args[]=$code;
    }
    $byOffer=[];
    foreach(rows($sql." ORDER BY (u.upkeep='Ready') DESC,u.label",$args) as $unit) {
        $byOffer[$unit['offer']][] = $unit['label'];
    }
    return $byOffer;
}

function availability(): array {
    $d = requestDetails();
    $available = [];
    foreach (freeUnits($d) as $code=>$units) {
        if (count($units) >= $d['quantity']) $available[$code]=count($units);
    }
    return ['available'=>(object)$available];
}

function reserve(array $user): array {
    throttle('reserve-'.$user['id'],30);
    $d=requestDetails();
    $code=field('offer',24);
    $notes=field('notes',500,false);
    ensure($d['kind']!=='transfers' || $notes!=='','Enter pickup details for your airport transfer.');
    $staff=$user['role']==='staff';
    $name=$staff ? field('guest',100) : $user['name'];
    $email=$staff ? emailField() : $user['email'];
    $owner=$staff ? null : $user['id'];
    return transaction(function() use ($d,$code,$notes,$name,$email,$owner) {
        // Lock the product before allocating physical units. The unique calendar key is
        // the final guard against two concurrent transactions selling the same slot.
        $o=one("SELECT * FROM au_offers WHERE code=? AND kind=? AND active=1 FOR UPDATE",[$code,$d['kind']]);
        ensure((bool)$o,'This option is no longer offered.',409);
        $amount=$o['rate']*$d['nights']*$d['quantity'];
        ensure(number('amount',0,2000000000)===$amount,'The rate changed. Refresh to see the new price.',409);
        $units=array_slice(freeUnits($d,$code)[$code]??[],0,$d['quantity']);
        ensure(count($units)===$d['quantity'],'No longer available for this party and time. Try different dates or another option.',409);
        $ref='AU-'.strtoupper(bin2hex(random_bytes(4)));
        query("INSERT INTO au_bookings(ref,user_id,guest,email,offer,arrival,departure,slot,guests,units,amount,notes,created_at)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",[$ref,$owner,$name,$email,$code,$d['arrival'],$d['departure'],
               $d['slot'],$d['guests'],implode(', ',$units),$amount,$notes,time()]);
        $params=[];
        foreach ($units as $unit) {
            for ($i=0;$i<$d['nights'];$i++) {
                array_push($params,$unit,date('Y-m-d',strtotime($d['arrival']." +$i days")),$d['slot'],$ref);
            }
        }
        $values=implode(',',array_fill(0,count($params)/4,'(?,?,?,?)'));
        query("INSERT INTO au_occupancy(unit,service_date,slot,booking) VALUES $values",$params);
        return ['booking'=>one('SELECT * FROM au_bookings WHERE ref=?',[$ref])];
    });
}

function changeBooking(array $user): array {
    $ref=field('ref',11);
    $action=field('action',20);
    $staff=$user['role']==='staff';
    return transaction(function() use ($user,$ref,$action,$staff) {
        $b=one("SELECT b.*,o.kind FROM au_bookings b JOIN au_offers o ON b.offer=o.code WHERE b.ref=? FOR UPDATE",[$ref]);
        ensure($b && ($staff || (int)$b['user_id']===(int)$user['id']),'Booking not found.',404);
        $room=$b['kind']==='rooms';
        $today=date('Y-m-d');
        if ($action==='reschedule') {
            ensure($b['status']==='Confirmed' && !$b['paid_at'] && $b['arrival'] >= $today,
                'Only upcoming, unpaid reservations can be moved.',409);
            $arrival=serviceDate('arrival');
            $length=$room ? (int)((strtotime($b['departure'])-strtotime($b['arrival']))/86400) : 1;
            $departure=$room ? date('Y-m-d',strtotime("$arrival +$length days")) : $arrival;
            $slot=$room ? 'night' : field('slot',12);
            ensure($departure<=date('Y-m-d',strtotime('+400 days')),'Choose an earlier date.');
            ensure(in_array($slot,TIMES[$b['kind']],true) && ($room ||
                (strtotime($arrival.' '.$slot)>time() && strtotime($b['arrival'].' '.$b['slot'])>time())),
                'Please select an upcoming time.');
            $units=explode(', ',$b['units']);
            $offer=one('SELECT active FROM au_offers WHERE code=? FOR UPDATE',[$b['offer']]);
            ensure((bool)$offer['active'],'This listing is paused. Please contact the front desk.');
            // Retain the assigned units and agreed price. A calendar conflict rolls back all changes.
            query('DELETE FROM au_occupancy WHERE booking=?',[$ref]);
            $params=[];
            foreach ($units as $unit) {
                for ($i=0;$i<$length;$i++) {
                    array_push($params,$unit,date('Y-m-d',strtotime("$arrival +$i days")),$slot,$ref);
                }
            }
            $values=implode(',',array_fill(0,count($params)/4,'(?,?,?,?)'));
            query("INSERT INTO au_occupancy(unit,service_date,slot,booking) VALUES $values",$params);
            query('UPDATE au_bookings SET arrival=?,departure=?,slot=? WHERE ref=?',[$arrival,$departure,$slot,$ref]);
        } elseif ($action==='cancel') {
            ensure($b['status']==='Confirmed' && !$b['paid_at'],'Only unpaid, confirmed reservations can be cancelled.',409);
            ensure($staff || ($room ? $b['arrival'] >= $today : strtotime($b['arrival'].' '.$b['slot'])>time()),
                   'Please contact the front desk about this reservation.');
            query("UPDATE au_bookings SET status='Cancelled' WHERE ref=?",[$ref]);
            query('DELETE FROM au_occupancy WHERE booking=?',[$ref]);
        } else {
            ensure($staff,'Staff access required.',403);
            if ($action==='pay') {
                $method=field('method',16);
                ensure(in_array($method,['Cash','Card','UPI'],true),'Select a payment method.');
                ensure(!$b['paid_at'] && $b['amount']>0 && $b['status']!=='Cancelled','No outstanding payment.',409);
                query('UPDATE au_bookings SET paid_by=?,paid_at=? WHERE ref=?',[$method,time(),$ref]);
            } elseif ($action==='checkin') {
                ensure($room && $b['status']==='Confirmed' && $b['arrival']<=$today && $today<$b['departure'],
                       'Check-in is available during the booked stay.',409);
                foreach (explode(', ',$b['units']) as $unit) {
                    $row=one('SELECT upkeep FROM au_units WHERE label=? FOR UPDATE',[$unit]);
                    ensure($row['upkeep']==='Ready','Housekeeping must release room '.$unit.' first.',409);
                    ensure(!one("SELECT a.unit FROM au_occupancy a JOIN au_bookings b ON b.ref=a.booking
                        WHERE a.unit=? AND b.status='Checked in' LIMIT 1",[$unit]),'Room '.$unit.' is still occupied.',409);
                }
                query("UPDATE au_bookings SET status='Checked in' WHERE ref=?",[$ref]);
            } elseif ($action==='complete') {
                ensure($room ? $b['status']==='Checked in' : ($b['status']==='Confirmed' && $b['arrival']<=$today),
                    'This reservation is not ready for completion.',409);
                ensure(!$b['amount'] || $b['paid_at'],'Record the payment before completing this reservation.',409);
                if ($room) {
                    foreach (explode(', ',$b['units']) as $unit) {
                        query("UPDATE au_units SET upkeep='Cleaning' WHERE label=?",[$unit]);
                    }
                    query("DELETE FROM au_occupancy WHERE booking=? AND service_date>=?",[$ref,$today]);
                }
                query("UPDATE au_bookings SET status='Completed' WHERE ref=?",[$ref]);
            } else throw new HotelError('Unknown action.');
        }
        return ['ok'=>true];
    });
}

function updateUnit(): array {
    $label=field('label',24);
    $state=field('upkeep',16);
    ensure(in_array($state,['Ready','Cleaning','Maintenance'],true),'Choose a room condition.');
    return transaction(function() use ($label,$state) {
        $unit=one('SELECT offer FROM au_units WHERE label=?',[$label]);
        ensure((bool)$unit,'Unknown unit.');
        one('SELECT code FROM au_offers WHERE code=? FOR UPDATE',[$unit['offer']]);
        one('SELECT label FROM au_units WHERE label=? FOR UPDATE',[$label]);
        $live=rows("SELECT DISTINCT b.status FROM au_bookings b JOIN au_occupancy c ON c.booking=b.ref
            WHERE c.unit=? AND (b.status='Checked in' OR (b.status='Confirmed' AND c.service_date>=?))",
            [$label,date('Y-m-d')]);
        ensure(!in_array('Checked in',array_column($live,'status'),true),'Room is occupied.',409);
        ensure($state!=='Maintenance' || !$live,'Move or cancel upcoming reservations before maintenance.',409);
        query('UPDATE au_units SET upkeep=? WHERE label=?',[$state,$label]);
        return ['ok'=>true];
    });
}
