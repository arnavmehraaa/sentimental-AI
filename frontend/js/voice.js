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
    recognition.lang            = navigator.language || 'en-US';
    recognition.continuous      = false;
    recognition.interimResults  = true;
    recognition.maxAlternatives = 1;

    // ── Event: result ────────────────────────────────────────────
    recognition.onresult = (event) => {
        const transcript = Array.from(
            { length: event.results.length },
            (_, index) => event.results[index][0].transcript.trim()
        )
            .filter(Boolean)
            .join(' ')
            .replace(/\s+([,.!?;:])/g, '$1');

        if (textInput) {
            textInput.value = transcript;
            textInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
    };

    // ── Event: error ─────────────────────────────────────────────
    recognition.onerror = (event) => {
        console.error('[Voice] Error:', event.error);

        const isVsCodeBrowser = /\bCode\/.*Electron/i.test(navigator.userAgent);
        const messages = {
            'no-speech':        'No speech detected. Try again.',
            'audio-capture':    'Microphone not found or not accessible.',
            'not-allowed':      'Microphone permission denied. Please allow access.',
            'service-not-allowed': 'Microphone permission denied. Please allow access.',
            'network': isVsCodeBrowser
                ? 'Voice recognition is unavailable in the VS Code browser. Run the app and open http://localhost:8000 in desktop Chrome or Edge.'
                : 'The browser speech-recognition service could not be reached. This can happen even when you are online; try desktop Chrome or Edge and check whether a VPN or firewall blocks its speech service.',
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
            stopRecordingState();
            console.error('[Voice] Unable to start recognition:', err);
            const detail = err instanceof Error ? ` ${err.message}` : '';
            if (typeof showToast === 'function') {
                showToast(`Unable to start voice input.${detail}`, 'error');
            }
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
