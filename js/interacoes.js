/* =========================================================
   WSS Filmes · interações
   1. Visor de câmera no topo   5. Linha do tempo (com música)
   2. Voo de drone              6. Claquete
   3. Antes e depois da cor     7. Reflexo dos cards
   4. Formatos de vídeo
   ========================================================= */
(() => {
  'use strict';

  const reduzMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const comMouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const doisDigitos = (n) => String(Math.floor(n)).padStart(2, '0');
  const minutos = (s) => `${doisDigitos(s / 60)}:${doisDigitos(s % 60)}`;
  const timecode = (s, fps = 24) =>
    `${doisDigitos(s / 3600)}:${doisDigitos((s / 60) % 60)}:${doisDigitos(s % 60)}:${doisDigitos((s * fps) % fps)}`;

  // Roda uma vez, quando o elemento aparece na tela.
  const quandoAparecer = (el, fn, limite = 0.4) => {
    if (!('IntersectionObserver' in window)) return fn();
    const observador = new IntersectionObserver(
      (entradas) => {
        if (!entradas.some((e) => e.isIntersecting)) return;
        observador.disconnect();
        fn();
      },
      { threshold: limite }
    );
    observador.observe(el);
  };

  // Avisa sempre que o elemento entra ou sai da tela.
  const observarVisibilidade = (el, fn, limite = 0) => {
    if (!('IntersectionObserver' in window)) return fn(true);
    new IntersectionObserver((entradas) => entradas.forEach((e) => fn(e.isIntersecting)), { threshold: limite }).observe(el);
  };

  // Interpola valores com aceleração suave.
  const suavizar = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  /* =========================================================
     Áudio compartilhado e trilhas originais
     As músicas são geradas pelo próprio site: não têm direitos autorais.
     ========================================================= */
  let contextoAudio = null;
  const obterAudio = () => {
    try {
      contextoAudio = contextoAudio || new (window.AudioContext || window.webkitAudioContext)();
      if (contextoAudio.state === 'suspended') contextoAudio.resume();
    } catch (erro) {
      contextoAudio = null;
    }
    return contextoAudio;
  };

  let bufferRuido = null;
  const ruido = (ctx) => {
    if (!bufferRuido || bufferRuido.sampleRate !== ctx.sampleRate) {
      bufferRuido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const dados = bufferRuido.getChannelData(0);
      for (let i = 0; i < dados.length; i += 1) dados[i] = Math.random() * 2 - 1;
    }
    return bufferRuido;
  };

  const musica = (() => {
    // Acordes da trilha tranquila: nota do baixo e notas do acorde, em Hz.
    const ACORDES = [
      { baixo: 65.41, notas: [261.63, 329.63, 392.0, 493.88] }, // Dó com sétima maior
      { baixo: 55.0, notas: [220.0, 261.63, 329.63, 392.0] }, // Lá menor com sétima
      { baixo: 43.65, notas: [174.61, 220.0, 261.63, 329.63] }, // Fá com sétima maior
      { baixo: 49.0, notas: [196.0, 246.94, 293.66, 329.63] }, // Sol com sexta
    ];
    const BPM = 76;
    const VOLUME = 0.42;

    let ctx = null;
    let cadeia = null;
    let relogio = null;
    let passo = 0;
    let proxima = 0;
    let dono = null;

    const criarCadeia = () => {
      const mestre = ctx.createGain();
      mestre.gain.value = 0.0001;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.2;
      const instrumentos = ctx.createGain();
      instrumentos.gain.value = 0.85;
      const bateria = ctx.createGain();
      bateria.gain.value = 0.9;
      instrumentos.connect(compressor);
      bateria.connect(compressor);
      compressor.connect(mestre);
      mestre.connect(ctx.destination);
      return { mestre, instrumentos, bateria };
    };

    /* Instrumentos */
    const bumbo = (c, t, forca) => {
      const osc = ctx.createOscillator();
      const volume = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.exponentialRampToValueAtTime(46, t + 0.14);
      volume.gain.setValueAtTime(0.0001, t);
      volume.gain.exponentialRampToValueAtTime(forca, t + 0.005);
      volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(volume).connect(c.bateria);
      osc.start(t);
      osc.stop(t + 0.4);
    };

    const caixa = (c, t, forca) => {
      const fonte = ctx.createBufferSource();
      fonte.buffer = ruido(ctx);
      const filtro = ctx.createBiquadFilter();
      filtro.type = 'bandpass';
      filtro.frequency.value = 1900;
      filtro.Q.value = 0.8;
      const volume = ctx.createGain();
      volume.gain.setValueAtTime(forca, t);
      volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      fonte.connect(filtro).connect(volume).connect(c.bateria);
      fonte.start(t, Math.random() * 0.4);
      fonte.stop(t + 0.2);
    };

    const chimbal = (c, t, forca) => {
      const fonte = ctx.createBufferSource();
      fonte.buffer = ruido(ctx);
      const filtro = ctx.createBiquadFilter();
      filtro.type = 'highpass';
      filtro.frequency.value = 7200;
      const volume = ctx.createGain();
      volume.gain.setValueAtTime(forca, t);
      volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      fonte.connect(filtro).connect(volume).connect(c.bateria);
      fonte.start(t, Math.random() * 0.5);
      fonte.stop(t + 0.1);
    };

    const baixo = (c, t, freq, duracao, forca) => {
      const osc = ctx.createOscillator();
      const volume = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      volume.gain.setValueAtTime(0.0001, t);
      volume.gain.exponentialRampToValueAtTime(forca, t + 0.03);
      volume.gain.setTargetAtTime(0.0001, t + duracao * 0.75, duracao * 0.18 + 0.02);
      osc.connect(volume).connect(c.instrumentos);
      osc.start(t);
      osc.stop(t + duracao + 0.6);
    };

    const pad = (c, t, notas, duracao) => {
      const filtro = ctx.createBiquadFilter();
      const volume = ctx.createGain();
      filtro.type = 'lowpass';
      filtro.frequency.value = 900;
      filtro.Q.value = 0.5;
      volume.gain.setValueAtTime(0.0001, t);
      volume.gain.linearRampToValueAtTime(0.028, t + 0.8);
      volume.gain.setTargetAtTime(0.0001, t + duracao, 0.3);
      filtro.connect(volume).connect(c.instrumentos);
      notas.forEach((freq) =>
        [-6, 6].forEach((desafino) => {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          osc.detune.value = desafino;
          osc.connect(filtro);
          osc.start(t);
          osc.stop(t + duracao + 1.6);
        })
      );
    };

    const tecla = (c, t, freq, forca) => {
      const volume = ctx.createGain();
      volume.gain.setValueAtTime(0.0001, t);
      volume.gain.exponentialRampToValueAtTime(forca, t + 0.006);
      volume.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      volume.connect(c.instrumentos);
      [[1, 'sine', 1], [2, 'triangle', 0.16]].forEach(([multiplo, tipo, nivel]) => {
        const osc = ctx.createOscillator();
        const parcial = ctx.createGain();
        osc.type = tipo;
        osc.frequency.value = freq * multiplo;
        parcial.gain.value = nivel;
        osc.connect(parcial).connect(volume);
        osc.start(t);
        osc.stop(t + 1.65);
      });
    };

    // Cada passo é uma colcheia; 4 compassos formam o ciclo da música.
    const ARPEJO = [0, 2, 1, 3, 2, 1, 3, 1];
    const agendar = (c, p, t) => {
      const k = p % 8;
      const acorde = ACORDES[Math.floor(p / 8)];
      const colcheia = 60 / BPM / 2;
      if (k === 0) {
        pad(c, t, acorde.notas, colcheia * 8);
        baixo(c, t, acorde.baixo * 2, colcheia * 3.6, 0.3);
      }
      if (k === 4) baixo(c, t, acorde.baixo * 3, colcheia * 3.6, 0.2);
      tecla(c, t, acorde.notas[ARPEJO[k]] * (k === 3 || k === 6 ? 2 : 1), k === 0 ? 0.085 : 0.05);
      if (k === 0 || k === 5) bumbo(c, t, 0.3);
      if (k === 2 || k === 6) caixa(c, t, 0.07);
      if (k % 2) chimbal(c, t, 0.02);
    };

    // Agenda as notas um pouco à frente do relógio do áudio.
    const agendador = () => {
      if (!cadeia) return;
      const colcheia = 60 / BPM / 2;
      while (proxima < ctx.currentTime + 0.15) {
        agendar(cadeia, passo, proxima);
        proxima += colcheia;
        passo = (passo + 1) % 32;
      }
    };

    const tocar = (novoDono = null) => {
      ctx = obterAudio();
      if (!ctx) return false;
      if (dono && dono !== novoDono && dono.aoParar) dono.aoParar();
      dono = novoDono;
      if (!cadeia) {
        cadeia = criarCadeia();
        passo = 0;
        proxima = ctx.currentTime + 0.08;
        relogio = setInterval(agendador, 25);
      }
      cadeia.mestre.gain.cancelScheduledValues(ctx.currentTime);
      cadeia.mestre.gain.setTargetAtTime(VOLUME, ctx.currentTime, 0.08);
      agendador();
      return true;
    };

    const parar = () => {
      if (!cadeia) return;
      clearInterval(relogio);
      relogio = null;
      const antiga = cadeia;
      cadeia = null;
      antiga.mestre.gain.cancelScheduledValues(ctx.currentTime);
      antiga.mestre.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
      setTimeout(() => antiga.mestre.disconnect(), 700);
      dono = null;
    };

    return { tocar, parar, donoAtual: () => dono };
  })();

  /* =========================================================
     1. Visor de câmera no topo
     ========================================================= */
  const hero = document.querySelector('[data-hero]');
  if (hero) {
    const cenas = [...hero.querySelectorAll('.hero__cena')];
    const botoes = [...hero.querySelectorAll('[data-ir-cena]')];
    const rotulo = hero.querySelector('[data-cena-rotulo]');
    const nomeCena = hero.querySelector('[data-cena-nome]');
    const botaoPausa = hero.querySelector('[data-pausar-cenas]');
    const relogio = hero.querySelector('[data-timecode]');
    const visor = hero.querySelector('.visor');
    const foco = hero.querySelector('[data-foco]');
    let atual = 0;
    let visivel = true;

    /* Troca de cenas */
    const irPara = (indice) => {
      if (indice === atual) return;
      const anterior = cenas[atual];
      anterior.classList.add('saindo');
      anterior.classList.remove('ativa');
      setTimeout(() => {
        if (!anterior.classList.contains('ativa')) anterior.classList.remove('saindo');
      }, 1500);
      cenas[indice].classList.remove('saindo');
      cenas[indice].classList.add('ativa');
      botoes.forEach((botao, i) => {
        botao.classList.toggle('ativa', i === indice);
        botao.setAttribute('aria-pressed', String(i === indice));
      });
      atual = indice;
      rotulo.textContent = `CENA ${doisDigitos(indice + 1)} · ${botoes[indice].dataset.nome.toUpperCase()}`;
      if (nomeCena) nomeCena.textContent = botoes[indice].dataset.nome;
    };

    botoes.forEach((botao, i) => botao.addEventListener('click', () => irPara(i)));

    // A barrinha vermelha da cena ativa enche; quando termina, passa para a próxima.
    hero.addEventListener('animationend', (e) => {
      if (reduzMovimento || !e.target.closest('.cena-botao__barra')) return;
      const proxima = (atual + 1) % cenas.length;
      const imagem = cenas[proxima];
      if (imagem.complete && imagem.naturalWidth) irPara(proxima);
      else imagem.addEventListener('load', () => irPara(proxima), { once: true });
    });

    const definirPausa = (pausado) => {
      hero.classList.toggle('pausado', pausado);
      botaoPausa.setAttribute('aria-pressed', String(pausado));
      botaoPausa.setAttribute('aria-label', pausado ? 'Continuar a troca de cenas' : 'Pausar a troca de cenas');
      botaoPausa.querySelector('use').setAttribute('href', pausado ? '#i-play' : '#i-pausa');
    };
    botaoPausa.addEventListener('click', () => definirPausa(!hero.classList.contains('pausado')));
    if (reduzMovimento) {
      definirPausa(true);
      botaoPausa.hidden = true;
    }

    /* Timecode que corre como numa câmera gravando */
    const inicio = performance.now();
    let ultimoTexto = '';
    let rodando = false;
    const tique = (agora) => {
      if (!visivel || document.hidden) {
        rodando = false;
        return;
      }
      const texto = timecode((agora - inicio) / 1000);
      if (texto !== ultimoTexto) relogio.textContent = ultimoTexto = texto;
      requestAnimationFrame(tique);
    };
    const ligarRelogio = () => {
      if (rodando) return;
      rodando = true;
      requestAnimationFrame(tique);
    };
    observarVisibilidade(hero, (estaVisivel) => {
      visivel = estaVisivel;
      hero.classList.toggle('fora', !estaVisivel);
      if (estaVisivel) ligarRelogio();
    }, 0.05);
    document.addEventListener('visibilitychange', () => !document.hidden && visivel && ligarRelogio());

    /* Quadrado de foco que segue o mouse (ou o toque) */
    let x = 0;
    let y = 0;
    let alvoX = 0;
    let alvoY = 0;
    let seguindo = false;
    let tempoTrava = null;

    const caixa = () => visor.getBoundingClientRect();
    const posicaoPadrao = () => {
      const r = caixa();
      return [r.width * (r.width < 700 ? 0.66 : 0.72), r.height * (r.width < 700 ? 0.3 : 0.42)];
    };
    const desenharFoco = () => {
      foco.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    };
    const seguir = () => {
      x += (alvoX - x) * 0.16;
      y += (alvoY - y) * 0.16;
      if (Math.abs(alvoX - x) + Math.abs(alvoY - y) < 0.4) {
        x = alvoX;
        y = alvoY;
        seguindo = false;
        desenharFoco();
        return;
      }
      desenharFoco();
      requestAnimationFrame(seguir);
    };
    const mirar = (px, py, imediato = false) => {
      const r = caixa();
      alvoX = Math.min(r.width - 56, Math.max(56, px));
      alvoY = Math.min(r.height - 40, Math.max(40, py));
      if (imediato || reduzMovimento) {
        x = alvoX;
        y = alvoY;
        desenharFoco();
        return;
      }
      if (!seguindo) {
        seguindo = true;
        requestAnimationFrame(seguir);
      }
    };
    const focar = () => {
      clearTimeout(tempoTrava);
      foco.classList.remove('travado');
      foco.classList.add('buscando');
      hero.classList.add('focando');
      setTimeout(() => {
        foco.classList.remove('buscando');
        hero.classList.remove('focando');
        foco.classList.add('travado');
        tempoTrava = setTimeout(() => foco.classList.remove('travado'), 1800);
      }, 170);
    };

    const [inicioX, inicioY] = posicaoPadrao();
    mirar(inicioX, inicioY, true);

    if (comMouse) {
      hero.addEventListener('pointermove', (e) => {
        const r = caixa();
        mirar(e.clientX - r.left, e.clientY - r.top);
      });
      hero.addEventListener('pointerleave', () => {
        const [px, py] = posicaoPadrao();
        mirar(px, py);
      });
    } else {
      window.addEventListener('resize', () => {
        const [px, py] = posicaoPadrao();
        mirar(px, py, true);
      });
    }

    hero.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      const r = caixa();
      mirar(e.clientX - r.left, e.clientY - r.top, !comMouse);
      focar();
    });

    if (!reduzMovimento) setTimeout(focar, 1300);
  }

  /* =========================================================
     2. Voo de drone: dois manches, fotos, voos automáticos
        e toque na imagem para voar até um ponto
     ========================================================= */
  const voo = document.querySelector('[data-voo]');
  if (voo) {
    const tela = voo.querySelector('[data-voo-tela]');
    const mapa = voo.querySelector('[data-voo-mapa]');
    const pincel = mapa.getContext('2d');
    const imagem = voo.querySelector('.voo__chao');
    const faixa = voo.querySelector('[data-voo-altura]');
    const saida = voo.querySelector('[data-voo-saida]');
    const medidor = voo.querySelector('[data-voo-medidor]');
    const bussola = voo.querySelector('[data-voo-bussola]');
    const marca = voo.querySelector('[data-voo-alvo]');
    const flashFoto = voo.querySelector('[data-voo-flash]');
    const galeria = voo.querySelector('[data-voo-galeria]');
    const chips = [...voo.querySelectorAll('[data-voo-auto]')];
    const chipSubir = voo.querySelector('[data-voo-auto="subir"]');
    const texto = {
      alt: voo.querySelector('[data-voo-alt]'),
      dist: voo.querySelector('[data-voo-dist]'),
      vel: voo.querySelector('[data-voo-vel]'),
      rumo: voo.querySelector('[data-voo-rumo]'),
      tempo: voo.querySelector('[data-voo-tempo]'),
      modo: voo.querySelector('[data-voo-modo]'),
      aviso: voo.querySelector('[data-voo-aviso]'),
      fotos: voo.querySelector('[data-voo-contador]'),
    };

    const MIN = Number(faixa.min);
    const MAX = Number(faixa.max);
    const EXPOENTE = Math.log(3.1) / Math.log(MAX / MIN);
    const METROS_NA_FOTO = 240; // largura aproximada, em metros, da área mostrada na foto
    const VOLTA = Math.PI * 2;
    const NOMES_MODO = {
      subir: 'SUBINDO',
      descer: 'DESCENDO',
      orbita: 'ÓRBITA',
      revelacao: 'REVELAÇÃO',
      espiral: 'ESPIRAL',
      voltar: 'VOLTANDO',
    };

    const estado = { alt: MIN, rumo: 0, x: 0, y: 0 };
    const vel = { alt: 0, rumo: 0, x: 0, y: 0 };
    const entrada = { subir: 0, girar: 0, frente: 0, lado: 0 };
    const teclas = new Set();
    let largura = 0;
    let altura = 0;
    let dpr = 1;
    let W = 0;
    let H = 0;
    let casa = { x: 0, y: 0 };
    let pronto = false;
    let visivel = false;
    let rodando = false;
    let redesenhar = true;
    let ultimo = 0;
    let alvoAltura = null;
    let destino = null;
    let automatico = null;
    let arrastandoFaixa = false;
    let sentidoChip = '';
    let modoAtual = '';
    let totalFotos = 0;
    let tempoAviso = null;
    let introFeita = false;

    const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
    const zonaMorta = (v) => (Math.abs(v) < 0.12 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.12) / 0.88));

    // Quanto do chão (em pixels da foto) cabe na tela, sem deixar a borda da foto aparecer.
    const larguraVisivel = () => {
      const k = altura / largura;
      const c = Math.abs(Math.cos(estado.rumo));
      const s = Math.abs(Math.sin(estado.rumo));
      const limite = 2 * Math.min(W / 2 / (c + k * s), H / 2 / (s + k * c));
      // Lá do alto ele vê ~70% da área: o resto fica para explorar voando.
      const total = Math.min(W, H / k) * 0.7;
      return Math.min(total / Math.pow(MAX / estado.alt, EXPOENTE), limite * 0.998);
    };

    // Mantém o drone dentro da área da foto. Devolve true se bateu no limite.
    const segurarNaFoto = () => {
      const meia = larguraVisivel() / 2;
      const k = altura / largura;
      const c = Math.abs(Math.cos(estado.rumo));
      const s = Math.abs(Math.sin(estado.rumo));
      const ex = Math.min(W / 2, meia * c + meia * k * s);
      const ey = Math.min(H / 2, meia * s + meia * k * c);
      const x = limitar(estado.x, ex, W - ex);
      const y = limitar(estado.y, ey, H - ey);
      const bateu = Math.abs(x - estado.x) > 0.5 || Math.abs(y - estado.y) > 0.5;
      estado.x = x;
      estado.y = y;
      return bateu;
    };

    const desenhar = () => {
      const escala = largura / larguraVisivel();
      pincel.setTransform(dpr, 0, 0, dpr, 0, 0);
      pincel.translate(largura / 2, altura / 2);
      pincel.rotate(-estado.rumo);
      pincel.scale(escala, escala);
      pincel.translate(-estado.x, -estado.y);
      pincel.drawImage(imagem, 0, 0, W, H);
    };

    // Converte um ponto da foto para a posição na tela (para a marca do destino).
    const naTela = (px, py) => {
      const escala = largura / larguraVisivel();
      const dx = (px - estado.x) * escala;
      const dy = (py - estado.y) * escala;
      const c = Math.cos(-estado.rumo);
      const s = Math.sin(-estado.rumo);
      return { x: largura / 2 + c * dx - s * dy, y: altura / 2 + s * dx + c * dy };
    };

    const avisar = (mensagem) => {
      texto.aviso.textContent = mensagem;
      texto.aviso.classList.add('visivel');
      clearTimeout(tempoAviso);
      tempoAviso = setTimeout(() => texto.aviso.classList.remove('visivel'), 1500);
    };

    const definirModo = (nome) => {
      if (nome === modoAtual) return;
      modoAtual = nome;
      texto.modo.textContent = nome;
    };

    const atualizarPainel = () => {
      const metrosPorPixel = METROS_NA_FOTO / W;
      const metros = Math.round(estado.alt);
      texto.alt.textContent = metros;
      texto.dist.textContent = Math.round(Math.hypot(estado.x - casa.x, estado.y - casa.y) * metrosPorPixel);
      const horizontal = Math.hypot(vel.x, vel.y) * metrosPorPixel * 0.1;
      const rapidez = Math.hypot(horizontal, vel.alt * 0.35);
      texto.vel.textContent = Math.min(rapidez, 15).toFixed(1).replace('.', ',');
      const graus = Math.round((((estado.rumo % VOLTA) + VOLTA) % VOLTA) * (180 / Math.PI)) % 360;
      texto.rumo.textContent = String(graus).padStart(3, '0');
      bussola.style.transform = `rotate(${(-estado.rumo).toFixed(3)}rad)`;
      medidor.style.height = `${((estado.alt - MIN) / (MAX - MIN)) * 100}%`;
      saida.textContent = `${metros} m`;
      if (!arrastandoFaixa) faixa.value = metros;
      faixa.style.setProperty('--p', `${((Number(faixa.value) - MIN) / (MAX - MIN)) * 100}%`);

      const sentido = estado.alt < (MIN + MAX) / 2 ? 'subir' : 'descer';
      if (sentido !== sentidoChip) {
        sentidoChip = sentido;
        chipSubir.querySelector('[data-rotulo]').textContent = sentido === 'subir' ? 'Subir' : 'Descer';
        chipSubir.querySelector('use').setAttribute('href', sentido === 'subir' ? '#i-subir' : '#i-descer');
      }

      if (destino) {
        const ponto = naTela(destino.x, destino.y);
        marca.style.transform = `translate(${ponto.x.toFixed(1)}px, ${ponto.y.toFixed(1)}px)`;
      }
    };

    /* Voos automáticos: cada um é uma sequência de trechos */
    const ROTEIROS = {
      subir: () => {
        const alvo = estado.alt < (MIN + MAX) / 2 ? MAX : MIN;
        return [{ dur: Math.abs(alvo - estado.alt) / 26 + 0.5, para: { alt: alvo } }];
      },
      orbita: () => [
        { dur: 1.4, para: { alt: limitar(estado.alt, 32, 70) } },
        { dur: 9, para: { rumo: estado.rumo + VOLTA }, linear: true },
      ],
      revelacao: () => [
        { dur: 1.4, para: { alt: MIN + 2, rumo: estado.rumo - 0.5 } },
        { dur: 6.5, para: { alt: MAX, rumo: estado.rumo + 0.6 } },
      ],
      espiral: () => [
        { dur: 1.4, para: { alt: MIN + 6 } },
        { dur: 8.5, para: { alt: MAX - 12, rumo: estado.rumo + VOLTA * 1.5 } },
      ],
      voltar: () => [{ dur: 3.4, para: { x: casa.x, y: casa.y, alt: 60, rumo: Math.round(estado.rumo / VOLTA) * VOLTA } }],
    };

    const marcarChip = (nome) => chips.forEach((chip) => chip.classList.toggle('ativo', chip.dataset.vooAuto === nome));

    const terminarAutomatico = () => {
      if (!automatico) return;
      automatico = null;
      estado.rumo = ((estado.rumo % VOLTA) + VOLTA) % VOLTA;
      marcarChip(null);
    };

    const iniciarAutomatico = (nome) => {
      if (!pronto) return;
      const trechos = ROTEIROS[nome]();
      const modo = nome === 'subir' ? (trechos[0].para.alt === MAX ? 'subir' : 'descer') : nome;
      destino = null;
      alvoAltura = null;
      marca.classList.remove('visivel');
      if (reduzMovimento) {
        trechos.forEach((trecho) => Object.assign(estado, trecho.para));
        estado.rumo = ((estado.rumo % VOLTA) + VOLTA) % VOLTA;
        segurarNaFoto();
        redesenhar = true;
        ligar();
        return;
      }
      automatico = { chip: nome, modo, trechos, indice: 0, inicio: performance.now(), de: { ...estado } };
      marcarChip(nome);
      ligar();
    };

    const passoAutomatico = (agora) => {
      const a = automatico;
      const trecho = a.trechos[a.indice];
      const t = Math.min(1, (agora - a.inicio) / 1000 / trecho.dur);
      const e = trecho.linear ? t : suavizar(t);
      Object.keys(trecho.para).forEach((chave) => {
        estado[chave] = a.de[chave] + (trecho.para[chave] - a.de[chave]) * e;
      });
      if (t < 1) return;
      a.indice += 1;
      if (a.indice >= a.trechos.length) {
        terminarAutomatico();
      } else {
        a.inicio = agora;
        a.de = { ...estado };
      }
    };

    // Lê os manches e o teclado e move o drone. Devolve true se algo mudou.
    const atualizar = (agora, dt) => {
      const eixo = (valor, mais, menos) => limitar(valor + (teclas.has(mais) ? 1 : 0) - (teclas.has(menos) ? 1 : 0), -1, 1);
      const subir = eixo(entrada.subir, 'w', 's');
      const girar = eixo(entrada.girar, 'd', 'a');
      const frente = eixo(entrada.frente, 'arrowup', 'arrowdown');
      const lado = eixo(entrada.lado, 'arrowright', 'arrowleft');
      const manual = subir !== 0 || girar !== 0 || frente !== 0 || lado !== 0;
      if (manual) {
        terminarAutomatico();
        if (destino) {
          destino = null;
          marca.classList.remove('visivel');
        }
        if (subir) alvoAltura = null;
      }

      const antes = { ...estado };
      if (automatico) {
        passoAutomatico(agora);
        if (automatico) {
          vel.x = (estado.x - antes.x) / dt;
          vel.y = (estado.y - antes.y) / dt;
          vel.alt = (estado.alt - antes.alt) / dt;
          vel.rumo = (estado.rumo - antes.rumo) / dt;
        } else {
          // O voo automático acabou: o drone para no lugar.
          vel.x = 0;
          vel.y = 0;
          vel.alt = 0;
          vel.rumo = 0;
        }
      } else {
        const solo = larguraVisivel() * 0.55;
        let alvoX = (Math.sin(estado.rumo) * frente + Math.cos(estado.rumo) * lado) * solo;
        let alvoY = (-Math.cos(estado.rumo) * frente + Math.sin(estado.rumo) * lado) * solo;
        if (destino) {
          const dx = destino.x - estado.x;
          const dy = destino.y - estado.y;
          const d = Math.hypot(dx, dy);
          if (d < 1.5) {
            destino = null;
            marca.classList.remove('visivel');
          } else {
            const v = Math.min(solo * 1.3, d * 2.4);
            alvoX = (dx / d) * v;
            alvoY = (dy / d) * v;
          }
        }
        let alvoSubida = subir * 16;
        if (alvoAltura !== null) {
          const diferenca = alvoAltura - estado.alt;
          alvoSubida = limitar(diferenca * 3, -40, 40);
          if (Math.abs(diferenca) < 0.05) {
            estado.alt = alvoAltura;
            alvoAltura = null;
            alvoSubida = 0;
          }
        }
        const suave = 1 - Math.exp(-dt * 7);
        vel.alt += (alvoSubida - vel.alt) * suave;
        vel.rumo += (girar * 1.5 - vel.rumo) * suave;
        vel.x += (alvoX - vel.x) * suave;
        vel.y += (alvoY - vel.y) * suave;
        estado.alt = limitar(estado.alt + vel.alt * dt, MIN, MAX);
        estado.rumo += vel.rumo * dt;
        estado.x += vel.x * dt;
        estado.y += vel.y * dt;
      }

      const bateu = segurarNaFoto();
      if (bateu && !automatico && (frente || lado || destino)) {
        avisar('LIMITE DA ÁREA');
        destino = null;
        marca.classList.remove('visivel');
      }
      definirModo(automatico ? NOMES_MODO[automatico.modo] : destino ? 'INDO AO PONTO' : 'MANUAL');

      const mudou =
        Math.abs(estado.x - antes.x) + Math.abs(estado.y - antes.y) + Math.abs(estado.alt - antes.alt) + Math.abs(estado.rumo - antes.rumo) > 1e-4;
      if (!mudou && !manual && !automatico && !destino && alvoAltura === null) {
        vel.x = 0;
        vel.y = 0;
        vel.alt = 0;
        vel.rumo = 0;
      }
      return mudou;
    };

    const quadro = (agora) => {
      if (!rodando) return;
      const dt = Math.min(0.05, (agora - ultimo) / 1000) || 0.016;
      ultimo = agora;
      const mudou = atualizar(agora, dt);
      if (mudou || redesenhar) {
        desenhar();
        atualizarPainel();
        redesenhar = false;
      }
      requestAnimationFrame(quadro);
    };

    function ligar() {
      redesenhar = true;
      if (rodando || !visivel || !pronto) return;
      rodando = true;
      ultimo = performance.now();
      requestAnimationFrame(quadro);
    }

    const medir = () => {
      const r = tela.getBoundingClientRect();
      if (!r.width) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      largura = r.width;
      altura = r.height;
      mapa.width = Math.round(largura * dpr);
      mapa.height = Math.round(altura * dpr);
      pincel.imageSmoothingEnabled = true;
      pincel.imageSmoothingQuality = 'high';
      if (!pronto) return;
      segurarNaFoto();
      desenhar();
      atualizarPainel();
    };

    const comecarIntro = () => {
      if (introFeita || !pronto || !visivel || reduzMovimento) return;
      introFeita = true;
      setTimeout(() => iniciarAutomatico('revelacao'), 500);
    };

    const preparar = () => {
      if (pronto || !imagem.naturalWidth) return;
      W = imagem.naturalWidth;
      H = imagem.naturalHeight;
      casa = { x: W / 2, y: H / 2 };
      estado.x = W * Number(imagem.dataset.focoX || 0.5);
      estado.y = H * Number(imagem.dataset.focoY || 0.5);
      pronto = true;
      tela.classList.add('pronto');
      medir();
      ligar();
      comecarIntro();
    };
    if (imagem.complete && imagem.naturalWidth) preparar();
    else imagem.addEventListener('load', preparar, { once: true });
    if ('ResizeObserver' in window) new ResizeObserver(medir).observe(tela);
    else window.addEventListener('resize', medir);

    observarVisibilidade(voo, (estaVisivel) => {
      visivel = estaVisivel;
      if (estaVisivel) {
        ligar();
        comecarIntro();
      } else {
        rodando = false;
        teclas.clear();
      }
    }, 0.3);

    /* Manches (joysticks) */
    voo.querySelectorAll('[data-manche]').forEach((manche) => {
      const base = manche.querySelector('.manche__base');
      const pino = manche.querySelector('.manche__pino');
      const esquerdo = manche.dataset.manche === 'esquerdo';
      let ponteiro = null;
      const aplicar = (nx, ny) => {
        if (esquerdo) {
          entrada.girar = zonaMorta(nx);
          entrada.subir = zonaMorta(-ny);
        } else {
          entrada.lado = zonaMorta(nx);
          entrada.frente = zonaMorta(-ny);
        }
      };
      const mover = (e) => {
        const r = base.getBoundingClientRect();
        const curso = r.width / 2 - pino.offsetWidth / 2 - 4;
        let dx = e.clientX - (r.left + r.width / 2);
        let dy = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy);
        if (d > curso) {
          dx *= curso / d;
          dy *= curso / d;
        }
        pino.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
        aplicar(dx / curso, dy / curso);
        ligar();
      };
      const soltar = () => {
        if (ponteiro === null) return;
        ponteiro = null;
        manche.classList.remove('segurando');
        pino.style.transform = '';
        aplicar(0, 0);
      };
      base.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        ponteiro = e.pointerId;
        try {
          base.setPointerCapture(e.pointerId);
        } catch (erro) {
          /* sem captura: o manche ainda funciona enquanto o dedo estiver em cima */
        }
        manche.classList.add('segurando');
        mover(e);
      });
      base.addEventListener('pointermove', (e) => e.pointerId === ponteiro && mover(e));
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((tipo) =>
        base.addEventListener(tipo, (e) => e.pointerId === ponteiro && soltar())
      );
    });

    /* Teclado (com a visão do drone selecionada) */
    const TECLAS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
    tela.addEventListener('keydown', (e) => {
      const tecla = e.key.toLowerCase();
      if (tecla === ' ' || tecla === 'enter') {
        e.preventDefault();
        if (!e.repeat) tirarFoto();
        return;
      }
      if (!TECLAS.includes(tecla)) return;
      e.preventDefault();
      teclas.add(tecla);
      ligar();
    });
    tela.addEventListener('keyup', (e) => teclas.delete(e.key.toLowerCase()));
    tela.addEventListener('blur', () => teclas.clear());

    /* Toque na imagem: o drone voa até o ponto */
    tela.addEventListener('click', (e) => {
      if (!pronto) return;
      const r = tela.getBoundingClientRect();
      const sx = e.clientX - r.left - largura / 2;
      const sy = e.clientY - r.top - altura / 2;
      const escala = largura / larguraVisivel();
      const c = Math.cos(estado.rumo);
      const s = Math.sin(estado.rumo);
      destino = {
        x: estado.x + (c * sx - s * sy) / escala,
        y: estado.y + (s * sx + c * sy) / escala,
      };
      terminarAutomatico();
      marca.classList.add('visivel');
      avisar('VOANDO ATÉ O PONTO');
      ligar();
    });

    /* Foto: flash, som do obturador e miniatura na galeria */
    const somObturador = () => {
      const ctx = obterAudio();
      if (!ctx) return;
      [0, 0.07].forEach((atraso, i) => {
        const t = ctx.currentTime + 0.01 + atraso;
        const fonte = ctx.createBufferSource();
        fonte.buffer = ruido(ctx);
        const filtro = ctx.createBiquadFilter();
        filtro.type = 'bandpass';
        filtro.frequency.value = i ? 2600 : 3800;
        filtro.Q.value = 1.2;
        const volume = ctx.createGain();
        volume.gain.setValueAtTime(0.0001, t);
        volume.gain.exponentialRampToValueAtTime(0.4, t + 0.002);
        volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        fonte.connect(filtro).connect(volume).connect(ctx.destination);
        fonte.start(t, Math.random() * 0.5);
        fonte.stop(t + 0.07);
      });
    };

    function tirarFoto() {
      if (!pronto) return;
      desenhar();
      const mini = document.createElement('canvas');
      mini.width = 320;
      mini.height = Math.round((320 * altura) / largura);
      mini.getContext('2d').drawImage(mapa, 0, 0, mini.width, mini.height);
      const foto = document.createElement('figure');
      foto.className = 'voo__foto';
      const legenda = document.createElement('figcaption');
      legenda.textContent = `${Math.round(estado.alt)} m · ${texto.rumo.textContent}°`;
      foto.append(mini, legenda);
      galeria.prepend(foto);
      while (galeria.children.length > 4) galeria.lastElementChild.remove();
      galeria.classList.add('com-fotos');
      totalFotos += 1;
      texto.fotos.textContent = totalFotos === 1 ? '1 foto' : `${totalFotos} fotos`;
      if (!reduzMovimento) {
        flashFoto.classList.remove('piscar');
        void flashFoto.offsetWidth;
        flashFoto.classList.add('piscar');
      }
      somObturador();
      avisar('FOTO SALVA');
    }
    voo.querySelector('[data-voo-foto]').addEventListener('click', tirarFoto);

    /* Botões de voo automático (tocar de novo interrompe) */
    chips.forEach((chip) =>
      chip.addEventListener('click', () => {
        if (automatico && automatico.chip === chip.dataset.vooAuto) terminarAutomatico();
        else iniciarAutomatico(chip.dataset.vooAuto);
      })
    );

    /* Barra de altura */
    faixa.addEventListener('input', () => {
      arrastandoFaixa = true;
      terminarAutomatico();
      alvoAltura = Number(faixa.value);
      ligar();
    });
    faixa.addEventListener('change', () => {
      arrastandoFaixa = false;
    });

    // Cronômetro do REC enquanto o drone está na tela
    let segundos = 0;
    setInterval(() => {
      if (!visivel || document.hidden) return;
      segundos += 1;
      texto.tempo.textContent = minutos(segundos);
    }, 1000);
  }

  /* =========================================================
     3. Antes e depois da cor
     ========================================================= */
  const comparar = document.querySelector('[data-comparar]');
  if (comparar) {
    const quadro = comparar.querySelector('[data-comparar-quadro]');
    const alca = comparar.querySelector('[data-comparar-alca]');
    const rotuloEstilo = comparar.querySelector('[data-rotulo-estilo]');
    const imagens = [...quadro.querySelectorAll('[data-estilo-cor]')];
    let corte = 50;
    let arrastando = false;
    let tocado = false;
    let demo = null;

    const definir = (valor) => {
      corte = Math.min(100, Math.max(0, valor));
      quadro.style.setProperty('--corte', `${corte.toFixed(2)}%`);
      const v = Math.round(corte);
      alca.setAttribute('aria-valuenow', String(v));
      alca.setAttribute('aria-valuetext', `${v}% da imagem sem tratamento de cor`);
    };

    const medir = () => quadro.style.setProperty('--largura', `${quadro.clientWidth}px`);
    medir();
    if ('ResizeObserver' in window) new ResizeObserver(medir).observe(quadro);
    else window.addEventListener('resize', medir);

    const pararDemo = () => {
      tocado = true;
      if (demo) cancelAnimationFrame(demo);
      demo = null;
    };
    const valorDoPonteiro = (e) => {
      const r = quadro.getBoundingClientRect();
      return ((e.clientX - r.left) / r.width) * 100;
    };

    quadro.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pararDemo();
      arrastando = true;
      quadro.classList.add('arrastando');
      if (quadro.setPointerCapture) quadro.setPointerCapture(e.pointerId);
      definir(valorDoPonteiro(e));
    });
    quadro.addEventListener('pointermove', (e) => arrastando && definir(valorDoPonteiro(e)));
    const soltar = () => {
      arrastando = false;
      quadro.classList.remove('arrastando');
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((tipo) => quadro.addEventListener(tipo, soltar));

    alca.addEventListener('keydown', (e) => {
      const passos = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -20, PageUp: 20 };
      let novo = null;
      if (e.key in passos) novo = corte + passos[e.key];
      if (e.key === 'Home') novo = 0;
      if (e.key === 'End') novo = 100;
      if (novo === null) return;
      e.preventDefault();
      pararDemo();
      definir(novo);
    });

    comparar.querySelectorAll('input[name="estilo-cor"]').forEach((opcao) =>
      opcao.addEventListener('change', () => {
        imagens.forEach((img) => img.classList.toggle('ativa', img.dataset.estiloCor === opcao.value));
        rotuloEstilo.textContent = opcao.dataset.nome;
      })
    );

    // Demonstração: a barra passeia sozinha uma vez, para mostrar que dá para arrastar.
    const animarDemo = () => {
      if (tocado) return;
      const chaves = [[0, 50], [900, 18], [2100, 82], [3000, 50]];
      const comeco = performance.now();
      const quadroDemo = (agora) => {
        const t = agora - comeco;
        let i = 0;
        while (i < chaves.length - 2 && t > chaves[i + 1][0]) i += 1;
        const [t0, v0] = chaves[i];
        const [t1, v1] = chaves[i + 1];
        definir(v0 + (v1 - v0) * suavizar(Math.min(1, (t - t0) / (t1 - t0))));
        demo = t < chaves[chaves.length - 1][0] ? requestAnimationFrame(quadroDemo) : null;
      };
      demo = requestAnimationFrame(quadroDemo);
    };
    if (!reduzMovimento) quandoAparecer(quadro, () => setTimeout(animarDemo, 400), 0.6);
  }

  /* =========================================================
     4. Formatos de vídeo
     ========================================================= */
  const enquadro = document.querySelector('[data-enquadro]');
  if (enquadro) {
    const janela = enquadro.querySelector('[data-enquadro-janela]');
    const selo = enquadro.querySelector('[data-enquadro-selo]');
    const opcoes = [...document.querySelectorAll('input[name="formato"]')];
    const focoX = Number(enquadro.dataset.focoX || 0.5);
    let automatico = !reduzMovimento;
    let timer = null;

    const aplicar = () => {
      const escolhido = opcoes.find((o) => o.checked) || opcoes[0];
      const [largura, altura] = escolhido.value.split(':').map(Number);
      const proporcao = largura / altura;
      const W = enquadro.clientWidth;
      const H = enquadro.clientHeight;
      if (!W || !H) return;
      let h = H * 0.86;
      let w = h * proporcao;
      if (w > W * 0.9) {
        w = W * 0.9;
        h = w / proporcao;
      }
      const margem = W * 0.05;
      const centro = Math.min(W - margem - w / 2, Math.max(margem + w / 2, W * focoX));
      janela.style.width = `${w}px`;
      janela.style.height = `${h}px`;
      janela.style.left = `${centro}px`;
      janela.dataset.tipo = proporcao < 0.95 ? 'vertical' : proporcao > 1.2 ? 'horizontal' : 'quadrado';
      selo.textContent = escolhido.dataset.rotulo;
    };

    const parar = () => {
      clearInterval(timer);
      timer = null;
    };
    const avancar = () => {
      const i = opcoes.findIndex((o) => o.checked);
      opcoes[(i + 1) % opcoes.length].checked = true;
      aplicar();
    };

    opcoes.forEach((o) =>
      o.addEventListener('change', () => {
        automatico = false;
        parar();
        aplicar();
      })
    );
    if ('ResizeObserver' in window) new ResizeObserver(aplicar).observe(enquadro);
    else window.addEventListener('resize', aplicar);

    observarVisibilidade(enquadro, (visivel) => {
      if (visivel && automatico && !timer) timer = setInterval(avancar, 2600);
      if (!visivel) parar();
    }, 0.5);

    aplicar();
  }

  /* =========================================================
     5. Linha do tempo (Como funciona)
     ========================================================= */
  const ilha = document.querySelector('[data-ilha]');
  if (ilha) {
    const etapas = [...ilha.querySelectorAll('[data-etapas] li')].map((li) => ({
      titulo: li.querySelector('b').textContent.trim(),
      texto: li.querySelector('span').textContent.trim(),
      selo: li.dataset.selo,
      dur: Number(li.dataset.dur),
      cor: li.dataset.cor,
    }));
    const quadros = [...ilha.querySelectorAll('.ilha__quadro')];
    const linha = ilha.querySelector('[data-linha]');
    const areaClipes = ilha.querySelector('[data-clipes]');
    const onda = ilha.querySelector('[data-onda]');
    const agulha = ilha.querySelector('[data-agulha]');
    const play = ilha.querySelector('[data-ilha-play]');
    const legenda = ilha.querySelector('.ilha__legenda');
    const numero = ilha.querySelector('[data-etapa-num]');
    const titulo = ilha.querySelector('[data-etapa-titulo]');
    const texto = ilha.querySelector('[data-etapa-texto]');
    const selo = ilha.querySelector('[data-etapa-selo]');
    const tc = ilha.querySelector('[data-ilha-tc]');
    const atualTexto = ilha.querySelector('[data-ilha-atual]');
    const totalTexto = ilha.querySelector('[data-ilha-total]');

    const TOTAL = etapas.reduce((soma, e) => soma + e.dur, 0);
    const inicios = [];
    etapas.reduce((acumulado, e, i) => {
      inicios[i] = acumulado;
      return acumulado + e.dur;
    }, 0);

    let tempo = 0;
    let tocando = false;
    let ultimo = 0;
    let etapaAtual = -1;
    let arrastando = false;
    let tocavaAntes = false;

    const etapaEm = (t) => {
      let i = 0;
      while (i < etapas.length - 1 && t >= inicios[i + 1]) i += 1;
      return i;
    };

    const mostrarEtapa = (i) => {
      if (i === etapaAtual) return;
      etapaAtual = i;
      quadros.forEach((q, j) => q.classList.toggle('ativo', j === i));
      clipes.forEach((c, j) => c.classList.toggle('ativo', j === i));
      ilha.dataset.etapa = String(i);
      numero.textContent = `Etapa ${i + 1} de ${etapas.length}`;
      titulo.textContent = etapas[i].titulo;
      texto.textContent = etapas[i].texto;
      selo.textContent = etapas[i].selo;
      if (!reduzMovimento) {
        legenda.classList.remove('entrar');
        void legenda.offsetWidth;
        legenda.classList.add('entrar');
      }
    };

    const posicionar = (t) => {
      tempo = Math.min(TOTAL, Math.max(0, t));
      linha.style.setProperty('--pos', (tempo / TOTAL).toFixed(4));
      atualTexto.textContent = minutos(tempo);
      tc.textContent = timecode(tempo);
      const i = etapaEm(tempo);
      mostrarEtapa(i);
      agulha.setAttribute('aria-valuenow', tempo.toFixed(1));
      agulha.setAttribute('aria-valuetext', `${minutos(tempo)}, etapa ${i + 1}: ${etapas[i].titulo}`);
    };

    const atualizarBotao = () => {
      play.querySelector('use').setAttribute('href', tocando ? '#i-pausa' : '#i-play');
      play.setAttribute('aria-label', tocando ? 'Pausar' : 'Reproduzir as etapas');
    };
    const quadroAnimacao = (agora) => {
      if (!tocando) return;
      const dt = Math.min(0.1, (agora - ultimo) / 1000);
      ultimo = agora;
      posicionar(tempo + dt);
      if (tempo >= TOTAL) {
        pausar();
        return;
      }
      requestAnimationFrame(quadroAnimacao);
    };
    /* Música tranquila enquanto as etapas tocam (com botão de mudo) */
    const botaoSom = ilha.querySelector('[data-ilha-som]');
    let querSom = true; // preferência da pessoa
    let liberado = false; // o navegador só deixa tocar som depois de um clique
    let comMusica = false;
    const somLigado = () => querSom && (comMusica || !tocando);
    const atualizarSom = () => {
      const ligado = somLigado();
      botaoSom.classList.toggle('mudo', !ligado);
      botaoSom.classList.toggle('tocando', comMusica);
      botaoSom.querySelector('use').setAttribute('href', ligado ? '#i-som' : '#i-mudo');
      botaoSom.setAttribute('aria-label', ligado ? 'Desligar a música' : 'Ligar a música');
    };
    const donoMusica = {
      aoParar: () => {
        comMusica = false;
        atualizarSom();
      },
    };
    const ligarMusica = () => {
      if (comMusica || !querSom || !liberado || !tocando) return;
      comMusica = musica.tocar(donoMusica);
    };
    const desligarMusica = () => {
      if (musica.donoAtual() === donoMusica) musica.parar();
      comMusica = false;
    };

    const tocar = (peloUsuario = false) => {
      if (peloUsuario) liberado = true;
      if (!tocando) {
        if (tempo >= TOTAL - 0.05) posicionar(0);
        tocando = true;
        ultimo = performance.now();
        atualizarBotao();
        requestAnimationFrame(quadroAnimacao);
      }
      ligarMusica();
      atualizarSom();
    };
    const pausar = () => {
      tocando = false;
      atualizarBotao();
      desligarMusica();
      atualizarSom();
    };

    botaoSom.addEventListener('click', () => {
      if (somLigado()) {
        querSom = false;
        desligarMusica();
      } else {
        querSom = true;
        liberado = true;
        ligarMusica();
      }
      atualizarSom();
    });

    /* Monta os clipes da faixa de vídeo */
    areaClipes.style.setProperty('--total', TOTAL);
    totalTexto.textContent = minutos(TOTAL);
    agulha.setAttribute('aria-valuemax', String(TOTAL));
    const clipes = etapas.map((etapa, i) => {
      const clipe = document.createElement('button');
      clipe.type = 'button';
      clipe.className = 'clipe';
      clipe.style.setProperty('--ini', inicios[i]);
      clipe.style.setProperty('--dur', etapa.dur);
      clipe.style.setProperty('--cor', etapa.cor);
      const img = quadros[i] && quadros[i].querySelector('img');
      if (img) clipe.style.setProperty('--miniatura', `url("${img.getAttribute('src').replace(/w=\d+/, 'w=240')}")`);
      clipe.innerHTML = `<b>${i + 1}</b><span>${etapa.titulo}</span>`;
      clipe.setAttribute('aria-label', `Ir para a etapa ${i + 1}: ${etapa.titulo}`);
      // Pelo teclado (Enter ou espaço), pula para o começo da etapa.
      clipe.addEventListener('click', (e) => {
        if (e.detail !== 0) return;
        pausar();
        posicionar(inicios[i]);
      });
      areaClipes.appendChild(clipe);
      return clipe;
    });

    /* Onda da faixa de áudio */
    const barras = 150;
    let caminho = '';
    for (let i = 0; i < barras; i += 1) {
      const t = i / barras;
      const forca = 0.22 + 0.78 * Math.abs(Math.sin(t * 9.3) * Math.cos(t * 23.7 + 1.2)) * (0.65 + 0.35 * Math.sin(t * 3.1 + 0.4));
      const h = Math.max(3, forca * 36);
      const px = ((i + 0.5) / barras) * 100;
      caminho += `M${px.toFixed(2)} ${(20 - h / 2).toFixed(2)}V${(20 + h / 2).toFixed(2)}`;
    }
    onda.innerHTML = `<path d="${caminho}"/>`;

    /* Controles */
    play.addEventListener('click', () => (tocando ? pausar() : tocar(true)));
    ilha.querySelector('[data-ilha-anterior]').addEventListener('click', () => {
      const i = etapaEm(tempo);
      posicionar(inicios[tempo - inicios[i] > 1.2 || i === 0 ? i : i - 1]);
    });
    ilha.querySelector('[data-ilha-proxima]').addEventListener('click', () => {
      const i = etapaEm(tempo);
      posicionar(i < etapas.length - 1 ? inicios[i + 1] : TOTAL);
    });

    /* Arrastar a agulha (ou clicar em qualquer ponto da linha) */
    const tempoDoPonteiro = (e) => {
      const r = areaClipes.getBoundingClientRect();
      return ((e.clientX - r.left) / r.width) * TOTAL;
    };
    linha.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      arrastando = true;
      tocavaAntes = tocando;
      pausar();
      if (linha.setPointerCapture) linha.setPointerCapture(e.pointerId);
      posicionar(tempoDoPonteiro(e));
    });
    linha.addEventListener('pointermove', (e) => arrastando && posicionar(tempoDoPonteiro(e)));
    const soltar = () => {
      if (!arrastando) return;
      arrastando = false;
      if (tocavaAntes && tempo < TOTAL) tocar(true);
    };
    ['pointerup', 'pointercancel'].forEach((tipo) => linha.addEventListener(tipo, soltar));

    agulha.addEventListener('keydown', (e) => {
      const passos = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5 };
      let novo = null;
      if (e.key in passos) novo = tempo + passos[e.key];
      if (e.key === 'Home') novo = 0;
      if (e.key === 'End') novo = TOTAL;
      if (novo === null) return;
      e.preventDefault();
      pausar();
      posicionar(novo);
    });

    posicionar(0);
    atualizarSom();

    // Toca sozinha uma vez quando aparece (sem som, até a pessoa clicar); pausa se sair da tela.
    if (!reduzMovimento) {
      quandoAparecer(ilha, () => setTimeout(() => !tocando && !arrastando && tempo === 0 && tocar(), 500), 0.45);
    }
    observarVisibilidade(ilha, (visivel) => !visivel && tocando && pausar());
  }

  /* =========================================================
     6. Claquete
     ========================================================= */
  const claquete = document.querySelector('[data-claquete]');
  if (claquete) {
    const take = claquete.querySelector('[data-claquete-take]');
    const dica = claquete.querySelector('[data-claquete-dica]');
    const flash = document.querySelector('[data-flash]');
    const textoDica = dica.textContent;
    let numeroTake = 1;
    const prepararAudio = obterAudio;

    // Estalo de madeira: um ruído curto e um "toc" grave.
    const estalo = (ctx, atraso) => {
      if (!ctx) return;
      const agora = ctx.currentTime + atraso;
      const duracao = 0.12;
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duracao), ctx.sampleRate);
      const dados = buffer.getChannelData(0);
      for (let i = 0; i < dados.length; i += 1) dados[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / dados.length, 6);
      const ruido = ctx.createBufferSource();
      ruido.buffer = buffer;
      const filtro = ctx.createBiquadFilter();
      filtro.type = 'bandpass';
      filtro.frequency.value = 2200;
      filtro.Q.value = 0.8;
      const volumeRuido = ctx.createGain();
      volumeRuido.gain.value = 0.6;
      ruido.connect(filtro).connect(volumeRuido).connect(ctx.destination);

      const madeira = ctx.createOscillator();
      madeira.type = 'triangle';
      madeira.frequency.setValueAtTime(300, agora);
      madeira.frequency.exponentialRampToValueAtTime(110, agora + 0.07);
      const volumeMadeira = ctx.createGain();
      volumeMadeira.gain.setValueAtTime(0.0001, agora);
      volumeMadeira.gain.exponentialRampToValueAtTime(0.42, agora + 0.003);
      volumeMadeira.gain.exponentialRampToValueAtTime(0.0001, agora + 0.11);
      madeira.connect(volumeMadeira).connect(ctx.destination);

      ruido.start(agora);
      madeira.start(agora);
      madeira.stop(agora + 0.12);
    };

    claquete.addEventListener('click', () => {
      if (claquete.classList.contains('batendo')) return;
      const atraso = reduzMovimento ? 0 : 0.105;
      estalo(prepararAudio(), atraso);
      claquete.classList.add('batendo');
      dica.textContent = 'Ação! 🎬';
      setTimeout(() => {
        if (!flash || reduzMovimento) return;
        flash.classList.remove('piscar');
        void flash.offsetWidth;
        flash.classList.add('piscar');
      }, atraso * 1000);
      setTimeout(() => {
        claquete.classList.remove('batendo');
        numeroTake += 1;
        take.textContent = numeroTake;
      }, 650);
      setTimeout(() => (dica.textContent = textoDica), 1700);
    });
  }

  /* =========================================================
     7. Reflexo dos cards: um brilho de luz acompanha o mouse
     ========================================================= */
  const cartoesReflexo = document.querySelectorAll('.recursos li, .pilares li');
  if (cartoesReflexo.length && comMouse && !reduzMovimento) {
    cartoesReflexo.forEach((cartao) => {
      cartao.addEventListener('pointermove', (e) => {
        const r = cartao.getBoundingClientRect();
        cartao.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(0)}px`);
        cartao.style.setProperty('--my', `${(e.clientY - r.top).toFixed(0)}px`);
      });
      cartao.addEventListener('pointerleave', () => {
        cartao.style.removeProperty('--mx');
        cartao.style.removeProperty('--my');
      });
    });
  }

  /* =========================================================
     8. Cards de serviço: inclinam com o mouse, ganham brilho
        e a foto se mexe por dentro, como numa câmera
     ========================================================= */
  const cartoesServico = document.querySelectorAll('.servico');
  if (cartoesServico.length) {
    // Depois de aparecer na tela, o card fica livre para os efeitos
    // (no celular, um reflexo atravessa o card uma vez).
    const marcarPronto = (cartao) => cartao.classList.add('pronto');
    if ('IntersectionObserver' in window) {
      const observadorServicos = new IntersectionObserver(
        (entradas) =>
          entradas.forEach((entrada) => {
            if (!entrada.isIntersecting) return;
            setTimeout(() => marcarPronto(entrada.target), reduzMovimento ? 0 : 1100);
            observadorServicos.unobserve(entrada.target);
          }),
        { threshold: 0.2 }
      );
      cartoesServico.forEach((cartao) => observadorServicos.observe(cartao));
    } else {
      cartoesServico.forEach(marcarPronto);
    }
  }

  if (cartoesServico.length && comMouse && !reduzMovimento) {
    cartoesServico.forEach((cartao) => {
      let quadro = 0;
      cartao.addEventListener('pointermove', (e) => {
        const r = cartao.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        const limite = r.width > 600 ? 3 : 5; // graus: cards grandes inclinam menos
        cancelAnimationFrame(quadro);
        quadro = requestAnimationFrame(() => {
          cartao.classList.add('movendo');
          cartao.style.setProperty('--rx', `${(-y * limite).toFixed(2)}deg`);
          cartao.style.setProperty('--ry', `${(x * limite).toFixed(2)}deg`);
          cartao.style.setProperty('--px', x.toFixed(3));
          cartao.style.setProperty('--py', y.toFixed(3));
          cartao.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(0)}px`);
          cartao.style.setProperty('--my', `${(e.clientY - r.top).toFixed(0)}px`);
        });
      });
      cartao.addEventListener('pointerleave', () => {
        cancelAnimationFrame(quadro);
        cartao.classList.remove('movendo');
        ['--rx', '--ry', '--px', '--py', '--mx', '--my'].forEach((p) => cartao.style.removeProperty(p));
      });
    });
  }
})();
