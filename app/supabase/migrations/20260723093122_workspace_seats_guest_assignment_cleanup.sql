-- Align seat accounting: free seats still assigned to guest-role members
-- (can happen from older join re-approve with assign_seat=false).

UPDATE public.organization_seats s
SET
  assigned_user_id = NULL,
  updated_at = now()
FROM public.organization_members om
WHERE om.organization_id = s.organization_id
  AND om.user_id = s.assigned_user_id
  AND om.role = 'guest'
  AND s.assigned_user_id IS NOT NULL;
