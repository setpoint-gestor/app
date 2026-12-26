"use strict";

/**
 * ========================================================
 * 1. ESTADO LOCAL: CARRINHO DE COMPRAS E DICIONÁRIO
 * ========================================================
 */
let carrinhoRegras = {};

const dicNomesRegras = {
    Abrir: "Status do Sistema",
    LimpezaMural: "Limpeza do Mural",
    DiasLimpezaLogs: "Limpeza de Logs",
	DiasLimpezaCadastro: "Limpeza de Cadastro",
    DiasParaLimpar: "Antecedência Máxima", 
	DiasParaExibir: "Dias para Exibir",
    DuracaoPermitida: "Duração Permitida",
    OrganizadorEdicao: "Edição pelo Organizador",  
    Quorum1h: "Quórum Mínimo (1 Hora)",
	Quorum2h: "Quórum Mínimo (2 Horas)",
    ReservasPorConfirmacao: "Confirmação Obrigatória", 
    horasParaExpirar: "Prazo para Confirmação",
    FilaEspera: "Fila de Espera",
    PartidasAbertas: "Partidas Abertas",
    PrivacidadeLGPD: "Privacidade (LGPD)",
    LimiteReservas: "Limite de Reservas Ativas",
    RestricaoNobre: "Restrição de Horário Nobre",   
    PrazoCancelamento: "Prazo de Cancelamento",
    ToleranciaAtraso: "Tolerância de Atraso"
};
// Adicione logo abaixo de dicNomesRegras:
const dicSubNomesAgendar = {
	Titular: "Agendamento: Sócios Titulares", 
	Dependente: "Agendamento: Dependentes",
	Professor: "Agendamento: Professores",
	Staff: "Agendamento: Staff / Manutenção", 
	Convidado: "Agendamento: Convidados"
}; 

/**
 * ========================================================
 * CATÁLOGO OFICIAL DE PERMISSÕES
 * Fonte única das chaves. A tela de perfis e as conferências
 * do sistema leem daqui. Chave nova entra só neste catálogo.
 * ========================================================
 */
const CATALOGO_PERMISSOES = [
    { chave: "gestao_jogadores", rotulo: "Gestão de Jogadores", icone: "people", descricao: "Cadastrar, editar e excluir jogadores" },
    { chave: "aprovar_cadastros", rotulo: "Aprovar Cadastros", icone: "how_to_reg", descricao: "Aprovar ou rejeitar autocadastro de jogador" },
    { chave: "gerir_reservas", rotulo: "Gerir Reservas", icone: "event_note", descricao: "Reservar e cancelar em nome de outros" },
    { chave: "gestor_aulas", rotulo: "Gestor de Aulas", icone: "sports_tennis", descricao: "Grade de aulas e professores" },
    { chave: "gestor_torneios", rotulo: "Gestor de Torneios", icone: "emoji_events", descricao: "Torneios, ranking e placares" },
    { chave: "controle_quadras", rotulo: "Controle de Quadras", icone: "build", descricao: "Bloquear e interditar quadras" }
];

// Monta os interruptores da tela de perfis a partir do catálogo.
// Os ids antigos são mantidos para não quebrar a gravação atual.
const IDS_PERMISSOES_LEGADO = {
    gestao_jogadores: "chk-perm-jogadores",
    aprovar_cadastros: "chk-perm-aprovar",
    gerir_reservas: "chk-perm-reservas",
    gestor_aulas: "chk-perm-aulas",
    gestor_torneios: "chk-perm-torneios",
    controle_quadras: "chk-perm-quadras"
};

function montarInterruptoresPermissoesSaaS() {
    const lista = document.querySelector('.ios-list-permissoes');
    if (!lista) return;
    lista.innerHTML = CATALOGO_PERMISSOES.map(p => `
        <div class="ios-item-perm">
            <div class="ios-item-text"><i class="material-icons">${p.icone}</i> ${p.rotulo}</div>
            <label class="switch"><input type="checkbox" id="${IDS_PERMISSOES_LEGADO[p.chave]}" class="chk-perm-filho" onchange="gerenciarSwitchesPermissoesSaaS('CHILD')"><span class="slider"></span></label>
        </div>`).join('');
}

// Conferência única de permissão, seguindo a hierarquia:
// desenvolvedor > gestor > Admin > perfis com chaves > jogador.
function temPermissaoSaaS(chave) {
    // Desenvolvedor (god mode) e gestor do clube podem tudo no clube
    if (localStorage.getItem('god_mode_clube')) return true;
    if (typeof isGestorLogado !== 'undefined' && isGestorLogado) return true;

    // Perfis do jogador logado
    let perfisJogador = {};
    try { perfisJogador = JSON.parse(localStorage.getItem('jogadorLogadoPerfis') || '{}'); } catch (e) {}

    // Admin é nível próprio, acima de qualquer combinação de chaves
    if (perfisJogador['Admin'] === true) return true;

    // Demais perfis: vale a chave ligada em qualquer um deles
    const perfisClube = (typeof configRegrasGlobal !== 'undefined' && configRegrasGlobal && configRegrasGlobal.Perfis)
        ? configRegrasGlobal.Perfis : {};
    return Object.keys(perfisJogador).some(nome => {
        if (perfisJogador[nome] !== true) return false;
        const perfil = perfisClube[nome];
        return !!(perfil && perfil.permissoes && (perfil.permissoes.super_admin === true || perfil.permissoes[chave] === true));
    });
}

// Painel parcial: todos os cartões aparecem; os que a chave de quem
// entrou não abre ficam apagados e desabilitados.
// Gestor e desenvolvedor veem tudo liberado. Regras e Logs são só deles.
function filtrarCartoesPainelSaaS() {
    if (typeof atualizarBadgePendentesSaaS === 'function') atualizarBadgePendentesSaaS();
    const ehGestorOuDev = !!localStorage.getItem('god_mode_clube')
        || (typeof isGestorLogado !== 'undefined' && isGestorLogado);
    document.querySelectorAll('.grid-dashboard .card-menu[data-permissao]').forEach(cartao => {
        const chave = cartao.getAttribute('data-permissao');
        const liberado = ehGestorOuDev
            || (chave !== 'somente_gestor' && temPermissaoSaaS(chave));
        cartao.style.opacity = liberado ? '' : '0.35';
        cartao.style.filter = liberado ? '' : 'grayscale(1)';
        cartao.style.pointerEvents = liberado ? '' : 'none';
    });
}

// Chaves que abrem cartão no Painel de Controle
const CHAVES_PAINEL = ['gestao_jogadores', 'controle_quadras', 'gestor_aulas', 'gestor_torneios', 'aprovar_cadastros'];

// Jogador com alguma chave de painel entra no Painel de Controle parcial
function abrirPainelParcialSaaS() {
    if (!CHAVES_PAINEL.some(chave => temPermissaoSaaS(chave))) {
        return showToast('Você não tem permissão para acessar o Painel de Controle.', 'warning');
    }
    if (typeof fecharSheetPerfil === 'function') fecharSheetPerfil();
	const txtNomeClube = document.getElementById('txt-nome-clube');
	if (txtNomeClube) {
		txtNomeClube.textContent = localStorage.getItem('setpoint_jogador_clube_nome') || 'Painel de Controle';
	}
	navegarApp('tela-gestor-dashboard');
}

// Mostra o grupo Gestão na Central do Atleta só para quem tem chave de painel
function atualizarBotaoPainelSaaS() {
    const grupo = document.getElementById('perfil-grupo-gestao');
    if (!grupo) return;
    grupo.style.display = CHAVES_PAINEL.some(chave => temPermissaoSaaS(chave)) ? '' : 'none';
}

// Trava de porta do painel: confere a chave antes de abrir a função.
// 'somente_gestor' é só gestor e desenvolvedor, nenhuma chave abre.
function exigirPermissaoPainelSaaS(chave) {
    const ehGestorOuDev = !!localStorage.getItem('god_mode_clube')
        || (typeof isGestorLogado !== 'undefined' && isGestorLogado);
    if (ehGestorOuDev) return true;
    if (chave !== 'somente_gestor' && temPermissaoSaaS(chave)) return true;
    showToast('Você não tem permissão para acessar esta função.', 'warning');
    return false;
}

/**
 * ========================================================
 * 2. CONTROLE VISUAL (A SANFONA)
 * ========================================================
 */
function toggleGavetaRegras(elemento) {
    const evento = window.event;
    if (evento && evento.target.closest('.accordion-content')) return; 

    if (navigator.vibrate) navigator.vibrate(20); 
    
    const isActive = elemento.classList.contains('active');
    
    // 🛡️ TRAVA DESKTOP: No computador (> 768px), impede que clicar na mesma aba ativa a feche
    if (isActive && window.innerWidth > 768) {
        return;
    }

    document.querySelectorAll('.accordion-item').forEach(item => {
        item.classList.remove('active');
        item.classList.remove('mobile-opened');
        const content = item.querySelector('.accordion-content');
        if (content) content.style.maxHeight = null;
    });

    if (!isActive) {
        elemento.classList.add('active');
        elemento.classList.add('mobile-opened');
		
        const subAgendar = elemento.querySelector('.card-agendar-box');
        if (subAgendar) subAgendar.classList.remove('aberto');

        const subPermissoes = elemento.querySelector('#acordeao-permissao');
        if (subPermissoes) subPermissoes.classList.remove('aberto');
		
        const content = elemento.querySelector('.accordion-content');
        if (content) {
            content.style.maxHeight = content.scrollHeight + "px"; 
        }
    }

    atualizarBotaoRodapeRankingSaaS();
}

/**
 * Controla a cor, texto e ação do botão do rodapé conforme a aba, a fase ativa e o modo de edição do calendário
 */
function atualizarBotaoRodapeRankingSaaS() {
    const modalConfig = document.getElementById('modal-config-ranking');
    if (!modalConfig) return;

    const btnFooter = modalConfig.querySelector('.regras-footer button');
    if (!btnFooter) return;

    const isMobile = window.innerWidth <= 768;
    const items = modalConfig.querySelectorAll('.sanfona-container .accordion-item');
    
    let idxAbaAtiva = -1;
    items.forEach((item, idx) => {
        if (item.classList.contains('active') || item.classList.contains('mobile-opened')) {
            idxAbaAtiva = idx; 
        }
    });

    if (isMobile && idxAbaAtiva === -1) {
        btnFooter.style.setProperty('display', 'none', 'important');
        return;
    }

    if (idxAbaAtiva === -1) {
        idxAbaAtiva = 0;
    }

    // 🛡️ RESET DE NAVEGAÇÃO: Se saiu da Aba 7 (Ranking Geral), força o modo de volta para "OFICIAL"
    if (idxAbaAtiva !== 6) {
        if (typeof modoTabelaGeralSaaS !== 'undefined') {
            modoTabelaGeralSaaS = "OFICIAL";
        }
        if (typeof rascunhoRankingInicialSaaS !== 'undefined') {
            rascunhoRankingInicialSaaS = [];
        }
    }

    // 🎯 FONTE ÚNICA DA VERDADE (SSOT): Consulta direta ao estado centralizado do torneio
    const { modelo, faseAtual, emMataMataDireto, torneioConcluido } = (typeof obterEstadoTorneioAtivoSaaS === 'function')
        ? obterEstadoTorneioAtivoSaaS()
        : { modelo: "grupos", faseAtual: 1, emMataMataDireto: false, torneioConcluido: false };

    // 🔵 ABA 5 (índice 4): Gestão da Temporada
    if (idxAbaAtiva === 4) {
        let textoBotao = '';
        let corBotao = '#8b5cf6';
        let acaoOnClick = 'encerrarFase3EAvancarSaaS()';

        const panelFase1 = document.querySelectorAll('#container-fases-gestor .fase-panel')[0];
        const formularioFase1Ativo = panelFase1 && panelFase1.classList.contains('ativa');

        if (faseAtual === 1) {
            if (formularioFase1Ativo) {
                textoBotao = '<i class="material-icons">event_available</i> Salvar Calendário e Abrir Inscrições';
                corBotao = '#16a34a';
                acaoOnClick = 'salvarCalendarioEAbrirInscricoesSaaS()';
            } else {
                textoBotao = '<i class="material-icons">add_circle</i> Criar Novo Torneio';
                corBotao = '#2563eb';
                acaoOnClick = 'editarCalendarioAtivoSaaS()';
            }
        } else if (formularioFase1Ativo && faseAtual > 1) {
            textoBotao = '<i class="material-icons">event_available</i> Salvar Alterações do Calendário';
            corBotao = '#3b82f6';
            acaoOnClick = 'salvarCalendarioEAbrirInscricoesSaaS()';
        } else if (torneioConcluido) {
            // 🏆 TORNEIO CONCLUÍDO: Exibe exclusivamente o botão azul de criar novo torneio
            textoBotao = '<i class="material-icons">add_circle</i> Criar Novo Torneio';
            corBotao = '#2563eb';
            acaoOnClick = 'reiniciarEsteiraNovoTorneioSaaS()';
        } else if (faseAtual === 2) {
            const txtGruposFase2 = emMataMataDireto 
                ? '<i class="material-icons">lock</i> Encerrar Inscrições e Iniciar Mata-Mata Direto'
                : '<i class="material-icons">lock</i> Encerrar Inscrições e Congelar Grupos';

            const titulosFase2 = {
                piramide: '<i class="material-icons">lock</i> Encerrar Inscrições e Iniciar Pirâmide',
                barragem: '<i class="material-icons">lock</i> Encerrar Inscrições e Iniciar Barragem',
                grupos: txtGruposFase2
            };
            textoBotao = titulosFase2[modelo] || txtGruposFase2;
            corBotao = '#f59e0b';
            acaoOnClick = 'encerrarInscricoesECriarChavesSaaS()';
        } else if ((modelo === 'grupos' && !emMataMataDireto && faseAtual === 4) || (emMataMataDireto && faseAtual === 3)) {
            // 🎯 LÓGICA MODULAR POR CATEGORIA ATIVA (CENÁRIO A)
            const chavesMap = (typeof rankingChavesGlobal !== 'undefined' && rankingChavesGlobal) ? rankingChavesGlobal : {};
            const chaveCatFoco = (typeof categoriaGestaoAtivaSaaS !== 'undefined' && categoriaGestaoAtivaSaaS)
                ? categoriaGestaoAtivaSaaS
                : (window.categoriaGestaoAtivaSaaS || Object.keys(chavesMap)[0] || 'A_MASCULINO');

            const chaveInfoCat = chavesMap[chaveCatFoco] || {};
            const tamanhoChaveCat = parseInt(chaveInfoCat.faseAtual || (chaveInfoCat.rodada1 ? chaveInfoCat.rodada1.length * 2 : 2), 10);

            // Função auxiliar: afere se a Grande Final de uma categoria foi concluída (com blindagem de temporadaId)
            const checarFinalConcluida = (catKey) => {
                const info = chavesMap[catKey] || {};
                const tam = parseInt(info.faseAtual, 10) || (info.rodada1 ? info.rodada1.length * 2 : 2);
                if (tam > 2) return false;
                const finalMatch = (info.rodada1 && info.rodada1[0]) || null;
                if (!finalMatch) return false;
                if (finalMatch.isBye) return true;

                // 1. Procura em rankingPartidasGlobal
                const pFinal = Object.values(rankingPartidasGlobal || {}).find(p => {
                    if (p.categoria !== catKey || p.status !== 'finalizada') return false;
                    const dp = p.dadosPlacar || {};
                    if (p.tagGrupoRanking || dp.tagGrupoRanking) return false;
                    return (p.jogador1Id === finalMatch.jogador1Id && p.jogador2Id === finalMatch.jogador2Id) ||
                           (p.jogador1Id === finalMatch.jogador2Id && p.jogador2Id === finalMatch.jogador1Id);
                });
                if (pFinal && pFinal.vencedorId) return true;

                // 2. Consulta em tempo real na memória de reservas da arena (filtrando estritamente pela temporada ativa)
                const temporadaIdAtiva = (typeof convitesRankingGlobal !== 'undefined' && convitesRankingGlobal?.temporadaId)
                    ? convitesRankingGlobal.temporadaId
                    : null;

                const reservasRAM = (typeof reservasGeralGlobal !== 'undefined' && reservasGeralGlobal) ? reservasGeralGlobal : {};
                for (const quadraKey of Object.keys(reservasRAM)) {
                    const slots = reservasRAM[quadraKey] || {};
                    for (const slotKey of Object.keys(slots)) {
                        const r = slots[slotKey];
                        if (!r) continue;

                        const ehRanking = (r.isRanking === true || r.isRanking === 'true' || r.tipo === 'ranking');
                        if (!ehRanking) continue;

                        // 🛡️ TRAVA CRUCIAL: Ignora partidas de edições ou testes anteriores
                        if (temporadaIdAtiva && r.temporadaId !== temporadaIdAtiva) continue;
                        if (!r.temporadaId) continue;

                        const dp = r.dadosPlacar || {};
                        const stPlacar = r.statusPlacar || dp.statusPlacar || 'sem_placar';
                        if (stPlacar !== 'consolidado') continue;

                        const tagF = (r.tagFaseRanking || dp.tagFaseRanking || '').toLowerCase();
                        if (tagF.includes('grupo') && !tagF.includes('final')) continue;

                        const partesComp = (r.jogadores_completo || '').split(',').map(s => s.trim());
                        const partesAp = (r.jogadores || '').split(',').map(s => s.trim());
                        const id1 = (typeof obterIdJogadorPorTextoSaaS === 'function') ? obterIdJogadorPorTextoSaaS(partesComp[0] || partesAp[0]) : null;
                        const id2 = (typeof obterIdJogadorPorTextoSaaS === 'function') ? obterIdJogadorPorTextoSaaS(partesComp[1] || partesAp[1]) : null;

                        const bateConfronto = (id1 === finalMatch.jogador1Id && id2 === finalMatch.jogador2Id) ||
                                              (id1 === finalMatch.jogador2Id && id2 === finalMatch.jogador1Id);

                        if (bateConfronto && (dp.vencedorCodigo || dp.vencedor)) {
                            return true;
                        }
                    }
                }
                return false;
            };

            const todasFinaisConcluidas = Object.keys(chavesMap).length > 0 && Object.keys(chavesMap).every(k => checarFinalConcluida(k));

            if (todasFinaisConcluidas) {
                textoBotao = '<i class="material-icons">workspace_premium</i> Concluir Torneio e Somar Pontos no Ranking';
                corBotao = '#16a34a';
                acaoOnClick = 'encerrarFase3EAvancarSaaS()';
            } else if (tamanhoChaveCat > 2) {
                const proximaFaseTamanho = tamanhoChaveCat / 2;
                const rotuloProxima = (typeof obterRotuloFaseMataMataSaaS === 'function')
                    ? obterRotuloFaseMataMataSaaS(proximaFaseTamanho)
                    : "Próxima Fase";
                const artigo = (proximaFaseTamanho === 2) ? "para a" : "para as";
                textoBotao = `<i class="material-icons">east</i> Avançar ${artigo} ${rotuloProxima}`;
                corBotao = '#8b5cf6';
                acaoOnClick = 'encerrarFase3EAvancarSaaS()';
            } else {
                const finalDestaCatPronta = checarFinalConcluida(chaveCatFoco);
                const partesCatAtual = chaveCatFoco.split('_');
                const rotuloClasseAtual = `Classe ${partesCatAtual[0]}`;

                if (finalDestaCatPronta) {
                    textoBotao = '<i class="material-icons">check_circle</i> Grande Final Concluída';
                    corBotao = '#475569';
                    acaoOnClick = `showToast('A final da ${rotuloClasseAtual} já foi concluída. Aguarde as demais categorias.', 'info')`;
                } else {
                    textoBotao = '<i class="material-icons">sports_tennis</i> Grande Final em Andamento';
                    corBotao = '#f59e0b';
                    acaoOnClick = `showToast('Existe 1 partida pendente na ${rotuloClasseAtual}.', 'warning')`;
                }
            }
        } else if (faseAtual === 3 && !emMataMataDireto) {
            const titulosFase3 = {
                piramide: '<i class="material-icons">alt_route</i> Encerrar Pirâmide e Homologar Posições',
                barragem: '<i class="material-icons">alt_route</i> Encerrar Barragem e Consolidar Ranking',
                grupos: '<i class="material-icons">alt_route</i> Encerrar Grupos e Gerar Mata-Mata'
            };
            textoBotao = titulosFase3[modelo] || '<i class="material-icons">alt_route</i> Encerrar Grupos e Gerar Mata-Mata';
            corBotao = '#f59e0b';
            acaoOnClick = 'encerrarFase3EAvancarSaaS()';
        } else {
            textoBotao = 'Salvar Parâmetros do Ranking';
            corBotao = '#28a745';
            acaoOnClick = 'salvarConfigRankingSaas()';
        }

        btnFooter.innerHTML = textoBotao; 
        btnFooter.setAttribute('onclick', acaoOnClick);
        btnFooter.style.cssText = `background-color: ${corBotao} !important; display: inline-flex !important; align-items: center; justify-content: center; gap: 8px; opacity: 1; pointer-events: auto;`;

    // 🟣 ABA 6 (índice 5): Histórico de Torneios
    } else if (idxAbaAtiva === 5) {
        btnFooter.innerHTML = '<i class="material-icons">picture_as_pdf</i> Exportar Relatório Geral do Acervo (PDF)';
        btnFooter.setAttribute('onclick', 'exportarRelatorioHistoricoSaaS()');
        btnFooter.style.cssText = 'background-color: #8b5cf6 !important; display: inline-flex !important; align-items: center; justify-content: center; gap: 8px; opacity: 1; pointer-events: auto;';

    // 🟠 ABA 7 (índice 6): Ranking Geral
    } else if (idxAbaAtiva === 6) { 
        const vConfig = document.getElementById('visao-config-ranking-geral');
        const estaEmConfig = vConfig && vConfig.style.display !== 'none';

        if (estaEmConfig) {
            btnFooter.innerHTML = '<i class="material-icons" style="font-size: 18px;">save</i> Salvar Parâmetros do Ranking Geral';
            btnFooter.setAttribute('onclick', 'salvarParametrosRankingGeralSaaS()');
            btnFooter.style.cssText = 'background-color: #f97316 !important; display: inline-flex !important; align-items: center; justify-content: center; gap: 8px; opacity: 1; pointer-events: auto;';
        } else if (typeof modoTabelaGeralSaaS !== 'undefined' && modoTabelaGeralSaaS === "EDICAO_INICIAL") {
            btnFooter.innerHTML = '<i class="material-icons" style="font-size: 18px;">save</i> Salvar Ranking Inicial';
            btnFooter.setAttribute('onclick', 'salvarRankingInicialNoBancoSaaS()');
            btnFooter.style.cssText = 'background-color: var(--cor-primaria, #28a745) !important; display: inline-flex !important; align-items: center; justify-content: center; gap: 8px; opacity: 1; pointer-events: auto;';
        } else {
            const selClasse = document.getElementById('sel-classe-geral');
            const selGenero = document.getElementById('sel-genero-geral');
            const classe = selClasse ? selClasse.value : 'B';
            const genero = selGenero ? selGenero.value : 'MASCULINO';
            const chaveTabela = `${classe}_${genero}`;

            const listaGeralIDs = (typeof rankingGeralGlobal !== 'undefined' && rankingGeralGlobal && rankingGeralGlobal[chaveTabela])
                ? rankingGeralGlobal[chaveTabela]
                : [];

            const temAtletas = Array.isArray(listaGeralIDs) && listaGeralIDs.length > 0;

            btnFooter.innerHTML = '<i class="material-icons" style="font-size: 18px;">picture_as_pdf</i> Exportar Ranking Geral (PDF)';
            btnFooter.setAttribute('onclick', 'exportarRankingGeralPDFSaaS()');
            
            if (temAtletas) {
                btnFooter.style.cssText = 'background-color: #f97316 !important; display: inline-flex !important; align-items: center; justify-content: center; gap: 8px; opacity: 1; pointer-events: auto;';
            } else {
                btnFooter.style.cssText = 'background-color: #f97316 !important; display: inline-flex !important; align-items: center; justify-content: center; gap: 8px; opacity: 0.5; pointer-events: none;';
            }
        }

    // 🟢 ABAS 1 A 4 (índices 0, 1, 2, 3): Parâmetros, Torneio, Regras, Taxas
    } else {
        btnFooter.innerHTML = 'Salvar Parâmetros do Ranking';
        btnFooter.setAttribute('onclick', 'salvarConfigRankingSaas()');
        btnFooter.style.cssText = 'background-color: #28a745 !important; display: inline-flex !important; align-items: center; justify-content: center; gap: 8px; opacity: 1; pointer-events: auto;';
    }
}

/**
 * Alterna a pílula entre ativa/inativa e troca o ícone entre '+' e 'check'
 */
function togglePilulaCategoria(el) {
    if (navigator.vibrate) navigator.vibrate(15);
    
    el.classList.toggle('ativa');
    const ico = el.querySelector('.material-icons');
    
    if (ico) {
        if (el.classList.contains('ativa')) {
            ico.textContent = 'check_circle';
        } else {
            ico.textContent = 'add_circle_outline';
        }
    }
}

/**
 * ========================================================
 * 3. CARRINHO E RENDERIZAÇÃO
 * ========================================================
 */
function capturarCarrinhoRegrasDOM() {
    return {
        Abrir: document.getElementById('regra-sistema-onoff').checked,
        LimpezaMural: parseInt(document.getElementById('regra-limpeza-mural').value),
        DiasLimpezaLogs: parseInt(document.getElementById('regra-limpeza-logs').value),
        DiasLimpezaCadastro: parseInt(document.getElementById('regra-limpeza-cadastro').value),
        DiasParaLimpar: parseInt(document.getElementById('regra-antecedencia').value),
        DiasParaExibir: parseInt(document.getElementById('regra-exibicao').value), // 🌟 Linha Injetada
        DuracaoPermitida: document.getElementById('regra-duracao').value,
        OrganizadorEdicao: document.getElementById('regra-edicao-organizador').checked,
        Quorum1h: parseInt(document.getElementById('regra-quorum-1h').value),
		Quorum2h: parseInt(document.getElementById('regra-quorum-2h').value),
        ReservasPorConfirmacao: document.getElementById('regra-confirmacao-obrig').checked,
        horasParaExpirar: parseInt(document.getElementById('regra-tempo-expirar').value),
        FilaEspera: document.getElementById('regra-fila-espera').checked,
        PartidasAbertas: document.getElementById('regra-partidas-abertas').checked,
        PrivacidadeLGPD: document.getElementById('regra-privacidade-lgpd').checked,
        LimiteReservas: parseInt(document.getElementById('regra-limite-reservas').value),
        HorarioNobre: {
            ativo: document.getElementById('regra-horario-nobre').checked,
            inicio: parseInt(document.getElementById('regra-nobre-inicio')?.value || 18, 10),
            fim: parseInt(document.getElementById('regra-nobre-fim')?.value || 21, 10),
            dias: document.getElementById('regra-nobre-dias')?.value || 'seg_sex',
            apenas1h: document.getElementById('regra-nobre-apenas-1h')?.checked !== false,
            apenasDuplas: document.getElementById('regra-nobre-apenas-duplas')?.checked === true
        },
		
		// 🎯 OBJETO AGRUPADO
		PermiteAgendar: {
			Titular: document.getElementById('regra-agendar-titular').checked,
			Dependente: document.getElementById('regra-agendar-dependente').checked,
			Professor: document.getElementById('regra-agendar-professor').checked,
			Staff: document.getElementById('regra-agendar-staff').checked,
			Convidado: document.getElementById('regra-agendar-convidado').checked
		},
		
        PrazoCancelamento: parseInt(document.getElementById('regra-prazo-cancelamento').value),
        ToleranciaAtraso: parseInt(document.getElementById('regra-tolerancia-atraso').value)
    };
}

function renderizarInputsModalRegras() {
    const data = configRegrasGlobal || {};

    document.getElementById('regra-sistema-onoff').checked = data.Abrir !== false;
    document.getElementById('regra-limpeza-mural').value = data.LimpezaMural !== undefined ? data.LimpezaMural : 7;

    document.getElementById('regra-limpeza-logs').value = data.DiasLimpezaLogs !== undefined ? data.DiasLimpezaLogs : 15;
    document.getElementById('regra-limpeza-cadastro').value = data.DiasLimpezaCadastro !== undefined ? data.DiasLimpezaCadastro : 30;
    
    const valAntecedencia = data.DiasParaLimpar !== undefined ? data.DiasParaLimpar : 3;
    const valExibicao = data.DiasParaExibir !== undefined ? data.DiasParaExibir : 1;

    document.getElementById('regra-antecedencia').value = valAntecedencia;
    
    // 🧠 GATILHO REATIVO: Popula as opções baseado na regra matemática anticonflito
    atualizarOpcoesDiasParaExibirSaaS(valAntecedencia, valExibicao);

    // Amarra o detector de mudança física no select de Antecedência
    const elAntecedencia = document.getElementById('regra-antecedencia');
    if (elAntecedencia) {
        elAntecedencia.onchange = () => {
            atualizarOpcoesDiasParaExibirSaaS(elAntecedencia.value, document.getElementById('regra-exibicao').value);
        };
    }

    document.getElementById('regra-duracao').value = data.DuracaoPermitida || "1_2";
    document.getElementById('regra-edicao-organizador').checked = data.OrganizadorEdicao !== false;
	
    document.getElementById('regra-quorum-1h').value = data.Quorum1h !== undefined ? data.Quorum1h : 1;
	document.getElementById('regra-quorum-2h').value = data.Quorum2h !== undefined ? data.Quorum2h : 2;  
	
    // 🎯 REGRAS DE CONFIRMAÇÃO E PRAZOS
    const switchConfirmacao = document.getElementById('regra-confirmacao-obrig');
    switchConfirmacao.checked = data.ReservasPorConfirmacao !== false;
    document.getElementById('regra-tempo-expirar').value = data.horasParaExpirar !== undefined ? data.horasParaExpirar : 2;
    
    // Sincroniza visualmente o campo de prazo no carregamento da tela
    if (typeof togglePrazoConfirmacaoSaaS === 'function') togglePrazoConfirmacaoSaaS();
    
    // Amarra o gatilho para o momento em que o gestor clicar na chave
    switchConfirmacao.onchange = togglePrazoConfirmacaoSaaS;
    
	document.getElementById('regra-fila-espera').checked = data.FilaEspera !== false;
    document.getElementById('regra-partidas-abertas').checked = data.PartidasAbertas !== false;
    document.getElementById('regra-privacidade-lgpd').checked = data.PrivacidadeLGPD === true;
    
    document.getElementById('regra-limite-reservas').value = data.LimiteReservas !== undefined ? data.LimiteReservas : 3;
    const hn = data.HorarioNobre || {};
    const nobreAtivo = hn.ativo !== undefined ? (hn.ativo === true) : (data.RestricaoNobre !== false);
    document.getElementById('regra-horario-nobre').checked = nobreAtivo;
    const elNobreIni = document.getElementById('regra-nobre-inicio');
    const elNobreFim = document.getElementById('regra-nobre-fim');
    const elNobreDias = document.getElementById('regra-nobre-dias');
    const elNobre1h = document.getElementById('regra-nobre-apenas-1h');
    const elNobreDuplas = document.getElementById('regra-nobre-apenas-duplas');

    if (elNobreIni) elNobreIni.value = String(hn.inicio !== undefined ? hn.inicio : 18);
    if (elNobreFim) elNobreFim.value = String(hn.fim !== undefined ? hn.fim : 21);
    if (elNobreDias) elNobreDias.value = hn.dias || 'seg_sex';
    if (elNobre1h) elNobre1h.checked = hn.apenas1h !== undefined ? (hn.apenas1h === true) : true;
    if (elNobreDuplas) elNobreDuplas.checked = hn.apenasDuplas === true;
    atualizarResumoHorarioNobreSaaS();
	
	// 🎯 Sincroniza o objeto PermiteAgendar com os dados do Firebase (com retrocompatibilidade)
	const agendarObj = data.PermiteAgendar || {};

	document.getElementById('regra-agendar-titular').checked = agendarObj.Titular !== undefined ? agendarObj.Titular : (data.PermiteAgendarTitular !== false);
	document.getElementById('regra-agendar-dependente').checked = agendarObj.Dependente !== undefined ? agendarObj.Dependente : (data.PermiteAgendarDependente === true);
	document.getElementById('regra-agendar-professor').checked = agendarObj.Professor !== undefined ? agendarObj.Professor : (data.PermiteAgendarProfessor !== false);
	document.getElementById('regra-agendar-staff').checked = agendarObj.Staff !== undefined ? agendarObj.Staff : (data.PermiteAgendarStaff === true);
	document.getElementById('regra-agendar-convidado').checked = agendarObj.Convidado !== undefined ? agendarObj.Convidado : (data.PermiteAgendarConvidado === true);

	// Recalcula o badge "X liberados"
	atualizarBadgeQuemPodeAgendar();
    
    document.getElementById('regra-prazo-cancelamento').value = data.PrazoCancelamento !== undefined ? data.PrazoCancelamento : 12;
    document.getElementById('regra-tolerancia-atraso').value = data.ToleranciaAtraso !== undefined ? data.ToleranciaAtraso : 15;
	
	// 🔥 LINHA NOVA INJETADA AQUI: Sincroniza o dropdown de perfis ao abrir a tela
    if (typeof sincronizarSelectPerfisGaveta3 === 'function') {
        // Mantém selecionado o que já estava na tela, ou foca no Admin por padrão
        const perfilAtual = document.getElementById('regra-perfil-select').value || "Admin";
        sincronizarSelectPerfisGaveta3(perfilAtual);
    }

    carrinhoRegras = capturarCarrinhoRegrasDOM();
}


/**
 * Tranca Anticonflito (Fase 2.4): Calcula matematicamente o espaço restante 
 * no carrossel de 7 dias e reconstrói as opções seguras de forma minimalista. 
 */
function atualizarOpcoesDiasParaExibirSaaS(valorAntecedencia, valorExibicaoAtual) {
    const selectExibicao = document.getElementById('regra-exibicao');
    if (!selectExibicao) return;

    // A matemática provada: o limite do passado é o próprio valor da antecedência!
    const limiteMaximoPassado = parseInt(valorAntecedencia) || 3; 
    selectExibicao.innerHTML = '';

    for (let i = 0; i <= limiteMaximoPassado; i++) {
        const opt = document.createElement('option');
        opt.value = i;
        
        // ✂️ Rótulos curtos e precisos para não estourar o layout visual
        opt.text = i === 0 ? "Nenhum dia" : (i === 1 ? "1 dia atrás" : `${i} dias atrás`);
        
        selectExibicao.add(opt);
    }

    // Se o valor vindo do banco for menor ou igual ao limite seguro, mantém ele.
    if (valorExibicaoAtual !== undefined && valorExibicaoAtual <= limiteMaximoPassado) {
        selectExibicao.value = valorExibicaoAtual;
    } else {
        // Se estourar, força o teto seguro de colunas restantes.
        selectExibicao.value = limiteMaximoPassado; 
    }
}


/**
 * ========================================================
 * 4. INTELIGÊNCIA ANTI-DESCARTE (COM EXTRATO DETALHADO)
 * ========================================================
 */
function fecharModalRegrasSaaS() {
    const estadoAtual = capturarCarrinhoRegrasDOM();
    let mudancasDescartadas = [];
    
    const mapaIdsDOM = {
        LimpezaMural: 'regra-limpeza-mural', 
        DiasLimpezaLogs: 'regra-limpeza-logs',
        DiasLimpezaCadastro: 'regra-limpeza-cadastro',
        DiasParaLimpar: 'regra-antecedencia', 
        DiasParaExibir: 'regra-exibicao', // 🌟 Linha Injetada para o Tradutor do Descarte
        DuracaoPermitida: 'regra-duracao', 
		Quorum1h: 'regra-quorum-1h',
        Quorum2h: 'regra-quorum-2h',
        horasParaExpirar: 'regra-tempo-expirar',
        LimiteReservas: 'regra-limite-reservas', 
        PrazoCancelamento: 'regra-prazo-cancelamento', 
        ToleranciaAtraso: 'regra-tolerancia-atraso'
    };

    Object.keys(estadoAtual).forEach(key => {
        const valorNovo = estadoAtual[key];
        const valorVelho = carrinhoRegras[key];

        // 🎯 TRATAMENTO ESPECIAL PARA O OBJETO PermiteAgendar
        if (key === 'PermiteAgendar') {
            const subNovos = valorNovo || {};
            const subVelhos = valorVelho || {};
            
            Object.keys(dicSubNomesAgendar).forEach(subKey => {
                if (subNovos[subKey] !== subVelhos[subKey]) {
                    const nomeCampo = dicSubNomesAgendar[subKey];
                    const txtVelho = subVelhos[subKey] ? "Ativado" : "Desativado";
                    const txtNovo = subNovos[subKey] ? "Ativado" : "Desativado";
                    
                    mudancasDescartadas.push(`• <b>${nomeCampo}:</b> de <i>${txtVelho}</i> para <b style="color:#dc3545;">${txtNovo}</b>`);
                }
            });
        } else if (key === 'HorarioNobre') {
            if (JSON.stringify(valorNovo || {}) !== JSON.stringify(valorVelho || {})) {
                mudancasDescartadas.push(`• <b>Parâmetros do Horário Nobre</b> foram modificados`);
            }
        }
        // DEMAIS REGRAS PADRÃO (Valores simples)
        else if (valorNovo !== valorVelho) {
            const nomeCampo = dicNomesRegras[key] || key;
            const txtVelho = obterNomeLegivelCampo(key, valorVelho, mapaIdsDOM);
            const txtNovo = obterNomeLegivelCampo(key, valorNovo, mapaIdsDOM);
            
            mudancasDescartadas.push(`• <b>${nomeCampo}:</b> de <i>${txtVelho}</i> para <b style="color:#dc3545;">${txtNovo}</b>`);
        }
    });

    if (mudancasDescartadas.length > 0) {
        if (navigator.vibrate) navigator.vibrate(30);
        
        const msgDetalhada = `
            Você modificou as seguintes regras que ainda não foram salvas:<br><br>
            <div style="text-align:left; font-size:13px; line-height:1.5; color:#475569; background:#f8fafc; padding:12px; border-radius:8px; border:1px solid #e2e8f0; margin-bottom:15px; max-height:130px; overflow-y:auto;">
                ${mudancasDescartadas.join('<br>')}
            </div>
            Deseja realmente sair e <b style="color:#dc3545;">descartar</b> tudo?
        `;

        showPrompt(
            "Descartar Alterações?",
            msgDetalhada,
            () => {
                renderizarInputsModalRegras();
                fecharModalConfig('modal-regras');
            }
        );
    } else {
        fecharModalConfig('modal-regras'); 
    }
}

/**
 * ========================================================
 * 5. TRADUTOR DO EXTRATO VISUAL
 * ========================================================
 */
function obterNomeLegivelCampo(key, valor, mapaIds) {
    if (typeof valor === 'boolean') return valor ? "Ativado" : "Desativado";
    const idDOM = mapaIds[key];
    if (idDOM) {
        const el = document.getElementById(idDOM);
        if (el && el.options) {
            for (let i = 0; i < el.options.length; i++) {
                if (el.options[i].value === String(valor)) return el.options[i].text;
            }
        }
    }
    return valor;
}

/**
 * ========================================================
 * 6. CHECKOUT: SALVAR NO FIREBASE COM EXTRATO PREMIUM
 * ========================================================
 */
function salvarRegrasDeReserva() {
    if (navigator.vibrate) navigator.vibrate(40);

    const novoCarrinho = capturarCarrinhoRegrasDOM();
    let mudancas = [];
    let payloadFirebase = {};

    const mapaIdsDOM = {
        LimpezaMural: 'regra-limpeza-mural', DiasLimpezaLogs: 'regra-limpeza-logs',
        DiasLimpezaCadastro: 'regra-limpeza-cadastro',
        DiasParaLimpar: 'regra-antecedencia', DuracaoPermitida: 'regra-duracao',
        horasParaExpirar: 'regra-tempo-expirar', LimiteReservas: 'regra-limite-reservas',
        PrazoCancelamento: 'regra-prazo-cancelamento', ToleranciaAtraso: 'regra-tolerancia-atraso'
    };

    Object.keys(novoCarrinho).forEach(key => {
        const valorNovo = novoCarrinho[key];
        const valorVelho = carrinhoRegras[key];

        // 🎯 TRATAMENTO ESPECIAL PARA O OBJETO PermiteAgendar
        if (key === 'PermiteAgendar') {
            const subNovos = valorNovo || {};
            const subVelhos = valorVelho || {};
            let alterouObjeto = false;

            Object.keys(dicSubNomesAgendar).forEach(subKey => {
                if (subNovos[subKey] !== subVelhos[subKey]) {
                    alterouObjeto = true;
                    const nomeCampo = dicSubNomesAgendar[subKey];
                    const txtVelho = subVelhos[subKey] ? "Ativado" : "Desativado";
                    const txtNovo = subNovos[subKey] ? "Ativado" : "Desativado";

                    mudancas.push(`
                        <div style="margin-bottom: 10px; padding-bottom: 10px; border-bottom: 1px dashed rgba(148, 163, 184, 0.3); color: var(--txt-padrao, #475569); font-size: 13px; line-height: 1.6;">
                            • <b style="color: var(--txt-titulo, #1e293b);">${nomeCampo}:</b><br>
                            de <i style="opacity: 0.8;">${txtVelho}</i> para <span style="color: #10b981; font-weight: bold;">${txtNovo}</span>
                        </div>
                    `);
                }
            });

            // Se houve alteração em qualquer sub-chave, envia o objeto atualizado
            if (alterouObjeto) {
                payloadFirebase['PermiteAgendar'] = valorNovo;
            }
        } else if (key === 'HorarioNobre') {
            if (JSON.stringify(valorNovo || {}) !== JSON.stringify(valorVelho || {})) {
                const resumoNobre = valorNovo.ativo
                    ? `Ativado (${valorNovo.inicio}h às ${valorNovo.fim}h • ${valorNovo.dias === 'todos' ? 'Todos os dias' : 'Seg a Sex'})`
                    : `Desativado`;
                mudancas.push(`
                    <div style="margin-bottom: 10px; padding-bottom: 10px; border-bottom: 1px dashed rgba(148, 163, 184, 0.3); color: var(--txt-padrao, #475569); font-size: 13px; line-height: 1.6;">
                        • <b style="color: var(--txt-titulo, #1e293b);">Restrição de Horário Nobre:</b><br>
                        atualizado para <span style="color: #10b981; font-weight: bold;">${resumoNobre}</span>
                    </div>
                `);
                payloadFirebase['HorarioNobre'] = valorNovo;
                payloadFirebase['RestricaoNobre'] = null; // Remove chave legada solta na raiz
            }
        }
        // DEMAIS REGRAS PADRÃO (Valores simples)
        else if (valorNovo !== valorVelho) {
            const nomeCampo = dicNomesRegras[key] || key;
            const txtVelho = obterNomeLegivelCampo(key, valorVelho, mapaIdsDOM);
            const txtNovo = obterNomeLegivelCampo(key, valorNovo, mapaIdsDOM);
            
            mudancas.push(`
                <div style="margin-bottom: 10px; padding-bottom: 10px; border-bottom: 1px dashed rgba(148, 163, 184, 0.3); color: var(--txt-padrao, #475569); font-size: 13px; line-height: 1.6;">
                    • <b style="color: var(--txt-titulo, #1e293b);">${nomeCampo}:</b><br>
                    de <i style="opacity: 0.8;">${txtVelho}</i> para <span style="color: #10b981; font-weight: bold;">${txtNovo}</span>
                </div>
            `);
            
            payloadFirebase[key] = valorNovo;
        }
    });

    if (mudancas.length === 0) {
        return showToast("Nenhuma regra foi alterada.", "info");
    }

    const btnSalvar = document.querySelector('.btn-regras-salvar');
    if (btnSalvar) {
        btnSalvar.textContent = "Salvando...";
        btnSalvar.disabled = true;
    }

    database.ref(`${raizBanco}/config`).update(payloadFirebase)
        .then(() => {
            carrinhoRegras = JSON.parse(JSON.stringify(novoCarrinho)); 
            
            let msgExtrato = `
                <div style="background: var(--bg-painel, #ffffff); border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.15); border-left: 6px solid #10b981; padding: 20px; width: 100%; text-align: left; position: relative;">
                    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 15px;">
                        <i class="material-icons" style="color: #10b981; font-size: 24px;">check_circle</i>
                        <h4 style="margin: 0; color: var(--txt-titulo, #1e293b); font-size: 16px; font-weight: 800;">Regras Atualizadas</h4>
                    </div>
                    <div style="max-height: 220px; overflow-y: auto; padding-right: 5px;">
                        ${mudancas.join('')}
                    </div>
                    <div style="font-size: 11px; color: #94a3b8; text-align: right; margin-top: 10px; font-weight: 500;">
                        👆 Toque para fechar
                    </div>
                </div>
            `;
            
            const tempoCalculado = 3000 + (mudancas.length * 1500);
            showToast(msgExtrato, "premium", tempoCalculado);
        })
        .catch(error => {
            console.error("Erro ao salvar regras:", error);
            showToast("Falha de comunicação com o banco.", "error");
        })
        .finally(() => {
            if (btnSalvar) {
                btnSalvar.textContent = "Salvar Regras";
                btnSalvar.disabled = false;
            }
        });
}

/**
 * ========================================================
 * 7. VALIDAÇÃO DE PORTARIA (SISTEMA OFF)
 * ========================================================
 */
function verificarPortariaSistema() {
    const config = configRegrasGlobal || {};
    const sistemaAberto = config.Abrir !== false; 

    if (!sistemaAberto) {
        if (isGestorLogado) return; 
        const nomeAtletaLogado = localStorage.getItem('jogadorLogadoNome') || "";
        const idAtleta = Object.keys(jogadoresGlobal).find(key => jogadoresGlobal[key].nomeCompleto === nomeAtletaLogado);
        const dadosAtleta = idAtleta ? jogadoresGlobal[idAtleta] : {};
        const ehAdmin = dadosAtleta.perfis && dadosAtleta.perfis['Admin'] === true;

        if (!ehAdmin && typeof navegarApp === "function") navegarApp('tela-manutencao'); 
    } else {
        const telaManutencao = document.getElementById('tela-manutencao');
        if (telaManutencao && telaManutencao.classList.contains('ativa')) {
            const nomeAtletaLogado = localStorage.getItem('jogadorLogadoNome');
            if (nomeAtletaLogado) {
                if (typeof abrirVisaoQuadras === "function") abrirVisaoQuadras();
                else navegarApp('tela-visao-quadras'); 
            } else {
                if (typeof navegarApp === "function") navegarApp('tela-boas-vindas'); 
            }
        }
    }
}

/**
 * ========================================================
 * 8. RESET INTELIGENTE E ANTI-FANTASMA
 * ========================================================
 */
function resetarModalRegras(idModal = 'modal-regras') {
    const modalTarget = document.getElementById(idModal);
    if (!modalTarget) return;

    const isMobile = window.innerWidth <= 768; 
    const gavetas = modalTarget.querySelectorAll('.accordion-item');
    if (gavetas.length === 0) return;  
	
    // 🎯 Reseta todas as sub-gavetas expandidas (Quem pode agendar + Permissões)
    modalTarget.querySelectorAll('.card-agendar-box, #acordeao-permissao').forEach(box => {
        box.classList.remove('aberto');
    });

    const conteudos = modalTarget.querySelectorAll('.accordion-content');
    conteudos.forEach(content => content.style.transition = 'none');

    gavetas.forEach(item => {
        item.classList.remove('active');
        item.classList.remove('mobile-opened'); 
        const content = item.querySelector('.accordion-content');
        if (content) content.style.maxHeight = null; 
    });

    if (!isMobile) {
        const primeiraGaveta = gavetas[0];
        primeiraGaveta.classList.add('active');
        const content = primeiraGaveta.querySelector('.accordion-content');
        if (content) content.style.maxHeight = content.scrollHeight + "px";
    } 

    setTimeout(() => {
        conteudos.forEach(content => content.style.transition = ''); 
    }, 50);
}


/**
 * ========================================================
 * 9. MÓDULO DE PERFIS & PERMISSÕES (CRIAR E EDITAR)
 * ========================================================
 */

let perfilSaaSEdicao = ""; // Armazena a Tag do perfil que está sendo editado

// A. Funções de Abertura dos Modais
function abrirModalNovoPerfilSaaS() {
    if (navigator.vibrate) navigator.vibrate(30);
    
    // Reseta o formulário
    document.getElementById('inp-novo-perfil-nome').value = "";
    document.getElementById('inp-novo-perfil-tag').value = "";
    
    // Reseta a paleta selecionando o Azul padrão
    const gridCores = document.getElementById('grid-cores-novo-perfil');
    if (gridCores) {
        const bolinhas = gridCores.querySelectorAll('.dot-cor');
        bolinhas.forEach(dot => dot.classList.remove('ativa'));
        
        // Pega a bolinha azul (a 7ª da lista) e ativa
        const bolinhaAzul = bolinhas[6];
        if (bolinhaAzul) {
            bolinhaAzul.classList.add('ativa');
            document.getElementById('inp-novo-perfil-cor').value = "#007bff";
        }
    }
    
    // Abre a janela através do motor do Core.js
    abrirModalConfig('modal-novo-perfil');
}


function abrirModalEditarPermissoesSaaS() {
    if (navigator.vibrate) navigator.vibrate(30);
    
    const selectP = document.getElementById('regra-perfil-select');
    if (!selectP || !selectP.value) {
        return showToast("Selecione um perfil primeiro.", "warning");
    }
    
    perfilSaaSEdicao = selectP.value;
    document.getElementById('txt-nome-perfil-edicao').textContent = `Permissões: ${perfilSaaSEdicao}`;
	montarInterruptoresPermissoesSaaS();
    
    // 🛡️ BLINDAGEM DO ADMIN: Regra Ouro do Documento Mestre
    const ehAdmin = (perfilSaaSEdicao === "Admin");
    const btnExcluir = document.getElementById('btn-excluir-perfil-saas');
    
    if (ehAdmin) {
        btnExcluir.style.display = 'none'; // Protege o perfil de exclusão
    } else {
        btnExcluir.style.display = 'block';
    }
    
    // 1. Carrega as permissões gravadas no banco para o perfil selecionado
    let poderes = {};
    if (configRegrasGlobal && configRegrasGlobal.Perfis && configRegrasGlobal.Perfis[perfilSaaSEdicao]) {
        poderes = configRegrasGlobal.Perfis[perfilSaaSEdicao].permissoes || {};
    }
    
    // 2. Sincroniza a Chave Mestra
    const chaveMaster = document.getElementById('chk-perm-master');
    const isMaster = poderes.super_admin === true;
    chaveMaster.checked = isMaster;
    
    // 3. Sincroniza os Filhos Individuais com os dados reais do banco (via catálogo)
	CATALOGO_PERMISSOES.forEach(p => {
		const chk = document.getElementById(IDS_PERMISSOES_LEGADO[p.chave]);
		if (chk) chk.checked = poderes[p.chave] === true;
	});
    
    // 4. Trava/Destrava visualmente os botões sem apagar as seleções carregadas
    const chavesFilhas = document.querySelectorAll('.chk-perm-filho');
    chavesFilhas.forEach(filho => {
        filho.disabled = isMaster || ehAdmin; // Trava se for Admin/Master
    });
    
    abrirModalConfig('modal-editar-permissoes');
}


// B. Função da Paleta de Cores UI
function selecionarCorPerfilUI(elementoClicado, corHex) {
    if (navigator.vibrate) navigator.vibrate(15);
    
    const bolinhas = document.querySelectorAll('#grid-cores-novo-perfil .dot-cor');
    bolinhas.forEach(dot => dot.classList.remove('ativa'));
    
    elementoClicado.classList.add('ativa');
    document.getElementById('inp-novo-perfil-cor').value = corHex;
}

// C. Interatividade Inteligente das Chaves (Switches)
function gerenciarSwitchesPermissoesSaaS(gatilho) {
    const chaveMaster = document.getElementById('chk-perm-master');
    const chavesFilhas = document.querySelectorAll('.chk-perm-filho');
    
    if (navigator.vibrate) navigator.vibrate(20);

    // 🛡️ TRAVA RIGOROSA DO ADMIN
    if (perfilSaaSEdicao === "Admin") {
        chaveMaster.checked = true; // O Admin é intocável
        chavesFilhas.forEach(filho => {
            filho.checked = false; // Visualmente os outros somem para evidenciar o Master
            filho.disabled = true; // Impede cliques
        });
        
        if (gatilho === 'MASTER') {
            showToast("O Acesso Operacional do Admin não pode ser desligado.", "warning");
        }
        return; // Foge da função imediatamente
    }

    // Comportamento normal para os outros cargos
    if (gatilho === 'MASTER') {
        const estadoMaster = chaveMaster.checked;
        chavesFilhas.forEach(filho => {
            filho.checked = estadoMaster;
            filho.disabled = estadoMaster; // Trava os filhos se a mestre ligar
        });
    } else if (gatilho === 'CHILD') {
        // Se mexeu num filho manual, garante que a mestre apague e destrave os filhos
        chaveMaster.checked = false;
        chavesFilhas.forEach(f => f.disabled = false);
    }
}

// Avança da tela de Identidade (Passo 1) para a tela de Permissões (Passo 2)
function avancarModalNovoPerfilSaaS() {
    if (navigator.vibrate) navigator.vibrate(30);

    const nome = document.getElementById('inp-novo-perfil-nome').value.trim();
    const tag = document.getElementById('inp-novo-perfil-tag').value.trim();
    const cor = document.getElementById('inp-novo-perfil-cor').value;

    // Trava de segurança: não deixa avançar com os campos vazios
    if (!nome || !tag) {
        return showToast("Preencha o nome e a abreviação do Perfil.", "warning");
    }

    // Guarda os dados preenchidos temporariamente na memória RAM para o próximo passo
    window.novoPerfilTempSaaS = {
        nome: nome,
        abreviacao: tag,
        cor: cor
    };

    // Avisa o sistema que estamos CRIANDO um perfil novo, e não editando um antigo
    perfilSaaSEdicao = "NOVO_PERFIL";

    // Prepara o título do Modal 2 com o nome que acabou de ser digitado
    document.getElementById('txt-nome-perfil-edicao').textContent = `Permissões: ${nome}`;
    
    // Zera todas as chaves do Modal 2 para o novo cargo começar "sem poderes"
    const chaveMaster = document.getElementById('chk-perm-master');
    if(chaveMaster) chaveMaster.checked = false;
    
    document.querySelectorAll('.chk-perm-filho').forEach(chk => {
        chk.checked = false;
        chk.disabled = false;
    });

    // Oculta a lixeira (pois o cargo ainda nem foi salvo no banco)
    const btnExcluir = document.getElementById('btn-excluir-perfil-saas');
    if (btnExcluir) btnExcluir.style.display = 'none';

    // 🔄 TROCA DE CARTAS INSTANTÂNEA USANDO O CORE.JS
    // Sendo disparados juntos, o DOM renderiza no mesmo frame (sem piscar a máscara preta)
    fecharModalConfig('modal-novo-perfil');
    abrirModalConfig('modal-editar-permissoes');
}


// D. Salva o Novo Perfil ou Permissões Editadas diretamente no Firebase
async function salvarPermissoesSaaS() {
    if (navigator.vibrate) navigator.vibrate(40);

    // 1. Identifica se é um perfil novo ou edição de existente
    let nomePerfil = perfilSaaSEdicao;
    let abrev = perfilSaaSEdicao.substring(0, 5);
    let cor = "#007bff";

    if (perfilSaaSEdicao === "NOVO_PERFIL" && window.novoPerfilTempSaaS) {
        nomePerfil = window.novoPerfilTempSaaS.nome;
        abrev = window.novoPerfilTempSaaS.abreviacao;
        cor = window.novoPerfilTempSaaS.cor;
    } else if (configRegrasGlobal && configRegrasGlobal.Perfis && configRegrasGlobal.Perfis[nomePerfil]) {
        // Preserva metadados visuais se for apenas edição de permissões de um cargo existente
        abrev = configRegrasGlobal.Perfis[nomePerfil].abreviacao || abrev;
        cor = configRegrasGlobal.Perfis[nomePerfil].cor || cor;
    }

    // 2. Coleta o estado exato das chaves estilo iOS
    const isMaster = document.getElementById('chk-perm-master').checked;
    
    const objetoPermissoes = { super_admin: isMaster };
	CATALOGO_PERMISSOES.forEach(p => {
		const chk = document.getElementById(IDS_PERMISSOES_LEGADO[p.chave]);
		objetoPermissoes[p.chave] = isMaster ? false : (chk ? chk.checked : false);
	});

    // 3. Monta o Payload oficial para a rota do banco
    const payloadPerfil = {
        abreviacao: abrev,
        cor: cor,
        descricao: "Criado via Configurações",
        permissoes: objetoPermissoes
    };

    try {
        // Gravando direto na rota oficial multi-tenant: Clubes/${codigo}/sistemas/config/Perfis/NomeDoPerfil
        await database.ref(`${raizBanco}/config/Perfis/${nomePerfil}`).set(payloadPerfil);

        showToast(`Cargo [${nomePerfil}] atualizado com sucesso!`, "success");

        // Atualiza a lista do Selectbox na Gaveta 3
        sincronizarSelectPerfisGaveta3(nomePerfil);
		
		// 🔔 INJEÇÃO AQUI: Garante que o acordeão reflita as novas pílulas imediatamente na tela
        if (typeof atualizarAcordeaoPermissoesSaaS === 'function') {
            atualizarAcordeaoPermissoesSaaS();
        }
		
        // Limpa a memória temporária
        window.novoPerfilTempSaaS = null;

        // Fecha a janela modal
        fecharModalConfig('modal-editar-permissoes');

    } catch (error) {
        console.error("Erro ao salvar perfil no banco:", error);
        showToast("Erro ao gravar permissões no Firebase.", "error");
    }
}

// E. Atualiza o dropdown da Gaveta 3 com os perfis cadastrados no banco
function sincronizarSelectPerfisGaveta3(perfilSelecionar = "") {
    const selectP = document.getElementById('regra-perfil-select');
    if (!selectP) return;

    selectP.innerHTML = "";

    const perfis = Object.assign(
        {
            "Admin": {
                abreviacao: "Admin",
                cor: "#dc3545",
                descricao: "Perfil padrão do sistema",
                permissoes: { super_admin: true }
            }
        },
        (configRegrasGlobal && configRegrasGlobal.Perfis) ? configRegrasGlobal.Perfis : {}
    );

    Object.keys(perfis).forEach(pKey => {
        const opt = document.createElement('option');
        opt.value = pKey;
        opt.textContent = pKey;
        selectP.appendChild(opt);
    });

    if (perfilSelecionar && perfis[perfilSelecionar]) {
        selectP.value = perfilSelecionar;
    }
	
	// 🔔 INJEÇÃO AQUI: Atualiza as pílulas do Acordeão logo após repovoar o dropdown
    if (typeof atualizarAcordeaoPermissoesSaaS === 'function') {
        atualizarAcordeaoPermissoesSaaS();
    }
}


// ABRIR / FECHAR A GAVETA DESLIZANTE DE PERMISSÕES
function toggleGavetaAcordeao() {
    if (navigator.vibrate) navigator.vibrate(20);
    
    const container = document.getElementById('acordeao-permissao');
    if (!container) return;

    // 1. Alterna o estado do acordeão interno
    container.classList.toggle('aberto');

    // 2. Trava Infalível de Altura para Mobile (Ignora atraso de renderização)
    const itemPai = container.closest('.accordion-item'); 
    if (itemPai) {
        const contentPai = itemPai.querySelector('.accordion-content');
        if (contentPai) {
            if (container.classList.contains('aberto')) {
                // Se abriu, libera uma folga gigante de 1000px instantaneamente.
                // Isso elimina qualquer bug de corte, independente da velocidade do celular!
                contentPai.style.maxHeight = "1000px";
            } else {
                // Se fechou, recalcula o tamanho real para não deixar espaço morto no fundo.
                contentPai.style.maxHeight = contentPai.scrollHeight + "px";
            }
        }
    }
}



// ATUALIZAR CONTEÚDO DO ACORDEÃO BASEADO NO PERFIL SELECIONADO (SEM ÍCONES)
function atualizarAcordeaoPermissoesSaaS() {
    const selectPerfil = document.getElementById('regra-perfil-select');
    const resumoTxt = document.getElementById('txt-resumo-permissao');
    const gaveta = document.getElementById('gaveta-pilulas');

    if (!selectPerfil || !resumoTxt || !gaveta) return;

    const perfilSelecionado = selectPerfil.value; 
    gaveta.innerHTML = "";

    // Pega o nó de dados do Firebase
    let dadosPerfil = null;
    if (configRegrasGlobal && configRegrasGlobal.Perfis && configRegrasGlobal.Perfis[perfilSelecionado]) {
        dadosPerfil = configRegrasGlobal.Perfis[perfilSelecionado];
    }

    const permissoes = dadosPerfil ? (dadosPerfil.permissoes || {}) : {};

    // 1. Caso Master/Admin
    if (perfilSelecionado === "Admin" || permissoes.super_admin === true) {
        resumoTxt.innerHTML = `<span style="color:#854d0e; font-weight:600;">Acesso Total</span>`;
        gaveta.innerHTML = `<span class="tag-permissao tag-admin">Acesso Total</span>`;
        return;
    }

    // 2. Mapeamento de Permissões (via catálogo)
	const mapaPermissoes = CATALOGO_PERMISSOES.map(p => ({ chave: p.chave, texto: p.rotulo }));

    const ativas = mapaPermissoes.filter(p => permissoes[p.chave] === true);

    if (ativas.length === 0) {
        // 3. Nenhuma Permissão
        resumoTxt.innerHTML = `<span style="color:#64748b; font-weight:600;">Sem Permissões</span>`;
        gaveta.innerHTML = `<span class="tag-permissao tag-vazia">Sem permissões</span>`;
    } else {
        // 4. Permissões Personalizadas (Sem ícones)
        const qtd = ativas.length;
        const textoQtd = qtd === 1 ? '1 permissão' : `${qtd} permissões`;
        
        resumoTxt.innerHTML = `<span style="color:#0369a1; font-weight:600;">${textoQtd}</span>`;

        ativas.forEach(p => {
            gaveta.innerHTML += `
                <span class="tag-permissao tag-comum">
                    ${p.texto}
                </span>
            `;
        });
    }
}


// EXCLUIR PERFIL SAAS USANDO O ESQUELETO NATIVO DA ARENA (PROMPT-SAAS)
function excluirPerfilSaaS() {
    if (!perfilSaaSEdicao || perfilSaaSEdicao === "Admin") {
        return showToast("O perfil Admin é protegido e não pode ser excluído.", "warning");
    }

    const perfilParaExcluir = perfilSaaSEdicao;

    // 1. Identifica as permissões ativas do perfil
    let permissoesAtivas = [];
    if (configRegrasGlobal && configRegrasGlobal.Perfis && configRegrasGlobal.Perfis[perfilParaExcluir]) {
        const p = configRegrasGlobal.Perfis[perfilParaExcluir].permissoes || {};
        
        if (p.super_admin) {
			permissoesAtivas.push("Acesso Total");
		} else {
			CATALOGO_PERMISSOES.forEach(item => {
				if (p[item.chave]) permissoesAtivas.push(item.rotulo);
			});
		}
    }

    // 2. Monta as <li> alinhadas à esquerda no padrão prompt-saas-item
    let listHtml = "";
    if (permissoesAtivas.length > 0) {
        permissoesAtivas.forEach(perm => {
            listHtml += `<li class="prompt-saas-item"><span class="prompt-saas-bullet">•</span> ${perm}</li>`;
        });
    } else {
        listHtml = `<li class="prompt-saas-item"><span class="prompt-saas-bullet">•</span> Nenhuma permissão atrelada</li>`;
    }

    // 3. Montagem usando a estrutura semântica padrão (Fieldset + Legend + List)
    const msgDetalhada = `
        <div class="prompt-saas-container">
            <fieldset class="prompt-saas-fieldset">
                <legend class="prompt-saas-legend">PERMISSÕES</legend>
                <ul class="prompt-saas-list">
                    ${listHtml}
                </ul>
            </fieldset>

            <p class="prompt-saas-warning">Você tem certeza que deseja excluir o perfil <b>${perfilParaExcluir}</b>?</p>
        </div>
    `;

    showPrompt(
        "Confirmação",
        msgDetalhada,
        async () => {
            try {
                if (navigator.vibrate) navigator.vibrate(40);

                // 1. Remove do Firebase
                await database.ref(`${raizBanco}/config/Perfis/${perfilParaExcluir}`).remove();

                // 2. Notifica o usuário
                showToast(`Perfil [${perfilParaExcluir}] excluído com sucesso!`, "success");

                // 3. Fecha o modal de edição
                fecharModalConfig('modal-editar-permissoes');

                // 4. Repovoa o select, volta para o Admin e atualiza o acordeão
                sincronizarSelectPerfisGaveta3("Admin");

            } catch (error) {
                console.error("Erro ao excluir perfil:", error);
                showToast("Erro ao excluir perfil do banco de dados.", "error");
            }
        }
    );
}


/**
 * ========================================================
 * 10. GAVETA: QUEM PODE AGENDAR (CONTROLE REATIVO)
 * ========================================================
 */
function toggleGavetaQuemPodeAgendar() {
    if (navigator.vibrate) navigator.vibrate(20);
    const cardBox = document.getElementById('box-quem-pode-agendar');
    if (cardBox) cardBox.classList.toggle('aberto');
}

function atualizarBadgeQuemPodeAgendar() {
    const chks = document.querySelectorAll('.chk-agendar-item');
    let marcados = 0;
    chks.forEach(c => { if (c.checked) marcados++; });

    const badge = document.getElementById('lbl-badge-contador-agendar');
    if (badge) {
        if (marcados === 0) {
            badge.textContent = "Nenhum";
            badge.style.background = "rgba(239, 68, 68, 0.12)";
            badge.style.color = "#ef4444";
        } else if (marcados === 1) {
            badge.textContent = "1 liberado";
            badge.style.background = "rgba(46, 139, 87, 0.15)";
            badge.style.color = "var(--cor-primaria, #2E8B57)";
        } else {
            badge.textContent = `${marcados} liberados`;
            badge.style.background = "rgba(46, 139, 87, 0.15)";
            badge.style.color = "var(--cor-primaria, #2E8B57)";
        }
    }
}

function toggleGavetaHorarioNobreSaaS() {
    if (navigator.vibrate) navigator.vibrate(20);
    const cardBox = document.getElementById('box-horario-nobre');
    if (cardBox) cardBox.classList.toggle('aberto');
}

function toggleSwitchHorarioNobreSaaS(isAtivo) {
    if (navigator.vibrate) navigator.vibrate(20);
    const cardBox = document.getElementById('box-horario-nobre');
    if (cardBox) {
        if (isAtivo) cardBox.classList.add('aberto');
        else cardBox.classList.remove('aberto');
    }
    atualizarResumoHorarioNobreSaaS();
}

function atualizarResumoHorarioNobreSaaS() {
    const chkAtivo = document.getElementById('regra-horario-nobre');
    const elIni = document.getElementById('regra-nobre-inicio');
    const elFim = document.getElementById('regra-nobre-fim');
    const el1h = document.getElementById('regra-nobre-apenas-1h');
    const elDuplas = document.getElementById('regra-nobre-apenas-duplas');
    const badge = document.getElementById('lbl-badge-horario-nobre');

    if (!badge || !chkAtivo) return;

    if (!chkAtivo.checked) {
        badge.textContent = 'Desativado';
        badge.style.background = 'rgba(148, 163, 184, 0.18)';
        badge.style.color = '#64748b';
        return;
    }

    let ini = parseInt(elIni?.value || 18, 10);
    let fim = parseInt(elFim?.value || 21, 10);
    if (fim <= ini && elFim) {
        fim = ini + 1;
        elFim.value = String(fim);
    }

    const regrasTxt = [];
    if (el1h?.checked) regrasTxt.push('1h');
    if (elDuplas?.checked) regrasTxt.push('Duplas');
    const sufixo = regrasTxt.length > 0 ? ` • ${regrasTxt.join(' + ')}` : '';

    badge.textContent = `${ini}h–${fim}h${sufixo}`;
    badge.style.background = 'rgba(245, 158, 11, 0.16)';
    badge.style.color = '#b45309';
}

/**
 * ========================================================
 * 10.B. GAVETA: QUEM PODE ARBITRAR (CONTROLE REATIVO)
 * ========================================================
 */
function toggleGavetaQuemPodeArbitrar() {
    if (navigator.vibrate) navigator.vibrate(20);
    const cardBox = document.getElementById('box-quem-pode-arbitrar');
    if (cardBox) cardBox.classList.toggle('aberto');
}

function atualizarBadgeQuemPodeArbitrar() {
    const chks = document.querySelectorAll('.chk-arbitrar-item');
    let marcados = 1; // Árbitros é o padrão nativo e já começa valendo 1

    chks.forEach(c => {
        if (c.checked) marcados++;
    });

    const badge = document.getElementById('lbl-badge-contador-arbitrar');
    if (badge) {
        badge.textContent = marcados === 1 ? "1 liberado" : `${marcados} liberados`;
        badge.style.background = "rgba(46, 139, 87, 0.15)";
        badge.style.color = "var(--cor-primaria, #2E8B57)";
    }
}

/**
 * ========================================================
 * 11. GAVETA: DINÂMICA & CONFIRMAÇÕES (CONTROLE REATIVO)
 * ========================================================
 */
function togglePrazoConfirmacaoSaaS() {
    const switchConfirmacao = document.getElementById('regra-confirmacao-obrig');
    const selectPrazo = document.getElementById('regra-tempo-expirar');

    if (switchConfirmacao && selectPrazo) {
        if (switchConfirmacao.checked) {
            // Liga o dropdown
            selectPrazo.disabled = false;
            selectPrazo.style.opacity = '1';
            selectPrazo.style.cursor = 'pointer';
        } else {
            // Desliga e deixa opaco
            selectPrazo.disabled = true;
            selectPrazo.style.opacity = '0.5';
            selectPrazo.style.cursor = 'not-allowed';
        }
    }
}

function togglePrazoConfirmacaoRankingSaaS(isChecked) {
    const switchConf = document.getElementById('regra-ranking-confirmacao-obrig');
    const selectPrazo = document.getElementById('select-ranking-tempo-expirar');
    const ativo = (typeof isChecked === 'boolean') ? isChecked : (switchConf ? switchConf.checked : false);

    if (selectPrazo) {
        if (ativo) {
            selectPrazo.disabled = false;
            selectPrazo.style.opacity = '1';
            selectPrazo.style.cursor = 'pointer';
        } else {
            selectPrazo.disabled = true;
            selectPrazo.style.opacity = '0.5';
            selectPrazo.style.cursor = 'not-allowed';
        }
    }
}


// ========================================================
// 12. MÓDULO RANKING: PAINEL E CONFIGURAÇÕES DO GESTOR
// ========================================================

/**
 * Abertura e Preenchimento dos Parâmetros do Ranking
 */
function abrirModalConfigRanking() {
    if (!exigirPermissaoPainelSaaS('gestor_torneios')) return;
    if (navigator.vibrate) navigator.vibrate(30);
    console.log("⚡ [Ranking] Acessando painel de configurações do Gestor...");

    const conf = (configRegrasGlobal && configRegrasGlobal.ranking) ? configRegrasGlobal.ranking : {};
    const fin = conf.financeiro || {};
    const pir = conf.piramide || {};
    const bar = conf.barragem || {};
    const gru = conf.grupos || {};
    const sum = conf.sumula || {};

    // ABA 1: Parâmetros Gerais
    document.getElementById('regra-ranking-ativo').checked = conf.ativo !== false;
    document.getElementById('select-ranking-genero').value = conf.divisaoGenero || "separado";
    document.getElementById('saas-ranking-duracao').value = String(conf.duracaoPartida !== undefined ? conf.duracaoPartida : 2);
    document.getElementById('regra-ranking-confirmacao-obrig').checked = conf.confirmacaoObrigatoria === true;
    document.getElementById('select-ranking-tempo-expirar').value = String(conf.horasParaExpirar !== undefined ? conf.horasParaExpirar : 2);
    togglePrazoConfirmacaoRankingSaaS();

    // ⚖️ Carrega as permissões de quem pode arbitrar
    const arbitrarObj = conf.permiteArbitrar || {};
    document.getElementById('regra-arbitrar-gestor').checked = arbitrarObj.Gestor === true;
    document.getElementById('regra-arbitrar-admin').checked = arbitrarObj.Admin === true;
    document.getElementById('regra-arbitrar-professor').checked = arbitrarObj.Professor === true;
    document.getElementById('regra-arbitrar-dev').checked = arbitrarObj.Dev === true;
    atualizarBadgeQuemPodeArbitrar();

    // ABA 2: Tipo de Torneio (Modelo Mestre)
    document.getElementById('select-ranking-modelo').value = conf.calendario?.formatoTorneio || "piramide";

    // Subcampos Pirâmide
    document.getElementById('select-ranking-alcance-tipo').value = pir.alcanceTipo || "linha";
    document.getElementById('select-ranking-limite-posicoes').value = String(pir.limitePosicoes !== undefined ? pir.limitePosicoes : 3);
    document.getElementById('select-ranking-limite-mensal').value = String(pir.limiteMensal !== undefined ? pir.limiteMensal : 4);
    document.getElementById('select-ranking-aceite-minimo').value = String(pir.aceiteMinimo !== undefined ? pir.aceiteMinimo : 2);
    document.getElementById('select-ranking-mecanica-troca').value = pir.mecanicaTroca || "direta";
    document.getElementById('select-ranking-entrada-inscritos').value = pir.entradaInscritos || "fim";

    // Subcampos Barragem
    document.getElementById('select-ranking-barragem-vitoria').value = String(bar.pontosVitoria !== undefined ? bar.pontosVitoria : 3);
    document.getElementById('select-ranking-barragem-derrota').value = String(bar.pontosDerrota !== undefined ? bar.pontosDerrota : 1);
    document.getElementById('select-ranking-barragem-wo').value = String(bar.pontosWO !== undefined ? bar.pontosWO : 0);

    // Subcampos Grupos
	document.getElementById('select-ranking-grupos-fase-inicial').value = gru.faseInicial || "grupos";
    toggleGavetaFaseInicialRankingSaaS();
    document.getElementById('select-ranking-grupos-tamanho').value = String(gru.tamanhoGrupo !== undefined ? gru.tamanhoGrupo : 4);
    document.getElementById('select-ranking-grupos-classificados').value = gru.classificadosGrupo || "2";
	
    // Carrega a ordem dos critérios de desempate
    const desempateObj = gru.criterioDesempateObjeto || {};
    document.getElementById('sel-desempate-games').value = String(desempateObj.Games !== undefined ? desempateObj.Games : 1);
    document.getElementById('sel-desempate-confronto').value = String(desempateObj.Confronto !== undefined ? desempateObj.Confronto : 2);
    document.getElementById('sel-desempate-sorteio').value = String(desempateObj.Sorteio !== undefined ? desempateObj.Sorteio : 3);
    document.getElementById('sel-desempate-sets').value = String(desempateObj.Sets !== undefined ? desempateObj.Sets : 0);
    atualizarPilulaResumoDesempateSaaS();
    
	document.getElementById('select-ranking-grupos-prazo-rodada').value = String(gru.prazoRodada !== undefined ? gru.prazoRodada : 7);
    document.getElementById('select-ranking-grupos-estouro').value = gru.estouroPrazo || "sorteio";

    // ABA 3: Regras de Jogo & Súmula
    document.getElementById('select-ranking-formato-partida').value = sum.formatoPartida || "set_unico_6";
    document.getElementById('select-ranking-decisao-3set').value = sum.decisaoTerceiroSet || "super_tiebreak";
    toggleDecisaoTerceiroSetSaaS();
    document.getElementById('select-ranking-vantagem-games').value = sum.vantagemGames || "com_vantagem";
    
    document.getElementById('select-ranking-max-jogos').value = String(conf.maxJogosSemana !== undefined ? conf.maxJogosSemana : 2);
    document.getElementById('select-ranking-prazo-autoconf').value = String(sum.prazoAutoconf !== undefined ? sum.prazoAutoconf : 24);
    document.getElementById('select-ranking-tolerancia-wo').value = String(sum.toleranciaWO !== undefined ? sum.toleranciaWO : 15);
    document.getElementById('select-ranking-prazo-inatividade').value = String(conf.prazoInatividadeDias !== undefined ? conf.prazoInatividadeDias : 15);

    // ABA 4: Taxa de Inscrição & PIX
    const cobrarTaxa = fin.cobrarTaxa === true;
    document.getElementById('regra-ranking-cobrar-taxa').checked = cobrarTaxa;
    document.getElementById('txt-ranking-valor-taxa').value = fin.valorTaxa || "";
    document.getElementById('txt-ranking-chave-pix').value = fin.chavePix || "";
    document.getElementById('txt-ranking-recebedor-pix').value = fin.recebedorPix || "";

    toggleBlocoFinanceiroRankingSaaS(cobrarTaxa);
    toggleModeloTorneioRankingSaaS();

    // Reset de visualização da sanfona/sidebar
    if (typeof resetarModalRegras === 'function') {
        resetarModalRegras('modal-config-ranking');
    }

    // 🏆 Renderiza a esteira de fases da temporada
    if (typeof renderizarGestaoTemporadaSaaS === 'function') {
        renderizarGestaoTemporadaSaaS();
    }

    // 🚀 PRÉ-CARREGAMENTO SILENCIOSO: Baixa o histórico em segundo plano ao abrir a tela
    if (typeof carregarHistoricoTorneiosSaaS === 'function') {
        carregarHistoricoTorneiosSaaS();
    }

    aplicarTravaParametrosCongeladosSaaS(conf);
	
    abrirModalConfig('modal-config-ranking');
}

/**
 * Controla a exibição deslizante da gaveta de subcampos quando a Fase Inicial for 'Grupos' ou 'Mata-Mata'
 */
function toggleGavetaFaseInicialRankingSaaS() {
    const elFase = document.getElementById('select-ranking-grupos-fase-inicial');
    const drawer = document.getElementById('drawer-grupos-fase-inicial');
    if (!elFase || !drawer) return;

    if (elFase.value === 'grupos') {
        drawer.classList.remove('closed');
    } else {
        drawer.classList.add('closed');
    }
}

/**
 * Alterna abrir/fechar a gaveta do Critério de Desempate
 */
function toggleGavetaDesempateSaaS() {
    const { ehTorneioAtivo } = (typeof obterEstadoTorneioAtivoSaaS === 'function')
        ? obterEstadoTorneioAtivoSaaS()
        : { ehTorneioAtivo: false };
    if (ehTorneioAtivo) return;

    const cardBox = document.getElementById('box-criterio-desempate');
    if (cardBox) cardBox.classList.toggle('aberto');
}

// Memória auxiliar para gerenciar a troca automática (Auto-Swap)
let valorAnteriorDesempateSaaS = {};

/**
 * Gerencia a troca automática sem valores duplicados (Auto-Swap)
 */
function gerenciarTrocaDesempateSaaS(selectAlterado) {
    const idAlterado = selectAlterado.id;
    const novoValor = parseInt(selectAlterado.value, 10);
    const valorAntigo = valorAnteriorDesempateSaaS[idAlterado] !== undefined ? valorAnteriorDesempateSaaS[idAlterado] : 0;

    const todosSelects = document.querySelectorAll('.select-ordem-desempate');

    // Se selecionou uma posição ativa (1º a 4º), troca com quem já estava nela
    if (novoValor > 0) {
        todosSelects.forEach(sel => {
            if (sel.id !== idAlterado && parseInt(sel.value, 10) === novoValor) {
                sel.value = String(valorAntigo);
                valorAnteriorDesempateSaaS[sel.id] = valorAntigo;
            }
        });
    }

    valorAnteriorDesempateSaaS[idAlterado] = novoValor;
    atualizarPilulaResumoDesempateSaaS();
}

/**
 * Recalcula e atualiza o texto da pílula de resumo no topo
 */
function atualizarPilulaResumoDesempateSaaS() {
    const selects = document.querySelectorAll('.select-ordem-desempate');
    const itensAtivos = [];

    selects.forEach(sel => {
        const val = parseInt(sel.value, 10);
        const nomeItem = sel.getAttribute('data-item');

        valorAnteriorDesempateSaaS[sel.id] = val;

        if (val > 0) {
            itensAtivos.push({ ordem: val, nome: nomeItem });
        }
    });

    itensAtivos.sort((a, b) => a.ordem - b.ordem);

    const badge = document.getElementById('lbl-badge-desempate-sequencia');
    if (!badge) return;

    if (itensAtivos.length === 0) {
        badge.textContent = 'Nenhum critério selecionado';
        badge.style.background = '#fee2e2';
        badge.style.color = '#ef4444';
    } else {
        badge.style.background = 'rgba(46, 139, 87, 0.15)';
        badge.style.color = 'var(--cor-primaria, #28a745)';

        const isMobile = window.innerWidth <= 768;
        const textoSequencia = itensAtivos
            .map((item, idx) => isMobile ? item.nome : `${idx + 1}º ${item.nome}`)
            .join(' ➔ ');

        badge.textContent = textoSequencia;
    }
}

/**
 * Controla a exibição condicional dos blocos de modelo e a blindagem das pílulas de gênero
 */
function toggleModeloTorneioRankingSaaS() {
    const selModelo = document.getElementById('select-ranking-modelo');
    const modelo = selModelo ? selModelo.value : 'piramide';
    const selGenero = document.getElementById('select-ranking-genero');
    const divGenero = selGenero ? selGenero.value : 'separado';

    // Vincula a escuta de troca de gênero para reagir em tempo real
    if (selGenero && !selGenero.dataset.boundGenero) {
        selGenero.dataset.boundGenero = 'true';
        selGenero.addEventListener('change', toggleModeloTorneioRankingSaaS);
    }

    const blocoPiramide = document.getElementById('bloco-regras-piramide');
    const blocoBarragem = document.getElementById('bloco-regras-barragem');
    const blocoGrupos = document.getElementById('bloco-regras-grupos');

    if (blocoPiramide) blocoPiramide.style.display = (modelo === 'piramide') ? 'block' : 'none';
    if (blocoBarragem) blocoBarragem.style.display = (modelo === 'barragem') ? 'block' : 'none';
    if (blocoGrupos) blocoGrupos.style.display = (modelo === 'grupos') ? 'block' : 'none';

    // 🛡️ MODO UNIFICADO: Desativa e oculta as pílulas de gênero na Fase 1 e exibe o crachá estático Misto
    const containerPills = document.getElementById('container-pills-categorias');
    const pMasc = document.querySelector('.pilula-check[data-cat="MASCULINO"]');
    const pFem = document.querySelector('.pilula-check[data-cat="FEMININO"]');
    let pMisto = document.getElementById('pilula-badge-misto');

    if (!pMisto && containerPills) {
        pMisto = document.createElement('div');
        pMisto.id = 'pilula-badge-misto';
        pMisto.title = 'Categoria Mista (Gênero Unificado)';
        pMisto.innerHTML = '<i class="material-icons" style="font-size: 16px; color: #2563eb;">wc</i> Misto';
        pMisto.style.cssText = 'display: inline-flex; align-items: center; gap: 5px; padding: 6px 14px; border-radius: 20px; font-size: 12.5px; font-weight: 700; background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; cursor: not-allowed; user-select: none;';
        containerPills.appendChild(pMisto);
    } else if (pMisto) {
        pMisto.innerHTML = '<i class="material-icons" style="font-size: 16px; color: #2563eb;">wc</i> Misto';
        pMisto.style.background = '#eff6ff';
        pMisto.style.color = '#2563eb';
        pMisto.style.border = '1px solid #bfdbfe';
        pMisto.style.cursor = 'not-allowed';
        pMisto.style.pointerEvents = 'auto';
        pMisto.title = 'Categoria Mista (Gênero Unificado)';
    }

    if (pMasc && pFem) {
        if (divGenero === 'unificado') {
            pMasc.style.display = 'none';
            pFem.style.display = 'none';
            pMasc.classList.remove('ativa');
            pFem.classList.remove('ativa');
            const icoM = pMasc.querySelector('.material-icons');
            const icoF = pFem.querySelector('.material-icons');
            if (icoM) icoM.textContent = 'add_circle_outline';
            if (icoF) icoF.textContent = 'add_circle_outline';
            if (pMisto) pMisto.style.display = 'inline-flex';
        } else {
            pMasc.style.display = 'inline-flex';
            pFem.style.display = 'inline-flex';
            if (pMisto) pMisto.style.display = 'none';
        }
    }

    toggleSubAlcanceRankingSaaS();
}

/**
 * Controla a exibição do campo de Decisão do 3º Set
 */
function toggleDecisaoTerceiroSetSaaS() {
    const formato = document.getElementById('select-ranking-formato-partida').value;
    const row3Set = document.getElementById('row-decisao-terceiro-set');
    if (!row3Set) return;

    // Se for "Melhor de 3" (curto ou tradicional), exibe o campo
    if (formato === 'm3_curtos_4' || formato === 'm3_tradicional_6') {
        row3Set.style.display = 'flex';
    } else {
        row3Set.style.display = 'none';
    }
}

/**
 * Controla a exibição do subcampo numérico de limite de posições quando "Fixo por Posições" estiver ativo
 */
function toggleSubAlcanceRankingSaaS() {
    const alcanceTipo = document.getElementById('select-ranking-alcance-tipo').value;
    const rowNumPosicoes = document.getElementById('row-alcance-num-posicoes');
    if (!rowNumPosicoes) return;

    rowNumPosicoes.style.display = (alcanceTipo === 'fixo') ? 'flex' : 'none';
}

/**
 * Controla a visibilidade dos campos de PIX
 */
function toggleBlocoFinanceiroRankingSaaS(isAtivo) {
    const container = document.getElementById('container-financeiro-ranking');
    if (!container) return;
    container.style.display = isAtivo ? 'block' : 'none';
}



/**
 * Gravação Atômica das Regras do Ranking no Firebase
 */
function salvarConfigRankingSaas() {
    if (navigator.vibrate) navigator.vibrate(40); 
	
	const elTolWO = parseInt(document.getElementById('select-ranking-tolerancia-wo').value, 10);
	const elPrazoConf = parseInt(document.getElementById('select-ranking-prazo-autoconf').value, 10);

    const payloadRanking = {
        ativo: document.getElementById('regra-ranking-ativo').checked,
        divisaoGenero: document.getElementById('select-ranking-genero').value,
		duracaoPartida: parseInt(document.getElementById('saas-ranking-duracao').value) || 2,
        confirmacaoObrigatoria: document.getElementById('regra-ranking-confirmacao-obrig').checked,
        horasParaExpirar: parseInt(document.getElementById('select-ranking-tempo-expirar').value) || 2,
        permiteArbitrar: {
            Arbitro: true,
            Gestor: document.getElementById('regra-arbitrar-gestor').checked,
            Admin: document.getElementById('regra-arbitrar-admin').checked,
            Professor: document.getElementById('regra-arbitrar-professor').checked,
            Dev: document.getElementById('regra-arbitrar-dev').checked
        },
        //modeloAtivo: document.getElementById('select-ranking-modelo').value,
        maxJogosSemana: parseInt(document.getElementById('select-ranking-max-jogos').value) || 2,
        prazoInatividadeDias: parseInt(document.getElementById('select-ranking-prazo-inatividade').value) || 15,
        
        piramide: {
            alcanceTipo: document.getElementById('select-ranking-alcance-tipo').value,
            limitePosicoes: parseInt(document.getElementById('select-ranking-limite-posicoes').value) || 3,
            limiteMensal: parseInt(document.getElementById('select-ranking-limite-mensal').value) || 4,
            aceiteMinimo: parseInt(document.getElementById('select-ranking-aceite-minimo').value) || 2,
            mecanicaTroca: document.getElementById('select-ranking-mecanica-troca').value,
            entradaInscritos: document.getElementById('select-ranking-entrada-inscritos').value
        },
        barragem: {
            pontosVitoria: parseInt(document.getElementById('select-ranking-barragem-vitoria').value) || 3,
            pontosDerrota: parseInt(document.getElementById('select-ranking-barragem-derrota').value) || 1,
            pontosWO: parseInt(document.getElementById('select-ranking-barragem-wo').value) || 0
        },
        grupos: {
			faseInicial: document.getElementById('select-ranking-grupos-fase-inicial').value, 
            tamanhoGrupo: parseInt(document.getElementById('select-ranking-grupos-tamanho').value) || 4,
            classificadosGrupo: document.getElementById('select-ranking-grupos-classificados').value,
            criterioDesempateObjeto: {
                Games: parseInt(document.getElementById('sel-desempate-games').value, 10) || 0,
                Confronto: parseInt(document.getElementById('sel-desempate-confronto').value, 10) || 0,
                Sorteio: parseInt(document.getElementById('sel-desempate-sorteio').value, 10) || 0,
                Sets: parseInt(document.getElementById('sel-desempate-sets').value, 10) || 0
            },
            prazoRodada: parseInt(document.getElementById('select-ranking-grupos-prazo-rodada').value) || 7,
            estouroPrazo: document.getElementById('select-ranking-grupos-estouro').value
        },
		sumula: {
			formatoPartida: document.getElementById('select-ranking-formato-partida').value,
			decisaoTerceiroSet: document.getElementById('select-ranking-decisao-3set').value,
			vantagemGames: document.getElementById('select-ranking-vantagem-games').value, 
			prazoAutoconf: isNaN(elPrazoConf) ? 24 : elPrazoConf,
			toleranciaWO: isNaN(elTolWO) ? 15 : elTolWO
		},
        financeiro: {
            cobrarTaxa: document.getElementById('regra-ranking-cobrar-taxa').checked,
            valorTaxa: document.getElementById('txt-ranking-valor-taxa').value.trim(),
            chavePix: document.getElementById('txt-ranking-chave-pix').value.trim(),
            recebedorPix: document.getElementById('txt-ranking-recebedor-pix').value.trim()
        }
    };

    //database.ref(`${raizBanco}/config/ranking`).set(payloadRanking)
	database.ref(`${raizBanco}/config/ranking`).update(payloadRanking)  
        .then(() => {
            showToast("Parâmetros do Ranking salvos com sucesso!", "success");
            //fecharModalConfig('modal-config-ranking');
        })
        .catch(err => {
            console.error("Erro ao salvar regras do ranking:", err);
            showToast("Erro ao gravar dados no Firebase.", "error");
        });
}


function dispararConvitesTemporadaSaaS() {
    if (navigator.vibrate) navigator.vibrate(30); 

    // 1. Lê os convites diretamente da memória RAM mantida pelo core.js (SSOT)
    const dadosConvite = convitesRankingGlobal;

    if (dadosConvite && dadosConvite.status === "aberto") {
        // JÁ EXISTE TEMPORADA ABERTA: Direciona direto para a repescagem sem abrir o modal de escolha de regras
        processarRepescagemNovosAtletasSaaS(dadosConvite);
    } else {
        // NENHUMA TEMPORADA ABERTA: Abre o modal de escolha inicial (Livre / Herdada / Sorteio)
        exibirModalInicialDisparoTemporadaSaaS();
    }
}


// MODAL 1: Escolha Inicial (Primeiro disparo de convites da temporada)
function exibirModalInicialDisparoTemporadaSaaS() {
    // Checa na memória RAM do core.js se o clube já possui atletas cadastrados no Ranking Geral
    const temRankingGeral = (typeof rankingGeralGlobal !== 'undefined' && rankingGeralGlobal) 
        ? Object.values(rankingGeralGlobal).some(arr => Array.isArray(arr) && arr.length > 0)
        : false;

    // Constrói a opção de herança somente se houver histórico no Ranking Geral
    const opcaoHerdadaHTML = temRankingGeral ? `
        <label class="prompt-ranking-card">
            <input type="radio" name="rd_ordem_ranking" value="herdada" class="prompt-ranking-radio">
            <div>
                <strong class="prompt-ranking-title">Herdar Classificação Anterior</strong>
                <span class="prompt-ranking-sub">Usa a posição final da última temporada como ordem de largada (Cabeças de Chave).</span>
            </div>
        </label>
    ` : '';

    const msgHTML = `
        <div class="prompt-ranking-container">
            <p class="prompt-ranking-desc">Você está prestes a abrir as inscrições para uma nova temporada do Ranking. Como deseja organizar a fila inicial?</p>

            <div class="prompt-ranking-options">
                <label class="prompt-ranking-card">
                    <input type="radio" name="rd_ordem_ranking" value="livre" class="prompt-ranking-radio" checked>
                    <div>
                        <strong class="prompt-ranking-title">Inscrição Livre (Estaca Zero)</strong>
                        <span class="prompt-ranking-sub">Quem aceitar o convite primeiro no aplicativo, entra nas primeiras posições da tabela.</span>
                    </div>
                </label>

                ${opcaoHerdadaHTML}

                <label class="prompt-ranking-card">
                    <input type="radio" name="rd_ordem_ranking" value="sorteio" class="prompt-ranking-radio">
                    <div>
                        <strong class="prompt-ranking-title">Sorteio Aleatório</strong>
                        <span class="prompt-ranking-sub">A ordem de largada na tabela/escada será definida via sorteio ao encerrar as inscrições.</span>
                    </div>
                </label>
            </div>
        </div>
    `;

    showPrompt("Disparar Convites da Temporada", msgHTML, () => {
        const radios = document.getElementsByName('rd_ordem_ranking');
        let tipoOrdemEscolhida = 'livre';
        
        for (let r of radios) {
            if (r.checked) {
                tipoOrdemEscolhida = r.value;
                break;
            }
        }
        
        processarDisparoTemporadaFirebase(tipoOrdemEscolhida);
    });
}

/**
 * Valida se a Classe e o Gênero do sócio correspondem às pílulas habilitadas na Fase 1
 */
function atletaPertenceCategoriasHabilitadas(jogador, categoriasHabilitadas) {
    if (!Array.isArray(categoriasHabilitadas) || categoriasHabilitadas.length === 0) {
        return true;
    }

    const classePlayer = (jogador.classe || "").toUpperCase().replace("CLASSE_", "").trim();
    const generoPlayer = (jogador.genero || "").toUpperCase().trim();

    const classesHabilitadas = categoriasHabilitadas
        .filter(c => c.startsWith("CLASSE_") || ["A", "B", "C"].includes(c))
        .map(c => c.replace("CLASSE_", "").trim());

    const generosHabilitados = categoriasHabilitadas
        .filter(c => ["MASCULINO", "FEMININO"].includes(c.toUpperCase()));

    if (classesHabilitadas.length > 0) {
        if (!classePlayer || !classesHabilitadas.includes(classePlayer)) {
            return false;
        }
    }

    if (generosHabilitados.length > 0) {
        if (!generoPlayer || !generosHabilitados.includes(generoPlayer)) {
            return false;
        }
    }

    return true;
}

// REPESCAGEM: Anexa apenas novos inscritos filtrados pela categoria sem re-convidar quem já aceitou ou já está pendente
function processarRepescagemNovosAtletasSaaS(dadosConviteAtual) {
    showToast("Verificando novos atletas no cadastro...", "info");

    const confRanking = (configRegrasGlobal && configRegrasGlobal.ranking) ? configRegrasGlobal.ranking : {};
    const cal = confRanking.calendario || {};
    const categoriasHabilitadas = cal.categoriasHabilitadas || [];
    const inscritosConfirmados = confRanking.inscritosConfirmados || {};

    // 1. Leitura direta da memória RAM (SSOT)
    const todosJogadores = jogadoresGlobal || {};
    const todasTabelas = rankingTabelasGlobal || {};
    const pendentesAtuais = (dadosConviteAtual && dadosConviteAtual.pendentes) ? dadosConviteAtual.pendentes : {};

    // 2. Conjunto de IDs bloqueados para impedir re-convites
    const idsJaBloqueados = new Set();

    // A) 🛡️ TRAVA CHAVE 1: Bloqueia quem já aceitou e está na lista de confirmados (Fase 2)
    Object.keys(inscritosConfirmados).forEach(id => idsJaBloqueados.add(id));

    // B) 🛡️ TRAVA CHAVE 2: Bloqueia quem já está nas tabelas oficiais do torneio (Fase 3+)
    Object.keys(todasTabelas).forEach(categoriaKey => {
        const listaIds = todasTabelas[categoriaKey];
        if (Array.isArray(listaIds)) {
            listaIds.forEach(id => { if (id) idsJaBloqueados.add(id); });
        }
    });

    const novosPendentesUpdate = {};
    let totalNovos = 0;

    // 3. Varre os atletas cadastrados no clube
    Object.keys(todosJogadores).forEach(id => {
        const j = todosJogadores[id];
        if (j && j.participaRanking === true && j.ativo !== false) {
            const jaEstaPendente = pendentesAtuais[id] === true;
            const jaEstaBloqueado = idsJaBloqueados.has(id);

            // Só convida se NÃO estiver pendente E NÃO estiver na lista de bloqueados
            if (!jaEstaPendente && !jaEstaBloqueado) {
                if (atletaPertenceCategoriasHabilitadas(j, categoriasHabilitadas)) {
                    novosPendentesUpdate[id] = true;
                    totalNovos++;
                }
            }
        }
    });

    if (totalNovos === 0) {
        return showToast("Nenhum novo atleta pendente de convite na categoria.", "warning");
    }

    // 4. Atualização atômica exclusiva do nó de pendentes no Firebase
    database.ref(`${raizBanco}/convites_ranking/pendentes`).update(novosPendentesUpdate)
        .then(() => {
            showToast(`Repescagem concluída! ${totalNovos} novo(s) atleta(s) convidado(s).`, "success");
            
            // 🔔 GATILHO DE NOTIFICAÇÃO PUSH (EVENTO 7 - Repescagem)
            if (typeof processarGatilhoPushSaaS === 'function') {
                const nomeTorneioFmt = cal.nomeTorneio || "Torneio Oficial";
                processarGatilhoPushSaaS(Object.keys(novosPendentesUpdate), "", "", "CONVITE_TORNEIO", nomeTorneioFmt);
            }
        })
        .catch((err) => {
            console.error("❌ Erro na repescagem:", err);
            showToast("Erro ao atualizar convites no banco de dados.", "error");
        });
}

function processarDisparoTemporadaFirebase(tipoOrdem) {
    showToast("Buscando atletas inscritos no ranking...", "info");

    const confRanking = (configRegrasGlobal && configRegrasGlobal.ranking) ? configRegrasGlobal.ranking : {};
    const cal = confRanking.calendario || {};
    const categoriasHabilitadas = cal.categoriasHabilitadas || [];

    database.ref(`${raizBanco}/jogadores`).once('value').then((snap) => {
        if (!snap.exists()) {
            showToast("Nenhum jogador encontrado no cadastro do clube.", "warning");
            return;
        }

        const todosJogadores = snap.val();
        const pendentesMap = {};
        let totalInscritos = 0;

        Object.keys(todosJogadores).forEach(id => {
            const j = todosJogadores[id];
            if (j && j.participaRanking === true && j.ativo !== false) {
                if (atletaPertenceCategoriasHabilitadas(j, categoriasHabilitadas)) {
                    pendentesMap[id] = true;
                    totalInscritos++;
                }
            }
        });

        if (totalInscritos === 0) {
            showToast("Nenhum atleta da categoria habilitada possui a opção 'Participa do Ranking' ativa.", "warning");
            return;
        }

        const anoAtual = new Date().getFullYear();
        const temporadaData = {
            temporadaId: `${anoAtual}_T${Date.now()}`, 
            dataAbertura: Date.now(),
            tipoOrdenacao: tipoOrdem,
            status: "aberto",
            pendentes: pendentesMap
        };

        database.ref(`${raizBanco}/convites_ranking`).set(temporadaData).then(() => {
            showToast(`Convites disparados com sucesso para ${totalInscritos} atleta(s) da categoria!`, "success");
            
            // 🔔 GATILHO DE NOTIFICAÇÃO PUSH (EVENTO 7 - Primeiro Disparo)
            if (typeof processarGatilhoPushSaaS === 'function') {
                const nomeTorneioFmt = cal.nomeTorneio || "Torneio Oficial";
                processarGatilhoPushSaaS(Object.keys(pendentesMap), "", "", "CONVITE_TORNEIO", nomeTorneioFmt);
            }
        }).catch((err) => {
            console.error("Erro ao gravar convites:", err);
            showToast("Erro ao gravar convites no banco de dados.", "error");
        });
    }).catch((err) => {
        console.error("Erro na leitura de jogadores:", err);
        showToast("Erro ao acessar a base de atletas.", "error");
    });
}


function solicitarResetRankingSaaS() {
    showToast("Ação de zerar classificação (Será conectada na Etapa 5).", "info");
}


/* ========================================================
   FUNÇÃO AUXILIAR: TRAVA DE SEGURANÇA PARA TORNEIO ATIVO
   ======================================================== */
function aplicarTravaParametrosCongeladosSaaS(confRanking) { 
    // 🎯 FONTE ÚNICA DA VERDADE (SSOT): Consulta direta ao estado centralizado do torneio
    const { ehTorneioAtivo } = (typeof obterEstadoTorneioAtivoSaaS === 'function')
        ? obterEstadoTorneioAtivoSaaS()
        : { ehTorneioAtivo: false }; 

    // Lista dos IDs dos campos sensíveis que devem ser congelados durante a competição
    const idsCamposSensiveis = [
        'select-ranking-genero',
        'select-ranking-alcance-tipo',
        'select-ranking-limite-posicoes',
        'select-ranking-limite-mensal',
        'select-ranking-aceite-minimo',
        'select-ranking-mecanica-troca',
        'select-ranking-entrada-inscritos',
        'select-ranking-barragem-vitoria',
        'select-ranking-barragem-derrota',
        'select-ranking-barragem-wo',
        'select-ranking-grupos-fase-inicial', 
        'select-ranking-grupos-tamanho',
        'select-ranking-grupos-classificados', 
        'box-criterio-desempate',
        'sel-desempate-games',
        'sel-desempate-confronto',
        'sel-desempate-sorteio',
        'sel-desempate-sets',
        'select-ranking-grupos-prazo-rodada',
        'select-ranking-grupos-estouro',
        'select-ranking-formato-partida',
        'select-ranking-decisao-3set',
        'select-ranking-vantagem-games',
        'select-ranking-max-jogos',
        'select-ranking-prazo-autoconf',
        'select-ranking-tolerancia-wo',
        'select-ranking-prazo-inatividade'
    ];

    idsCamposSensiveis.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.disabled = ehTorneioAtivo;
            if (ehTorneioAtivo) {
                el.style.opacity = '0.6';
                el.style.backgroundColor = '#f1f5f9';
                el.style.cursor = 'not-allowed';
            } else {
                el.style.opacity = '';
                el.style.backgroundColor = '';
                el.style.cursor = '';
            }
        }
    });

    // 1. Remove o banner antigo do topo geral, se existir
        const bannerAntigo = document.getElementById('banner-trava-parametros-ranking');
        if (bannerAntigo) {
            bannerAntigo.remove();
        }

        const isMobile = window.innerWidth <= 768;
        const itemsSanfona = document.querySelectorAll('#modal-config-ranking .sanfona-container .accordion-item');

        // 2. Aplica a borda vermelha e o selo discreto exclusivamente nas Abas 1, 2 e 3
        itemsSanfona.forEach((item, idx) => {
            const header = item.querySelector('.accordion-header');
            const deveTravar = ehTorneioAtivo && (idx === 0 || idx === 1 || idx === 2);

            if (deveTravar) {
                if (isMobile) {
                    item.style.setProperty('border', '2px solid #ef4444', 'important');
                    if (header) header.style.removeProperty('border');
                } else {
                    item.style.removeProperty('border');
                    if (header) header.style.setProperty('border', '2px solid #ef4444', 'important');
                }
            } else {
                item.style.removeProperty('border');
                if (header) header.style.removeProperty('border');
            }

            if (idx <= 2) {
                const content = item.querySelector('.accordion-content');
                if (!content) return;

                const inner = content.querySelector('.accordion-content-inner');
                if (inner) {
                    inner.style.paddingTop = ehTorneioAtivo ? '0px' : '';
                }

                let badgeAba = content.querySelector('.badge-trava-aba-conteudo');

                if (ehTorneioAtivo) {
                    if (!badgeAba) {
                        badgeAba = document.createElement('div');
                        badgeAba.className = 'badge-trava-aba-conteudo';
                        badgeAba.style.cssText = 'display: inline-flex; align-items: center; gap: 6px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 6px 12px; margin-top: 16px; margin-bottom: 2px; color: #991b1b; font-size: 12.5px; font-weight: 700;';
                        badgeAba.innerHTML = `
                            <i class="material-icons" style="font-size: 16px; color: #dc2626;">lock</i>
                            <span>Parâmetros Congelados.</span>
                            <span style="position: relative; display: inline-flex; margin-left: 2px;">
                                <span onclick="mostrarAjudaIconeSaaS(event, this, 'As regras operacionais estão travadas durante o torneio ativo. Para alterar, conclua ou zere a temporada.')" title="Ajuda" style="cursor: pointer; display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 50%; background: #fee2e2; border: 1px solid #fca5a5; color: #991b1b; font-size: 11px; font-weight: 800; user-select: none;">?</span>
                            </span>
                        `;
                        content.insertBefore(badgeAba, content.firstChild);
                    } else {
                        badgeAba.style.display = 'inline-flex';
                        badgeAba.style.marginTop = '16px';
                        badgeAba.style.marginBottom = '2px';
                    }
                } else {
                    if (badgeAba) {
                        badgeAba.style.display = 'none';
                    }
                    if (inner) {
                        inner.style.paddingTop = '';
                    }
                }
            }
        });
    }