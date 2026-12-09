-- Ephemeral website verification state only. Existing MOTION records and
-- Supabase Auth users are not modified. Giveaway balances stay in ViralSweep.
CREATE SCHEMA IF NOT EXISTS motion_support;
REVOKE ALL ON SCHEMA motion_support FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA motion_support TO service_role;

CREATE TABLE motion_support.email_codes (
  email_hash text PRIMARY KEY CHECK (email_hash ~ '^[a-f0-9]{64}$'),
  id text NOT NULL CHECK (id ~ '^[a-f0-9]{64}$'),
  code_hash text NOT NULL CHECK (code_hash ~ '^[a-f0-9]{64}$'),
  expires bigint NOT NULL,
  requested bigint NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  delivered boolean NOT NULL DEFAULT false,
  used boolean NOT NULL DEFAULT false
);
CREATE TABLE motion_support.email_limits (
  key_hash text PRIMARY KEY CHECK (key_hash ~ '^[a-f0-9]{64}$'),
  hits integer NOT NULL,
  reset_at bigint NOT NULL
);
CREATE INDEX website_support_codes_expiry ON motion_support.email_codes (expires);
CREATE INDEX website_support_limits_expiry ON motion_support.email_limits (reset_at);
ALTER TABLE motion_support.email_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE motion_support.email_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON motion_support.email_codes, motion_support.email_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON motion_support.email_codes, motion_support.email_limits TO service_role;

CREATE FUNCTION public.motion_website_support_store(action text, input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  current_ms bigint := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint;
  identity_hash text;
  challenge_id text;
  digest text;
  maximum integer;
  window_ms integer;
  allowed boolean := false;
BEGIN
  IF action NOT IN ('limit', 'reserve', 'delivered', 'consume') OR action IS NULL
    OR jsonb_typeof(input) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid verification operation';
  END IF;
  identity_hash := input->>CASE WHEN action = 'limit' THEN 'keyHash' ELSE 'emailHash' END;
  IF identity_hash IS NULL OR identity_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Invalid identity digest';
  END IF;
  IF action = 'limit' THEN
    maximum := (input->>'maximum')::integer;
    window_ms := (input->>'windowMs')::integer;
    IF maximum IS NULL OR maximum NOT BETWEEN 1 AND 1000
      OR window_ms IS NULL OR window_ms NOT BETWEEN 1000 AND 3600000 THEN
      RAISE EXCEPTION 'Invalid rate limit';
    END IF;
  ELSE
    challenge_id := input->>'id';
    IF challenge_id IS NULL OR challenge_id !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid challenge'; END IF;
    IF action IN ('reserve', 'consume') THEN
      digest := input->>'codeHash';
      IF digest IS NULL OR digest !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid code digest'; END IF;
    END IF;
  END IF;

  DELETE FROM motion_support.email_codes WHERE expires < current_ms - 60000;
  DELETE FROM motion_support.email_limits WHERE reset_at < current_ms - 60000;

  IF action = 'limit' THEN
    INSERT INTO motion_support.email_limits (key_hash,hits,reset_at) VALUES (identity_hash,1,current_ms+window_ms)
    ON CONFLICT (key_hash) DO UPDATE SET
      hits = CASE WHEN motion_support.email_limits.reset_at <= current_ms THEN 1 ELSE motion_support.email_limits.hits+1 END,
      reset_at = CASE WHEN motion_support.email_limits.reset_at <= current_ms THEN current_ms+window_ms ELSE motion_support.email_limits.reset_at END
    WHERE motion_support.email_limits.reset_at <= current_ms OR motion_support.email_limits.hits < maximum;
    allowed := FOUND;
  ELSIF action = 'reserve' THEN
    INSERT INTO motion_support.email_codes (email_hash,id,code_hash,expires,requested)
    VALUES (identity_hash,challenge_id,digest,current_ms+600000,current_ms)
    ON CONFLICT (email_hash) DO UPDATE SET id=challenge_id,code_hash=digest,expires=current_ms+600000,
      requested=current_ms,attempts=0,delivered=false,used=false
    WHERE motion_support.email_codes.requested <= current_ms-60000;
    allowed := FOUND;
  ELSIF action = 'delivered' THEN
    UPDATE motion_support.email_codes SET delivered=true
    WHERE email_hash=identity_hash AND id=challenge_id AND expires>current_ms AND used=false;
    allowed := FOUND;
  ELSE
    UPDATE motion_support.email_codes SET attempts=attempts+1,used=(code_hash=digest)
    WHERE email_hash=identity_hash AND id=challenge_id AND expires>current_ms
      AND delivered=true AND used=false AND attempts<5
    RETURNING used INTO allowed;
  END IF;
  RETURN jsonb_build_object('allowed',coalesce(allowed,false));
END;
$$;
REVOKE ALL ON FUNCTION public.motion_website_support_store(text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.motion_website_support_store(text,jsonb) TO service_role;
