/* =========================================================
   VideoMaker · base da página: WhatsApp, menu e orçamento
   ========================================================= */
(() => {
  'use strict';

  /* ===== CONFIGURAÇÃO DO WHATSAPP =====
     Número com DDI (55) + DDD, só números. */
  const WHATSAPP = '5511939265111';

  const MENSAGENS = {
    orcamento: 'Olá! Vim pelo site e quero um orçamento de filmagem. 🎬',
    duvida: 'Olá! Vim pelo site e tenho uma dúvida sobre as filmagens.',
  };

  const reduzMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const linkWhats = (texto) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`;

  /* ---------- Links do WhatsApp ---------- */
  document.querySelectorAll('[data-wa]').forEach((link) => {
    link.href = linkWhats(MENSAGENS[link.dataset.wa] || MENSAGENS.orcamento);
    link.target = '_blank';
    link.rel = 'noopener';
  });

  /* ---------- Ano no rodapé ---------- */
  document.querySelectorAll('[data-ano]').forEach((el) => (el.textContent = new Date().getFullYear()));

  /* ---------- Cabeçalho ao rolar ---------- */
  const topo = document.querySelector('.topo');
  const voltarTopo = document.querySelector('.topo-voltar');
  let sobreOrcamento = false;
  const aoRolar = () => {
    topo.classList.toggle('rolado', window.scrollY > 12);
    // O botão de voltar ao topo aparece depois do topo da página
    // (e some no orçamento, para não cobrir o botão de enviar).
    if (voltarTopo) voltarTopo.classList.toggle('visivel', window.scrollY > window.innerHeight * 0.75 && !sobreOrcamento);
  };
  aoRolar();
  window.addEventListener('scroll', aoRolar, { passive: true });

  /* ---------- Menu do celular ---------- */
  const botaoMenu = document.querySelector('.menu-botao');
  const definirMenu = (aberto) => {
    document.body.classList.toggle('menu-aberto', aberto);
    botaoMenu.setAttribute('aria-expanded', String(aberto));
    botaoMenu.setAttribute('aria-label', aberto ? 'Fechar menu' : 'Abrir menu');
  };
  botaoMenu.addEventListener('click', () => definirMenu(!document.body.classList.contains('menu-aberto')));
  document.querySelectorAll('.menu a').forEach((a) => a.addEventListener('click', () => definirMenu(false)));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('menu-aberto')) {
      definirMenu(false);
      botaoMenu.focus();
    }
  });
  window.matchMedia('(min-width: 1001px)').addEventListener('change', (e) => e.matches && definirMenu(false));

  /* ---------- Link ativo no menu ---------- */
  const linksMenu = [...document.querySelectorAll('.menu ul a')];
  const observadorMenu = new IntersectionObserver(
    (entradas) =>
      entradas.forEach((entrada) => {
        if (!entrada.isIntersecting) return;
        linksMenu.forEach((a) => a.classList.toggle('ativo', a.getAttribute('href') === `#${entrada.target.id}`));
      }),
    { rootMargin: '-45% 0px -50% 0px' }
  );
  document.querySelectorAll('main > section[id]').forEach((secao) => observadorMenu.observe(secao));

  /* ---------- Revelar ao rolar ---------- */
  const revelar = document.querySelectorAll('[data-revelar]');
  if ('IntersectionObserver' in window && !reduzMovimento) {
    const observador = new IntersectionObserver(
      (entradas) =>
        entradas.forEach((entrada) => {
          if (!entrada.isIntersecting) return;
          entrada.target.classList.add('visivel');
          observador.unobserve(entrada.target);
        }),
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
    );
    revelar.forEach((el) => observador.observe(el));
  } else {
    revelar.forEach((el) => el.classList.add('visivel'));
  }

  /* ---------- Dúvidas: uma aberta por vez ---------- */
  const perguntas = document.querySelectorAll('.faq__item');
  perguntas.forEach((item) =>
    item.addEventListener('toggle', () => {
      if (item.open) perguntas.forEach((outro) => outro !== item && (outro.open = false));
    })
  );

  /* ---------- Pedido de orçamento em 3 passos ---------- */
  const pedido = document.querySelector('[data-pedido]');
  if (pedido) {
    const form = pedido.querySelector('form');
    const previa = pedido.querySelector('[data-pedido-previa]');
    const enviar = pedido.querySelector('[data-pedido-enviar]');
    const etapas = [...form.querySelectorAll('[data-etapa]')];
    const marcas = [...form.querySelectorAll('.assistente__barra i')];
    const textoPasso = form.querySelector('[data-passo-texto]');
    const botaoVoltar = form.querySelector('[data-voltar]');
    const botaoProximo = form.querySelector('[data-proximo]');
    const erro = form.querySelector('[data-erro]');
    const TIPOS = {
      imovel: 'Imóvel',
      carro: 'Carros',
      loja: 'Loja',
      gastronomia: 'Pizzaria, hamburgueria ou restaurante (B-roll)',
      festa: 'Festa',
      evento: 'Evento',
      drone: 'Imagens aéreas com drone',
      outro: 'Outro projeto',
    };
    let atual = 0;

    const listar = (itens) => {
      const nomes = itens.map((item) => item.charAt(0).toLowerCase() + item.slice(1));
      return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];
    };

    const formatarData = (iso) => {
      const [ano, mes, dia] = iso.split('-');
      return `${dia}/${mes}/${ano}`;
    };

    const montarMensagem = () => {
      const dados = new FormData(form);
      const tipo = dados.get('tipo');
      const extras = dados.getAll('extra');
      const data = dados.get('data');
      const local = String(dados.get('local') || '').trim();
      const nome = String(dados.get('nome') || '').trim();

      const linhas = [
        nome
          ? `Olá! Meu nome é ${nome}. Vim pelo site e quero um orçamento de filmagem.`
          : 'Olá! Vim pelo site e quero um orçamento de filmagem.',
      ];
      if (tipo) linhas.push(`🎬 O que filmar: ${TIPOS[tipo]}`);
      if (extras.length) linhas.push(`✅ Quero: ${listar(extras)}`);
      if (data) linhas.push(`📅 Data: ${formatarData(data)}`);
      if (local) linhas.push(`📍 Local: ${local}`);
      return linhas.join('\n');
    };

    const atualizar = (animar) => {
      const texto = montarMensagem();
      previa.textContent = texto;
      enviar.href = linkWhats(texto);
      if (animar && !reduzMovimento) {
        previa.classList.remove('pulso');
        void previa.offsetWidth;
        previa.classList.add('pulso');
      }
    };

    // Mostra um passo por vez, com a barra de progresso e os botões certos.
    const irPara = (indice, focar = true) => {
      atual = indice;
      etapas.forEach((etapa, i) => (etapa.hidden = i !== indice));
      marcas.forEach((marca, i) => {
        marca.classList.toggle('feito', i < indice);
        marca.classList.toggle('ativo', i === indice);
      });
      textoPasso.textContent = `Passo ${indice + 1} de ${etapas.length}`;
      const ultimo = indice === etapas.length - 1;
      botaoVoltar.hidden = indice === 0;
      botaoProximo.hidden = ultimo;
      enviar.hidden = !ultimo;
      erro.hidden = true;
      if (focar) {
        const campo = etapas[indice].querySelector('input:checked') || etapas[indice].querySelector('input');
        if (campo) campo.focus({ preventScroll: true });
      }
    };

    botaoProximo.addEventListener('click', () => {
      if (atual === 0 && !form.querySelector('input[name="tipo"]:checked')) {
        erro.hidden = false;
        return;
      }
      irPara(Math.min(atual + 1, etapas.length - 1));
    });
    botaoVoltar.addEventListener('click', () => irPara(Math.max(atual - 1, 0)));
    form.addEventListener('input', (e) => {
      if (e.target.name === 'tipo') erro.hidden = true;
      atualizar(true);
    });
    form.addEventListener('change', () => atualizar(false));
    form.addEventListener('submit', (e) => e.preventDefault());
    atualizar(false);
    irPara(0, false);

    // Os botões dos serviços já marcam a escolha e levam até o pedido.
    document.querySelectorAll('[data-escolher], [data-extra]').forEach((botao) =>
      botao.addEventListener('click', () => {
        if (botao.dataset.escolher) {
          const opcao = form.querySelector(`input[name="tipo"][value="${botao.dataset.escolher}"]`);
          if (opcao) opcao.checked = true;
        }
        if (botao.dataset.extra) {
          const caixa = form.querySelector(`input[name="extra"][value="${botao.dataset.extra}"]`);
          if (caixa) caixa.checked = true;
        }
        atualizar(true);
        irPara(botao.dataset.escolher ? 1 : 0, false);
        document.getElementById('orcamento').scrollIntoView({ behavior: reduzMovimento ? 'auto' : 'smooth' });
      })
    );
  }

  // O botão some no topo (que já tem o botão de orçamento) e no formulário de
  // orçamento (para não cobrir o botão de enviar). O balão aparece na primeira vez que ele surge.
  const botaoFlutuante = document.querySelector('.wa-flutuante');
  if (botaoFlutuante) {
    let balaoMostrado = false;
    const mostrarBalao = () => {
      if (balaoMostrado) return;
      balaoMostrado = true;
      setTimeout(() => {
        botaoFlutuante.classList.add('mostrar');
        setTimeout(() => botaoFlutuante.classList.remove('mostrar'), 5000);
      }, 900);
    };
    const areas = ['inicio', 'orcamento'].map((id) => document.getElementById(id)).filter(Boolean);
    if ('IntersectionObserver' in window && areas.length) {
      const visiveis = new Set();
      const observadorAreas = new IntersectionObserver(
        (entradas) => {
          entradas.forEach((e) => (e.isIntersecting ? visiveis.add(e.target) : visiveis.delete(e.target)));
          const esconder = visiveis.size > 0;
          botaoFlutuante.classList.toggle('escondido', esconder);
          sobreOrcamento = [...visiveis].some((area) => area.id === 'orcamento');
          aoRolar();
          if (!esconder) mostrarBalao();
        },
        { rootMargin: '-45% 0px -45% 0px' }
      );
      areas.forEach((area) => observadorAreas.observe(area));
    } else {
      mostrarBalao();
    }
  }
})();
