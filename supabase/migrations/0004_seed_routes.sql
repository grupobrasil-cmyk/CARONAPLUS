-- Seed das 4 rotas (sentidos separados). TODAS inativas: o admin ativa cada sentido. Sem teto de preço.
insert into public.routes (origin, destination, active) values
  ('Itacajá', 'Palmas', false),
  ('Palmas', 'Itacajá', false),
  ('Porto Nacional', 'Palmas', false),
  ('Palmas', 'Porto Nacional', false)
on conflict (origin, destination) do nothing;
