CREATE TABLE public.video_saves (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, video_id)
);
CREATE INDEX video_saves_video_idx ON public.video_saves (video_id);
GRANT SELECT, INSERT, DELETE ON public.video_saves TO authenticated;
GRANT ALL ON public.video_saves TO service_role;
ALTER TABLE public.video_saves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "video_saves_select_own" ON public.video_saves FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "video_saves_insert_own" ON public.video_saves FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "video_saves_delete_own" ON public.video_saves FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

ALTER TABLE public.notifications ADD COLUMN video_id uuid REFERENCES public.videos(id) ON DELETE CASCADE;
CREATE INDEX notifications_video_idx ON public.notifications (video_id);
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (type IN ('follow', 'like'));
ALTER TABLE public.notifications ADD CONSTRAINT notifications_like_has_video CHECK (type <> 'like' OR video_id IS NOT NULL);
DROP INDEX IF EXISTS public.notifications_follow_once;
CREATE UNIQUE INDEX notifications_follow_once ON public.notifications (recipient_id, actor_id) WHERE type = 'follow';
CREATE UNIQUE INDEX notifications_like_once ON public.notifications (recipient_id, actor_id, video_id) WHERE type = 'like';

CREATE OR REPLACE FUNCTION public.notify_follow() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.notifications (recipient_id, actor_id, type)
  VALUES (NEW.following_id, NEW.follower_id, 'follow')
  ON CONFLICT (recipient_id, actor_id) WHERE type = 'follow' DO UPDATE SET created_at = now();
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_follow() FROM public, anon, authenticated;

CREATE FUNCTION public.notify_like() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  author uuid;
BEGIN
  SELECT user_id INTO author FROM public.videos WHERE id = NEW.video_id;
  IF author IS NULL OR author = NEW.user_id THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.notifications (recipient_id, actor_id, type, video_id)
  VALUES (author, NEW.user_id, 'like', NEW.video_id)
  ON CONFLICT (recipient_id, actor_id, video_id) WHERE type = 'like' DO UPDATE SET created_at = now();
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_like() FROM public, anon, authenticated;
CREATE TRIGGER video_likes_notify AFTER INSERT ON public.video_likes FOR EACH ROW EXECUTE FUNCTION public.notify_like();

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT messages_not_self CHECK (sender_id <> recipient_id)
);
CREATE INDEX messages_sender_created_idx ON public.messages (sender_id, created_at DESC);
CREATE INDEX messages_recipient_created_idx ON public.messages (recipient_id, created_at DESC);
GRANT SELECT, INSERT ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "messages_select_participants" ON public.messages FOR SELECT TO authenticated
  USING (sender_id = (select auth.uid()) OR recipient_id = (select auth.uid()));
CREATE POLICY "messages_insert_sender" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = (select auth.uid()));