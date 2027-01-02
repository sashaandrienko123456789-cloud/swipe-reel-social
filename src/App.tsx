import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Search, Users } from 'lucide-react';
import { NeonCreateButton, NeonFlashLogo, NeonFriendsIcon, NeonHomeIcon, NeonInboxIcon, NeonProfileIcon } from '@/components/NeonButtons';
import ShareSheet from '@/components/ShareSheet';
import { supabase } from '@/integrations/supabase/client';
import { shouldForgetSession } from '@/lib/remember';
import { ensureProfile } from '@/lib/identity';
import { MEDIA_BUCKET, resolveMediaUrl, uploadMedia, validateImageFile } from '@/lib/storage';
import type { Profile, ProfileVisitor, Video } from '@/lib/types';
import VideoCard from '@/components/VideoCard';
import CommentsPanel from '@/components/CommentsPanel';
import ProfileView from '@/components/ProfileView';
import ProfileViewsModal from '@/components/ProfileViewsModal';
import EditProfileModal from '@/components/EditProfileModal';
import AuthModal from '@/components/AuthModal';
import StatusModal from '@/components/StatusModal';
import ProfileVideoViewer from '@/components/ProfileVideoViewer';
import SplashScreen from '@/components/SplashScreen';
import Discover from '@/components/Discover';
import SwipeFeed from '@/components/SwipeFeed';
import { feedLoad } from '@/lib/swipe';
import { forgetMediaLinks } from '@/lib/storage';
import InboxView from '@/components/InboxView';
import UploadModal from '@/components/UploadModal';
import FollowListModal from '@/components/FollowListModal';
import ChatView from '@/components/ChatView';
import PullToRefresh from '@/components/PullToRefresh';
import StoryViewerModal from '@/components/StoryViewerModal';
import { followedStoryAuthors, groupStories, loadActiveStories, type Story } from '@/lib/stories';
import type { ChatPeer } from '@/lib/chats';

type Tab = 'home' | 'friends' | 'discover' | 'inbox' | 'profile';
type EditValues = { display_name: string; username: string; bio: string };
type ProfileStats = { followers: number; following: number };
type ProfileList = 'posts' | 'saved' | 'liked';
type RawVideoRow = {
  id: string;
  user_id: string;
  video_url: string;
  thumb_url: string | null;
  description: string | null;
  music_name: string | null;
  audio_url: string | null;
  photo_urls: string[] | null;
  auto_edit: boolean | null;
  views_count: number | null;
  shares_count: number | null;
  created_at: string;
  profiles: Partial<Video['profiles']> | null;
  video_likes: Array<{ count: number }> | null;
  comments: Array<{ count: number }> | null;
};

function videoTags(description: string | null): string[] {
  return (description ?? '').match(/#[^\s#]+/g)?.map((tag) => tag.slice(1).toLowerCase()) ?? [];
}

function recommendationScore(video: Video, preferredTags: Set<string>, viewedIds: Set<string>): number {
  const ageHours = Math.max(0, (Date.now() - Date.parse(video.created_at)) / 3_600_000);
  const freshness = Math.max(0, 12 - ageHours / 6);
  const engagement = Math.log1p(video.likes_count) * 3 + Math.log1p(video.comments_count) * 4 + Math.log1p(video.views_count) * 1.5;
  const matchingTags = videoTags(video.description).filter((tag) => preferredTags.has(tag)).length;
  const alreadyViewedPenalty = viewedIds.has(video.id) ? -1000 : 0;
  return engagement + freshness + matchingTags * 8 + alreadyViewedPenalty;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [profileStats, setProfileStats] = useState<ProfileStats>({ followers: 0, following: 0 });
  const [profileVisitors, setProfileVisitors] = useState<ProfileVisitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [activeIndex, setActiveIndex] = useState(0);
  const [commentsFor, setCommentsFor] = useState<Video | null>(null);
  const [shareFor, setShareFor] = useState<Video | null>(null);
  const [stories, setStories] = useState<Story[]>([]);
  const [storyFor, setStoryFor] = useState<string | null>(null);
  const [profileViewId, setProfileViewId] = useState<string | null>(null);
  const [profileVisitorsOpen, setProfileVisitorsOpen] = useState(false);
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [profileEditSaving, setProfileEditSaving] = useState(false);
  const [profileEditError, setProfileEditError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ ownerId: string; list: ProfileList; videoId: string } | null>(null);
  const [followList, setFollowList] = useState<{ profileId: string; kind: 'followers' | 'following' } | null>(null);
  const [chatWith, setChatWith] = useState<ChatPeer | null>(null);
  const [inboxRefresh, setInboxRefresh] = useState(0);
  const [profileRefresh, setProfileRefresh] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const inboxLoaded = useRef<(() => void) | null>(null);
  const [otherProfile, setOtherProfile] = useState<{ profile: Profile; followers: number; following: number } | null>(null);
  const [viewedVideoIds, setViewedVideoIds] = useState<Set<string>>(new Set());
  const [splashVisible, setSplashVisible] = useState(true);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const followingRef = useRef(followingIds);
  followingRef.current = followingIds;

  const finishSplash = useCallback(() => setSplashVisible(false), []);

  useEffect(() => {
    let mounted = true;
    // A sign-in made without «Запомнить меня» ends once the tab it was made in is closed.
    const forgotten = shouldForgetSession() ? supabase.auth.signOut().catch(() => undefined) : Promise.resolve();
    forgotten.then(() => supabase.auth.getSession()).then(({ data }) => {
      if (mounted) {
        setSession(data.session);
        setAuthLoading(false);
      }
    });
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') forgetMediaLinks();
      setSession(nextSession);
      setAuthLoading(false);
      if (nextSession) setAuthOpen(false);
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // `silent` keeps the current list on screen while the new one loads (pull to refresh).
  const loadVideos = useCallback(async (userId?: string, silent = false) => {
    if (!silent) setLoading(true);
    const videosRes = await supabase
      .from('videos')
      .select(
        `id, user_id, video_url, thumb_url, description, music_name, audio_url, photo_urls, auto_edit, views_count, shares_count, created_at,
         profiles!videos_user_id_fkey(id, username, display_name, avatar_url, banner_url),
         video_likes(count),
         comments(count)`
      )
      .order('created_at', { ascending: false })
      .limit(50);

    if (videosRes.error) {
      if (!silent) setError('Не удалось загрузить видео');
      setLoading(false);
      return;
    }
    setError(null);

    const myLikes = new Set<string>();
    const myFollows = new Set<string>();
    const myViewed = new Set<string>();
    const mySaves = new Set<string>();
    if (userId) {
      const [likesRes, followsRes, viewsRes, savesRes] = await Promise.all([
        supabase.from('video_likes').select('video_id').eq('user_id', userId),
        supabase.from('follows').select('following_id').eq('follower_id', userId),
        supabase.from('video_views').select('video_id').eq('user_id', userId),
        supabase.from('video_saves').select('video_id').eq('user_id', userId),
      ]);
      (savesRes.data ?? []).forEach((row: { video_id: string }) => mySaves.add(row.video_id));
      (likesRes.data ?? []).forEach((row: { video_id: string }) => myLikes.add(row.video_id));
      (followsRes.data ?? []).forEach((row: { following_id: string }) => myFollows.add(row.following_id));
      (viewsRes.data ?? []).forEach((row: { video_id: string }) => myViewed.add(row.video_id));
    }
    setViewedVideoIds(myViewed);
    setFollowingIds(myFollows);

    const rows = (videosRes.data ?? []) as unknown as RawVideoRow[];
    const mapped = await Promise.all(
      rows.map(async (row): Promise<Video> => {
        const rawProfile = (row.profiles ?? {}) as Partial<Video['profiles']>;
        const rawVideoUrl = row.video_url as string;
        const rawThumbUrl = (row.thumb_url as string | null) ?? null;
        const [videoUrl, thumbUrl, avatarUrl, bannerUrl] = await Promise.all([
          resolveMediaUrl(rawVideoUrl),
          resolveMediaUrl(rawThumbUrl),
          resolveMediaUrl(rawProfile.avatar_url ?? null),
          resolveMediaUrl(rawProfile.banner_url ?? null),
        ]);
        const likes = row.video_likes as Array<{ count: number }> | null;
        const comments = row.comments as Array<{ count: number }> | null;
        return {
          id: row.id as string,
          user_id: row.user_id as string,
          video_url: videoUrl ?? (rawVideoUrl.startsWith('http') ? rawVideoUrl : ''),
          thumb_url: thumbUrl,
          description: (row.description as string | null) ?? '',
          music_name: (row.music_name as string | null) ?? 'Оригинальный звук',
          audio_url: row.audio_url ?? null,
          photo_urls: row.photo_urls ?? null,
          auto_edit: row.auto_edit ?? false,
          views_count: (row.views_count as number) ?? 0,
          shares_count: row.shares_count ?? 0,
          created_at: row.created_at as string,
          profiles: {
            id: rawProfile.id ?? '',
            username: rawProfile.username ?? 'user',
            display_name: rawProfile.display_name ?? 'Пользователь',
            avatar_url: avatarUrl,
            banner_url: bannerUrl,
          },
          likes_count: likes?.[0]?.count ?? 0,
          comments_count: comments?.[0]?.count ?? 0,
          liked_by_me: myLikes.has(row.id as string),
          saved_by_me: mySaves.has(row.id as string),
          followed_by_me: myFollows.has(row.user_id as string),
        };
      })
    );
    setVideos(mapped);
    setLoading(false);
  }, []);

  const loadStories = useCallback(async () => {
    setStories(await loadActiveStories());
  }, []);

  const myId = session?.user.id ?? null;
  useEffect(() => {
    if (!authLoading) void loadStories();
  }, [authLoading, myId, loadStories]);

  // Active stories (published in the last 24 hours) per author.
  const storyGroups = useMemo(() => groupStories(stories), [stories]);
  const storyAuthors = useMemo(() => followedStoryAuthors(storyGroups, myId, followingIds), [storyGroups, myId, followingIds]);
  const openStory = useCallback((userId: string) => setStoryFor(userId), []);
  const closeStory = useCallback(() => setStoryFor(null), []);

  const loadProfileVisitors = useCallback(async (profileId: string) => {
    const { data, error: visitorsError } = await supabase
      .from('profile_views')
      .select('id, viewed_at, is_seen, viewer_id, profiles!profile_views_viewer_id_fkey(id, username, display_name, avatar_url)')
      .eq('profile_id', profileId)
      .order('viewed_at', { ascending: false })
      .limit(100);
    if (visitorsError || !data) return;
    const rows = data as unknown as Array<{
      id: string;
      viewed_at: string;
      is_seen: boolean;
      profiles: ProfileVisitor['profile'];
    }>;
    const hydrated = await Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        viewed_at: row.viewed_at,
        is_seen: row.is_seen,
        profile: {
          ...row.profiles,
          avatar_url: await resolveMediaUrl(row.profiles.avatar_url),
        },
      }))
    );
    setProfileVisitors(hydrated);
  }, []);

  const loadProfileStats = useCallback(async (userId: string) => {
    const [followersRes, followingRes] = await Promise.all([
      supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', userId),
      supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', userId),
    ]);
    setProfileStats({ followers: followersRes.count ?? 0, following: followingRes.count ?? 0 });
  }, []);

  const reloadMyProfile = useCallback(async (userId: string) => {
    const { data, error: profileError } = await supabase.from('profiles').select('id, username, display_name, avatar_url, banner_url, bio, status, created_at').eq('id', userId).maybeSingle();
    if (profileError || !data) return;
    const [avatarUrl, bannerUrl] = await Promise.all([resolveMediaUrl(data.avatar_url), resolveMediaUrl(data.banner_url)]);
    setProfile({ ...data, avatar_url: avatarUrl, banner_url: bannerUrl });
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!session) {
      setProfile(null);
      setViewedVideoIds(new Set());
      loadVideos();
      return;
    }

    ensureProfile(session.user)
      .then(async (rawProfile) => {
        const [avatarUrl, bannerUrl] = await Promise.all([
          resolveMediaUrl(rawProfile.avatar_url),
          resolveMediaUrl(rawProfile.banner_url),
        ]);
        setProfile({ ...rawProfile, avatar_url: avatarUrl, banner_url: bannerUrl });
        await loadVideos(session.user.id);
        await loadProfileVisitors(session.user.id);
        await loadProfileStats(session.user.id);
      })
      .catch(() => setError('Не удалось загрузить профиль'));
  }, [authLoading, session, loadVideos, loadProfileVisitors, loadProfileStats]);

  // Someone else's profile: read the person and their real follower counts.
  useEffect(() => {
    if (!profileViewId || profileViewId === session?.user.id) return;
    let cancelled = false;
    Promise.all([
      supabase.from('profiles').select('id, username, display_name, avatar_url, banner_url, bio, status, created_at').eq('id', profileViewId).maybeSingle(),
      supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', profileViewId),
      supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', profileViewId),
    ]).then(async ([profileRes, followersRes, followingRes]) => {
      if (profileRes.error || !profileRes.data) {
        if (profileRes.error) console.error('profile load failed', profileRes.error);
        return;
      }
      const [avatarUrl, bannerUrl] = await Promise.all([resolveMediaUrl(profileRes.data.avatar_url), resolveMediaUrl(profileRes.data.banner_url)]);
      if (cancelled) return;
      setOtherProfile({
        profile: { ...profileRes.data, avatar_url: avatarUrl, banner_url: bannerUrl },
        followers: followersRes.count ?? 0,
        following: followingRes.count ?? 0,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [session?.user.id, profileViewId, profileRefresh]);

  useEffect(() => {
    if (!session || !profileViewId || profileViewId === session.user.id) return;
    supabase.rpc('record_profile_view', { p_profile_id: profileViewId }).then(({ error: visitError }) => {
      if (visitError) console.error('profile visit tracking failed', visitError);
    });
  }, [session, profileViewId]);

  const preferredTags = useMemo(() => {
    const tags = new Set<string>();
    videos.filter((video) => video.liked_by_me).forEach((video) => videoTags(video.description).forEach((tag) => tags.add(tag)));
    return tags;
  }, [videos]);

  const recommendedVideos = useMemo(() => {
    return [...videos].sort((a, b) => recommendationScore(b, preferredTags, viewedVideoIds) - recommendationScore(a, preferredTags, viewedVideoIds));
  }, [preferredTags, viewedVideoIds, videos]);

  const friendVideos = useMemo(() => videos.filter((video) => video.followed_by_me), [videos]);

  useEffect(() => {
    setActiveIndex(0);
  }, [tab]);

  // The feed order is frozen while it is on screen, so watching a video never reshuffles it.
  const [feedOrder, setFeedOrder] = useState<string[]>([]);
  const videoIdsKey = videos.map((video) => video.id).join(',');
  useEffect(() => {
    setFeedOrder(recommendedVideos.map((video) => video.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoIdsKey, tab]);
  const homeVideos = useMemo(() => {
    const byId = new Map(videos.map((video) => [video.id, video]));
    return feedOrder.map((id) => byId.get(id)).filter((video): video is Video => Boolean(video));
  }, [feedOrder, videos]);
  const feedVideos = tab === 'friends' ? friendVideos : homeVideos;
  const feedIndex = Math.max(0, Math.min(activeIndex, feedVideos.length - 1));

  const markVideoViewed = useCallback((video: Video | undefined) => {
    if (!video || viewedVideoIds.has(video.id)) return;
    setViewedVideoIds((current) => new Set(current).add(video.id));
    if (session) {
      supabase.from('video_views').insert({ video_id: video.id }).then(({ error: viewError }) => {
        if (viewError) console.error('video view tracking failed', viewError);
      });
    }
  }, [session, viewedVideoIds]);

  useEffect(() => {
    if (tab !== 'home' && tab !== 'friends') return;
    markVideoViewed(feedVideos[feedIndex]);
  }, [feedIndex, feedVideos, markVideoViewed, tab]);

  const requireAuth = useCallback(() => {
    if (session) return true;
    setAuthOpen(true);
    return false;
  }, [session]);

  const toggleLike = useCallback(async (video: Video) => {
    if (!session) {
      setAuthOpen(true);
      return;
    }
    const liked = !video.liked_by_me;
    setVideos((current) => current.map((item) => item.id === video.id ? { ...item, liked_by_me: liked, likes_count: item.likes_count + (liked ? 1 : -1) } : item));
    const result = liked
      ? await supabase.from('video_likes').insert({ video_id: video.id, user_id: session.user.id })
      : await supabase.from('video_likes').delete().eq('video_id', video.id).eq('user_id', session.user.id);
    if (result.error) {
      setVideos((current) => current.map((item) => item.id === video.id ? { ...item, liked_by_me: !liked, likes_count: item.likes_count + (liked ? -1 : 1) } : item));
      console.error('like update failed', result.error);
    }
  }, [session]);

  const toggleFollow = useCallback(async (targetId: string) => {
    if (!session) {
      setAuthOpen(true);
      return;
    }
    const following = !followingRef.current.has(targetId);
    const applyFollow = (value: boolean) => {
      setFollowingIds((current) => {
        const next = new Set(current);
        if (value) next.add(targetId);
        else next.delete(targetId);
        return next;
      });
      setVideos((current) => current.map((item) => item.user_id === targetId ? { ...item, followed_by_me: value } : item));
      setOtherProfile((current) => current && current.profile.id === targetId ? { ...current, followers: Math.max(0, current.followers + (value ? 1 : -1)) } : current);
      if (targetId !== session.user.id) setProfileStats((current) => ({ ...current, following: Math.max(0, current.following + (value ? 1 : -1)) }));
    };
    applyFollow(following);
    const result = following
      ? await supabase.from('follows').insert({ follower_id: session.user.id, following_id: targetId })
      : await supabase.from('follows').delete().eq('follower_id', session.user.id).eq('following_id', targetId);
    if (result.error) {
      applyFollow(!following);
      console.error('follow update failed', result.error);
    }
  }, [session]);

  // Used by the "+" on the avatar and by "Подписаться в ответ": only ever follows, never unfollows.
  const followUser = useCallback((targetId: string): boolean => {
    if (!session) {
      setAuthOpen(true);
      return false;
    }
    if (targetId === session.user.id) return false;
    if (!followingRef.current.has(targetId)) void toggleFollow(targetId);
    return true;
  }, [session, toggleFollow]);

  const toggleSave = useCallback(async (video: Video) => {
    if (!session) {
      setAuthOpen(true);
      return;
    }
    const saved = !video.saved_by_me;
    const apply = (value: boolean) => setVideos((current) => current.map((item) => item.id === video.id ? { ...item, saved_by_me: value } : item));
    apply(saved);
    const result = saved
      ? await supabase.from('video_saves').insert({ video_id: video.id, user_id: session.user.id })
      : await supabase.from('video_saves').delete().eq('video_id', video.id).eq('user_id', session.user.id);
    // 23505: the bookmark is already stored, so the saved state is right.
    if (result.error && result.error.code !== '23505') {
      apply(!saved);
      console.error('save update failed', result.error);
    }
  }, [session]);

  const updateProfileMedia = useCallback(async (kind: 'avatar' | 'banner', file: File) => {
    if (!session || !profile) return;
    const validationError = validateImageFile(file);
    if (validationError) throw new Error(validationError);
    const path = await uploadMedia(file, `${session.user.id}/profile`);
    const field = kind === 'avatar' ? 'avatar_url' : 'banner_url';
    const { error: updateError } = await supabase.from('profiles').update(kind === 'avatar' ? { avatar_url: path } : { banner_url: path }).eq('id', session.user.id);
    if (updateError) {
      console.error('profile media update failed', updateError);
      throw updateError;
    }
    const displayUrl = await resolveMediaUrl(path);
    setProfile((current) => current ? { ...current, [field]: displayUrl } : current);
    setVideos((current) => current.map((video) => video.user_id === session.user.id ? { ...video, profiles: { ...video.profiles, [field]: displayUrl } } : video));
  }, [profile, session]);

  const saveStatus = useCallback(async (status: string) => {
    if (!session) return;
    setStatusSaving(true);
    setStatusError(null);
    const { error: statusError } = await supabase.from('profiles').update({ status }).eq('id', session.user.id);
    if (statusError) {
      console.error('status update failed', statusError);
      setStatusError('Не удалось сохранить статус.');
      setStatusSaving(false);
      return;
    }
    setProfile((current) => (current ? { ...current, status: status || null } : current));
    setStatusOpen(false);
    setStatusSaving(false);
  }, [session]);

  const saveProfile = useCallback(async (values: EditValues) => {
    if (!session || !profile) return;
    setProfileEditSaving(true);
    setProfileEditError(null);
    const { data, error: updateError } = await supabase.from('profiles').update(values).eq('id', session.user.id).select().maybeSingle();
    if (updateError || !data) {
      console.error('profile update failed', updateError);
      setProfileEditError(updateError?.code === '23505' ? 'Этот username уже занят.' : 'Не удалось сохранить профиль.');
      setProfileEditSaving(false);
      return;
    }
    setProfile({ ...profile, ...(data as Profile) });
    setProfileEditOpen(false);
    setProfileEditSaving(false);
  }, [profile, session]);

  const onCommentsCountChange = useCallback((videoId: string, count: number) => {
    setVideos((current) => current.map((video) => video.id === videoId ? { ...video, comments_count: count } : video));
  }, []);

  const openProfile = useCallback((id: string) => {
    if (!requireAuth()) return;
    setProfileViewId(id);
  }, [requireAuth]);

  const toProfileVideo = useCallback((video: Video) => ({
    id: video.id,
    video_url: video.video_url,
    thumb_url: video.thumb_url,
    views_count: video.views_count,
    description: video.description,
    likes_count: video.likes_count,
    comments_count: video.comments_count,
  }), []);

  const myLikedVideos = useMemo(() => videos.filter((video) => video.liked_by_me).map(toProfileVideo), [videos, toProfileVideo]);

  const mySavedVideos = useMemo(() => videos.filter((video) => video.saved_by_me).map(toProfileVideo), [videos, toProfileVideo]);

  const profileListVideos = useCallback((ownerId: string, list: ProfileList) => {
    if (list === 'posts') return videos.filter((video) => video.user_id === ownerId);
    return videos.filter((video) => (list === 'saved' ? video.saved_by_me : video.liked_by_me));
  }, [videos]);

  const openProfileVideo = useCallback((ownerId: string, list: ProfileList, videoId: string) => {
    if (!profileListVideos(ownerId, list).some((video) => video.id === videoId)) return;
    setViewer({ ownerId, list, videoId });
  }, [profileListVideos]);

  const profileViewData = useMemo(() => {
    if (!profileViewId) return null;
    const isMe = !!session && profileViewId === session.user.id;
    const other = !isMe && otherProfile?.profile.id === profileViewId ? otherProfile : null;
    const base = isMe ? profile : other?.profile ?? videos.find((video) => video.user_id === profileViewId)?.profiles ?? null;
    if (!base) return null;
    const userVideos = videos.filter((video) => video.user_id === profileViewId);
    return {
      profile: { ...base, bio: 'bio' in base ? base.bio : null, created_at: 'created_at' in base ? base.created_at : '' } as Profile,
      isMe,
      isFollowing: followingIds.has(profileViewId),
      followers: isMe ? profileStats.followers : other?.followers ?? 0,
      following: isMe ? profileStats.following : other?.following ?? 0,
      likesTotal: userVideos.reduce((sum, video) => sum + video.likes_count, 0),
      videos: userVideos.map(toProfileVideo),
      likedVideos: myLikedVideos,
    };
  }, [profile, profileStats, profileViewId, session, videos, myLikedVideos, toProfileVideo, followingIds, otherProfile]);

  const viewerVideos = useMemo(() => {
    if (!viewer) return [];
    return profileListVideos(viewer.ownerId, viewer.list);
  }, [viewer, profileListVideos]);

  const deleteVideo = useCallback(async (videoId: string) => {
    if (!session) throw new Error('Not authenticated');
    const { data: videoRecord, error: readError } = await supabase
      .from('videos')
      .select('video_url, thumb_url')
      .eq('id', videoId)
      .eq('user_id', session.user.id)
      .maybeSingle();
    if (readError || !videoRecord) throw readError ?? new Error('Video not found');

    const { error: deleteError } = await supabase
      .from('videos')
      .delete()
      .eq('id', videoId)
      .eq('user_id', session.user.id);
    if (deleteError) throw deleteError;

    const storagePaths = [videoRecord.video_url, videoRecord.thumb_url]
      .filter((value): value is string => typeof value === 'string' && value.length > 0 && !/^https?:\/\//i.test(value));
    if (storagePaths.length > 0) {
      const { error: storageError } = await supabase.storage.from(MEDIA_BUCKET).remove(storagePaths);
      if (storageError) console.error('video files cleanup failed', storageError);
    }

    setVideos((current) => current.filter((video) => video.id !== videoId));
    setViewer(null);
  }, [session]);

  const onInboxLoaded = useCallback(() => {
    inboxLoaded.current?.();
    inboxLoaded.current = null;
  }, []);

  // Pull to refresh: reloads what the screen on top shows, without reloading the page.
  const refreshCurrentScreen = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    const userId = session?.user.id;
    const jobs: Array<Promise<unknown>> = [loadVideos(userId, true), loadStories(), new Promise((resolve) => setTimeout(resolve, 700))];
    if (profileViewId && profileViewId !== userId) {
      setProfileRefresh((value) => value + 1);
    } else if (userId && (profileViewId === userId || tab === 'profile')) {
      jobs.push(reloadMyProfile(userId), loadProfileVisitors(userId), loadProfileStats(userId));
    } else if (tab === 'inbox') {
      jobs.push(new Promise<void>((resolve) => {
        inboxLoaded.current = resolve;
        setInboxRefresh((value) => value + 1);
        setTimeout(resolve, 8000);
      }));
    }
    try {
      await Promise.all(jobs);
    } catch (cause) {
      console.error('refresh failed', cause);
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }, [session, tab, profileViewId, loadVideos, loadStories, reloadMyProfile, loadProfileVisitors, loadProfileStats]);

  // Opening the guests list marks every visit as seen, so the eye badge clears until the next visit.
  function openVisitors() {
    setProfileVisitorsOpen(true);
    if (!session || !profileVisitors.some((visitor) => !visitor.is_seen)) return;
    setProfileVisitors((current) => current.map((visitor) => ({ ...visitor, is_seen: true })));
    supabase.from('profile_views').update({ is_seen: true }).eq('profile_id', session.user.id).eq('is_seen', false).then(({ error: seenError }) => {
      if (seenError) console.error('guests seen update failed', seenError);
    });
  }

  // Closes every profile, player and window that sits on top of the main screens.
  function closeOverlays() {
    setProfileViewId(null);
    setStoryFor(null);
    setViewer(null);
    setCommentsFor(null);
    setFollowList(null);
    setChatWith(null);
    setProfileVisitorsOpen(false);
    setProfileEditOpen(false);
    setStatusOpen(false);
    setUploadOpen(false);
  }

  // Bottom menu: always lands on the chosen screen, whatever was open on top.
  function goToTab(next: Tab) {
    closeOverlays();
    if (next === 'profile' && !session) {
      setAuthOpen(true);
      return;
    }
    setAuthOpen(false);
    setTab(next);
  }

  function openOtherProfile(id: string) {
    setFollowList(null);
    setViewer(null);
    setProfileViewId(id);
  }

  function signOut() {
    supabase.auth.signOut().catch((cause) => console.error('sign out failed', cause));
    closeOverlays();
    setTab('home');
  }

  const navItems: Array<{ key: Tab; icon: React.ReactNode; label: string }> = [
    { key: 'home', icon: <NeonHomeIcon className="h-7 w-7" active={tab === 'home'} />, label: 'Главная' },
    { key: 'friends', icon: <NeonFriendsIcon className="h-7 w-7" active={tab === 'friends'} />, label: 'Друзья' },
    { key: 'inbox', icon: <NeonInboxIcon className="h-7 w-7" active={tab === 'inbox'} />, label: 'Входящие' },
    { key: 'profile', icon: <NeonProfileIcon className="h-7 w-7" active={tab === 'profile'} />, label: 'Профиль' },
  ];

  if (splashVisible) {
    return <SplashScreen onDone={finishSplash} />;
  }

  if (authLoading) {
    return <div className="fixed inset-0 bg-black"><div role="status" aria-label="Загрузка ленты" className="flash-buffer absolute inset-x-2 bottom-(--nav-h) h-[3px] overflow-hidden"><span /></div></div>;
  }

  return (
    <div className="fixed inset-0 flex justify-center bg-black">
      <div className="relative h-full w-full max-w-[480px] overflow-hidden bg-black">
        <header className="absolute inset-x-0 top-0 z-20 flex h-[calc(48px+env(safe-area-inset-top))] items-center justify-between px-4 pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-3">
            <NeonFlashLogo busy={refreshing || loading} />
            <button onClick={() => setTab('friends')} className={`text-sm font-semibold ${tab === 'friends' ? 'text-white' : 'text-white/70'}`}>Друзья</button>
          </div>
          <div className="flex items-center gap-5">
            <button onClick={() => setTab('home')} className={`relative text-base font-bold ${tab === 'home' ? 'text-white' : 'text-white/60'}`}>
              Для вас
              {tab === 'home' && <span className="absolute -bottom-1 left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-full bg-white" />}
            </button>
            <button onClick={() => setTab('discover')} aria-label="Поиск" className="text-white"><Search className="h-5 w-5" /></button>
          </div>
        </header>

        <PullToRefresh refreshing={refreshing && !profileViewId} disabled={(tab === 'home' || tab === 'friends') && feedIndex > 0} onRefresh={refreshCurrentScreen}>
        {(tab === 'home' || tab === 'friends') && (
          <div className="h-full">
            {loading && <div role="status" aria-label="Загрузка ленты" className="flash-buffer absolute inset-x-2 bottom-(--nav-h) h-[3px] overflow-hidden"><span /></div>}
            {error && <div className="flex h-full items-center justify-center px-8"><p className="text-center text-white/80">{error}</p></div>}
            {!loading && !error && feedVideos.length === 0 && <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center"><Users className="h-12 w-12 text-white/30" /><p className="font-semibold text-white/80">{tab === 'friends' ? 'Видео друзей появятся здесь' : 'Пока нет видео'}</p><p className="text-sm text-white/50">{tab === 'friends' ? 'Подпишитесь на авторов, чтобы видеть их новые публикации.' : 'Войдите и нажмите «+», чтобы загрузить первое видео.'}</p>{tab === 'friends' && <button onClick={() => setTab('discover')} className="mt-2 rounded-full bg-white px-5 py-2 text-sm font-bold text-neutral-950">Найти друзей</button>}</div>}
            {!loading && !error && feedVideos.length > 0 && (
              <SwipeFeed
                items={feedVideos}
                index={feedIndex}
                onIndexChange={setActiveIndex}
                keyboard={!viewer && !profileViewId && !commentsFor && !uploadOpen && !authOpen}
                renderItem={(video, active, offset) => (
                  <VideoCard
                    video={video}
                    load={feedLoad(offset)}
                    active={active && !viewer && !profileViewId && !uploadOpen && !storyFor}
                    liked={video.liked_by_me}
                    saved={video.saved_by_me}
                    isOwn={video.user_id === session?.user.id}
                    following={followingIds.has(video.user_id)}
                    onLike={toggleLike}
                    onSave={toggleSave}
                    onOpenComments={(item) => session ? setCommentsFor(item) : setAuthOpen(true)}
                    onTagClick={() => setTab('discover')}
                    onFollow={followUser}
                    onOpenProfile={openProfile}
                    hasStory={storyGroups.has(video.user_id)}
                    onOpenStory={openStory}
                    onShare={setShareFor}
                  />
                )}
              />
            )}
          </div>
        )}

        {tab === 'discover' && <Discover videos={videos} onOpenProfile={openProfile} onLike={toggleLike} />}
        {tab === 'inbox' && <InboxView userId={session?.user.id ?? null} followingIds={followingIds} myAvatarUrl={profile?.avatar_url ?? null} hasMyStory={myId !== null && storyGroups.has(myId)} storyAuthors={storyAuthors} onOpenStory={openStory} refreshKey={inboxRefresh} onLoaded={onInboxLoaded} onFollowBack={followUser} onLogin={() => setAuthOpen(true)} onOpenChat={setChatWith} onOpenProfile={openOtherProfile} onOpenVideo={(videoId) => session && openProfileVideo(session.user.id, 'posts', videoId)} />}

        {tab === 'profile' && profile && <ProfileView profile={profile} isMe isFollowing={false} followers={profileStats.followers} following={profileStats.following} likesTotal={videos.filter((video) => video.user_id === profile.id).reduce((sum, video) => sum + video.likes_count, 0)} videos={videos.filter((video) => video.user_id === profile.id).map(toProfileVideo)} likedVideos={myLikedVideos} savedVideos={mySavedVideos} onOpenFollowList={(kind) => setFollowList({ profileId: profile.id, kind })} visitors={profileVisitors} onFollow={() => {}} onClose={() => setTab('home')} onLogout={signOut} onEdit={() => { setProfileEditError(null); setProfileEditOpen(true); }} onEditStatus={() => { setStatusError(null); setStatusOpen(true); }} onOpenVisitors={openVisitors} onOpenVideo={(list, videoId) => openProfileVideo(profile.id, list, videoId)} hasStory={storyGroups.has(profile.id)} onOpenStory={() => openStory(profile.id)} onUpdateMedia={updateProfileMedia} />}
        </PullToRefresh>

        <nav className="absolute inset-x-0 bottom-0 z-[45] flex h-(--nav-h) items-center justify-around border-t border-white/10 bg-black/95 pt-1 pb-[calc(env(safe-area-inset-bottom)+14px)]">
          {navItems.slice(0, 2).map((item) => <button key={item.key} onClick={() => goToTab(item.key)} className={`flex flex-col items-center transition-colors ${tab === item.key ? 'text-white' : 'text-white/50'}`}>{item.icon}<span className="mt-0.5 text-[10px]">{item.label}</span></button>)}
          <button onClick={() => session ? setUploadOpen(true) : setAuthOpen(true)} aria-label="Создать" className="flex items-center justify-center transition-transform active:scale-90">
            <NeonCreateButton />
          </button>
          {navItems.slice(2).map((item) => <button key={item.key} onClick={() => goToTab(item.key)} className={`flex flex-col items-center transition-colors ${tab === item.key ? 'text-white' : 'text-white/50'}`}>{item.icon}<span className="mt-0.5 text-[10px]">{item.label}</span></button>)}
        </nav>

        {commentsFor && session && <CommentsPanel video={commentsFor} currentUserId={session.user.id} onClose={() => setCommentsFor(null)} onCountChange={onCommentsCountChange} />}
        {profileViewData && <PullToRefresh refreshing={refreshing} onRefresh={refreshCurrentScreen}><ProfileView profile={profileViewData.profile} isMe={profileViewData.isMe} isFollowing={profileViewData.isFollowing} followers={profileViewData.followers} following={profileViewData.following} likesTotal={profileViewData.likesTotal} videos={profileViewData.videos} likedVideos={profileViewData.isMe ? myLikedVideos : []} savedVideos={profileViewData.isMe ? mySavedVideos : []} onOpenFollowList={(kind) => setFollowList({ profileId: profileViewData.profile.id, kind })} onMessage={profileViewData.isMe ? undefined : () => setChatWith({ id: profileViewData.profile.id, username: profileViewData.profile.username, display_name: profileViewData.profile.display_name, avatar_url: profileViewData.profile.avatar_url })} visitors={profileViewData.isMe ? profileVisitors : []} onFollow={() => toggleFollow(profileViewData.profile.id)} onClose={() => setProfileViewId(null)} onLogout={signOut} onEdit={() => { setProfileEditError(null); setProfileEditOpen(true); }} onEditStatus={profileViewData.isMe ? () => { setStatusError(null); setStatusOpen(true); } : undefined} onOpenVisitors={openVisitors} onOpenVideo={(list, videoId) => openProfileVideo(profileViewData.profile.id, list, videoId)} hasStory={storyGroups.has(profileViewData.profile.id)} onOpenStory={() => openStory(profileViewData.profile.id)} onUpdateMedia={profileViewData.isMe ? updateProfileMedia : undefined} /></PullToRefresh>}
        {uploadOpen && session && <UploadModal profileId={session.user.id} onClose={() => setUploadOpen(false)} onUploaded={() => { setUploadOpen(false); loadVideos(session.user.id); setTab('home'); }} />}
        {shareFor && <ShareSheet video={shareFor} me={session?.user.id ?? null} onClose={() => setShareFor(null)} onLogin={() => { setShareFor(null); setAuthOpen(true); }} onShared={(videoId) => setVideos((current) => current.map((item) => item.id === videoId ? { ...item, shares_count: item.shares_count + 1 } : item))} onStoryAdded={() => void loadStories()} />}
        {storyFor && storyGroups.has(storyFor) && (
          <StoryViewerModal
            key={storyFor}
            stories={storyGroups.get(storyFor) ?? []}
            me={myId}
            canOpenOriginal={(story) => videos.some((video) => video.id === story.video_id)}
            onOpenOriginal={(story) => {
              const original = videos.find((video) => video.id === story.video_id);
              if (!original) return;
              setStoryFor(null);
              setViewer({ ownerId: original.user_id, list: 'posts', videoId: original.id });
            }}
            onDeleted={(storyId) => setStories((current) => current.filter((item) => item.id !== storyId))}
            onClose={closeStory}
          />
        )}
        {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
        {profileEditOpen && profile && <EditProfileModal profile={profile} saving={profileEditSaving} error={profileEditError} onClose={() => setProfileEditOpen(false)} onSave={saveProfile} />}
        {profileVisitorsOpen && <ProfileViewsModal visitors={profileVisitors} followingIds={followingIds} onToggleFollow={(id) => void toggleFollow(id)} onOpenProfile={(id) => { setProfileVisitorsOpen(false); openOtherProfile(id); }} onClose={() => setProfileVisitorsOpen(false)} />}
        {statusOpen && <StatusModal initialStatus={profile?.status ?? ''} saving={statusSaving} error={statusError} onClose={() => setStatusOpen(false)} onSave={saveStatus} />}
        {followList && <FollowListModal profileId={followList.profileId} kind={followList.kind} currentUserId={session?.user.id ?? null} followingIds={followingIds} onToggleFollow={(id) => void toggleFollow(id)} onOpenProfile={openOtherProfile} onClose={() => setFollowList(null)} />}
        {chatWith && session && <ChatView me={session.user.id} peer={chatWith} onClose={() => { setChatWith(null); setInboxRefresh((value) => value + 1); }} />}
        {viewer && viewerVideos.length > 0 && <ProfileVideoViewer videos={viewerVideos} initialIndex={Math.max(0, viewerVideos.findIndex((video) => video.id === viewer.videoId))} currentUserId={session?.user.id ?? null} followingIds={followingIds} onBack={() => setViewer(null)} onLike={toggleLike} onSave={toggleSave} onFollow={followUser} onOpenComments={(video) => session ? setCommentsFor(video) : setAuthOpen(true)} onDelete={deleteVideo} />}
      </div>
    </div>
  );
}
