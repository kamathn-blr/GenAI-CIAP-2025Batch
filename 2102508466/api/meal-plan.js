const {
  handler,
  validateProfile,
  getMedicalDisclaimer,
  calcTargets,
  gemini,
  isAllowedWebhookUrl,
  dispatch,
  findAllergenViolations,
  storage
} = require('../lib/core');

module.exports = handler(['POST'], async (req, res) => {
  // Rate Limiting per user / consumer (10 plans per hour)
  const clientIdentifier = req.user?.email || req.headers['x-forwarded-for'] || 'anonymous';
  const rateLimit = await storage.checkRateLimit(clientIdentifier, 10, 3600);
  if (!rateLimit.allowed) {
    return res.status(429).json({
      error: 'rate_limit_exceeded',
      message: 'Rate limit exceeded: You have reached the maximum of 10 meal plans per hour to conserve Gemini quota. Please try again later.',
      reset_at: new Date(rateLimit.reset * 1000).toISOString()
    });
  }

  const b = req.body || {};
  const profile = b.profile || {};

  // Validate Profile & Check Guardrails
  const validationError = validateProfile(profile);
  if (validationError) {
    return res.status(400).json({ error: 'validation_error', message: validationError });
  }

  const days = Math.min(Math.max(parseInt(b.days) || 1, 1), 7);
  const diet = b.diet || 'no restriction';
  const allergies = Array.isArray(b.allergies) ? b.allergies : [];
  const disliked = Array.isArray(b.disliked) ? b.disliked : (typeof b.disliked === 'string' ? b.disliked.split(',').map(s => s.trim()).filter(Boolean) : []);
  const conditions = Array.isArray(b.medical_conditions) ? b.medical_conditions : [];
  const cuisine = b.cuisine || 'any';
  const budget = b.budget || 'moderate';
  const cookingTime = b.cooking_time || '30 min';
  const mealsPerDay = parseInt(b.meals_per_day) || 3;
  const notes = b.other_wants || '';

  if (b.callback_url && !isAllowedWebhookUrl(b.callback_url)) {
    return res.status(400).json({ error: 'validation_error', message: 'callback_url must be a valid https URL' });
  }

  const targets = calcTargets(profile);
  const disclaimer = getMedicalDisclaimer(profile);

  // Combine forbidden items (allergies + disliked foods)
  const forbiddenItems = [...new Set([...allergies, ...disliked])];

  const makePrompt = (correctionContext = '') => `You are an AI meal-planning assistant providing general nutrition information. You are not a licensed clinician and must not diagnose, prescribe treatment, or claim clinical certainty.
Create a highly personalised, scientifically calibrated ${days}-day meal plan.

CLIENT BIOMETRICS & TARGETS:
- Age: ${profile.age}, Sex: ${profile.sex}, Height: ${profile.heightCm} cm, Weight: ${profile.weightKg} kg, Target Weight: ${profile.targetWeightKg || 'N/A'} kg.
- Activity: ${profile.activity}, Primary Goal: ${targets.effective_goal}.
- Calculated Daily Targets: ${targets.calories} kcal/day | Protein: ${targets.protein_g}g | Carbs: ${targets.carbs_g}g | Fat: ${targets.fat_g}g.
- Minimum Recommended Daily Water: ${targets.water_liters} Liters.

LIFESTYLE, HEALTH & PREFERENCES:
- Diet Type: ${diet} (e.g. jain means strictly no root vegetables, onions, or garlic).
- Strict Medical Conditions to account for: ${conditions.join(', ') || 'none'} (e.g. diabetes: low-GI complex carbs, steady distribution; hypertension: low sodium, potassium-rich; PCOS: balanced insulin sensitivity; anemia: iron + Vitamin C).
- STRICT FORBIDDEN ALLERGENS (zero trace allowed): ${allergies.join(', ') || 'none'}.
- DISLIKED FOODS (do NOT include): ${disliked.join(', ') || 'none'}.
- Preferred Cuisine: ${cuisine}.
- Meal Budget Level: ${budget}. Max Cooking Time: ${cookingTime}.
- Meals per day structure: ${mealsPerDay} meals (e.g. Breakfast, Lunch, Dinner, plus Snack if >3).
- Additional Client Requests: ${notes || 'none'}.

${correctionContext ? `\nCRITICAL SAFETY CORRECTION:\n${correctionContext}\n` : ''}

REQUIRED JSON OUTPUT FORMAT (Strict valid JSON only, no markdown wrap):
{
  "why_this_suits_you": "Detailed 2-3 sentence explanation connecting their biometrics, condition, and goals directly to this plan.",
  "condition_tips": ["Specific dietary advice for their medical conditions or health stage"],
  "daily_water_target": "${targets.water_liters} L/day",
  "recommended_meal_timing": ["Optimal timing windows for Breakfast, Lunch, Snacks, Dinner"],
  "days": [
    {
      "day": 1,
      "total_calories": 0,
      "meals": [
        {
          "type": "Breakfast|Lunch|Snack|Dinner",
          "name": "Dish Name",
          "ingredients": ["exact ingredient with quantity"],
          "calories": 0,
          "protein_g": 0,
          "carbs_g": 0,
          "fat_g": 0,
          "prep": "concise cooking instructions"
        }
      ]
    }
  ],
  "shopping_list": ["item category: items"],
  "tips": ["practical lifestyle and prep tips"]
}`;

  let out;
  try {
    out = await gemini(makePrompt());
  } catch (e) {
    return res.status(e.status || 502).json({ error: 'ai_error', message: e.message });
  }

  let plan = out.json;
  let violations = findAllergenViolations(plan, forbiddenItems);

  // Self-Correction Re-Prompt (re-prompt Gemini ONCE if allergen or disliked food detected)
  if (violations.length > 0) {
    const offendingList = violations.map(v => `- Day ${v.day} (${v.meal}): found forbidden item "${v.allergen}" via keyword "${v.keyword}" in ${v.source}: "${v.snippet}"`).join('\n');
    const correctionMessage = `The generated plan contained forbidden items:\n${offendingList}\nPlease completely replace these items with safe alternatives matching the ${cuisine} and ${diet} profile.`;
    try {
      const retryOut = await gemini(makePrompt(correctionMessage));
      if (retryOut && retryOut.json) {
        plan = retryOut.json;
        violations = findAllergenViolations(plan, forbiddenItems);
      }
    } catch (retryErr) {
      // Keep previous plan and surface warnings
    }
  }

  const warnings = violations.map(v => `Safety warning: Potential trace of ${v.allergen} in Day ${v.day} ${v.meal} ("${v.snippet}")`);

  const result = {
    targets,
    model: out.model,
    disclaimer,
    plan,
    warnings
  };

  const deliveries = await dispatch('meal_plan.created', result, b.callback_url ? [b.callback_url] : [], req.user, req.authToken);
  res.status(201).json({ ...result, webhook_deliveries: deliveries });
});
