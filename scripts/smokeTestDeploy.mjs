
const URL = 'https://tadkasync.web.app/api/generate';
const payload = {
    prompt: "Respond with JSON { \"message\": \"ok\" }",
    modelName: "gemini-2.0-flash"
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
    const text = await res.text();
    console.log(`Body: ${text.substring(0, 200)}`);

    if (res.ok) {
        console.log("✅ Smoke Test Passed");
        process.exit(0);
    } else {
        console.log("❌ Smoke Test Failed");
        process.exit(1);
    }
} catch (e) {
    console.error("Error:", e.message);
    process.exit(1);
}
