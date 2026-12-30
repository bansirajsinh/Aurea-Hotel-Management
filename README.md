# Aurea-Hotel-Management

**Auréa - Hotel management System**

A guest booking portal and front desk for a fictional resort in South Goa. Built with PHP 8.2+, MySQLi, MySQL-compatible storage, plain HTML, CSS and JavaScript modules.

## Running locally

1. Create an empty MySQL or MariaDB database with the utf8mb4 character set.
2. Supply DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME in your process environment. Use 127.0.0.1 for local development. Connections to remote databases require verified TLS. DB_CA can point to a CA bundle.
3. Set ADMIN_EMAIL and ADMIN_PASSWORD (12–72 bytes) for initial staff creation. Run `php scripts/setup.php` and then remove the two admin variables. Existing accounts and edited rates are left unchanged. Never use an existing guest address to provision staff.
4. Run `php -S 127.0.0.1:8173 -t public router.php` from the repository root. Only public/ should be served as static content. Open http://127.0.0.1:8173.

## Operating assumptions

Pricing is in INR, including applicable taxes. Booking dates and service slots use Asia/Kolkata. A stay is priced per room per night, from one to thirty nights. The departure date is available for a new arrival. Venue, dining and transfer reservations cover one fixed slot. Dining reservations are free by default and exclude the restaurant bill. Payments are collected at the property. The desk records cash, card or UPI receipts. No card details are collected.

Inventory and sample rates are seeded by scripts/setup.php. The resort, imagery and inventory are illustrative. Set the actual property details, policies and prices before accepting real bookings.

## Hosting

Deploy the repository from its root with Vercel using vercel.json. The static site lives under public/ and the PHP function at api/index.php uses the community vercel-php runtime. Use a dedicated TiDB database and a scoped SQL user. Initialize via scripts/setup.php before launch. Set the DB_* connection variables in Vercel. Do not upload environment files or staff credentials.

## Credits

Original Hotel Management project by Priyansh Kotecha, Aayush Trivedi and Bansirajsinh Gohil. Auréa uses locally hosted DM Sans and EB Garamond fonts, Lucide icons and generated resort imagery. License files accompany the assets.
