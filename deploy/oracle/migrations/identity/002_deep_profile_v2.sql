BEGIN;
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS bio TEXT,
    ADD COLUMN IF NOT EXISTS date_of_birth DATE,
    ADD COLUMN IF NOT EXISTS gender VARCHAR(20),
    ADD COLUMN IF NOT EXISTS city VARCHAR(120),
    ADD COLUMN IF NOT EXISTS languages VARCHAR(255);
ALTER TABLE provider_profiles
    ALTER COLUMN bio TYPE TEXT,
    ADD COLUMN IF NOT EXISTS headline VARCHAR(160),
    ADD COLUMN IF NOT EXISTS cover_url VARCHAR(255),
    ADD COLUMN IF NOT EXISTS service_area VARCHAR(255),
    ADD COLUMN IF NOT EXISTS years_of_experience INTEGER,
    ADD COLUMN IF NOT EXISTS languages VARCHAR(255),
    ADD COLUMN IF NOT EXISTS working_hours VARCHAR(255),
    ADD COLUMN IF NOT EXISTS certifications_json TEXT;
CREATE TABLE IF NOT EXISTS skills (
    skill_id UUID PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE,
    slug VARCHAR(100) NOT NULL UNIQUE,
    description VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS provider_skills (
    provider_profile_id UUID NOT NULL REFERENCES provider_profiles(provider_profile_id),
    skill_id UUID NOT NULL REFERENCES skills(skill_id),
    level VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (provider_profile_id, skill_id)
);
CREATE TABLE IF NOT EXISTS portfolio_items (
    portfolio_item_id UUID PRIMARY KEY,
    provider_profile_id UUID NOT NULL REFERENCES provider_profiles(provider_profile_id),
    category_id UUID,
    title VARCHAR(160) NOT NULL,
    description TEXT,
    cover_url VARCHAR(255),
    media_urls_json TEXT,
    project_url VARCHAR(500),
    completed_date DATE,
    status VARCHAR(32) NOT NULL DEFAULT 'PUBLISHED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_portfolio_provider ON portfolio_items(provider_profile_id, created_at DESC);
INSERT INTO skills (skill_id, name, slug) VALUES
    ('78ee679c-f96a-5bbb-8f27-e623a1489377', 'Thiết kế đồ họa', 'thiet-ke-do-hoa'),
    ('bc7102b4-5513-5036-94df-754519013503', 'Thiết kế UI/UX', 'thiet-ke-ui-ux'),
    ('95ceeecc-a217-5b3b-b5ca-956fd7a7b51c', 'Phát triển web', 'phat-trien-web'),
    ('fb8369d9-2db9-515b-a750-5f7cfa45a905', 'Phát triển ứng dụng', 'phat-trien-ung-dung'),
    ('e79c286e-1640-5aa3-948b-69f2d99a8e61', 'Viết nội dung', 'viet-noi-dung'),
    ('e1f35bf0-3625-5b87-a3df-8d6cf15d4ca5', 'Dịch thuật', 'dich-thuat'),
    ('c1d65612-aa16-53ce-804b-2421b2171490', 'SEO', 'seo'),
    ('16b7e3af-e172-57bb-ad94-66b94f1f0b59', 'Quảng cáo số', 'quang-cao-so'),
    ('cff3e012-65ca-509d-b93a-ab912263f9f3', 'Dựng video', 'dung-video'),
    ('ab9cd586-f693-56f2-9672-e884dc7c9318', 'Nhiếp ảnh', 'nhiep-anh'),
    ('a6886681-0738-55a4-b77f-8a59785acc08', 'Phân tích dữ liệu', 'phan-tich-du-lieu'),
    ('269f16bd-bb48-56da-82b6-ab559657203c', 'Tư vấn kinh doanh', 'tu-van-kinh-doanh'),
    ('22cc9eeb-07d5-5b0e-ae24-e13436fcc35a', 'Kế toán', 'ke-toan'),
    ('59c10c3a-109c-5dfb-a2f9-1dbd67a4f328', 'Sửa điện', 'sua-dien'),
    ('644e0ae8-bb69-5e4b-abf1-7639990e945e', 'Sửa ống nước', 'sua-ong-nuoc'),
    ('f3691480-b033-5746-a04d-a5e79602e4ca', 'Vệ sinh nhà', 've-sinh-nha'),
    ('790941fa-77e5-55c2-b7dd-8a09234d9412', 'Sửa điều hòa', 'sua-dieu-hoa'),
    ('a4c54e1b-56fd-5b33-9a3e-68e19041ba93', 'Gia sư', 'gia-su'),
    ('b5650a43-c2db-538f-8997-95be086ea2a1', 'Trang điểm', 'trang-diem'),
    ('ce0a17c4-4c43-5cb9-b59e-bccecf8bfa5b', 'Lập kế hoạch sự kiện', 'lap-ke-hoach-su-kien')
ON CONFLICT DO NOTHING;
COMMIT;
