# Profile Nudge Matrix

This matrix defines the progressive-profile nudges that appear after the first plan. The same trigger order now exists in:

- Web: [profileNudgeService.ts](/D:/Project/whattomaketoday-1/services/profileNudgeService.ts)
- Flutter: [profile_nudge_service.dart](/D:/Project/whattomaketoday-1/tadkasync/lib/services/profile_nudge_service.dart)

## Trigger Order

Only the first matching nudge should show.

1. `pantry`
   - Trigger:
     - current view is `Planner` or `Shopping`
     - pantry count is `0`
   - Goal:
     - reduce duplicate groceries
     - improve pantry-aware planning
   - CTA:
     - `Open pantry`

2. `diabetes_preferences`
   - Trigger:
     - diabetes selected
     - `glycemicMode` or `sweetBreakfastPreference` missing
   - Goal:
     - tighten glucose-aware ranking without forcing a heavy medical flow
   - CTA:
     - `Update health settings`

3. `pcos_preferences`
   - Trigger:
     - PCOS selected
     - one or more of `glycemicMode`, `proteinPriority`, `satietyPriority`, `sweetBreakfastPreference` missing
   - Goal:
     - bias the planner toward more filling, higher-protein meals
   - CTA:
     - `Update health settings`

4. `hypertension_preferences`
   - Trigger:
     - hypertension selected
     - `sodiumSensitivity` missing
   - Goal:
     - reduce salt-heavy suggestions before the user has to keep swapping them out
   - CTA:
     - `Update health settings`

5. `strict_medical`
   - Trigger:
     - one or more health conditions selected
     - `strictMedical` is `false`
   - Goal:
     - turn condition selection into safer filtering
   - CTA:
     - `Enable now`

6. `health`
   - Trigger:
     - current view is `Planner`
     - no allergens selected
     - no health conditions selected
   - Goal:
     - complete basic safety setup only when it can still improve the plan
   - CTA:
     - `Add safety info`

7. `favorites`
   - Trigger:
     - approved dish count is `>= 5`
     - `likedDishes` is empty
   - Goal:
     - improve future swaps and weekly plan quality
   - CTA:
     - `Open profile`

## Product Rules

- Do not infer diagnoses from behavior.
- Use behavioral signals to ask about meal preferences, not illnesses.
- Keep nudges contextual and non-blocking.
- Show at most one nudge at a time.
- Dismissing a nudge only suppresses that same nudge key for the current session.

## Health Follow-Up Direction

The nudge matrix is the entry layer, not the full health-personalization system.

- Diabetes follow-ups should ask about glycemic preference, carb strictness, and sweet breakfasts.
- PCOS follow-ups should ask about protein priority, satiety, and breakfast style.
- Hypertension follow-ups should ask about sodium sensitivity and lighter meal preference.
- Use runtime product state, not GA, to trigger these nudges:
  - profile state
  - recent swaps / rejections
  - pantry completeness
  - recommendation traces

Those deeper controls are a separate preference-model layer and should sit behind the initial nudge system.
