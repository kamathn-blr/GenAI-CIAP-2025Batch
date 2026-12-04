#!/usr/bin/env node
// Secret-safe live Gemini check. Reads the local .env without printing values.
const fs = require('node:fs');
const path = require('node:path');

function loadLocalEnv() {
  const filename = path.join(process.cwd(), '.env');
  if (!fs.existsSync(filename)) throw new Error('.env file not found.');
  for (const line of fs.readFileSync(filename, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || Object.hasOwn(process.env, match[1])) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[match[1]] = value;
  }
}

async function main() {
  try {
    loadLocalEnv();
    if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is missing from .env.');
    const { gemini } = require('../lib/core');
    const result = await gemini('Create a one-day vegetarian maintenance meal plan for a healthy adult. Return strict JSON only using exactly this structure: {"days":[{"day":1,"meals":[{"type":"Breakfast","name":"Dish name","ingredients":["ingredient with quantity"],"calories":350,"protein_g":15,"carbs_g":45,"fat_g":10,"prep":"Short preparation steps"}]}],"shopping_list":["item"],"tips":["tip"]}. Include breakfast, lunch, and dinner.');
    const day = result.json?.days?.[0];
    const meals = day?.meals;
    const validMeal = Array.isArray(meals) && meals.some(meal => typeof meal?.name === 'string' && meal.name.trim() && Array.isArray(meal.ingredients) && meal.ingredients.length > 0);
    if (!day || !validMeal || !Array.isArray(result.json.shopping_list) || !Array.isArray(result.json.tips)) throw new Error('Gemini responded, but the meal-plan JSON shape was incomplete.');
    console.log(`PASS: Gemini generated valid meal-plan JSON using model ${result.model}.`);
  } catch (error) {
    const status = error.status;
    if (status) console.error(`FAIL: Gemini returned an error (HTTP ${status}). Check the model and API key configuration without sharing the key.`);
    else console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}

main();
