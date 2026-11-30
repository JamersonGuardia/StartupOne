-- O bucket aceitava 5 MB, mas o app aceita foto de até 8 MB
-- (domain/photoEvidence.ts, MAX_PHOTO_BYTES). Os dois limites precisam bater:
-- senão a foto passa na tela e falha no Storage.
update storage.buckets
set file_size_limit = 8388608
where id = 'odometer-photos';
