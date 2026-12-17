-- The football section moved to the Utopia app (data compared match by match, then backed up, on 17 December 2026).
-- Kept on purpose: foot_player_details (birth dates, phones, e-mails: not in Utopia) and the storage buckets
-- player-photos / insta-posts (18 posts in Utopia still show images from insta-posts).
drop table public.foot_photo_framings, public.foot_player_photos, public.foot_insta_posts,
  public.foot_activity_attendance, public.foot_activities, public.foot_motm_votes, public.foot_ratings,
  public.foot_lineups, public.foot_match_events, public.foot_attendance, public.foot_roster, public.foot_matches;
delete from public.app_secrets where key in ('insta_settings', 'insta_featured', 'instagram_token');
