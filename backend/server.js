console.log("Server starting...");

// ---------------- Imports ----------------
const express = require('express');
const bodyParser = require('body-parser');
const { WebhookClient } = require('dialogflow-fulfillment');
const { SessionsClient } = require('@google-cloud/dialogflow');
const twilio = require('twilio');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const crypto = require('crypto');

// Google Cloud Speech-to-Text and Text-to-Speech
const speech = require('@google-cloud/speech');
const textToSpeech = require('@google-cloud/text-to-speech');

const vaccinesData = require('./data/vaccines.json');
const diseasesData = require('./data/diseases.json');
const preventionData = require('./data/preventive_healthcare.json');

require('dotenv').config();

// ---------------- Config / Keys ----------------
const PORT = process.env.PORT || 3000;
const DRY_RUN = process.env.DRY_RUN === "true";

const TWILIO_SID         = process.env.TWILIO_SID;
const TWILIO_AUTH        = process.env.TWILIO_AUTH;
const TWILIO_SANDBOX_NUMBER = 'whatsapp:+14155238886';
const TWILIO_WHATSAPP_NUMBER = process.env.TWILIO_WHATSAPP_NUMBER;

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const DF_PROJECT_ID = process.env.DF_PROJECT_ID;
const DF_KEYFILE    = process.env.DF_KEYFILE;

const BASE_URL = process.env.BASE_UR;
if (BASE_URL.startsWith('http://')) {
  console.warn("Warning: Twilio requires https. Use https ngrok or domain for BASE_URL.");
}

// ---------------- Google Cloud clients ----------------
const speechClient = new speech.SpeechClient({
  keyFilename: path.join(__dirname, DF_KEYFILE)
});

const ttsClient = new textToSpeech.TextToSpeechClient({
  keyFilename: path.join(__dirname, DF_KEYFILE)
});

// ---------------- Gemini setup ----------------
const { GoogleGenerativeAI } = require("@google/generative-ai");
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
const geminiModel = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

/**
 * Translate text into the target language label (e.g. "Hindi", "Tamil").
 */
async function translateWithGemini(text, targetLangLabel) {
  try {
    const prompt = `Translate the following text into ${targetLangLabel}.
Reply with only the translated text, no explanations.

Text: """${text}"""`;
    const result = await geminiModel.generateContent(prompt);
    return result.response.text().trim();
  } catch (err) {
    console.error("Gemini translation error:", err);
    return text;
  }
}

/**
 * Normalize local slang / colloquial language into clean standard text.
 */
async function normalizeSlang(text, detectedLang) {
  try {
    const prompt = `You are a multilingual medical assistant pre-processor.
The user sent this message in any language or local dialect/slang (could be Hindi, Tamil, Telugu, Odia, Kannada, Marathi, Bengali, or mixed/transliterated):
"""${text}"""
Detected language hint: ${detectedLang}

Your task:
1. Understand the meaning, including any local slang or colloquial health terms.
2. Rewrite it in clear, standard English that a medical chatbot can understand.
3. Preserve intent (e.g. "bukhar" → "fever", "pet dard" → "stomach ache", "motiyabind" → "cataract").
4. Output ONLY the clean English version. No explanations.`;
    const result = await geminiModel.generateContent(prompt);
    return result.response.text().trim();
  } catch (err) {
    console.error("Slang normalization error:", err);
    return text;
  }
}

// ---------------- App Setup ----------------
const app = express();
app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());
app.use(express.static('public'));

const repliesDir = path.join(__dirname, 'public', 'replies');
if (!fs.existsSync(repliesDir)) fs.mkdirSync(repliesDir, { recursive: true });

// ---------------- Twilio client ----------------
const twilioClient = twilio(TWILIO_SID, TWILIO_AUTH);

async function safeTwilioSend({ to, body, mediaUrl }) {
  if (DRY_RUN) {
    console.log(`[DRY_RUN] To: ${to} | Body: ${body}`);
    if (mediaUrl) console.log("Media URLs:", mediaUrl);
    return;
  }
  try {
    console.log(`Attempting to send to ${to} from ${TWILIO_WHATSAPP_NUMBER}`);
    const result = await twilioClient.messages.create({ 
      from: TWILIO_WHATSAPP_NUMBER, 
      to: to, 
      body: body, 
      mediaUrl: mediaUrl 
    });
    console.log(`Message created: SID=${result.sid}, status=${result.status}, to=${result.to}, from=${result.from}`);
    
    // Check delivery status repeatedly
    let attempts = 0;
    const checkStatus = async () => {
      attempts++;
      try {
        const msg = await twilioClient.messages(result.sid).fetch();
        console.log(`[Attempt ${attempts}] Delivery status: ${msg.status}, errorCode=${msg.errorCode}, errorMessage=${msg.errorMessage}`);
        
        if (msg.status === 'queued' && attempts < 10) {
          setTimeout(checkStatus, 3000);
        }
      } catch(e) {
        console.log(`Could not check delivery status: ${e.message}`);
      }
    };
    setTimeout(checkStatus, 3000);
  } catch (err) {
    console.error("Twilio send failed:", err.message || err);
    console.error("Full error:", err);
  }
}

// ---------------- Dialogflow ES Setup ----------------
const sessionClient = new SessionsClient({
  keyFilename: path.join(__dirname, DF_KEYFILE)
});

// ---------------- Data files & helpers ----------------
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);

const patientCasesFile = path.join(dataDir, 'patient_cases.json');
const usersFile        = path.join(dataDir, 'users.json');
const userPrefsFile    = path.join(dataDir, 'userPrefs.json');
const alertedFile      = path.join(dataDir, 'alerted_outbreaks.json');
const symptomMapPath   = path.join(__dirname, 'data', 'symptom_map.json');
const symptomMap       = fs.existsSync(symptomMapPath) ? JSON.parse(fs.readFileSync(symptomMapPath, 'utf-8')) : {};

const loadJSON = (file) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
const saveJSON = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2));

const getDateNDaysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

// Language code mapping for Google Cloud TTS
const langCodeToVoice = {
  en: { languageCode: 'en-US', name: 'en-US-Neural2-J' },
  hi: { languageCode: 'hi-IN', name: 'hi-IN-Neural2-A' },
  ta: { languageCode: 'ta-IN', name: 'ta-IN-Neural2-A' },
  te: { languageCode: 'te-IN', name: 'te-IN-Neural2-A' },
  kn: { languageCode: 'kn-IN', name: 'kn-IN-Neural2-A' },
  ml: { languageCode: 'ml-IN', name: 'ml-IN-Neural2-A' },
  mr: { languageCode: 'mr-IN', name: 'mr-IN-Neural2-A' },
  bn: { languageCode: 'bn-IN', name: 'bn-IN-Neural2-A' },
  or: { languageCode: 'or-IN', name: 'or-IN-Neural2-A' },
  gu: { languageCode: 'gu-IN', name: 'gu-IN-Neural2-A' },
  pa: { languageCode: 'pa-IN', name: 'pa-IN-Neural2-A' },
  ur: { languageCode: 'ur-IN', name: 'ur-IN-Neural2-A' },
};

const langLabelMap = {
  en: 'English', hi: 'Hindi', ta: 'Tamil', te: 'Telugu',
  kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali',
  or: 'Odia', gu: 'Gujarati', pa: 'Punjabi', ur: 'Urdu',
};

const logMessage = (direction, userNumber, message, lang = 'en') => {
  const dirMap = { INCOMING: 'INCOMING', OUTGOING: 'OUTGOING', ALERT: 'OUTBREAK ALERT' };
  console.log(`[${dirMap[direction]}] ${userNumber} (${lang}): ${message}`);
};

// ---------------- Google Cloud Speech-to-Text: Transcribe Audio ----------------
async function transcribeAudioFromUrl(mediaUrl) {
  try {
    // Download audio from Twilio
    const audioResp = await axios.get(mediaUrl, {
      responseType: 'arraybuffer',
      auth: { username: TWILIO_SID, password: TWILIO_AUTH }
    });

    const inputFile  = path.join(__dirname, `voice_in_${Date.now()}.ogg`);
    const outputFile = path.join(__dirname, `voice_in_${Date.now()}.wav`);
    fs.writeFileSync(inputFile, audioResp.data);

    // Convert OGG → WAV (16kHz mono) for Google Speech-to-Text
    await new Promise((resolve, reject) => {
      ffmpeg(inputFile)
        .setFfmpegPath(ffmpegPath)
        .outputOptions(['-ar 16000', '-ac 1', '-f wav'])
        .save(outputFile)
        .on('end', resolve)
        .on('error', reject);
    });

    // Read the audio file
    const audioContent = fs.readFileSync(outputFile);
    const audioBase64 = audioContent.toString('base64');

    // Detect language automatically
    const detectRequest = {
      audio: { content: audioBase64 },
      config: {
        encoding: 'LINEAR16',
        sampleRateHertz: 16000,
        languageCode: 'en-US', // Will be auto-detected
        enableAutomaticPunctuation: true,
      }
    };

    // First, detect the language
    const [detectResult] = await speechClient.recognize(detectRequest);
    const detectedLang = detectResult?.results?.[0]?.languageCode || 'en-US';
    
    // Map detected language to supported language code
    const langCode = detectedLang.split('-')[0];
    let normalizedLangCode = 'en';
    
    if (['en', 'hi', 'ta', 'te', 'kn', 'ml', 'mr', 'bn', 'or', 'gu', 'pa', 'ur'].includes(langCode)) {
      normalizedLangCode = langCode;
    }

    // Now transcribe with the detected language
    const transcriptionRequest = {
      audio: { content: audioBase64 },
      config: {
        encoding: 'LINEAR16',
        sampleRateHertz: 16000,
        languageCode: detectedLang,
        enableAutomaticPunctuation: true,
      }
    };

    const [transcriptionResult] = await speechClient.recognize(transcriptionRequest);
    const transcription = transcriptionResult?.results?.[0]?.alternatives?.[0]?.transcript || '';

    // Cleanup
    try { fs.unlinkSync(inputFile); fs.unlinkSync(outputFile); } catch(_) {}

    console.log(`Google Speech-to-Text transcription: "${transcription}" [lang: ${normalizedLangCode}]`);
    return { text: transcription, language: normalizedLangCode };
  } catch (err) {
    console.error("transcribeAudioFromUrl error:", err?.response?.data || err.message || err);
    throw err;
  }
}

// ---------------- Google Cloud Text-to-Speech: Generate TTS ----------------
async function generateTTS(text, langCode = 'en') {
  const voiceConfig = langCodeToVoice[langCode] || langCodeToVoice.en;
  
  if (DRY_RUN) {
    const filename = `tts_dryrun_${Date.now()}.wav`;
    console.log(`[DRY_RUN] Would generate TTS | lang=${voiceConfig.languageCode} | text: "${text}"`);
    return { filename, filepath: path.join(repliesDir, filename) };
  }

  try {
    const request = {
      input: { text: text },
      voice: {
        languageCode: voiceConfig.languageCode,
        name: voiceConfig.name,
      },
      audioConfig: {
        audioEncoding: 'LINEAR16',
        sampleRateHertz: 24000,
      },
    };

    const [response] = await ttsClient.synthesizeSpeech(request);
    
    const filename = `reply_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.wav`;
    const filepath = path.join(repliesDir, filename);
    
    fs.writeFileSync(filepath, response.audioContent, 'binary');
    console.log(`TTS generated (Google Cloud): ${filename} [lang=${voiceConfig.languageCode}]`);
    
    return { filename, filepath };
  } catch (err) {
    console.error("Google TTS error:", err);
    throw err;
  }
}

// ---------------- Get disease image URL ----------------
function getDiseaseImageUrl(diseaseName) {
  if (!diseaseName) return null;
  const slug = diseaseName.toLowerCase().replace(/\s+/g, '_');
  const extensions = ['png', 'jpg', 'jpeg'];
  for (const ext of extensions) {
    const imgPath = path.join(__dirname, 'public', slug, `image.${ext}`);
    if (fs.existsSync(imgPath)) return `${BASE_URL}/${slug}/image.${ext}`;
  }
  const slugOrig = diseaseName.toLowerCase().replace(/\s+/g, '-');
  for (const ext of extensions) {
    const imgPath = path.join(__dirname, 'public', slugOrig, `image.${ext}`);
    if (fs.existsSync(imgPath)) return `${BASE_URL}/${slugOrig}/image.${ext}`;
  }
  return `${BASE_URL}/default/image.png`;
}

// ---------------- Core send function ----------------
async function sendReply(userNumber, replyText, { isVoice = false, langCode = 'en', imageUrl = null } = {}) {
  logMessage('OUTGOING', userNumber, replyText, langCode);

  const mediaUrls = imageUrl ? [imageUrl] : [];

  if (isVoice) {
    try {
      const { filename } = await generateTTS(replyText, langCode);
      const ttsUrl = `${BASE_URL}/replies/${filename}`;
      const allMedia = [ttsUrl, ...mediaUrls];

      await safeTwilioSend({
        to: userNumber,
        body: replyText,
        mediaUrl: allMedia
      });
    } catch (err) {
      console.error("TTS generation failed, sending text-only:", err.message);
      await safeTwilioSend({ to: userNumber, body: replyText, mediaUrl: mediaUrls.length ? mediaUrls : undefined });
    }
  } else {
    await safeTwilioSend({
      to: userNumber,
      body: replyText,
      mediaUrl: mediaUrls.length ? mediaUrls : undefined
    });
  }
}

// ---------------- Main Webhook ----------------
app.post('/webhook', async (req, res) => {
  try {
    const incomingText = req.body.Body?.trim();
    const userNumber   = req.body.From;
    const mediaUrl     = req.body.MediaUrl0;
    const mediaType    = req.body.MediaContentType0;

    if (!userNumber) return res.status(200).end();

    let users = loadJSON(usersFile);
    if (!users.includes(userNumber)) { users.push(userNumber); saveJSON(usersFile, users); }

    let userPrefs   = loadJSON(userPrefsFile);
    let userLangCode = userPrefs[userNumber] || 'en';

    const isVoice = !!(mediaUrl && mediaType && mediaType.startsWith('audio'));
    let userMessage  = incomingText || '';
    let detectedLang = userLangCode;

    // ─── VOICE INPUT ─────────────────────────────────────────────────
    if (isVoice) {
      logMessage('INCOMING', userNumber, `[voice note: ${mediaType}]`);
      try {
        const transcription = await transcribeAudioFromUrl(mediaUrl);
        userMessage  = transcription.text || '';
        detectedLang = transcription.language || detectedLang;
        if (!userMessage) throw new Error("Empty transcription");
        logMessage('INCOMING', userNumber, userMessage, detectedLang);
        userPrefs[userNumber] = detectedLang;
        saveJSON(userPrefsFile, userPrefs);
        userLangCode = detectedLang;
      } catch (err) {
        console.error("Transcription failed:", err);
        await safeTwilioSend({
          to: userNumber,
          body: "Sorry, I couldn't process your voice message. Please try again or send text."
        });
        return res.status(200).end();
      }
    } else if (!incomingText) {
      return res.status(200).end();
    } else {
      logMessage('INCOMING', userNumber, incomingText, userLangCode);
    }

    // ─── SLANG NORMALIZATION ──────────────────────────────────────────
    const normalizedMessage = await normalizeSlang(userMessage, detectedLang);
    console.log(`Normalized for Dialogflow: "${normalizedMessage}"`);

    // ─── DIALOGFLOW ───────────────────────────────────────────────────
    const sessionPath = sessionClient.projectAgentSessionPath(
      DF_PROJECT_ID,
      userNumber.replace('whatsapp:', '')
    );
    const dfRequest = {
      session: sessionPath,
      queryInput: { text: { text: normalizedMessage, languageCode: 'en' } }
    };
    const dfResponses = await sessionClient.detectIntent(dfRequest);
    const queryResult = dfResponses[0]?.queryResult;
    let replyText     = queryResult?.fulfillmentText || "Sorry, I didn't understand that.";
    const intentName  = queryResult?.intent?.displayName || '';
    const parameters  = queryResult?.parameters || {};

    // ─── TRANSLATE REPLY → USER'S LANGUAGE ───────────────────────────
    const userLangLabel = langLabelMap[userLangCode] || 'English';
    if (userLangCode !== 'en') {
      try {
        replyText = await translateWithGemini(replyText, userLangLabel);
      } catch(e) {
        console.error("Translation failed:", e);
      }
    }

    // ─── ALWAYS SEND IMAGE ────────────────────────────────────────────
    let imageUrl = null;
    let diseaseName = parameters?.disease_name;
    if (Array.isArray(diseaseName)) diseaseName = diseaseName[0];

    if (diseaseName) {
      imageUrl = getDiseaseImageUrl(diseaseName);
    } else if (intentName) {
      const intentImageMap = {
        'VaccinationQuery': 'vaccination',
        'OutbreakQuery':    'outbreak',
        'Symptom_Check':    'symptoms',
        'PreventionQuery':  'prevention',
      };
      const folder = intentImageMap[intentName];
      if (folder) {
        const tryPath = path.join(__dirname, 'public', folder, 'image.png');
        imageUrl = fs.existsSync(tryPath) ? `${BASE_URL}/${folder}/image.png` : `${BASE_URL}/default/image.png`;
      } else {
        imageUrl = `${BASE_URL}/default/image.png`;
      }
    } else {
      imageUrl = `${BASE_URL}/default/image.png`;
    }

    // ─── SEND REPLY ───────────────────────────────────────────────────
    await sendReply(userNumber, replyText, {
      isVoice,           // voice in → voice out, text in → text out
      langCode: userLangCode,
      imageUrl
    });

    return res.status(200).end();
  } catch (err) {
    console.error("Webhook error:", err);
    return res.status(500).end();
  }
});

// ---------------- Dialogflow Fulfillment (/df-webhook) ----------------
app.post('/df-webhook', (req, res) => {
  const agent = new WebhookClient({ request: req, response: res });

  async function handleDiseaseQuery(agent) {
    let diseaseName = agent.parameters.disease_name;
    if (Array.isArray(diseaseName)) diseaseName = diseaseName[0];
    if (!diseaseName) return agent.add("Please tell me which disease you want information about.");

    const disease = diseasesData.find(d => d.name.toLowerCase() === diseaseName.toLowerCase());
    if (!disease) return agent.add(`I don't have information about ${diseaseName} currently.`);

    const preventionDetails = preventionData[diseaseName.toLowerCase()];

    const replyText =
      `*${disease.name}*\n\n` +
      `*Description:*\n${disease.description || "No description available."}\n\n` +
      `*Symptoms:*\n• ${(disease.symptoms || "Not listed").replace(/, /g, '\n• ')}\n\n` +
      `*Prevention:*\n` +
      `• *Hygiene:* ${preventionDetails?.hygiene || disease.prevention?.hygiene || "N/A"}\n` +
      `• *Nutrition:* ${preventionDetails?.nutrition || disease.prevention?.nutrition || "N/A"}\n` +
      `• *Lifestyle:* ${preventionDetails?.lifestyle || disease.prevention?.lifestyle || "N/A"}`;

    agent.add(replyText);
  }

  function handlePreventionQuery(agent) {
    let diseaseName = agent.parameters.disease_name;
    if (Array.isArray(diseaseName)) diseaseName = diseaseName[0];
    if (!diseaseName) { agent.add("Please tell me which disease you want prevention information about."); return; }

    const preventionKey = Object.keys(preventionData).find(k => k.toLowerCase() === diseaseName.toLowerCase());
    if (!preventionKey) { agent.add(`No prevention data available for ${diseaseName}.`); return; }

    const pd = preventionData[preventionKey];
    const preventionType = agent.parameters.prevention_type?.[0]?.toLowerCase();

    let replyText = `*Prevention for ${preventionKey}*\n\n`;
    if (preventionType && pd[preventionType]) {
      replyText += `*${preventionType.charAt(0).toUpperCase() + preventionType.slice(1)}:*\n- ${pd[preventionType].replace(/\n/g, '\n- ')}`;
    } else {
      replyText += `*Hygiene:*\n- ${pd.hygiene?.replace(/\n/g, '\n- ')}\n\n`;
      replyText += `*Nutrition:*\n- ${pd.nutrition?.replace(/\n/g, '\n- ')}\n\n`;
      replyText += `*Lifestyle:*\n- ${pd.lifestyle?.replace(/\n/g, '\n- ')}`;
    }
    agent.add(replyText);
  }

  async function handleSymptomCheck(agent) {
    const userText   = agent.query.toLowerCase();
    const symptomData = loadJSON('data/symptom_map.json');
    let found = false;
    for (const key of Object.keys(symptomData)) {
      const symptoms = key.split(',').map(s => s.trim());
      if (symptoms.some(s => userText.includes(s))) {
        agent.add(symptomData[key]);
        found = true;
        break;
      }
    }
    if (!found) agent.add("I'm not sure about these symptoms. Please consult a doctor for accurate advice.");
  }

  function handleVaccinationQuery(agent) {
    const query    = (agent.parameters.vaccine_name || '').toLowerCase().trim();
    const ageQuery = (agent.parameters.age || '').toLowerCase().trim();

    const matched = vaccinesData.filter(v => {
      const vName = v.vaccine.toLowerCase();
      const age   = v.age.toLowerCase();
      const byVaccine = query    ? (vName.includes(query) || v.synonyms?.some(s => s.toLowerCase().includes(query))) : false;
      const byAge     = ageQuery ? age.includes(ageQuery) : false;
      return byVaccine || byAge;
    });

    if (!matched.length) { agent.add("Sorry, I couldn't find vaccination details for that query."); return; }

    let reply = "*Vaccination Details:*\n\n";
    matched.forEach((v, i) => {
      reply += `*Vaccine:* ${v.vaccine}\n*Age:* ${v.age}\n*Dose:* ${v.dose}\n*Route:* ${v.route}\n*Site:* ${v.site}`;
      if (i !== matched.length - 1) reply += `\n-----------------\n`;
      else reply += `\n`;
    });
    agent.add(reply);
  }

  function handleOutbreakQuery(agent) {
    const location = agent.parameters['geo-city'];
    if (!location) { agent.add("Please tell me the location to check for health alerts."); return; }

    const patientCases = loadJSON(patientCasesFile);
    const startWindow  = getDateNDaysAgo(7);
    const counts = {};
    patientCases.forEach(c => {
      const caseDate = new Date(c.case_date);
      if (caseDate >= startWindow) {
        const key = `${c.disease_name.toLowerCase()}||${c.location.toLowerCase()}`;
        counts[key] = (counts[key] || 0) + 1;
      }
    });

    let responseText  = `Health alerts for ${location}:\n\n`;
    let outbreakFound = false;
    for (const [key, count] of Object.entries(counts)) {
      const [disease, caseLocation] = key.split("||");
      if (caseLocation === location.toLowerCase() && count >= 10) {
        outbreakFound = true;
        const p = preventionData[disease];
        const preventionAdvice = p
          ? `\n*Hygiene:* ${p.hygiene}\n*Nutrition:* ${p.nutrition}\n*Lifestyle:* ${p.lifestyle}`
          : "No specific prevention advice available.";
        responseText += `⚠️ *${disease}* — ${count} cases.\nPlease take precautions.${preventionAdvice}\n\n`;
      }
    }
    if (!outbreakFound) responseText = `No new health alerts for ${location} in the last 7 days.`;
    agent.add(responseText);
  }

  async function handleLanguageChange(agent) {
    const newLanguage = agent.parameters.language_name;
    const sessionId   = agent.session.split('/').pop();
    const userNumber  = sessionId.includes('whatsapp') ? sessionId : `whatsapp:${sessionId}`;

    const codeEntry = Object.entries(langLabelMap).find(
      ([code, label]) => label.toLowerCase() === newLanguage.toLowerCase()
    );
    const newLangCode  = codeEntry ? codeEntry[0] : 'en';
    const newLangLabel = codeEntry ? codeEntry[1] : 'English';

    let userPrefs = loadJSON(userPrefsFile);
    userPrefs[userNumber] = newLangCode;
    saveJSON(userPrefsFile, userPrefs);

    const confirmation = `Language successfully changed to ${newLangLabel}.`;
    const translated   = await translateWithGemini(confirmation, newLangLabel);
    agent.add(translated);
  }

  const intentMap = new Map();
  intentMap.set('DiseaseQuery',      handleDiseaseQuery);
  intentMap.set('PreventionQuery',   handlePreventionQuery);
  intentMap.set('Symptom_Check',     handleSymptomCheck);
  intentMap.set('VaccinationQuery',  handleVaccinationQuery);
  intentMap.set('OutbreakQuery',     handleOutbreakQuery);
  intentMap.set('LanguageSelection', handleLanguageChange);
  agent.handleRequest(intentMap);
});

// ---------------- Submit Patient Case ----------------
app.post('/submit-case', (req, res) => {
  const { patient_name, age, gender, location, disease_name, case_date } = req.body;
  if (!patient_name || !location || !disease_name || !case_date) return res.status(400).send("Missing required fields");
  let cases = loadJSON(patientCasesFile);
  cases.push({
    id: cases.length + 1,
    patient_name, age: age || null, gender: gender || "U",
    location, disease_name, case_date,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  });
  saveJSON(patientCasesFile, cases);
  res.status(200).send("Patient case added successfully!");
});

// ---------------- Current Counts ----------------
app.get('/current-counts', (req, res) => {
  const patientCases = loadJSON(patientCasesFile);
  const startWindow  = getDateNDaysAgo(7);
  const now = new Date();
  const counts = {};
  patientCases.forEach(c => {
    const caseDate = new Date(c.case_date);
    if (caseDate >= startWindow && caseDate <= now) {
      const key = `${c.disease_name}||${c.location}`;
      counts[key] = (counts[key] || 0) + 1;
    }
  });
  res.json(counts);
});

// ---------------- Outbreak Alerts ----------------
let alertTimeout;

const sendAlerts = async () => {
  const users = loadJSON(usersFile);
  if (!users.length) return;
  const patientCases = loadJSON(patientCasesFile);
  if (!patientCases.length) return;

  let alerted    = fs.existsSync(alertedFile) ? loadJSON(alertedFile) : {};
  const startWindow = getDateNDaysAgo(7);
  const counts = {};
  patientCases.forEach(c => {
    const caseDate = new Date(c.case_date);
    if (caseDate >= startWindow) {
      const key = `${c.disease_name.toLowerCase()}||${c.location.toLowerCase()}`;
      counts[key] = (counts[key] || 0) + 1;
    }
  });

  for (const [key, count] of Object.entries(counts)) {
    if (count >= 10 && !alerted[key]) {
      const [disease, location] = key.split("||");
      const p = preventionData[disease];
      const prevention = p
        ? `\n*Hygiene:* ${p.hygiene}\n*Nutrition:* ${p.nutrition}\n*Lifestyle:* ${p.lifestyle}`
        : "No specific prevention advice available.";

      for (const userNumber of users) {
        let userPrefs = loadJSON(userPrefsFile);
        let userLang  = userPrefs[userNumber] || 'en';
        let msg = `⚠️ *OUTBREAK ALERT*: ${disease} cases in ${location} have reached ${count}. Please take necessary precautions.${prevention}`;

        const userLangLabel = langLabelMap[userLang];
        if (userLang !== 'en' && userLangLabel) {
          try { msg = await translateWithGemini(msg, userLangLabel); } catch(e) {}
        }

        logMessage('ALERT', userNumber, msg, userLang);
        if (!DRY_RUN) {
          const imageUrl = getDiseaseImageUrl(disease);
          await safeTwilioSend({
            to: userNumber,
            body: msg,
            mediaUrl: imageUrl ? [imageUrl] : undefined
          });
        }
      }
      alerted[key] = true;
    }
  }
  saveJSON(alertedFile, alerted);
};

fs.watchFile(patientCasesFile, () => {
  if (alertTimeout) clearTimeout(alertTimeout);
  alertTimeout = setTimeout(() => {
    console.log('Patient cases updated! Checking for outbreaks...');
    sendAlerts();
  }, 1000);
});

// ---------------- Dashboard ----------------
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'dashboard.html')));

// ---------------- Start ----------------
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
