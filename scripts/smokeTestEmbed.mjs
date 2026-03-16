
const URL = 'https://tadkasync.web.app/api/embed';
const payload = {
    text: "hello world",
    modelName: "text-embedding-004"
};

console.log(`Testing ${URL}...`);

try {
    const res = await fetch(URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Origin': 'https://tadkasync.web.app'
        },
        body: JSON.stringify(payload)
    });

    console.log(`Status: ${res.status}`);
    if (!res.ok) {
        throw new Error(`Failed: ${res.status} ${await res.text()}`);
    }

    const json = await res.json();
    // Embedding is array of numbers
    if (Array.isArray(json) && json.length > 0) {
        console.log(`✅ Embed Test Passed (vector length: ${json.length})`);
        process.exit(0);
    } else {
        console.log("❌ Embed Test Failed (invalid response)", json);
        process.exit(1);
    }
} catch (e) {
    console.error("Error:", e.message);
    process.exit(1);
}
