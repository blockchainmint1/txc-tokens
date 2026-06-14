CREATE TABLE public.token_cache (
  property_id BIGINT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  subcategory TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  divisible BOOLEAN NOT NULL,
  issuer TEXT NOT NULL,
  creationtxid TEXT NOT NULL,
  fixedissuance BOOLEAN NOT NULL,
  managedissuance BOOLEAN NOT NULL,
  freezingenabled BOOLEAN,
  totaltokens TEXT NOT NULL DEFAULT '0',
  cached_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  refreshed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.token_cache TO anon, authenticated;
GRANT ALL ON public.token_cache TO service_role;

ALTER TABLE public.token_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Token cache is publicly readable"
  ON public.token_cache FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE INDEX token_cache_refreshed_at_idx ON public.token_cache (refreshed_at);