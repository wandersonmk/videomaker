/* =========================================================
   WSS Filmes · efeitos de rolagem
   Cada bloco do site se monta quando entra na tela e se desmonta
   quando sai por cima. Tudo preso à rolagem: rolando para cima,
   tudo volta do mesmo jeito. Também cuida das cenas fixas:
   a foto que se monta em peças e a gravação com a câmera de mão.
   ========================================================= */
(() => {
  'use strict';

  // Quem pede menos movimento no aparelho vê o site parado, já montado.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const raiz = document.documentElement;
  raiz.classList.add('rolagem');

  // A revelação simples (aparecer uma vez) dá lugar à montagem presa à rolagem.
  document.querySelectorAll('[data-revelar]').forEach((el) => el.removeAttribute('data-revelar'));

  const limitar = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const suavizar = (t) => 1 - Math.pow(1 - t, 3);

  // Posição na página sem contar os efeitos (transform não muda offsetTop).
  const topoDe = (el) => {
    let y = 0;
    for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
    return y;
  };
  const esquerdaDe = (el) => {
    let x = 0;
    for (let n = el; n; n = n.offsetParent) x += n.offsetLeft;
    return x;
  };

  /* ---------- Motor: cada item tem um valor que segue a rolagem ----------
     O valor mostrado persegue o valor da rolagem com um pouco de inércia,
     para o movimento ficar macio mesmo com a rodinha do mouse. */
  const itens = [];
  const registrar = (el, calcular, aplicar, inercia = 0.1) => {
    const item = { el, calcular, aplicar, inercia, topo: 0, altura: 0, atual: null, aplicado: null };
    itens.push(item);
    return item;
  };

  let vh = window.innerHeight;
  const medir = () => {
    vh = window.innerHeight;
    itens.forEach((it) => {
      it.topo = topoDe(it.el);
      it.altura = it.el.offsetHeight;
      // Dentro de um bloco que fica parado na tela (sticky), a saída segue o fim da área dele.
      it.fundo = it.ref ? topoDe(it.ref) + it.ref.offsetHeight - it.topo : it.altura;
    });
  };

  let quadro = 0;
  let antes = 0;
  let yAntes = window.scrollY;
  let velocidade = 0;
  const passo = (agora) => {
    quadro = 0;
    const dt = antes ? Math.min(64, agora - antes) : 16;
    antes = agora;
    const y = window.scrollY;
    velocidade = (y - yAntes) / dt;
    yAntes = y;
    let mexendo = false;
    for (const it of itens) {
      const alvo = it.calcular(it.topo - y, it.altura);
      if (it.atual === null) {
        it.atual = alvo;
      } else {
        const d = alvo - it.atual;
        if (Math.abs(d) < 0.0008) {
          it.atual = alvo;
        } else {
          it.atual += d * (1 - Math.exp(-dt / (it.inercia * 1000)));
          mexendo = true;
        }
      }
      if (it.atual !== it.aplicado) {
        it.aplicado = it.atual;
        it.aplicar(it.atual);
      }
    }
    if (mexendo) quadro = requestAnimationFrame(passo);
    else antes = 0;
  };
  const pedir = () => {
    if (!quadro) quadro = requestAnimationFrame(passo);
  };

  // Progresso de uma cena fixa (palco que para na tela): 0 no começo, 1 no fim.
  const fixo = (topo, altura) => limitar(-topo / Math.max(1, altura - vh));

  /* ---------- 1. Montar e desmontar cada bloco ----------
     Valor de -1 a 1: negativo = ainda chegando por baixo, 0 = montado,
     positivo = saindo por cima. No CSS: --mt (quanto está desmontado) e --md (direção). */
  const montagem = (bloco, item) => (topo) => {
    const chegada = limitar((vh - topo) / (vh * bloco.janela) - bloco.atraso);
    if (chegada < 1) return -(1 - chegada);
    return limitar((vh * 0.2 - (topo + item.fundo)) / (vh * 0.3));
  };
  const ancoraFixa = (el) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      if (getComputedStyle(n).position === 'sticky') return n.parentElement;
    }
    return null;
  };
  const aplicarMontagem = (el) => (v) => {
    const quanto = Math.abs(v);
    const mt = v < 0 ? Math.pow(quanto, 2.4) : quanto * quanto;
    el.style.setProperty('--mt', mt < 0.0005 ? '0' : mt.toFixed(4));
    el.style.setProperty('--md', v > 0 ? '1' : '-1');
    if (el.dataset.m === 'abrir') el.classList.toggle('aberto', mt < 0.0005);
  };

  // Títulos: cada palavra vira uma peça que entra no lugar.
  let semente = 7;
  const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const dividirPalavras = (titulo) => {
    const palavras = [];
    const andar = (no) => {
      [...no.childNodes].forEach((filho) => {
        if (filho.nodeType === 3) {
          const pedaco = document.createDocumentFragment();
          filho.textContent.split(/(\s+)/).forEach((t) => {
            if (!t) return;
            if (/^\s+$/.test(t)) {
              pedaco.appendChild(document.createTextNode(t));
            } else {
              const s = document.createElement('span');
              s.className = 'palavra';
              s.textContent = t;
              pedaco.appendChild(s);
              palavras.push(s);
            }
          });
          filho.replaceWith(pedaco);
        } else if (filho.nodeType === 1) {
          andar(filho);
        }
      });
    };
    andar(titulo);
    palavras.forEach((p, i) => {
      p.style.setProperty('--k', (palavras.length > 1 ? i / (palavras.length - 1) : 0).toFixed(3));
      p.style.setProperty('--r', ((sorte() - 0.5) * 26).toFixed(1));
    });
  };

  // [seletor, tipo de efeito, escalonar pela posição na linha, tamanho da janela de chegada]
  const BLOCOS = [
    ['.secao .sobretitulo, .final .sobretitulo', 'linha'],
    ['.secao h2, .final h2', 'palavras'],
    ['.cabeca > p:not(.sobretitulo), .drone__lead, .drone__dica, .formatos__texto > p, .final__texto > p', 'subir'],
    ['.lista-check li', 'esquerda'],
    ['.voo', 'painel', false, 0.5],
    ['.comparar__quadro', 'painel', false, 0.5],
    ['.estilos-cor label', 'subir', true],
    ['.recursos li', 'cartas', true],
    ['.formatos__opcoes .formato', 'subir', true],
    ['.enquadro', 'abrir', false, 0.55],
    ['.bastidores .pilares li', 'cartas', true],
    ['.ilha', 'painel', false, 0.5],
    ['.assistente', 'painel', false, 0.5],
    ['.conversa', 'direita', false, 0.5],
    ['.faq__item', 'alternar'],
    ['.final__texto .acoes', 'subir'],
    ['.claquete', 'claquete', false, 0.5],
    ['.rodape__marca, .rodape__links, .rodape__contato', 'subir', true],
  ];
  const fora = '.hero, .mosaico__palco, .gravacao__palco';
  const blocos = [];
  BLOCOS.forEach(([seletor, tipo, escalonar = false, janela = 0.42]) => {
    document.querySelectorAll(seletor).forEach((el) => {
      if (el.closest(fora) || el.dataset.m) return;
      el.dataset.m = tipo;
      if (tipo === 'palavras') dividirPalavras(el);
      const bloco = { el, tipo, escalonar, janela, atraso: 0 };
      blocos.push(bloco);
      const item = registrar(el, null, aplicarMontagem(el), 0.1);
      item.ref = ancoraFixa(el);
      item.calcular = montagem(bloco, item);
    });
  });

  // De que lado cada peça vem (pela posição na tela) e o atraso de quem está mais à direita.
  const definirLados = () => {
    const porPai = new Map();
    blocos.forEach((b) => {
      const pai = b.el.parentElement;
      if (!porPai.has(pai)) porPai.set(pai, []);
      porPai.get(pai).push(b);
    });
    porPai.forEach((lista, pai) => {
      const meio = esquerdaDe(pai) + pai.offsetWidth / 2;
      const metade = pai.offsetWidth / 2 || 1;
      lista.forEach((b, i) => {
        const centro = esquerdaDe(b.el) + b.el.offsetWidth / 2;
        let lado = limitar((centro - meio) / metade, -1, 1);
        if (b.tipo === 'alternar' || Math.abs(lado) < 0.15) lado = i % 2 ? 0.75 : -0.75;
        b.el.style.setProperty('--lado', lado.toFixed(3));
        b.atraso = b.escalonar ? limitar((esquerdaDe(b.el) - esquerdaDe(pai)) / (pai.offsetWidth || 1)) * 0.45 : 0;
      });
    });
  };

  /* ---------- 2. Topo: a cena se fecha num quadro e o visor se desmonta ---------- */
  const hero = document.querySelector('[data-hero]');
  if (hero) {
    registrar(hero, (topo, altura) => limitar(-topo / (altura * 0.85)), (v) => hero.style.setProperty('--rp', v.toFixed(4)), 0.07);
  }

  /* ---------- 3. Faixa de serviços: entorta com a velocidade da rolagem ---------- */
  const faixa = document.querySelector('.faixa');
  if (faixa) {
    registrar(faixa, () => limitar(velocidade * 2.4, -7, 7), (v) => faixa.style.setProperty('--inclina', `${v.toFixed(2)}deg`), 0.16);
  }

  /* ---------- 4. Chamada final: o fundo anda mais devagar que a página ---------- */
  const final = document.querySelector('.final');
  if (final) {
    registrar(final, (topo, altura) => limitar((vh - topo) / (vh + altura)) * 2 - 1, (v) => final.style.setProperty('--fp', v.toFixed(4)), 0.1);
  }

  /* ---------- 5. Montagem: a foto se forma peça por peça ---------- */
  const mosaico = document.querySelector('[data-mosaico]');
  let ajustarMosaico = () => {};
  let criarPecas = () => {};
  if (mosaico) {
    const foto = mosaico.querySelector('.mosaico__foto');
    const caixa = mosaico.querySelector('[data-mosaico-pecas]');
    const contador = mosaico.querySelector('[data-mosaico-contador]');
    const total = mosaico.querySelector('[data-mosaico-total]');
    let pecas = [];
    let cols = 0;
    let linhas = 0;

    // Cada peça mostra o seu pedaço da foto, como se a foto cobrisse o quadro inteiro.
    ajustarMosaico = () => {
      const fw = caixa.offsetWidth;
      const fh = caixa.offsetHeight;
      if (!fw || !fh) return;
      const iw = foto.naturalWidth || 16;
      const ih = foto.naturalHeight || 9;
      const esc = Math.max(fw / iw, fh / ih);
      const dw = iw * esc;
      const dh = ih * esc;
      const ox = (fw - dw) / 2;
      const oy = (fh - dh) / 2;
      pecas.forEach((p) => {
        p.el.style.backgroundSize = `${dw.toFixed(1)}px ${dh.toFixed(1)}px`;
        p.el.style.backgroundPosition = `${(ox - (p.c * fw) / cols).toFixed(1)}px ${(oy - (p.l * fh) / linhas).toFixed(1)}px`;
      });
    };

    criarPecas = () => {
      const celular = window.matchMedia('(max-width: 700px)').matches;
      const novasCols = celular ? 4 : 6;
      const novasLinhas = 4;
      if (novasCols === cols && novasLinhas === linhas) return;
      cols = novasCols;
      linhas = novasLinhas;

      // Sorteio fixo: as peças sempre saem dos mesmos lugares.
      let s = 11;
      const sorteio = () => (s = (s * 16807) % 2147483647) / 2147483647;

      caixa.textContent = '';
      pecas = [];
      for (let l = 0; l < linhas; l++) {
        for (let c = 0; c < cols; c++) {
          const el = document.createElement('i');
          el.className = 'mosaico__peca';
          if (l === 0 && c === 0) el.classList.add('mosaico__peca--te');
          if (l === 0 && c === cols - 1) el.classList.add('mosaico__peca--td');
          if (l === linhas - 1 && c === 0) el.classList.add('mosaico__peca--be');
          if (l === linhas - 1 && c === cols - 1) el.classList.add('mosaico__peca--bd');
          el.style.left = `${(c / cols) * 100}%`;
          el.style.top = `${(l / linhas) * 100}%`;
          el.style.width = `${100 / cols}%`;
          el.style.height = `${100 / linhas}%`;
          caixa.appendChild(el);

          // Peças da borda vêm de mais longe; as do meio giram e vêm da frente.
          const vx = (c + 0.5) / cols - 0.5;
          const vy = (l + 0.5) / linhas - 0.5;
          const dist = Math.min(1, Math.hypot(vx, vy) / 0.7);
          pecas.push({
            el,
            c,
            l,
            dx: vx * (100 + sorteio() * 80) + (sorteio() - 0.5) * 34,
            dy: vy * (120 + sorteio() * 90) + (sorteio() - 0.5) * 40,
            dz: (sorteio() - 0.25) * 700,
            rx: (sorteio() - 0.5) * 140,
            ry: (sorteio() - 0.5) * 140,
            rz: (sorteio() - 0.5) * 90,
            s: 0.45 + sorteio() * 0.75,
            atraso: dist * 0.22 + sorteio() * 0.22,
          });
        }
      }
      total.textContent = String(pecas.length).padStart(2, '0');
      ajustarMosaico();
    };

    const usarFoto = () => {
      caixa.style.setProperty('--foto', `url("${foto.currentSrc || foto.src}")`);
      ajustarMosaico();
    };
    if (foto.complete && foto.naturalWidth) usarFoto();
    else foto.addEventListener('load', usarFoto, { once: true });

    criarPecas();

    registrar(
      mosaico,
      fixo,
      (v) => {
        const montar = limitar(v / 0.72);
        const junta = suavizar(limitar((v - 0.72) / 0.14));
        const folga = 1 - 0.04 * (1 - junta);
        let feitas = 0;
        for (const p of pecas) {
          const k = suavizar(limitar((montar - p.atraso) / 0.56));
          const r = 1 - k;
          if (k > 0.985) feitas++;
          p.el.style.transform =
            r < 0.0005
              ? `scale(${folga.toFixed(4)})`
              : `translate3d(${(p.dx * r).toFixed(2)}vw, ${(p.dy * r).toFixed(2)}vh, ${(p.dz * r).toFixed(1)}px) ` +
                `rotateX(${(p.rx * r).toFixed(1)}deg) rotateY(${(p.ry * r).toFixed(1)}deg) rotate(${(p.rz * r).toFixed(1)}deg) ` +
                `scale(${((1 + (p.s - 1) * r) * folga).toFixed(4)})`;
          p.el.style.opacity = Math.min(1, 0.3 + k * 1.1).toFixed(3);
        }
        mosaico.style.setProperty('--rp', v.toFixed(4));
        mosaico.style.setProperty('--junta', junta.toFixed(4));
        contador.textContent = String(feitas).padStart(2, '0');
      },
      0.1
    );
  }

  /* ---------- 6. Serviços: a câmera de mão grava um take de cada serviço conforme a página rola ---------- */
  const gravacao = document.querySelector('[data-gravacao]');
  if (gravacao) {
    const fundos = [...gravacao.querySelectorAll('.gravacao__cena')];
    const telas = [...gravacao.querySelectorAll('.camera-mao__imagens img')];
    const takes = [...gravacao.querySelectorAll('[data-take]')];
    const nomes = takes.map((li) => li.querySelector('.takes__nome'));
    const camera = gravacao.querySelector('[data-camera-mao]');
    const cabeca = gravacao.querySelector('.camera-mao__cabeca');
    const tc = gravacao.querySelector('[data-gravacao-tc]');
    const take = gravacao.querySelector('[data-gravacao-take]');
    const cta = gravacao.querySelector('[data-gravacao-cta]');
    const atual = gravacao.querySelector('[data-servico-atual]');
    const num = gravacao.querySelector('[data-servico-num]');
    const nome = gravacao.querySelector('[data-servico-nome]');
    const mov = gravacao.querySelector('[data-servico-mov]');
    const texto = gravacao.querySelector('[data-servico-texto]');
    const n = fundos.length;
    let troca = 0;

    // Mostra no destaque o serviço que está sendo gravado (nome, movimento e texto).
    const mostrarServico = (i) => {
      const li = takes[i];
      num.textContent = String(i + 1).padStart(2, '0');
      nome.textContent = li.dataset.nome;
      mov.textContent = li.dataset.mov;
      texto.textContent = li.querySelector('.takes__texto').lastChild.textContent.trim();
    };
    const SEGUNDOS = n * 12;
    // Começo e fim de cada take mais lentos, como um movimento de gimbal.
    const macio = (t) => t * t * (3 - 2 * t);

    // Movimento de câmera de cada take (t vai de 0 a 1 dentro do take): x e y em %, zoom e giro.
    const MOVIMENTOS = [
      (t) => ({ x: 0, y: 1.5 - t * 3, z: 1.04 + t * 0.2, g: 0 }), // imóvel: entrando pela sala (dolly in)
      (t) => ({ x: 6 - t * 12, y: 0, z: 1.18, g: 0 }), // carros: acompanhando o movimento (travelling)
      (t) => ({ x: -5 + t * 10, y: 0, z: 1.16 + t * 0.04, g: 0 }), // lojas: passando pelas araras
      (t) => ({ x: 0, y: 3 - t * 5, z: 1.06 + t * 0.2, g: 0 }), // hamburgueria: aproximando do lanche
      (t) => ({ x: -3 + t * 4, y: 2 - t * 3, z: 1.06 + t * 0.18, g: 0 }), // festas: entrando na festa
      (t) => ({ x: 0, y: 2 - t * 4, z: 1.06 + t * 0.26, g: -1.2 + t * 2.4 }), // eventos: indo até o palco
      (t) => ({ x: 0, y: 0, z: 1.36 - t * 0.3, g: 1.5 - t * 1.5 }), // drone: subindo e abrindo a vista
    ];
    let cenaAtual = -1;

    // Tocar no nome de um serviço leva a rolagem até o take dele.
    nomes.forEach((botao, k) =>
      botao.addEventListener('click', () => {
        const it = itemGravacao;
        window.scrollTo({ top: it.topo + ((k + 0.5) / n) * Math.max(1, it.altura - vh), behavior: 'smooth' });
      })
    );

    const itemGravacao = registrar(
      gravacao,
      fixo,
      (v) => {
        const pos = Math.min(n - 0.0001, v * n);
        const i = Math.floor(pos);
        const t = pos - i;
        if (i !== cenaAtual) {
          // Troca o texto do destaque com um fade rápido (na primeira vez, direto).
          clearTimeout(troca);
          if (cenaAtual === -1) {
            mostrarServico(i);
          } else {
            atual.classList.add('trocando');
            troca = setTimeout(() => {
              mostrarServico(i);
              atual.classList.remove('trocando');
            }, 220);
          }
          cenaAtual = i;
          fundos.forEach((img, k) => img.classList.toggle('ativa', k === i));
          telas.forEach((img, k) => img.classList.toggle('ativa', k === i));
          takes.forEach((li, k) => li.classList.toggle('ativo', k === i));
          nomes.forEach((botao, k) => (k === i ? botao.setAttribute('aria-current', 'true') : botao.removeAttribute('aria-current')));
          take.textContent = `TAKE ${String(i + 1).padStart(2, '0')}`;
          // O botão de orçamento já leva o serviço que está sendo gravado.
          cta.dataset.escolher = takes[i].dataset.tipo;
          if (takes[i].dataset.extraTipo) cta.dataset.extra = takes[i].dataset.extraTipo;
          else delete cta.dataset.extra;
        }
        nomes.forEach((botao, k) => botao.style.setProperty('--f', k < i ? '1' : k === i ? t.toFixed(3) : '0'));

        // A cena se move na telinha da câmera; o fundo acompanha de leve (mais longe).
        const m = MOVIMENTOS[i % MOVIMENTOS.length](macio(t));
        telas[i].style.transform = `translate3d(${m.x.toFixed(2)}%, ${m.y.toFixed(2)}%, 0) scale(${(m.z * 1.1).toFixed(4)}) rotate(${m.g.toFixed(2)}deg)`;
        fundos[i].style.transform = `translate3d(${(m.x * 0.4).toFixed(2)}%, ${(m.y * 0.4).toFixed(2)}%, 0) scale(${(1.02 + (m.z - 1) * 0.45).toFixed(4)}) rotate(${(m.g * 0.4).toFixed(2)}deg)`;

        // A mão balança bem pouco e o gimbal segura a câmera firme (gira ao contrário).
        const balanco = Math.sin(v * Math.PI * 4) * 0.7;
        const sobe = Math.sin(v * Math.PI * 3) * 5;
        const anda = Math.sin(v * Math.PI * 2) * 6;
        camera.style.transform = `translate3d(${anda.toFixed(1)}px, ${sobe.toFixed(1)}px, 0) rotate(${balanco.toFixed(2)}deg)`;
        cabeca.style.transform = `rotate(${(-balanco).toFixed(2)}deg)`;

        // Contador de tempo da gravação (24 quadros por segundo).
        const total = v * SEGUNDOS;
        const mm = Math.floor(total / 60);
        const ss = Math.floor(total % 60);
        const ff = Math.floor((total % 1) * 24);
        tc.textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}:${String(ff).padStart(2, '0')}`;
        gravacao.style.setProperty('--rp', v.toFixed(4));
      },
      0.2
    );
  }

  /* ---------- Medidas e eventos ---------- */
  const recalcular = () => {
    criarPecas();
    ajustarMosaico();
    definirLados();
    medir();
    pedir();
  };
  recalcular();
  window.addEventListener('scroll', pedir, { passive: true });
  window.addEventListener('resize', recalcular);
  window.addEventListener('load', recalcular);
  // A página muda de altura quando fotos e fontes carregam e quando uma dúvida abre: mede de novo.
  if ('ResizeObserver' in window) {
    let espera = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(espera);
      espera = requestAnimationFrame(recalcular);
    }).observe(document.body);
  }
})();
