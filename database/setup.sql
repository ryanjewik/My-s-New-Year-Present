-- Run once in the Neon SQL Editor, after the migration and after adding both
-- people under Auth > Users. Replace the two emails first, and don't commit them.
insert into public.profiles (id, display_name, color)
select id, 'Ryan', '#6CE764' from neon_auth."user" where lower(email) = lower('YOUR_EMAIL')
union all
select id, 'My', '#E764AE' from neon_auth."user" where lower(email) = lower('HER_EMAIL');

insert into public.settings (next_visit_at) values ('2027-01-03 14:00-06');

-- Should list two people. If not, check the emails above.
select display_name from public.profiles;
