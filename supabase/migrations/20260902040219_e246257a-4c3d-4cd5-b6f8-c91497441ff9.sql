CREATE TABLE public.omni_tx_index (
  txid text PRIMARY KEY,
  block integer,
  blocktime bigint,
  positioninblock integer,
  type text NOT NULL DEFAULT '',
  type_int integer,
  propertyid integer,
  propertyname text,
  divisible boolean,
  amount text,
  sendingaddress text,
  referenceaddress text,
  valid boolean,
  indexed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX omni_tx_index_sender_idx ON public.omni_tx_index (sendingaddress);
CREATE INDEX omni_tx_index_reference_idx ON public.omni_tx_index (referenceaddress);
CREATE INDEX omni_tx_index_property_idx ON public.omni_tx_index (propertyid);
CREATE INDEX omni_tx_index_block_idx ON public.omni_tx_index (block DESC);

GRANT SELECT ON public.omni_tx_index TO anon;
GRANT SELECT ON public.omni_tx_index TO authenticated;
GRANT ALL ON public.omni_tx_index TO service_role;

ALTER TABLE public.omni_tx_index ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public blockchain history is readable by everyone"
  ON public.omni_tx_index FOR SELECT
  USING (true);