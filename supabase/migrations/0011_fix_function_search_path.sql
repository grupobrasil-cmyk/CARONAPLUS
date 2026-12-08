-- Achado do advisor de segurança do Supabase (lint 0011): funções sem search_path fixo.
-- Nenhuma delas é security definer; fixar o search_path é defesa em profundidade.
alter function public.set_updated_at() set search_path = public;
alter function public.ec_limit() set search_path = public;
alter function public.routines_limit() set search_path = public;
alter function public.metrics_window(date, date) set search_path = public;
