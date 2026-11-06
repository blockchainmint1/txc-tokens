CREATE TABLE public.icon_upload_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip text NOT NULL,
  sha256 text NOT NULL,
  cid text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.icon_upload_log TO service_role;
ALTER TABLE public.icon_upload_log ENABLE ROW LEVEL SECURITY;
CREATE INDEX icon_upload_log_ip_time ON public.icon_upload_log (ip, created_at DESC);
CREATE INDEX icon_upload_log_sha ON public.icon_upload_log (sha256);