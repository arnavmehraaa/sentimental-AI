/* ================================================================
   AI Sentiment Analyzer — Voice Input Module
   ================================================================
   Uses the Web Speech API (SpeechRecognition) to enable dictation
   into the textarea. Provides visual feedback via CSS classes and
   gracefully degrades when the API is unavailable.
   ================================================================ */

// ─── State ───────────────────────────────────────────────────────
let recognition = null;
let isRecording  = false;

// ─── DOM References (resolved lazily in init) ────────────────────
let voiceBtn  = null;
let textInput = null;

// ================================================================
//  INITIALISATION
// ================================================================

/**
 * Set up the SpeechRecognition instance and wire event handlers.
 * Should be called once on page load (from app.js).
 */
function initVoiceInput() {
    voiceBtn  = document.getElementById('voiceBtn');
    textInput = document.getElementById('textInput');

    // Feature detection
    const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        // Gracefully disable voice input
        if (voiceBtn) {
            voiceBtn.disabled = true;
            voiceBtn.title    = 'Voice input is not supported in this browser';
            voiceBtn.style.opacity = '0.4';
            voiceBtn.style.cursor  = 'not-allowed';
        }
        console.warn('[Voice] SpeechRecognition API not available.');
        return;
    }

    // Create instance
    recognition = new SpeechRecognition();
    recognition.lang            = 'en-US';
    recognition.continuous      = false;
    recognition.interimResults  = true;
    recognition.maxAlternatives = 1;

    // ── Event: result ────────────────────────────────────────────
    recognition.onresult = (event) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
        }

        if (textInput) {
            textInput.value = transcript;
            // Trigger char count update
            if (typeof updateCharCount === 'function') updateCharCount();
        }
    };

    // ── Event: error ─────────────────────────────────────────────
    recognition.onerror = (event) => {
        console.error('[Voice] Error:', event.error);

        const messages = {
            'no-speech':        'No speech detected. Try again.',
            'audio-capture':    'Microphone not found or not accessible.',
            'not-allowed':      'Microphone permission denied. Please allow access.',
            'network':          'Network error during voice recognition.',
            'aborted':          'Voice input cancelled.',
        };

        const msg = messages[event.error] || `Voice error: ${event.error}`;
        if (typeof showToast === 'function') showToast(msg, 'error');

        stopRecordingState();
    };

    // ── Event: end ───────────────────────────────────────────────
    recognition.onend = () => {
        stopRecordingState();
    };

    // ── Event: speechstart (optional visual cue) ─────────────────
    recognition.onspeechstart = () => {
        // Could pulse the button or change colour
    };
}

// ================================================================
//  TOGGLE VOICE INPUT
// ================================================================

/**
 * Start or stop voice recording.
 */
function toggleVoiceInput() {
    if (!recognition) {
        if (typeof showToast === 'function') {
            showToast('Voice input is not supported in this browser.', 'error');
        }
        return;
    }

    if (isRecording) {
        // Stop
        recognition.stop();
        stopRecordingState();
    } else {
        // Start
        try {
            recognition.start();
            startRecordingState();
        } catch (err) {
            // Already started (can happen on rapid clicks)
            console.warn('[Voice] Recognition already active:', err);
        }
    }
}

// ================================================================
//  RECORDING STATE HELPERS
// ================================================================

function startRecordingState() {
    isRecording = true;
    if (voiceBtn) {
        voiceBtn.classList.add('recording');
        voiceBtn.setAttribute('aria-label', 'Stop recording');
        voiceBtn.title = 'Click to stop recording';
    }
}

function stopRecordingState() {
    isRecording = false;
    if (voiceBtn) {
        voiceBtn.classList.remove('recording');
        voiceBtn.setAttribute('aria-label', 'Voice input');
        voiceBtn.title = 'Click to dictate text';
    }
}

// ─── Expose globally ─────────────────────────────────────────────
window.initVoiceInput   = initVoiceInput;
window.toggleVoiceInput = toggleVoiceInput;
