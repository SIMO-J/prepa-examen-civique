(() => {
  'use strict';
  const STORAGE_KEY = 'civique-revision-v2';
  const BANKS = {
    cr: { name: 'Carte de résident', short: 'CR', file: 'data/questions-cr.json' },
    csp: { name: 'Carte de séjour pluriannuelle', short: 'CSP', file: 'data/questions-csp.json' },
    nat: { name: 'Nationalité française', short: 'NAT', file: 'data/questions-nat.json' }
  };
  const $ = id => document.getElementById(id);
  const views = ['home', 'quiz', 'result', 'history', 'mistakes', 'settings'];
  let banks = {};
  let selectedBank = 'cr';
  let data = loadData();
  let session = null;
  let timerInterval = null;
  let secondsLeft = 45 * 60;
  let latestSessionId = null;
  let selectedHistoryId = null;

  function blankData() { return { version: 2, questions: { cr: {}, csp: {}, nat: {} }, sessions: [] }; }
  function loadData() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!parsed || typeof parsed !== 'object') return blankData();
      return { ...blankData(), ...parsed, questions: { ...blankData().questions, ...(parsed.questions || {}) }, sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [] };
    } catch { return blankData(); }
  }
  function saveData() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch (error) { alert('Le navigateur ne peut pas enregistrer davantage de données. Exportez une sauvegarde et libérez de l’espace.'); }
  }
  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
  }
  function shuffle(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function showView(name) {
    views.forEach(view => $('view-' + view).classList.toggle('hidden', view !== name));
    document.querySelectorAll('.nav-link').forEach(button => button.classList.toggle('active', button.dataset.view === name));
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function bankQuestions(bankId = selectedBank) { return banks[bankId]?.questions || []; }
  function questionState(bankId, qid) {
    if (!data.questions[bankId]) data.questions[bankId] = {};
    if (!data.questions[bankId][qid]) data.questions[bankId][qid] = { attempts: 0, correct: 0, wrong: 0, needsReview: false };
    return data.questions[bankId][qid];
  }
  function allQuestionStates(bankId) { return Object.values(data.questions[bankId] || {}); }
  function setSelectedBank(bankId) {
    if (!BANKS[bankId]) return;
    selectedBank = bankId;
    document.querySelectorAll('.bank-card').forEach(card => card.classList.toggle('selected', card.dataset.bank === bankId));
    renderHome();
  }
  function renderHome() {
    const questions = bankQuestions();
    const themes = [...new Set(questions.map(q => q.theme))];
    const themeSelect = $('themeSelect');
    const currentTheme = themeSelect.value;
    themeSelect.innerHTML = '<option value="">Tous les thèmes</option>' + themes.map(theme => `<option value="${escapeHTML(theme)}">${escapeHTML(theme)}</option>`).join('');
    if (themes.includes(currentTheme)) themeSelect.value = currentTheme;
    const states = allQuestionStates(selectedBank);
    const seen = states.filter(s => s.attempts > 0).length;
    const attempts = states.reduce((sum, s) => sum + s.correct + s.wrong, 0);
    const correct = states.reduce((sum, s) => sum + s.correct, 0);
    const mistakes = states.filter(s => s.needsReview).length;
    const sessions = data.sessions.filter(s => s.bankId === selectedBank).length;
    $('statSeen').textContent = seen;
    $('statAccuracy').textContent = attempts ? Math.round(correct / attempts * 100) + '%' : '—';
    $('statMistakes').textContent = mistakes;
    $('statSessions').textContent = sessions;
    $('progressFill').style.width = (questions.length ? seen / questions.length * 100 : 0) + '%';
    $('progressCaption').textContent = seen ? `${seen} question${seen > 1 ? 's' : ''} déjà travaillée${seen > 1 ? 's' : ''} sur ${questions.length}.` : 'Commencez une séance pour suivre votre progression.';
    $('themeOverview').innerHTML = themes.map(theme => {
      const count = questions.filter(q => q.theme === theme).length;
      const done = questions.filter(q => q.theme === theme && questionState(selectedBank, q.id).attempts > 0).length;
      return `<div class="theme-item"><span>${escapeHTML(theme)}</span><strong>${done}<small style="font-size:11px;color:var(--muted);font-weight:500"> / ${count}</small></strong></div>`;
    }).join('');
  }
  function availableQuestions() {
    const theme = $('themeSelect').value;
    return bankQuestions().filter(q => !theme || q.theme === theme);
  }
  function startSession(mode, sourceQuestions = null) {
    stopTimer();
    let pool = sourceQuestions || availableQuestions();
    if (mode === 'unseen') pool = pool.filter(q => questionState(selectedBank, q.id).attempts === 0);
    if (mode === 'mistakes') pool = pool.filter(q => questionState(selectedBank, q.id).needsReview);
    if (!pool.length) {
      alert(mode === 'mistakes' ? 'Aucune question à revoir dans cette banque.' : mode === 'unseen' ? 'Toutes les questions de cette sélection ont déjà été travaillées.' : 'Aucune question disponible dans cette sélection.');
      return;
    }
    let count;
    if (mode === 'exam') count = Math.min(40, pool.length);
    else if (mode === 'mistakes') count = pool.length;
    else if (mode === 'unseen') count = Math.min(10, pool.length);
    else count = $('questionCount').value === 'all' ? pool.length : Math.min(Number($('questionCount').value), pool.length);
    const chosen = shuffle(pool).slice(0, count);
    session = {
      id: makeId(), bankId: selectedBank, mode, startedAt: new Date().toISOString(),
      durationSeconds: mode === 'exam' ? 45 * 60 : null, index: 0,
      items: chosen.map(q => ({ q, options: shuffle(q.options), selectedIndex: null, submitted: false }))
    };
    $('quizMode').textContent = ({ practice: 'Entraînement', unseen: 'Questions jamais vues', mistakes: 'Révision des erreurs', exam: 'Simulation d’examen' })[mode];
    $('timer').classList.toggle('hidden', mode !== 'exam');
    $('submitAnswer').classList.toggle('hidden', mode === 'exam');
    $('nextQuestion').classList.remove('hidden');
    $('finishExam').classList.toggle('hidden', mode !== 'exam');
    $('navigatorHint').textContent = mode === 'exam' ? 'Vous pouvez modifier vos choix et revenir sur chaque question jusqu’à la fin.' : 'La navigation permet de relire les questions déjà validées.';
    $('answerInstruction').textContent = mode === 'exam' ? 'Sélectionnez une réponse. Vous pourrez la modifier avant de terminer.' : 'Sélectionnez une réponse, puis validez votre choix.';
    showView('quiz');
    renderQuestion();
    if (mode === 'exam') { secondsLeft = 45 * 60; updateTimer(); timerInterval = setInterval(tickTimer, 1000); }
  }
  function makeId() { return 's-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function stopTimer() { if (timerInterval) clearInterval(timerInterval); timerInterval = null; }
  function tickTimer() {
    secondsLeft = Math.max(0, secondsLeft - 1);
    updateTimer();
    if (secondsLeft === 0) finishSession(true);
  }
  function updateTimer() {
    const minutes = Math.floor(secondsLeft / 60).toString().padStart(2, '0');
    const seconds = (secondsLeft % 60).toString().padStart(2, '0');
    $('timer').textContent = `${minutes}:${seconds}`;
  }
  function currentItem() { return session?.items[session.index]; }
  function renderQuestion() {
    if (!session) return;
    const item = currentItem();
    const q = item.q;
    $('questionBankLabel').textContent = BANKS[session.bankId].name.toLocaleUpperCase('fr-FR');
    $('questionTheme').textContent = q.theme;
    $('questionCounter').textContent = `Question ${session.index + 1} sur ${session.items.length}`;
    $('questionId').textContent = q.id.toUpperCase();
    $('questionText').textContent = q.question;
    $('questionProgress').style.width = ((session.index + 1) / session.items.length * 100) + '%';
    $('prevQuestion').disabled = session.index === 0;
    $('answerList').innerHTML = item.options.map((option, index) => {
      const classes = ['answer-option'];
      if (item.selectedIndex === index) classes.push('selected');
      if (item.submitted && option.correct) classes.push('correct');
      else if (item.submitted && item.selectedIndex === index && !option.correct) classes.push('incorrect');
      return `<button type="button" class="${classes.join(' ')}" data-answer-index="${index}" ${item.submitted ? 'disabled' : ''}><span class="answer-letter">${'ABCD'[index]}</span><span>${escapeHTML(option.text)}</span></button>`;
    }).join('');
    $('answerList').querySelectorAll('[data-answer-index]').forEach(button => button.addEventListener('click', () => selectAnswer(Number(button.dataset.answerIndex))));
    $('feedback').classList.toggle('hidden', !item.submitted);
    if (item.submitted) renderFeedback(item); else $('feedback').innerHTML = '';
    $('submitAnswer').disabled = item.selectedIndex === null || item.submitted;
    $('nextQuestion').disabled = session.mode !== 'exam' && !item.submitted;
    $('nextQuestion').textContent = session.mode === 'exam'
      ? (session.index === session.items.length - 1 ? 'Terminer l’examen →' : item.selectedIndex === null ? 'Passer à la suivante →' : 'Question suivante →')
      : (session.index === session.items.length - 1 ? 'Terminer la séance →' : 'Question suivante →');
    renderNavigator();
  }
  function selectAnswer(index) {
    const item = currentItem();
    if (!item || item.submitted) return;
    item.selectedIndex = index;
    renderQuestion();
  }
  function renderFeedback(item) {
    const chosen = item.selectedIndex === null ? null : item.options[item.selectedIndex];
    const isCorrect = Boolean(chosen?.correct);
    $('feedback').className = 'feedback ' + (isCorrect ? 'good' : 'bad');
    $('feedback').innerHTML = `<strong>${isCorrect ? 'Bonne réponse' : 'Réponse incorrecte'}</strong><span>${escapeHTML(item.q.explanation)}</span>`;
  }
  function submitPracticeAnswer() {
    const item = currentItem();
    if (!item || item.submitted || item.selectedIndex === null || session.mode === 'exam') return;
    item.submitted = true;
    const chosen = item.options[item.selectedIndex];
    const state = questionState(session.bankId, item.q.id);
    state.attempts++;
    if (chosen.correct) { state.correct++; state.needsReview = false; }
    else { state.wrong++; state.needsReview = true; }
    saveData();
    renderQuestion();
  }
  function renderNavigator() {
    if (!session) return;
    const answered = session.items.filter(item => item.selectedIndex !== null).length;
    $('answeredCount').textContent = `${answered} / ${session.items.length}`;
    $('questionGrid').innerHTML = session.items.map((item, index) => {
      const cls = ['question-number'];
      if (index === session.index) cls.push('current');
      else if (item.selectedIndex !== null || item.submitted) cls.push('answered');
      return `<button type="button" class="${cls.join(' ')}" data-question-index="${index}" aria-label="Aller à la question ${index + 1}">${index + 1}</button>`;
    }).join('');
    $('questionGrid').querySelectorAll('[data-question-index]').forEach(button => button.addEventListener('click', () => {
      session.index = Number(button.dataset.questionIndex); renderQuestion();
    }));
  }
  function moveNext() {
    if (!session) return;
    if (session.mode !== 'exam' && !currentItem().submitted) return;
    if (session.index < session.items.length - 1) { session.index++; renderQuestion(); }
    else finishSession(false);
  }
  function movePrevious() {
    if (!session || session.index === 0) return;
    session.index--; renderQuestion();
  }
  function snapshotItem(item) {
    return {
      questionId: item.q.id, theme: item.q.theme, question: item.q.question,
      options: item.options.map(o => ({ text: o.text, correct: Boolean(o.correct) })),
      selectedIndex: item.selectedIndex, correctIndex: item.options.findIndex(o => o.correct),
      explanation: item.q.explanation
    };
  }
  function finishSession(timeout = false) {
    if (!session) return;
    if (session.mode === 'exam' && !timeout) {
      const unanswered = session.items.filter(item => item.selectedIndex === null).length;
      if (unanswered && !confirm(`Il reste ${unanswered} question${unanswered > 1 ? 's' : ''} sans réponse. Terminer quand même ?`)) return;
    }
    stopTimer();
    if (session.mode === 'exam') {
      session.items.forEach(item => {
        const state = questionState(session.bankId, item.q.id);
        state.attempts++;
        if (item.selectedIndex !== null && item.options[item.selectedIndex].correct) { state.correct++; state.needsReview = false; }
        else { state.wrong++; state.needsReview = true; }
        item.submitted = true;
      });
    }
    const correct = session.items.filter(item => item.selectedIndex !== null && item.options[item.selectedIndex].correct).length;
    const wrong = session.items.filter(item => item.selectedIndex !== null && !item.options[item.selectedIndex].correct).length;
    const blank = session.items.length - correct - wrong;
    const duration = Math.max(0, Math.round((Date.now() - new Date(session.startedAt).getTime()) / 1000));
    const saved = {
      id: session.id, bankId: session.bankId, bankName: BANKS[session.bankId].name,
      mode: session.mode, date: new Date().toISOString(), durationSeconds: duration,
      total: session.items.length, correct, wrong, blank, timedOut: timeout,
      items: session.items.map(snapshotItem)
    };
    data.sessions.unshift(saved);
    latestSessionId = saved.id;
    saveData();
    renderResult(saved);
    session = null;
    renderHome();
    showView('result');
  }
  function formatDate(value) {
    try { return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)); }
    catch { return value; }
  }
  function formatDuration(seconds) {
    const m = Math.floor((seconds || 0) / 60); const s = (seconds || 0) % 60;
    return m ? `${m} min ${s.toString().padStart(2, '0')} s` : `${s} s`;
  }
  function correctionHTML(item, index) {
    const chosen = item.selectedIndex === null ? null : item.options[item.selectedIndex];
    const correct = item.options[item.correctIndex] || item.options.find(o => o.correct);
    const status = chosen ? (chosen.correct ? 'answer-good' : 'answer-bad') : 'answer-bad';
    return `<div class="correction-item"><small class="muted">${index + 1}. ${escapeHTML(item.questionId)} · ${escapeHTML(item.theme)}</small><p class="correction-q">${escapeHTML(item.question)}</p><p class="${status}"><b>Votre réponse :</b> ${chosen ? escapeHTML(chosen.text) : 'Sans réponse'}</p><p class="answer-good"><b>Réponse attendue :</b> ${escapeHTML(correct?.text || 'Non renseignée')}</p><p class="explanation">${escapeHTML(item.explanation)}</p></div>`;
  }
  function renderResult(saved) {
    const pct = saved.total ? Math.round(saved.correct / saved.total * 100) : 0;
    $('resultTitle').textContent = saved.mode === 'exam' ? 'Simulation terminée' : 'Séance terminée';
    $('resultSubtitle').textContent = `${saved.bankName} · ${formatDate(saved.date)}${saved.timedOut ? ' · Temps écoulé' : ''}`;
    $('resultScore').textContent = `${saved.correct}/${saved.total}`;
    $('resultPercent').textContent = `${pct} % de réussite`;
    $('resultCorrect').textContent = saved.correct;
    $('resultWrong').textContent = saved.wrong;
    $('resultBlank').textContent = saved.blank;
    $('correctionCount').textContent = `${saved.total} questions`;
    $('correctionList').innerHTML = saved.items.map(correctionHTML).join('');
  }
  function renderHistory() {
    const list = $('historyList');
    $('historyCount').textContent = `${data.sessions.length} séance${data.sessions.length > 1 ? 's' : ''}`;
    if (!data.sessions.length) {
      list.innerHTML = '<div class="empty-state"><span class="empty-symbol">◷</span><h3>Pas encore de séance</h3><p>Vos séances terminées apparaîtront ici.</p></div>';
      $('historyDetail').innerHTML = '<div class="empty-state"><span class="empty-symbol">↗</span><h3>Votre historique vous attend</h3><p>Terminez un entraînement pour retrouver ici sa correction complète.</p></div>';
      return;
    }
    const selected = data.sessions.find(s => s.id === selectedHistoryId) || data.sessions[0];
    selectedHistoryId = selected.id;
    list.innerHTML = data.sessions.map(s => `<button class="history-entry ${selectedHistoryId === s.id ? 'selected' : ''}" data-session-id="${escapeHTML(s.id)}"><span class="history-score">${s.correct}/${s.total}</span><strong>${escapeHTML(s.bankName)} · ${escapeHTML(modeName(s.mode))}</strong><small>${escapeHTML(formatDate(s.date))} · ${s.total} questions</small></button>`).join('');
    list.querySelectorAll('[data-session-id]').forEach(button => button.addEventListener('click', () => {
      selectedHistoryId = button.dataset.sessionId; renderHistory();
    }));
    $('historyDetail').innerHTML = `<div class="history-detail-header"><p class="eyebrow">CORRECTION ARCHIVÉE</p><h2>${escapeHTML(selected.bankName)} · ${escapeHTML(modeName(selected.mode))}</h2><p>${escapeHTML(formatDate(selected.date))} · ${formatDuration(selected.durationSeconds)} · ${selected.correct}/${selected.total} bonnes réponses</p></div>${selected.items.map(correctionHTML).join('')}`;
  }
  function modeName(mode) { return ({ practice:'Entraînement', unseen:'Questions jamais vues', mistakes:'Révision des erreurs', exam:'Simulation d’examen' })[mode] || 'Séance'; }
  function renderMistakes() {
    const bankId = selectedBank;
    const questions = bankQuestions(bankId).filter(q => questionState(bankId, q.id).needsReview);
    $('mistakeCount').textContent = `${questions.length} question${questions.length > 1 ? 's' : ''}`;
    $('mistakeList').innerHTML = questions.length ? questions.map(q => `<div class="mistake-row"><strong>${escapeHTML(q.id.toUpperCase())} · ${escapeHTML(q.theme)}</strong><p>${escapeHTML(q.question)}</p></div>`).join('') : '<div class="empty-state"><span class="empty-symbol">✓</span><h3>Rien à revoir pour le moment</h3><p>Les questions auxquelles vous répondrez incorrectement apparaîtront ici.</p></div>';
    $('startMistakeReview').disabled = !questions.length;
    $('startMistakeReview').textContent = questions.length ? 'Réviser ces questions' : 'Aucune question à réviser';
  }
  function exportData() {
    const blob = new Blob([JSON.stringify({ app: 'civique-revision', version: 2, exportedAt: new Date().toISOString(), data }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = 'civique-revision-sauvegarde.json'; a.click(); URL.revokeObjectURL(url);
  }
  async function importData(file) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const incoming = parsed?.data || parsed?.progress || null;
      if (parsed?.app !== 'civique-revision' || !incoming || !Array.isArray(incoming.sessions) || !incoming.questions) throw new Error('Format de sauvegarde non reconnu.');
      if (!confirm('Remplacer les données actuelles par cette sauvegarde ?')) return;
      data = { ...blankData(), ...incoming, questions: { ...blankData().questions, ...(incoming.questions || {}) } };
      saveData(); renderHome(); renderHistory(); renderMistakes(); alert('Sauvegarde importée.');
    } catch (error) { alert('Import impossible : ' + error.message); }
    finally { $('importFile').value = ''; }
  }
  function bindEvents() {
    document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
      const view = button.dataset.view;
      if (view === 'history') renderHistory();
      if (view === 'mistakes') renderMistakes();
      showView(view);
    }));
    document.querySelectorAll('.bank-card').forEach(button => button.addEventListener('click', () => setSelectedBank(button.dataset.bank)));
    $('brandHome').addEventListener('click', event => { event.preventDefault(); renderHome(); showView('home'); });
    $('settingsBtn').addEventListener('click', () => showView('settings'));
    $('startPractice').addEventListener('click', () => startSession('practice'));
    $('startUnseen').addEventListener('click', () => startSession('unseen'));
    $('startExam').addEventListener('click', () => startSession('exam'));
    $('submitAnswer').addEventListener('click', submitPracticeAnswer);
    $('nextQuestion').addEventListener('click', moveNext);
    $('prevQuestion').addEventListener('click', movePrevious);
    $('finishExam').addEventListener('click', () => finishSession(false));
    $('quitSession').addEventListener('click', () => {
      if (!session) return;
      if (confirm('Quitter cette séance ? Elle ne sera pas ajoutée à l’historique.')) { stopTimer(); session = null; renderHome(); showView('home'); }
    });
    $('returnHome').addEventListener('click', () => { renderHome(); showView('home'); });
    $('reviewThisSession').addEventListener('click', () => { selectedHistoryId = latestSessionId; renderHistory(); showView('history'); });
    $('startMistakeReview').addEventListener('click', () => startSession('mistakes', bankQuestions().filter(q => questionState(selectedBank, q.id).needsReview)));
    $('exportData').addEventListener('click', exportData);
    $('settingsExport').addEventListener('click', exportData);
    $('importData').addEventListener('click', () => $('importFile').click());
    $('importFile').addEventListener('change', event => importData(event.target.files?.[0]));
    $('resetData').addEventListener('click', () => {
      if (confirm('Supprimer définitivement toutes les statistiques, le carnet de révision et l’historique de ce navigateur ?')) {
        data = blankData(); saveData(); renderHome(); renderHistory(); renderMistakes(); alert('Les données locales ont été réinitialisées.');
      }
    });
  }
  async function init() {
    try {
      await Promise.all(Object.entries(BANKS).map(async ([id, bank]) => {
        const response = await fetch(bank.file);
        if (!response.ok) throw new Error(`Chargement de ${bank.short} impossible`);
        const json = await response.json();
        if (!Array.isArray(json.questions) || json.questions.length !== json.questionCount) throw new Error(`Banque ${bank.short} invalide`);
        banks[id] = json;
      }));
      bindEvents();
      renderHome();
      showView('home');
    } catch (error) {
      document.querySelector('.shell').innerHTML = `<div class="panel"><p class="eyebrow">CHARGEMENT IMPOSSIBLE</p><h1>Les banques de questions ne sont pas accessibles.</h1><p class="muted">${escapeHTML(error.message)}. Vérifiez que le dossier complet est servi par un serveur local ou un hébergement web. Ouvrir directement index.html en fichier peut empêcher le chargement des fichiers JSON.</p></div>`;
    }
  }
  init();
})();
