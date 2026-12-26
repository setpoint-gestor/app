
"use strict";

// ==========================================
// 1. CONFIGURAÇÕES BASE (FIREBASE E VARIÁVEIS GLOBAIS) 
// ==========================================
const firebaseConfig = {
    apiKey: "AIzaSyARV9a_z2gzWHJ_I9hTxCM90ytvA_7qo0Y",
    authDomain: "agenda-5ce95.firebaseapp.com",
    databaseURL: "https://agenda-5ce95-default-rtdb.firebaseio.com/",
    projectId: "agenda-5ce95",
    storageBucket: "agenda-5ce95.firebasestorage.app",
    messagingSenderId: "852007565195",
    appId: "1:852007565195:web:d7bd789d140858f53f618e"
};

// Evita inicialização duplicada do Firebase
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);    
}

const database = firebase.database();       
const auth = firebase.auth();   

// Impressão digital da senha temporária do jogador: o banco guarda
// só isto, nunca a senha aberta. Cadastro e login usam a mesma função.
async function impressaoDigitalSenhaSaaS(senha) {
    const dados = new TextEncoder().encode('setpoint:' + senha);
    const resumo = await crypto.subtle.digest('SHA-256', dados);
    return Array.from(new Uint8Array(resumo))
        .map(b => b.toString(16).padStart(2, '0')).join('');
}

async function sincronizarPrimeiroAcessoSaaS(idJogador, dados) {
    if (!raizBanco || !idJogador || !dados || !dados.email) return;
    const chaveEmail = await impressaoDigitalSenhaSaaS(dados.email.trim().toLowerCase());
    if (!dados.senhaTemporariaHash || dados.authUid) {
        await database.ref(`${raizBanco}/primeiroAcesso/${chaveEmail}`).remove().catch(() => {});
        return;
    }
    await database.ref(`${raizBanco}/primeiroAcesso/${chaveEmail}`).set({
        jogadorId: idJogador,
        email: dados.email.trim().toLowerCase(),
        apelido: dados.apelido || '',
        nomeCompleto: dados.nomeCompleto || '',
        ativo: dados.ativo !== false,
        senhaTemporariaHash: dados.senhaTemporariaHash
    }).catch(() => {});
}


// Gera uma senha temporária nova (4 letras + 4 números) e a
// impressão digital dela, para guardar no cadastro do jogador.
async function gerarSenhaTemporariaJogadorSaaS() {
    const senhaTemporaria = Math.random().toString(36).slice(2, 6).toUpperCase() +
        Math.floor(1000 + Math.random() * 9000);
    const senhaTemporariaHash = await impressaoDigitalSenhaSaaS(senhaTemporaria);
    return { senhaTemporaria, senhaTemporariaHash };
}

// ==========================================
// 1. ESTADO GLOBAL DA APLICAÇÃO (Memória RAM do Sistema)
// ==========================================
let clubeAtivoId = "";          // Identificador único da arena para isolamento multi-inquilino (SaaS)
let versaoWebGlobal = "1.105";  // Versão mestre lida do Firebase para Web/iOS

// 🌟 INJEÇÃO IA: Variável mestre que receberá a chave do Gemini
let geminiApiKeyGlobal = null;

let raizBanco = "";             // Caminho mestre dinâmico no Firebase Realtime Database
let carregamentoInicial = true; // Trava de segurança para rotinas que só devem rodar no primeiro boot
let isGestorLogado = false;     // Flag de portaria: define se quem está navegando é o administrador
let quadraSelecionadaSaaS = ""; // Armazena a string exata da quadra ativa selecionada nas abas
let DiasParaLimpar = 3;         // Parâmetro mestre de limite de antecedência para agendamentos
let DiasParaExibir = 1;         // Parâmetro mestre de retenção visual de dias passados na grade (Apenas Leitura)

// --- SINCRONIZAÇÃO EM TEMPO REAL ---
let regrasHorariosSaaS = null;  // Espelho local das regras de abertura/fechamento ditadas pelo gestor
let configDatasEspeciaisGlobal = {}; // Espelho local das Datas Especiais (feriados, recessos e intervalos)
let configAulasGlobal = {};     // Espelho local da Grade de Aulas
let configDuplasGlobal = {};    // Espelho local do Horário de Duplas
let configTorneiosGlobal = {};  // Espelho local do Horário de Ranking / Torneios
let configConvidadosGlobal = {}; // Backup em tempo real de Convidados
let reservasLocaisCache = {};   // Espelho local das reservas e agendamentos da quadra ativa
let isLicencaAtivaGlobal = true; // Espelho local do status da licença (Kill Switch)

// 🌟 VARIÁVEL INJETADA DA ETAPA 1 (Retenção de Logs):
let DiasLimpezaLogs = 15;       // Parâmetro mestre de retenção de logs no GitHub (Padrão: 15 dias)
let diasLimpezaDatasEspeciaisGlobal = 7; // Prazo de retenção de Datas Especiais vencidas (Padrão: 7 dias)

let jogadoresGlobal = {};       // 🔥 DECLARAÇÃO GARANTIDA: Banco de dados de atletas na memória RAM
let cadastrosPendentesGlobal = {}; // Espelho local da fila de autocadastros aguardando aprovação
let jogadoresGlobalAlterado = false; // 🔥 INTERRUPTOR INTELIGENTE: Controla se houve mudanças online no Firebase

let rankingTabelasGlobal = {}; // Espelho local das tabelas do ranking na memória RAM
let rankingSemeaduraGlobal = {}; // 🌱 Espelho local das sementes oficiais do sorteio na memória RAM 

let rankingGeralGlobal = {}; // Espelho local do Ranking Geral (Fila Mestre) na memória RAM
let rankingPontosGeralGlobal = {}; // Espelho local dos Pontos do Ranking Geral na memória RAM

let configQuadrasGlobal = {};    // Espelho local em tempo real da Infraestrutura e Status das Quadras

let configRegrasGlobal = {};    // Espelho local em tempo real dos Parâmetros operacionais e controle de uso da arena. 

let rankingPartidasGlobal = {}; // Espelho local das partidas do ranking na memória RAM

let rankingChavesGlobal = {}; // Espelho local da árvore de chaves do Mata-Mata na memória RAM

let saasUsuariosOnlineCache = {}; // Espelho local dos usuários conectados em tempo real (RAM)

let reservasGeralGlobal = {};     // Espelho local de TODAS as reservas do clube na memória RAM

let acervoHistoricoGlobalSaaS = null; // Espelho local do acervo de históricos de torneios na memória RAM

let convitesRankingGlobal = null; // Espelho local dos convites do ranking na memória RAM

let infoClubeGlobal = {}; // Espelho local em tempo real dos dados cadastrais e plano B2B do clube

// ==========================================
// 2. LISTENERS GLOBAIS (Ouvintes de Eventos)
// ========================================== 

// Auto-fechamento universal dos Menus Kebab (3 pontinhos) ao clicar fora deles
window.addEventListener('click', () => {
    document.querySelectorAll('.dropdown-kebab').forEach(dropdown => {
        dropdown.classList.remove('ativo'); 
    });
});

// 🎯 OUVINTE DE DEEP LINK PARA APK ANDROID (CAPACITOR / GOD MODE)
if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
    window.Capacitor.Plugins.App.addListener('appUrlOpen', (data) => {
        if (data && data.url) {
            try {
                const urlObj = new URL(data.url);
                const clubeDeepLink = urlObj.searchParams.get('god_mode_clube');
                if (clubeDeepLink) {
                    localStorage.setItem('god_mode_clube', clubeDeepLink);
                    window.location.reload(); // Recarrega o APK já no novo clube
                }
            } catch (e) {
                console.error("Erro ao processar Deep Link no APK:", e);
            }
        }
    });
}

// 🔄 CHECAGEM DE VERSÃO AO RETORNAR DO SEGUNDO PLANO (HÍBRIDO: WEB + NATIVO)
const acionarChecagemDeVersaoSaaS = () => {
    // 🛑 TRAVA ANTI-RECARREGAMENTO: Se estiver baixando, ignora
    if (window.isBaixandoAtualizacao) return; 
    
    if (typeof verificarAtualizacaoDisponivelSaaS === 'function') {
        verificarAtualizacaoDisponivelSaaS();
    }
};

// 1. Escuta padrão para Web / PWA (Troca de abas no navegador)
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
        acionarChecagemDeVersaoSaaS();  
    }
}); 

// 2. Escuta NATIVA do Android/iOS (O aplicativo foi minimizado e reaberto)
if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
    window.Capacitor.Plugins.App.addListener('appStateChange', (state) => {
        // state.isActive é true quando o app volta para o primeiro plano
        if (state.isActive) {
            acionarChecagemDeVersaoSaaS();
        }
    });
}

// ==========================================
// 3. UTILITÁRIOS GLOBAIS DE UI (Interface do Usuário)
// ==========================================

/**
 * Exibe as notificações em formato de Pílula Flutuante com Click-to-Dismiss seguro.
 */
// ==========================================
// FILA DE MENSAGENS (TOASTS) - UX PREMIUM
// ==========================================
window.filaToastsSaaS = window.filaToastsSaaS || [];
window.toastAtivoSaaS = window.toastAtivoSaaS || false;


/**
 * Sanitiza strings externas antes de injetar via .innerHTML (Blindagem Anti-XSS)
 */
function escapeHtmlSaaS(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

window.firebaseConectadoSaaS = true;
window.firebaseJaConectouSaaS = false;
if (typeof database !== 'undefined' && database) {
    database.ref('.info/connected').on('value', (snap) => {
        const conectado = (snap.val() === true);
        if (conectado) {
            window.firebaseJaConectouSaaS = true;
            window.firebaseConectadoSaaS = true;
        } else if (window.firebaseJaConectouSaaS) {
            window.firebaseConectadoSaaS = false;
        }
    });
}

function consultarFirebaseComTimeoutSaaS(ref, timeoutMs = 5000) {
    if ((typeof navigator !== 'undefined' && navigator.onLine === false) || window.firebaseConectadoSaaS === false) {
        return Promise.reject(new Error('SEM_CONEXAO_FIREBASE'));
    }

    let timerId = null;
    const promessaTimeout = new Promise((_, reject) => {
        timerId = setTimeout(() => reject(new Error('TIMEOUT_CONEXAO_FIREBASE')), timeoutMs);
    });

    return Promise.race([
        ref.once('value').then((snap) => {
            clearTimeout(timerId);
            return snap;
        }),
        promessaTimeout
    ]).catch((err) => {
        clearTimeout(timerId);
        throw err;
    });
}

/**
 * Exibe recuperação amigável na tela de loading quando a conexão falha no boot
 */
function exibirTelaFalhaConexaoStartupSaaS(mensagem = 'Não foi possível conectar ao servidor. Verifique sua internet.') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => exibirTelaFalhaConexaoStartupSaaS(mensagem), { once: true });
        return;
    }
    if (typeof navegarApp === 'function') {
        navegarApp('tela-loading');
    }
    const telaLoading = document.getElementById('tela-loading');
    if (!telaLoading) return;

    const spinner = telaLoading.querySelector('.spinner, .loader, .loading-spinner');
    if (spinner) spinner.style.display = 'none';

    const txtLoading = telaLoading.querySelector('p');
    if (txtLoading) {
        txtLoading.innerHTML = `
            <span style="display: block; font-size: 28px; margin-bottom: 8px;">📡</span>
            <strong style="display: block; color: #1e293b; font-size: 15px; margin-bottom: 6px;">Sem conexão com a arena</strong>
            <span style="display: block; color: #64748b; font-size: 13px; line-height: 1.45; max-width: 280px; margin: 0 auto 16px auto;">
                ${escapeHtmlSaaS(mensagem)}
            </span>
            <div style="display: flex; flex-direction: column; gap: 8px; max-width: 240px; margin: 0 auto;">
                <button type="button" onclick="window.location.reload()"
                        style="background: #15803d; color: #ffffff; border: none; border-radius: 10px; padding: 11px 16px; font-size: 13.5px; font-weight: 700; cursor: pointer;">
                    Tentar Novamente
                </button>
                <button type="button" onclick="localStorage.removeItem('setpoint_jogador_clube_id'); localStorage.removeItem('jogadorLogadoId'); localStorage.removeItem('jogadorLogadoNome'); window.location.href = window.location.pathname;"
                        style="background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; border-radius: 10px; padding: 9px 14px; font-size: 12.5px; font-weight: 700; cursor: pointer;">
                    Trocar Clube / Início
                </button>
            </div>
        `;
    }
}

/**
 * Exibe as notificações em formato de Pílula Flutuante com Click-to-Dismiss seguro.
 * Coloca a notificação na fila de espera e aciona o processador.
 * Se tempoCustomizado === 0, o Toast permanece fixo até ser fechado via retorno .fechar() ou clique do usuário.
 */
function showToast(msg, tipo = 'info', tempoCustomizado = null, aoClicarFechar = null) {
    const itemFila = {
        msg,
        tipo,
        tempoCustomizado,
        aoClicarFechar,
        cancelado: false,
        fecharFn: null
    };
    window.filaToastsSaaS.push(itemFila);
    processarFilaToastsSaaS();

    return {
        fechar: () => {
            itemFila.cancelado = true;
            if (typeof itemFila.fecharFn === 'function') {
                itemFila.fecharFn(false);
            }
        }
    };
}

/**
 * Processa a fila: só exibe se a tela estiver limpa, garantindo uma mensagem por vez.
 */
function processarFilaToastsSaaS() {
    // Se já tem uma mensagem na tela ou a fila está vazia, o motor descansa.
    if (window.toastAtivoSaaS || window.filaToastsSaaS.length === 0) return;

    // Pega a primeira mensagem da fila (a mais antiga)
    const atual = window.filaToastsSaaS.shift();

    // Se a mensagem foi cancelada antes mesmo de entrar na tela, pula para a próxima
    if (atual.cancelado) {
        processarFilaToastsSaaS();
        return;
    }

    // Tranca a porta: avisa o sistema que uma mensagem está em exibição
    window.toastAtivoSaaS = true;

    const container = document.getElementById('toastContainer');
    if (!container) {
        window.toastAtivoSaaS = false;
        return;
    }

    const toast = document.createElement('div');
    toast.className = `toast ${atual.tipo}`;
    
    // 💎 MODIFICAÇÃO: Sem ícones (design limpo). Renderiza apenas a string centralizada.
    if (atual.tipo === 'premium') {
        toast.innerHTML = atual.msg;
    } else {
        toast.innerHTML = `<span>${atual.msg}</span>`;
    }
    
    container.appendChild(toast); 
    
    let timeoutId = null; // Variável que guardará o temporizador
    let jaFechou = false; // Trava contra duplo fechamento

    // Função interna blindada para remover a pílula (Desliza para cima e some)
    const fecharToast = (clicadoPeloUsuario = false) => {
        if (jaFechou) return;
        jaFechou = true;

        if (timeoutId) clearTimeout(timeoutId); // Mata o temporizador pendente
        toast.classList.add('saindo'); // Chama a nova animação de subida do CSS
        toast.onclick = null; // Remove o evento de clique por segurança

        if (clicadoPeloUsuario && typeof atual.aoClicarFechar === 'function') {
            atual.aoClicarFechar();
        }
        
        // Aguarda a animação de saída (300ms) terminar para remover o elemento
        setTimeout(() => {
            toast.remove();
            
            // Destranca a porta e chama a próxima mensagem da fila (se houver)
            window.toastAtivoSaaS = false;
            processarFilaToastsSaaS(); 
            
        }, 300); 
    };

    atual.fecharFn = fecharToast;

    // 🎯 O Click-to-Dismiss preservado e ativo: o usuário clica e a pílula foge pra cima!
    toast.onclick = () => fecharToast(true);

    // ⏱️ Ocupação por tempo (se tempoCustomizado === 0, aguarda fechamento externo ou clique)
    if (atual.tempoCustomizado !== 0) {
        const duracao = atual.tempoCustomizado !== null ? atual.tempoCustomizado : 3000;
        timeoutId = setTimeout(() => fecharToast(false), duracao);
    }
}


/**
 * Encerra o ciclo de vida do aplicativo de forma limpa e nativa (Capacitor/Android/iOS).
 */
function fecharAplicativoSaaS() {
    // Feedback tátil sutil
    if (navigator.vibrate) {
        navigator.vibrate(40);
    }

    // Tenta invocar o encerramento nativo através da API do Capacitor ou barramento do WebView do Android
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
        window.Capacitor.Plugins.App.exitApp();
    } else if (navigator.app && navigator.app.exitApp) {
        navigator.app.exitApp();
    } else {
        // Fallback elegante para o navegador desktop durante o desenvolvimento local (Localhost)
        showToast("No smartphone nativo, esta ação fechará o aplicativo!", "info");
    }
}


/**
 * Cria a caixa de confirmação (Prompt) vermelha/cinza padrão.
 */
function showPrompt(titulo, msg, callback, cancelCallback = null, extraOpcoes = null) {
    const modal = document.getElementById('modalPrompt');
    if (!modal) return;

    // 🎯 SOBREPOSIÇÃO ABSOLUTA MESTRE: Força o prompt a ficar acima de absolutamente tudo no App
    modal.style.setProperty('z-index', '999999', 'important');
    modal.style.setProperty('position', 'fixed', 'important');

    // 🧹 Garante que qualquer opção extra de uma chamada anterior seja sempre removida antes de montar a nova
    const linkExtraAnterior = document.getElementById('linkPromptDecidirDepois');
    if (linkExtraAnterior) {
        linkExtraAnterior.remove();
    }

    document.getElementById('promptTitle').textContent = titulo;
    document.getElementById('promptMessage').innerHTML = msg;

    const btnSim = document.getElementById('btnPromptConfirm');
    const btnNao = document.getElementById('btnPromptCancel');

    // Clona os botões para remover eventos de cliques velhos que ficaram na memória
    const novoBtnSim = btnSim.cloneNode(true);
    novoBtnSim.textContent = 'Confirmar';
    novoBtnSim.removeAttribute('style');
    btnSim.parentNode.replaceChild(novoBtnSim, btnSim);

    const novoBtnNao = btnNao.cloneNode(true);
    novoBtnNao.textContent = 'Cancelar';
    novoBtnNao.removeAttribute('style');
    btnNao.parentNode.replaceChild(novoBtnNao, btnNao);

    const fecharPromptLimpo = () => {
        const linkExtra = document.getElementById('linkPromptDecidirDepois');
        if (linkExtra) linkExtra.remove();
        modal.style.display = 'none';
    };

    novoBtnSim.onclick = () => {
        fecharPromptLimpo();
        if (typeof callback === 'function') callback(); // Executa a ação confirmada
    };
    novoBtnNao.onclick = () => {
        fecharPromptLimpo();
        if (typeof cancelCallback === 'function') cancelCallback(); // Executa a ação de cancelamento
    };

    if (extraOpcoes && extraOpcoes.texto) {
        const linhaBotoes = novoBtnNao.parentElement || (novoBtnSim ? novoBtnSim.parentElement : null);
        if (linhaBotoes) {
            const btnDepois = document.createElement('button');
            btnDepois.type = 'button';
            btnDepois.id = 'linkPromptDecidirDepois';
            btnDepois.textContent = extraOpcoes.texto;
            btnDepois.style.cssText = 'background: transparent !important; border: none !important; box-shadow: none !important; color: #94a3b8 !important; font-size: 13px !important; font-weight: 700 !important; cursor: pointer !important; margin: 12px auto 0 auto !important; padding: 4px 10px !important; display: block !important; width: auto !important;';
            btnDepois.onclick = () => {
                fecharPromptLimpo();
                if (typeof extraOpcoes.onClick === 'function') extraOpcoes.onClick();
            };
            linhaBotoes.insertAdjacentElement('afterend', btnDepois);
        }
    }

    modal.style.display = 'flex';
}

function avaliarEstadoManutencaoSaaS() {
    const licencaOk = isLicencaAtivaGlobal !== false;
    const gestorOk = configRegrasGlobal ? configRegrasGlobal.Abrir !== false : true;
    const sistemaAberto = licencaOk && gestorOk;

    if (typeof atualizarVisualManutencaoSaaS === 'function') {
        atualizarVisualManutencaoSaaS(sistemaAberto);
    }
}

// Variable de controle para evitar disparos repetidos e mapear transições em tempo real
let sistemaAbertoAnterior = null;

/**
 * Controla os estados visuais macro do ecossistema quando o sistema vai para OFF
 */
function atualizarVisualManutencaoSaaS(sistemaAberto) {
    // Liga/Desliga o interruptor ambiental no corpo do app de forma global
    document.body.classList.toggle('sistema-SaaS-off', !sistemaAberto);

    // 🌟 REATIVIDADE CINEMATOGRÁFICA (ON/OFF)
    if (sistemaAbertoAnterior !== null) {
        if (sistemaAbertoAnterior === true && !sistemaAberto) {
            // Transição em tempo real: LIGADO -> DESLIGADO
            dispararFumacaSaaS();
        } else if (sistemaAbertoAnterior === false && sistemaAberto) {
            // Transição em tempo real: DESLIGADO -> LIGADO
            if (typeof dispararConfetes === "function") dispararConfetes();
        }
    } else {
        // Primeiro Boot do Aplicativo: Se o chassi já acordar em OFF, roda a fumaça de cortina
        if (!sistemaAberto) {
            setTimeout(() => { dispararFumacaSaaS(); }, 800); // Aguarda o fim do loading de entrada
        }
    }
    sistemaAbertoAnterior = sistemaAberto;

    const dashboard = document.getElementById('tela-gestor-dashboard');
    if (!dashboard) return;

    let faixa = dashboard.querySelector('.faixa-manutencao-SaaS');

    if (!sistemaAberto) {
        if (!faixa) {
            faixa = document.createElement('div');
            faixa.className = 'faixa-manutencao-SaaS';
            faixa.innerHTML = `
                <i class="material-icons">construction</i>
                <span class="texto-alerta">SISTEMA EM MANUTENÇÃO</span>
            `;
            const header = dashboard.querySelector('.header-painel');
            if (header) {
                header.insertAdjacentElement('afterend', faixa);
            }
        }
    } else {
        if (faixa) faixa.remove();
    }
}

/**
 * MOTOR DE PARTÍCULAS 3D PROCEDURAL: Gera fumaça volumosa realista sem assets externos
 */
function dispararFumacaSaaS() {
    // Impede duplicação do canvas na tela
    if (document.getElementById('canvas-fumaca-saas')) return;

    const canvas = document.createElement('canvas');
    canvas.id = 'canvas-fumaca-saas';
    canvas.className = 'canvas-fumaca-saas';
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    let width = canvas.width = window.innerWidth;
    let height = canvas.height = window.innerHeight;

    const particles = [];
    const startTime = Date.now();
    let animationFrameId;

    // Explosão volumosa de fumaça inicial cobrindo a tela de baixo para cima
    for (let i = 0; i < 35; i++) {
        particles.push({
            x: Math.random() * width,
            y: height + Math.random() * 120,
            vx: (Math.random() - 0.5) * 5,
            vy: -Math.random() * 4 - 3,
            radius: Math.random() * 80 + 70,
            alpha: Math.random() * 0.4 + 0.3,
            growth: Math.random() * 0.6 + 0.4,
            spin: (Math.random() - 0.5) * 0.02,
            angle: Math.random() * Math.PI * 2
        });
    }

    function renderLoop() {
        const elapsed = Date.now() - startTime;
        
        // Auto-destruição atômica após 3 segundos para liberar a memória RAM do celular
        if (elapsed > 3000 || particles.length === 0) {
            cancelAnimationFrame(animationFrameId);
            canvas.remove();
            return;
        }

        ctx.clearRect(0, 0, width, height);

        // Alimenta o fluxo com novas bafejadas de névoa no primeiro 1.2 segundo
        if (elapsed < 1200 && particles.length < 70 && Math.random() < 0.5) {
            particles.push({
                x: Math.random() * width,
                y: height + 40,
                vx: (Math.random() - 0.5) * 4,
                vy: -Math.random() * 5 - 4,
                radius: Math.random() * 40 + 40,
                alpha: Math.random() * 0.5 + 0.3,
                growth: Math.random() * 0.9 + 0.5,
                spin: (Math.random() - 0.5) * 0.04,
                angle: Math.random() * Math.PI * 2
            });
        }

        particles.forEach((p, idx) => {
            p.x += p.vx;
            p.y += p.vy;
            p.radius += p.growth;
            p.angle += p.spin;

            // Dissipação matemática baseada no tempo de vida
            if (elapsed > 1200) {
                p.alpha -= 0.009;
            } else {
                p.alpha -= 0.002;
            }

            if (p.alpha <= 0) {
                particles.splice(idx, 1);
                return;
            }

            // Desenho Volumoso: Gradiente esférico simulando profundidade 3D
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.angle);

            const gradient = ctx.createRadialGradient(0, 0, p.radius * 0.05, 0, 0, p.radius);
            // Tom acinzentado misturado com o coral quente da manutenção
            gradient.addColorStop(0, `rgba(215, 215, 220, ${p.alpha})`);
            gradient.addColorStop(0.3, `rgba(185, 170, 170, ${p.alpha * 0.6})`);
            gradient.addColorStop(0.7, `rgba(140, 125, 125, ${p.alpha * 0.15})`);
            gradient.addColorStop(1, 'rgba(140, 125, 125, 0)');

            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });

        animationFrameId = requestAnimationFrame(renderLoop);
    }

    renderLoop(); 
}


// ==========================================
// 4. MOTORES DE ROTEAMENTO (Troca de Telas)
// ==========================================

/**
 * Alterna entre as telas principais do sistema SPA.
 */
function navegarApp(idDestino) {
    const isGodMode = !!localStorage.getItem('god_mode_clube');
    const licencaOk = isLicencaAtivaGlobal !== false;
    const config = configRegrasGlobal || {};
    const gestorOk = config.Abrir !== false;

    // 1. TRAVA MESTRE DO DESENVOLVEDOR (Arena desativada pelo Console)
    if (!licencaOk && !isGodMode) {
        if (idDestino !== 'tela-manutencao' && idDestino !== 'tela-boas-vindas') {
            idDestino = 'tela-manutencao';
        }
    } 
    // 2. TRAVA DE MANUTENÇÃO DO GESTOR (config.Abrir = false)
    else if (!gestorOk && !isGestorLogado && !isGodMode) {
        const nomeAtletaLogado = localStorage.getItem('jogadorLogadoNome') || "";
        const idAtleta = Object.keys(jogadoresGlobal).find(key => 
            jogadoresGlobal[key].nomeCompleto === nomeAtletaLogado
        );
        const dadosAtleta = idAtleta ? jogadoresGlobal[idAtleta] : {};
        const ehAdmin = dadosAtleta.perfis && dadosAtleta.perfis['Admin'] === true;

        if (!ehAdmin && idDestino !== 'tela-manutencao' && idDestino !== 'tela-boas-vindas' && idDestino !== 'tela-gestor-login' && idDestino !== 'tela-gestor-cadastro') {
            idDestino = 'tela-manutencao';
        }
    }

    document.querySelectorAll('.tela-app').forEach(tela => {
        tela.classList.remove('ativa');
    });
    
    const telaDestino = document.getElementById(idDestino);  
	if (telaDestino) {
		telaDestino.classList.add('ativa');
	}

	// Painel parcial: filtra os cartões pela chave de quem entrou
	if (idDestino === 'tela-gestor-dashboard' && typeof filtrarCartoesPainelSaaS === 'function') {
		filtrarCartoesPainelSaaS();
	}
    
    const btnBack = document.getElementById('btn-floating-back-qg');
    if (btnBack) {
        btnBack.style.display = (idDestino === 'tela-sub-jogadores' || idDestino === 'tela-visao-quadras') ? 'flex' : 'none';
    }

    if (idDestino === 'tela-visao-quadras') {
        setTimeout(() => {
            if (typeof iniciarRadarDeConvitesSaaS === 'function') {
                iniciarRadarDeConvitesSaaS(true);
            }
            if (typeof iniciarRadarSumulasPendentesSaaS === 'function') {
                iniciarRadarSumulasPendentesSaaS(true); 
            }
            // ⚖️ DISPARO DO ÁRBITRO
            if (typeof iniciarRadarArbitroContestacoesSaaS === 'function') {
                iniciarRadarArbitroContestacoesSaaS();
            }
			// ⚖️ NOTIFICAÇAO DA DECISAO DO ÁRBITRO
			if (typeof iniciarOuvinteNotificacoesJogadorSaaS === 'function') {
				iniciarOuvinteNotificacoesJogadorSaaS();
			}
			// 🔔 RADAR SILENCIOSO DO RANKING
            if (typeof iniciarRadarConviteRankingSilenciosoSaaS === 'function') {
                iniciarRadarConviteRankingSilenciosoSaaS(true);
            }
        }, 300);
    }
}



// Atalhos Globais de Navegação
function voltarAoQG() { 
    navegarApp('tela-gestor-dashboard');  
}

// Pré-carregamento em RAM das URLs remotas dos manuais (evita bloqueio de pop-up no iOS Safari PWA)
window.urlManualGestorGlobal = '';
window.urlManualJogadorGlobal = '';

if (typeof database !== 'undefined' && database) {
    database.ref('Clubes/SaaS_Config/url_manual_gestor').on('value', (snap) => {
        window.urlManualGestorGlobal = (snap && snap.exists() && snap.val()) ? String(snap.val()).trim() : '';
    });
    database.ref('Clubes/SaaS_Config/url_manual_jogador').on('value', (snap) => {
        window.urlManualJogadorGlobal = (snap && snap.exists() && snap.val()) ? String(snap.val()).trim() : '';
    });
}

// Motor Universal de Abertura de PDF (PC Web, iOS PWA via Blob Download e Nativo Android/iOS)
async function abrirPdfUniversalSaaS(urlDestino, nomeArquivoCache = 'manual-setpoint.pdf') {
    const isNativo = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
    const isIos = (/iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isMobileWeb = isIos || /Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    const baixarViaBlobNativoWeb = async (url, nomeArquivo) => {
        const toastAviso = typeof showToast === 'function'
            ? showToast('Baixando manual em PDF...', 'info', 0)
            : null;

        try {
            const resposta = await fetch(url);
            if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

            const blobOriginal = await resposta.blob();
            const pdfBlob = new Blob([blobOriginal], { type: 'application/pdf' });
            const blobUrl = URL.createObjectURL(pdfBlob);

            const link = document.createElement('a');
            link.href = blobUrl;
            link.download = nomeArquivo;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);

            if (toastAviso && typeof toastAviso.fechar === 'function') toastAviso.fechar();
            if (typeof showToast === 'function') {
                showToast('Manual baixado com sucesso!', 'success');
            }
        } catch (erroDownload) {
            console.warn('[Manual PDF] Fallback de download direto:', erroDownload);
            if (toastAviso && typeof toastAviso.fechar === 'function') toastAviso.fechar();

            const linkFallback = document.createElement('a');
            linkFallback.href = url;
            linkFallback.download = nomeArquivo;
            document.body.appendChild(linkFallback);
            linkFallback.click();
            document.body.removeChild(linkFallback);
        }
    };

    // 1. Ambiente Web / PWA (PC abre em nova aba; iPhone/iPad e Mobile baixam via Blob igual ao Ranking)
    if (!isNativo) {
        if (isMobileWeb) {
            await baixarViaBlobNativoWeb(urlDestino, nomeArquivoCache);
            return;
        }

        const win = window.open(urlDestino, '_blank', 'noopener,noreferrer');
        if (!win) {
            await baixarViaBlobNativoWeb(urlDestino, nomeArquivoCache);
        }
        return;
    }

    // 2. Ambiente Nativo Empacotado (Capacitor Android / iOS via Filesystem + FileOpener)
    const plugins = (window.Capacitor && window.Capacitor.Plugins) ? window.Capacitor.Plugins : {};
    const Filesystem = plugins.Filesystem;
    const FileOpener = plugins.FileOpener;

    if (Filesystem && FileOpener) {
        const toastAviso = typeof showToast === 'function'
            ? showToast('Abrindo manual em PDF...', 'info', 0)
            : null;

        try {
            const resposta = await fetch(urlDestino);
            if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

            const blob = await resposta.blob();
            const base64Data = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    const res = String(reader.result || '');
                    resolve(res.includes(',') ? res.split(',')[1] : res);
                };
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });

            const fileResult = await Filesystem.writeFile({
                path: nomeArquivoCache,
                data: base64Data,
                directory: 'CACHE'
            });

            if (toastAviso && typeof toastAviso.fechar === 'function') toastAviso.fechar();

            await FileOpener.openFile({
                path: fileResult.uri,
                mimeType: 'application/pdf'
            });
            return;
        } catch (err) {
            console.warn('[Manual PDF] Fallback para download direto:', err);
            if (toastAviso && typeof toastAviso.fechar === 'function') toastAviso.fechar();
        }
    }

    await baixarViaBlobNativoWeb(urlDestino, nomeArquivoCache);
}

// Abertura do Manual do Gestor em PDF (Local, GitHub Pages/PWA e Nativo Android/iOS)
function abrirManualGestorSaaS() {
    if (navigator.vibrate) navigator.vibrate(25);

    const isNativo = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
    const isLocal = !isNativo && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const urlPadrao = isLocal
        ? new URL('manual-setpoint-gestor.pdf', window.location.href).href
        : 'https://setpoint-gestor.github.io/app/manual-setpoint-gestor.pdf';

    abrirPdfUniversalSaaS(window.urlManualGestorGlobal || urlPadrao, 'manual-setpoint-gestor.pdf');
}

function abrirModalConfig(idModal) { 
    // Trava do painel parcial: Horários & Grades é da chave Gestor de Aulas;
    // Regras de Reserva é só do gestor e do desenvolvedor.
    if (idModal === 'modal-horarios' && !exigirPermissaoPainelSaaS('gestor_aulas')) return;
    if (idModal === 'modal-regras' && !exigirPermissaoPainelSaaS('somente_gestor')) return;
    const modal = document.getElementById(idModal);
    if (modal) {
        // 1. Mostra a janela primeiro (necessário para o navegador calcular o tamanho do conteúdo)
        modal.style.display = 'flex'; 

        // 2. 🧹 RESET INTELIGENTE: Se for a janela de Regras, chama o faxineiro
        if (idModal === 'modal-regras' && typeof resetarModalRegras === 'function') {
            resetarModalRegras();
        }

        // 3. 🏆 PRÉ-CARREGAMENTO SOB DEMANDA: Aquece o Acervo Histórico em background na RAM ao abrir o módulo de Ranking
        if (idModal === 'modal-config-ranking' && !acervoHistoricoGlobalSaaS && raizBanco) {
            database.ref(`${raizBanco}/historico_torneios`).once('value').then(snapHist => {
                if (snapHist.exists()) {
                    const dataHist = snapHist.val() || {};
                    acervoHistoricoGlobalSaaS = Object.keys(dataHist).map(key => ({ id: key, ...dataHist[key] }));
                    acervoHistoricoGlobalSaaS.sort((a, b) => (b.dataHomologacao || 0) - (a.dataHomologacao || 0));
                    console.log(`🏆 [Core] Acervo Histórico pré-carregado em RAM para o Gestor (${acervoHistoricoGlobalSaaS.length} edições).`);
                } else {
                    acervoHistoricoGlobalSaaS = [];
                }
            }).catch(errHist => {
                console.warn("⚠️ [Core] Erro ao pré-carregar acervo histórico na RAM:", errHist);
            });
        }
    }
}

// A FUNÇÃO OFICIAL QUE ESTAVA FALTANDO AQUI:
function fecharModalConfig(idModal) {
    const modal = document.getElementById(idModal);
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('ativa'); 
    }
}

// ==========================================
// 5. MODO ESCURO (THEME TOGGLE GLOBAL)
// ==========================================
function obterChavePasseModoEscuroSaaS() {
    const clube = (typeof clubeAtivoId !== 'undefined' && clubeAtivoId)
        ? clubeAtivoId
        : (localStorage.getItem('setpoint_jogador_clube_id') || localStorage.getItem('god_mode_clube') || 'default');
    const idJog = localStorage.getItem('jogadorLogadoId') || 'anon';
    return 'setpoint_darkmode_until_' + clube + '_' + idJog;
}

function temPasseModoEscuroAtivoSaaS() {
    const chave = obterChavePasseModoEscuroSaaS();
    const ateTs = parseInt(localStorage.getItem(chave) || '0', 10);
    if (ateTs > Date.now()) {
        return true;
    }
    if (ateTs > 0) {
        localStorage.removeItem(chave);
    }
    return false;
}

function usuarioIsentoAnuncioModoEscuroSaaS() {
    const isGodMode = !!localStorage.getItem('god_mode_clube');
    const ehGestorOuDev = (typeof isGestorLogado !== 'undefined' && isGestorLogado) || isGodMode;
    if (ehGestorOuDev) return true;

    const idJog = localStorage.getItem('jogadorLogadoId');
    const dadosJog = (idJog && typeof jogadoresGlobal !== 'undefined' && jogadoresGlobal) ? jogadoresGlobal[idJog] : null;
    const ehPro = (typeof perfilEhPro !== 'undefined' && perfilEhPro === true) ||
                  (dadosJog && dadosJog.plano === 'pro') ||
                  (typeof verificarTrialProAtivoSaaS === 'function' && verificarTrialProAtivoSaaS());
    if (ehPro) return true;

    const exibeAnunciosClube = (typeof infoClubeGlobal !== 'undefined' && infoClubeGlobal && infoClubeGlobal.exibir_anuncios !== undefined)
        ? infoClubeGlobal.exibir_anuncios
        : window.clubeExibeAnunciosSaaS;

    if (exibeAnunciosClube === false || window.admobAtivoRemotoSaaS === false) {
        return true;
    }

    return temPasseModoEscuroAtivoSaaS();
}

window.sincronizarIconesTemaSaaS = function (isDark) {
    const btnTemaSocio = document.getElementById('fab-toggle-tema');
    const btnTemaGestor = document.getElementById('btn-tema-gestor');

    if (btnTemaSocio) {
        const iconeSocio = btnTemaSocio.querySelector('.material-icons');
        const txtSocio = btnTemaSocio.querySelector('.perfil-linha-txt');

        if (iconeSocio) {
            iconeSocio.textContent = isDark ? 'light_mode' : 'dark_mode';
            iconeSocio.style.color = isDark ? '#f59e0b' : '';
        }
        if (txtSocio) {
            txtSocio.textContent = isDark ? 'Modo Claro' : 'Modo Escuro';
        }
    }
    if (btnTemaGestor) {
        btnTemaGestor.textContent = isDark ? 'light_mode' : 'dark_mode';
        btnTemaGestor.style.color = isDark ? '#f59e0b' : '';
    }
};

window.aplicarTemaVisualSaaS = function (ativarEscuro) {
    document.body.classList.toggle('dark-mode', !!ativarEscuro);
    localStorage.setItem('theme', ativarEscuro ? 'dark' : 'light');
    if (typeof window.sincronizarIconesTemaSaaS === 'function') {
        window.sincronizarIconesTemaSaaS(!!ativarEscuro);
    }
};

window.revalidarTemaEscuroPosBootSaaS = function () {
    const temaSalvo = localStorage.getItem('theme');
    if (temaSalvo !== 'dark') return;

    // Aguarda enquanto o estado de sessão ainda está sendo carregado do Firebase
    const idJog = localStorage.getItem('jogadorLogadoId');
    const aguardaGestor = !isGestorLogado && !idJog && !localStorage.getItem('god_mode_clube');
    if (aguardaGestor) return;

    if (idJog && !isGestorLogado) {
        const infoClubeCarregada = typeof infoClubeGlobal === 'object' && infoClubeGlobal !== null && Object.keys(infoClubeGlobal).length > 0;
        const jogadoresCarregados = typeof jogadoresGlobal === 'object' && jogadoresGlobal !== null && Object.keys(jogadoresGlobal).length > 0;
        if (!infoClubeCarregada || !jogadoresCarregados) return;
    }

    if (!usuarioIsentoAnuncioModoEscuroSaaS()) {
        window.aplicarTemaVisualSaaS(false);
    } else {
        document.body.classList.add('dark-mode');
        window.sincronizarIconesTemaSaaS(true);
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const btnTemaSocio = document.getElementById('fab-toggle-tema');
    const btnTemaGestor = document.getElementById('btn-tema-gestor');

    // 1. Restaura imediatamente o tema salvo sem apagar antes da autenticação do Firebase concluir
    const temaSalvo = localStorage.getItem('theme');
    const iniciarEscuro = (temaSalvo === 'dark');
    if (iniciarEscuro) {
        document.body.classList.add('dark-mode');
    }
    window.sincronizarIconesTemaSaaS(iniciarEscuro);

    // Motor unificado de inversão de tema mestre
    const alternarTemaMestre = () => {
        if (navigator.vibrate) navigator.vibrate(30);

        const estaNoEscuro = document.body.classList.contains('dark-mode');

        // Voltar para o Modo Claro é sempre livre e imediato
        if (estaNoEscuro) {
            window.aplicarTemaVisualSaaS(false);
            return;
        }

        // Ativar o Modo Escuro: libera direto para Gestor, PRO ou quem já tem passe 24h ativo
        if (usuarioIsentoAnuncioModoEscuroSaaS()) {
            window.aplicarTemaVisualSaaS(true);
            return;
        }

        // Atleta Básico sem passe ativo: oferece Vídeo Premiado (24h) ou Assinar PRO
        if (typeof solicitarVideoPremiadoAdMobSaaS === 'function') {
            if (typeof fecharSheetPerfil === 'function') fecharSheetPerfil();

            solicitarVideoPremiadoAdMobSaaS(() => {
                const expiraEm = Date.now() + (24 * 60 * 60 * 1000);
                localStorage.setItem(obterChavePasseModoEscuroSaaS(), String(expiraEm));
                window.aplicarTemaVisualSaaS(true);
                showToast('Modo Escuro liberado por 24 horas!', 'success', 3500);
            }, 'Modo Escuro por 24 horas');
        } else {
            window.aplicarTemaVisualSaaS(true);
        }
    };

    // Vincula o evento de clique de forma independente
    if (btnTemaSocio) btnTemaSocio.addEventListener('click', alternarTemaMestre);
    if (btnTemaGestor) btnTemaGestor.addEventListener('click', alternarTemaMestre);
});

// ==========================================
// 6. OUVINTES MESTRES SAAS (Single Source of Truth)
// ==========================================

/**
 * Inicia a conexão vital com as configurações do clube no Firebase.
 * Deve ser acionado uma única vez após o sistema reconhecer a raizBanco.
 */
window.listenersMestresSaaS = window.listenersMestresSaaS || [];

function registrarListenerMestreSaaS(ref, cb) {
    ref.on('value', cb);
    window.listenersMestresSaaS.push({ ref, cb });
    return cb;
}

function iniciarOuvinteMestreSaaS() {
	
    // Trava de segurança: impede que a conexão seja duplicada acidentalmente
    if (window.ouvinteMestreSaaSAtivo) return;
    window.ouvinteMestreSaaSAtivo = true;
	
	const dbGlobal = firebase.database();
    const database = {
        ref: (caminho) => ({
            on: (evento, callback) => registrarListenerMestreSaaS(dbGlobal.ref(caminho), callback)
        })
    };
	
	// 📜 PRÉ-AQUECIMENTO SILENCIOSO DOS LOGS (GESTOR): Aquece o Worker e a RAM logo após o login
    if (isGestorLogado && typeof carregarLogsEExecutarFaxinaSaaS === 'function') {
        setTimeout(() => {
            carregarLogsEExecutarFaxinaSaaS();
        }, 1200);
    }

    // 🛑 OUVINTE MESTRE DO CLUBE (LICENÇA / KILL SWITCH + PLANO B2B EM TEMPO REAL)
    database.ref(`Clubes/${clubeAtivoId}/info_clube`).on('value', (snapshot) => {
        infoClubeGlobal = snapshot.val() || {};
        isLicencaAtivaGlobal = infoClubeGlobal.ativo !== false;
		
        if (typeof revalidarTemaEscuroPosBootSaaS === 'function') revalidarTemaEscuroPosBootSaaS();
		
		if (typeof atualizarBannerPlanoGestorSaaS === 'function') {
            atualizarBannerPlanoGestorSaaS();
        }

        const isGodMode = !!localStorage.getItem('god_mode_clube');
        const telaManutencao = document.getElementById('tela-manutencao');
        const estaNaManutencao = telaManutencao && telaManutencao.classList.contains('ativa');

        // Sincroniza o tema ambiental unificado
        if (typeof avaliarEstadoManutencaoSaaS === 'function') {
            avaliarEstadoManutencaoSaaS();
        }

        // Repinta o Gerenciador de Quadras ao vivo se o plano ou passe 24h mudar no banco
        const telaGerenciador = document.getElementById('tela-gerenciador-quadras');
        if (telaGerenciador && telaGerenciador.classList.contains('ativa') && typeof forcarRepinturaGerenciadorQuadras === 'function') {
            forcarRepinturaGerenciadorQuadras();
        }

        if (!isLicencaAtivaGlobal && !isGodMode) {
            console.warn("🛑 [Kill Switch] Arena desativada pelo Desenvolvedor.");
            if (typeof removerPresencaOnlineSaaS === 'function') {
                removerPresencaOnlineSaaS();
            }
            if (typeof navegarApp === 'function') {
                navegarApp('tela-manutencao');
            }
        } else if (isLicencaAtivaGlobal && estaNaManutencao && !isGodMode) {
            console.log("✅ [Kill Switch] Arena religada! Redirecionando usuário de volta...");
            if (isGestorLogado) {
                navegarApp('tela-gestor-dashboard');
            } else {
                if (typeof abrirVisaoQuadras === 'function') {
                    abrirVisaoQuadras();
                } else {
                    navegarApp('tela-visao-quadras');
                }
            }
        }
    });


    // --- 1. OUVINTE DO HORÁRIO PADRÃO ---
    database.ref(`${raizBanco}/config/Horarios/Padrao`).on('value', (snapshot) => {
        regrasHorariosSaaS = snapshot.val() || {};
        const telaQuadras = document.getElementById('tela-visao-quadras');
        if (telaQuadras && telaQuadras.classList.contains('ativa')) {
            if (typeof forcarRepinturaPlanilha === 'function') {
                forcarRepinturaPlanilha();  
            }
        }
    });
	
	// --- 1.5. OUVINTE DE DATAS ESPECIAIS ---
    database.ref(`${raizBanco}/config/Horarios/Especiais`).on('value', (snapshot) => {
        configDatasEspeciaisGlobal = snapshot.val() || {};
        const telaQuadras = document.getElementById('tela-visao-quadras');
        if (telaQuadras && telaQuadras.classList.contains('ativa')) {
            if (typeof forcarRepinturaPlanilha === 'function') {
                forcarRepinturaPlanilha();
            }
        }
    });

    // --- 2. OUVINTE DA GRADE DE AULAS ---
    database.ref(`${raizBanco}/config/Horarios/Aulas`).on('value', (snapshot) => {
        configAulasGlobal = snapshot.val() || {};
        const telaQuadras = document.getElementById('tela-visao-quadras');
        if (telaQuadras && telaQuadras.classList.contains('ativa')) {
            if (typeof forcarRepinturaPlanilha === 'function') {
                forcarRepinturaPlanilha();
            }
        }
    });

    // --- 3. OUVINTE DO HORÁRIO DE DUPLAS ---
    database.ref(`${raizBanco}/config/Horarios/Duplas`).on('value', (snapshot) => {
        configDuplasGlobal = snapshot.val() || {};
        const telaQuadras = document.getElementById('tela-visao-quadras');
        if (telaQuadras && telaQuadras.classList.contains('ativa')) {
            if (typeof forcarRepinturaPlanilha === 'function') {
                forcarRepinturaPlanilha();
            }
        }
    });
	
	// --- 3.5. OUVINTE DO HORÁRIO DE CONVIDADOS ---
    database.ref(`${raizBanco}/config/Horarios/Convidados`).on('value', (snapshot) => {
        configConvidadosGlobal = snapshot.val() || {};
        const telaQuadras = document.getElementById('tela-visao-quadras');
        if (telaQuadras && telaQuadras.classList.contains('ativa')) {
            if (typeof forcarRepinturaPlanilha === 'function') {
                forcarRepinturaPlanilha();
            }
        }
    });
	
	// --- 3.6. OUVINTE DO HORÁRIO DE TORNEIOS / RANKING ---
    database.ref(`${raizBanco}/config/Horarios/Torneios`).on('value', (snapshot) => {
        configTorneiosGlobal = snapshot.val() || {};
        const telaQuadras = document.getElementById('tela-visao-quadras');
        if (telaQuadras && telaQuadras.classList.contains('ativa')) {
            if (typeof forcarRepinturaPlanilha === 'function') {
                forcarRepinturaPlanilha();
            }
        }
    });
	
	// --- 4. OUVINTE MESTRE DE JOGADORES ---
    console.log("⚡ [Core] Sincronizando banco de jogadores em tempo real...");
    database.ref(`${raizBanco}/jogadores`).on('value', (snapshot) => {
        jogadoresGlobal = snapshot.val() || {};
        jogadoresGlobalAlterado = true; // 🔥 Liga o alerta de alteração
		
		if (typeof revalidarTemaEscuroPosBootSaaS === 'function') revalidarTemaEscuroPosBootSaaS();
        
        // 🛡️ SINCRONIZAÇÃO DE PERFIS EM TEMPO REAL E CACHE LOCAL
        const idLogado = localStorage.getItem('jogadorLogadoId');
        if (idLogado && !isGestorLogado && jogadoresGlobal[idLogado]) {
            const perfisAtualizados = jogadoresGlobal[idLogado].perfis || {};
            localStorage.setItem('jogadorLogadoPerfis', JSON.stringify(perfisAtualizados));
            
            // Recompõe a interface em tempo real usando a função centralizada
            if (typeof atualizarCrachasCabecalhoSocioSaaS === 'function') {
                atualizarCrachasCabecalhoSocioSaaS();
            }

            // 🔔 Sincronização em tempo real da preferência de notificações (SSOT Nuvem -> Aparelho)
            if (jogadoresGlobal[idLogado].receber_notificacoes !== undefined) {
                const isNotifAtiva = jogadoresGlobal[idLogado].receber_notificacoes === true;
                localStorage.setItem('setpoint_notificacoes_ativas', isNotifAtiva ? 'true' : 'false');

                // Sincroniza o interruptor caso a gaveta de perfil esteja aberta ou montada
                const switchNotif = document.getElementById('saas-switch-notificacoes');
                if (switchNotif) {
                    switchNotif.checked = isNotifAtiva;
                } 

                // Sincroniza a visibilidade do Sininho no cabeçalho
                const badge = document.getElementById('notificacao-badge');
                const containerBadge = badge ? badge.closest('.notificacao-container') : null;
                if (containerBadge) {
                    containerBadge.style.display = isNotifAtiva ? 'flex' : 'none';
                }
                if (!isNotifAtiva && badge) {
                    badge.style.display = 'none';
                }
            }
        }
        
        console.log(`✓ [Core] ${Object.keys(jogadoresGlobal).length} jogadores sincronizados na memória RAM.`);
        sincronizarAprovadoresPushSaaS();
    });
	
	// --- 4.4. OUVINTE DA FILA DE AUTOCADASTROS PENDENTES ---
    database.ref(`${raizBanco}/cadastros_pendentes`).on('value', (snapshot) => {
        cadastrosPendentesGlobal = snapshot.val() || {};
		if (typeof atualizarBadgePendentesSaaS === 'function') atualizarBadgePendentesSaaS();
		if (typeof atualizarFaixaPendentesSaaS === 'function') atualizarFaixaPendentesSaaS();
    });
	
	// --- 4.5. OUVINTE MESTRE DAS TABELAS DE RANKING ---
    console.log("🏆 [Core] Sincronizando tabelas do ranking em tempo real...");
    database.ref(`${raizBanco}/ranking/tabelas`).on('value', (snapshot) => {
        rankingTabelasGlobal = snapshot.val() || {};
        console.log("✓ [Core] Tabelas do ranking atualizadas na memória RAM.");
        
        const telaQuadras = document.getElementById('tela-visao-quadras');
        if (telaQuadras && telaQuadras.classList.contains('ativa')) {
            if (typeof forcarRepinturaPlanilha === 'function') {
                forcarRepinturaPlanilha();
            }
        }
    });
	
	// --- 4.5.1. OUVINTE MESTRE DE SEMEADURA DO RANKING ---
    console.log("🌱 [Core] Sincronizando sementes do ranking em tempo real...");
    database.ref(`${raizBanco}/ranking/semeadura`).on('value', (snapshot) => {
        rankingSemeaduraGlobal = snapshot.val() || {};
        console.log("✓ [Core] Sementes do ranking atualizadas na memória RAM.");
    });
	
	// --- 4.6. OUVINTE MESTRE DE PARTIDAS DO RANKING ---
    database.ref(`${raizBanco}/ranking/partidas`).on('value', (snapshot) => {
        rankingPartidasGlobal = snapshot.val() || {};
        
        const telaQuadras = document.getElementById('tela-visao-quadras');
        if (telaQuadras && telaQuadras.classList.contains('ativa')) {
            if (typeof forcarRepinturaPlanilha === 'function') {
                forcarRepinturaPlanilha();
            }
        }
    });
	
	// --- 4.7. OUVINTE MESTRE DO RANKING GERAL ---
    console.log("🏆 [Core] Sincronizando Ranking Geral em tempo real...");
    database.ref(`${raizBanco}/ranking/ranking_geral`).on('value', (snapshot) => {
        rankingGeralGlobal = snapshot.val() || {};
        console.log("✓ [Core] Ranking Geral atualizado na memória RAM.");
    });
	
	// --- 4.8. OUVINTE MESTRE DOS PONTOS DO RANKING GERAL ---
    console.log("🏆 [Core] Sincronizando Pontos do Ranking Geral em tempo real...");
    database.ref(`${raizBanco}/ranking/pontos_geral`).on('value', (snapshot) => {
        rankingPontosGeralGlobal = snapshot.val() || {};
        console.log("✓ [Core] Pontos do Ranking Geral atualizados na memória RAM.");
        
        // Repinta o Leaderboard se a gaveta estiver aberta
        const sheet = document.getElementById('sheet-leaderboard-ranking');
        if (sheet && sheet.classList.contains('ativa') && typeof renderizarLeaderboardSaaS === 'function') {
            renderizarLeaderboardSaaS();
        }
    });
	
	// --- 4.9. OUVINTE MESTRE DE CHAVES DO MATA-MATA (RANKING) ---
    console.log("🌳 [Core] Sincronizando Chaves do Mata-Mata em tempo real...");
    database.ref(`${raizBanco}/ranking/chaves`).on('value', (snapshot) => {
        rankingChavesGlobal = snapshot.val() || {};
        console.log("✓ [Core] Chaves do Mata-Mata sincronizadas na memória RAM."); 
        
        const telaQuadras = document.getElementById('tela-visao-quadras');
        if (telaQuadras && telaQuadras.classList.contains('ativa')) {
            if (typeof forcarRepinturaPlanilha === 'function') {
                forcarRepinturaPlanilha();
            }
        }
    });
	
	// --- 4.10. OUVINTE MESTRE DE TODAS AS RESERVAS DA ARENA ---
    console.log("📅 [Core] Sincronizando todas as reservas da arena em tempo real...");
    database.ref(`${raizBanco}/reservas`).on('value', (snapshot) => {
        reservasGeralGlobal = snapshot.val() || {};
        console.log("✓ [Core] Reservas globais da arena atualizadas na memória RAM.");

        // 📅 REATIVIDADE EM TEMPO REAL DA AGENDA PESSOAL E DO BADGE
        if (typeof atualizarBadgeAgendaSaaS === 'function') {
            atualizarBadgeAgendaSaaS();
        }

        const gavetaAgenda = document.getElementById('agenda-conteudo');
        if (gavetaAgenda && gavetaAgenda.style.display === 'block' && typeof renderizarAgendaPessoalSaaS === 'function') {
            renderizarAgendaPessoalSaaS();
        }

        // 🏆 REATIVIDADE EM TEMPO REAL DO RANKING (Esteira & Botão do Rodapé)
        const modalRanking = document.getElementById('modal-config-ranking');
        if (modalRanking && modalRanking.style.display === 'flex') {
            if (typeof renderizarGestaoTemporadaSaaS === 'function') {
                renderizarGestaoTemporadaSaaS();
            }
            if (typeof atualizarBotaoRodapeRankingSaaS === 'function') {
                atualizarBotaoRodapeRankingSaaS();
            }
        }
    });
	
	// --- 4.11. OUVINTE MESTRE DOS CONVITES DO RANKING ---
    console.log("✉️ [Core] Sincronizando convites do ranking em tempo real...");
    database.ref(`${raizBanco}/convites_ranking`).on('value', (snapshot) => {
        convitesRankingGlobal = snapshot.exists() ? snapshot.val() : null;
        console.log("✓ [Core] Convites do ranking atualizados na memória RAM.");
        if (typeof renderizarGestaoTemporadaSaaS === "function") {
            renderizarGestaoTemporadaSaaS();
        }
    });
	
	// --- 5. OUVINTE MESTRE DE INFRAESTRUTURA E STATUS DE QUADRAS ---
    console.log("🏟️ [Core] Sincronizando infraestrutura e status das quadras em tempo real...");
    database.ref(`${raizBanco}/config/Quadras`).on('value', (snapshot) => {
        configQuadrasGlobal = snapshot.val() || {};
        console.log("✓ [Core] Configurações e status das quadras atualizados na memória RAM.");
        
        // Se a planilha principal estiver aberta na tela, solicita uma repintura reativa
        const telaQuadras = document.getElementById('tela-visao-quadras');
        if (telaQuadras && telaQuadras.classList.contains('ativa')) {
            if (typeof forcarRepinturaPlanilha === 'function') {
                forcarRepinturaPlanilha();
            }
        }

        // Se o Gerenciador de Quadras estiver aberto na tela, atualiza os cards na hora
        const telaGerenciador = document.getElementById('tela-gerenciador-quadras');
        if (telaGerenciador && telaGerenciador.classList.contains('ativa')) {
            if (typeof forcarRepinturaGerenciadorQuadras === 'function') {
                forcarRepinturaGerenciadorQuadras();
            }
        }
    });	
	
	
	// --- 6. OUVINTE MESTRE DE CONFIGURAÇÕES GERAIS (SaaS) ---
    console.log("⚙️ [Core] Sincronizando regras e configurações gerais em tempo real...");
    database.ref(`${raizBanco}/config`).on('value', (snapshot) => {
        if (snapshot.exists()) {
            configRegrasGlobal = snapshot.val();
			
            if (typeof atualizarCrachasCabecalhoSocioSaaS === 'function') atualizarCrachasCabecalhoSocioSaaS();
            sincronizarAprovadoresPushSaaS();
            
            // 🧠 INTEGRAÇÃO GAVETA 2: Atualiza os Dias de Antecedência na Memória RAM
            DiasParaLimpar = parseInt(configRegrasGlobal.DiasParaLimpar) || 3;
            DiasParaExibir = configRegrasGlobal.DiasParaExibir !== undefined ? parseInt(configRegrasGlobal.DiasParaExibir) : 1; // 🌟 Linha Injetada
            
            // 📜 ETAPA 1: Sincroniza a retenção de logs em dias na memória RAM
            DiasLimpezaLogs = configRegrasGlobal.DiasLimpezaLogs !== undefined ? parseInt(configRegrasGlobal.DiasLimpezaLogs) : 15;
            window.DiasLimpezaLogs = DiasLimpezaLogs; // Registra também na janela global
			
			const diasEspRaw = parseInt(configRegrasGlobal.DiasLimpezaDatasEspeciais, 10);
            diasLimpezaDatasEspeciaisGlobal = [7, 30, 90].includes(diasEspRaw) ? diasEspRaw : 7;
            window.diasLimpezaDatasEspeciaisGlobal = diasLimpezaDatasEspeciaisGlobal;
        }
                  
        console.log("✓ [Core] Regras operacionais atualizadas na memória RAM.");
		
		// 🚨 DISPARO DA COORDENAÇÃO DE MANUTENÇÃO UNIFICADA
        if (typeof avaliarEstadoManutencaoSaaS === "function") {
            avaliarEstadoManutencaoSaaS();
        }
		
		// ====================================================================
        // 💥 GATILHO SILENCIOSO: COORDENAÇÃO DE PRESENÇA ONLINE (ON/OFF)
        // ====================================================================
        let ehAdminLogado = false;
        try {
            const perfisRaw = localStorage.getItem('jogadorLogadoPerfis') || '{}';
            const perfisObj = JSON.parse(perfisRaw);
            ehAdminLogado = perfisObj['Admin'] === true;
        } catch(e) {}

        // A triagem só se aplica a usuários comuns (não gestor e não admin)
        if (!isGestorLogado && !ehAdminLogado) {
            if (configRegrasGlobal.Abrir === false) {
                // 1. Se o sistema fechou, remove a presença em silêncio
                if (typeof removerPresencaOnlineSaaS === 'function') {
                    removerPresencaOnlineSaaS();
                }
            } else {
                // 2. Se o sistema reabriu, recupera o carimbo de presença na mesma hora
                if (typeof sincronizarPresencaOnlineSaaS === 'function') {
                    sincronizarPresencaOnlineSaaS();
                }
            }
        }

        // Dispara a portaria para os arquivos de logística checarem o acesso
        if (typeof verificarPortariaSistema === "function") {
            verificarPortariaSistema();
        }

        // Avisa o regras.js para preencher os inputs do modal
        if (typeof renderizarInputsModalRegras === "function") {
            renderizarInputsModalRegras();
        }

        // 🔄 ATUALIZAÇÃO DA PLANILHA EM TEMPO REAL
        // Se a tela de quadras estiver aberta, refaz o cálculo dos dias bloqueados instantaneamente!
        const telaQuadras = document.getElementById('tela-visao-quadras');
        if (telaQuadras && telaQuadras.classList.contains('ativa')) {
            if (typeof atualizarCabecalhoDias === "function") {
                atualizarCabecalhoDias();
            }
            // Reaplica os sensores (Lockdown do tempo) nos dias que mudaram de status
            if (typeof aplicarValidacoesETempoReal === "function") {
                aplicarValidacoesETempoReal();
            }
        }
		// ====================================================================
        // 🤖 GATILHO INJETADO: Faxina Crônica Automática Multiquadras
        // ====================================================================
        if (typeof executarFaxinaAutomaticaSaaS === 'function') { 
            executarFaxinaAutomaticaSaaS();  
        }
		
		// ====================================================================
        // 📡 GATILHO INJETADO: Radar de Convites Pendentes (Tempo Real)
        // ====================================================================
        if (typeof iniciarRadarDeConvitesSaaS === 'function') {
            iniciarRadarDeConvitesSaaS(); 
        }
		
		// ====================================================================
        // 🏆 GATILHO INJETADO: Radar de Súmulas Pendentes (Tempo Real)
        // ====================================================================
        if (typeof iniciarRadarSumulasPendentesSaaS === 'function') {
            iniciarRadarSumulasPendentesSaaS();
        }
		
		// ====================================================================
        // ⚖️ GATILHO INJETADO: Radar de Contestações para o Árbitro (Tempo Real)
        // ====================================================================
        if (typeof iniciarRadarArbitroContestacoesSaaS === 'function') {
            iniciarRadarArbitroContestacoesSaaS();
        }
		
		// ====================================================================
        // 🔔 GATILHO INJETADO: Ouvinte de Notificações do Jogador (Tempo Real)
        // ====================================================================
        if (typeof iniciarOuvinteNotificacoesJogadorSaaS === 'function') {
            iniciarOuvinteNotificacoesJogadorSaaS();
        }
		
		// 🔔 GATILHO INJETADO: Radar Silencioso do Convite do Ranking (Sininho)
        if (typeof iniciarRadarConviteRankingSilenciosoSaaS === 'function') {
            iniciarRadarConviteRankingSilenciosoSaaS();  
        }
		
		// ====================================================================
        // 🟡 ATUALIZAÇÃO CIRÚRGICA DA LEGENDA (Sem repintar a grade)
        // ====================================================================
		const elLegendaRanking = document.getElementById('legenda-item-ranking');
        if (elLegendaRanking) {
            const isRankingAtivo = (configRegrasGlobal && 
                                    configRegrasGlobal.ranking && 
                                    configRegrasGlobal.ranking.ativo === true);
            elLegendaRanking.style.display = isRankingAtivo ? 'inline-flex' : 'none';
        }
		
        // ====================================================================
        // 🏆 REATIVIDADE DA TEMPORADA DO RANKING (Esteira & Botão do Rodapé)
        // ====================================================================
        if (typeof renderizarGestaoTemporadaSaaS === "function") {
            renderizarGestaoTemporadaSaaS();
        }
        if (typeof atualizarBotaoRodapeRankingSaaS === "function") {
            atualizarBotaoRodapeRankingSaaS();
        }

        // ====================================================================
        // 👥 REATIVIDADE EM TEMPO REAL: Modal de Gerenciamento de Inscritos & PIX
        // ====================================================================
        const modalInscritos = document.getElementById('modal-gerenciar-inscritos');
        if (modalInscritos && modalInscritos.style.display === 'flex' && typeof renderizarListaInscritosPixSaaS === 'function') {
            renderizarListaInscritosPixSaaS();
        }
    });  

    // ====================================================================
	// 👥 --- 7. OUVINTE MESTRE DE PRESENÇA ONLINE (SaaS) ---
	// ====================================================================
	console.log("👥 [Core] Sincronizando sistema de presença online em tempo real...");
	
	// PARTE 1: Radar de Conexão (.info/connected) com Reativação Automática de Presença
	database.ref(".info/connected").on("value", (snap) => {
		if (snap.val() === true) {
			console.log("📡 [SaaS Rede] Conexão ativa ou restabelecida! Atualizando carimbo de presença...");
			sincronizarPresencaOnlineSaaS();
		}
	});

	// PARTE 2: Escuta Ativa e Orquestração de Visibilidade dos Badges (Com Filtro Anti-Fantasma)
	database.ref(`${raizBanco}/usuariosOnline`).on('value', (snapshot) => {
		saasUsuariosOnlineCache = snapshot.val() || {}; 
		
		let totalOnlineSocio = 0;
		const agora = Date.now();
		const TOLERANCIA_GHOST_MS = 5 * 60 * 1000; // 5 minutos sem sinal de vida
		
		// Aplica o Filtro de Isenção e Descarte de Fantasmas
		Object.keys(saasUsuariosOnlineCache).forEach(key => {
			const usr = saasUsuariosOnlineCache[key];
			if (key === "GESTOR" || usr.isGestor === true) {
				return;
			}

			// Filtro Anti-Fantasma: se o sinal de vida for mais antigo que 5 min, desconsidera
			if (usr.lastSeen && (agora - usr.lastSeen > TOLERANCIA_GHOST_MS)) {
				return;
			}

			totalOnlineSocio++;
		});

		// Captura os elementos injetados na interface
		const elContainer = document.getElementById('saas-online-container');
		const elBadge = document.getElementById('saas-online-badge');
		const elContainerDash = document.getElementById('saas-online-container-dash');
		const elBadgeDash = document.getElementById('saas-online-badge-dash');
		const elTxtSubtítulo = document.getElementById('txt-saas-online-contador');

		// Atualiza o valor numérico do crachá do topo (Visão das Quadras)
		if (elBadge) {
			elBadge.textContent = totalOnlineSocio;
			// Regra do Badge: Se for rigorosamente 0, fica oculto. Se for >= 1, exibe verde.
			elBadge.style.display = totalOnlineSocio > 0 ? 'flex' : 'none';
		}

		// Atualiza o valor numérico do crachá do topo (Painel Dashboard)
		if (elBadgeDash) {
			elBadgeDash.textContent = totalOnlineSocio;
			elBadgeDash.style.display = totalOnlineSocio > 0 ? 'flex' : 'none';
		}

		// Atualiza o subtítulo interno da gaveta Matte
		if (elTxtSubtítulo) {
			elTxtSubtítulo.textContent = `${totalOnlineSocio} usuário${totalOnlineSocio !== 1 ? 's' : ''} online agora`;
		}

		// Portaria de Exclusividade: Controla se os ícones mestres devem aparecer nas telas (Restrito ao Gestor/God Mode)
		const temPermissaoDeVisao = isGestorLogado;

		if (elContainer) {
			elContainer.style.display = temPermissaoDeVisao ? 'flex' : 'none';
		}

		if (elContainerDash) {
			elContainerDash.style.display = temPermissaoDeVisao ? 'flex' : 'none';
		}

		// Se a gaveta Matte estiver aberta na tela, avisa para repintar as linhas em tempo real
		if (typeof renderizarListaUsuariosOnlineSaaS === 'function' && document.getElementById('modal-online-SaaS').style.display === 'flex') {
			renderizarListaUsuariosOnlineSaaS();
		}
	});	

}

function atualizarInfoClubeNoBancoSaaS(dadosAtualizacao, clubeId = null) {
    const idAlvo = clubeId || (typeof clubeAtivoId !== 'undefined' && clubeAtivoId) || localStorage.getItem('setpoint_jogador_clube_id') || '';
    if (!idAlvo || idAlvo === 'default' || !dadosAtualizacao || typeof dadosAtualizacao !== 'object') {
        return Promise.resolve();
    }

    if (typeof infoClubeGlobal === 'object' && infoClubeGlobal !== null) {
        Object.keys(dadosAtualizacao).forEach((chave) => {
            if (dadosAtualizacao[chave] === null) {
                delete infoClubeGlobal[chave];
            } else {
                infoClubeGlobal[chave] = dadosAtualizacao[chave];
            }
        });
    }

    return database.ref(`Clubes/${idAlvo}/info_clube`).update(dadosAtualizacao);
}

function atualizarBannerPlanoGestorSaaS() {
    const wrap = document.getElementById('banner-plano-gestor-wrap');
    const card = document.getElementById('banner-plano-gestor');
    const iconBox = document.getElementById('banner-plano-icon');
    const titulo = document.getElementById('banner-plano-titulo');
    const sub = document.getElementById('banner-plano-sub');
    const btn = document.getElementById('btn-banner-plano-acao');

    if (!wrap || !card) return;

    if (!isGestorLogado || !clubeAtivoId) {
        wrap.style.display = 'none';
        return;
    }

    const isNativo = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
    const info = (typeof infoClubeGlobal === 'object' && infoClubeGlobal) ? infoClubeGlobal : {};
    const estadoTrial = typeof obterEstadoTrialB2B === 'function'
        ? obterEstadoTrialB2B(info, clubeAtivoId)
        : { isPlanoPro: (info.plano_b2b || info.plano) === 'pro', trialAtivo: false };

    wrap.style.display = 'block';

    if (estadoTrial.isPlanoPro) {
        const isBetaIsento = (window.faseBetaAtivaSaaS === true) && ((info.status_pagamento === 'isento') || (Number(info.valor_mensal) === 0));
        card.classList.add('is-pro');
        if (iconBox) iconBox.innerHTML = '<i class="material-icons">verified</i>';
        if (titulo) titulo.textContent = isBetaIsento ? 'Plano Arena PRO (Beta)' : 'Plano Arena PRO';
        if (sub) sub.textContent = isBetaIsento ? 'Quadras ilimitadas • Acesso gratuito Beta' : 'Quadras ilimitadas • Assinatura ativa';
        if (btn) btn.textContent = 'Ver Plano';
    } else if (estadoTrial.trialAtivo) {
        card.classList.remove('is-pro');
        if (iconBox) iconBox.innerHTML = '<i class="material-icons">workspace_premium</i>';
        const diasTxt = estadoTrial.diasRestantesTrial === 1 ? '1 dia restante' : `${estadoTrial.diasRestantesTrial} dias restantes`;
        if (titulo) titulo.textContent = 'Plano Starter • Teste PRO Ativo';
        if (sub) sub.textContent = `Múltiplas quadras liberadas • ${diasTxt}`;
        if (btn) btn.textContent = isNativo ? 'Ver Plano' : 'PRO';
    } else {
        card.classList.remove('is-pro');
        if (iconBox) iconBox.innerHTML = '<i class="material-icons">workspace_premium</i>';
        if (titulo) titulo.textContent = 'Plano Starter';
        if (sub) sub.textContent = '1 quadra gratuita • Recursos completos';
        if (btn) btn.textContent = isNativo ? 'Ver Plano' : 'Seja PRO';
    }
}

function abrirModalPlanoGestorSaaS() {
    if (navigator.vibrate) navigator.vibrate(25);

    const modal = document.getElementById('modal-plano-gestor');
    const header = document.getElementById('modal-plano-gestor-header');
    const icon = document.getElementById('modal-plano-gestor-icon');
    const titulo = document.getElementById('modal-plano-gestor-titulo');
    const sub = document.getElementById('modal-plano-gestor-sub');
    const body = document.getElementById('modal-plano-gestor-body');

    if (!modal || !body) return;

    const isNativo = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
    const info = (typeof infoClubeGlobal === 'object' && infoClubeGlobal) ? infoClubeGlobal : {};
    const estadoTrial = typeof obterEstadoTrialB2B === 'function'
        ? obterEstadoTrialB2B(info, clubeAtivoId)
        : { isPlanoPro: (info.plano_b2b || info.plano) === 'pro', trialAtivo: false, emCooldown: false, podeAtivarTrial: true };

    const avisoWebAntiSteeringHTML = `
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; font-size: 12.5px; color: #475569; text-align: center; line-height: 1.45; margin-top: 10px;">
            Para gerenciar o plano da sua arena, acesse:<br><b style="color: #1e293b; font-size: 13px;">setpoint-gestor.github.io/app/site.html</b>
        </div>`;

    if (estadoTrial.isPlanoPro) {
        const isBetaIsento = (window.faseBetaAtivaSaaS === true) && ((info.status_pagamento === 'isento') || (Number(info.valor_mensal) === 0));
        if (header) header.classList.add('is-pro');
        if (icon) icon.textContent = 'verified';
        if (titulo) titulo.textContent = isBetaIsento ? 'Plano Arena PRO (Beta)' : 'Plano Arena PRO';
        if (sub) sub.textContent = isBetaIsento ? `${info.nome || 'Sua Arena'} • Acesso gratuito Beta` : `${info.nome || 'Sua Arena'} • Assinatura ativa`;

        const acaoInferiorPro = isNativo
            ? avisoWebAntiSteeringHTML
            : `<button type="button" class="btn-assinar-pro" style="background: #f1f5f9; color: #334155; box-shadow: none;" onclick="simularRetornoStarterGestorSaaS()">
                   Simular Retorno ao Plano Starter
               </button>`;

        body.innerHTML = `
            <div class="status-plano-box">
                <b>Plano Atual:</b> ${isBetaIsento ? 'Arena PRO (Fase Beta Gratuita)' : 'Arena PRO'}<br>
                <b>Quadras Liberadas:</b> Ilimitadas<br>
                <b>Anúncios no App dos Atletas:</b> ${info.exibir_anuncios === false ? 'Desativados' : 'Ativos'}
            </div>
            <ul class="pro-beneficios">
                <li><i class="material-icons">check_circle</i> Cadastro e gestão de múltiplas quadras</li>
                <li><i class="material-icons">check_circle</i> Todos os módulos liberados (Ranking, IA e Logs)</li>
                <li><i class="material-icons">check_circle</i> Remoção de anúncios para todos os seus sócios</li>
            </ul>
            ${acaoInferiorPro}
        `;
    } else {
        if (header) header.classList.remove('is-pro');
        if (icon) icon.textContent = 'workspace_premium';
        if (titulo) titulo.textContent = 'SetPoint Arena PRO';
        if (sub) sub.textContent = isNativo ? 'Status do plano da sua arena' : 'Expanda sua arena sem limites';

        let blocoTrialHTML = '';
        if (estadoTrial.trialAtivo) {
            const diasTxt = estadoTrial.diasRestantesTrial === 1 ? '1 dia restante' : `${estadoTrial.diasRestantesTrial} dias restantes`;
            blocoTrialHTML = isNativo
                ? `<div style="width: 100%; padding: 11px 14px; border-radius: 12px; border: 1.5px solid #8b5cf6; background: #f5f3ff; color: #6d28d9; font-size: 12.5px; font-weight: 800; text-align: center; box-sizing: border-box;">
                       <i class="material-icons" style="font-size: 16px; vertical-align: middle;">verified</i> Teste PRO Ativo (${diasTxt})
                   </div>`
                : `<button type="button" onclick="simularRetornoStarterGestorSaaS()" style="width: 100%; padding: 11px 14px; border-radius: 12px; border: 1.5px solid #8b5cf6; background: #f5f3ff; color: #6d28d9; font-size: 12.5px; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px;">
                       <i class="material-icons" style="font-size: 18px;">verified</i> Teste PRO Ativo (${diasTxt}) • Encerrar Teste
                   </button>`;
        } else if (estadoTrial.emCooldown) {
            blocoTrialHTML = `
                <button type="button" disabled style="width: 100%; padding: 11px 14px; border-radius: 12px; border: 1px dashed #cbd5e1; background: #f8fafc; color: #94a3b8; font-size: 12px; font-weight: 700; cursor: not-allowed; display: flex; align-items: center; justify-content: center; gap: 6px;">
                    <i class="material-icons" style="font-size: 16px;">schedule</i> Próximo teste grátis disponível em ${estadoTrial.diasRestantesCooldown} dia(s)
                </button>`;
        } else {
            blocoTrialHTML = `
                <button type="button" onclick="if(typeof iniciarDegustacaoArenaPro7DiasSaaS === 'function') iniciarDegustacaoArenaPro7DiasSaaS();" style="width: 100%; padding: 11px 14px; border-radius: 12px; border: 1.5px solid #8b5cf6; background: #f5f3ff; color: #6d28d9; font-size: 13px; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px;">
                    <i class="material-icons" style="font-size: 18px;">play_circle</i> Testar PRO por 7 dias (Ver Vídeo)
                </button>`;
        }

        if (isNativo) {
            const statusAtualTxt = estadoTrial.trialAtivo
                ? `Plano Starter • Teste PRO Ativo (${estadoTrial.diasRestantesTrial === 1 ? '1 dia restante' : `${estadoTrial.diasRestantesTrial} dias restantes`})`
                : 'Plano Starter (1 quadra gratuita)';

            body.innerHTML = `
                <div class="status-plano-box">
                    <b>Plano Atual:</b> ${statusAtualTxt}<br>
                    <b>Anúncios no App dos Atletas:</b> ${info.exibir_anuncios === false ? 'Desativados' : 'Ativos'}
                </div>
                <ul class="pro-beneficios">
                    <li><i class="material-icons">check_circle</i> Cadastro e gestão de múltiplas quadras</li>
                    <li><i class="material-icons">check_circle</i> Todos os módulos liberados (Ranking, IA e Logs)</li>
                    <li><i class="material-icons">check_circle</i> Remoção de anúncios para todos os seus sócios</li>
                </ul>
                ${blocoTrialHTML}
                ${avisoWebAntiSteeringHTML}
            `;
        } else {
            body.innerHTML = `
                <ul class="pro-beneficios">
                    <li><i class="material-icons">check_circle</i> Libere múltiplas quadras na sua arena</li>
                    <li><i class="material-icons">check_circle</i> Remove anúncios de todos os atletas</li>
                    <li><i class="material-icons">check_circle</i> Suporte prioritário para a gestão do clube</li>
                </ul>
                <div class="pro-preco-box">
                    <div class="pro-preco-valor">R$ 89,90 <span class="pro-preco-periodo">/ mês</span></div>
                    <div class="pro-preco-periodo">Cancele quando quiser • Sem fidelidade</div>
                </div>
                <button type="button" id="btn-assinar-arena-pro-gestor" class="btn-assinar-pro" onclick="simularAssinaturaArenaProGestorSaaS()">
                    Assinar Arena PRO
                </button>
                ${blocoTrialHTML}
            `;
        }
    }

    modal.style.display = 'flex';
}

function simularAssinaturaArenaProGestorSaaS() {
    if (navigator.vibrate) navigator.vibrate(30);

    const btn = document.getElementById('btn-assinar-arena-pro-gestor');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Ativando Arena PRO...';
    }

    const dadosUpgrade = {
        plano_b2b: 'pro',
        limite_quadras: 999,
        valor_mensal: 89.90,
        status_pagamento: 'pago',
        exibir_anuncios: false
    };

    atualizarInfoClubeNoBancoSaaS(dadosUpgrade)
        .then(() => {
            if (typeof fecharModalConfig === 'function') {
                fecharModalConfig('modal-plano-gestor');
            }
            atualizarBannerPlanoGestorSaaS();
            showToast('Bem-vindo ao SetPoint Arena PRO! Quadras ilimitadas liberadas.', 'success', 4000);
        })
        .catch((err) => {
            console.error('Erro ao simular upgrade Arena PRO:', err);
            showToast('Erro ao ativar plano PRO.', 'error');
        })
        .finally(() => {
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Assinar Arena PRO';
            }
        });
}

function simularRetornoStarterGestorSaaS() {
    if (typeof fecharModalConfig === 'function') {
        fecharModalConfig('modal-plano-gestor');
    }

    showPrompt(
        'Plano SetPoint Arena PRO',
        'Deseja encerrar o plano/teste ativo e voltar ao Plano Starter (1 quadra gratuita)?',
        () => {
            const idClube = clubeAtivoId || 'default';
            localStorage.removeItem(`setpoint_b2b_trial_quadras_${idClube}`);

            const dadosStarter = {
                plano_b2b: 'starter',
                limite_quadras: 1,
                valor_mensal: 0,
                status_pagamento: 'isento', 
                exibir_anuncios: true,
                trial_b2b_ate: null,
                trial_b2b_cooldown_ate: null
            };

            atualizarInfoClubeNoBancoSaaS(dadosStarter)
                .then(() => {
                    atualizarBannerPlanoGestorSaaS();
                    showToast('Plano Starter restaurado para testes.', 'info');
                })
                .catch((err) => {
                    console.error('Erro ao restaurar Plano Starter:', err);
                    showToast('Erro ao atualizar plano no banco.', 'error');
                });
        }
    );
}

// ==========================================
// 7. PROVEDOR GITHUB API (SaaS AUDITORIA EXTERNA)
// ==========================================

/**
 * Garante a codificação perfeita de caracteres especiais (acentos, cedilhas, etc.)
 * para o padrão Base64 exigido de forma estrita pela API do GitHub.
 */
function b64EncodeUnicodeSaaS(str) {
    return btoa(encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, function(match, p1) {
        return String.fromCharCode('0x' + p1);
    }));
}


/**
 * Motor de Auditoria Externa: Consome o Worker seguro da Cloudflare (/logs) para ler, anexar e salvar
 * relatórios textuais no GitHub sem expor o token no cliente. Se falhar, usa a Dead Letter Queue (Firebase).
 */
async function enviarFilaLogsAoGitHubSaaS(arrayNovosLogs) {
    if (!arrayNovosLogs || arrayNovosLogs.length === 0) return;

    if (!clubeAtivoId) {
        console.warn("⚠️ [GitHub Worker] Abortado: clubeAtivoId não identificado. Salvando na fila local.");
        const refPendentes = database.ref(`${raizBanco}/logs_pendentes`);
        arrayNovosLogs.forEach(log => refPendentes.push(log));
        return;
    }

    const urlWorkerLogs = "https://setpoint-api.ronaldo-taborda.workers.dev/logs";

    let existenteSha = null;
    let arrayLogsCompleto = [];

    try {
        const respostaGet = await fetch(urlWorkerLogs, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-SetPoint-App": "setpoint-gestor-v2"
            },
            body: JSON.stringify({
                clubeId: clubeAtivoId,
                method: "GET"
            })
        });

        if (respostaGet.ok) {
            const dadosArquivo = await respostaGet.json();
            existenteSha = dadosArquivo.sha;
            const conteudoDecodificado = decodeURIComponent(escape(atob(dadosArquivo.content)));
            arrayLogsCompleto = JSON.parse(conteudoDecodificado || "[]");
        } else if (respostaGet.status === 404) {
            console.log(`📝 [GitHub Worker] Criando arquivo inédito para o clube: ${clubeAtivoId}`);
            arrayLogsCompleto = [];
        } else {
            throw new Error(`Falha de comunicação. Status: ${respostaGet.status}`);
        }

        arrayLogsCompleto.push(...arrayNovosLogs);

        const payloadString = JSON.stringify(arrayLogsCompleto, null, 2);
        const payloadBase64 = b64EncodeUnicodeSaaS(payloadString);

        const respostaPut = await fetch(urlWorkerLogs, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-SetPoint-App": "setpoint-gestor-v2"
            },
            body: JSON.stringify({
                clubeId: clubeAtivoId,
                method: "PUT",
                body: {
                    message: `🤖 [SetPoint SaaS] Auditoria: ${arrayNovosLogs.length} registro(s) arquivado(s).`,
                    content: payloadBase64,
                    sha: existenteSha
                }
            })
        });

        if (respostaPut.ok) {
            console.log(`✅ [GitHub Worker] Sucesso! ${arrayNovosLogs.length} recibo(s) commitado(s).`);
        } else {
            throw new Error(`Erro PUT: ${respostaPut.status}`);
        }

    } catch (erro) {
        console.error("❌ [GitHub Worker] Falha crítica (Timeout/Net). Acionando Dead Letter Queue...", erro);

        // 🛡️ DEAD LETTER QUEUE: O para-quedas! A internet caiu? Guarda no Firebase.
        const refPendentes = database.ref(`${raizBanco}/logs_pendentes`);
        arrayNovosLogs.forEach(log => {
            refPendentes.push(log);
        });
    }
}

// ==========================================
// 8. LOGÍSTICA DE PRESENÇA ONLINE E LOG DE ACESSOS (SaaS)
// ==========================================
let intervaloHeartbeatSaaS = null;
let refSessaoAcessoAtivaSaaS = null;

function obterDataLocalYMDSaaS(timestamp = Date.now()) {
    const d = new Date(timestamp);
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
}

function detectarPlataformaAcessoSaaS() {
    const isNative = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    const isAndroid = /Android/i.test(navigator.userAgent);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    if (isNative) return isIos ? 'iOS App' : 'Android App';
    if (isIos) return isStandalone ? 'iPhone PWA' : 'iPhone Web';
    if (isAndroid) return isStandalone ? 'Android PWA' : 'Android Web';
    return 'Web PC';
}

function obterChaveStorageSessaoAcessoSaaS(idJogador) {
    const clube = clubeAtivoId || localStorage.getItem('setpoint_jogador_clube_id') || 'default';
    return `setpoint_sessao_acesso_${clube}_${idJogador}`;
}

function executarAutoFaxinaLogsAcessoSaaS() {
    if (!raizBanco || !clubeAtivoId || !isGestorLogado) return;

    const hojeStr = obterDataLocalYMDSaaS();
    const chaveControle = `setpoint_faxina_logs_acesso_${clubeAtivoId}`;
    if (localStorage.getItem(chaveControle) === hojeStr) return;

    localStorage.setItem(chaveControle, hojeStr);

    const diasRetencao = (typeof DiasLimpezaLogs !== 'undefined' && parseInt(DiasLimpezaLogs, 10) > 0)
        ? parseInt(DiasLimpezaLogs, 10)
        : 15;

    const limiteMs = Date.now() - (diasRetencao * 24 * 60 * 60 * 1000);
    const dataLimiteStr = obterDataLocalYMDSaaS(limiteMs);

    database.ref(`${raizBanco}/logs_acesso`).once('value').then((snap) => {
        if (!snap.exists()) return;
        const updates = {};
        let qtdRemovida = 0;

        snap.forEach((child) => {
            const dataKey = child.key;
            if (dataKey && dataKey < dataLimiteStr) {
                updates[dataKey] = null;
                qtdRemovida++;
            }
        });

        if (qtdRemovida > 0) {
            database.ref(`${raizBanco}/logs_acesso`).update(updates).catch(() => {});
        }
    }).catch(() => {});
}

function registrarOuRetomarSessaoAcessoAtletaSaaS(idJogador, nomeJogador) {
    if (!raizBanco || !idJogador || !nomeJogador) return;

    // 🚫 Regra estrita: registra exclusivamente sócios/atletas (nunca Gestor nem God Mode)
    const isGodMode = !!localStorage.getItem('god_mode_clube');
    if (isGestorLogado || isGodMode) return;

    const agora = Date.now();
    const hojeStr = obterDataLocalYMDSaaS(agora);
    const storageKey = obterChaveStorageSessaoAcessoSaaS(idJogador);
    const TOLERANCIA_SESSAO_MS = 5 * 60 * 1000;

    let sessaoSalva = null;
    try {
        const raw = localStorage.getItem(storageKey);
        if (raw) sessaoSalva = JSON.parse(raw);
    } catch (e) {}

    const dentroDaTolerancia = sessaoSalva &&
        sessaoSalva.sessaoId &&
        sessaoSalva.dataDia === hojeStr &&
        (agora - (sessaoSalva.ultimaAtividadeTs || sessaoSalva.entradaTs || 0)) <= TOLERANCIA_SESSAO_MS;

    if (dentroDaTolerancia) {
        const refSessao = database.ref(`${raizBanco}/logs_acesso/${sessaoSalva.dataDia}/${sessaoSalva.sessaoId}`);
        refSessaoAcessoAtivaSaaS = refSessao;

        sessaoSalva.ultimaAtividadeTs = agora;
        localStorage.setItem(storageKey, JSON.stringify(sessaoSalva));

        refSessao.update({
            status: 'online',
            ultimaAtividade: agora,
            saida: null,
            motivoSaida: null
        }).catch(() => {});

        refSessao.onDisconnect().update({
            status: 'offline',
            saida: firebase.database.ServerValue.TIMESTAMP,
            motivoSaida: 'App fechado / Desconexão'
        });
        return;
    }

    // Nova sessão de acesso
    const novaSessaoRef = database.ref(`${raizBanco}/logs_acesso/${hojeStr}`).push();
    const novaSessaoId = novaSessaoRef.key;
    refSessaoAcessoAtivaSaaS = novaSessaoRef;

    const dadosAtleta = (typeof jogadoresGlobal !== 'undefined' && jogadoresGlobal && jogadoresGlobal[idJogador])
        ? jogadoresGlobal[idJogador]
        : {};

    let perfisAtleta = dadosAtleta.perfis || {};
    if (!dadosAtleta.perfis) {
        try {
            perfisAtleta = JSON.parse(localStorage.getItem('jogadorLogadoPerfis') || '{}');
        } catch (e) {}
    }

    const payloadSessao = {
        usuarioId: idJogador,
        usuario: nomeJogador,
        vinculo: dadosAtleta.socio || localStorage.getItem('jogadorLogadoSocio') || 'titular',
        perfis: perfisAtleta,
        plataforma: detectarPlataformaAcessoSaaS(),
        entrada: agora,
        ultimaAtividade: agora,
        saida: null,
        status: 'online',
        motivoSaida: null
    };

    localStorage.setItem(storageKey, JSON.stringify({
        sessaoId: novaSessaoId,
        dataDia: hojeStr,
        entradaTs: agora,
        ultimaAtividadeTs: agora
    }));

    novaSessaoRef.set(payloadSessao).catch(() => {});
    novaSessaoRef.onDisconnect().update({
        status: 'offline',
        saida: firebase.database.ServerValue.TIMESTAMP,
        motivoSaida: 'App fechado / Desconexão'
    });
}

function encerrarSessaoAcessoAtletaSaaS(motivo = 'Inatividade', forcarNovaNaProxima = false) {
    const idJogador = localStorage.getItem('jogadorLogadoId');
    if (!idJogador || !raizBanco) return;

    const storageKey = obterChaveStorageSessaoAcessoSaaS(idJogador);
    let sessaoSalva = null;
    try {
        const raw = localStorage.getItem(storageKey);
        if (raw) sessaoSalva = JSON.parse(raw);
    } catch (e) {}

    if (sessaoSalva && sessaoSalva.sessaoId && sessaoSalva.dataDia) {
        const refSessao = database.ref(`${raizBanco}/logs_acesso/${sessaoSalva.dataDia}/${sessaoSalva.sessaoId}`);
        const horarioSaida = forcarNovaNaProxima
            ? Date.now()
            : (sessaoSalva.ultimaAtividadeTs || Date.now());

        refSessao.onDisconnect().cancel().catch(() => {});
        refSessao.update({
            status: 'offline',
            saida: horarioSaida,
            motivoSaida: motivo
        }).catch(() => {});
    }

    if (forcarNovaNaProxima) {
        localStorage.removeItem(storageKey);
    }
    refSessaoAcessoAtivaSaaS = null;
}

function sincronizarPresencaOnlineSaaS() {
    if (!raizBanco) return; 

    // 🛑 TRAVA MESTRE: Se a arena estiver desativada pelo Console (e não for God Mode), impede qualquer registro de presença
    const isGodMode = !!localStorage.getItem('god_mode_clube');
    if (isLicencaAtivaGlobal === false && !isGodMode) {
        removerPresencaOnlineSaaS();
        return;
    }

    const agora = Date.now();

    if (isGestorLogado) {
        const refPresencaGestor = database.ref(`${raizBanco}/usuariosOnline/GESTOR`);
        refPresencaGestor.set({ usuario: "Gestor Mestre", isGestor: true, lastSeen: agora });
        refPresencaGestor.onDisconnect().remove();
    } else {
        const idJogadorLogado = localStorage.getItem('jogadorLogadoId');
        const nomeJogadorLogado = localStorage.getItem('jogadorLogadoNome');
        
        if (idJogadorLogado && nomeJogadorLogado) {
            const tokenAparelhoAtivo = localStorage.getItem('setpoint_aparelho_fcm_token') || "";
            const refPresencaAtleta = database.ref(`${raizBanco}/usuariosOnline/${idJogadorLogado}`);
            refPresencaAtleta.set({ 
                usuario: nomeJogadorLogado, 
                id: idJogadorLogado, 
                lastSeen: agora,
                activePushToken: tokenAparelhoAtivo
            });
            refPresencaAtleta.onDisconnect().remove();

            // 📝 Registra ou retoma a sessão auditável exclusiva do sócio
            registrarOuRetomarSessaoAcessoAtletaSaaS(idJogadorLogado, nomeJogadorLogado);
            executarAutoFaxinaLogsAcessoSaaS();
        }
    }

    // ⏱️ HEARTBEAT: Atualiza o sinal de vida a cada 2 minutos
    if (intervaloHeartbeatSaaS) clearInterval(intervaloHeartbeatSaaS);
    intervaloHeartbeatSaaS = setInterval(() => {
        if (!usuarioEstaOciosoSaaS && raizBanco) {
            const agoraLoop = Date.now();
            if (isGestorLogado) {
                database.ref(`${raizBanco}/usuariosOnline/GESTOR/lastSeen`).set(agoraLoop);
            } else {
                const idLogado = localStorage.getItem('jogadorLogadoId');
                if (idLogado) {
                    database.ref(`${raizBanco}/usuariosOnline/${idLogado}/lastSeen`).set(agoraLoop);

                    const storageKey = obterChaveStorageSessaoAcessoSaaS(idLogado);
                    try {
                        const raw = localStorage.getItem(storageKey);
                        if (raw) {
                            const sessaoObj = JSON.parse(raw);
                            sessaoObj.ultimaAtividadeTs = agoraLoop;
                            localStorage.setItem(storageKey, JSON.stringify(sessaoObj));
                            if (sessaoObj.dataDia && sessaoObj.sessaoId) {
                                database.ref(`${raizBanco}/logs_acesso/${sessaoObj.dataDia}/${sessaoObj.sessaoId}/ultimaAtividade`).set(agoraLoop);
                            }
                        }
                    } catch (e) {}
                }
            }
        }
    }, 2 * 60 * 1000);

    // 🦾 GATILHO INJETADO: Ativa o monitor de ausência/ociosidade
    if (typeof iniciarMonitorOciosidadeSaaS === 'function') {
        iniciarMonitorOciosidadeSaaS();
    }
}

// ====================================================================
// 💤 MOTOR DE OCIO-MONITORAMENTO DE SESSÃO ATIVA (SAAS ANTI-FANTASMA)
// ====================================================================
let temporizadorOciosidadeSaaS = null;
let usuarioEstaOciosoSaaS = false;
const TEMPO_OCIOSIDADE_MS = 5 * 60 * 1000; // ⏱️ Calibrado para 5 minutos de tolerância

/**
 * Remove a presença do banco imediatamente quando o usuário se ausenta
 */
function removerPresencaOnlineSaaS(encerrarLogAcesso = true, motivoSaida = 'Inatividade', forcarNovaSessao = false) {
    if (intervaloHeartbeatSaaS) {
        clearInterval(intervaloHeartbeatSaaS);
        intervaloHeartbeatSaaS = null;
    }
    if (!raizBanco) return;
    if (isGestorLogado) {
        database.ref(`${raizBanco}/usuariosOnline/GESTOR`).remove();
    } else {
        const idJogadorLogado = localStorage.getItem('jogadorLogadoId');
        if (idJogadorLogado) {
            database.ref(`${raizBanco}/usuariosOnline/${idJogadorLogado}`).remove();
            if (encerrarLogAcesso) {
                encerrarSessaoAcessoAtletaSaaS(motivoSaida, forcarNovaSessao);
            }
        }
    }
    console.log("💤 [Ociosidade] Usuário inativo por muito tempo. Presença recolhida.");
}


/**
 * Monitora interações físicas e visibilidade da aba/app (Universal Cross-Browser)
 */
function iniciarMonitorOciosidadeSaaS() {
    if (window.monitorOciosidadeAtivo) return;
    window.monitorOciosidadeAtivo = true;

    const resetarCronometro = () => {
        if (usuarioEstaOciosoSaaS) {
            usuarioEstaOciosoSaaS = false;
            sincronizarPresencaOnlineSaaS(); 
            
            // 🧹 1. O FAXINEIRO AGE PRIMEIRO: Limpa o banco de dados em silêncio
            if (typeof executarFaxinaAutomaticaSaaS === 'function') {
                executarFaxinaAutomaticaSaaS();
            }

            // 📡 2. O RADAR VAI DEPOIS: Com um pequeno atraso de meio segundo para 
            // garantir que o Faxineiro terminou de varrer o banco antes do Radar ler.
            if (typeof iniciarRadarDeConvitesSaaS === 'function') {
                setTimeout(() => {
                    iniciarRadarDeConvitesSaaS(true);
                }, 500); 
            }
        }

        clearTimeout(temporizadorOciosidadeSaaS);
        temporizadorOciosidadeSaaS = setTimeout(() => {
            usuarioEstaOciosoSaaS = true;
            removerPresencaOnlineSaaS(true, 'Inatividade', true);
        }, TEMPO_OCIOSIDADE_MS);
    };

    window.addEventListener('mousemove', resetarCronometro);
    window.addEventListener('keydown', resetarCronometro);
    window.addEventListener('click', resetarCronometro);
    window.addEventListener('touchstart', resetarCronometro);
    window.addEventListener('focus', resetarCronometro);

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            usuarioEstaOciosoSaaS = true;
            removerPresencaOnlineSaaS(false);
        } else {
            resetarCronometro();
        }
    });

    resetarCronometro(); 
} 

// ==========================================
// VARIÁVEL DE SESSÃO: ITENS ADIADOS PELO USUÁRIO
// ==========================================
let ouvinteConexaoConvitesAtivoSaaS = false;
let servidorFirebaseConectadoSaaS = true;
let timestampConexaoServidorSaaS = Date.now();
let ultimoSnapshotReservasConvitesSaaS = null;

function obterChaveStorageConvitesAdiadosSaaS() {
    const clube = clubeAtivoId || localStorage.getItem('setpoint_jogador_clube_id') || 'default';
    const idJog = localStorage.getItem('jogadorLogadoId') || 'anon';
    return `setpoint_convites_adiados_${clube}_${idJog}`;
}

function sincronizarConvitesAdiadosStorageSaaS(listaParaSalvar = null) {
    const chave = obterChaveStorageConvitesAdiadosSaaS();
    if (Array.isArray(listaParaSalvar)) {
        try {
            localStorage.setItem(chave, JSON.stringify(listaParaSalvar));
        } catch (e) {}
        return listaParaSalvar;
    }
    try {
        const raw = localStorage.getItem(chave);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function criarListaIgnoradosPersistenteSaaS(listaInicial = []) {
    const arr = Array.isArray(listaInicial) ? [...listaInicial] : [];
    return new Proxy(arr, {
        get(target, prop, receiver) {
            if (prop === 'push') {
                return function (...items) {
                    const res = Array.prototype.push.apply(target, items);
                    sincronizarConvitesAdiadosStorageSaaS(target);
                    return res;
                };
            }
            return Reflect.get(target, prop, receiver);
        }
    });
}

window.ignoradosSessaoSaaS = criarListaIgnoradosPersistenteSaaS(sincronizarConvitesAdiadosStorageSaaS());

function desligarTodosRadaresSaaS() {
    const idLogado = localStorage.getItem('jogadorLogadoId');
    if (typeof raizBanco !== 'undefined' && raizBanco) {
        if (listenerConvitesCallback) database.ref(`${raizBanco}/reservas`).off('value', listenerConvitesCallback);
        if (listenerSumulasCallback) database.ref(`${raizBanco}/reservas`).off('value', listenerSumulasCallback);
        if (listenerArbitroCallback) database.ref(`${raizBanco}/reservas`).off('value', listenerArbitroCallback);
        if (listenerNotificacoesCallback && idLogado) database.ref(`${raizBanco}/jogadores/${idLogado}/notificacoes`).off('value', listenerNotificacoesCallback);
        if (listenerRankingCallback) database.ref(`${raizBanco}/convites_ranking`).off('value', listenerRankingCallback);
    }

    if (Array.isArray(window.listenersMestresSaaS)) {
        window.listenersMestresSaaS.forEach(item => {
            if (item && item.ref && item.cb) item.ref.off('value', item.cb);
        });
        window.listenersMestresSaaS = [];
    }

    if (typeof ouvinteQuadraAtual !== 'undefined' && ouvinteQuadraAtual) {
        ouvinteQuadraAtual.off();
        ouvinteQuadraAtual = null;
    }

    if (typeof desligarListenersCadastroSaaS === 'function') {
        desligarListenersCadastroSaaS();
    }

    if (timerConfirmacaoConvitesSaaS) {
        clearTimeout(timerConfirmacaoConvitesSaaS);
        timerConfirmacaoConvitesSaaS = null;
    }
    if (intervaloHeartbeatSaaS) {
        clearInterval(intervaloHeartbeatSaaS);
        intervaloHeartbeatSaaS = null;
    }
    if (temporizadorOciosidadeSaaS) {
        clearTimeout(temporizadorOciosidadeSaaS);
        temporizadorOciosidadeSaaS = null;
    }
    if (window.intervaloAnunciosClubeSaaS) {
        clearInterval(window.intervaloAnunciosClubeSaaS);
        window.intervaloAnunciosClubeSaaS = null;
    }
    if (window.intervaloRadarBaixasSaaS) {
        clearInterval(window.intervaloRadarBaixasSaaS);
        window.intervaloRadarBaixasSaaS = null;
    }
    if (typeof refAnunciosClubeSaaS !== 'undefined' && refAnunciosClubeSaaS && cbAnunciosClubeSaaS) {
        refAnunciosClubeSaaS.off('value', cbAnunciosClubeSaaS);
        refAnunciosClubeSaaS = null;
        cbAnunciosClubeSaaS = null;
    }
    if (typeof refRadarBaixasSaaS !== 'undefined' && refRadarBaixasSaaS && cbRadarBaixasSaaS) {
        refRadarBaixasSaaS.off('value', cbRadarBaixasSaaS);
        refRadarBaixasSaaS = null;
        cbRadarBaixasSaaS = null;
    }

    radarConvitesAtivoId = null;
    radarSumulasAtivoId = null;
    radarRankingAtivoId = null;
    listenerConvitesCallback = null;
    listenerSumulasCallback = null;
    listenerArbitroCallback = null;
    listenerNotificacoesCallback = null;
    listenerRankingCallback = null;
    qtdNotificacoesAnterior = null;
    window.ouvinteMestreSaaSAtivo = false;
    window.ouvinteAnunciosClubeAtivo = false;
    window.radarBaixasAtivo = false;
    window.temConviteRankingPendenteSocio = false;
    window.ignoradosSessaoSaaS = criarListaIgnoradosPersistenteSaaS([]); 
}

// ==========================================
// 9. RADAR DE CONVITES PENDENTES (SAAS)
// ==========================================
let radarConvitesAtivoId = null;
let listenerConvitesCallback = null;
let timerConfirmacaoConvitesSaaS = null;

function avaliarConvitesPendentesSnapshotSaaS(todasAsReservas) {
    if (timerConfirmacaoConvitesSaaS) {
        clearTimeout(timerConfirmacaoConvitesSaaS);
        timerConfirmacaoConvitesSaaS = null;
    }

    const nomeAtual = localStorage.getItem('jogadorLogadoNome');
    const idAtual = localStorage.getItem('jogadorLogadoId');
    if (!nomeAtual || !idAtual || isGestorLogado) return;

    // Restaura adiados salvos no dispositivo caso a página tenha recarregado após bloqueio de tela
    const adiadosSalvos = sincronizarConvitesAdiadosStorageSaaS();
    adiadosSalvos.forEach(k => {
        if (!window.ignoradosSessaoSaaS.includes(k)) {
            Array.prototype.push.call(window.ignoradosSessaoSaaS, k);
        }
    });

    const norm = (txt) => (txt || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9 ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
    const normNomeLogado = norm(nomeAtual);
    const meusConvites = [];
    const chavesAtivasPendentes = new Set();
    const agora = Date.now();

    Object.keys(todasAsReservas || {}).forEach(quadraKey => {
        const slots = todasAsReservas[quadraKey];
        if (!slots) return;

        Object.keys(slots).forEach(slotKey => {
            const r = slots[slotKey];
            const chaveUnica = `${quadraKey}_${slotKey}`;

            if (!r || r.status !== 'pendente' || !r.expiraEm) return;
            if (r.borda === undefined && r.duracao === 2) return;
            if (r.expiraEm < agora) return;

            const confs = r.confirmacoes || {};
            let souEuPendente = false;

            const listCompleto = (r.jogadores_completo || "").split(',').map(s => norm(s));
            const listApelidos = (r.jogadores || "").split(',').map(s => norm(s));

            let idxMatch = listCompleto.findIndex(n => n === normNomeLogado);
            if (idxMatch === -1) idxMatch = listApelidos.findIndex(a => a === normNomeLogado);

            if (idxMatch !== -1) {
                const nomeOriginalNoBanco = (r.jogadores || "").split(',')[idxMatch].trim();
                if (confs[nomeOriginalNoBanco] === false) {
                    souEuPendente = true;
                } else {
                    const chavesConfs = Object.keys(confs);
                    const chaveCorrespondente = chavesConfs.find(k => norm(k) === norm(nomeOriginalNoBanco));
                    if (chaveCorrespondente && confs[chaveCorrespondente] === false) souEuPendente = true;
                }
            }

            if (souEuPendente) {
                chavesAtivasPendentes.add(chaveUnica);
                if (!window.ignoradosSessaoSaaS.includes(chaveUnica)) {
                    meusConvites.push({ quadra: quadraKey, slotKey: slotKey, dados: r });
                }
            }
        });
    });

    // 🧹 Limpa do localStorage reservas que já foram excluídas, expiradas ou confirmadas
    if (servidorFirebaseConectadoSaaS) {
        const adiadosLimpados = window.ignoradosSessaoSaaS.filter(k => chavesAtivasPendentes.has(k));
        if (adiadosLimpados.length !== window.ignoradosSessaoSaaS.length) {
            window.ignoradosSessaoSaaS = criarListaIgnoradosPersistenteSaaS(adiadosLimpados);
            sincronizarConvitesAdiadosStorageSaaS(adiadosLimpados);
        }
    }

    const modal = document.getElementById('modal-convites-entrada');
    const modalJaVisivel = modal && modal.style.display === 'flex';

    if (meusConvites.length > 0) {
        if (modalJaVisivel) {
            if (typeof renderizarGavetaConvitesSaaS === 'function') renderizarGavetaConvitesSaaS(meusConvites);
            return;
        }

        // 🛡️ Bloqueia abertura enquanto o Firebase está lendo apenas o cache offline anterior ao bloqueio de tela
        if (!servidorFirebaseConectadoSaaS) return;

        const tempoDesdeConexao = Date.now() - timestampConexaoServidorSaaS;
        const atrasoSyncServidor = tempoDesdeConexao < 500 ? (500 - tempoDesdeConexao) : 0;

        timerConfirmacaoConvitesSaaS = setTimeout(() => {
            timerConfirmacaoConvitesSaaS = null;
            if (!servidorFirebaseConectadoSaaS) return;

            const telaQuadras = document.getElementById('tela-visao-quadras');
            if (!telaQuadras || !telaQuadras.classList.contains('ativa')) {
                timerConfirmacaoConvitesSaaS = setTimeout(() => {
                    timerConfirmacaoConvitesSaaS = null;
                    if (ultimoSnapshotReservasConvitesSaaS !== null) {
                        avaliarConvitesPendentesSnapshotSaaS(ultimoSnapshotReservasConvitesSaaS);
                    }
                }, 300);
                return;
            }

            const agoraCheck = Date.now();
            const convitesConfirmados = meusConvites.filter(c =>
                c.dados &&
                c.dados.expiraEm > agoraCheck &&
                !window.ignoradosSessaoSaaS.includes(`${c.quadra}_${c.slotKey}`)
            );

            if (convitesConfirmados.length > 0 && typeof renderizarGavetaConvitesSaaS === 'function') {
                renderizarGavetaConvitesSaaS(convitesConfirmados);
            }
        }, atrasoSyncServidor);
    } else {
        if (modal && modal.style.display !== 'none' && typeof fecharModalConvitesEntradaSaaS === 'function') {
            fecharModalConvitesEntradaSaaS();
        }
    }
}

function iniciarRadarDeConvitesSaaS(forcar = false) {
    if (configRegrasGlobal && configRegrasGlobal.ReservasPorConfirmacao === false) return;

    const nomeLogado = localStorage.getItem('jogadorLogadoNome');
    const idLogado = localStorage.getItem('jogadorLogadoId');

    if (!nomeLogado || !idLogado || isGestorLogado) return;
    if (!forcar && radarConvitesAtivoId === idLogado) return;

    if (!ouvinteConexaoConvitesAtivoSaaS) {
        ouvinteConexaoConvitesAtivoSaaS = true;
        database.ref('.info/connected').on('value', (snapConn) => {
            const conectado = snapConn.val() === true;
            servidorFirebaseConectadoSaaS = conectado;
            if (conectado) {
                timestampConexaoServidorSaaS = Date.now();
                if (ultimoSnapshotReservasConvitesSaaS !== null) {
                    avaliarConvitesPendentesSnapshotSaaS(ultimoSnapshotReservasConvitesSaaS);
                }
            } else if (timerConfirmacaoConvitesSaaS) {
                clearTimeout(timerConfirmacaoConvitesSaaS);
                timerConfirmacaoConvitesSaaS = null;
            }
        });
    }

    if (radarConvitesAtivoId !== null && listenerConvitesCallback) {
        database.ref(`${raizBanco}/reservas`).off('value', listenerConvitesCallback);
    }
    if (timerConfirmacaoConvitesSaaS) {
        clearTimeout(timerConfirmacaoConvitesSaaS); 
        timerConfirmacaoConvitesSaaS = null;
    }

    radarConvitesAtivoId = idLogado;

    listenerConvitesCallback = snap => {
        ultimoSnapshotReservasConvitesSaaS = snap.val() || {};
        avaliarConvitesPendentesSnapshotSaaS(ultimoSnapshotReservasConvitesSaaS);
    };

    database.ref(`${raizBanco}/reservas`).on('value', listenerConvitesCallback); 
}


// ====================================================================
// 10. OUVINTE GLOBAL: SINCRONIZA A VERSÃO DA WEB/IOS COM O FIREBASE (100% ONLINE)
// ====================================================================
database.ref('Clubes/SaaS_Config/versao_web').on('value', (snapshot) => {
    if (snapshot.exists()) {
        versaoWebGlobal = snapshot.val();
        console.log("📱 [SaaS Version] Versão Web/iOS sincronizada: v" + versaoWebGlobal);

        // 🔄 Atualiza reativamente o crachá de versão no Painel do Gestor (Web/iOS)
        const elVersaoGestor = document.getElementById('txt-versao-gestor');
        const temBridgeNativa = !!(window.AndroidBridge && typeof window.AndroidBridge.getAppVersion === 'function');
        if (elVersaoGestor && !temBridgeNativa) {
            elVersaoGestor.textContent = "v" + versaoWebGlobal;
        }

        // 🚀 DISPARO EM TEMPO REAL: Se houver mudança no banco, avalia a versão na hora sem precisar trocar de aba
        if (typeof verificarAtualizacaoDisponivelSaaS === 'function') {
            verificarAtualizacaoDisponivelSaaS(); 
        }
    }
});

// ====================================================================
// 10.1. OUVINTE GLOBAL: INTERRUPTOR REMOTO DA FASE BETA (SaaS_Config)
// ====================================================================
window.faseBetaAtivaSaaS = true;

function aplicarEstadoFaseBetaUISaaS() {
    const ativo = window.faseBetaAtivaSaaS === true;
    document.querySelectorAll('.pilula-beta-saas').forEach((el) => {
        el.style.display = ativo ? 'inline-flex' : 'none';
    });
    if (typeof atualizarBannerPlanoGestorSaaS === 'function') {
        atualizarBannerPlanoGestorSaaS();
    }
}

database.ref('Clubes/SaaS_Config/fase_beta').on('value', (snapshot) => {
    window.faseBetaAtivaSaaS = snapshot.exists() ? (snapshot.val() === true) : false;
    aplicarEstadoFaseBetaUISaaS();
});


// ==========================================
// 11. RADAR AUTOMÁTICO DE SÚMULAS PENDENTES (SAAS)
// ==========================================
let radarSumulasAtivoId = null;
let listenerSumulasCallback = null;

function iniciarRadarSumulasPendentesSaaS(forcar = false) {
    const idLogado = localStorage.getItem('jogadorLogadoId');
    const nomeLogado = (localStorage.getItem('jogadorLogadoNome') || '').trim();

    if (!idLogado || !nomeLogado || (typeof isGestorLogado !== 'undefined' && isGestorLogado)) return;
    if (!forcar && radarSumulasAtivoId === idLogado && listenerSumulasCallback !== null) return;

    // Sempre desliga o ouvinte anterior para evitar escutas zumbis
    if (listenerSumulasCallback) {
        database.ref(`${raizBanco}/reservas`).off('value', listenerSumulasCallback);
        listenerSumulasCallback = null;
    }

    radarSumulasAtivoId = idLogado;
    const norm = (txt) => (txt || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9 ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

    listenerSumulasCallback = snap => {
        const nomeAtual = localStorage.getItem('jogadorLogadoNome');
        const idAtual = localStorage.getItem('jogadorLogadoId');
        if (!nomeAtual || !idAtual || isGestorLogado) return;

        const normNomeLogado = norm(nomeAtual);
        const todasReservas = snap.val() || {};
        let sumulaPendenteTarget = null;

        Object.keys(todasReservas).forEach(quadraKey => {
            const slots = todasReservas[quadraKey];
            if (!slots) return;

            Object.keys(slots).forEach(slotKey => {
                const r = slots[slotKey];
                const chaveUnica = `${quadraKey}_${slotKey}`;
                if (!r || r.statusPlacar !== 'pendente_validacao' || !r.dadosPlacar) return;
                if (r.borda === undefined && r.duracao === 2) return; // Trava anti-duplicação de 2h
                if (window.ignoradosSessaoSaaS.includes(chaveUnica)) return;

                const autorSumula = norm(r.dadosPlacar.autorSumula || '');
                const jogadoresComp = norm(r.jogadores_completo || '');
                const jogadoresAp = norm(r.jogadores || '');

                const souJogador = jogadoresComp.includes(normNomeLogado) || jogadoresAp.includes(normNomeLogado);
                const souOAutor = (normNomeLogado === autorSumula);

                if (souJogador && !souOAutor && !sumulaPendenteTarget) {
                    r.quadra = quadraKey;
                    r.slotKey = slotKey;
                    sumulaPendenteTarget = r;
                }
            });
        });

        if (sumulaPendenteTarget) {
            if (typeof abrirModalValidacaoAdversario === 'function') abrirModalValidacaoAdversario(sumulaPendenteTarget);
        } else {
            const modalVal = document.getElementById('modal-validacao-placar');
            if (modalVal && modalVal.style.display !== 'none' && typeof fecharModalConfig === 'function') {
                fecharModalConfig('modal-validacao-placar');
            }
        }
    };

    database.ref(`${raizBanco}/reservas`).on('value', listenerSumulasCallback);
}


// ==========================================
// 12. RADAR DO ÁRBITRO - SÚMULAS CONTESTADAS (SAAS)
// ==========================================
let listenerArbitroCallback = null;

function iniciarRadarArbitroContestacoesSaaS() {
    // Sempre desliga o ouvinte anterior antes de avaliar as permissões
    if (listenerArbitroCallback) {
        database.ref(`${raizBanco}/reservas`).off('value', listenerArbitroCallback);
        listenerArbitroCallback = null;
    }

    // 🛡️ Trava Mestre: Se o perfil não tiver permissão para arbitrar, mata o radar na hora
    if (typeof podeArbitrarRankingSaaS === 'function' && !podeArbitrarRankingSaaS()) return;

    const norm = (txt) => (txt || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9 ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

    listenerArbitroCallback = snap => {
        const idAtual = localStorage.getItem('jogadorLogadoId');
        if (!isGestorLogado && !idAtual) return;

        // 🛡️ Re-checagem em tempo real dentro do callback
        if (typeof podeArbitrarRankingSaaS === 'function' && !podeArbitrarRankingSaaS()) return;

        const nomeAtual = (localStorage.getItem('jogadorLogadoNome') || '').trim();
        const normNomeLogado = norm(nomeAtual);
        const todasReservas = snap.val() || {};
        const listaContestacoes = [];

        Object.keys(todasReservas).forEach(quadraKey => {
            const slots = todasReservas[quadraKey];
            if (!slots) return;

            Object.keys(slots).forEach(slotKey => {
                const r = slots[slotKey];
                const chaveUnica = `${quadraKey}_${slotKey}`;
                if (!r || r.statusPlacar !== 'contestado' || !r.dadosPlacar) return;
                if (r.borda === undefined && r.duracao === 2) return; // Trava anti-duplicação de 2h
                if (window.ignoradosSessaoSaaS.includes(chaveUnica)) return;

                const jogadoresComp = norm(r.jogadores_completo || '');
                const jogadoresAp = norm(r.jogadores || '');

                const souJogador = normNomeLogado !== "" && (jogadoresComp.includes(normNomeLogado) || jogadoresAp.includes(normNomeLogado));

                if (!souJogador) {
                    r.quadra = quadraKey;
                    r.slotKey = slotKey;
                    listaContestacoes.push(r);
                }
            });
        });

        if (listaContestacoes.length > 0) {
            if (typeof renderizarGavetaArbitroSaaS === 'function') {
                renderizarGavetaArbitroSaaS(listaContestacoes);
            }
        } else {
            const modalArb = document.getElementById('modal-arbitro-placar');
            if (modalArb && modalArb.style.display !== 'none' && typeof fecharModalConfig === 'function') {
                fecharModalConfig('modal-arbitro-placar');
            }
        }
    };

    database.ref(`${raizBanco}/reservas`).on('value', listenerArbitroCallback);
}


// ==========================================
// 13. OUVINTE DE NOTIFICAÇÕES DO JOGADOR (SAAS)
// ==========================================
let listenerNotificacoesCallback = null;
let qtdNotificacoesAnterior = null;

function iniciarOuvinteNotificacoesJogadorSaaS() {
    const idLogado = localStorage.getItem('jogadorLogadoId');
    if (!idLogado || (typeof isGestorLogado !== 'undefined' && isGestorLogado)) return;

    // 🛡️ Avaliação imediata do interruptor no carregamento da tela
    const notificacoesAtivas = localStorage.getItem('setpoint_notificacoes_ativas') !== 'false';
    const badgeInicial = document.getElementById('notificacao-badge');
    const containerBadgeInicial = badgeInicial ? badgeInicial.parentElement : null;

    if (!notificacoesAtivas) {
        if (containerBadgeInicial) containerBadgeInicial.style.display = "none";
        if (badgeInicial) badgeInicial.style.display = "none";
    }

    if (listenerNotificacoesCallback) {
        database.ref(`${raizBanco}/jogadores/${idLogado}/notificacoes`).off('value', listenerNotificacoesCallback);
        listenerNotificacoesCallback = null;
    }

    listenerNotificacoesCallback = snap => {
        const idAtual = localStorage.getItem('jogadorLogadoId');
        if (!idAtual || isGestorLogado) return;

        const notifs = snap.exists() ? snap.val() : {};
        
        // 🎯 INJEÇÃO CIRÚRGICA: O Radar agora carimba a memória da Pintora em tempo real
        if (typeof jogadoresGlobal !== 'undefined') {
            if (!jogadoresGlobal[idAtual]) jogadoresGlobal[idAtual] = {};
            jogadoresGlobal[idAtual].notificacoes = notifs;
        }

        const notificacoesLigadas = localStorage.getItem('setpoint_notificacoes_ativas') !== 'false';
        const badge = document.getElementById('notificacao-badge');
        const containerBadge = badge ? badge.parentElement : null;

        // 🔕 SILENCIAMENTO TOTAL (Abordagem 2): Se estiver em OFF, oculta o sininho e aborta avisos
        if (!notificacoesLigadas) {
            if (badge) {
                badge.textContent = "0";
                badge.style.display = "none";
            }
            if (containerBadge) containerBadge.style.display = "none";

            qtdNotificacoesAnterior = Object.keys(notifs).length;

            const modal = document.getElementById('modal-central-notificacoes');
            if (modal && modal.style.display === 'flex') {
                modal.style.display = 'none';
            }
            return;
        }

        // 🔔 Se notificações estiverem ativas, garante a visibilidade do Sininho
        if (containerBadge) containerBadge.style.display = "flex";

        const qtdNotifs = Object.keys(notifs).length;
        const temRanking = window.temConviteRankingPendenteSocio === true ? 1 : 0;

        // O total é a soma real das notificações no banco + o convite do ranking pendente
        const total = qtdNotifs + temRanking;

        if (total > 0) {
            if (badge) {
                badge.textContent = String(total);
                badge.style.display = "flex";
            }

            // 1. Dispara o Toast no boot ao abrir o app
            if (qtdNotificacoesAnterior === null) {
                if (typeof dispararToastNotificacoesEntradaSaaS === 'function') {
                    dispararToastNotificacoesEntradaSaaS(total);
                }
            } 
            // 2. Dispara em tempo real se uma nova notificação chegar enquanto online
            else if (qtdNotifs > qtdNotificacoesAnterior) {
                const novasChegadas = qtdNotifs - qtdNotificacoesAnterior;
                if (typeof dispararToastNotificacoesEntradaSaaS === 'function') {
                    dispararToastNotificacoesEntradaSaaS(novasChegadas);
                }
            }
        } else {
            if (badge) {
                badge.textContent = "0";
                badge.style.display = "none";
            }
        }

        qtdNotificacoesAnterior = qtdNotifs;

        const modal = document.getElementById('modal-central-notificacoes');
        if (modal && modal.style.display === 'flex') {
            if (total === 0) {
                // Se estiver aguardando a chegada da notificação via push, NÃO fecha o modal
                if (!window.aberturaViaPushPendente) {
                    modal.style.display = 'none';
                }
            } else {
                window.aberturaViaPushPendente = false;
                if (typeof renderizarListaNotificacoesSocioSaaS === 'function') {
                    renderizarListaNotificacoesSocioSaaS();
                }
            }
        }
    };

    database.ref(`${raizBanco}/jogadores/${idLogado}/notificacoes`).on('value', listenerNotificacoesCallback);
}

// ==========================================
// 14. RADAR SILENCIOSO DO RANKING (SAAS)
// ==========================================
let radarRankingAtivoId = null;
let listenerRankingCallback = null;

function iniciarRadarConviteRankingSilenciosoSaaS(forcar = false) {
    const idLogado = localStorage.getItem('jogadorLogadoId');
    if (!idLogado || (typeof isGestorLogado !== 'undefined' && isGestorLogado)) return;
    if (!forcar && radarRankingAtivoId === idLogado && listenerRankingCallback !== null) return;

    if (listenerRankingCallback) {
        database.ref(`${raizBanco}/convites_ranking`).off('value', listenerRankingCallback);
        listenerRankingCallback = null;
    }

    radarRankingAtivoId = idLogado;

    listenerRankingCallback = snap => {
        const idAtual = localStorage.getItem('jogadorLogadoId');
        if (!idAtual || isGestorLogado) return;

        const dadosConvite = snap.exists() ? snap.val() : null;

        if (dadosConvite && dadosConvite.status === 'aberto' && dadosConvite.pendentes && dadosConvite.pendentes[idAtual] === true) {
            window.temConviteRankingPendenteSocio = true;
            window.dadosTemporadaRankingAtiva = dadosConvite;
        } else {
            // 🛡️ Se estiver aguardando abertura via push, NÃO derruba a flag para false
            if (!window.aberturaViaPushPendente) {
                window.temConviteRankingPendenteSocio = false;
            }
        }

        if (typeof iniciarOuvinteNotificacoesJogadorSaaS === 'function') {
            iniciarOuvinteNotificacoesJogadorSaaS();
        }
    };

    database.ref(`${raizBanco}/convites_ranking`).on('value', listenerRankingCallback);
}

// ==========================================
// 15. MOTOR DE PUSH NOTIFICATIONS HÍBRIDO (CAPACITOR + WEB PWA / SAFARI)
// ==========================================

/**
 * Motor Unificado de Abertura via Toque na Notificação (iOS Web Push + Android Capacitor).
 * Carrega os metadados do push na RAM em 0ms e abre a Central de Notificações por cima da tela.
 */
function processarCliqueNotificacaoPushSaaS(dados = {}) {
    if (!dados || typeof dados !== 'object') return;
	
	// Convites de partida, validação de súmula e julgamento de contestação possuem radares próprios que abrem suas gavetas
    if (dados.tipo === 'NOVO_CADASTRO') {
        let tentativas = 0;
        const abrirAprovacao = () => {
            tentativas++;
            const podeAbrir = typeof temPermissaoSaaS !== 'function' || temPermissaoSaaS('gestao_jogadores');
            const entrada = Object.entries(cadastrosPendentesGlobal || {})
                .find(([uid, pedido]) => pedido && String(pedido.email || '').toLowerCase() === String(dados.email || '').toLowerCase());
            if ((!podeAbrir || (dados.email && !entrada)) && tentativas < 20) {
                setTimeout(abrirAprovacao, 500);
                return;
            }
            if (typeof abrirModuloJogadores === 'function') abrirModuloJogadores();
            if (entrada && typeof abrirCadastroPendenteSaaS === 'function') {
                abrirCadastroPendenteSaaS(entrada[0]);
            } else if (typeof renderizarListaPendentesSaaS === 'function') {
                renderizarListaPendentesSaaS();
                const lista = document.getElementById('lista-pendentes-cadastro');
                if (lista) lista.style.display = '';
            }
        };
        abrirAprovacao();
        return;
    }
	
    if (dados.tipo === 'CADASTRO_APROVADO' || dados.tipo === 'CADASTRO_RECUSADO') {
        const emailPedido = String(dados.email || '').trim().toLowerCase();
        const emailAtual = auth.currentUser ? String(auth.currentUser.email || '').trim().toLowerCase() : '';

        if (emailPedido && emailAtual === emailPedido && localStorage.getItem('jogadorLogadoId')) {
            return;
        }

        if (emailPedido) {
            localStorage.setItem('setpoint_push_cadastro_email', emailPedido);
        }
        localStorage.removeItem('jogadorLogadoId');
        localStorage.removeItem('jogadorLogadoNome');
        localStorage.removeItem('jogadorLogadoSocio');
        localStorage.removeItem('jogadorLogadoClasse');
        localStorage.removeItem('jogadorLogadoPerfis');
        isGestorLogado = false;

        auth.signOut().catch(() => {}).finally(() => {
            window.location.reload();
        });
        return;
    }


    // Tipos com gaveta própria: radar abre a gaveta, sem Central atrás
    if (dados.tipo === 'NOVO_CONVITE' || dados.tipo === 'RESULTADO_INFORMADO' || dados.tipo === 'SUMULA_CONTESTADA') {
        window.aberturaViaPushPendente = false;
        if (typeof verificarLiberacaoTelaLoadingSaaS === 'function') {
            verificarLiberacaoTelaLoadingSaaS();
        }
        return;
    }

    // 🛡️ COBERTURA IMEDIATA (0MS): Pré-carrega os dados do push na RAM e abre o card pronto
    window.aberturaViaPushPendente = true;
    setTimeout(() => {
        window.aberturaViaPushPendente = false;
        if (typeof verificarLiberacaoTelaLoadingSaaS === 'function') {
            verificarLiberacaoTelaLoadingSaaS();
        }
    }, 4000);

    // 🏅 TRATAMENTO DO EVENTO 7 (CONVITE DE TORNEIO): Injeta dados na RAM no milissegundo 0
    if (dados.tipo === 'CONVITE_TORNEIO') {
        window.temConviteRankingPendenteSocio = true;

        if (typeof configRegrasGlobal === 'undefined' || !configRegrasGlobal) {
            window.configRegrasGlobal = {};
        }
        if (!configRegrasGlobal.ranking) {
            configRegrasGlobal.ranking = {};
        }
        if (!configRegrasGlobal.ranking.calendario) {
            configRegrasGlobal.ranking.calendario = {};
        }

        if (dados.nomeTorneio) {
            configRegrasGlobal.ranking.nomeTorneio = dados.nomeTorneio;
            configRegrasGlobal.ranking.calendario.nomeTorneio = dados.nomeTorneio;
        }
        if (dados.formatoTorneio) {
            configRegrasGlobal.ranking.modeloAtivo = dados.formatoTorneio;
            configRegrasGlobal.ranking.calendario.formatoTorneio = dados.formatoTorneio;
        }
        if (dados.fimInscricoes) configRegrasGlobal.ranking.calendario.fimInscricoes = dados.fimInscricoes;
        if (dados.inicioJogos) configRegrasGlobal.ranking.calendario.inicioJogos = dados.inicioJogos;
        if (dados.fimTorneio) configRegrasGlobal.ranking.calendario.fimTorneio = dados.fimTorneio;
    }

    const idLogado = localStorage.getItem('jogadorLogadoId');
    if (idLogado) {
        if (typeof jogadoresGlobal === 'undefined' || !jogadoresGlobal) {
            window.jogadoresGlobal = {};
        }
        if (!jogadoresGlobal[idLogado]) {
            jogadoresGlobal[idLogado] = {
                nomeCompleto: localStorage.getItem('jogadorLogadoNome') || "",
                classe: localStorage.getItem('jogadorLogadoClasse') || "A",
                socio: localStorage.getItem('jogadorLogadoSocio') || "titular"
            };
        }
        if (!jogadoresGlobal[idLogado].notificacoes) {
            jogadoresGlobal[idLogado].notificacoes = {};
        }

        if (dados.keyNotif && dados.detalhe) {
            const notifPreload = {
                categoria: dados.categoria || "reserva_expirada",
                detalhe: dados.detalhe,
                adversario: dados.adversario || "",
                timestamp: Number(dados.timestamp) || Date.now()
            };

            if (dados.titulo) {
                notifPreload.titulo = dados.titulo;
            }
            if (dados.prazoHoras !== undefined && dados.prazoHoras !== "") {
                notifPreload.prazoHoras = Number(dados.prazoHoras) || 48;
            }
            if (dados.nomeAdversarioPartida) {
                notifPreload.nomeAdversarioPartida = dados.nomeAdversarioPartida;
            }
            if (dados.ehVitoria !== undefined && dados.ehVitoria !== "") {
                notifPreload.ehVitoria = (dados.ehVitoria === true || dados.ehVitoria === "true");
            }

            jogadoresGlobal[idLogado].notificacoes[dados.keyNotif] = notifPreload;
        }
    }

    // Abre a Central já com o card oficial desenhado
    if (typeof abrirModalNotificacoes === 'function') {
        abrirModalNotificacoes();
    } else {
        const modal = document.getElementById('modal-central-notificacoes');
        if (modal) modal.style.display = 'flex';
        if (typeof renderizarListaNotificacoesSocioSaaS === 'function') {
            renderizarListaNotificacoesSocioSaaS();
        }
    }

    // Sincroniza em segundo plano com o Firebase para carregar outras pendências (se houver)
    if (typeof iniciarOuvinteNotificacoesJogadorSaaS === 'function') {
        iniciarOuvinteNotificacoesJogadorSaaS();
    }
}

/**
 * Lê e consome o cofre temporário gravado pelo Service Worker quando o usuário toca no push no iOS
 */
async function verificarPushPendenteBridgeIosSaaS() {
    if (!('caches' in window)) return;

    try {
        const cache = await caches.open('setpoint-push-bridge');
        const req = new Request('./__push_pendente__');
        const match = await cache.match(req);

        if (match) {
            await cache.delete(req); // Consome imediatamente para nunca disparar em duplicidade
            const payload = await match.json();

            // Só processa cliques recentes (até 30 segundos após o toque no banner)
            if (payload && payload.dados && (!payload.timestamp || (Date.now() - payload.timestamp < 30000))) {
                processarCliqueNotificacaoPushSaaS(payload.dados);
            }
        }
    } catch (e) {
        console.warn("[Push Web] Falha ao ler ponte de clique do Service Worker:", e);
    }
}

// Ouvintes globais de clique em Push para Safari PWA / iOS (Warm Resume + Cold Start)
if ('serviceWorker' in navigator && !window.ouvinteWebPushClickRegistrado) {
    window.ouvinteWebPushClickRegistrado = true;

    // 1. App em segundo plano / minimizado (Warm Resume via postMessage)
    navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && event.data.tipoAcao === 'PUSH_CLICADO_IOS') {
            if ('caches' in window) {
                caches.open('setpoint-push-bridge')
                    .then(cache => cache.delete(new Request('./__push_pendente__')))
                    .catch(() => {});
            }
            processarCliqueNotificacaoPushSaaS(event.data.dados || {});
        }
    });

    // 2. App fechado (Cold Start) ou retomada de foco no Safari
    window.addEventListener('load', () => {
        setTimeout(verificarPushPendenteBridgeIosSaaS, 150);
    });

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            setTimeout(verificarPushPendenteBridgeIosSaaS, 150);
        }
    });
}

/**
 * Inicializa e subscreve o Web Push no ecossistema PWA / Safari iOS (16.4+)
 */
async function inicializarWebPushPwaSaaS() {
    // 1. Avalia se o navegador suporta Service Worker e Notificações
    if (!('serviceWorker' in navigator) || !('Notification' in window)) {
        console.log("[Push Web] Ambiente sem suporte a Web Push ou Service Worker.");
        return;
    }

    // 2. Trava específica da Apple: No iOS, a Apple exige que o app esteja adicionado à Tela de Início
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

    if (isIos && !isStandalone) {
        console.log("[Push Web] iPhone detectado em aba comum do Safari. Notificações push requerem 'Adicionar à Tela de Início'.");
        return;
    }

    try {
        // 3. Solicitação de permissão nativa do Safari / Navegador
        let permission = Notification.permission;
        if (permission === 'default') {
            permission = await Notification.requestPermission();
        }

        if (permission !== 'granted') {
            console.warn("[Push Web] Permissão de notificação negada pelo utilizador.");
            return;
        }

        // 4. Garante que o Service Worker está registado e pronto
        let registration = await navigator.serviceWorker.getRegistration();
        if (!registration) {
            registration = await navigator.serviceWorker.register('./sw.js?v=13');
        }
        await navigator.serviceWorker.ready;

        if (typeof firebase === 'undefined' || typeof firebase.messaging !== 'function') {
            console.warn("[Push Web] SDK firebase-messaging-compat não carregado no cabeçalho.");
            return;
        }

        // 5. Gera o Token FCM exclusivo deste Safari PWA utilizando a chave VAPID
        const messaging = firebase.messaging();
        const vapidKey = "BHaLjyn8U5KBVDmx0T_OVXm7g0UqqNEfP5A12fAbm956ZrkGZ1TSnF8oOHuIbkQlD3GFwpdZh0eOq45agY-WkaI";

        const currentToken = await messaging.getToken({
            vapidKey: vapidKey,
            serviceWorkerRegistration: registration
        });

        if (currentToken) {
            console.log("[Push Web] Token Web Push obtido com sucesso:", currentToken);
            const tokenAnteriorAparelho = localStorage.getItem('setpoint_aparelho_fcm_token');
            localStorage.setItem('setpoint_aparelho_fcm_token', currentToken);

            const idLogado = localStorage.getItem('jogadorLogadoId');
            if (idLogado && typeof raizBanco !== 'undefined' && raizBanco) {
                const updates = {};

                // 🧹 Remove automaticamente o token antigo deste mesmo aparelho caso tenha sido renovado
                if (tokenAnteriorAparelho && tokenAnteriorAparelho !== currentToken) {
                    updates[`${raizBanco}/jogadores/${idLogado}/fcmTokens/${tokenAnteriorAparelho}`] = null;
                }

                updates[`${raizBanco}/jogadores/${idLogado}/fcmToken`] = currentToken;
                updates[`${raizBanco}/jogadores/${idLogado}/fcmTokens/${currentToken}`] = true;

                await removerEnderecoPushOutrosJogadoresSaaS(currentToken, idLogado);
                await removerEnderecoPushPedidosPendentesSaaS(currentToken);

                database.ref().update(updates)
                    .then(() => {
                        console.log("[Push Web] Carteira de Dispositivos sincronizada no Firebase (Web/iOS).");
                        if (!document.hidden && typeof sincronizarPresencaOnlineSaaS === 'function') {
                            sincronizarPresencaOnlineSaaS();
                        }
                    })
                    .catch(err => console.error("[Push Web] Erro ao gravar Token Web FCM no Firebase:", err));
            }
        }

        // 6. Ouvinte em 1º plano: os radares em tempo real do Firebase já exibem o Toast/card na tela
        if (!window.ouvinteWebPushForegroundRegistrado) {
            window.ouvinteWebPushForegroundRegistrado = true;
            messaging.onMessage((payload) => {
                console.log("[Push Web] Mensagem recebida em 1º plano (suprimida em favor dos radares):", payload);
            });
        }

    } catch (err) {
        console.error("[Push Web] Erro na inicialização de Web Push:", err);
    }
}

function sincronizarAprovadoresPushSaaS() {
    if (!raizBanco || !jogadoresGlobal || !configRegrasGlobal) return;
    if (!isGestorLogado && !(typeof temPermissaoSaaS === 'function' && temPermissaoSaaS('aprovar_cadastros'))) return;

    const perfisClube = configRegrasGlobal.Perfis || {};
    const aprovadores = {};

    Object.entries(jogadoresGlobal).forEach(([id, jogador]) => {
        if (!jogador || jogador.ativo === false) return;
        const perfis = jogador.perfis || {};
        const podeAprovar = perfis['Admin'] === true || Object.keys(perfis).some(nome =>
            perfis[nome] === true &&
            perfisClube[nome] &&
            perfisClube[nome].permissoes &&
            perfisClube[nome].permissoes.aprovar_cadastros === true
        );
        if (!podeAprovar) return;

        const tokens = {};
        if (jogador.fcmToken) tokens[jogador.fcmToken] = true;
        Object.keys(jogador.fcmTokens || {}).forEach(token => { tokens[token] = true; });
        if (Object.keys(tokens).length) aprovadores[id] = tokens;
    });

    database.ref(`${raizBanco}/aprovadoresPush`).set(aprovadores).catch(() => {});
}


async function removerEnderecoPushOutrosJogadoresSaaS(tokenAparelho, idAtual = null) {
    if (!tokenAparelho || !raizBanco) return;

    const snapDono = await database.ref(`${raizBanco}/donoAparelho/${tokenAparelho}`).once('value').catch(() => null);
    const donoAnterior = snapDono ? snapDono.val() : null;

    if (donoAnterior && donoAnterior.jogadorId && donoAnterior.jogadorId !== idAtual) {
        const updates = {};
        updates[`${raizBanco}/jogadores/${donoAnterior.jogadorId}/fcmTokens/${tokenAparelho}`] = null;
        const snapToken = await database.ref(`${raizBanco}/jogadores/${donoAnterior.jogadorId}/fcmToken`).once('value').catch(() => null);
        if (snapToken && snapToken.val() === tokenAparelho) {
            updates[`${raizBanco}/jogadores/${donoAnterior.jogadorId}/fcmToken`] = null;
        }
        await database.ref().update(updates).catch(() => {});
    }

    await database.ref(`${raizBanco}/donoAparelho/${tokenAparelho}`).set({
        jogadorId: idAtual || null,
        authUid: (typeof auth !== 'undefined' && auth.currentUser) ? auth.currentUser.uid : null,
        atualizadoEm: Date.now()
    }).catch(() => {});
}


async function removerEnderecoPushPedidosPendentesSaaS(tokenAparelho) {
    if (!tokenAparelho || !raizBanco || !localStorage.getItem('jogadorLogadoId')) return;

    try {
        const snapDono = await database.ref(`${raizBanco}/donoAparelho/${tokenAparelho}`).once('value').catch(() => null);
        const dono = snapDono ? snapDono.val() : null;

        if (dono && dono.authUid && !dono.jogadorId) {
            const snapPedido = await database.ref(`${raizBanco}/cadastros_pendentes/${dono.authUid}/fcmToken`).once('value').catch(() => null);
            if (snapPedido && snapPedido.val() === tokenAparelho) {
                await database.ref(`${raizBanco}/cadastros_pendentes/${dono.authUid}/fcmToken`).remove().catch(() => {});
            }
            return;
        }

        return;
    } catch (erro) {
        console.warn('[Push] Não foi possível limpar endereço de pedido pendente:', erro);
    }
}


async function obterEnderecoPushAutocadastroSaaS() {
    if (localStorage.getItem('jogadorLogadoId')) return null;

    const tokenConhecido = localStorage.getItem('setpoint_aparelho_fcm_token');
    if (tokenConhecido) {
        const nativo = window.Capacitor && window.Capacitor.isNativePlatform();
        if (nativo) {
            const PushNotifications = window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications;
            const permissao = PushNotifications
                ? await PushNotifications.checkPermissions().catch(() => null)
                : null;
            if (permissao && permissao.receive === 'granted') {
                await removerEnderecoPushOutrosJogadoresSaaS(tokenConhecido);
                return tokenConhecido;
            }
        } else if ('Notification' in window && Notification.permission === 'granted') {
            await removerEnderecoPushOutrosJogadoresSaaS(tokenConhecido);
            return tokenConhecido;
        }
    }

    localStorage.removeItem('setpoint_aparelho_fcm_token');
    if (typeof inicializarPushNotificationsSaaS !== 'function') return null;

    inicializarPushNotificationsSaaS().catch(() => {});

    const limite = Date.now() + 30000;
    while (Date.now() < limite) {
        const token = localStorage.getItem('setpoint_aparelho_fcm_token');
        if (token) {
            await removerEnderecoPushOutrosJogadoresSaaS(token);
            return token;
        }

        const nativo = window.Capacitor && window.Capacitor.isNativePlatform();
        if (nativo) {
            const PushNotifications = window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications;
            if (!PushNotifications) return null;
            const permissao = await PushNotifications.checkPermissions().catch(() => null);
            if (permissao && permissao.receive === 'denied') return null;
        } else {
            if (!('Notification' in window) || !('serviceWorker' in navigator)) return null;
            if (Notification.permission === 'denied') return null;
        }

        await new Promise(resolve => setTimeout(resolve, 500));
    }

    return localStorage.getItem('setpoint_aparelho_fcm_token') || null;
}

function registrarOuvinteCliquePushNativoSaaS() {
    if (window.ouvintePushAcaoRegistrado) return;
    if (!window.Capacitor || !window.Capacitor.isNativePlatform()) return;

    const PushNotifications = window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications;
    if (!PushNotifications) return;

    window.ouvintePushAcaoRegistrado = true;
    PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
        console.log("[Push] Usuário tocou na notificação externa:", notification);
        const dados = notification?.notification?.data || {};
        processarCliqueNotificacaoPushSaaS(dados);
    });
}

registrarOuvinteCliquePushNativoSaaS();


async function inicializarPushNotificationsSaaS() {
    // 1. Rota Web / PWA (Safari iOS 16.4+ e navegadores desktop)
    if (!window.Capacitor || !window.Capacitor.isNativePlatform()) {
        console.log("[Push] Ambiente Web/PWA detectado. Acionando inicializador Web Push...");
        await inicializarWebPushPwaSaaS();
        return;
    }

    const { PushNotifications } = window.Capacitor.Plugins;
    if (!PushNotifications) {
        console.warn("[Push] Plugin PushNotifications não encontrado.");
        return;
    }

    try {
        // 2. Solicita permissão explícita ao usuário (janela do Android 13+)
        let permStatus = await PushNotifications.checkPermissions();

        if (permStatus.receive === 'prompt') {
            permStatus = await PushNotifications.requestPermissions();
        }

        if (permStatus.receive !== 'granted') {
            console.warn("[Push] Permissão de notificação negada pelo usuário.");
            return;
        }

        // 3. Jogador logado assume o aparelho: limpa pedidos pendentes na hora
        const tokenConhecido = localStorage.getItem('setpoint_aparelho_fcm_token');
        if (tokenConhecido && localStorage.getItem('jogadorLogadoId')) {
            await removerEnderecoPushOutrosJogadoresSaaS(tokenConhecido, localStorage.getItem('jogadorLogadoId'));
            await removerEnderecoPushPedidosPendentesSaaS(tokenConhecido);
        }

        // 4. Ouvinte: Captura o Token FCM exclusivo deste aparelho e grava no Firebase
        PushNotifications.addListener('registration', async (token) => {
            console.log("[Push] Token FCM obtido com sucesso:", token.value);
            
            // 💾 GUARDA O TOKEN LOCALMENTE PARA LIMPEZA NO LOGOUT
            localStorage.setItem('setpoint_aparelho_fcm_token', token.value); 
            
                const idLogado = localStorage.getItem('jogadorLogadoId');
                if (idLogado && raizBanco) {
                    await removerEnderecoPushOutrosJogadoresSaaS(token.value, idLogado);
                    await removerEnderecoPushPedidosPendentesSaaS(token.value);

                // 💼 CARTEIRA DE DISPOSITIVOS: Mantém retrocompatibilidade, mas adiciona ao nó Multi-Device
                const updates = {};
                updates[`${raizBanco}/jogadores/${idLogado}/fcmToken`] = token.value;
                updates[`${raizBanco}/jogadores/${idLogado}/fcmTokens/${token.value}`] = true;
                
                database.ref().update(updates)
                    .then(() => console.log("[Push] Carteira de Dispositivos sincronizada no Firebase."))
                    .catch(err => console.error("[Push] Erro ao gravar Token FCM no Firebase:", err));
            }
        });

        PushNotifications.addListener('registrationError', (error) => {
            console.error("[Push] Erro ao registrar aparelho no FCM:", error);
        });

        // 5. Registra o aparelho no Google Cloud Messaging (FCM)
        await PushNotifications.register();

        // 6. Ouvinte de clique já registrado na abertura do aplicativo
        registrarOuvinteCliquePushNativoSaaS();

    } catch (err) {
        console.error("[Push] Exceção na inicialização de Push:", err);
    }
}