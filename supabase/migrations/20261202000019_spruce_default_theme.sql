-- Spruce (the logo's teal-navy, with its sage accent) becomes the default theme. New profiles start on
-- it, and so does everyone who never changed the old default: Midnight wearing its own accent. Anyone
-- who picked another theme or accent keeps it, and Midnight stays a choice in Settings.
alter table public.profiles alter column theme set default 'spruce';
update public.profiles set theme = 'spruce' where theme = 'midnight' and accent = 'theme';
