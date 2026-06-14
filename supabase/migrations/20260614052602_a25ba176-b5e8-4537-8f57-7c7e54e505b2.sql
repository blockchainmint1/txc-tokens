CREATE TABLE public.token_icons (
  property_id BIGINT PRIMARY KEY,
  icon_uri TEXT NOT NULL,
  issuer_address TEXT NOT NULL,
  signature TEXT NOT NULL,
  signed_message TEXT NOT NULL,
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.token_icons TO anon, authenticated;
GRANT ALL ON public.token_icons TO service_role;

ALTER TABLE public.token_icons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Token icons are publicly readable"
  ON public.token_icons
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_token_icons_updated_at
  BEFORE UPDATE ON public.token_icons
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();