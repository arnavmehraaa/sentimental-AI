/* ================================================================
   AI Sentiment Analyzer — Main Application Logic
   ================================================================
   Handles: API calls, result rendering, history management,
   theme toggling, toast notifications, and all event wiring.
   ================================================================ */

// ─── DOM Element References ──────────────────────────────────────
const $  = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const DOM = {
    // Analyzer
    textInput:      $('#textInput'),
    charCount:      $('#charCount'),
    analyzeBtn:     $('#analyzeBtn'),
    voiceBtn:       $('#voiceBtn'),
    loadingOverlay: $('#loadingOverlay'),

    // Result card
    resultCard:       $('#resultCard'),
    sentimentLabel:   $('#sentimentLabel'),
    confidenceRing:   $('#confidenceRing'),
    ringFill:         $('#ringFill'),
    confidenceScore:  $('#confidenceScore'),
    resultTimestamp:  $('#resultTimestamp'),

    // VADER scores
    vaderCompound:    $('#vaderCompound'),
    vaderCompoundVal: $('#vaderCompoundVal'),
    vaderPos:         $('#vaderPos'),
    vaderPosVal:      $('#vaderPosVal'),
    vaderNeg:         $('#vaderNeg'),
    vaderNegVal:      $('#vaderNegVal'),
    vaderNeu:         $('#vaderNeu'),
    vaderNeuVal:      $('#vaderNeuVal'),

    // Transformer scores
    transformerLabel: $('#transformerLabel'),
    transformerBar:   $('#transformerBar'),
    transformerScore: $('#transformerScore'),

    // History
    historyBody:     $('#historyBody'),
    historyCount:    $('#historyCount'),
    emptyState:      $('#emptyState'),
    exportCsvBtn:    $('#exportCsvBtn'),
    clearHistoryBtn: $('#clearHistoryBtn'),

    // Analytics
    totalAnalyses:  $('#totalAnalyses'),
    avgConfidence:  $('#avgConfidence'),
    mostCommon:     $('#mostCommon'),

    // Theme
    themeToggle: $('#themeToggle'),

    // Nav
    navLinks: $$('.nav-link'),

    // Toast
    toastContainer: $('#toastContainer'),
};

// ─── Application State ───────────────────────────────────────────
let historyData = [];
const API_BASE_URL = window.location.protocol === 'file:'
    ? 'http://localhost:8000'
    : window.location.origin;

// ================================================================
//  INITIALISATION
// ================================================================
document.addEventListener('DOMContentLoaded', initApp);

function initApp() {
    loadTheme();
    loadHistory();
    setupEventListeners();

    // Initialise sub-modules
    if (typeof initCharts === 'function')     initCharts();
    if (typeof initVoiceInput === 'function') initVoiceInput();
}

// ================================================================
//  EVENT LISTENERS
// ================================================================
function setupEventListeners() {
    // Analyze
    DOM.analyzeBtn.addEventListener('click', analyzeSentiment);

    // Textarea
    DOM.textInput.addEventListener('input', updateCharCount);
    DOM.textInput.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            analyzeSentiment();
        }
    });

    // Voice
    DOM.voiceBtn.addEventListener('click', () => {
        if (typeof toggleVoiceInput === 'function') toggleVoiceInput();
    });

    // Theme
    DOM.themeToggle.addEventListener('click', toggleTheme);

    // Navigation — smooth scroll + active state
    DOM.navLinks.forEach((link) => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const sectionId = link.getAttribute('data-section');
            scrollToSection(sectionId);
            setActiveNav(link);
        });
    });

    // History actions
    DOM.exportCsvBtn.addEventListener('click', exportCSV);
    DOM.clearHistoryBtn.addEventListener('click', clearHistory);
}

// ================================================================
//  THEME MANAGEMENT
// ================================================================
function loadTheme() {
    const saved = localStorage.getItem('sentimentai-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('sentimentai-theme', next);
}

// ================================================================
//  NAVIGATION
// ================================================================
function scrollToSection(sectionId) {
    const section = document.getElementById(sectionId);
    if (section) section.scrollIntoView({ behavior: 'smooth' });
}

function setActiveNav(activeLink) {
    DOM.navLinks.forEach((l) => l.classList.remove('active'));
    activeLink.classList.add('active');
}

// ================================================================
//  CHARACTER COUNTER
// ================================================================
function updateCharCount() {
    const len = DOM.textInput.value.length;
    DOM.charCount.textContent = `${len.toLocaleString()} / 5,000`;

    DOM.charCount.classList.remove('warning', 'danger');
    if (len > 4500) DOM.charCount.classList.add('danger');
    else if (len > 4000) DOM.charCount.classList.add('warning');
}

// ================================================================
//  ANALYZE SENTIMENT
// ================================================================
async function analyzeSentiment() {
    const text = DOM.textInput.value.trim();
    if (!text) {
        showToast('Please enter some text to analyze.', 'error');
        DOM.textInput.focus();
        return;
    }

    // Prevent rapid re-submits by disabling briefly (debounce)
    if (DOM.analyzeBtn.dataset.busy === '1') return;
    DOM.analyzeBtn.dataset.busy = '1';
    setTimeout(() => { DOM.analyzeBtn.dataset.busy = '0'; }, 1200);

    // Show loading state
    setAnalyzeLoading(true);

    try {
        const response = await fetch(`${API_BASE_URL}/api/analyze`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
        });

        if (!response.ok) {
            const errBody = await response.json().catch(() => ({}));
            throw new Error(errBody.detail || `Server error (${response.status})`);
        }

        const data = await response.json();
        displayResult(data);
        showToast('Analysis complete!', 'success');

        // Refresh history & analytics
        await loadHistory();

        // Focus the result card for keyboard users
        if (DOM.resultCard) DOM.resultCard.focus();

    } catch (err) {
        console.error('Analysis failed:', err);
        showToast(err.message || 'Analysis failed. Please try again.', 'error');
    } finally {
        setAnalyzeLoading(false);
    }
}

function setAnalyzeLoading(loading) {
    DOM.analyzeBtn.classList.toggle('loading', loading);
    DOM.analyzeBtn.disabled = loading;
    if (loading) {
        DOM.analyzeBtn.classList.add('pressed');
    } else {
        DOM.analyzeBtn.classList.remove('pressed');
    }
}

// ================================================================
//  DISPLAY RESULT
// ================================================================
function displayResult(data) {
    // Un-hide and animate
    DOM.resultCard.classList.remove('hidden');
    DOM.resultCard.classList.remove('animate-in');
    // Force reflow for re-triggering animation
    void DOM.resultCard.offsetWidth;
    DOM.resultCard.classList.add('animate-in');

    // Sentiment badge
    const sentiment = (data.sentiment || '').toLowerCase();
    DOM.sentimentLabel.textContent = capitalize(sentiment);
    DOM.sentimentLabel.className = 'sentiment-badge ' + mapSentimentClass(sentiment);

    // Confidence ring
    const confidence = Math.round((data.confidence || 0) * 100);
    animateConfidenceRing(confidence);

    // VADER scores
    const vader = data.vader_scores || {};
    setScoreBar(DOM.vaderCompound, DOM.vaderCompoundVal, vader.compound, true);
    setScoreBar(DOM.vaderPos, DOM.vaderPosVal, vader.pos);
    setScoreBar(DOM.vaderNeg, DOM.vaderNegVal, vader.neg);
    setScoreBar(DOM.vaderNeu, DOM.vaderNeuVal, vader.neu);

    // Transformer scores
    const transformer = data.transformer_scores || {};
    DOM.transformerLabel.textContent = capitalize(transformer.label || '—');
    DOM.transformerLabel.className = 'score-value transformer-label ' + mapSentimentClass((transformer.label || '').toLowerCase());
    setScoreBar(DOM.transformerBar, DOM.transformerScore, transformer.score);

    // Timestamp
    DOM.resultTimestamp.textContent = formatDate(data.timestamp || new Date().toISOString());
}

/**
 * Set a score bar width + value text.
 * @param {HTMLElement} barEl   – the .score-bar element
 * @param {HTMLElement} valEl   – the .score-value element
 * @param {number}      value  – raw value (0-1 or -1 to 1 for compound)
 * @param {boolean}     isCompound – if true, normalise from [-1,1] to [0,100]
 */
function setScoreBar(barEl, valEl, value, isCompound = false) {
    if (value == null) {
        if (valEl) valEl.textContent = '—';
        if (barEl) barEl.style.width = '0%';
        return;
    }
    const display = value.toFixed(3);
    if (valEl) valEl.textContent = display;

    let pct;
    if (isCompound) {
        pct = ((value + 1) / 2) * 100; // map -1..1 → 0..100
    } else {
        pct = value * 100;
    }
    // Use requestAnimationFrame so the browser paints 0 first
    if (barEl) {
        barEl.style.width = '0%';
        requestAnimationFrame(() => {
            barEl.style.width = Math.max(0, Math.min(100, pct)) + '%';
        });
    }
}

function mapSentimentClass(sentiment) {
    if (!sentiment) return '';
    const s = sentiment.toLowerCase();
    if (s.includes('pos')) return 'positive';
    if (s.includes('neg')) return 'negative';
    return 'neutral';
}

// ─── Confidence Ring Animation ───────────────────────────────────
function animateConfidenceRing(percentage) {
    const circumference = 2 * Math.PI * 52; // r=52
    const offset = circumference - (circumference * percentage) / 100;

    // Reset to full offset first
    DOM.ringFill.style.transition = 'none';
    DOM.ringFill.style.strokeDasharray = circumference;
    DOM.ringFill.style.strokeDashoffset = circumference;

    // Force reflow
    void DOM.ringFill.offsetWidth;

    // Animate to target
    DOM.ringFill.style.transition = 'stroke-dashoffset 1.2s cubic-bezier(0.4, 0, 0.2, 1)';
    DOM.ringFill.style.strokeDashoffset = offset;

    // Animate number counting up
    animateCountUp(DOM.confidenceScore, 0, percentage, 1000, '%');

    // ARIA
    DOM.confidenceRing.setAttribute('aria-valuenow', percentage);
}

function animateCountUp(el, from, to, duration, suffix = '') {
    const start = performance.now();
    function step(now) {
        const elapsed = now - start;
        const progress = Math.min(elapsed / duration, 1);
        // Ease-out
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(from + (to - from) * eased);
        el.textContent = current + suffix;
        if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}

// ================================================================
//  HISTORY MANAGEMENT
// ================================================================
async function loadHistory() {
    try {
        const response = await fetch(`${API_BASE_URL}/api/history`);
        if (!response.ok) throw new Error('Failed to load history');
        historyData = await response.json();
    } catch {
        // If API unavailable, try to work with what we have
        historyData = historyData || [];
    }

    renderHistoryTable(historyData);
    updateAnalytics(historyData);

    // Update charts
    if (typeof updateCharts === 'function') updateCharts(historyData);
}

function renderHistoryTable(items) {
    DOM.historyCount.textContent = items.length;

    if (!items.length) {
        DOM.historyBody.innerHTML = '';
        DOM.emptyState.classList.remove('hidden-state');
        return;
    }

    DOM.emptyState.classList.add('hidden-state');

    const rows = items.map((item, i) => {
        const sentiment = (item.sentiment || '').toLowerCase();
        const badgeClass = mapSentimentClass(sentiment);
        const truncated = truncateText(item.text || '', 50);
        const conf = item.confidence != null ? (item.confidence * 100).toFixed(1) + '%' : '—';
        const date = formatDate(item.timestamp);

        return `
            <tr>
                <td>${items.length - i}</td>
                <td><span class="text-truncate" title="${escapeHtml(item.text)}">${escapeHtml(truncated)}</span></td>
                <td><span class="sentiment-badge ${badgeClass}" style="font-size:0.8rem;padding:4px 14px;">${capitalize(sentiment)}</span></td>
                <td>${conf}</td>
                <td>${date}</td>
                <td>
                    <button class="delete-btn" onclick="deleteHistoryItem('${item.id}')" aria-label="Delete entry" title="Delete">
                        🗑️
                    </button>
                </td>
            </tr>
        `;
    }).join('');

    DOM.historyBody.innerHTML = rows;
}

async function deleteHistoryItem(id) {
    try {
        const response = await fetch(`${API_BASE_URL}/api/history/${id}`, { method: 'DELETE' });
        if (!response.ok) throw new Error('Delete failed');
        showToast('Entry deleted.', 'info');
        await loadHistory();
    } catch (err) {
        showToast('Failed to delete entry.', 'error');
    }
}

async function clearHistory() {
    if (!historyData.length) {
        showToast('History is already empty.', 'info');
        return;
    }

    const confirmed = confirm('Clear all analysis history? This cannot be undone.');
    if (!confirmed) return;

    try {
        const response = await fetch(`${API_BASE_URL}/api/history`, { method: 'DELETE' });
        if (!response.ok) throw new Error('Clear failed');
        showToast('History cleared.', 'info');
        await loadHistory();
    } catch (err) {
        showToast('Failed to clear history.', 'error');
    }
}

async function exportCSV() {
    if (!historyData.length) {
        showToast('No history to export.', 'info');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/api/history/export`);
        if (!response.ok) throw new Error('Export failed');

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sentiment_history_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        showToast('CSV exported successfully!', 'success');
    } catch (err) {
        showToast('Failed to export CSV.', 'error');
    }
}

// ================================================================
//  ANALYTICS
// ================================================================
function updateAnalytics(items) {
    DOM.totalAnalyses.textContent = items.length;

    if (items.length === 0) {
        DOM.avgConfidence.textContent = '0%';
        DOM.mostCommon.textContent = '—';
        return;
    }

    // Average confidence
    const confidences = items.map(i => i.confidence || 0);
    const avg = confidences.reduce((a, b) => a + b, 0) / confidences.length;
    DOM.avgConfidence.textContent = (avg * 100).toFixed(1) + '%';

    // Most common sentiment
    const counts = {};
    items.forEach(i => {
        const s = (i.sentiment || 'unknown').toLowerCase();
        counts[s] = (counts[s] || 0) + 1;
    });
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    DOM.mostCommon.textContent = capitalize(sorted[0][0]);
}

// ================================================================
//  TOAST NOTIFICATIONS
// ================================================================
function showToast(message, type = 'info') {
    const icons = {
        success: '✅',
        error:   '❌',
        info:    'ℹ️',
    };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <span class="toast-icon">${icons[type] || icons.info}</span>
        <span>${escapeHtml(message)}</span>
    `;

    DOM.toastContainer.appendChild(toast);

    // Auto-dismiss
    const timer = setTimeout(() => dismissToast(toast), 3500);

    // Click to dismiss
    toast.addEventListener('click', () => {
        clearTimeout(timer);
        dismissToast(toast);
    });
}

function dismissToast(toast) {
    toast.classList.add('toast-exit');
    toast.addEventListener('animationend', () => toast.remove());
}

// ================================================================
//  UTILITY FUNCTIONS
// ================================================================
function formatDate(isoString) {
    try {
        const d = new Date(isoString);
        return d.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return isoString || '—';
    }
}

function truncateText(text, maxLen) {
    if (text.length <= maxLen) return text;
    return text.slice(0, maxLen) + '…';
}

function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// Expose globals needed by other modules / inline handlers
window.deleteHistoryItem = deleteHistoryItem;
window.showToast = showToast;
window.updateCharCount = updateCharCount;
