-- Different employee cards cannot reuse one certificate identity. Preserve empty/legacy invalid values for correction.
CREATE UNIQUE INDEX "Person_valid_iin_key" ON "Person"(btrim("iin"))
WHERE btrim("iin") ~ '^[0-9]{12}$';
