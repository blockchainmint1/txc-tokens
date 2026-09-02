ALTER TABLE public.omni_tx_index
  ALTER COLUMN positioninblock TYPE bigint,
  ALTER COLUMN type_int TYPE bigint,
  ALTER COLUMN block TYPE bigint,
  ALTER COLUMN blocktime TYPE bigint;