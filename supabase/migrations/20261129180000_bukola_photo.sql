-- Bukola's review: owner-supplied photo (customer approval confirmed by owner) and location Ibadan.
update public.shop_reviews
   set place='Ibadan', device='Delivered to Ibadan',
       photo_url='/images/reviews/bukola-900.webp', photo_consent=true, updated_at=now()
 where display_name='Bukola' and published;
