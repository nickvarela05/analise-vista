-- Qualquer pessoa da equipe anexa e vê anexos de tarefa e ouve áudios de reunião,
-- sem precisar estar atribuída (decisão do Nickolas, 02/12/2026).
-- As regras antigas comparavam auth.uid() com responsaveis_ids, que guarda IDs de
-- colaborador, não de usuário; por isso nenhum analista atribuído conseguia anexar.
drop policy if exists "Participante faz upload em tarefa-anexos" on storage.objects;
drop policy if exists "Participante vê anexos de tarefa" on storage.objects;
drop policy if exists "Participante lê áudios de reunião" on storage.objects;

create policy "Equipe envia anexos de tarefa" on storage.objects for insert to authenticated
  with check (bucket_id = 'tarefa-anexos' and public.is_equipe(auth.uid()));
create policy "Equipe vê anexos de tarefa" on storage.objects for select to authenticated
  using (bucket_id = 'tarefa-anexos' and public.is_equipe(auth.uid()));
create policy "Equipe ouve áudios de reunião" on storage.objects for select to authenticated
  using (bucket_id = 'reuniao-audios' and public.is_equipe(auth.uid()));
