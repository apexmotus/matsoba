-- Trigger functions are not meant to be callable through the API (security advisor 0029).
revoke execute on function public.touch_content(), public.set_updated_at() from authenticated, service_role;
