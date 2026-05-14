const fs = require('fs');
const path = require('path');

// Paths
const patientCasesFile = path.join(__dirname, 'data', 'patient_cases.json');
const bulkFile = path.join(__dirname, 'data', 'mock_bulk_cases.json');

// Ensure patient_cases.json exists
if (!fs.existsSync(patientCasesFile)) {
    fs.writeFileSync(patientCasesFile, JSON.stringify([]));
}

// Load existing patient cases
let patientCases = JSON.parse(fs.readFileSync(patientCasesFile));

// Load bulk mock cases
if (!fs.existsSync(bulkFile)) {
    console.log('❌ mock_bulk_cases.json not found in data folder.');
    process.exit(1);
}

const bulkCases = JSON.parse(fs.readFileSync(bulkFile));

let nextId = patientCases.length + 1;

// Append bulk cases with unique IDs and timestamps
bulkCases.forEach(c => {
    patientCases.push({
        id: nextId++,
        patient_name: c.patient_name,
        age: c.age || null,
        gender: c.gender || "U",
        location: c.location,
        disease_name: c.disease_name,
        case_date: c.case_date,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
    });
});

// Save updated patient_cases.json
fs.writeFileSync(patientCasesFile, JSON.stringify(patientCases, null, 2));
console.log(`✅ Added ${bulkCases.length} bulk cases to patient_cases.json`);
