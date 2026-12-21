/** Canonical metrics so "Hb", "Haemoglobin" and "Hemoglobin" all land on one trend line. */
export const METRICS: Record<string, { label: string; unit: string }> = {
  hemoglobin: { label: "Hemoglobin", unit: "g/dL" },
  platelets: { label: "Platelet count", unit: "10^3/µL" },
  wbc: { label: "WBC (white cells)", unit: "10^3/µL" },
  rbc: { label: "RBC (red cells)", unit: "10^6/µL" },
  hematocrit: { label: "Hematocrit", unit: "%" },
  glucose_fasting: { label: "Blood sugar (fasting)", unit: "mg/dL" },
  glucose_pp: { label: "Blood sugar (after meal)", unit: "mg/dL" },
  glucose_random: { label: "Blood sugar (random)", unit: "mg/dL" },
  hba1c: { label: "HbA1c", unit: "%" },
  total_cholesterol: { label: "Total cholesterol", unit: "mg/dL" },
  ldl: { label: "LDL cholesterol", unit: "mg/dL" },
  hdl: { label: "HDL cholesterol", unit: "mg/dL" },
  triglycerides: { label: "Triglycerides", unit: "mg/dL" },
  creatinine: { label: "Creatinine", unit: "mg/dL" },
  urea: { label: "Urea", unit: "mg/dL" },
  tsh: { label: "TSH", unit: "µIU/mL" },
  vitamin_d: { label: "Vitamin D", unit: "ng/mL" },
  vitamin_b12: { label: "Vitamin B12", unit: "pg/mL" },
  bp_systolic: { label: "Blood pressure (systolic)", unit: "mmHg" },
  bp_diastolic: { label: "Blood pressure (diastolic)", unit: "mmHg" },
  pulse: { label: "Pulse", unit: "bpm" },
  weight_kg: { label: "Weight", unit: "kg" },
  height_cm: { label: "Height", unit: "cm" },
};

export const METRIC_KEYS = Object.keys(METRICS);
