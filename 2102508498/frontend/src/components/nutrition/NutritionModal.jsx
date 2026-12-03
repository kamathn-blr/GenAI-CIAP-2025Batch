import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Utensils, Sparkles, Check, Plus, WifiOff, Loader2 } from 'lucide-react';
import { estimateFoodMacros, searchFoodSuggestions, POPULAR_FOODS } from '../../data/foodDatabase';
import { api } from '../../services/api';

const UNIT_OPTIONS = ['pcs', 'grms', 'oz', 'cups', 'scoops', 'tbsp', 'ml'];

const SOURCE_LABELS = {
  user: 'Your food',
  usda: 'USDA',
  off: 'Open Food Facts',
};

// Session-only memory for user-entered grams per unit when a food has no serving_g
const sessionGramsPerUnit = {};

export const NutritionModal = ({ isOpen, onClose, onSave, entry = null }) => {
  const [mealTitle, setMealTitle] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  const [calories, setCalories] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [carbsG, setCarbsG] = useState('');
  const [fatG, setFatG] = useState('');
  const [eatenOn, setEatenOn] = useState(new Date().toISOString().split('T')[0]);
  const [error, setError] = useState(null);

  // Search & selected food state
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isOfflineList, setIsOfflineList] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [selectedFood, setSelectedFood] = useState(null);
  const [gramsPerUnitInput, setGramsPerUnitInput] = useState('');
  const [autoFilledInfo, setAutoFilledInfo] = useState(null);
  const suppressSearchRef = useRef(false);
  const suggestionsRef = useRef(null);

  // Custom food subform state
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customBrand, setCustomBrand] = useState('');
  const [customKcal, setCustomKcal] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customFat, setCustomFat] = useState('');
  const [customServingG, setCustomServingG] = useState('');
  const [customSaving, setCustomSaving] = useState(false);
  const [customError, setCustomError] = useState(null);

  useEffect(() => {
    if (entry) {
      setMealTitle(entry.meal_title || '');
      setCalories(entry.calories ?? '');
      setProteinG(entry.protein_g ?? '');
      setCarbsG(entry.carbs_g ?? '');
      setFatG(entry.fat_g ?? '');
      setEatenOn(entry.eaten_on);
      setQuantity('1');
      setUnit('pcs');
      setSelectedFood(null);
      setAutoFilledInfo(null);
    } else {
      setMealTitle('');
      setCalories('');
      setProteinG('');
      setCarbsG('');
      setFatG('');
      setQuantity('1');
      setUnit('pcs');
      setEatenOn(new Date().toISOString().split('T')[0]);
      setSelectedFood(null);
      setAutoFilledInfo(null);
    }
    setSuggestions([]);
    setShowSuggestions(false);
    setIsOfflineList(false);
    setSearchError(null);
    setGramsPerUnitInput('');
    setShowCustomForm(false);
    setCustomError(null);
    setError(null);
  }, [entry, isOpen]);

  // Click outside suggestions listener
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (suggestionsRef.current && !suggestionsRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced (300 ms) search to GET /foods/search?q=...
  useEffect(() => {
    if (!isOpen) return;
    if (suppressSearchRef.current) {
      suppressSearchRef.current = false;
      return;
    }

    const trimmed = mealTitle.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      setIsOfflineList(false);
      setSearchError(null);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const data = await api.searchFoods(trimmed);
        const results = data?.results || [];
        if (results.length === 0 && data?.warnings?.length > 0) {
          const offlineMatches = searchFoodSuggestions(trimmed).map((f) => ({
            ...f,
            isOfflineFallback: true,
          }));
          setSuggestions(offlineMatches);
          setIsOfflineList(true);
          setShowSuggestions(offlineMatches.length > 0);
          if (offlineMatches.length === 0) {
            setSearchError("Couldn't search foods right now. Try again in a moment, or add it as a custom food.");
          }
        } else {
          setSuggestions(results);
          setIsOfflineList(false);
          setShowSuggestions(results.length > 0);
          setSearchError(null);
        }
      } catch {
        // Fall back to local offline food database
        const offlineMatches = searchFoodSuggestions(trimmed).map((f) => ({
          ...f,
          isOfflineFallback: true,
        }));
        setSuggestions(offlineMatches);
        setIsOfflineList(true);
        setShowSuggestions(offlineMatches.length > 0);
        if (offlineMatches.length === 0) {
          setSearchError("Couldn't search foods right now. Try again in a moment, or add it as a custom food.");
        } else {
          setSearchError(null);
        }
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [mealTitle, isOpen]);

  const getGramsForUnit = (qtyVal, activeUnit, food, customGpu) => {
    const q = parseFloat(qtyVal);
    if (Number.isNaN(q) || q <= 0) return null;
    if (activeUnit === 'grms') return q * 1;
    if (activeUnit === 'oz') return q * 28.35;

    if (food?.serving_g && food.serving_g > 0) {
      return q * food.serving_g;
    }
    const parsedGpu = parseFloat(customGpu);
    if (!Number.isNaN(parsedGpu) && parsedGpu > 0) {
      return q * parsedGpu;
    }
    return null;
  };

  const applyFoodCalculation = (food, qtyVal, activeUnit, customGpu) => {
    if (!food) return;

    if (food.isOfflineFallback) {
      const estimated = estimateFoodMacros(food.name, qtyVal, activeUnit);
      if (estimated) {
        setCalories(String(estimated.calories));
        setProteinG(String(estimated.protein_g));
        setCarbsG(String(estimated.carbs_g));
        setFatG(String(estimated.fat_g));
        setAutoFilledInfo({ foodName: food.name, quantity: qtyVal, unit: activeUnit });
      }
      return;
    }

    const grams = getGramsForUnit(qtyVal, activeUnit, food, customGpu);
    if (grams === null) {
      setAutoFilledInfo(null);
      return;
    }

    const factor = grams / 100.0;
    setCalories(String(Math.round(food.kcal_100g * factor * 10) / 10));
    setProteinG(String(Math.round(food.protein_100g * factor * 10) / 10));
    setCarbsG(String(Math.round(food.carbs_100g * factor * 10) / 10));
    setFatG(String(Math.round(food.fat_100g * factor * 10) / 10));
    setAutoFilledInfo({ foodName: food.name, quantity: qtyVal, unit: activeUnit });
  };

  const tryOfflineEstimate = (title, qty, chosenUnit) => {
    if (!title || title.trim().length < 2) {
      setAutoFilledInfo(null);
      return;
    }
    const estimated = estimateFoodMacros(title, qty, chosenUnit);
    if (estimated) {
      setCalories(String(estimated.calories));
      setProteinG(String(estimated.protein_g));
      setCarbsG(String(estimated.carbs_g));
      setFatG(String(estimated.fat_g));
      setAutoFilledInfo({
        foodName: estimated.foodName,
        quantity: estimated.quantity,
        unit: estimated.activeUnit,
      });
    } else {
      setAutoFilledInfo(null);
    }
  };

  const handleTitleChange = (val) => {
    setMealTitle(val);
    setSelectedFood(null);
    setSearchError(null);
    if (!selectedFood) {
      tryOfflineEstimate(val, quantity, unit);
    }
  };

  const handleSelectSuggestion = (food) => {
    suppressSearchRef.current = true;
    setMealTitle(food.name);
    setSelectedFood(food);
    setShowSuggestions(false);
    setSearchError(null);

    if (food.isOfflineFallback) {
      const targetUnit = food.defaultUnit || unit;
      const defaultQty = targetUnit === 'grms' ? '100' : '1';
      setQuantity(defaultQty);
      setUnit(targetUnit);
      applyFoodCalculation(food, defaultQty, targetUnit, '');
      return;
    }

    const targetUnit = food.serving_g ? 'pcs' : 'grms';
    const defaultQty = targetUnit === 'grms' ? '100' : '1';
    const cachedGpu = sessionGramsPerUnit[targetUnit] ? String(sessionGramsPerUnit[targetUnit]) : '';
    setQuantity(defaultQty);
    setUnit(targetUnit);
    setGramsPerUnitInput(cachedGpu);
    applyFoodCalculation(food, defaultQty, targetUnit, cachedGpu);
  };

  const handleQuantityChange = (newQty) => {
    setQuantity(newQty);
    if (selectedFood) {
      applyFoodCalculation(selectedFood, newQty, unit, gramsPerUnitInput);
    } else {
      tryOfflineEstimate(mealTitle, newQty, unit);
    }
  };

  const handleUnitChange = (newUnit) => {
    setUnit(newUnit);
    const cachedGpu = sessionGramsPerUnit[newUnit] ? String(sessionGramsPerUnit[newUnit]) : '';
    setGramsPerUnitInput(cachedGpu);
    if (selectedFood) {
      applyFoodCalculation(selectedFood, quantity, newUnit, cachedGpu);
    } else {
      tryOfflineEstimate(mealTitle, quantity, newUnit);
    }
  };

  const handleGramsPerUnitChange = (val) => {
    setGramsPerUnitInput(val);
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed) && parsed > 0) {
      sessionGramsPerUnit[unit] = parsed;
    }
    if (selectedFood) {
      applyFoodCalculation(selectedFood, quantity, unit, val);
    }
  };

  const handleCreateCustomFood = async () => {
    setCustomError(null);
    const p = parseFloat(customProtein) || 0;
    const c = parseFloat(customCarbs) || 0;
    const f = parseFloat(customFat) || 0;
    const k = parseFloat(customKcal);

    if (!customName.trim()) {
      setCustomError('Food name is required.');
      return;
    }
    if (Number.isNaN(k) || k < 0 || k > 1000) {
      setCustomError('Calories per 100g must be between 0 and 1000.');
      return;
    }
    if (p + c + f > 100) {
      setCustomError('Protein + carbs + fat cannot exceed 100g per 100g.');
      return;
    }

    setCustomSaving(true);
    try {
      const created = await api.createCustomFood({
        name: customName.trim(),
        brand: customBrand.trim() || null,
        kcal_100g: k,
        protein_100g: p,
        carbs_100g: c,
        fat_100g: f,
        serving_g: customServingG ? parseFloat(customServingG) : null,
      });
      setShowCustomForm(false);
      setCustomName('');
      setCustomBrand('');
      setCustomKcal('');
      setCustomProtein('');
      setCustomCarbs('');
      setCustomFat('');
      setCustomServingG('');
      handleSelectSuggestion(created);
    } catch (err) {
      setCustomError(err.message || 'Failed to save custom food.');
    } finally {
      setCustomSaving(false);
    }
  };

  if (!isOpen) return null;

  const needsGramsPerUnit =
    selectedFood &&
    !selectedFood.isOfflineFallback &&
    unit !== 'grms' &&
    unit !== 'oz' &&
    !(selectedFood.serving_g && selectedFood.serving_g > 0);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!mealTitle.trim() && !calories && !proteinG && !carbsG && !fatG) {
      setError('Please provide at least a meal title or calories/macros.');
      return;
    }

    const titleWithQty = autoFilledInfo
      ? `${mealTitle.trim()} (${quantity} ${unit})`
      : mealTitle.trim() || 'Meal';

    onSave({
      meal_title: titleWithQty,
      calories: calories !== '' ? parseFloat(calories) : null,
      protein_g: proteinG !== '' ? parseFloat(proteinG) : null,
      carbs_g: carbsG !== '' ? parseFloat(carbsG) : null,
      fat_g: fatG !== '' ? parseFloat(fatG) : null,
      eaten_on: eatenOn,
    });
  };

  // Macro ratio calculation for visual preview
  const numP = parseFloat(proteinG) || 0;
  const numC = parseFloat(carbsG) || 0;
  const numF = parseFloat(fatG) || 0;
  const totalMacroGrams = numP + numC + numF;
  const pctP = totalMacroGrams > 0 ? Math.round((numP / totalMacroGrams) * 100) : 0;
  const pctC = totalMacroGrams > 0 ? Math.round((numC / totalMacroGrams) * 100) : 0;
  const pctF = totalMacroGrams > 0 ? Math.round((numF / totalMacroGrams) * 100) : 0;

  const modalContent = (
    <div
      data-testid="nutrition-modal-backdrop"
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-[#263D32]/50 dark:bg-black/70 backdrop-blur-md p-3 sm:p-4"
    >
      <div className="my-auto w-full max-w-lg rounded-2xl border border-sage-border bg-white dark:bg-[#16221D] p-4 sm:p-6 shadow-2xl text-sage-forest animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3.5 sm:pb-4 border-b border-sage-border">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage-mint text-sage-action border border-sage-sage/30 shadow-sm">
              <Utensils className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-sage-forest leading-tight">
                {entry ? 'Edit Nutrition Entry' : 'Smart Nutrition & Macro Logger'}
              </h3>
              <p className="text-[11px] text-sage-muted">
                Auto-calculates calories & macros from quantity and metrics
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-2 text-sage-muted hover:text-sage-forest hover:bg-sage-surface transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 sm:space-y-4">
          {/* Meal Description with Autocomplete */}
          <div className="relative" ref={suggestionsRef}>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-sage-forest">Meal Description</label>
              <div className="flex items-center gap-2">
                {isSearching && (
                  <span className="flex items-center gap-1 text-[11px] text-sage-muted">
                    <Loader2 className="h-3 w-3 animate-spin" /> Searching...
                  </span>
                )}
                {isOfflineList && (
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                    <WifiOff className="h-3 w-3" /> Offline list
                  </span>
                )}
                {autoFilledInfo && (
                  <span className="flex items-center gap-1 text-[11px] font-bold text-sage-action">
                    <Sparkles className="h-3 w-3" /> Auto-calculated
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowCustomForm((prev) => !prev)}
                  className="flex items-center gap-1 text-[11px] font-bold text-sage-action hover:text-sage-forest bg-sage-mint/60 px-2 py-0.5 rounded-md border border-sage-sage/30 transition-colors"
                >
                  <Plus className="h-3 w-3" /> Add custom food
                </button>
              </div>
            </div>
            <input
              type="text"
              value={mealTitle}
              onChange={(e) => handleTitleChange(e.target.value)}
              onFocus={() => mealTitle.trim().length >= 2 && setShowSuggestions(suggestions.length > 0)}
              placeholder="e.g. Boiled egg, Chicken, Rice"
              className="w-full rounded-xl border border-sage-border bg-white dark:bg-[#0F1714] px-3.5 py-2.5 text-sm text-sage-forest focus:border-sage-action focus:outline-none focus:ring-1 focus:ring-sage-action placeholder-sage-muted/60 shadow-sm transition-colors"
              autoFocus
            />

            {/* Autocomplete Dropdown */}
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 z-20 rounded-xl border border-sage-border bg-white shadow-float overflow-hidden py-1 max-h-64 overflow-y-auto">
                {suggestions.map((food, idx) => (
                  <button
                    key={`${food.source || 'offline'}-${food.source_id || food.id || idx}`}
                    type="button"
                    onClick={() => handleSelectSuggestion(food)}
                    className="flex items-center justify-between w-full px-3.5 py-2 text-xs text-left text-sage-forest hover:bg-sage-surface transition-colors gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold truncate">{food.name}</div>
                      {food.brand && (
                        <div className="text-[10px] text-sage-muted truncate">{food.brand}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {food.kcal_100g !== undefined && (
                        <span className="text-[11px] font-bold text-sage-forest">
                          {food.kcal_100g} kcal/100g
                        </span>
                      )}
                      <span className="text-[10px] text-sage-muted uppercase tracking-wider bg-sage-surface px-2 py-0.5 rounded-md border border-sage-border/60">
                        {food.isOfflineFallback ? food.category : SOURCE_LABELS[food.source] || food.source}
                      </span>
                    </div>
                  </button>
                ))}
                <div className="px-3.5 py-1.5 border-t border-sage-border/60 bg-sage-surface/40 text-[10px] text-sage-muted">
                  Data from USDA FoodData Central and Open Food Facts. Open Food Facts is community-edited, so check the package label.
                </div>
              </div>
            )}

            {searchError && (
              <div className="mt-1.5 text-[11px] text-rose-700 font-medium bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                {searchError}
              </div>
            )}
          </div>

          {/* Add Custom Food Subform */}
          {showCustomForm && (
            <div className="rounded-xl border border-sage-sage/40 bg-sage-surface/50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-sage-forest">New Custom Food (per 100g)</span>
                <button
                  type="button"
                  onClick={() => setShowCustomForm(false)}
                  className="text-[11px] text-sage-muted hover:text-sage-forest"
                >
                  Close
                </button>
              </div>
              {customError && (
                <div className="text-[11px] text-rose-700 font-medium bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                  {customError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Food name *"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="rounded-lg border border-sage-border bg-white px-2.5 py-1.5 text-xs text-sage-forest"
                />
                <input
                  type="text"
                  placeholder="Brand (optional)"
                  value={customBrand}
                  onChange={(e) => setCustomBrand(e.target.value)}
                  className="rounded-lg border border-sage-border bg-white px-2.5 py-1.5 text-xs text-sage-forest"
                />
              </div>
              <div className="grid grid-cols-5 gap-2">
                <input
                  type="number"
                  placeholder="Kcal *"
                  min="0"
                  max="1000"
                  step="any"
                  value={customKcal}
                  onChange={(e) => setCustomKcal(e.target.value)}
                  className="rounded-lg border border-sage-border bg-white px-2 py-1.5 text-xs text-sage-forest"
                />
                <input
                  type="number"
                  placeholder="Prot (g)"
                  min="0"
                  max="100"
                  step="any"
                  value={customProtein}
                  onChange={(e) => setCustomProtein(e.target.value)}
                  className="rounded-lg border border-sage-border bg-white px-2 py-1.5 text-xs text-sage-forest"
                />
                <input
                  type="number"
                  placeholder="Carbs (g)"
                  min="0"
                  max="100"
                  step="any"
                  value={customCarbs}
                  onChange={(e) => setCustomCarbs(e.target.value)}
                  className="rounded-lg border border-sage-border bg-white px-2 py-1.5 text-xs text-sage-forest"
                />
                <input
                  type="number"
                  placeholder="Fat (g)"
                  min="0"
                  max="100"
                  step="any"
                  value={customFat}
                  onChange={(e) => setCustomFat(e.target.value)}
                  className="rounded-lg border border-sage-border bg-white px-2 py-1.5 text-xs text-sage-forest"
                />
                <input
                  type="number"
                  placeholder="Serv (g)"
                  min="0.1"
                  max="5000"
                  step="any"
                  value={customServingG}
                  onChange={(e) => setCustomServingG(e.target.value)}
                  className="rounded-lg border border-sage-border bg-white px-2 py-1.5 text-xs text-sage-forest"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={customSaving}
                  onClick={handleCreateCustomFood}
                  className="rounded-lg bg-sage-action hover:bg-sage-forest px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  {customSaving ? 'Saving...' : 'Save & Select'}
                </button>
              </div>
            </div>
          )}

          {/* Quick preset chips */}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {['Boiled egg', 'Chicken breast', 'White rice', 'Whey protein', 'Oats', 'Banana'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setSelectedFood(null);
                  setMealTitle(preset);
                  const matched = POPULAR_FOODS.find((f) => f.aliases.includes(preset.toLowerCase()));
                  const targetUnit = matched?.defaultUnit || 'pcs';
                  const defaultQty = targetUnit === 'grms' ? '100' : '1';
                  setQuantity(defaultQty);
                  setUnit(targetUnit);
                  tryOfflineEstimate(preset, defaultQty, targetUnit);
                }}
                className="text-[11px] font-semibold text-sage-forest bg-sage-surface hover:bg-sage-mint hover:text-sage-action border border-sage-border px-2.5 py-1 rounded-lg transition-all shadow-sm"
              >
                + {preset}
              </button>
            ))}
          </div>

          {/* Quantity and Serving Unit Selector */}
          <div className="rounded-xl border border-sage-border bg-sage-surface/60 p-3 space-y-2.5">
            <span className="text-[10px] font-bold text-sage-forest uppercase tracking-wider block">
              Serving Metric & Quantity
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-sage-muted mb-1">Quantity</label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={quantity}
                  onChange={(e) => handleQuantityChange(e.target.value)}
                  placeholder="e.g. 2"
                  className="w-full rounded-xl border border-sage-border bg-white px-3 py-2 text-sm text-sage-forest font-semibold focus:border-sage-action focus:outline-none shadow-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-sage-muted mb-1">Metric Unit</label>
                <select
                  value={unit}
                  onChange={(e) => handleUnitChange(e.target.value)}
                  className="w-full rounded-xl border border-sage-border bg-white dark:bg-[#0F1714] px-3 py-2 text-sm text-sage-forest font-semibold focus:border-sage-action focus:outline-none cursor-pointer shadow-sm whitespace-nowrap"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u === 'pcs' ? 'pieces' : u === 'grms' ? 'grams' : u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {needsGramsPerUnit && (
              <div>
                <label className="block text-[11px] font-semibold text-sage-forest mb-1">
                  grams per {unit}
                </label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={gramsPerUnitInput}
                  onChange={(e) => handleGramsPerUnitChange(e.target.value)}
                  placeholder={`Enter grams per ${unit} (e.g. 50)`}
                  className="w-full rounded-xl border border-sage-border bg-white px-3 py-1.5 text-xs text-sage-forest font-semibold focus:border-sage-action focus:outline-none shadow-sm"
                />
              </div>
            )}
          </div>

          {/* Calories and Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-sage-forest mb-1">Calories (kcal)</label>
              <input
                type="number"
                min="0"
                step="0.1"
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                placeholder="e.g. 156"
                className="w-full rounded-xl border border-sage-border bg-white px-3 py-2 text-sm font-bold text-sage-forest focus:border-sage-action focus:outline-none shadow-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-sage-forest mb-1">Date</label>
              <input
                type="date"
                value={eatenOn}
                onChange={(e) => setEatenOn(e.target.value)}
                className="w-full rounded-xl border border-sage-border bg-white px-3 py-2 text-sm text-sage-forest focus:border-sage-action focus:outline-none shadow-sm"
                required
              />
            </div>
          </div>

          {/* Macro Trio Grid — stacked single-line rows on phones, 3-column grid on >=640px */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-xl border border-sage-sage/40 bg-sage-mint/40 p-2.5 shadow-sm flex sm:block items-center justify-between gap-3">
              <div className="flex items-center gap-2 sm:justify-between text-xs font-bold sm:mb-1">
                <span className="text-sage-action">Protein</span>
                <span className="text-[10px] text-sage-muted whitespace-nowrap">4 kcal/g</span>
              </div>
              <div className="flex items-baseline gap-1 w-24 sm:w-full">
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={proteinG}
                  onChange={(e) => setProteinG(e.target.value)}
                  placeholder="0"
                  className="w-full bg-transparent text-right sm:text-left text-sm font-black text-sage-forest focus:outline-none"
                />
                <span className="text-xs text-sage-muted font-bold">g</span>
              </div>
            </div>

            <div className="rounded-xl border border-sage-border bg-sage-surface p-2.5 shadow-sm flex sm:block items-center justify-between gap-3">
              <div className="flex items-center gap-2 sm:justify-between text-xs font-bold sm:mb-1">
                <span className="text-sage-forest">Carbs</span>
                <span className="text-[10px] text-sage-muted whitespace-nowrap">4 kcal/g</span>
              </div>
              <div className="flex items-baseline gap-1 w-24 sm:w-full">
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={carbsG}
                  onChange={(e) => setCarbsG(e.target.value)}
                  placeholder="0"
                  className="w-full bg-transparent text-right sm:text-left text-sm font-black text-sage-forest focus:outline-none"
                />
                <span className="text-xs text-sage-muted font-bold">g</span>
              </div>
            </div>

            <div className="rounded-xl border border-sage-border bg-sage-surface p-2.5 shadow-sm flex sm:block items-center justify-between gap-3">
              <div className="flex items-center gap-2 sm:justify-between text-xs font-bold sm:mb-1">
                <span className="text-sage-muted">Fat</span>
                <span className="text-[10px] text-sage-muted whitespace-nowrap">9 kcal/g</span>
              </div>
              <div className="flex items-baseline gap-1 w-24 sm:w-full">
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={fatG}
                  onChange={(e) => setFatG(e.target.value)}
                  placeholder="0"
                  className="w-full bg-transparent text-right sm:text-left text-sm font-black text-sage-forest focus:outline-none"
                />
                <span className="text-xs text-sage-muted font-bold">g</span>
              </div>
            </div>
          </div>

          {/* Macro Ratio Visual Bar */}
          {totalMacroGrams > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] font-semibold text-sage-muted">
                <span>Macro Ratio:</span>
                <span>
                  <strong className="text-sage-action">{pctP}% P</strong> •{' '}
                  <strong className="text-sage-forest">{pctC}% C</strong> •{' '}
                  <strong className="text-sage-muted">{pctF}% F</strong>
                </span>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-sage-surface border border-sage-border/60">
                <div style={{ width: `${pctP}%` }} className="bg-sage-action" title={`Protein: ${pctP}%`} />
                <div style={{ width: `${pctC}%` }} className="bg-sage-forest" title={`Carbs: ${pctC}%`} />
                <div style={{ width: `${pctF}%` }} className="bg-sage-sage" title={`Fat: ${pctF}%`} />
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-sage-border">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-xs font-semibold text-sage-muted hover:text-sage-forest hover:bg-sage-surface transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 rounded-xl bg-sage-action hover:bg-sage-forest px-5 py-2.5 text-xs font-bold text-white shadow-card active:scale-95 transition-all"
            >
              <Check className="h-4 w-4" />
              <span>{entry ? 'Update Entry' : 'Log Nutrition'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
