-- APPLY AFTER DEPLOY (the photos ship with the site in images/reviews/). Owner matched the photos on 29 Nov 2026
-- (first = Victor, second = Daniel, third = Ezekiel) and confirmed the customers agreed to their photos being shown.
update public.shop_reviews set photo_url='/images/reviews/victor-900.webp',photo_consent=true,updated_at=now() where display_name='Victor' and published;
update public.shop_reviews set photo_url='/images/reviews/daniel-900.webp',photo_consent=true,updated_at=now() where display_name='Daniel' and published;
update public.shop_reviews set photo_url='/images/reviews/ezekiel-900.webp',photo_consent=true,updated_at=now() where display_name='Ezekiel' and published;
