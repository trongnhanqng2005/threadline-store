-- Local/test demo data only. Do not apply this seed to production.
-- Run after 001_init_schema.sql; natural keys make repeated runs idempotent.

INSERT INTO roles (code, name, description)
VALUES
    ('customer', 'Khách hàng', 'Tài khoản khách hàng demo'),
    ('staff', 'Nhân viên', 'Vai trò nhân viên cửa hàng'),
    ('admin', 'Quản trị viên', 'Tài khoản quản trị demo')
ON DUPLICATE KEY UPDATE
    name = VALUES(name),
    description = VALUES(description);

INSERT INTO users (role_id, full_name, email, phone, password_hash, status)
SELECT r.id, 'Threadline Admin', 'admin@threadline.local', '0900000001',
       '$2y$10$xrMDVb31HV43jyLuWY8iyuM7J9TeJizSZSW5m7oSoIlIhnUa1wbMa', 'active'
FROM roles r
WHERE r.code = 'admin'
  AND NOT EXISTS (
      SELECT 1 FROM users existing
      WHERE existing.email = 'admin@threadline.local' OR existing.phone = '0900000001'
  );

INSERT INTO users (role_id, full_name, email, phone, password_hash, status)
SELECT r.id, 'Khách hàng Demo', 'customer@threadline.local', '0900000002',
       '$2y$10$xrMDVb31HV43jyLuWY8iyuM7J9TeJizSZSW5m7oSoIlIhnUa1wbMa', 'active'
FROM roles r
WHERE r.code = 'customer'
  AND NOT EXISTS (
      SELECT 1 FROM users existing
      WHERE existing.email = 'customer@threadline.local' OR existing.phone = '0900000002'
  );

INSERT INTO store_settings (setting_key, setting_value, description)
VALUES
    ('store_name', 'Threadline', 'Tên cửa hàng hiển thị công khai'),
    ('store_address', 'Tầng 2, 12 Nguyễn Văn Bảo, Gò Vấp, TP. Hồ Chí Minh', 'Địa chỉ cửa hàng'),
    ('store_phone', '028 7300 2026', 'Số điện thoại liên hệ công khai'),
    ('store_email', 'hello@threadline.local', 'Email liên hệ công khai'),
    ('shipping_flat_fee', '30000.00', 'Phí giao hàng cố định bằng VND'),
    ('return_policy', 'Hỗ trợ đổi hoặc trả sản phẩm trong 7 ngày kể từ khi nhận hàng. Sản phẩm cần còn nguyên tem và chưa qua sử dụng.', 'Chính sách đổi trả công khai')
ON DUPLICATE KEY UPDATE
    setting_value = VALUES(setting_value),
    description = VALUES(description);

INSERT INTO categories (parent_id, name, slug, sort_order, is_active)
VALUES
    (NULL, 'Áo', 'ao', 10, 1),
    (NULL, 'Quần', 'quan', 20, 1),
    (NULL, 'Váy', 'vay', 30, 1)
ON DUPLICATE KEY UPDATE
    name = VALUES(name),
    sort_order = VALUES(sort_order),
    is_active = VALUES(is_active);

INSERT INTO categories (parent_id, name, slug, sort_order, is_active)
SELECT parent.id, seed.name, seed.slug, seed.sort_order, 1
FROM (
    SELECT 'ao' AS parent_slug, 'Áo thun' AS name, 'ao-thun' AS slug, 10 AS sort_order
    UNION ALL SELECT 'ao', 'Sơ mi', 'so-mi', 20
    UNION ALL SELECT 'ao', 'Áo polo', 'ao-polo', 30
    UNION ALL SELECT 'ao', 'Áo khoác', 'ao-khoac', 40
    UNION ALL SELECT 'ao', 'Áo dệt kim', 'ao-det-kim', 50
    UNION ALL SELECT 'quan', 'Quần jeans', 'quan-jeans', 10
    UNION ALL SELECT 'quan', 'Quần chinos', 'quan-chinos', 20
    UNION ALL SELECT 'quan', 'Quần short', 'quan-short', 30
    UNION ALL SELECT 'vay', 'Váy midi', 'vay-midi', 10
) seed
INNER JOIN categories parent ON parent.slug = seed.parent_slug
ON DUPLICATE KEY UPDATE
    parent_id = VALUES(parent_id),
    name = VALUES(name),
    sort_order = VALUES(sort_order),
    is_active = VALUES(is_active);

INSERT INTO colors (name, hex_code)
VALUES
    ('Mực', '#20211F'),
    ('Phấn', '#F3F0E8'),
    ('Navy', '#24334F'),
    ('Xanh trời', '#9AB3C6'),
    ('Olive', '#596451'),
    ('Đá', '#C9C1B3'),
    ('Gạch', '#A34E35'),
    ('Kem', '#E9D9BB')
ON DUPLICATE KEY UPDATE hex_code = VALUES(hex_code);

INSERT INTO sizes (name, sort_order)
VALUES
    ('XS', 1),
    ('S', 2),
    ('M', 3),
    ('L', 4),
    ('XL', 5)
ON DUPLICATE KEY UPDATE sort_order = VALUES(sort_order);

INSERT INTO products (category_id, name, slug, description, status)
SELECT c.id, seed.name, seed.slug, seed.description, 'active'
FROM (
    SELECT 'ao-thun' AS category_slug, 'Áo thun Relax' AS name, 'ao-thun-relax' AS slug, 'Áo thun cotton mềm, phom rộng thoải mái cho ngày thường.' AS description
    UNION ALL SELECT 'so-mi', 'Sơ mi Oxford', 'so-mi-oxford', 'Sơ mi Oxford dệt bền, dễ phối cho ngày đi làm và cuối tuần.'
    UNION ALL SELECT 'ao-polo', 'Polo dệt kim', 'polo-det-kim', 'Polo dệt kim thoáng nhẹ với cổ áo gọn gàng.'
    UNION ALL SELECT 'ao-khoac', 'Hoodie Zip', 'hoodie-zip', 'Hoodie khóa kéo lớp ngoài mềm, hợp thời tiết se lạnh.'
    UNION ALL SELECT 'ao-khoac', 'Bomber nhẹ', 'bomber-nhe', 'Áo bomber nhẹ với bề mặt mờ và phom dễ mặc.'
    UNION ALL SELECT 'quan-jeans', 'Jeans Straight', 'jeans-straight', 'Quần jeans ống thẳng từ denim vừa dày, giữ phom tốt.'
    UNION ALL SELECT 'quan-chinos', 'Chinos', 'chinos', 'Quần chinos gọn gàng với chất vải twill co giãn nhẹ.'
    UNION ALL SELECT 'quan-short', 'Short Twill', 'short-twill', 'Quần short twill tiện dụng với túi sâu và phom thoải mái.'
    UNION ALL SELECT 'vay-midi', 'Váy Midi', 'vay-midi', 'Váy midi rủ nhẹ, chuyển động mềm mại và dễ phối đồ.'
    UNION ALL SELECT 'ao-det-kim', 'Cardigan Crop', 'cardigan-crop', 'Cardigan crop dệt mềm, mặc lớp linh hoạt quanh năm.'
) seed
INNER JOIN categories c ON c.slug = seed.category_slug
ON DUPLICATE KEY UPDATE
    category_id = VALUES(category_id),
    name = VALUES(name),
    description = VALUES(description),
    status = VALUES(status);

INSERT INTO product_variants (product_id, color_id, size_id, sku, price, stock_quantity, is_active)
SELECT
    p.id,
    c.id,
    s.id,
    CONCAT(seed.sku_prefix, '-', s.name),
    seed.base_price + CASE s.name
        WHEN 'XS' THEN 0.00
        WHEN 'S' THEN 0.00
        WHEN 'M' THEN 10000.00
        WHEN 'L' THEN 20000.00
        ELSE 30000.00
    END,
    CASE
        WHEN p.slug = 'ao-thun-relax' AND c.name = 'Mực' AND s.name = 'XS' THEN 8
        WHEN p.slug = 'ao-thun-relax' AND c.name = 'Mực' AND s.name = 'S' THEN 7
        WHEN p.slug = 'ao-thun-relax' AND c.name = 'Mực' AND s.name = 'M' THEN 0
        WHEN p.slug = 'ao-thun-relax' AND c.name = 'Mực' AND s.name = 'L' THEN 4
        WHEN p.slug = 'ao-thun-relax' AND c.name = 'Mực' AND s.name = 'XL' THEN 2
        WHEN p.slug = 'ao-thun-relax' AND c.name = 'Phấn' AND s.name = 'XS' THEN 3
        WHEN p.slug = 'ao-thun-relax' AND c.name = 'Phấn' AND s.name = 'S' THEN 6
        WHEN p.slug = 'ao-thun-relax' AND c.name = 'Phấn' AND s.name = 'M' THEN 8
        WHEN p.slug = 'ao-thun-relax' AND c.name = 'Phấn' AND s.name = 'L' THEN 5
        WHEN p.slug = 'ao-thun-relax' AND c.name = 'Phấn' AND s.name = 'XL' THEN 1
        ELSE 1 + MOD(CRC32(CONCAT(seed.sku_prefix, '-', s.name)), 12)
    END,
    1
FROM (
    SELECT 'ao-thun-relax' AS product_slug, 'Mực' AS color_name, 'TEE-INK' AS sku_prefix, 350000.00 AS base_price
    UNION ALL SELECT 'ao-thun-relax', 'Phấn', 'TEE-CHALK', 355000.00
    UNION ALL SELECT 'so-mi-oxford', 'Xanh trời', 'OXF-SKY', 520000.00
    UNION ALL SELECT 'so-mi-oxford', 'Navy', 'OXF-NAVY', 525000.00
    UNION ALL SELECT 'polo-det-kim', 'Navy', 'KNT-NAVY', 490000.00
    UNION ALL SELECT 'polo-det-kim', 'Phấn', 'KNT-CHALK', 495000.00
    UNION ALL SELECT 'hoodie-zip', 'Olive', 'HDZ-OLIVE', 780000.00
    UNION ALL SELECT 'hoodie-zip', 'Đá', 'HDZ-STONE', 785000.00
    UNION ALL SELECT 'bomber-nhe', 'Mực', 'BOM-INK', 890000.00
    UNION ALL SELECT 'bomber-nhe', 'Olive', 'BOM-OLIVE', 895000.00
    UNION ALL SELECT 'jeans-straight', 'Navy', 'JNS-NAVY', 820000.00
    UNION ALL SELECT 'jeans-straight', 'Đá', 'JNS-STONE', 825000.00
    UNION ALL SELECT 'chinos', 'Đá', 'CHI-STONE', 690000.00
    UNION ALL SELECT 'chinos', 'Olive', 'CHI-OLIVE', 695000.00
    UNION ALL SELECT 'short-twill', 'Phấn', 'SHT-CHALK', 420000.00
    UNION ALL SELECT 'short-twill', 'Navy', 'SHT-NAVY', 425000.00
    UNION ALL SELECT 'vay-midi', 'Gạch', 'MID-RUST', 760000.00
    UNION ALL SELECT 'vay-midi', 'Kem', 'MID-CREAM', 765000.00
    UNION ALL SELECT 'cardigan-crop', 'Kem', 'CDG-CREAM', 720000.00
    UNION ALL SELECT 'cardigan-crop', 'Gạch', 'CDG-RUST', 725000.00
) seed
INNER JOIN products p ON p.slug = seed.product_slug
INNER JOIN colors c ON c.name = seed.color_name
CROSS JOIN sizes s
WHERE 1 = 1
ON DUPLICATE KEY UPDATE
    sku = VALUES(sku),
    price = VALUES(price),
    stock_quantity = VALUES(stock_quantity),
    is_active = VALUES(is_active);

-- Upgrade only the original demo image URLs; custom image URLs remain unchanged.
UPDATE product_images pi
INNER JOIN products p ON p.id = pi.product_id
INNER JOIN colors c ON c.id = pi.color_id
INNER JOIN (
    SELECT 'ao-thun-relax' AS product_slug, 'Mực' AS color_name, 'ink' AS color_code
    UNION ALL SELECT 'ao-thun-relax', 'Phấn', 'chalk'
    UNION ALL SELECT 'so-mi-oxford', 'Xanh trời', 'sky'
    UNION ALL SELECT 'so-mi-oxford', 'Navy', 'navy'
    UNION ALL SELECT 'polo-det-kim', 'Navy', 'navy'
    UNION ALL SELECT 'polo-det-kim', 'Phấn', 'chalk'
    UNION ALL SELECT 'hoodie-zip', 'Olive', 'olive'
    UNION ALL SELECT 'hoodie-zip', 'Đá', 'stone'
    UNION ALL SELECT 'bomber-nhe', 'Mực', 'ink'
    UNION ALL SELECT 'bomber-nhe', 'Olive', 'olive'
    UNION ALL SELECT 'jeans-straight', 'Navy', 'navy'
    UNION ALL SELECT 'jeans-straight', 'Đá', 'stone'
    UNION ALL SELECT 'chinos', 'Đá', 'stone'
    UNION ALL SELECT 'chinos', 'Olive', 'olive'
    UNION ALL SELECT 'short-twill', 'Phấn', 'chalk'
    UNION ALL SELECT 'short-twill', 'Navy', 'navy'
    UNION ALL SELECT 'vay-midi', 'Gạch', 'rust'
    UNION ALL SELECT 'vay-midi', 'Kem', 'cream'
    UNION ALL SELECT 'cardigan-crop', 'Kem', 'cream'
    UNION ALL SELECT 'cardigan-crop', 'Gạch', 'rust'
) seed ON seed.product_slug = p.slug AND seed.color_name = c.name
SET pi.image_url = CONCAT('/images/', p.slug, '-', seed.color_code, '.webp')
WHERE BINARY pi.image_url = BINARY CONCAT('/images/', p.slug, '-', seed.color_code, '.svg');

INSERT INTO product_images (product_id, color_id, image_url, is_primary, sort_order)
SELECT p.id, c.id, CONCAT('/images/', p.slug, '-', seed.color_code, '.webp'), seed.is_primary, seed.sort_order
FROM (
    SELECT 'ao-thun-relax' AS product_slug, 'Mực' AS color_name, 'ink' AS color_code, 1 AS is_primary, 0 AS sort_order
    UNION ALL SELECT 'ao-thun-relax', 'Phấn', 'chalk', 0, 1
    UNION ALL SELECT 'so-mi-oxford', 'Xanh trời', 'sky', 1, 0
    UNION ALL SELECT 'so-mi-oxford', 'Navy', 'navy', 0, 1
    UNION ALL SELECT 'polo-det-kim', 'Navy', 'navy', 1, 0
    UNION ALL SELECT 'polo-det-kim', 'Phấn', 'chalk', 0, 1
    UNION ALL SELECT 'hoodie-zip', 'Olive', 'olive', 1, 0
    UNION ALL SELECT 'hoodie-zip', 'Đá', 'stone', 0, 1
    UNION ALL SELECT 'bomber-nhe', 'Mực', 'ink', 1, 0
    UNION ALL SELECT 'bomber-nhe', 'Olive', 'olive', 0, 1
    UNION ALL SELECT 'jeans-straight', 'Navy', 'navy', 1, 0
    UNION ALL SELECT 'jeans-straight', 'Đá', 'stone', 0, 1
    UNION ALL SELECT 'chinos', 'Đá', 'stone', 1, 0
    UNION ALL SELECT 'chinos', 'Olive', 'olive', 0, 1
    UNION ALL SELECT 'short-twill', 'Phấn', 'chalk', 1, 0
    UNION ALL SELECT 'short-twill', 'Navy', 'navy', 0, 1
    UNION ALL SELECT 'vay-midi', 'Gạch', 'rust', 1, 0
    UNION ALL SELECT 'vay-midi', 'Kem', 'cream', 0, 1
    UNION ALL SELECT 'cardigan-crop', 'Kem', 'cream', 1, 0
    UNION ALL SELECT 'cardigan-crop', 'Gạch', 'rust', 0, 1
) seed
INNER JOIN products p ON p.slug = seed.product_slug
INNER JOIN colors c ON c.name = seed.color_name
WHERE NOT EXISTS (
    SELECT 1
    FROM product_images existing
    WHERE existing.product_id = p.id AND existing.color_id = c.id
);
