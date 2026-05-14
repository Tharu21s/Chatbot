{
  "name": "projects/YOUR_PROJECT_ID/agent/intents/SymptomCheck",
  "displayName": "SymptomCheck",
  "priority": 500000,
  "trainingPhrases": [
    {
      "type": "EXAMPLE",
      "parts": [
        { "text": "I have fever and headache", "entityType": "@symptom", "alias": "symptom" }
      ]
    },
    {
      "type": "EXAMPLE",
      "parts": [
        { "text": "Experiencing cough and cold", "entityType": "@symptom", "alias": "symptom" }
      ]
    },
    {
      "type": "EXAMPLE",
      "parts": [
        { "text": "Vomiting and diarrhea since morning", "entityType": "@symptom", "alias": "symptom" }
      ]
    },
    {
      "type": "EXAMPLE",
      "parts": [
        { "text": "Fatigue with fever and rash", "entityType": "@symptom", "alias": "symptom" }
      ]
    },
    {
      "type": "EXAMPLE",
      "parts": [
        { "text": "My throat is sore and I have fever", "entityType": "@symptom", "alias": "symptom" }
      ]
    },
    {
      "type": "EXAMPLE",
      "parts": [
        { "text": "Joint pain with fever", "entityType": "@symptom", "alias": "symptom" }
      ]
    },
    {
      "type": "EXAMPLE",
      "parts": [
        { "text": "Runny nose and sneezing", "entityType": "@symptom", "alias": "symptom" }
      ]
    },
    {
      "type": "EXAMPLE",
      "parts": [
        { "text": "Abdominal pain and constipation", "entityType": "@symptom", "alias": "symptom" }
      ]
    },
    {
      "type": "EXAMPLE",
      "parts": [
        { "text": "Shortness of breath and chest pain", "entityType": "@symptom", "alias": "symptom" }
      ]
    },
    {
      "type": "EXAMPLE",
      "parts": [
        { "text": "Nausea, headache, and dizziness", "entityType": "@symptom", "alias": "symptom" }
      ]
    }
  ],
  "messages": [
    {
      "text": {
        "text": [
          "Possible disease: Dengue or Malaria. Stay hydrated and monitor symptoms."
        ]
      }
    },
    {
      "text": {
        "text": [
          "Possible disease: Flu or Common Cold. Drink warm fluids and rest."
        ]
      }
    },
    {
      "text": {
        "text": [
          "Possible cause: Food-related illness. Stay hydrated and eat light food."
        ]
      }
    },
    {
      "text": {
        "text": [
          "Possible disease: Measles. Rest and consult a health center if needed."
        ]
      }
    },
    {
      "text": {
        "text": [
          "Possible disease: Flu or Tonsillitis. Drink warm fluids and consult doctor if persists."
        ]
      }
    },
    {
      "text": {
        "text": [
          "Possible disease: Dengue or Chikungunya. Rest and track symptoms."
        ]
      }
    },
    {
      "text": {
        "text": [
          "Possible cause: Allergic reaction or Common Cold. Maintain hygiene and avoid allergens."
        ]
      }
    },
    {
      "text": {
        "text": [
          "Possible cause: Gastrointestinal issue. Eat fiber-rich food and hydrate."
        ]
      }
    },
    {
      "text": {
        "text": [
          "Possible disease: Pneumonia or Asthma. Seek medical attention immediately."
        ]
      }
    },
    {
      "text": {
        "text": [
          "Possible cause: Dehydration or Migraine. Rest and hydrate, consult if persists."
        ]
      }
    }
  ],
  "webhookState": "WEBHOOK_STATE_ENABLED"
}
