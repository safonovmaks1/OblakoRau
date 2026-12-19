ALTER TABLE customers
ADD COLUMN IF NOT EXISTS personal_data_consent_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS personal_data_consent_version TEXT;

ALTER TABLE orders
ADD COLUMN IF NOT EXISTS personal_data_consent_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS personal_data_consent_version TEXT;
ALTER TABLE subscriptions
ADD COLUMN IF NOT EXISTS personal_data_consent_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS personal_data_consent_version TEXT;
