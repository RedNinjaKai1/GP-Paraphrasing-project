const data = [
    {
        sentence: "He was very happy with the results of the final exam.",
        highlight: "very happy",
        answers: ["elated", "thrilled", "overjoyed", "delighted", "ecstatic"]
    },
    {
        sentence: "The project was completely finished ahead of schedule.",
        highlight: "completely finished",
        answers: ["completed", "done", "concluded", "accomplished"]
    },
    {
        sentence: "She is a really good singer.",
        highlight: "really good",
        answers: ["excellent", "talented", "outstanding", "exceptional", "superb"]
    },
    {
        sentence: "The weather was extremely bad during our vacation.",
        highlight: "extremely bad",
        answers: ["terrible", "awful", "dreadful", "horrible", "atrocious"]
    },
    {
        sentence: "They decided to cut down the expenses for the next quarter.",
        highlight: "cut down",
        answers: ["reduce", "decrease", "curtail", "lower"]
    }
];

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
    localStorage.removeItem('paraphraseHistory');
    renderTable();
});

// Game Logic
function startGame() {
    score = 0;
    scoreDisplay.textContent = score;
    switchView('game-view');
    nextQuestion();
}

function nextQuestion() {
    // Pick random question
    const randomIndex = Math.floor(Math.random() * data.length);
    currentQuestion = data[randomIndex];
    
    // Render sentence with highlight
    const parts = currentQuestion.sentence.split(currentQuestion.highlight);
    sentenceDisplay.innerHTML = `${parts[0]}<span class="highlight-word">${currentQuestion.highlight}</span>${parts[1]}`;
    
    paraphraseInput.value = '';
    feedbackMessage.textContent = '';
    feedbackMessage.className = 'feedback-message';
    paraphraseInput.focus();
    
    startTimer();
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

function handleTimeUp() {
    feedbackMessage.textContent = "Time's up!";
    feedbackMessage.className = 'feedback-message feedback-wrong';
    saveToHistory(currentQuestion.highlight, "", false);
    
    setTimeout(() => {
        nextQuestion();
    }, 2000);
}

function checkAnswer() {
    if (!currentQuestion || timeLeft <= 0) return;
    
    const userInput = paraphraseInput.value.trim().toLowerCase();
    if (!userInput) return;
    
    clearInterval(timerInterval);
    
    const isCorrect = currentQuestion.answers.includes(userInput);
    
    if (isCorrect) {
        // Bonus points based on time
        const points = 10 + timeLeft;
        score += points;
        scoreDisplay.textContent = score;
        feedbackMessage.textContent = `Correct! +${points} points`;
        feedbackMessage.className = 'feedback-message feedback-correct';
        saveToHistory(currentQuestion.highlight, userInput, true);
    } else {
        feedbackMessage.textContent = `Incorrect. Accepted: ${currentQuestion.answers.join(', ')}`;
        feedbackMessage.className = 'feedback-message feedback-wrong';
        saveToHistory(currentQuestion.highlight, userInput, false);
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

// Database / History
function saveToHistory(original, userPhrase, isCorrect) {
    const history = JSON.parse(localStorage.getItem('paraphraseHistory')) || [];
    history.unshift({
        original,
        userPhrase: userPhrase || '[No Answer]',
        status: isCorrect ? 'Correct' : 'Incorrect',
        timestamp: new Date().toLocaleString()
    });
    
    // Keep last 50
    if (history.length > 50) history.pop();
    
    localStorage.setItem('paraphraseHistory', JSON.stringify(history));
}

function renderTable() {
    const history = JSON.parse(localStorage.getItem('paraphraseHistory')) || [];
    
    if (history.length === 0) {
        historyTableBody.innerHTML = `<tr><td colspan="4" style="text-align:center;">No history yet. Play the challenge!</td></tr>`;
        return;
    }
    
    historyTableBody.innerHTML = history.map(item => `
        <tr>
            <td>${item.original}</td>
            <td>${item.userPhrase}</td>
            <td class="${item.status === 'Correct' ? 'status-correct' : 'status-incorrect'}">${item.status}</td>
            <td style="color: rgba(255,255,255,0.5); font-size: 0.85rem;">${item.timestamp}</td>
        </tr>
    `).join('');
}
