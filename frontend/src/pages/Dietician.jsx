import { useState, useEffect } from 'react';
import { apiUrl } from '../api';
import './Dietician.css';

const MEAL_ICONS = {
  'Early Morning': '🌅',
  'Breakfast': '🍳',
  'Mid-Morning Snack': '🍎',
  'Lunch': '🍱',
  'Evening Snack': '🫖',
  'Dinner': '🍽️',
  'Bedtime': '🌙',
};

function fmt12(time24) {
  if (!time24) return '—';
  const [h, m] = time24.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export default function Dietician({ onBack }) {
  const [patientName, setPatientName] = useState('');
  const [dieticianNotes, setDieticianNotes] = useState('');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  const [error, setError] = useState('');
  const [meals, setMeals] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch(apiUrl('/api/diet-plan'))
      .then(r => r.json())
      .then(data => {
        if (data.meals?.length) {
          setMeals(data.meals);
          setPatientName(data.patientName || '');
          setDieticianNotes(data.dieticianNotes || '');
        }
      })
      .catch(() => {});
  }, []);

  const handleUpload = async () => {
    if (!file) { setError('Please select a PDF file.'); return; }
    if (!patientName.trim()) { setError('Please enter the patient name.'); return; }
    setError('');
    setUploading(true);
    setUploadResult(null);

    const form = new FormData();
    form.append('pdf', file);
    form.append('patientName', patientName.trim());
    form.append('dieticianNotes', dieticianNotes.trim());

    try {
      const res = await fetch(apiUrl('/api/upload-pdf'), { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setUploadResult(data.dietPlan);
      setMeals(data.dietPlan.meals);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const updateMeal = (i, field, value) => {
    setMeals(prev => prev.map((m, idx) => idx === i ? { ...m, [field]: value } : m));
    setSaved(false);
  };

  const addMeal = () => {
    setMeals(prev => [...prev, { name: 'New Meal', time: '12:00', foods: [], enabled: true }]);
    setSaved(false);
  };

  const removeMeal = (i) => {
    setMeals(prev => prev.filter((_, idx) => idx !== i));
    setSaved(false);
  };

  const addFood = (mealIdx) => {
    setMeals(prev => prev.map((m, i) =>
      i === mealIdx ? { ...m, foods: [...m.foods, ''] } : m
    ));
    setSaved(false);
  };

  const updateFood = (mealIdx, foodIdx, val) => {
    setMeals(prev => prev.map((m, i) =>
      i === mealIdx
        ? { ...m, foods: m.foods.map((f, fi) => fi === foodIdx ? val : f) }
        : m
    ));
    setSaved(false);
  };

  const removeFood = (mealIdx, foodIdx) => {
    setMeals(prev => prev.map((m, i) =>
      i === mealIdx ? { ...m, foods: m.foods.filter((_, fi) => fi !== foodIdx) } : m
    ));
    setSaved(false);
  };

  const savePlan = async () => {
    setSaving(true);
    try {
      await fetch(apiUrl('/api/diet-plan'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meals, patientName, dieticianNotes }),
      });
      setSaved(true);
    } catch (err) {
      setError('Save failed: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dietician">
      <div className="dietician-header">
        <h2>Dietician Panel</h2>
        <p>Upload the patient's PDF diet plan. Meals and times are extracted automatically.</p>
      </div>

      {/* Upload Section */}
      <div className="card upload-card">
        <h3 className="section-title">Upload Diet Plan PDF</h3>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Patient Name</label>
            <input
              className="form-input"
              value={patientName}
              onChange={e => setPatientName(e.target.value)}
              placeholder="e.g. Mrs. Sharma"
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Select PDF</label>
          <div className="file-drop" onClick={() => document.getElementById('pdf-input').click()}>
            {file ? (
              <div className="file-chosen">
                <span style={{ fontSize: '1.5rem' }}>📄</span>
                <span>{file.name}</span>
                <button className="remove-file" onClick={e => { e.stopPropagation(); setFile(null); }}>✕</button>
              </div>
            ) : (
              <div className="file-placeholder">
                <span style={{ fontSize: '2rem' }}>📁</span>
                <p>Click to select a PDF diet plan</p>
                <p style={{ fontSize: '0.8rem', color: '#94a3b8' }}>PDF files only</p>
              </div>
            )}
            <input
              id="pdf-input"
              type="file"
              accept="application/pdf"
              style={{ display: 'none' }}
              onChange={e => { setFile(e.target.files[0]); setError(''); }}
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Dietician Notes (Optional)</label>
          <textarea
            className="form-input"
            value={dieticianNotes}
            onChange={e => setDieticianNotes(e.target.value)}
            placeholder="Special instructions, fluid restrictions, foods to avoid…"
            rows={3}
            style={{ resize: 'vertical' }}
          />
        </div>

        {error && <div className="error-msg">⚠️ {error}</div>}

        <button className="btn-primary" onClick={handleUpload} disabled={uploading}>
          {uploading ? 'Uploading & Parsing PDF…' : 'Upload & Extract Meals'}
        </button>

        {uploadResult && (
          <div className="success-msg">
            ✅ PDF uploaded! Found <strong>{uploadResult.meals.length}</strong> meal{uploadResult.meals.length !== 1 ? 's' : ''} in the plan.
            Edit times/foods below if needed, then click <strong>Save Plan</strong>.
          </div>
        )}
      </div>

      {/* Meals Editor */}
      {meals.length > 0 && (
        <div className="card meals-editor">
          <div className="meals-editor-header">
            <h3 className="section-title" style={{ margin: 0 }}>
              Edit Meals & Times
            </h3>
            <button className="btn-ghost" onClick={addMeal}>+ Add Meal</button>
          </div>

          <div className="meal-editor-list">
            {meals.map((meal, i) => (
              <div key={i} className="meal-editor-item">
                <div className="meal-editor-top">
                  <div className="meal-editor-icon">
                    {MEAL_ICONS[meal.name] || '🍽️'}
                  </div>
                  <div className="meal-editor-fields">
                    <div className="inline-row">
                      <div className="form-group" style={{ flex: 2, margin: 0 }}>
                        <label className="form-label">Meal Name</label>
                        <input
                          className="form-input"
                          value={meal.name}
                          onChange={e => updateMeal(i, 'name', e.target.value)}
                        />
                      </div>
                      <div className="form-group" style={{ flex: 1, margin: 0 }}>
                        <label className="form-label">Time</label>
                        <input
                          className="form-input"
                          type="time"
                          value={meal.time || ''}
                          onChange={e => updateMeal(i, 'time', e.target.value)}
                        />
                      </div>
                      <div className="form-group" style={{ margin: 0, alignSelf: 'flex-end' }}>
                        <label className="form-label">Alarm</label>
                        <button
                          className={`toggle-sm ${meal.enabled ? 'on' : 'off'}`}
                          onClick={() => updateMeal(i, 'enabled', !meal.enabled)}
                        >
                          {meal.enabled ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    </div>
                    <div className="time-display">
                      🕐 Alarm set for: <strong>{fmt12(meal.time)}</strong>
                    </div>
                  </div>
                  <button className="remove-meal-btn" onClick={() => removeMeal(i)} title="Remove meal">✕</button>
                </div>

                <div className="foods-editor">
                  <div className="foods-header">
                    <span className="form-label">Foods</span>
                    <button className="add-food-btn" onClick={() => addFood(i)}>+ Add Food</button>
                  </div>
                  {meal.foods.length === 0 && (
                    <p style={{ fontSize: '0.85rem', color: '#94a3b8', fontStyle: 'italic' }}>No foods listed. Click "+ Add Food" to add items.</p>
                  )}
                  {meal.foods.map((food, fi) => (
                    <div key={fi} className="food-row">
                      <input
                        className="form-input food-input"
                        value={food}
                        onChange={e => updateFood(i, fi, e.target.value)}
                        placeholder="e.g. 2 egg whites"
                      />
                      <button className="remove-food-btn" onClick={() => removeFood(i, fi)}>✕</button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="save-bar">
            {saved && <span className="saved-text">✅ Saved successfully!</span>}
            <button className="btn-primary" onClick={savePlan} disabled={saving}>
              {saving ? 'Saving…' : 'Save Plan'}
            </button>
          </div>
        </div>
      )}

      {/* Tips */}
      <div className="card tips-card">
        <h3 className="section-title">Kidney Disease Diet Tips</h3>
        <div className="tips-grid">
          {[
            { icon: '🧂', label: 'Low Sodium', tip: 'Limit to 1500–2000 mg/day. Avoid processed foods.' },
            { icon: '🍌', label: 'Low Potassium', tip: 'Avoid bananas, oranges, potatoes. Choose apples, cabbage.' },
            { icon: '🥩', label: 'Protein Control', tip: 'Moderate protein intake as advised by nephrologist.' },
            { icon: '💧', label: 'Fluid Restriction', tip: 'Follow prescribed fluid limits carefully.' },
            { icon: '🧀', label: 'Low Phosphorus', tip: 'Avoid dairy, nuts, dark colas. Choose white bread, rice.' },
            { icon: '⏰', label: 'Meal Timing', tip: 'Consistent meal times help manage blood sugar and medications.' },
          ].map((t, i) => (
            <div key={i} className="tip-item">
              <span className="tip-icon">{t.icon}</span>
              <div>
                <div className="tip-label">{t.label}</div>
                <div className="tip-text">{t.tip}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
