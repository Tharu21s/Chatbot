const thresholds = {
    "Dengue": 10,
    "Malaria": 15,
    "Influenza": 20,
    "Cholera": 8,
    "COVID-19": 20
};

async function fetchCounts() {
    try {
        const res = await fetch('/current-counts');
        const counts = await res.json();

        const tbody = document.querySelector('#dashboardTable tbody');
        tbody.innerHTML = '';

        for (const key in counts) {
            const [disease, location] = key.split('||');
            const count = counts[key];
            const threshold = thresholds[disease] || '-';
            const status = (threshold !== '-' && count >= threshold) ? '⚠️ Outbreak' : 'Normal';

            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${disease}</td>
                <td>${location}</td>
                <td>${count}</td>
                <td>${threshold}</td>
                <td>${status}</td>
            `;
            tbody.appendChild(row);
        }
    } catch (err) {
        console.error('Error fetching counts:', err);
    }
}

// Initial fetch
fetchCounts();
// Refresh every 10s
setInterval(fetchCounts, 10000);
