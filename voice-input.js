/* ==========================================================================
   Swagato Bag — Voice-to-Entry Dictation Helper (Web Speech API)
   Automatically attaches subtle microphone buttons next to bench inputs
   marked with [data-voice] or known note fields (#tempNote, #shReruns, etc.).
   Gracefully hides itself if SpeechRecognition is unsupported.
   ========================================================================== */
(function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;

  const SELECTORS = '[data-voice], #tempNote, #shReruns, #shCallbacks, #shNotes, #hoNote, #callClinician, #qa_t_note';

  function attachVoiceBtn(el) {
    if (!el || el.dataset.voiceReady) return;
    el.dataset.voiceReady = '1';

    const wrap = el.parentElement;
    if (!wrap) return;
    const label = wrap.querySelector('label');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'voice-mic-btn';
    btn.title = 'Dictate text (en-IN)';
    btn.setAttribute('aria-label', 'Voice dictation');
    btn.innerHTML = '<i class="fa-solid fa-microphone"></i>';

    let rec = null;
    let listening = false;

    btn.addEventListener('click', () => {
      if (listening && rec) {
        try { rec.stop(); } catch (e) {}
        return;
      }
      rec = new SR();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        listening = true;
        btn.classList.add('listening');
        btn.innerHTML = '<i class="fa-solid fa-circle-stop"></i>';
      };
      rec.onresult = (ev) => {
        const text = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : '';
        if (text) {
          el.value = el.value ? (el.value.trimEnd() + ' ' + text) : text;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
      };
      rec.onerror = () => {
        listening = false;
        btn.classList.remove('listening');
        btn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
      };
      rec.onend = () => {
        listening = false;
        btn.classList.remove('listening');
        btn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
      };
      try { rec.start(); } catch (e) {}
    });

    if (label) {
      label.style.display = 'inline-flex';
      label.style.alignItems = 'center';
      label.style.gap = '0.4rem';
      label.appendChild(btn);
    } else {
      wrap.appendChild(btn);
    }
  }

  function scan() {
    document.querySelectorAll(SELECTORS).forEach(attachVoiceBtn);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan);
  else scan();
})();
