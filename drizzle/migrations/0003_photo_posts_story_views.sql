ALTER TABLE public.videos ADD COLUMN IF NOT EXISTS photo_urls text[];
ALTER TABLE public.videos ADD COLUMN IF NOT EXISTS auto_edit boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.stories_set_lifetime() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.created_at := now();
  NEW.expires_at := now() + interval '24 hours';
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS stories_lifetime ON public.stories;
CREATE TRIGGER stories_lifetime BEFORE INSERT ON public.stories FOR EACH ROW EXECUTE FUNCTION public.stories_set_lifetime();

CREATE TABLE public.story_views (
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, viewer_id)
);
CREATE INDEX story_views_viewer_id_idx ON public.story_views (viewer_id);
GRANT SELECT, INSERT ON public.story_views TO authenticated;
GRANT ALL ON public.story_views TO service_role;
ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY story_views_insert_own ON public.story_views FOR INSERT TO authenticated
  WITH CHECK (viewer_id = (SELECT auth.uid()));
CREATE POLICY story_views_select_viewer_or_owner ON public.story_views FOR SELECT TO authenticated
  USING (viewer_id = (SELECT auth.uid()) OR story_id IN (SELECT id FROM public.stories WHERE user_id = (SELECT auth.uid())));