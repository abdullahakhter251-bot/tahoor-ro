-- ============================================================
-- Quetta Town Customers — Bulk Insert + Coupon System
-- Run in Supabase SQL Editor
-- ============================================================

-- 1. New columns on customers
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_name='customers' AND column_name='payment_type') THEN
    ALTER TABLE customers ADD COLUMN payment_type text NOT NULL DEFAULT 'cash';
    COMMENT ON COLUMN customers.payment_type IS 'monthly | cash | coupon | sarkari';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_name='customers' AND column_name='floor') THEN
    ALTER TABLE customers ADD COLUMN floor text;
    COMMENT ON COLUMN customers.floor IS 'ground | 1st | 2nd | 3rd | 4th';
  END IF;
END $$;

-- 2. Coupon Books
CREATE TABLE IF NOT EXISTS coupon_books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  serial_from text NOT NULL,
  serial_to text NOT NULL,
  -- however many consecutive serials were handed over; there is no fixed size
  total_coupons int NOT NULL,
  used_coupons int NOT NULL DEFAULT 0,
  rate_per_coupon numeric NOT NULL,
  total_amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'active',   -- active | finished | expired
  sold_on date NOT NULL DEFAULT current_date,
  -- Printed on every coupon: "NOT VALID AFTER 60 DAYS"
  expires_on date NOT NULL DEFAULT (current_date + 60),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS coupon_books_customer_idx ON coupon_books(customer_id);

-- Backfill for an earlier run of this script that lacked the date columns
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_name='coupon_books' AND column_name='sold_on') THEN
    ALTER TABLE coupon_books ADD COLUMN sold_on date NOT NULL DEFAULT current_date;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_name='coupon_books' AND column_name='expires_on') THEN
    ALTER TABLE coupon_books ADD COLUMN expires_on date NOT NULL DEFAULT (current_date + 60);
  END IF;
END $$;

ALTER TABLE coupon_books ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read coupon_books" ON coupon_books;
DROP POLICY IF EXISTS "write coupon_books" ON coupon_books;
DROP POLICY IF EXISTS "update coupon_books" ON coupon_books;
DROP POLICY IF EXISTS "delete coupon_books" ON coupon_books;
CREATE POLICY "read coupon_books"   ON coupon_books FOR SELECT TO authenticated USING (true);
CREATE POLICY "write coupon_books"  ON coupon_books FOR INSERT TO authenticated WITH CHECK (is_admin());
CREATE POLICY "update coupon_books" ON coupon_books FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "delete coupon_books" ON coupon_books FOR DELETE TO authenticated USING (is_admin());
GRANT ALL ON coupon_books TO postgres, anon, authenticated, service_role;

-- 3. Individual coupons handed back to us
CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES coupon_books(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  delivery_id uuid REFERENCES deliveries(id) ON DELETE SET NULL,
  serial text NOT NULL,
  date date NOT NULL DEFAULT current_date,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (book_id, serial)
);
CREATE INDEX IF NOT EXISTS coupon_redemptions_customer_idx ON coupon_redemptions(customer_id);

ALTER TABLE coupon_redemptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read coupon_redemptions" ON coupon_redemptions;
DROP POLICY IF EXISTS "write coupon_redemptions" ON coupon_redemptions;
DROP POLICY IF EXISTS "delete coupon_redemptions" ON coupon_redemptions;
CREATE POLICY "read coupon_redemptions"   ON coupon_redemptions FOR SELECT TO authenticated USING (true);
CREATE POLICY "write coupon_redemptions"  ON coupon_redemptions FOR INSERT TO authenticated WITH CHECK (is_admin());
CREATE POLICY "delete coupon_redemptions" ON coupon_redemptions FOR DELETE TO authenticated USING (is_admin());
GRANT ALL ON coupon_redemptions TO postgres, anon, authenticated, service_role;

-- 4. Area
INSERT INTO areas (name) VALUES ('Quetta Town') ON CONFLICT (name) DO NOTHING;

-- 5. Customers
-- name = register label (real names to be filled in later)
-- address = house/plot, floor = ground/1st/2nd/3rd
--
-- Re-running this script must not create a second copy of every customer, so
-- the insert is keyed on (name, area_id). Remove any duplicates an earlier run
-- already created before the unique index can be built.
DELETE FROM customers c
USING customers older
WHERE c.name = older.name
  AND c.area_id IS NOT DISTINCT FROM older.area_id
  AND c.ctid > older.ctid
  AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.customer_id = c.id)
  AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.customer_id = c.id);

CREATE UNIQUE INDEX IF NOT EXISTS customers_name_area_uniq
  ON customers (name, area_id);

DO $$
DECLARE
  qt_id uuid;
BEGIN
  SELECT id INTO qt_id FROM areas WHERE name = 'Quetta Town';

  INSERT INTO customers (name, phone, address, floor, area_id, bottle_rate, usual_bottles, payment_type, note) VALUES
  -- Page 1
    ('A1/148 1st',       '0326-2647264', 'A1/148', '1st',    qt_id,  80,  4, 'coupon',  NULL),
    ('A1/148 G',         '0333-0363666', 'A1/148', 'ground', qt_id,  80,  3, 'monthly', NULL),
    ('A-111 2nd',        '0334-9253333', 'A-111',  '2nd',    qt_id,  80,  2, 'cash',    NULL),
    ('A-130 G',          NULL,           'A-130',  'ground', qt_id,  80,  3, 'coupon',  NULL),
    ('A-116',            NULL,           'A-116',  NULL,     qt_id,  70,  6, 'monthly', NULL),
    ('A-88 1st',         '0333-3182218', 'A-88',   '1st',    qt_id,  70,  6, 'monthly', NULL),
    ('A1/157',           '0345-2999954', 'A1/157', NULL,     qt_id,  70,  5, 'cash',    NULL),
    ('A1/56 Mangi',      '0319-1269949', 'A1/56',  NULL,     qt_id,  70,  6, 'monthly', 'Mangi'),
    ('A1/55 G/1st',      '0328-2007591', 'A1/55',  'ground', qt_id,  60,  3, 'monthly', 'Ground + 1st floor'),
    ('A1/153',           NULL,           'A1/153', NULL,     qt_id,  70,  4, 'coupon',  NULL),
    ('Farooq',           '0336-2528477', NULL,     NULL,     qt_id,  70,  5, 'monthly', NULL),
    ('A1/165',           '0346-2791905', 'A1/165', NULL,     qt_id,  80,  3, 'coupon',  NULL),
    ('A-79',             '0326-0130763', 'A-79',   NULL,     qt_id,  70,  4, 'coupon',  NULL),
    ('A1/179',           '0346-2177371', 'A1/179', NULL,     qt_id,  70,  4, 'coupon',  NULL),
    ('Haris Phatan',     '0310-2539707', NULL,     NULL,     qt_id,  70,  4, 'monthly', NULL),
    ('A-70',             '0318-2052558', 'A-70',   NULL,     qt_id,  70,  2, 'coupon',  NULL),
    ('A-69',             '0300-2622440', 'A-69',   NULL,     qt_id,  70,  5, 'cash',    NULL),
    ('A-65 1st',         '0309-8216060', 'A-65',   '1st',    qt_id,  70,  5, 'monthly', NULL),
    ('A-56 1st',         '0336-8130159', 'A-56',   '1st',    qt_id,  80,  4, 'cash',    NULL),
    ('A-60 1st',         '0333-2392527', 'A-60',   '1st',    qt_id,  80,  3, 'monthly', NULL),
    ('A-65 Rates',       '0318-3598368', 'A-65',   NULL,     qt_id,  60, 12, 'cash',    'Rates'),
    ('A-69 1st Shoaib',  '0334-2716901', 'A-69',   '1st',    qt_id,  85,  4, 'coupon',  'Shoaib'),
    ('A-78 1st',         '0317-2240400', 'A-78',   '1st',    qt_id,  70,  5, 'monthly', NULL),
    ('A-79 3rd',         '0345-8928988', 'A-79',   '3rd',    qt_id, 100,  3, 'coupon',  NULL),
    ('A-74',             '0331-3337585', 'A-74',   NULL,     qt_id,  70,  4, 'monthly', NULL),
  -- Page 2
    ('B-29 1st',         '0324-3507782', 'B-29',   '1st',    qt_id,  80,  2, 'monthly', NULL),
    ('B-29 G',           NULL,           'B-29',   'ground', qt_id,  70,  6, 'monthly', NULL),
    ('C-47',             NULL,           'C-47',   NULL,     qt_id,  70,  4, 'monthly', NULL),
    ('LS-4 Usmania',     NULL,           'LS-4',   NULL,     qt_id,  70,  4, 'coupon',  'Usmania'),
    ('B-42',             '0333-2727276', 'B-42',   NULL,     qt_id,  70,  5, 'monthly', NULL),
    ('B-41',             '0300-2249319', 'B-41',   NULL,     qt_id,  70,  8, 'sarkari', 'Sarkari'),
    ('B-52',             NULL,           'B-52',   NULL,     qt_id,  70,  4, 'coupon',  NULL),
    ('B-64',             '0333-8790764', 'B-64',   NULL,     qt_id,  70,  4, 'coupon',  NULL),
    ('B-65',             '0331-2097926', 'B-65',   NULL,     qt_id,  60,  6, 'coupon',  NULL),
    ('B-76',             '0316-3739063', 'B-76',   NULL,     qt_id,  60,  4, 'cash',    NULL),
    ('B-75',             '0332-8262995', 'B-75',   NULL,     qt_id,  70,  7, 'monthly', NULL),
    ('B-74',             '0332-3274828', 'B-74',   NULL,     qt_id,  70,  4, 'monthly', NULL),
    ('B-87 1st (a)',     '0336-1110479', 'B-87',   '1st',    qt_id,  80,  4, 'monthly', NULL),
    ('B-87 1st (b)',     '0310-8742023', 'B-87',   '1st',    qt_id,  80,  5, 'coupon',  'Second entry on same floor'),
    ('B-87 2nd',         '0346-8392583', 'B-87',   '2nd',    qt_id,  90,  4, 'monthly', NULL),
    ('B-92 2nd',         '0314-3971022', 'B-92',   '2nd',    qt_id,  80,  3, 'monthly', NULL),
    ('B-99',             '0333-3322941', 'B-99',   NULL,     qt_id,  70,  4, 'coupon',  NULL),
    ('B-132 1st DR',     '0347-0129629', 'B-132',  '1st',    qt_id,  70,  3, 'monthly', 'DR'),
    ('B-111',            '0345-2822388', 'B-111',  NULL,     qt_id,  70,  6, 'monthly', NULL),
    ('B-114',            '0345-2103003', 'B-114',  NULL,     qt_id,  70,  6, 'coupon',  NULL),
    ('A-42 2nd',         '0332-1205717', 'A-42',   '2nd',    qt_id,  80,  5, 'monthly', NULL),
    ('A-35',             '0312-3254189', 'A-35',   NULL,     qt_id,  70,  3, 'cash',    NULL),
    ('A-27 1st',         '0334-1222807', 'A-27',   '1st',    qt_id,  70,  2, 'monthly', NULL),
    ('A1/152',           NULL,           'A1/152', NULL,     qt_id,  80,  3, 'cash',    NULL),
    ('A1/144',           NULL,           'A1/144', NULL,     qt_id,  80,  3, 'coupon',  NULL),
  -- Page 3
    ('A-23 1st',         '0334-2978181', 'A-23',   '1st',    qt_id,  80,  4, 'cash',    NULL),
    ('A1/39',            '0311-2620611', 'A1/39',  NULL,     qt_id,  70,  8, 'cash',    NULL),
    ('A1/19',            '0334-3404271', 'A1/19',  NULL,     qt_id,  70,  4, 'cash',    NULL),
    ('A1/21 2nd',        '0309-2341119', 'A1/21',  '2nd',    qt_id,  90,  1, 'coupon',  'Bottle count unclear in register'),
    ('A1/25 3rd',        '0321-2237076', 'A1/25',  '3rd',    qt_id, 100,  5, 'monthly', NULL),
    ('A1/25 G',          NULL,           'A1/25',  'ground', qt_id,  70,  3, 'coupon',  NULL),
    ('A1/33 1st',        '0308-2032589', 'A1/33',  '1st',    qt_id,  70,  3, 'monthly', NULL),
    ('A1/33 G Ichhi',    '0336-3753186', 'A1/33',  'ground', qt_id,  70,  1, 'cash',    'Ichhi; bottle count unclear'),
    ('A-52',             NULL,           'A-52',   NULL,     qt_id,  70,  2, 'coupon',  NULL),
    ('A-44 2nd',         '0300-3650933', 'A-44',   '2nd',    qt_id,  80,  2, 'coupon',  NULL),
    ('A-10 2nd',         '0345-3386996', 'A-10',   '2nd',    qt_id,  80,  3, 'monthly', NULL),
    ('A-30',             '0314-6196625', 'A-30',   NULL,     qt_id,  70,  4, 'coupon',  NULL),
    ('A-05',             '0310-8837980', 'A-05',   NULL,     qt_id,  65, 10, 'cash',    NULL),
    ('Anes 2nd',         '0324-2168176', NULL,     '2nd',    qt_id,  80,  2, 'cash',    NULL),
    ('Haroon 2nd',       '0336-3362159', NULL,     '2nd',    qt_id,  80,  2, 'cash',    NULL),
    ('Zahir 2nd',        '0300-3908832', NULL,     '2nd',    qt_id,  70,  6, 'monthly', NULL),
    ('C-12 1st',         '0300-9218093', 'C-12',   '1st',    qt_id,  80,  6, 'monthly', NULL),
    ('C-12 2nd',         '0300-9239303', 'C-12',   '2nd',    qt_id,  80,  6, 'coupon',  NULL),
    ('D/6',              '0321-3272271', 'D/6',    NULL,     qt_id,  70, 15, 'monthly', NULL),
    ('C-70',             '0330-2053888', 'C-70',   NULL,     qt_id,  70,  4, 'monthly', NULL),
    ('C-70 II',          '0333-2339623', 'C-70',   NULL,     qt_id,  80,  4, 'cash',    'Second entry'),
    ('D-19 1st',         NULL,           'D-19',   '1st',    qt_id,  80,  6, 'cash',    NULL),
    ('C-63',             '0302-4715437', 'C-63',   NULL,     qt_id,  70,  4, 'monthly', NULL),
    ('B-20',             '0300-8227891', 'B-20',   NULL,     qt_id,  70, 11, 'monthly', NULL),
    ('C-45 1st',         '0335-1295003', 'C-45',   '1st',    qt_id,  80,  4, 'monthly', NULL),
  -- Page 4 (top)
    ('A-75',             '0316-1144956', 'A-75',   NULL,     qt_id,  70,  5, 'coupon',  NULL),
    ('B-192',            '0332-2742171', 'B-192',  NULL,     qt_id,  70,  5, 'monthly', NULL),
    ('C-77 Ichhi',       '0333-3696463', 'C-77',   NULL,     qt_id,  80,  4, 'coupon',  'Ichhi; bottle count unclear'),
    ('C-77 G',           '0336-2451882', 'C-77',   'ground', qt_id,  80,  4, 'cash',    NULL),
    ('C-77 2nd',         '0318-1838883', 'C-77',   '2nd',    qt_id,  80,  6, 'cash',    NULL),
    ('A1/872 1st Yosir', '0319-7381256', 'A1/872', '1st',    qt_id,  70,  5, 'cash',    'Yosir'),
    ('Hamed 103',        '0300-0770196', '103',    NULL,     qt_id,  80,  3, 'monthly', 'Hamed'),
    ('Hamed 303',        '0317-2994826', '303',    NULL,     qt_id,  70,  4, 'cash',    'Hamed'),
    ('Zeelan 001',       '0300-3488878', '001',    NULL,     qt_id,  80,  3, 'monthly', 'Zeelan'),
    ('Fortune 3rd',      '0332-7905115', 'Fortune','3rd',    qt_id, 100,  5, 'cash',    NULL),
    ('Al Mustafa 1st',   '0333-3560263', 'Al Mustafa', '1st', qt_id, 80,  2, 'cash',    NULL),
    ('Galaxy 2nd Ichhi', '0300-0363710', 'Galaxy', '2nd',    qt_id,  80,  4, 'coupon',  'Ichhi; bottle count unclear'),
    ('Israr 2nd Sheraz', '0321-2044136', 'Israr',  '2nd',    qt_id,  80,  4, 'monthly', 'Sheraz'),
    ('Israr 402',        '0334-1243748', 'Israr 402', NULL,  qt_id, 100,  3, 'cash',    NULL),
    ('Hamed 42',         '0331-1394224', '42',     NULL,     qt_id,  70,  3, 'cash',    'Hamed'),
    ('Maryam 105/203',   '0331-2592214', 'Maryam 105/203', NULL, qt_id, 80, 2, 'coupon', '1+1 bottles'),
  -- Page 4 (bottom)
    ('Khan 18/B',        '0316-2814401', '18/B',   NULL,     qt_id,  70,  4, 'monthly', 'Khan'),
    ('R-226 18/B',       '0336-2119153', 'R-226 18/B', NULL, qt_id,  70,  3, 'cash',    NULL),
    ('18/B 2nd Abdullah','0331-5599404', '18/B',   '2nd',    qt_id,  80,  3, 'monthly', 'Abdullah'),
    ('Mani 18/B',        '0336-5418478', '18/B',   NULL,     qt_id,  60,  5, 'cash',    'Mani'),
    ('Jamel 01',         '0332-2643158', '01',     NULL,     qt_id,  60, 12, 'monthly', 'Jamel'),
    ('Jamel 02',         '0333-2536789', '02',     NULL,     qt_id,  60,  3, 'monthly', 'Jamel'),
    ('Rafiq',            '0345-3148820', NULL,     NULL,     qt_id,  60,  3, 'coupon',  NULL),
    ('Mega Crain',       '0341-1280317', NULL,     NULL,     qt_id,  60,  2, 'monthly', NULL),
    ('Kashif Crain',     NULL,           NULL,     NULL,     qt_id,  60,  4, 'monthly', NULL),
  -- Page 5
    ('A1/110 G',         '0316-2277935', 'A1/110', 'ground', qt_id,  70,  6, 'monthly', NULL),
    ('A1/110 1st',       NULL,           'A1/110', '1st',    qt_id,  80,  3, 'cash',    NULL),
    ('A1/110 3rd',       '0312-3697789', 'A1/110', '3rd',    qt_id,  80,  5, 'cash',    NULL),
    ('A1/114 G',         '0346-2598991', 'A1/114', 'ground', qt_id,  60,  2, 'cash',    NULL),
    ('A1/114 2nd',       '0303-2622460', 'A1/114', '2nd',    qt_id,  70,  4, 'monthly', NULL),
    ('A1/118 2nd',       '0322-2057289', 'A1/118', '2nd',    qt_id,  90,  7, 'cash',    NULL),
    ('A1/118 G/1st',     '0331-3338972', 'A1/118', 'ground', qt_id,  70, 14, 'cash',    'Ground + 1st floor'),
    ('A1/192 1st',       '0314-2580862', 'A1/192', '1st',    qt_id,  80,  3, 'coupon',  'Coupon or cash'),
    ('A1/91 1st',        NULL,           'A1/91',  '1st',    qt_id,  80,  6, 'coupon',  NULL),
    ('R-10 1st',         NULL,           'R-10',   '1st',    qt_id,  80,  5, 'cash',    NULL),
    ('R-29 1st',         '0332-4359823', 'R-29',   '1st',    qt_id,  80,  5, 'monthly', NULL),
    ('R-30',             '0333-3192588', 'R-30',   NULL,     qt_id,  70,  5, 'monthly', NULL),
    ('R-69 3rd',         '0321-3701841', 'R-69',   '3rd',    qt_id,  90,  4, 'coupon',  NULL),
    ('R-66 1st',         '0344-4486248', 'R-66',   '1st',    qt_id,  60,  4, 'cash',    NULL),
    ('R-52 1st',         '0360-2481833', 'R-52',   '1st',    qt_id,  70,  5, 'cash',    'Cash or monthly'),
    ('R-59',             '0313-2389890', 'R-59',   NULL,     qt_id,  70,  6, 'monthly', NULL),
    ('Saloon 205',       NULL,           'Saloon 205', NULL, qt_id,  80,  2, 'coupon',  NULL),
    ('Saloon 201',       NULL,           'Saloon 201', NULL, qt_id,  80,  3, 'coupon',  NULL),
    ('R-72',             '0332-5118999', 'R-72',   NULL,     qt_id,  70,  6, 'coupon',  NULL),
    ('R-105 2nd',        '0332-3550488', 'R-105',  '2nd',    qt_id,  80,  4, 'coupon',  'Rate unclear in register'),
    ('R-105 1st',        NULL,           'R-105',  '1st',    qt_id,  70,  2, 'cash',    NULL),
    ('R-104 2nd',        '0313-2137782', 'R-104',  '2nd',    qt_id,  80,  3, 'cash',    NULL),
    ('Empire 1st (a)',   '0334-3489256', 'Empire', '1st',    qt_id,  80,  3, 'monthly', NULL),
    ('Empire 1st (b)',   '0314-3673322', 'Empire', '1st',    qt_id,  80,  3, 'coupon',  'Second entry on same floor'),
    ('Empire 2nd',       NULL,           'Empire', '2nd',    qt_id,  80,  4, 'coupon',  NULL),
    ('Empire 3rd',       '0310-3142758', 'Empire', '3rd',    qt_id,  80,  2, 'cash',    NULL)
  ON CONFLICT (name, area_id) DO NOTHING;

  RAISE NOTICE 'Quetta Town customers: % now on file.',
    (SELECT count(*) FROM customers WHERE area_id = qt_id);
END $$;

NOTIFY pgrst, 'reload schema';
