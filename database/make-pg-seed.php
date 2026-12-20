<?php
// Builds seed.pg.sql (PostgreSQL) from seed.sql (MySQL) so both stay in step.
//   php database/make-pg-seed.php
declare(strict_types=1);

$sql = file_get_contents(__DIR__ . '/seed.sql');
$sql = preg_replace('/^\s*(USE|SET NAMES)\b[^;]*;\s*$/mi', '', $sql);
$sql = str_replace('`', '"', $sql);
$sql = preg_replace('/\bJSON_ARRAY\(/i', 'json_build_array(', $sql);

$sql = "-- GENERATED from seed.sql by make-pg-seed.php — edit seed.sql, then re-run the script.\n"
     . "SET TIME ZONE 'Asia/Kolkata';\n" . $sql . "\n"
     . "-- explicit ids above: move the identity counters past them\n";
foreach (['roles', 'collections'] as $t) {
    $sql .= "SELECT setval(pg_get_serial_sequence('$t','id'), (SELECT MAX(id) FROM $t));\n";
}
file_put_contents(__DIR__ . '/seed.pg.sql', $sql);
echo "wrote seed.pg.sql\n";
