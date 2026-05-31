require('dotenv').config();
const express = require('express');
const multer = require('multer');
const pdfParse = require('pdf-parse');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Supabase client ────────────────────────────────────────────────────────
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);
const BUCKET = 'diet-plan';

// ─── CORS ────────────────────────────────────────────────────────────────────
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(s => s.trim())
  : ['http://localhost:3000', 'http://localhost:5173'];

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.some(o => origin.startsWith(o))) cb(null, true);
    else cb(new Error('Not allowed by CORS'));
  },
}));
app.use(express.json());

// ─── Multer (memory storage — no local disk needed) ──────────────────────────
const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') cb(null, true);
    else cb(new Error('Only PDF files are allowed'));
  },
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

// ─── Meal extraction ─────────────────────────────────────────────────────────
const MEAL_DEFAULTS = {
  'Early Morning':     '06:00',
  'Breakfast':         '08:00',
  'Mid-Morning Snack': '10:30',
  'Lunch':             '13:00',
  'Evening Snack':     '16:00',
  'Dinner':            '19:00',
  'Bedtime':           '21:00',
};

function parseTime(str) {
  const m = str.match(/(\d{1,2}):?(\d{2})?\s*(am|pm)/i);
  if (!m) return null;
  let h = parseInt(m[1]);
  const min = m[2] ? parseInt(m[2]) : 0;
  const period = m[3].toUpperCase();
  if (period === 'PM' && h !== 12) h += 12;
  if (period === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function extractMeals(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 1);
  const meals = [];
  const seen = new Set();

  const MEAL_KEYWORDS = [
    { key: 'early morning', name: 'Early Morning' },
    { key: 'early breakfast', name: 'Early Morning' },
    { key: 'breakfast', name: 'Breakfast' },
    { key: 'mid morning', name: 'Mid-Morning Snack' },
    { key: 'mid-morning', name: 'Mid-Morning Snack' },
    { key: 'morning snack', name: 'Mid-Morning Snack' },
    { key: 'lunch', name: 'Lunch' },
    { key: 'midday', name: 'Lunch' },
    { key: 'afternoon snack', name: 'Evening Snack' },
    { key: 'evening snack', name: 'Evening Snack' },
    { key: 'evening', name: 'Evening Snack' },
    { key: 'dinner', name: 'Dinner' },
    { key: 'supper', name: 'Dinner' },
    { key: 'bedtime', name: 'Bedtime' },
    { key: 'night', name: 'Bedtime' },
  ];

  const STOP_KEYWORDS = ['avoid', 'restriction', 'note', 'important', 'fluid', 'remember', 'instruction'];

  for (let i = 0; i < lines.length; i++) {
    const lower = lines[i].toLowerCase();
    if (STOP_KEYWORDS.some(k => lower.startsWith(k) || lower.includes('to avoid') || lower.includes('not allowed'))) continue;

    const matched = MEAL_KEYWORDS.find(mk => lower.includes(mk.key));
    if (!matched || seen.has(matched.name)) continue;
    seen.add(matched.name);

    const searchText = lines.slice(i, Math.min(lines.length, i + 3)).join(' ');
    const time = parseTime(searchText) || MEAL_DEFAULTS[matched.name] || null;

    const foods = [];
    for (let j = i + 1; j < Math.min(i + 12, lines.length); j++) {
      const fl = lines[j];
      const flLower = fl.toLowerCase();
      if (MEAL_KEYWORDS.some(mk => flLower.includes(mk.key))) break;
      if (STOP_KEYWORDS.some(k => flLower.includes(k))) break;
      const clean = fl.replace(/^[-•*\d+\.]\s*/, '').trim();
      if (clean.length > 2 && !clean.match(/^\d{1,2}:\d{2}/)) foods.push(clean);
    }

    meals.push({ name: matched.name, time, foods, enabled: true });
  }

  return meals.sort((a, b) => {
    if (!a.time) return 1;
    if (!b.time) return -1;
    return a.time.localeCompare(b.time);
  });
}

// ─── Supabase helpers ────────────────────────────────────────────────────────
async function saveDietPlan(plan) {
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload('diet-plan.json', Buffer.from(JSON.stringify(plan, null, 2)), {
      contentType: 'application/json',
      upsert: true,
    });
  if (error) throw new Error('Failed to save plan: ' + error.message);
}

async function loadDietPlan() {
  const { data, error } = await supabase.storage.from(BUCKET).download('diet-plan.json');
  if (error) return { meals: [], updatedAt: null, patientName: '' };
  return JSON.parse(await data.text());
}

async function savePDF(buffer) {
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload('diet-plan.pdf', buffer, { contentType: 'application/pdf', upsert: true });
  if (error) throw new Error('Failed to upload PDF: ' + error.message);
}

function getPDFPublicUrl() {
  const { data } = supabase.storage.from(BUCKET).getPublicUrl('diet-plan.pdf');
  return data.publicUrl;
}

// ─── Routes ──────────────────────────────────────────────────────────────────
app.post('/api/upload-pdf', upload.single('pdf'), async (req, res) => {
  try {
    const buffer = req.file.buffer;
    const parsed = await pdfParse(buffer);
    const meals = extractMeals(parsed.text);

    await savePDF(buffer);

    const dietPlan = {
      updatedAt: new Date().toISOString(),
      patientName: req.body.patientName || 'Patient',
      dieticianNotes: req.body.dieticianNotes || '',
      rawText: parsed.text,
      meals,
    };

    await saveDietPlan(dietPlan);
    res.json({ success: true, dietPlan });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/diet-plan', async (req, res) => {
  try {
    res.json(await loadDietPlan());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/diet-plan', async (req, res) => {
  try {
    const existing = await loadDietPlan();
    const updated = { ...existing, ...req.body, updatedAt: new Date().toISOString() };
    await saveDietPlan(updated);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Redirect to Supabase public URL instead of serving locally
app.get('/api/pdf', (req, res) => {
  res.redirect(getPDFPublicUrl());
});

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.listen(PORT, () => console.log(`✅  Backend running → http://localhost:${PORT}`));
