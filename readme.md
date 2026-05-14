# HealthBot - WhatsApp Health Assistant

A comprehensive WhatsApp-based health chatbot that provides disease information, prevention tips, vaccination schedules, symptom checking, and outbreak alerts in multiple languages.

## 🚀 Features

### Core Capabilities
- **Disease Information**: Get detailed information about diseases (symptoms, prevention, descriptions)
- **Vaccination Schedules**: Access vaccination schedules by age group
- **Symptom Checker**: Analyze symptoms and provide preliminary guidance
- **Outbreak Alerts**: Automatic detection and notification of disease outbreaks
- **Multi-language Support**: Available in English, Hindi, Tamil, and Odia

### Communication Features
- **Text Messaging**: Send and receive text messages via WhatsApp
- **Voice Messages**: Transcribe and respond to voice notes
- **Audio Responses**: Generate text-to-speech responses
- **Image Support**: Send disease illustrations and prevention steps

### Intelligent Processing
- **Dialogflow Integration**: Natural language understanding for intent detection
- **Google Gemini Translation**: Real-time translation to user's preferred language
- **OpenAI Whisper**: Accurate voice-to-text transcription
- **OpenAI TTS**: Natural-sounding audio responses

## 📁 Project Structure

```
SIH/
├── backend/
│   ├── server.js                 # Main Express server
│   ├── package.json              # Backend dependencies
│   ├── .env                       # Environment variables
│   ├── healthbot-aqai-*.json     # Dialogflow credentials
│   ├── data/
│   │   ├── diseases.json         # Disease information database
│   │   ├── vaccines.json         # Vaccination schedules
│   │   ├── preventive_healthcare.json
│   │   ├── symptom_map.json
│   │   ├── patient_cases.json    # Outbreak tracking data
│   │   ├── users.json            # Registered WhatsApp users
│   │   ├── userPrefs.json        # User language preferences
│   │   ├── alerted_outbreaks.json # Alert tracking
│   │   └── location.json
│   ├── public/
│   │   ├── index.html            # Patient case submission form
│   │   ├── dashboard.html        # Outbreak monitoring dashboard
│   │   ├── dashboard.js          # Dashboard logic
│   │   ├── malaria/              # Disease images
│   │   └── replies/              # Generated audio replies
│   ├── bulk_entry.js             # Bulk case entry utility
│   ├── icd.js                    # ICD code utilities
│   └── test.js                   # Testing utilities
├── package.json                  # Root dependencies
├── run-bot.bat                   # Quick start script
└── readme.md                     # This file
```

## 🛠️ Installation & Setup

### Prerequisites
- Node.js v16+ and npm
- Ngrok account (for local development)
- Twilio account with WhatsApp sandbox
- Google Cloud account with Dialogflow ES
- API keys for Gemini and OpenAI

### Step 1: Install Dependencies

```bash
# Root dependencies
npm install

# Backend dependencies
cd backend
npm install
```

### Step 2: Configure Environment Variables

Create a `.env` file in the `backend/` directory:

```env
# Server Configuration
PORT=3000
BASE_URL=https://your-ngrok-url.ngrok-free.app

# Twilio Credentials
TWILIO_SID=your_twilio_account_sid
TWILIO_AUTH=your_twilio_auth_token
TWILIO_WHATSAPP_NUMBER=whatsapp:+14155238886

# AI/ML APIs
OPENAI_API_KEY=your_openai_api_key
GEMINI_API_KEY=your_gemini_api_key

# Dialogflow
DF_PROJECT_ID=your_dialogflow_project_id
DF_KEYFILE=path/to/your-service-account-key.json

# Set to "true" for testing without sending actual messages
DRY_RUN=false
```

### Step 3: Set Up Dialogflow

1. Create a Dialogflow ES agent at console.dialogflow.com
2. Enable the following intents:
   - `DiseaseQuery` - Query disease information
   - `PreventionQuery` - Get prevention tips
   - `Symptom_Check` - Check symptoms
   - `VaccinationQuery` - Vaccination schedules
   - `OutbreakQuery` - Check outbreak alerts
   - `LanguageSelection` - Change language
3. Download your service account key and update `DF_KEYFILE`

### Step 4: Configure Google Application Credentials

```bash
set GOOGLE_APPLICATION_CREDENTIALS=D:\SIH\backend\healthbot-aqai-cf2ef9029e8b.json
```

### Step 5: Start Ngrok (for local development)

```bash
ngrok http 3000
```

Copy the HTTPS URL (e.g., `https://abc123.ngrok-free.app`)

### Step 6: Configure Twilio Webhook

1. Go to [Twilio Console](https://console.twilio.com)
2. Navigate to your WhatsApp sandbox
3. Set the webhook URL to: `https://your-ngrok-url.ngrok-free.app/webhook`

### Step 7: Join the WhatsApp Sandbox

1. Open WhatsApp on your phone
2. Send the message `join corner-bridge` to `+14155238886`
3. You should receive a confirmation message

### Step 8: Start the Server

```bash
cd backend
node server.js
```

Or use the provided script:

```bash
run-bot.bat
```

## 📱 Usage

### Supported Languages
Send one of these to change your preferred language:
1. English
2. Hindi (हिंदी)
3. Tamil (தமிழ்)
4. Odia (ଓଡ଼ିଆ)

### Available Commands

| Intent | Example Messages |
|--------|-----------------|
| **Disease Query** | "Tell me about dengue", "What is malaria?", "Info on COVID" |
| **Prevention** | "How to prevent dengue?", "Typhoid prevention tips" |
| **Symptoms** | "I have fever and headache", "Feeling nauseous" |
| **Vaccination** | "Vaccination schedule", "What vaccines for a 6-month-old?", "TT vaccine" |
| **Outbreak Check** | "Any outbreaks in Mumbai?", "Health alerts for Delhi" |
| **Language** | "Change language to Hindi", "I prefer Tamil" |

### Dashboard

Access the outbreak monitoring dashboard at:
```
http://localhost:3000
```

The dashboard shows:
- Current disease case counts
- District-wise breakdown
- Alert status (when cases exceed threshold)

### Submitting Patient Cases

Use the patient case submission form at:
```
http://localhost:3000/index.html
```

This data is used for outbreak detection and alerting.

## 🔧 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/webhook` | POST | Main Twilio webhook (receives messages) |
| `/df-webhook` | POST | Dialogflow fulfillment webhook |
| `/submit-case` | POST | Submit a new patient case |
| `/current-counts` | GET | Get current disease case counts |
| `/` | GET | Serve the dashboard |

## 📊 Disease Database

The chatbot has information about:
- Dengue
- Malaria
- Typhoid
- COVID-19
- Diarrhoeal Disease
- Cholera
- Hepatitis
- Measles
- Diabetes

## 💉 Vaccination Schedule

Comprehensive vaccination data covering:
- Birth to 16 years
- Pregnant mothers
- Tetanus toxoid boosters

## 🔔 Outbreak Detection

The system automatically:
1. Monitors patient cases in the last 7 days
2. Alerts when case count exceeds threshold (default: 10)
3. Sends WhatsApp notifications to all registered users
4. Translates alerts to user's preferred language

## 🧪 Testing

### Dry Run Mode
Set `DRY_RUN=true` in `.env` to test without sending actual WhatsApp messages.

### Test Endpoints
```bash
# Submit a test case
curl -X POST http://localhost:3000/submit-case \
  -H "Content-Type: application/json" \
  -d '{"patient_name":"Test","age":25,"gender":"M","location":"Delhi","disease_name":"Dengue","case_date":"2024-01-15"}'

# Get current counts
curl http://localhost:3000/current-counts
```

## 📝 Data Files

### patient_cases.json
```json
{
  "id": 1,
  "patient_name": "John Doe",
  "age": 35,
  "gender": "M",
  "location": "Mumbai",
  "disease_name": "Dengue",
  "case_date": "2024-01-15",
  "created_at": "2024-01-15T10:30:00Z",
  "updated_at": "2024-01-15T10:30:00Z"
}
```

### userPrefs.json
```json
{
  "whatsapp:+1234567890": "hi",
  "whatsapp:+0987654321": "ta"
}
```

## 🔒 Security Considerations

- Never commit `.env` or credentials to version control
- Use HTTPS in production (Twilio requirement)
- Implement rate limiting for production use
- Validate all user inputs
- Secure your Dialogflow credentials

## 🐛 Troubleshooting

### Voice messages not working
- Ensure ffmpeg is accessible via `ffmpeg-static`
- Check OpenAI API key has Whisper permissions

### Translation not working
- Verify Gemini API key is valid
- Check network connectivity to Google APIs

### Outbreak alerts not sending
- Ensure Twilio credentials are correct
- Verify WhatsApp numbers are in sandbox
- Check that BASE_URL uses HTTPS

### Dialogflow intents not matching
- Train your Dialogflow agent
- Check that intent names match exactly
- Review fallback responses

## 📄 License

This project was developed for the Smart India Hackathon.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

## 📧 Support

For issues or questions, please contact the development team.

---

**Note**: This project uses various third-party APIs. Ensure compliance with their terms of service.
