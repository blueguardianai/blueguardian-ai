# Community map backup
Written every Monday by .github/workflows/backup.yml on main.
- `shared_visits.json`: every shared visit, with the columns the app shows.
- `photos/`: their photos, under the same paths as in Supabase Storage (bucket `shared`).
To restore, insert the rows into `shared_visits` / `shared_photos` and upload `photos/` to the `shared` bucket.
