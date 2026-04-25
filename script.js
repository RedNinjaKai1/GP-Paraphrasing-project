// Firebase Configuration
const firebaseConfig = {
    apiKey: CONFIG.FIREBASE_API_KEY,
    authDomain: "gp-paraphrasing.firebaseapp.com",
    projectId: "gp-paraphrasing",
    storageBucket: "gp-paraphrasing.firebasestorage.app",
    messagingSenderId: "949723604575",
    appId: "1:949723604575:web:d8822941822c8e21a35dea",
    measurementId: "G-3LZ9XY5Z6R"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// Groq API Configuration
const GROQ_API_KEY = CONFIG.GROQ_API_KEY;
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

// State
let currentQuestionIndex = 0;
let score = 0;
let timeLeft = 30;
let timerInterval = null;
let currentQuestion = null;

// DOM Elements
const views = document.querySelectorAll('.view');
const btnStart = document.getElementById('btn-start');
const btnViewTable = document.getElementById('btn-view-table');
const btnBackHome = document.getElementById('btn-back-home');
const btnBackHome2 = document.getElementById('btn-back-home-2');
const btnSubmit = document.getElementById('btn-submit');
const btnClearHistory = document.getElementById('btn-clear-history');

const timeLeftDisplay = document.getElementById('time-left');
const scoreDisplay = document.getElementById('score');
const sentenceDisplay = document.getElementById('sentence-display');
const paraphraseInput = document.getElementById('paraphrase-input');
const feedbackMessage = document.getElementById('feedback-message');
const historyTableBody = document.getElementById('history-table-body');

// Navigation
function switchView(viewId) {
    views.forEach(view => view.classList.remove('active-view'));
    document.getElementById(viewId).classList.add('active-view');
    
    if (viewId === 'home-view') {
        clearInterval(timerInterval);
    } else if (viewId === 'table-view') {
        renderTable();
    }
}

btnStart.addEventListener('click', startGame);
btnViewTable.addEventListener('click', () => switchView('table-view'));
btnBackHome.addEventListener('click', () => switchView('home-view'));
btnBackHome2.addEventListener('click', () => switchView('home-view'));

btnClearHistory.addEventListener('click', () => {
    if (confirm('Are you sure you want to clear ALL submissions from the shared database?')) {
        clearAllSubmissions();
    }
});

// Game Logic
function startGame() {
    score = 0;
    scoreDisplay.textContent = score;
    switchView('game-view');
    nextQuestion();
}

async function generateSentenceWithLLM() {
    try {
        const response = await fetch(GROQ_API_URL, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${GROQ_API_KEY}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: "llama-3.1-8b-instant",
                messages: [
                    {
                        role: "system",
                        content: "Generate a single English sentence suitable for advanced paraphrasing practice. The sentence should contain a complex phrase or specific keywords that can be paraphrased (e.g. idiomatic expressions, formal vocabulary, or strong descriptive adjectives). Do NOT highlight simple, generic, or basic phrases like 'a lot of' or 'very good'. The highlighted phrase should be 2-3 words long and central to the sentence's meaning. Provide one good example of a correct paraphrase. Respond in this exact format: SENTENCE: [sentence here] | HIGHLIGHT: [phrase to paraphrase here] | SUGGESTED: [suggested paraphrase here]"
                    },
                    {
                        role: "user",
                        content: "Generate a paraphrasing exercise sentence."
                    }
                ],
                temperature: 0.7,
                max_tokens: 150
            })
        });

        if (!response.ok) {
            throw new Error(`API returned status ${response.status}`);
        }

        const data = await response.json();
        const llmReply = data.choices[0].message.content.trim();
        
        // Parse the response
        const sentenceMatch = llmReply.match(/SENTENCE:\s*(.+?)\s*\|/);
        const highlightMatch = llmReply.match(/HIGHLIGHT:\s*(.+?)\s*(?:\||$)/);
        const suggestedMatch = llmReply.match(/SUGGESTED:\s*(.+?)$/);
        
        if (sentenceMatch && highlightMatch && suggestedMatch) {
            return {
                sentence: sentenceMatch[1].trim(),
                highlight: highlightMatch[1].trim(),
                suggested: suggestedMatch[1].trim()
            };
        }
        
        throw new Error("Invalid LLM response format");
    } catch (err) {
        console.error("LLM generation error:", err);
        throw err;
    }
}

async function nextQuestion() {
    try {
        feedbackMessage.textContent = "Generating question...";
        feedbackMessage.className = 'feedback-message';
        
        currentQuestion = await generateSentenceWithLLM();
        
        // Render sentence with highlight
        const parts = currentQuestion.sentence.split(currentQuestion.highlight);
        sentenceDisplay.innerHTML = `${parts[0]}<span class="highlight-word">${currentQuestion.highlight}</span>${parts[1]}`;
        
        paraphraseInput.value = '';
        feedbackMessage.textContent = '';
        feedbackMessage.className = 'feedback-message';
        paraphraseInput.focus();
        
        startTimer();
    } catch (err) {
        feedbackMessage.textContent = "Error generating question. Try again!";
        feedbackMessage.className = 'feedback-message feedback-wrong';
        setTimeout(() => nextQuestion(), 2000);
    }
}

function startTimer() {
    clearInterval(timerInterval);
    timeLeft = 30;
    timeLeftDisplay.textContent = timeLeft;
    
    timerInterval = setInterval(() => {
        timeLeft--;
        timeLeftDisplay.textContent = timeLeft;
        
        if (timeLeft <= 0) {
            clearInterval(timerInterval);
            handleTimeUp();
        }
    }, 1000);
}

async function handleTimeUp() {
    feedbackMessage.textContent = "Time's up!";
    feedbackMessage.className = 'feedback-message feedback-wrong';
    await saveToFirestore(currentQuestion.highlight, "", false, currentQuestion.suggested);
    
    setTimeout(() => {
        nextQuestion();
    }, 2000);
}

async function checkAnswer() {
    if (!currentQuestion || timeLeft <= 0) return;
    
    const userInput = paraphraseInput.value.trim().toLowerCase();
    if (!userInput) return;
    
    clearInterval(timerInterval);
    
    paraphraseInput.disabled = true;
    btnSubmit.disabled = true;
    feedbackMessage.textContent = "AI is evaluating your answer...";
    feedbackMessage.className = 'feedback-message';
    
    let isCorrect = false;
    let evalMsg = "";
    
    try {
        const response = await fetch(GROQ_API_URL, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${GROQ_API_KEY}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: "llama-3.1-8b-instant",
                messages: [
                    {
                        role: "system",
                        content: "You are an English evaluator. The user is paraphrasing a specific highlighted phrase within a sentence. Evaluate if the user's paraphrase is valid, accurate in meaning, and grammatically fits in the context of the sentence. Reply with EXACTLY 'YES' if it is correct, or 'NO' if it is incorrect. Do not include any other text."
                    },
                    {
                        role: "user",
                        content: `Sentence: "${currentQuestion.sentence}"\nHighlighted phrase to paraphrase: "${currentQuestion.highlight}"\nUser's paraphrase: "${userInput}"`
                    }
                ],
                temperature: 0,
                max_tokens: 10
            })
        });

        if (!response.ok) {
            throw new Error(`API returned status ${response.status}`);
        }

        const data = await response.json();
        const llmReply = data.choices[0].message.content.trim().toUpperCase();
        
        isCorrect = llmReply.startsWith("YES");
        evalMsg = isCorrect ? "Correct!" : "Incorrect paraphrase.";
        
    } catch (err) {
        console.error("Groq API error:", err);
        evalMsg = "Error evaluating. Try again.";
    }
    
    paraphraseInput.disabled = false;
    btnSubmit.disabled = false;
    
    if (isCorrect) {
        // Bonus points based on time
        const points = 10 + timeLeft;
        score += points;
        scoreDisplay.textContent = score;
        feedbackMessage.textContent = `${evalMsg} +${points} points`;
        feedbackMessage.className = 'feedback-message feedback-correct';
        await saveToFirestore(currentQuestion.highlight, userInput, true, currentQuestion.suggested);
    } else {
        feedbackMessage.textContent = evalMsg;
        feedbackMessage.className = 'feedback-message feedback-wrong';
        await saveToFirestore(currentQuestion.highlight, userInput, false, currentQuestion.suggested);
    }
    
    setTimeout(() => {
        nextQuestion();
    }, 2500);
}

btnSubmit.addEventListener('click', checkAnswer);
paraphraseInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        checkAnswer();
    }
});

// Firestore Functions
async function saveToFirestore(original, userPhrase, isCorrect, suggested) {
    try {
        await db.collection('submissions').add({
            original: original,
            userPhrase: userPhrase || '[No Answer]',
            status: isCorrect ? 'Correct' : 'Incorrect',
            suggested: suggested || '',
            timestamp: new Date(),
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
    } catch (err) {
        console.error("Error saving to Firestore:", err);
    }
}

async function clearAllSubmissions() {
    try {
        const snapshot = await db.collection('submissions').get();
        const batch = db.batch();
        
        snapshot.forEach(doc => {
            batch.delete(doc.ref);
        });
        
        await batch.commit();
        renderTable();
    } catch (err) {
        console.error("Error clearing submissions:", err);
    }
}

function renderTable() {
    try {
        db.collection('submissions')
            .orderBy('createdAt', 'desc')
            .limit(50)
            .onSnapshot(snapshot => {
                if (snapshot.empty) {
                    historyTableBody.innerHTML = `<tr><td colspan="5" style="text-align:center;">No submissions yet. Play the challenge!</td></tr>`;
                    return;
                }
                
                historyTableBody.innerHTML = snapshot.docs.map(doc => {
                    const data = doc.data();
                    const timestamp = data.createdAt ? data.createdAt.toDate().toLocaleString() : 'N/A';
                    return `
                        <tr>
                            <td>${data.original}</td>
                            <td>${data.userPhrase}</td>
                            <td class="${data.status === 'Correct' ? 'status-correct' : 'status-incorrect'}">${data.status}</td>
                            <td><span style="color: #10b981; font-weight: 600;">${data.suggested || '-'}</span></td>
                            <td style="color: rgba(255,255,255,0.5); font-size: 0.85rem;">${timestamp}</td>
                        </tr>
                    `;
                }).join('');
            });
    } catch (err) {
        console.error("Error rendering table:", err);
        historyTableBody.innerHTML = `<tr><td colspan="4" style="text-align:center; color: #ef4444;">Error loading submissions</td></tr>`;
    }
}
