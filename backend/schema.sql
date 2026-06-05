-- SQL Schema สำหรับสร้างฐานข้อมูลแอปพลิเคชัน FridgeMate (PostgreSQL)
-- กรุณารันคำสั่งเหล่านี้ในฐานข้อมูล PostgreSQL ของคุณ

-- เปิดใช้งาน Extension สำหรับการสร้าง UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. ตารางผู้ใช้ (Users)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'user', -- 'user' หรือ 'admin'
    is_banned BOOLEAN NOT NULL DEFAULT FALSE, -- สถานะการแบนของผู้ใช้
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. ตารางวัตถุดิบในตู้เย็น (Ingredients)
CREATE TABLE IF NOT EXISTS ingredients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    quantity NUMERIC(10, 2) NOT NULL DEFAULT 1.00,
    unit VARCHAR(50) NOT NULL,
    expiry_date DATE NOT NULL,
    added_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. ตารางสูตรอาหาร (Recipes)
CREATE TABLE IF NOT EXISTS recipes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    prep_time VARCHAR(100) NOT NULL,
    difficulty VARCHAR(50) NOT NULL,
    instructions TEXT[] NOT NULL,
    image_url VARCHAR(500),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    is_global BOOLEAN DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE, -- แอดมินสามารถสลับเปิด/ปิดการใช้งานสูตรอาหารส่วนกลางได้
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. ตารางส่วนผสมของแต่ละสูตรอาหาร (Recipe Ingredients)
CREATE TABLE IF NOT EXISTS recipe_ingredients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    amount VARCHAR(100) NOT NULL
);

-- 5. ตารางสูตรอาหารโปรดของผู้ใช้ (User Favorite Recipes)
CREATE TABLE IF NOT EXISTS user_favorite_recipes (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, recipe_id)
);

-- เพิ่มบัญชีผู้ดูแลระบบ (Admin) เริ่มต้น (รหัสผ่าน: admin123)
-- hash: $2b$10$Mt26frkXg50/UNmgOa07tOSaHA7yeSQix/MLFtRQFy4eXWC.u/sTm
INSERT INTO users (id, email, password_hash, name, role)
VALUES ('99999999-9999-9999-9999-999999999999', 'admin@fridgemate.com', '$2b$10$Mt26frkXg50/UNmgOa07tOSaHA7yeSQix/MLFtRQFy4eXWC.u/sTm', 'ผู้ดูแลระบบ (Admin)', 'admin')
ON CONFLICT (email) DO NOTHING;

-- เพิ่มบัญชีผู้ใช้งานจำลองเพิ่มเติมเพื่อใช้ในการทดสอบ
INSERT INTO users (id, email, password_hash, name, role)
VALUES 
('88888888-8888-8888-8888-888888888888', 'testuser@fridgemate.com', '$2b$10$Mt26frkXg50/UNmgOa07tOSaHA7yeSQix/MLFtRQFy4eXWC.u/sTm', 'สมชาย มีตู้เย็น', 'user'),
('77777777-7777-7777-7777-777777777777', 'banneduser@fridgemate.com', '$2b$10$Mt26frkXg50/UNmgOa07tOSaHA7yeSQix/MLFtRQFy4eXWC.u/sTm', 'คนโดนแบน บ่นกระปอดกระแปด', 'user')
ON CONFLICT (email) DO NOTHING;

-- ตั้งค่าบัญชีโดนแบนสำหรับทดสอบ
UPDATE users SET is_banned = TRUE WHERE email = 'banneduser@fridgemate.com';

-- เพิ่มตัวอย่างเมนูอาหารหลักเข้าระบบ (สำหรับ Recipes สากล)
INSERT INTO recipes (id, title, prep_time, difficulty, instructions, is_global)
VALUES 
('11111111-1111-1111-1111-111111111111', 'ผัดผักบุ้งไฟแดง', '10 นาที', 'ง่าย', ARRAY[
  'ล้างผักบุ้งให้สะอาด หั่นเป็นท่อนๆ เตรียมไว้',
  'ตำกระเทียมและพริกขี้หนูพอหยาบ ใส่ลงบนผักบุ้งพร้อมเต้าเจี้ยว ซอสหอยนางรม ซีอิ๊วขาว และน้ำตาลทราย',
  'ตั้งกระทะไฟแรงจัด ใส่น้ำมันพืชจนร้อนควันขึ้น',
  'เทผักบุ้งและเครื่องปรุงทั้งหมดลงในกระทะพร้อมกัน ผัดเร็วๆ ประมาณ 15-30 วินาทีแล้วตักขึ้นทันที'
], TRUE),
('22222222-2222-2222-2222-222222222222', 'แกงจืดเต้าหู้หมูสับ', '20 นาที', 'ง่าย', ARRAY[
  'ปรุงรสหมูสับด้วยซีอิ๊วขาวและพริกไทย ปั้นเป็นก้อนกลมเล็กๆ',
  'ต้มน้ำซุปในหม้อจนเดือด ใส่ผักกาดขาวและแครอทลงไปต้มจนเริ่มนิ่ม',
  'ใส่หมูสับปั้นก้อนลงไป ต้มต่อจนหมูสุกลอยขึ้นมา',
  'ใส่เต้าหู้หลอดที่หั่นเป็นชิ้น โรยผักชี ต้นหอม และกระเทียมเจียว ปรุงรสตามชอบแล้วปิดไฟ'
], TRUE),
('33333333-3333-3333-3333-333333333333', 'ไข่เจียวหมูสับสมุนไพร', '12 นาที', 'ง่าย', ARRAY[
  'ตอกไข่ใส่ชาม ใส่หมูสับ ต้นหอมซอย พริกไทยป่น ซอสปรุงรส และน้ำปลา ตีผสมให้เข้ากัน',
  'ตั้งกระทะใส่น้ำมันพืช รอจนร้อนปานกลางค่อนไปทางแรง',
  'เทไข่เจียวลงทอดจนฟูเหลืองอร่ามทั้งสองด้าน ตักใส่จานซับน้ำมัน'
], TRUE),
('44444444-4444-4444-4444-444444444444', 'แซลมอนย่างซีอิ๊ว', '15 นาที', 'ปานกลาง', ARRAY[
  'โรยเกลือและพริกไทยดำป่นบางๆ บนเนื้อปลาแซลมอนทั้งสองด้าน',
  'ผสมโชยุ มิริน และน้ำตาลทรายในถ้วยเล็ก เตรียมไว้',
  'ตั้งกระทะเทฟลอนไฟกลางค่อนข้างอ่อน นำแซลมอนลงย่างเริ่มจากด้านหนัง ย่างด้านละ 3-4 นาทีจนสุก',
  'ราดซอสซีอิ๊วที่ผสมไว้ลงไปในกระทะ รอให้ซอสเดือดเคลือบตัวปลาแล้วตักเสิร์ฟ'
], TRUE)
ON CONFLICT (id) DO NOTHING;

-- เพิ่มวัตถุดิบสำหรับสูตรอาหารตัวอย่าง
INSERT INTO recipe_ingredients (recipe_id, name, amount)
VALUES
('11111111-1111-1111-1111-111111111111', 'ผักบุ้ง', '1 กำ'),
('11111111-1111-1111-1111-111111111111', 'กระเทียม', '5 กลีบ'),
('11111111-1111-1111-1111-111111111111', 'พริกขี้หนู', '5 เม็ด'),
('11111111-1111-1111-1111-111111111111', 'เต้าเจี้ยว', '1 ช้อนโต๊ะ'),
('11111111-1111-1111-1111-111111111111', 'ซอสหอยนางรม', '1 ช้อนโต๊ะ'),

('22222222-2222-2222-2222-222222222222', 'หมูสับ', '150 กรัม'),
('22222222-2222-2222-2222-222222222222', 'เต้าหู้หลอด', '1 หลอด'),
('22222222-2222-2222-2222-222222222222', 'ผักกาดขาว', '3 ใบ'),
('22222222-2222-2222-2222-222222222222', 'แครอท', '1/2 หัว'),
('22222222-2222-2222-2222-222222222222', 'ผักชี', '1 ต้น'),

('33333333-3333-3333-3333-333333333333', 'ไข่ไก่', '3 ฟอง'),
('33333333-3333-3333-3333-333333333333', 'หมูสับ', '80 กรัม'),
('33333333-3333-3333-3333-333333333333', 'ต้นหอม', '1 ต้น'),
('33333333-3333-3333-3333-333333333333', 'ซอสปรุงรส', '1 ช้อนชา'),

('44444444-4444-4444-4444-444444444444', 'แซลมอน', '1 ชิ้น'),
('44444444-4444-4444-4444-444444444444', 'โชยุ', '2 ช้อนโต๊ะ'),
('44444444-4444-4444-4444-444444444444', 'น้ำตาลทราย', '1 ช้อนชา'),
('44444444-4444-4444-4444-444444444444', 'เลมอน', '1 ซีก')
ON CONFLICT DO NOTHING;
