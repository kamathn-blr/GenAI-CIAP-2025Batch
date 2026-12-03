# Supabase setup — read before running SQL

The file `BrainSync_corrected_migration.sql` is the intended clean schema for a new/empty BrainSync Supabase project.

- Do not run `001_initial_schema.sql`, `002_clean_student_schema.sql`, or `002_clean_student_schema_v2.sql` from the historical migrations folder as part of this fresh setup.
- Do not run the corrected migration if you have already created BrainSync tables or stored application data in this Supabase project. Stop and review the existing database first.
- Do not paste the service-role key into frontend files, browser code, GitHub, or screenshots.
- The backend requires `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, and `CLIENT_URL` in its hosting environment.
- The corrected migration creates the private `brainsync-resources` Storage bucket used by backend uploads. This file has not been executed against your Supabase project. Execution must be a separate, deliberate step after reviewing the actual dashboard state.
