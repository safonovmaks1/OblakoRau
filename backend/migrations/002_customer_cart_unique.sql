CREATE UNIQUE INDEX IF NOT EXISTS carts_customer_unique_idx
ON carts (customer_id)
WHERE customer_id IS NOT NULL;
