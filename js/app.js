/* =========================================================
   ATIVIDADES BÍBLICAS — lógica do site
   1. Utilidades
   2. Fundo estrelado
   3. Revelar ao rolar
   4. Carrossel 3D (arrastar, setas, teclado)
   5. Quiz
   6. Resultado e gabarito
   7. Confete
   ========================================================= */
(() => {
    'use strict';

    /* ---------------- 1. Utilidades ---------------- */
    const $ = (sel, el = document) => el.querySelector(sel);
    const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
    const reduzMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const TOTAL_PERGUNTAS = 10;
    const LETRAS = ['A', 'B', 'C', 'D'];

    const embaralhar = (lista) => {
        const a = [...lista];
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    };

    const esperar = (ms) => new Promise((ok) => setTimeout(ok, reduzMovimento ? 0 : ms));

    const escapar = (txt) => String(txt).replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));

    // Recordes salvos no navegador
    const CHAVE_RECORDES = 'atividades-biblicas-recordes';
    const lerRecordes = () => {
        try { return JSON.parse(localStorage.getItem(CHAVE_RECORDES)) || {}; }
        catch { return {}; }
    };
    const salvarRecorde = (id, acertos) => {
        const recs = lerRecordes();
        if (recs[id] === undefined || acertos > recs[id]) {
            recs[id] = acertos;
            try { localStorage.setItem(CHAVE_RECORDES, JSON.stringify(recs)); } catch { /* modo privado */ }
            return true;
        }
        return false;
    };

    // Troca de tela com animação de saída/entrada
    async function trocarTela(id) {
        const atual = $('.tela.ativa');
        const nova = $('#' + id);
        if (atual === nova) return;
        atual.classList.add('saindo');
        await esperar(350);
        atual.classList.remove('ativa', 'saindo');
        nova.classList.add('ativa');
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    /* ---------------- 2. Fundo estrelado ---------------- */
    function iniciarCeu() {
        const canvas = $('#ceu');
        const ctx = canvas.getContext('2d');
        let estrelas = [];
        let w = 0, h = 0;

        function redimensionar() {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const mudouLargura = innerWidth !== w;
            w = innerWidth; h = innerHeight;
            canvas.width = w * dpr; canvas.height = h * dpr;
            canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            // no celular a barra de endereço muda só a altura: mantém as estrelas no lugar
            if (!mudouLargura && estrelas.length) { if (reduzMovimento) desenhar(); return; }
            const qtd = Math.round((w * h) / (w < 720 ? 7000 : 5500));
            estrelas = Array.from({ length: qtd }, () => ({
                x: Math.random() * w,
                y: Math.random() * h,
                r: Math.random() * 1.3 + 0.2,
                fase: Math.random() * Math.PI * 2,
                vel: 0.004 + Math.random() * 0.018,
                deriva: Math.random() * 0.06 + 0.01,
            }));
            if (reduzMovimento) desenhar();
        }

        function desenhar() {
            ctx.clearRect(0, 0, w, h);
            ctx.fillStyle = '#fff6dc';
            for (const e of estrelas) {
                e.fase += e.vel;
                e.y -= e.deriva;
                if (e.y < -2) { e.y = h + 2; e.x = Math.random() * w; }
                ctx.globalAlpha = 0.25 + (Math.sin(e.fase) + 1) * 0.35;
                ctx.beginPath();
                ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
                ctx.fill();
            }
            if (!reduzMovimento) requestAnimationFrame(desenhar);
        }

        addEventListener('resize', redimensionar);
        redimensionar();
        if (!reduzMovimento) desenhar();
    }

    /* ---------------- 3. Revelar ao rolar ---------------- */
    function iniciarRevelar() {
        const obs = new IntersectionObserver((entradas) => {
            entradas.forEach((ent) => {
                if (ent.isIntersecting) {
                    ent.target.classList.add('visivel');
                    obs.unobserve(ent.target);
                }
            });
        }, { threshold: 0, rootMargin: '0px 0px -40px 0px' });
        $$('.revelar').forEach((el) => obs.observe(el));
    }

    /* ---------------- 4. Carrossel 3D ---------------- */
    const Carrossel = (() => {
        const palco = $('#palco');
        const anel = $('#anel');
        const N = PERSONAGENS.length;
        const PASSO = 360 / N;        // graus entre cada personagem
        const INCLINACAO = -9;        // inclinação do anel (vista de cima)
        let sensibilidade = 0.28;     // graus por pixel arrastado (recalculado conforme a tela)

        let rot = 0;         // rotação atual do anel (graus)
        let raio = 300;
        let frente = -1;     // índice do personagem na frente
        let animacao = null;
        let quadroAgendado = false;
        const contador = $('#contador');

        // Cria as medalhas redondas
        const itens = PERSONAGENS.map((p, i) => {
            const item = document.createElement('div');
            item.className = 'item';
            item.dataset.i = i;
            item.innerHTML = `
                <div class="medalha">
                    <div class="face">
                        <span class="face-icone">${p.icone}</span>
                        <span class="face-nome">${escapar(p.nome)}</span>
                        <span class="face-recorde" hidden></span>
                    </div>
                </div>`;
            anel.appendChild(item);
            return item;
        });

        function calcularRaio() {
            const tam = itens[0].offsetWidth || 150;
            raio = Math.round((tam / 2) / Math.tan(Math.PI / N) * 1.5);
            // arrastar a largura de uma medalha = avançar um personagem (o anel "segue o dedo")
            sensibilidade = PASSO / (tam * 1.15);
        }

        // junta vários movimentos do dedo em um único desenho por quadro da tela
        function agendarRender() {
            if (quadroAgendado) return;
            quadroAgendado = true;
            requestAnimationFrame(() => { quadroAgendado = false; render(); });
        }

        function render() {
            anel.style.transform = `translateZ(${-raio}px) rotateX(${INCLINACAO}deg) rotateY(${rot}deg)`;
            itens.forEach((item, i) => {
                const ang = i * PASSO;
                item.style.transform = `rotateY(${ang}deg) translateZ(${raio}px)`;
                // ângulo relativo à frente, entre -180 e 180
                const rel = ((((ang + rot) % 360) + 540) % 360) - 180;
                // a medalha gira ao contrário para sempre "olhar" para a tela
                item.firstElementChild.style.transform =
                    `rotateY(${-(ang + rot)}deg) rotateX(${-INCLINACAO}deg)`;
                // a opacidade vai na face (e não no .item) para não "achatar" o efeito 3D
                item.firstElementChild.firstElementChild.style.opacity =
                    (0.1 + 0.9 * Math.pow(Math.cos((rel * Math.PI) / 360), 3)).toFixed(3);
            });

            const novaFrente = ((Math.round(-rot / PASSO) % N) + N) % N;
            if (novaFrente !== frente) {
                frente = novaFrente;
                itens.forEach((it, i) => it.classList.toggle('frente', i === frente));
                contador.innerHTML = `<strong>${frente + 1}</strong> / ${N}`;
                atualizarInfo();
            }
        }

        function pararAnimacao() {
            if (animacao) cancelAnimationFrame(animacao);
            animacao = null;
        }

        // Anima a rotação até "alvo" com desaceleração suave
        function girarPara(alvo, duracao) {
            pararAnimacao();
            const inicio = rot;
            const delta = alvo - inicio;
            const dur = reduzMovimento ? 1 : (duracao ?? Math.min(1100, Math.max(420, Math.abs(delta) * 7)));
            const t0 = performance.now();
            const ease = (t) => 1 - Math.pow(1 - t, 4);
            const passo = (agora) => {
                const t = Math.min(1, (agora - t0) / dur);
                rot = inicio + delta * ease(t);
                render();
                if (t < 1) animacao = requestAnimationFrame(passo);
                else animacao = null;
            };
            animacao = requestAnimationFrame(passo);
        }

        const encaixar = (valor) => Math.round(valor / PASSO) * PASSO;

        function irPara(i) {
            const alvoBase = -i * PASSO;
            const diferenca = ((((alvoBase - rot) % 360) + 540) % 360) - 180;
            girarPara(rot + diferenca);
        }

        const anterior = () => girarPara(encaixar(rot) + PASSO);
        const proximo = () => girarPara(encaixar(rot) - PASSO);

        function clicarItem(i) {
            const centralizado = Math.abs(((((rot + i * PASSO) % 360) + 540) % 360) - 180) < 2;
            if (i === frente && centralizado) Quiz.iniciar(i);
            else irPara(i);
        }

        // ----- Arrastar (mouse e toque) -----
        let arrastando = false, moveu = false;
        let inicioX = 0, inicioRot = 0, ultimoX = 0, ultimoT = 0, velocidade = 0;

        palco.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            arrastando = true; moveu = false;
            inicioX = ultimoX = e.clientX;
            inicioRot = rot;
            ultimoT = performance.now();
            velocidade = 0;
            pararAnimacao();
            palco.setPointerCapture(e.pointerId);
        });

        palco.addEventListener('pointermove', (e) => {
            if (!arrastando) return;
            const dx = e.clientX - inicioX;
            if (!moveu && Math.abs(dx) > 6) { moveu = true; palco.classList.add('arrastando'); }
            if (!moveu) return;
            rot = inicioRot + dx * sensibilidade;
            const agora = performance.now();
            const dt = agora - ultimoT;
            if (dt > 0) velocidade = 0.75 * ((e.clientX - ultimoX) / dt) + 0.25 * velocidade;
            ultimoX = e.clientX; ultimoT = agora;
            agendarRender();
        });

        function soltar(e) {
            if (!arrastando) return;
            arrastando = false;
            palco.classList.remove('arrastando');
            if (!moveu) {
                // foi um clique: descobre qual medalha estava embaixo do cursor
                const alvo = document.elementFromPoint(e.clientX, e.clientY)?.closest('.item');
                if (alvo) clicarItem(Number(alvo.dataset.i));
                return;
            }
            // inércia: projeta para onde o giro iria e encaixa no personagem mais próximo
            const parado = performance.now() - ultimoT > 90;
            // impulso limitado a no máximo 3 personagens por "piparote"
            const impulso = parado ? 0 : velocidade * sensibilidade * 260;
            const limite = PASSO * 3;
            const projecao = rot + Math.max(-limite, Math.min(limite, impulso));
            // um arrasto curto já troca de personagem (não volta para o mesmo)
            let alvo = encaixar(projecao);
            if (alvo === encaixar(inicioRot) && Math.abs(rot - inicioRot) > PASSO * 0.25) {
                alvo += rot > inicioRot ? PASSO : -PASSO;
            }
            girarPara(alvo);
        }
        palco.addEventListener('pointerup', soltar);
        palco.addEventListener('pointercancel', () => {
            arrastando = false;
            palco.classList.remove('arrastando');
            girarPara(encaixar(rot));
        });

        // Rodinha / trackpad horizontal
        let timerRoda = null;
        palco.addEventListener('wheel', (e) => {
            if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // deixa a rolagem vertical normal
            e.preventDefault();
            pararAnimacao();
            rot -= e.deltaX * sensibilidade * 0.6;
            agendarRender();
            clearTimeout(timerRoda);
            timerRoda = setTimeout(() => girarPara(encaixar(rot)), 140);
        }, { passive: false });

        // Teclado
        palco.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowLeft') { e.preventDefault(); anterior(); }
            if (e.key === 'ArrowRight') { e.preventDefault(); proximo(); }
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); Quiz.iniciar(frente); }
        });

        $('#seta-esq').addEventListener('click', anterior);
        $('#seta-dir').addEventListener('click', proximo);
        $('#btn-comecar').addEventListener('click', () => Quiz.iniciar(frente));

        // Painel de informações abaixo do carrossel
        function atualizarInfo() {
            const p = PERSONAGENS[frente];
            const info = $('#info');
            $('#info-epoca').textContent = p.epoca;
            $('#info-nome').textContent = p.nome;
            $('#info-desc').textContent = p.desc;
            const rec = lerRecordes()[p.id];
            $('#info-recorde').innerHTML = rec === undefined
                ? 'Você ainda não respondeu sobre este personagem.'
                : `Seu melhor resultado: <strong>${rec} de ${TOTAL_PERGUNTAS}</strong>`;
            $('#btn-comecar').innerHTML = `Conhecer ${escapar(p.nome)} <span aria-hidden="true">→</span>`;
            info.classList.remove('trocando');
            void info.offsetWidth; // reinicia a animação
            info.classList.add('trocando');
        }

        function atualizarRecordes() {
            const recs = lerRecordes();
            itens.forEach((item, i) => {
                const selo = $('.face-recorde', item);
                const rec = recs[PERSONAGENS[i].id];
                selo.hidden = rec === undefined;
                if (rec !== undefined) selo.textContent = `★ ${rec}/${TOTAL_PERGUNTAS}`;
            });
            if (frente >= 0) atualizarInfo();
        }

        function reajustar() {
            calcularRaio();
            render();
        }

        // Giro de apresentação quando o carrossel aparece pela primeira vez
        function giroDeEntrada() {
            const obs = new IntersectionObserver(([ent]) => {
                if (!ent.isIntersecting) return;
                obs.disconnect();
                rot = PASSO * 4;
                render();
                girarPara(0, 1800);
            }, { threshold: 0.4 });
            obs.observe(palco);
        }

        function iniciar() {
            calcularRaio();
            render();
            atualizarRecordes();
            addEventListener('resize', reajustar);
            if (!reduzMovimento) giroDeEntrada();
        }

        return { iniciar, reajustar, atualizarRecordes, irPara };
    })();

    /* ---------------- 5. Quiz ---------------- */
    const Quiz = (() => {
        const cartao = $('#cartao');
        const btnProxima = $('#btn-proxima');
        const btnAnterior = $('#btn-anterior');
        let estado = null;
        let ocupado = false; // evita cliques durante a animação

        function iniciar(indice) {
            const pers = PERSONAGENS[indice];
            estado = {
                indice,
                personagem: pers,
                atual: 0,
                perguntas: embaralhar(pers.perguntas).slice(0, TOTAL_PERGUNTAS).map((q) => ({
                    texto: q.p,
                    ref: q.ref,
                    certa: q.r[0],
                    opcoes: embaralhar(q.r),
                })),
            };
            estado.respostas = Array(estado.perguntas.length).fill(null);

            $('#quiz-icone').textContent = pers.icone;
            $('#quiz-nome').textContent = pers.nome;

            const pontos = $('#pontos');
            pontos.innerHTML = '';
            estado.perguntas.forEach((_, i) => {
                const b = document.createElement('button');
                b.className = 'ponto';
                b.setAttribute('aria-label', `Ir para a pergunta ${i + 1}`);
                b.addEventListener('click', () => irPara(i));
                pontos.appendChild(b);
            });

            trocarTela('tela-quiz').then(() => mostrar());
        }

        function mostrar() {
            const total = estado.perguntas.length;
            const q = estado.perguntas[estado.atual];
            const escolhida = estado.respostas[estado.atual];

            $('#pergunta-num').textContent = `Pergunta ${estado.atual + 1} de ${total}`;
            $('#pergunta-texto').textContent = q.texto;
            $('#referencia').textContent = q.ref;
            $('#quiz-contador').textContent = `${estado.atual + 1} / ${total}`;

            const alts = $('#alternativas');
            alts.innerHTML = '';
            q.opcoes.forEach((op, i) => {
                const b = document.createElement('button');
                b.className = 'alt' + (op === escolhida ? ' selecionada' : '');
                b.style.setProperty('--i', i);
                b.setAttribute('role', 'radio');
                b.setAttribute('aria-checked', op === escolhida);
                b.innerHTML = `<span class="alt-letra">${LETRAS[i]}</span><span>${escapar(op)}</span>`;
                b.addEventListener('click', () => escolher(i));
                alts.appendChild(b);
            });

            atualizarControles();
        }

        function atualizarControles() {
            const total = estado.perguntas.length;
            const respondidas = estado.respostas.filter((r) => r !== null).length;
            const ultima = estado.atual === total - 1;

            btnProxima.disabled = estado.respostas[estado.atual] === null;
            btnProxima.textContent = ultima ? 'Ver resultado ✦' : 'Próxima →';
            btnAnterior.style.visibility = estado.atual === 0 ? 'hidden' : 'visible';
            $('#progresso-barra').style.width = `${(respondidas / total) * 100}%`;

            $$('.ponto').forEach((p, i) => {
                p.classList.toggle('atual', i === estado.atual);
                p.classList.toggle('respondido', estado.respostas[i] !== null);
            });
        }

        function escolher(i) {
            if (ocupado) return;
            const q = estado.perguntas[estado.atual];
            estado.respostas[estado.atual] = q.opcoes[i];
            $$('.alt').forEach((b, j) => {
                const sel = j === i;
                b.classList.toggle('selecionada', sel);
                b.setAttribute('aria-checked', sel);
                if (sel) { b.classList.remove('pulso'); void b.offsetWidth; b.classList.add('pulso'); }
            });
            atualizarControles();
        }

        async function irPara(destino) {
            if (ocupado || destino === estado.atual) return;
            // só pode pular para frente até a primeira pergunta sem resposta
            const primeiraVazia = estado.respostas.indexOf(null);
            if (primeiraVazia !== -1 && destino > primeiraVazia) return;

            ocupado = true;
            const voltando = destino < estado.atual;
            cartao.classList.remove('entra', 'entra-volta');
            cartao.classList.add(voltando ? 'sai-volta' : 'sai');
            await esperar(300);
            estado.atual = destino;
            mostrar();
            cartao.classList.remove('sai', 'sai-volta');
            void cartao.offsetWidth;
            cartao.classList.add(voltando ? 'entra-volta' : 'entra');
            ocupado = false;
        }

        function avancar() {
            if (estado.respostas[estado.atual] === null || ocupado) return;
            if (estado.atual < estado.perguntas.length - 1) {
                irPara(estado.atual + 1);
            } else {
                const vazia = estado.respostas.indexOf(null);
                if (vazia !== -1) irPara(vazia);
                else Resultado.mostrar(estado);
            }
        }

        btnProxima.addEventListener('click', avancar);
        btnAnterior.addEventListener('click', () => estado.atual > 0 && irPara(estado.atual - 1));

        // Atalhos de teclado
        document.addEventListener('keydown', (e) => {
            if (!$('#tela-quiz').classList.contains('ativa') || !$('#modal').hidden) return;
            if (['1', '2', '3', '4'].includes(e.key)) escolher(Number(e.key) - 1);
            if (e.key === 'Enter' && !e.target.closest('button')) avancar();
            if (e.key === 'ArrowRight') avancar();
            if (e.key === 'ArrowLeft' && estado.atual > 0) irPara(estado.atual - 1);
        });

        // Sair do quiz (com confirmação se já respondeu algo)
        const modal = $('#modal');
        $('#quiz-sair').addEventListener('click', () => {
            if (estado.respostas.some((r) => r !== null)) {
                modal.hidden = false;
                $('#modal-ficar').focus();
            } else {
                voltarAoCarrossel();
            }
        });
        $('#modal-ficar').addEventListener('click', () => { modal.hidden = true; });
        $('#modal-sair').addEventListener('click', () => { modal.hidden = true; voltarAoCarrossel(); });
        modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

        return { iniciar, estadoAtual: () => estado };
    })();

    async function voltarAoCarrossel() {
        await trocarTela('tela-inicio');
        // garante que tudo que estava escondido já esteja visível
        $$('.revelar').forEach((el) => el.classList.add('visivel'));
        Carrossel.reajustar();
        Carrossel.atualizarRecordes();
        $('#escolha').scrollIntoView({ behavior: 'instant', block: 'start' });
        $('#palco').focus({ preventScroll: true });
    }

    /* ---------------- 6. Resultado e gabarito ---------------- */
    const Resultado = (() => {
        const CIRCUNFERENCIA = 2 * Math.PI * 52;
        let ultimo = null;

        const mensagens = [
            { min: 10, titulo: 'Perfeito! 🏆', msg: (n) => `Você acertou todas! Conhece muito bem a história de ${n}.` },
            { min: 8,  titulo: 'Excelente!',   msg: (n) => `Você conhece muito bem a história de ${n}. Continue firme na Palavra!` },
            { min: 6,  titulo: 'Muito bom!',   msg: (n) => `Você já sabe bastante sobre ${n}. Leia as referências para fixar ainda mais.` },
            { min: 4,  titulo: 'Bom começo!',  msg: (n) => `Que tal ler os versículos indicados e tentar de novo? ${n} tem uma história linda.` },
            { min: 0,  titulo: 'Continue estudando!', msg: (n) => `Toda jornada começa com o primeiro passo. Confira o gabarito e descubra mais sobre ${n}.` },
        ];

        function contar(el, ate, duracao = 1400) {
            if (reduzMovimento) { el.textContent = ate; return; }
            const t0 = performance.now();
            const passo = (agora) => {
                const t = Math.min(1, (agora - t0) / duracao);
                el.textContent = Math.round(ate * (1 - Math.pow(1 - t, 3)));
                if (t < 1) requestAnimationFrame(passo);
            };
            requestAnimationFrame(passo);
        }

        async function mostrar(estado) {
            ultimo = estado;
            const total = estado.perguntas.length;
            const acertos = estado.perguntas.filter((q, i) => estado.respostas[i] === q.certa).length;
            const erros = total - acertos;
            const pct = Math.round((acertos / total) * 100);
            const novoRecorde = salvarRecorde(estado.personagem.id, acertos);
            const faixa = mensagens.find((m) => acertos >= m.min);

            $('#res-personagem').textContent = `${estado.personagem.icone}  ${estado.personagem.nome}` +
                (novoRecorde && acertos > 0 ? '  ·  Novo recorde!' : '');
            $('#res-titulo').textContent = faixa.titulo;
            $('#res-msg').textContent = faixa.msg(estado.personagem.nome);
            $('#res-acertos').textContent = '0';
            $('#res-erros').textContent = '0';
            $('#res-pct').textContent = '0%';
            $('#placar-num').textContent = '0';

            const anel = $('#placar-valor');
            anel.style.transition = 'none';
            anel.style.strokeDashoffset = CIRCUNFERENCIA;

            $('#gabarito').hidden = true;
            $('#btn-gabarito').textContent = '📜 Ver gabarito';
            montarGabarito(estado);

            await trocarTela('tela-resultado');

            requestAnimationFrame(() => {
                anel.style.transition = '';
                anel.style.strokeDashoffset = CIRCUNFERENCIA * (1 - acertos / total);
            });
            contar($('#placar-num'), acertos);
            setTimeout(() => {
                contar($('#res-acertos'), acertos, 900);
                contar($('#res-erros'), erros, 900);
                const elPct = $('#res-pct');
                if (reduzMovimento) elPct.textContent = pct + '%';
                else {
                    const t0 = performance.now();
                    const passo = (agora) => {
                        const t = Math.min(1, (agora - t0) / 900);
                        elPct.textContent = Math.round(pct * (1 - Math.pow(1 - t, 3))) + '%';
                        if (t < 1) requestAnimationFrame(passo);
                    };
                    requestAnimationFrame(passo);
                }
            }, 800);

            if (acertos >= 7) setTimeout(() => Confete.disparar(acertos === total ? 260 : 150), 600);
        }

        function montarGabarito(estado) {
            const lista = $('#gabarito-lista');
            lista.innerHTML = '';
            estado.perguntas.forEach((q, i) => {
                const resp = estado.respostas[i];
                const acertou = resp === q.certa;
                const li = document.createElement('li');
                li.className = 'gab-item ' + (acertou ? 'acertou' : 'errou');
                li.style.setProperty('--i', i);
                li.innerHTML = `
                    <span class="gab-selo" aria-label="${acertou ? 'Acertou' : 'Errou'}">${acertou ? '✓' : '✗'}</span>
                    <p class="gab-pergunta">${i + 1}. ${escapar(q.texto)}</p>
                    ${acertou
                        ? `<div class="gab-linha"><span class="gab-rotulo">Sua resposta</span><span class="gab-certa">${escapar(resp)}</span></div>`
                        : `<div class="gab-linha"><span class="gab-rotulo">Sua resposta</span><span class="gab-errada">${escapar(resp)}</span></div>
                           <div class="gab-linha"><span class="gab-rotulo">Resposta correta</span><span class="gab-certa">${escapar(q.certa)}</span></div>`}
                    <span class="gab-ref">📖 ${escapar(q.ref)}</span>`;
                lista.appendChild(li);
            });
            aplicarFiltro('todas');
        }

        function aplicarFiltro(filtro) {
            $$('.filtro').forEach((b) => b.classList.toggle('ativo', b.dataset.filtro === filtro));
            const itens = $$('.gab-item');
            let visiveis = 0;
            itens.forEach((li) => {
                const mostrar = filtro === 'todas'
                    || (filtro === 'erradas' && li.classList.contains('errou'))
                    || (filtro === 'certas' && li.classList.contains('acertou'));
                li.classList.toggle('escondido', !mostrar);
                if (mostrar) {
                    li.style.setProperty('--i', visiveis++);
                    li.style.animation = 'none'; void li.offsetWidth; li.style.animation = '';
                }
            });
            $('.gab-vazio')?.remove();
            if (visiveis === 0) {
                const vazio = document.createElement('li');
                vazio.className = 'gab-vazio';
                vazio.textContent = filtro === 'erradas'
                    ? 'Nenhuma resposta errada. Parabéns! 🎉'
                    : 'Nenhuma resposta certa desta vez. Leia os versículos e tente de novo!';
                $('#gabarito-lista').appendChild(vazio);
            }
        }

        $$('.filtro').forEach((b) => b.addEventListener('click', () => aplicarFiltro(b.dataset.filtro)));

        $('#btn-gabarito').addEventListener('click', () => {
            const gab = $('#gabarito');
            gab.hidden = !gab.hidden;
            $('#btn-gabarito').textContent = gab.hidden ? '📜 Ver gabarito' : '📜 Esconder gabarito';
            if (!gab.hidden) {
                gab.scrollIntoView({ behavior: reduzMovimento ? 'auto' : 'smooth', block: 'start' });
            }
        });
        $('#btn-reiniciar').addEventListener('click', () => ultimo && Quiz.iniciar(ultimo.indice));
        $('#btn-voltar').addEventListener('click', voltarAoCarrossel);

        return { mostrar };
    })();

    /* ---------------- 7. Confete ---------------- */
    const Confete = (() => {
        const canvas = $('#confete');
        const ctx = canvas.getContext('2d');
        const cores = ['#f7e3a8', '#e9c46a', '#c9973f', '#ffffff', '#93c5fd', '#a78bfa'];
        let pecas = [];
        let rodando = false;

        function ajustar() {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = innerWidth * dpr;
            canvas.height = innerHeight * dpr;
            canvas.style.width = innerWidth + 'px';
            canvas.style.height = innerHeight + 'px';
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        function disparar(qtd = 160) {
            if (reduzMovimento) return;
            ajustar();
            for (let i = 0; i < qtd; i++) {
                const lado = i % 2 === 0 ? -1 : 1;
                pecas.push({
                    x: innerWidth / 2 + lado * innerWidth * 0.25,
                    y: innerHeight * 0.35,
                    vx: (Math.random() - 0.5) * 14 + lado * -2,
                    vy: -Math.random() * 14 - 4,
                    g: 0.32 + Math.random() * 0.1,
                    w: 6 + Math.random() * 6,
                    h: 8 + Math.random() * 10,
                    rot: Math.random() * Math.PI,
                    vr: (Math.random() - 0.5) * 0.3,
                    cor: cores[Math.floor(Math.random() * cores.length)],
                    vida: 1,
                });
            }
            if (!rodando) { rodando = true; requestAnimationFrame(quadro); }
        }

        function quadro() {
            ctx.clearRect(0, 0, innerWidth, innerHeight);
            pecas = pecas.filter((p) => p.vida > 0 && p.y < innerHeight + 40);
            for (const p of pecas) {
                p.vy += p.g; p.vx *= 0.985;
                p.x += p.vx; p.y += p.vy;
                p.rot += p.vr;
                if (p.vy > 0) p.vida -= 0.006;
                ctx.save();
                ctx.globalAlpha = Math.max(0, p.vida);
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.scale(1, Math.cos(p.rot * 2));
                ctx.fillStyle = p.cor;
                ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                ctx.restore();
            }
            if (pecas.length) requestAnimationFrame(quadro);
            else { rodando = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
        }

        return { disparar };
    })();

    /* ---------------- Início ---------------- */
    iniciarCeu();
    iniciarRevelar();
    Carrossel.iniciar();
    // as fontes mudam o tamanho dos textos: reajusta quando carregarem
    document.fonts?.ready.then(() => Carrossel.reajustar());
})();
