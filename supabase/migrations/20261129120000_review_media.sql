-- ADDITIVE ONLY: "Loved by customers" — more photos, a short video, the customer's area and the device bought,
-- and an owner-confirmed in-store purchase (receipt checked) for the "Verified buyer" badge.
alter table public.shop_reviews add column if not exists photo_urls text[] not null default '{}';
alter table public.shop_reviews add column if not exists video_url text check(video_url is null or char_length(video_url)<=2000);
alter table public.shop_reviews add column if not exists place text not null default '' check(char_length(place)<=60);
alter table public.shop_reviews add column if not exists device text not null default '' check(char_length(device)<=80);
alter table public.shop_reviews add column if not exists verified_purchase boolean not null default false;
