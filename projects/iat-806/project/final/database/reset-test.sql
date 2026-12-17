-- Run manually in Supabase SQL Editor before/after testing.
-- This does not clear the OpenRouter quota or the public data.
delete from public.rescue_counts where dataset = 'test-v1';
delete from public.rescue_limits where bucket like 'vote:session:test-v1:%';

-- For a new public release, prefer a NEW DATASET value (public-v2),
-- rather than deleting live visitor contributions.
-- If you intentionally want to delete public-v1 data, uncomment both lines:
-- delete from public.rescue_counts where dataset = 'public-v1';
-- delete from public.rescue_limits where bucket like 'vote:session:public-v1:%';
