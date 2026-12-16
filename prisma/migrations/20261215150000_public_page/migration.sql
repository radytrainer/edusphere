-- Whether visitors can see the map and ask for totals without signing in.
ALTER TABLE school_settings ADD COLUMN public_page BOOLEAN NOT NULL DEFAULT true;
