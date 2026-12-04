const { handler, gemini, isAllowedWebhookUrl, dispatch, findAllergenViolations } = require('../lib/core');

module.exports = handler(['POST'], async (req, res) => {
  const b = req.body || {};
  const { currentMeal, day, mealType, profile = {}, diet = 'no restriction', cuisine = 'any', allergies = [], disliked = [], targets = {} } = b;

  if (!currentMeal || !currentMeal.name) {
    return res.status(400).json({ error: 'validation_error', message: 'currentMeal with a name is required' });
  }

  const cal = currentMeal.calories || Math.round(targets.calories ? targets.calories / 3 : 500);
  const p_g = currentMeal.protein_g || Math.round(targets.protein_g ? targets.protein_g / 3 : 25);
  const c_g = currentMeal.carbs_g || Math.round(targets.carbs_g ? targets.carbs_g / 3 : 60);
  const f_g = currentMeal.fat_g || Math.round(targets.fat_g ? targets.fat_g / 3 : 15);

  const prompt = `You are an AI meal-planning assistant providing general nutrition information. Provide a single replacement meal for ${mealType || currentMeal.type || 'Meal'}. Do not diagnose or prescribe medical treatment.
User profile details:
- Goal: ${profile.goal || 'maintain'}
- Diet: ${diet}
- Cuisine: ${cuisine}
- Strict Allergies/Avoid: ${allergies.join(', ') || 'none'}
- Disliked Foods (strictly avoid): ${disliked.join(', ') || 'none'}
- Nutrition targets for this single dish: around ${cal} kcal, ${p_g}g protein, ${c_g}g carbs, ${f_g}g fat.
- Replacement must be completely DIFFERENT from current dish: "${currentMeal.name}".

Return ONLY valid JSON matching this schema:
{"type":"${mealType || currentMeal.type || 'Meal'}","name":"","ingredients":[""],"calories":0,"protein_g":0,"carbs_g":0,"fat_g":0,"prep":""}`;

  let out;
  try {
    out = await gemini(prompt);
  } catch (err) {
    return res.status(err.status || 502).json({ error: 'ai_error', message: err.message });
  }

  let newMeal = out.json;

  // Run allergen check
  const dummyPlan = { days: [{ day: 1, meals: [newMeal] }] };
  let violations = findAllergenViolations(dummyPlan, [...allergies, ...disliked]);
  if (violations.length) {
    const fixPrompt = `${prompt}\n\nSAFETY CORRECTION: The first replacement included forbidden items ${violations.map(v => v.allergen).join(', ')}. Return a different safe meal with no occurrence of any allergy or disliked ingredient.`;
    try {
      const retry = await gemini(fixPrompt);
      if (retry.json) {
        newMeal = retry.json;
        violations = findAllergenViolations({ days: [{ day: 1, meals: [newMeal] }] }, [...allergies, ...disliked]);
      }
    } catch { /* Keep the flagged draft and report all remaining detections. */ }
  }

  res.status(200).json({
    meal: newMeal,
    warnings: violations.map(v => `Allergen alert: ${v.allergen} in ${newMeal.name}`),
    day,
    mealType,
    webhook_deliveries: await dispatch('meal_plan.updated', { day, meal: newMeal }, [], req.user, req.authToken).catch(() => [])
  });
});
