-- Run once, after the migration and after creating both accounts in
-- Supabase > Authentication > Users. Replace the two emails first.
insert into public.profiles (id, display_name, color)
select id, 'Ryan', '#6CE764' from auth.users where email = 'YOUR_EMAIL'
union all
select id, 'My', '#E764AE' from auth.users where email = 'HER_EMAIL';

insert into public.settings (next_visit_at) values ('2027-01-03 14:00-06');

-- Should list two people. If not, check the emails above.
select display_name from public.profiles;
