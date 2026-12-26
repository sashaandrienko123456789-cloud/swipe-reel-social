ALTER TABLE public.videos ADD COLUMN IF NOT EXISTS audio_url text;
ALTER TABLE public.videos ADD COLUMN IF NOT EXISTS shares_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.increment_video_views(p_video_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.videos SET views_count = views_count + 1 WHERE id = p_video_id;
$$;
REVOKE EXECUTE ON FUNCTION public.increment_video_views(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.increment_video_views(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.increment_video_shares(p_video_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.videos SET shares_count = shares_count + 1 WHERE id = p_video_id;
$$;
REVOKE EXECUTE ON FUNCTION public.increment_video_shares(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.increment_video_shares(uuid) TO authenticated, service_role;

-- Profile guests: one row per (profile, viewer)
ALTER TABLE public.profile_views ADD COLUMN IF NOT EXISTS viewed_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.profile_views ADD COLUMN IF NOT EXISTS is_seen boolean NOT NULL DEFAULT false;
UPDATE public.profile_views SET viewed_at = created_at WHERE viewed_at <> created_at;
DELETE FROM public.profile_views a USING public.profile_views b
  WHERE a.profile_id = b.profile_id AND a.viewer_id = b.viewer_id
    AND (a.created_at < b.created_at OR (a.created_at = b.created_at AND a.id < b.id));
ALTER TABLE public.profile_views ADD CONSTRAINT profile_views_profile_viewer_key UNIQUE (profile_id, viewer_id);
CREATE INDEX IF NOT EXISTS profile_views_profile_viewed_idx ON public.profile_views (profile_id, viewed_at DESC);

CREATE OR REPLACE FUNCTION public.record_profile_view(p_profile_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() = p_profile_id THEN RETURN; END IF;
  INSERT INTO public.profile_views (profile_id, viewer_id, viewed_at, is_seen)
  VALUES (p_profile_id, auth.uid(), now(), false)
  ON CONFLICT (profile_id, viewer_id) DO UPDATE SET viewed_at = now(), is_seen = false;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_profile_view(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_profile_view(uuid) TO authenticated, service_role;

GRANT UPDATE (is_seen) ON public.profile_views TO authenticated;
CREATE POLICY profile_views_update_owner ON public.profile_views FOR UPDATE TO authenticated
  USING (profile_id = (SELECT auth.uid())) WITH CHECK (profile_id = (SELECT auth.uid()));

-- Shared videos in chats
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS video_id uuid REFERENCES public.videos(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS messages_video_id_idx ON public.messages (video_id);

-- Stories
CREATE TABLE public.stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);
CREATE INDEX stories_user_expires_idx ON public.stories (user_id, expires_at DESC);
CREATE INDEX stories_video_id_idx ON public.stories (video_id);
GRANT SELECT ON public.stories TO anon;
GRANT SELECT, INSERT, DELETE ON public.stories TO authenticated;
GRANT ALL ON public.stories TO service_role;
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
CREATE POLICY stories_select_all ON public.stories FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY stories_insert_own ON public.stories FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY stories_delete_own ON public.stories FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));