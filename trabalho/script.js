/* Quiz Ranking — script.js | Open Trivia DB API */

const TROFEUS = ['🥇','🥈','🥉','🏅','🏅','🏅','🏅','🏅','🏅','🏅'];

let estado = {
  jogador:'', categoria:'any', dificuldade:'any',
  perguntas:[], idx:0, pontos:0, acertos:0,
  timer:15, timerInterval:null, inicio:0
};

let ranking = JSON.parse(localStorage.getItem('ds_quiz_v2') || '[]');

/* ── Seleção de categoria e dificuldade ───────────── */
function selecionarCat(cat, el) {
  estado.categoria = cat;
  document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
}

function selecionarDif(dif, el) {
  estado.dificuldade = dif;
  document.querySelectorAll('.dif-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
}

/* ── Iniciar Quiz ─────────────────────────────────── */
async function iniciarQuiz() {
  const nome = document.getElementById('input-jogador').value.trim();
  if (!nome) { alert('Digite seu nome!'); return; }
  estado.jogador = nome;
  estado.idx = 0; estado.pontos = 0; estado.acertos = 0;
  estado.inicio = Date.now();

  // Mostrar loading
  mostrarTela('tela-loading');

  try {
    let perguntas = await buscarPerguntas();
    if (!perguntas || perguntas.length === 0) throw new Error('Sem perguntas');

    document.querySelector('.loading-text').innerHTML = 'Traduzindo perguntas<span class="loading-dots">...</span>';
    const { perguntas: traduzidas, falhas } = await traduzirPerguntas(perguntas);

    // Se a tradução falhou em mais da metade das perguntas (API de tradução fora do ar,
    // limite diário atingido etc), usa o banco local em português em vez de mostrar em inglês.
    if (falhas > perguntas.length / 2) {
      throw new Error('Tradução indisponível, usando banco local');
    }

    estado.perguntas = traduzidas;
    configurarLabels();
    mostrarTela('tela-quiz');
    mostrarPergunta();
  } catch (err) {
    console.error('Open Trivia DB / tradução falharam, usando banco local:', err);
    // Opção B: banco de perguntas 100% local em português, sem depender de nenhuma API
    estado.perguntas = bancoPerguntasLocal(estado.categoria, estado.dificuldade);
    configurarLabels();
    mostrarTela('tela-quiz');
    mostrarPergunta();
  }
}

/* ── Tradução automática EN → PT-BR (MyMemory API, gratuita) ── */
async function traduzirTexto(texto) {
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(texto)}&langpair=en|pt-BR`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const traduzido = data?.responseData?.translatedText;
    // Se a API devolver algo vazio ou um erro em texto, mantém o original
    if (!traduzido || /INVALID|MYMEMORY WARNING/i.test(traduzido)) return texto;
    return traduzido;
  } catch (err) {
    // Se falhar, mantém o texto original em inglês em vez de quebrar o quiz
    return texto;
  }
}

async function traduzirPerguntas(perguntas) {
  // Traduz pergunta + cada opção, em paralelo, mantendo o índice da resposta correta.
  // Também conta quantas perguntas continuaram idênticas ao original (indício de falha na API).
  let falhas = 0;
  const tarefas = perguntas.map(async (p) => {
    const perguntaPt = await traduzirTexto(p.pergunta);
    if (perguntaPt === p.pergunta) falhas++;
    const opcoesPt = await Promise.all(p.opcoes.map(op => traduzirTexto(op)));
    return { ...p, pergunta: perguntaPt, opcoes: opcoesPt };
  });
  const perguntasTraduzidas = await Promise.all(tarefas);
  return { perguntas: perguntasTraduzidas, falhas };
}

/* ── Buscar da Open Trivia DB (com timeout de 5s) ────── */
async function buscarPerguntas() {
  let url = 'https://opentdb.com/api.php?amount=10&type=multiple&encode=url3986';
  if (estado.categoria !== 'any') url += `&category=${estado.categoria}`;
  if (estado.dificuldade !== 'any') url += `&difficulty=${estado.dificuldade}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    // response_code 5 = rate limit, outros != 0 = erro
    if (data.response_code !== 0) throw new Error('API code ' + data.response_code);

    // Formatar perguntas
    return data.results.map(q => {
      const correta = decodeURIComponent(q.correct_answer);
      const incorretas = q.incorrect_answers.map(a => decodeURIComponent(a));
      const todas = [...incorretas, correta].sort(() => Math.random() - 0.5);
      return {
        pergunta: decodeURIComponent(q.question),
        opcoes: todas,
        correta: todas.indexOf(correta),
        dificuldade: q.difficulty
      };
    });
  } finally {
    clearTimeout(timer);
  }
}

/* ── Banco local de fallback (100% em português, sem depender de API) ── */
const BANCO_LOCAL = [
  // Geral / Conhecimentos (9)
  { categoria:'9', pergunta:'Qual é o maior planeta do Sistema Solar?', opcoes:['Saturno','Júpiter','Urano','Netuno'], correta:1, dificuldade:'easy' },
  { categoria:'9', pergunta:'Qual é o maior oceano do mundo?', opcoes:['Atlântico','Índico','Pacífico','Ártico'], correta:2, dificuldade:'easy' },
  { categoria:'9', pergunta:'Quantos continentes existem?', opcoes:['5','6','7','8'], correta:2, dificuldade:'easy' },
  { categoria:'9', pergunta:'Qual é a capital da França?', opcoes:['Londres','Paris','Roma','Berlim'], correta:1, dificuldade:'easy' },
  { categoria:'9', pergunta:'Quem pintou a Mona Lisa?', opcoes:['Michelangelo','Picasso','Leonardo da Vinci','Van Gogh'], correta:2, dificuldade:'medium' },
  { categoria:'9', pergunta:'Qual é o menor país do mundo?', opcoes:['Mônaco','Vaticano','San Marino','Liechtenstein'], correta:1, dificuldade:'medium' },
  { categoria:'9', pergunta:'Em que ano começou a Segunda Guerra Mundial?', opcoes:['1935','1939','1941','1945'], correta:1, dificuldade:'medium' },
  { categoria:'9', pergunta:'Qual é o rio mais extenso do mundo?', opcoes:['Nilo','Amazonas','Yangtzé','Mississipi'], correta:1, dificuldade:'hard' },
  // Cinema (11)
  { categoria:'11', pergunta:'Quem dirigiu o filme "Titanic" (1997)?', opcoes:['Steven Spielberg','James Cameron','Christopher Nolan','Martin Scorsese'], correta:1, dificuldade:'easy' },
  { categoria:'11', pergunta:'Qual estúdio produziu "Toy Story"?', opcoes:['DreamWorks','Pixar','Illumination','Disney Animation'], correta:1, dificuldade:'easy' },
  { categoria:'11', pergunta:'Quem interpreta o Homem de Ferro no MCU?', opcoes:['Chris Evans','Chris Hemsworth','Robert Downey Jr.','Mark Ruffalo'], correta:2, dificuldade:'easy' },
  { categoria:'11', pergunta:'Qual filme ganhou o Oscar de Melhor Filme em 2020?', opcoes:['1917','Parasita','Coringa','Jojo Rabbit'], correta:1, dificuldade:'medium' },
  { categoria:'11', pergunta:'Quem dirigiu a trilogia "O Senhor dos Anéis"?', opcoes:['Peter Jackson','Ridley Scott','George Lucas','Guillermo del Toro'], correta:0, dificuldade:'medium' },
  { categoria:'11', pergunta:'Qual foi o primeiro longa-metragem de animação da Disney?', opcoes:['Pinóquio','Branca de Neve e os Sete Anões','Fantasia','Bambi'], correta:1, dificuldade:'hard' },
  // Música (12)
  { categoria:'12', pergunta:'Qual banda gravou o álbum "Abbey Road"?', opcoes:['Rolling Stones','The Beatles','Pink Floyd','Queen'], correta:1, dificuldade:'easy' },
  { categoria:'12', pergunta:'Quem é conhecido como o "Rei do Pop"?', opcoes:['Elvis Presley','Prince','Michael Jackson','Freddie Mercury'], correta:2, dificuldade:'easy' },
  { categoria:'12', pergunta:'Qual instrumento tem 88 teclas (em geral)?', opcoes:['Violão','Piano','Acordeão','Órgão'], correta:1, dificuldade:'easy' },
  { categoria:'12', pergunta:'Quem canta "Bohemian Rhapsody"?', opcoes:['Led Zeppelin','Queen','The Who','AC/DC'], correta:1, dificuldade:'medium' },
  { categoria:'12', pergunta:'De qual país é a cantora Shakira?', opcoes:['México','Espanha','Colômbia','Argentina'], correta:2, dificuldade:'medium' },
  { categoria:'12', pergunta:'Quem compôs "As Quatro Estações"?', opcoes:['Bach','Mozart','Vivaldi','Beethoven'], correta:2, dificuldade:'hard' },
  // Games (15)
  { categoria:'15', pergunta:'Qual empresa criou o Minecraft?', opcoes:['Mojang','Epic Games','Valve','Ubisoft'], correta:0, dificuldade:'easy' },
  { categoria:'15', pergunta:'Qual é o encanador mais famoso dos games?', opcoes:['Luigi','Mario','Wario','Yoshi'], correta:1, dificuldade:'easy' },
  { categoria:'15', pergunta:'Qual console é da Sony?', opcoes:['Xbox','Switch','PlayStation','Game Boy'], correta:2, dificuldade:'easy' },
  { categoria:'15', pergunta:'Em qual jogo você constrói e sobrevive em um mundo de blocos?', opcoes:['Fortnite','Minecraft','Roblox','Terraria'], correta:1, dificuldade:'easy' },
  { categoria:'15', pergunta:'Qual estúdio desenvolveu "The Legend of Zelda"?', opcoes:['Sega','Nintendo','Capcom','Konami'], correta:1, dificuldade:'medium' },
  { categoria:'15', pergunta:'Qual jogo popularizou o gênero "battle royale"?', opcoes:['Fortnite','PUBG','Apex Legends','Overwatch'], correta:1, dificuldade:'hard' },
  // Tecnologia (18)
  { categoria:'18', pergunta:'Quem criou o Python?', opcoes:['Guido van Rossum','Dennis Ritchie','Linus Torvalds','Bjarne Stroustrup'], correta:0, dificuldade:'medium' },
  { categoria:'18', pergunta:'O que significa HTML?', opcoes:['HyperText Markup Language','High Tech Modern Language','Hyper Transfer Mode Link','Home Tool Maker Language'], correta:0, dificuldade:'easy' },
  { categoria:'18', pergunta:'Quantos bits tem 1 byte?', opcoes:['4','16','8','2'], correta:2, dificuldade:'easy' },
  { categoria:'18', pergunta:'Qual linguagem de programação usa o símbolo "#" para comentários?', opcoes:['Java','C++','Python','JavaScript'], correta:2, dificuldade:'easy' },
  { categoria:'18', pergunta:'Qual empresa criou o Java?', opcoes:['Microsoft','Sun Microsystems','Apple','IBM'], correta:1, dificuldade:'medium' },
  { categoria:'18', pergunta:'O que é um algoritmo?', opcoes:['Um tipo de hardware','Sequência de passos para resolver um problema','Um banco de dados','Um sistema operacional'], correta:1, dificuldade:'easy' },
  { categoria:'18', pergunta:'Qual protocolo é usado para navegar na web?', opcoes:['FTP','SMTP','HTTP','SSH'], correta:2, dificuldade:'easy' },
  { categoria:'18', pergunta:'Qual é a extensão de um arquivo JavaScript?', opcoes:['.java','.js','.py','.cpp'], correta:1, dificuldade:'easy' },
  { categoria:'18', pergunta:'O que significa CSS?', opcoes:['Cascading Style Sheets','Computer Style System','Creative Sheet Style','Code Style Script'], correta:0, dificuldade:'easy' },
  { categoria:'18', pergunta:'Qual empresa desenvolveu o Git?', opcoes:['Microsoft','Linus Torvalds (comunidade open source)','Google','Atlassian'], correta:1, dificuldade:'hard' },
  // Esportes (21)
  { categoria:'21', pergunta:'Quantos jogadores tem um time de futebol em campo?', opcoes:['9','10','11','12'], correta:2, dificuldade:'easy' },
  { categoria:'21', pergunta:'Em qual esporte se usa uma raquete e uma rede baixa sobre a mesa?', opcoes:['Tênis','Badminton','Tênis de mesa','Squash'], correta:2, dificuldade:'easy' },
  { categoria:'21', pergunta:'De quantos em quantos anos acontecem as Olimpíadas de Verão?', opcoes:['2','3','4','5'], correta:2, dificuldade:'easy' },
  { categoria:'21', pergunta:'Qual país sediou a Copa do Mundo de 2014?', opcoes:['Brasil','África do Sul','Rússia','Catar'], correta:0, dificuldade:'medium' },
  { categoria:'21', pergunta:'Quantos pontos vale uma cesta de 3 no basquete?', opcoes:['1','2','3','4'], correta:2, dificuldade:'easy' },
  { categoria:'21', pergunta:'Qual atleta tem mais medalhas olímpicas da história?', opcoes:['Usain Bolt','Michael Phelps','Simone Biles','Carl Lewis'], correta:1, dificuldade:'hard' },
  // Animais (27)
  { categoria:'27', pergunta:'Qual é o maior mamífero do mundo?', opcoes:['Elefante-africano','Baleia-azul','Girafa','Tubarão-baleia'], correta:1, dificuldade:'easy' },
  { categoria:'27', pergunta:'Quantas patas tem uma aranha?', opcoes:['6','8','10','4'], correta:1, dificuldade:'easy' },
  { categoria:'27', pergunta:'Qual animal é conhecido como "rei da selva"?', opcoes:['Tigre','Leão','Elefante','Leopardo'], correta:1, dificuldade:'easy' },
  { categoria:'27', pergunta:'Qual é o animal terrestre mais rápido do mundo?', opcoes:['Leão','Gepardo','Cavalo','Avestruz'], correta:1, dificuldade:'medium' },
  { categoria:'27', pergunta:'Os golfinhos são classificados como que tipo de animal?', opcoes:['Peixes','Répteis','Mamíferos','Anfíbios'], correta:2, dificuldade:'medium' },
  { categoria:'27', pergunta:'Qual desses animais é um marsupial?', opcoes:['Coala','Ouriço','Lontra','Morcego'], correta:0, dificuldade:'hard' },
];

function bancoPerguntasLocal(categoria = 'any', dificuldade = 'any') {
  let filtradas = BANCO_LOCAL.filter(p =>
    (categoria === 'any' || p.categoria === categoria) &&
    (dificuldade === 'any' || p.dificuldade === dificuldade)
  );

  // Se o filtro for específico demais e sobrar pouca pergunta, completa com o banco geral
  if (filtradas.length < 10) {
    const extras = BANCO_LOCAL.filter(p => !filtradas.includes(p));
    filtradas = [...filtradas, ...extras];
  }

  return filtradas
    .sort(() => Math.random() - 0.5)
    .slice(0, 10)
    .map(p => ({ ...p, opcoes: [...p.opcoes].sort(() => Math.random() - 0.5) }))
    .map(p => {
      // Recalcula o índice da resposta correta após embaralhar as opções
      const textoCorreta = BANCO_LOCAL.find(orig => orig.pergunta === p.pergunta).opcoes[
        BANCO_LOCAL.find(orig => orig.pergunta === p.pergunta).correta
      ];
      return { ...p, correta: p.opcoes.indexOf(textoCorreta) };
    });
}

/* ── Configurar labels ────────────────────────────── */
const catNomes = { any:'🎲 Geral', '9':'📚 Conhecimentos', '11':'🎬 Cinema', '12':'🎵 Música', '15':'🎮 Games', '18':'💻 Tech', '21':'⚽ Esportes', '27':'🐾 Animais' };
const difNomes = { any:'🎯 Qualquer', easy:'🟢 Fácil', medium:'🟡 Médio', hard:'🔴 Difícil' };

function configurarLabels() {
  document.getElementById('categoria-label').textContent = catNomes[estado.categoria] || '🎲 Geral';
  document.getElementById('dif-label').textContent = difNomes[estado.dificuldade] || '🎯';
}

/* ── Mostrar pergunta ─────────────────────────────── */
function mostrarPergunta() {
  if (estado.idx >= estado.perguntas.length) { encerrarQuiz(); return; }

  const p = estado.perguntas[estado.idx];
  const total = estado.perguntas.length;

  document.getElementById('num-pergunta').textContent = `Pergunta ${estado.idx + 1}/${total}`;
  document.getElementById('texto-pergunta').textContent = p.pergunta;
  document.getElementById('barra-quiz').style.width = `${(estado.idx / total) * 100}%`;
  document.getElementById('placar').textContent = `${estado.pontos} pts`;

  const container = document.getElementById('opcoes-container');
  container.innerHTML = '';
  p.opcoes.forEach((op, i) => {
    const btn = document.createElement('button');
    btn.className = 'opcao';
    btn.textContent = op;
    btn.onclick = () => responder(i, btn, p.correta, p.dificuldade);
    container.appendChild(btn);
  });

  iniciarTimer();
}

/* ── Timer ────────────────────────────────────────── */
function iniciarTimer() {
  clearInterval(estado.timerInterval);
  estado.timer = 15;
  atualizarTimer();

  estado.timerInterval = setInterval(() => {
    estado.timer--;
    atualizarTimer();
    if (estado.timer <= 0) {
      clearInterval(estado.timerInterval);
      responder(-1, null, estado.perguntas[estado.idx].correta, estado.perguntas[estado.idx].dificuldade);
    }
  }, 1000);
}

function atualizarTimer() {
  const el = document.getElementById('timer');
  el.textContent = estado.timer;
  el.classList.toggle('timer-urgente', estado.timer <= 5);
  // Atualizar anel
  const pct = (estado.timer / 15) * 100;
  const cor = estado.timer > 5 ? '#6366f1' : '#ef4444';
  document.getElementById('timer-container').style.background =
    `conic-gradient(${cor} ${pct}%, rgba(99,102,241,0.2) 0%)`;
}

/* ── Responder ────────────────────────────────────── */
/* ── Pontuação por dificuldade ────────────────────── */
// Fácil continua igual a antes. Médio e difícil valem mais, tanto na base quanto no bônus de tempo.
const PONTOS_BASE = { easy: 100, medium: 150, hard: 200 };
const BONUS_POR_SEGUNDO = { easy: 10, medium: 15, hard: 20 };

function responder(idx, btn, correta, dificuldade) {
  clearInterval(estado.timerInterval);

  document.querySelectorAll('.opcao').forEach((b, i) => {
    b.onclick = null;
    b.disabled = true;
    if (i === correta) b.classList.add('correta');
  });

  if (idx === correta) {
    if (btn) btn.classList.add('correta');
    const base = PONTOS_BASE[dificuldade] ?? PONTOS_BASE.easy;
    const porSegundo = BONUS_POR_SEGUNDO[dificuldade] ?? BONUS_POR_SEGUNDO.easy;
    const bonus = Math.round(estado.timer * porSegundo);
    estado.pontos += base + bonus;
    estado.acertos++;
  } else {
    if (btn) btn.classList.add('errada');
  }

  estado.idx++;
  setTimeout(mostrarPergunta, 1300);
}

/* ── Encerrar Quiz ────────────────────────────────── */
function encerrarQuiz() {
  clearInterval(estado.timerInterval);
  const tempo = Math.round((Date.now() - estado.inicio) / 1000);
  const total = estado.perguntas.length;
  const precisao = Math.round((estado.acertos / total) * 100);

  // Salvar ranking
  ranking.push({ nome: estado.jogador, pontos: estado.pontos, acertos: estado.acertos, total, tempo });
  ranking.sort((a, b) => b.pontos - a.pontos);
  if (ranking.length > 10) ranking = ranking.slice(0, 10);
  localStorage.setItem('ds_quiz_v2', JSON.stringify(ranking));

  mostrarTela('tela-resultado');

  document.getElementById('nome-resultado').textContent = estado.jogador;
  document.getElementById('pontos-final').textContent = estado.pontos;
  document.getElementById('acertos-final').textContent = `${estado.acertos}/${total}`;
  document.getElementById('tempo-final').textContent = tempo + 's';
  document.getElementById('precisao-final').textContent = precisao + '%';

  const pos = ranking.findIndex(r => r.nome === estado.jogador && r.pontos === estado.pontos);
  document.getElementById('trofeu-icon').textContent = TROFEUS[pos] || '🎮';

  const msgs = ['Pratique mais! 💪','Bom começo! 📚','Indo bem! 😄','Muito bom! 🔥','Incrível! 🏆','Perfeito! 🌟'];
  document.getElementById('mensagem-resultado').textContent = msgs[Math.floor(precisao / 20)] || msgs[0];

  document.getElementById('ranking-final').innerHTML = ranking.slice(0, 5).map((r, i) =>
    `<div class="rank-item"><span>${TROFEUS[i]||i+1+'º'}</span><span>${r.nome}</span><span class="rank-pts">${r.pontos}pts</span><span class="rank-acc">${Math.round(r.acertos/r.total*100)}%</span></div>`
  ).join('');
}

/* ── Voltar ao início ─────────────────────────────── */
function voltarInicio() {
  mostrarTela('tela-inicio');
  renderizarRankingMini();
}

function renderizarRankingMini() {
  const el = document.getElementById('ranking-mini');
  if (ranking.length === 0) {
    el.innerHTML = '<div class="rank-vazio">Ainda sem pontuações! Seja o primeiro! 🎮</div>';
    return;
  }
  el.innerHTML = ranking.slice(0, 5).map((r, i) =>
    `<div class="rank-item"><span>${TROFEUS[i]||i+1+'º'}</span><span>${r.nome}</span><span class="rank-pts">${r.pontos}pts</span><span class="rank-acc">${Math.round(r.acertos/r.total*100)}%</span></div>`
  ).join('');
}

/* ── Utilitário de telas ──────────────────────────── */
function mostrarTela(id) {
  document.querySelectorAll('.tela').forEach(t => t.classList.add('hidden'));
  document.getElementById(id).classList.remove('hidden');
}

/* ── Init ─────────────────────────────────────────── */
renderizarRankingMini();