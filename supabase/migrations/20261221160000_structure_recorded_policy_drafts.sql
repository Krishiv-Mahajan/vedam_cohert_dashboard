-- Translate the four fully stated council proposals to the existing F32
-- approval contract. This affects matching drafts only; it never resolves or
-- approves a decision, rewrites an approved version, or overwrites an explicit key.
create function private.structure_recorded_policy_draft()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_key text; v_expected text; v_patch jsonb; v_field text; v_value jsonb;
begin
  if new.status <> 'draft' or new.config->>'decided_on' is distinct from '2026-12-14'
     or new.config->>'decided_by' is distinct from 'Krishiv Mahajan' then
    return new;
  end if;
  select key into v_key from public.policies where id=new.policy_id;
  case v_key
    when 'inventory_planning' then
      v_expected := 'Import proposed quantities as planning stock. Units become redeemable only after physical receipt and independent QC. Use the confirmed quantities.';
      v_patch := '{"planning_stock":{"redeemable_after_qc":true}}'::jsonb;
    when 'reservation_terms' then
      v_expected := 'Give students 7 calendar days to collect a reserved reward. Allow cancellation until collection. Release the stock and VC hold on cancellation or expiry, and debit VC only after confirmed collection. Allow size exchanges at pickup if the replacement size is available.';
      v_patch := '{"collection_window_days":7}'::jsonb;
    when 'github_access' then
      v_expected := 'Keep Google sign-in for approved pilot accounts. Students click Connect GitHub once and authorize Vedam on GitHub. Exchange the code server-side, save their immutable GitHub user ID, and discard the student token after verifying ownership. For F12, read PRs and issues from eligible public repos through GitHub''s API. Students can submit work from new public repos without reconnecting or approving each repo.';
      v_patch := '{"connect_mode":"oauth_once","token_handling":"discard_after_ownership"}'::jsonb;
    when 'repository_eligibility' then
      v_expected := 'Judge eligibility as of the PR''s merge date, even if it''s reviewed after revocation. Preserve existing awards and use the formal correction process when an integrity finding warrants it.';
      v_patch := '{"eligibility_judged_at":"merge_date"}'::jsonb;
    else return new;
  end case;
  -- Exact source text prevents unrelated proposals from receiving these values.
  if new.config->>'decision_text' is distinct from v_expected then return new; end if;
  for v_field,v_value in select * from jsonb_each(v_patch) loop
    if not (new.config ? v_field) then
      new.config := jsonb_set(new.config,array[v_field],v_value,true);
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.structure_recorded_policy_draft() from public,anon,authenticated,service_role;
create trigger policy_versions_structure_recorded_draft
before insert or update of config on public.policy_versions
for each row execute function private.structure_recorded_policy_draft();

-- Existing matching drafts receive the same translation. Explicit fields,
-- including explicit null/unresolved values, remain untouched.
update public.policy_versions set config=config
where status='draft' and config->>'decided_on'='2026-12-14'
  and config->>'decided_by'='Krishiv Mahajan';
