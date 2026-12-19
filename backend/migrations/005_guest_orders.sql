ALTER TABLE orders
ADD COLUMN IF NOT EXISTS guest_key_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS orders_guest_idempotency_unique_idx
ON orders (guest_key_hash,idempotency_key)
WHERE guest_key_hash IS NOT NULL AND idempotency_key IS NOT NULL;
