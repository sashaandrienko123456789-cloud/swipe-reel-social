CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  username text NOT NULL,
  display_name text NOT NULL,
  avatar_url text,
  banner_url text,
  bio text,
  status text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX profiles_username_lower_idx ON public.profiles (lower(username));
GRANT SELECT ON public.profiles TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "profiles_insert_authenticated" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = (select auth.uid()));
CREATE POLICY "profiles_update_authenticated" ON public.profiles FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));
CREATE POLICY "profiles_delete_authenticated" ON public.profiles FOR DELETE TO authenticated USING (id = (select auth.uid()));

CREATE TABLE public.videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  video_url text NOT NULL,
  thumb_url text,
  description text,
  music_name text,
  views_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX videos_created_at_idx ON public.videos (created_at DESC, id);
CREATE INDEX videos_user_created_idx ON public.videos (user_id, created_at DESC);
GRANT SELECT ON public.videos TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.videos TO authenticated;
GRANT ALL ON public.videos TO service_role;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "videos_select_all" ON public.videos FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "videos_insert_authenticated" ON public.videos FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "videos_update_authenticated" ON public.videos FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "videos_delete_authenticated" ON public.videos FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.video_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (video_id, user_id)
);
CREATE INDEX video_likes_user_idx ON public.video_likes (user_id);
GRANT SELECT ON public.video_likes TO anon;
GRANT SELECT, INSERT, DELETE ON public.video_likes TO authenticated;
GRANT ALL ON public.video_likes TO service_role;
ALTER TABLE public.video_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "likes_select_all" ON public.video_likes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "likes_insert_authenticated" ON public.video_likes FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "likes_delete_authenticated" ON public.video_likes FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comments_video_idx ON public.comments (video_id, created_at DESC);
CREATE INDEX comments_user_idx ON public.comments (user_id);
GRANT SELECT ON public.comments TO anon;
GRANT SELECT, INSERT, DELETE ON public.comments TO authenticated;
GRANT ALL ON public.comments TO service_role;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "comments_select_all" ON public.comments FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "comments_insert_authenticated" ON public.comments FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "comments_delete_authenticated" ON public.comments FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.follows (
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id)
);
CREATE INDEX follows_following_idx ON public.follows (following_id);
GRANT SELECT ON public.follows TO anon;
GRANT SELECT, INSERT, DELETE ON public.follows TO authenticated;
GRANT ALL ON public.follows TO service_role;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "follows_select_all" ON public.follows FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "follows_insert_authenticated" ON public.follows FOR INSERT TO authenticated WITH CHECK (follower_id = (select auth.uid()) AND follower_id <> following_id);
CREATE POLICY "follows_delete_authenticated" ON public.follows FOR DELETE TO authenticated USING (follower_id = (select auth.uid()));

CREATE TABLE public.profile_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profile_views_not_self CHECK (profile_id <> viewer_id)
);
CREATE INDEX profile_views_profile_created_idx ON public.profile_views (profile_id, created_at DESC);
CREATE INDEX profile_views_viewer_idx ON public.profile_views (viewer_id);
GRANT SELECT, INSERT, DELETE ON public.profile_views TO authenticated;
GRANT ALL ON public.profile_views TO service_role;
ALTER TABLE public.profile_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profile_views_select_owner" ON public.profile_views FOR SELECT TO authenticated USING (profile_id = (select auth.uid()));
CREATE POLICY "profile_views_insert_viewer" ON public.profile_views FOR INSERT TO authenticated WITH CHECK (viewer_id = (select auth.uid()) AND profile_id <> (select auth.uid()));
CREATE POLICY "profile_views_delete_owner" ON public.profile_views FOR DELETE TO authenticated USING (profile_id = (select auth.uid()));

CREATE TABLE public.video_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX video_views_user_viewed_at_idx ON public.video_views (user_id, viewed_at DESC);
CREATE INDEX video_views_video_idx ON public.video_views (video_id);
GRANT SELECT, INSERT, DELETE ON public.video_views TO authenticated;
GRANT ALL ON public.video_views TO service_role;
ALTER TABLE public.video_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own video views" ON public.video_views FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Users can add own video views" ON public.video_views FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Users can delete own video views" ON public.video_views FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.comment_likes (
  comment_id uuid NOT NULL REFERENCES public.comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);
CREATE INDEX comment_likes_user_idx ON public.comment_likes (user_id);
GRANT SELECT, INSERT, DELETE ON public.comment_likes TO authenticated;
GRANT ALL ON public.comment_likes TO service_role;
ALTER TABLE public.comment_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own comment likes" ON public.comment_likes FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Users can add own comment likes" ON public.comment_likes FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Users can delete own comment likes" ON public.comment_likes FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'follow' CHECK (type IN ('follow')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_recipient_created_idx ON public.notifications (recipient_id, created_at DESC);
CREATE INDEX notifications_actor_idx ON public.notifications (actor_id);
CREATE UNIQUE INDEX notifications_follow_once ON public.notifications (recipient_id, actor_id, type);
GRANT SELECT ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "notifications_select_recipient" ON public.notifications FOR SELECT TO authenticated USING (recipient_id = (select auth.uid()));

CREATE FUNCTION public.notify_follow() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.notifications (recipient_id, actor_id, type)
  VALUES (NEW.following_id, NEW.follower_id, 'follow')
  ON CONFLICT (recipient_id, actor_id, type) DO UPDATE SET created_at = now();
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_follow() FROM public, anon, authenticated;
CREATE TRIGGER follows_notify AFTER INSERT ON public.follows FOR EACH ROW EXECUTE FUNCTION public.notify_follow();

CREATE POLICY "user_media_authenticated_read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'user-media');
CREATE POLICY "user_media_authenticated_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'user-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "user_media_authenticated_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'user-media' AND (storage.foldername(name))[1] = (select auth.uid())::text)
  WITH CHECK (bucket_id = 'user-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "user_media_authenticated_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'user-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);

INSERT INTO public.profiles (id, username, display_name, avatar_url, banner_url, bio) VALUES
  ('11111111-1111-4111-8111-111111111111', 'kate_travels', 'Катя Путь', 'https://images.pexels.com/photos/3936894/pexels-photo-3936894.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', 'https://images.pexels.com/photos/15306306/pexels-photo-15306306.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', 'Путешествую и снимаю влоги.'),
  ('22222222-2222-4222-8222-222222222222', 'max_energy', 'Макс Энерджи', 'https://images.pexels.com/photos/6102841/pexels-photo-6102841.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', 'https://images.pexels.com/photos/15306306/pexels-photo-15306306.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', 'Снимаю животных и природу.'),
  ('33333333-3333-4333-8333-333333333333', 'ocean_daily', 'Лиза Океан', 'https://images.pexels.com/photos/16869444/pexels-photo-16869444.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', 'https://images.pexels.com/photos/15306306/pexels-photo-15306306.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', 'Под водой красивее.');
INSERT INTO public.videos (user_id, video_url, description, music_name, views_count, created_at) VALUES
  ('22222222-2222-4222-8222-222222222222', 'https://res.cloudinary.com/demo/video/upload/dog.mp4', 'Лучший друг на прогулке #собака #природа', 'Оригинальный звук', 15400, now() - interval '1 hour'),
  ('33333333-3333-4333-8333-333333333333', 'https://res.cloudinary.com/demo/video/upload/sea_turtle.mp4', 'Морская черепаха совсем рядом #океан', 'Chill Sunset — Waves', 89200, now() - interval '2 hours'),
  ('22222222-2222-4222-8222-222222222222', 'https://res.cloudinary.com/demo/video/upload/elephants.mp4', 'Слоны идут на водопой #сафари #природа', 'Оригинальный звук', 41200, now() - interval '3 hours'),
  ('11111111-1111-4111-8111-111111111111', 'https://res.cloudinary.com/demo/video/upload/cld-sample-video.mp4', 'Утро у моря — сохрани, чтобы не потерять #путешествия', 'Оригинальный звук', 120400, now() - interval '4 hours'),
  ('33333333-3333-4333-8333-333333333333', 'https://res.cloudinary.com/demo/video/upload/samples/sea-turtle.mp4', 'Ещё немного подводного мира #дайвинг #океан', 'Chill Sunset — Waves', 6780, now() - interval '5 hours'),
  ('11111111-1111-4111-8111-111111111111', 'https://res.cloudinary.com/demo/video/upload/samples/elephants.mp4', 'Встреча в саванне #африка #путешествия', 'Оригинальный звук', 23450, now() - interval '6 hours');