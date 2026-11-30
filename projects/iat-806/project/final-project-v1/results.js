function countChoices() {
    const counts = [];
    for (const advisor of advisors) {
        const count = history.filter(round => round.advisor === advisor.name).length;
        counts.push({ name: advisor.name, count: count });
    }
    return counts;
}

async function getReflection() {
    const summary = {
        preferences: preferences,
        rounds: history.map(round => ({
            advisor: round.advisor,
            reasons: round.reasons
        }))
    };
    const system = 'Compare the stated preferences and actual choices in under 55 words. Mention ties when relevant. Do not diagnose personality or claim that any advice was objectively trustworthy.';
    return await chat(JSON.stringify(summary), apiKey, system);
}
