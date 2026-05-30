/* ================================================================
   AI Sentiment Analyzer — Chart.js Analytics Module
   ================================================================
   Manages the Sentiment Distribution (doughnut) and Confidence
   Trend (line) charts with dark-mode-aware styling and smooth
   animated updates.
   ================================================================ */

// ─── Chart Instances ─────────────────────────────────────────────
let sentimentChartInstance  = null;
let confidenceChartInstance = null;

// ─── Color Palette ───────────────────────────────────────────────
const CHART_COLORS = {
    positive: '#10b981',
    negative: '#ef4444',
    neutral:  '#f59e0b',
    purple:   '#7c3aed',
    cyan:     '#06b6d4',
    grid:     'rgba(255, 255, 255, 0.06)',
    gridLight:'rgba(0, 0, 0, 0.06)',
    text:     '#8888aa',
    textLight:'#64748b',
};

// ================================================================
//  INITIALISATION
// ================================================================

/**
 * Initialise both charts. Called once from app.js on DOMContentLoaded.
 */
function initCharts() {
    setChartDefaults();
    createSentimentChart();
    createConfidenceChart();
}

/**
 * Apply global Chart.js defaults for a dark-mode-first design.
 */
function setChartDefaults() {
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';

    Chart.defaults.color          = isDark ? CHART_COLORS.text : CHART_COLORS.textLight;
    Chart.defaults.borderColor    = isDark ? CHART_COLORS.grid : CHART_COLORS.gridLight;
    Chart.defaults.font.family    = "'Inter', sans-serif";
    Chart.defaults.font.size      = 12;
    Chart.defaults.font.weight    = '500';
    Chart.defaults.responsive     = true;
    Chart.defaults.maintainAspectRatio = true;
    Chart.defaults.animation.duration  = 800;
    Chart.defaults.animation.easing    = 'easeOutQuart';
}

// ================================================================
//  SENTIMENT DISTRIBUTION — Doughnut Chart
// ================================================================
function createSentimentChart() {
    const ctx = document.getElementById('sentimentChart');
    if (!ctx) return;

    sentimentChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Positive', 'Negative', 'Neutral'],
            datasets: [{
                data: [0, 0, 0],
                backgroundColor: [
                    CHART_COLORS.positive,
                    CHART_COLORS.negative,
                    CHART_COLORS.neutral,
                ],
                borderColor: 'transparent',
                borderWidth: 0,
                hoverBorderColor: '#ffffff',
                hoverBorderWidth: 2,
                hoverOffset: 8,
                spacing: 3,
            }],
        },
        options: {
            cutout: '72%',
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        padding: 20,
                        usePointStyle: true,
                        pointStyleWidth: 10,
                        font: { size: 12, weight: '500' },
                    },
                },
                tooltip: {
                    backgroundColor: 'rgba(10, 10, 26, 0.9)',
                    titleFont: { weight: '600' },
                    bodyFont: { size: 13 },
                    padding: 12,
                    cornerRadius: 8,
                    displayColors: true,
                    callbacks: {
                        label(ctx) {
                            const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                            const pct = total ? ((ctx.raw / total) * 100).toFixed(1) : 0;
                            return ` ${ctx.label}: ${ctx.raw} (${pct}%)`;
                        },
                    },
                },
            },
        },
    });
}

// ================================================================
//  CONFIDENCE TREND — Line Chart
// ================================================================
function createConfidenceChart() {
    const ctx = document.getElementById('confidenceChart');
    if (!ctx) return;

    // Build gradient fill
    const context2d = ctx.getContext('2d');
    const gradientFill = context2d.createLinearGradient(0, 0, 0, 280);
    gradientFill.addColorStop(0, 'rgba(124, 58, 237, 0.35)');
    gradientFill.addColorStop(0.6, 'rgba(124, 58, 237, 0.08)');
    gradientFill.addColorStop(1, 'rgba(124, 58, 237, 0)');

    confidenceChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Confidence',
                data: [],
                fill: true,
                backgroundColor: gradientFill,
                borderColor: CHART_COLORS.purple,
                borderWidth: 2.5,
                tension: 0.4,
                pointBackgroundColor: CHART_COLORS.purple,
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 7,
                pointHoverBackgroundColor: CHART_COLORS.cyan,
                pointHoverBorderWidth: 2,
            }],
        },
        options: {
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    ticks: {
                        callback: (v) => v + '%',
                        stepSize: 25,
                    },
                    grid: {
                        drawBorder: false,
                    },
                },
                x: {
                    grid: {
                        display: false,
                    },
                    ticks: {
                        maxRotation: 0,
                        autoSkip: true,
                        maxTicksLimit: 10,
                    },
                },
            },
            plugins: {
                legend: {
                    display: false,
                },
                tooltip: {
                    backgroundColor: 'rgba(10, 10, 26, 0.9)',
                    titleFont: { weight: '600' },
                    bodyFont: { size: 13 },
                    padding: 12,
                    cornerRadius: 8,
                    callbacks: {
                        label(ctx) {
                            return ` Confidence: ${ctx.raw.toFixed(1)}%`;
                        },
                    },
                },
            },
            interaction: {
                intersect: false,
                mode: 'index',
            },
        },
    });
}

// ================================================================
//  UPDATE CHARTS
// ================================================================

/**
 * Update both charts with fresh history data.
 * @param {Array} historyItems – array of analysis history objects
 */
function updateCharts(historyItems) {
    if (!historyItems || !historyItems.length) {
        // Reset to empty
        if (sentimentChartInstance) {
            sentimentChartInstance.data.datasets[0].data = [0, 0, 0];
            sentimentChartInstance.update();
        }
        if (confidenceChartInstance) {
            confidenceChartInstance.data.labels = [];
            confidenceChartInstance.data.datasets[0].data = [];
            confidenceChartInstance.update();
        }
        return;
    }

    // ── Sentiment Distribution ───────────────────────────────────
    if (sentimentChartInstance) {
        const counts = { positive: 0, negative: 0, neutral: 0 };

        historyItems.forEach((item) => {
            const s = (item.sentiment || '').toLowerCase();
            if (s.includes('pos'))      counts.positive++;
            else if (s.includes('neg')) counts.negative++;
            else                        counts.neutral++;
        });

        sentimentChartInstance.data.datasets[0].data = [
            counts.positive,
            counts.negative,
            counts.neutral,
        ];
        sentimentChartInstance.update('active');
    }

    // ── Confidence Trend (last 20 entries, oldest → newest) ──────
    if (confidenceChartInstance) {
        // Take last 20, reversed so chronological order
        const recent = historyItems.slice(-20);
        const labels = recent.map((item, i) => {
            try {
                const d = new Date(item.timestamp);
                return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            } catch {
                return `#${i + 1}`;
            }
        });
        const data = recent.map((item) => (item.confidence || 0) * 100);

        confidenceChartInstance.data.labels = labels;
        confidenceChartInstance.data.datasets[0].data = data;
        confidenceChartInstance.update('active');
    }

    // Refresh defaults in case theme changed
    setChartDefaults();
}

// ================================================================
//  CLEANUP
// ================================================================

/**
 * Destroy chart instances (useful for SPA teardown).
 */
function destroyCharts() {
    if (sentimentChartInstance)  { sentimentChartInstance.destroy();  sentimentChartInstance  = null; }
    if (confidenceChartInstance) { confidenceChartInstance.destroy(); confidenceChartInstance = null; }
}

// Expose globally for app.js
window.initCharts   = initCharts;
window.updateCharts = updateCharts;
window.destroyCharts = destroyCharts;
