"use strict";

// ==========================================
// MÓDULO DE AUDITORIA E LOGS (SaaS)
// ==========================================
let logsLocaisCache = [];     // Memória RAM com todos os logs do clube
let logsFiltradosCache = [];  // Memória RAM com a lista filtrada/ordenada na tela
let ordemCrescenteLogs = false; // Padrão: Mais recentes primeiro (Decrescente)

// Estado da Matriz de Filtros (Múltipla Seleção)
let filtrosAtivosAcao = new Set();
let filtrosAtivosTipo = new Set();
let filtrosAtivosReserva = new Set();
let filtrosAtivosJogo = new Set();

let logsCacheInicializado = false;
let promessaSyncLogsEmAndamento = null;

function obterChaveStorageLogsSaaS() {
    const clube = (typeof clubeAtivoId !== 'undefined' && clubeAtivoId) ? clubeAtivoId : 'default';
    return `setpoint_logs_auditoria_${clube}`;
}

function restaurarLogsCacheLocalSaaS() {
    if (logsCacheInicializado && logsLocaisCache.length > 0) return true;
    try {
        const raw = localStorage.getItem(obterChaveStorageLogsSaaS());
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                logsLocaisCache = parsed;
                logsCacheInicializado = true;
                return true;
            }
        }
    } catch (e) {}
    return false;
}

function salvarLogsCacheLocalSaaS(lista) {
    try {
        localStorage.setItem(obterChaveStorageLogsSaaS(), JSON.stringify(lista || []));
    } catch (e) {}
}

function gerarSkeletonTimelineLogsHTML(qtd = 4) {
    let html = '';
    for (let i = 0; i < qtd; i++) {
        html += `
            <div class="timeline-item-saas skeleton-item-log">
                <div class="timeline-dot-saas skeleton-dot-log"></div>
                <div class="timeline-card-saas skeleton-card-log">
                    <div class="skeleton-row-top">
                        <span class="skeleton-shimmer skeleton-pill"></span>
                        <span class="skeleton-shimmer skeleton-date"></span>
                    </div>
                    <div class="skeleton-shimmer skeleton-title"></div>
                    <div class="skeleton-shimmer skeleton-sub"></div>
                </div>
            </div>
        `;
    }
    return html;
}

/**
 * Ponto de Entrada: Abre o modal de logs com abertura instantânea via cache e sync silencioso
 */
async function abrirModuloLogs() {
    if (!exigirPermissaoPainelSaaS('somente_gestor')) return;
    if (navigator.vibrate) navigator.vibrate(30);

    // 1. Atualiza a Pílula com o estilo do Dashboard
    const elRetencao = document.getElementById('txt-dias-retencao-logs');
    if (elRetencao) {
        const dias = (typeof DiasLimpezaLogs !== 'undefined' && DiasLimpezaLogs !== null) ? DiasLimpezaLogs : 15;
        elRetencao.textContent = dias === 0 ? "Faxina: OFF" : `Auto-Faxina: ${dias}d`;
    }

    // 2. Abre a janela modal do sistema
    abrirModalConfig('modal-historico-logs');

    // 3. Se já existe cache na RAM ou no aparelho, exibe em 0 ms; senão, exibe Skeleton Cards dinâmicos
    const temCacheImediato = restaurarLogsCacheLocalSaaS();
    if (temCacheImediato) {
        filtrarLogsReativoSaaS();
    } else {
        const container = document.getElementById('container-timeline-logs');
        if (container) {
            container.innerHTML = gerarSkeletonTimelineLogsHTML(4);
        }
    }

    // 4. Sincroniza com o servidor em segundo plano e re-renderiza apenas se houver mudança
    const assinaturaAntes = JSON.stringify(logsLocaisCache);
    await carregarLogsEExecutarFaxinaSaaS();

    const modalAberto = document.getElementById('modal-historico-logs')?.style.display === 'flex';
    if (modalAberto && (!temCacheImediato || JSON.stringify(logsLocaisCache) !== assinaturaAntes)) {
        filtrarLogsReativoSaaS();
    }
}

/**
 * Motor de Leitura e Auto-Faxina Silenciosa do Histórico via Cloudflare Worker (/logs)
 * Deduplica chamadas concorrentes e roda o PUT de limpeza em background sem travar a UI.
 */
function carregarLogsEExecutarFaxinaSaaS() {
    if (promessaSyncLogsEmAndamento) return promessaSyncLogsEmAndamento;

    promessaSyncLogsEmAndamento = (async () => {
        console.log("📜 [Logs SaaS] Sincronizando histórico...");

        if (!clubeAtivoId || !raizBanco) {
            console.warn("⚠️ [Logs SaaS] Abortado: Clube ativo não identificado.");
            return logsLocaisCache;
        }

        const urlWorkerLogs = "https://setpoint-api.ronaldo-taborda.workers.dev/logs";
        let existenteSha = null;
        let arrayLogsGitHub = null;

        // Dispara leitura do Worker e logs_pendentes do Firebase em paralelo
        const reqWorker = fetch(urlWorkerLogs, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-SetPoint-App": "setpoint-gestor-v2"
            },
            body: JSON.stringify({
                clubeId: clubeAtivoId,
                method: "GET"
            })
        }).then(async (respostaGet) => {
            if (respostaGet.ok) {
                const dadosArquivo = await respostaGet.json();
                existenteSha = dadosArquivo.sha;
                const conteudoDecodificado = decodeURIComponent(escape(atob(dadosArquivo.content)));
                arrayLogsGitHub = JSON.parse(conteudoDecodificado || "[]");
            } else if (respostaGet.status === 404) {
                arrayLogsGitHub = [];
            } else {
                throw new Error(`Status HTTP ${respostaGet.status}`);
            }
        }).catch((err) => {
            console.error("❌ [Logs SaaS] Erro ao conectar ao Worker de Logs:", err);
        });

        let logsPendentesFirebase = [];
        let chavesPendentesLidas = [];
        const reqFirebase = database.ref(`${raizBanco}/logs_pendentes`).once('value').then((snapPendentes) => {
            const objPendentes = snapPendentes.val() || {};
            chavesPendentesLidas = Object.keys(objPendentes);
            logsPendentesFirebase = Object.values(objPendentes);
        }).catch((e) => {
            console.error("❌ [Logs SaaS] Erro ao verificar logs_pendentes no Firebase:", e);
        });

        await Promise.all([reqWorker, reqFirebase]);

        // Fallback seguro se o Worker falhar: aproveita o cache existente + pendentes
        if (arrayLogsGitHub === null) {
            restaurarLogsCacheLocalSaaS();
            arrayLogsGitHub = [...logsLocaisCache];
        }

        let todosOsLogs = [...arrayLogsGitHub, ...logsPendentesFirebase];
        let houveMudancaOuLimpeza = logsPendentesFirebase.length > 0;

        const diasRetencao = (typeof DiasLimpezaLogs !== 'undefined' && DiasLimpezaLogs !== null) ? DiasLimpezaLogs : 15;

        if (diasRetencao > 0 && todosOsLogs.length > 0) {
            const agoraMs = Date.now();
            const limiteMs = diasRetencao * 24 * 60 * 60 * 1000;
            const totalAntes = todosOsLogs.length;

            todosOsLogs = todosOsLogs.filter(log => {
                if ((log.acao || "").toUpperCase().includes('EXCLUSÃO_CONTA')) return true;
                if (!log.timestamp) return true;
                const logMs = new Date(log.timestamp).getTime();
                return (agoraMs - logMs) <= limiteMs;
            });

            if (todosOsLogs.length < totalAntes) {
                houveMudancaOuLimpeza = true;
                console.log(`🧹 [Logs SaaS] Auto-Faxina: ${totalAntes - todosOsLogs.length} registro(s) expirado(s) purgado(s).`);
            }
        }

        logsLocaisCache = todosOsLogs;
        logsCacheInicializado = true;
        salvarLogsCacheLocalSaaS(todosOsLogs);

        // Executa o PUT da faxina/resgate em segundo plano sem bloquear a exibição na tela
        if (houveMudancaOuLimpeza) {
            (async () => {
                try {
                    const payloadString = JSON.stringify(todosOsLogs, null, 2);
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
                                message: `🤖 [SetPoint SaaS] Auto-Faxina / Resgate: Mantidos ${todosOsLogs.length} registro(s) (Retenção: ${diasRetencao}d).`,
                                content: payloadBase64,
                                sha: existenteSha
                            }
                        })
                    });

                    if (respostaPut.ok && chavesPendentesLidas.length > 0) {
                        const updatesLimpeza = {};
                        chavesPendentesLidas.forEach(k => { updatesLimpeza[k] = null; });
                        await database.ref(`${raizBanco}/logs_pendentes`).update(updatesLimpeza);
                    }
                } catch (err) {
                    console.error("❌ [Logs SaaS] Falha ao atualizar histórico limpo no Worker:", err);
                }
            })();
        }

        return logsLocaisCache;
    })().finally(() => {
        promessaSyncLogsEmAndamento = null;
    });

    return promessaSyncLogsEmAndamento;
}

/**
 * Renderizador Mestre da Timeline Feed
 */
function renderizarTimelineLogsSaaS(lista) {
    const container = document.getElementById('container-timeline-logs');
    if (!container) return;

    // Atualiza o contador de registros direto na Barra de Busca
    const contadorInput = document.getElementById('contador-logs-input');
    if (contadorInput) {
        const qtd = lista ? lista.length : 0;
        contadorInput.textContent = `(${qtd})`;
    }

    if (!lista || lista.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; color: #94a3b8; padding: 50px 20px; font-size: 14px;">
                <i class="material-icons" style="font-size: 48px; margin-bottom: 10px; color: #cbd5e1;">content_paste_off</i><br>
                Nenhum registro encontrado para os filtros selecionados.
            </div>
        `;
        return;
    }

    let htmlTimeline = '';

    lista.forEach((log, index) => {
        let tagClasse = 'tag-manual';
        let tagIcone = 'delete';
        let tagTexto = 'Exclusão Manual';
        let corBordaDot = '#dc3545';

        const acaoUpper = (log.acao || "").toUpperCase();

        if (acaoUpper.includes('EXCLUSÃO_CONTA')) {
            tagClasse = 'tag-manual';
            tagIcone = 'person_off';
            tagTexto = 'Exclusão de Conta';
            corBordaDot = '#dc2626';
        } else if (acaoUpper.includes('RECUSA')) {
            tagClasse = 'tag-recusa';
            tagIcone = 'event_busy';
            tagTexto = acaoUpper.includes('CANCELAMENTO') ? 'Recusa de Convite' : 'Recusa (Parcial)';
            corBordaDot = '#f97316';
        } else if (acaoUpper.includes('EXPIRAÇÃO') || acaoUpper.includes('EXPIRADO')) {
            tagClasse = 'tag-expirado';
            tagIcone = 'timer_off';
            tagTexto = 'Expirado por Tempo';
            corBordaDot = '#eab308';
        } else if (acaoUpper.includes('EVIÇÃO') || acaoUpper.includes('PARCIAL')) {
            tagClasse = 'tag-eviccao';
            tagIcone = 'person_remove';
            tagTexto = 'Ajuste de Quórum';
            corBordaDot = '#0284c7';
        } else if (acaoUpper.includes('SISTEMA') || acaoUpper.includes('HISTÓRICO')) {
            tagClasse = 'tag-expirado';
            tagIcone = 'cleaning_services';
            tagTexto = 'Limpeza do Sistema';
            corBordaDot = '#64748b';
        }

        let dataHoraFormatada = log.dataLocal || "";
        if (!dataHoraFormatada && log.timestamp) {
            dataHoraFormatada = new Date(log.timestamp).toLocaleString('pt-BR');
        }

        let htmlJogadoresList = '';
        const confs = log.confirmacoes || {};
        const stringCompletos = log.jogadores_completo || log.jogadores || "";
        const listaNomes = stringCompletos.split(',').map(s => s.trim()).filter(s => s.length > 0);

        if (listaNomes.length > 0) {
            listaNomes.forEach((nomeJogador, idx) => {
                let statusTxt = "Confirmado";
                let statusCor = "#10b981";

                if (acaoUpper.includes('EXCLUSÃO_CONTA')) {
                    statusTxt = "Conta Excluída";
                    statusCor = "#dc2626";
                } else if (idx === 0) {
                    statusTxt = "Organizador (OK)";
                    statusCor = "#10b981";
                } else {
                    Object.keys(confs).forEach(k => {
                        if (k.toUpperCase() === nomeJogador.toUpperCase() || nomeJogador.toUpperCase().includes(k.toUpperCase())) {
                            if (confs[k] === false) {
                                statusTxt = "Pendente / Recusado";
                                statusCor = "#dc3545";
                            }
                        }
                    });
                }

                const escLog = (typeof escapeHtmlSaaS === 'function') ? escapeHtmlSaaS : (s => String(s || ''));
                htmlJogadoresList += `
                    <div class="player-status-item" style="align-items: center;">
                        <span style="flex: 1; text-align: left; padding-right: 12px; line-height: 1.3;">• ${escLog(nomeJogador)}</span>
                        <span style="color: ${statusCor}; font-weight: bold; text-align: right; max-width: 45%; line-height: 1.3;">${statusTxt}</span>
                    </div>
                `;
            });
        } else {
            htmlJogadoresList = `<div style="color: #94a3b8; font-style: italic;">Informação de jogadores não registrada.</div>`;
        }

        const escCard = (typeof escapeHtmlSaaS === 'function') ? escapeHtmlSaaS : (s => String(s || ''));
        htmlTimeline += `
            <div class="timeline-item-saas">
                <div class="timeline-dot-saas" style="border-color: ${corBordaDot};"></div>
                <div class="timeline-card-saas" onclick="toggleCardDetailSaaS(${index})">
                    
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; flex-wrap: wrap; gap: 6px;">
                        <span class="badge-tag ${tagClasse}">
                            <i class="material-icons" style="font-size: 12px;">${tagIcone}</i> ${tagTexto}
                        </span>
                        <span style="font-size: 12px; color: var(--txt-suave, #94a3b8); font-weight: 500;">${escCard(dataHoraFormatada)}</span>
                    </div>

                    <div style="font-weight: 800; font-size: 15px; color: var(--txt-titulo, #1e293b);">
                        ${escCard(log.quadra || 'Quadra')} • ${escCard(log.data || '')} <span style="white-space: nowrap;">(${escCard(log.horario || '')})</span>
                    </div>

                    <div style="font-size: 13px; color: var(--txt-corpo, #475569); margin-top: 4px;">
                        Autor da Ação: <b>${escCard(log.autor || 'Sistema')}</b>
                    </div>

                    <!-- GAVETA EXPANSÍVEL DE DETALHES DA AUDITORIA -->
                    <div id="drawer-log-${index}" class="details-drawer-saas">
                        <p style="margin: 0 0 10px 0; color: #b91c1c; font-size: 13px; line-height: 1.5; background: #fff1f2; padding: 10px; border-radius: 6px; border: 1px solid #fecdd3;">
                            <b>Motivo:</b> ${escCard(log.motivo || 'Sem motivo registrado.')}
                        </p>

                        <div style="font-size: 11px; font-weight: 800; color: var(--txt-suave, #94a3b8); margin-bottom: 6px; letter-spacing: 0.5px;">
                            SITUAÇÃO DOS JOGADORES NO MOMENTO:
                        </div>

                        <div class="player-status-list">
                            ${htmlJogadoresList}
                        </div>
                    </div>

                </div>
            </div>
        `;
    });

    container.innerHTML = htmlTimeline;
}

/**
 * Expande / Recolhe a gaveta interna do card ao clicar
 */
function toggleCardDetailSaaS(index) {
    if (navigator.vibrate) navigator.vibrate(15);
    const drawer = document.getElementById(`drawer-log-${index}`);
    if (drawer) {
        drawer.classList.toggle('visible');
    }
}

/**
 * Filtro Reativo Instantâneo (Funil Acumulativo 'E' Puro)
 */
function filtrarLogsReativoSaaS() {
    const termo = (document.getElementById('busca-logs-input')?.value || "").toLowerCase().trim();

    logsFiltradosCache = logsLocaisCache.filter(log => {
        
        // 1. Filtro Global por Texto
        let passaTexto = true;
        if (termo !== "") {
            const quadra = (log.quadra || "").toLowerCase();
            const autor = (log.autor || "").toLowerCase();
            const motivo = (log.motivo || "").toLowerCase();
            const jogadores = (log.jogadores_completo || log.jogadores || "").toLowerCase();
            const data = (log.data || "").toLowerCase();

            passaTexto = quadra.includes(termo) || autor.includes(termo) || motivo.includes(termo) || jogadores.includes(termo) || data.includes(termo);
        }

        // 2. Filtro: Origem da Ação (Manual / Sistema)
        let passaAcao = true;
        if (filtrosAtivosAcao.size > 0) {
            const origemLog = (log.origem) 
                ? log.origem.toLowerCase() 
                : ((log.autor || "").toLowerCase().includes('sistema') ? 'sistema' : 'manual');

            // Regra E: Deve atender a todas as pílulas de ação selecionadas
            passaAcao = Array.from(filtrosAtivosAcao).every(pill => {
                if (pill === 'MANUAL') return origemLog === 'manual';
                if (pill === 'SISTEMA') return origemLog === 'sistema';
                return true;
            });
        }

        // 3. Filtro: Tipo de Reserva (Ex: '1 HORA' + 'DUPLAS' afunila para Jogos de 1h em Duplas)
        let passaTipo = true;
        if (filtrosAtivosTipo.size > 0) {
            const dur = String(log.duracao || "").toLowerCase();
            const strJogadores = log.jogadores_completo || log.jogadores || "";
            const qtdJogadores = strJogadores.split(',').filter(s => s.trim().length > 0).length;

            // Regra E (Funil): O registro precisa cumprir TODAS as pílulas marcadas nesta aba
            passaTipo = Array.from(filtrosAtivosTipo).every(pill => {
                if (pill === '1 HORA') return dur === '1' || dur.includes('1 hora');
                if (pill === '2 HORAS') return dur === '2' || dur.includes('2 horas');
                if (pill === 'TORNEIO') return dur === '3' || dur.includes('pirâmide') || dur.includes('torneio');
                if (pill === 'DUPLAS') return qtdJogadores === 4;
                return true;
            });
        }

        // 4. Filtro: Status da Reserva
        let passaReserva = true;
        if (filtrosAtivosReserva.size > 0) {
            const st = (log.statusNoMomentoDaExclusao || "").toLowerCase();
            const ac = (log.acao || "").toLowerCase();

            // Regra E: Deve atender a todas as pílulas de reserva selecionadas
            passaReserva = Array.from(filtrosAtivosReserva).every(pill => {
                if (pill === 'CONFIRMADA') return st.includes('confirmada');
                if (pill === 'PENDENTE') return st.includes('pendente');
                if (pill === 'CANCELADA') return st.includes('cancelada');
                if (pill === 'EXCLUÍDA') return ac.includes('exclusão');
                if (pill === 'RECUSADA') return st.includes('recusad') || ac.includes('recusa') || st.includes('expirad');
                return true;
            });
        }

        // 5. Filtro: Status do Jogo
        let passaJogo = true;
        if (filtrosAtivosJogo.size > 0) {
            const st = (log.statusNoMomentoDaExclusao || "").toLowerCase();

            // Regra E: Deve atender a todas as pílulas de jogo selecionadas
            passaJogo = Array.from(filtrosAtivosJogo).every(pill => {
                if (pill === 'CONFIRMADO') return st.includes('confirmado');
                if (pill === 'AGUARDANDO') return st.includes('aguardando');
                if (pill === 'FINALIZADO') return st.includes('finalizado');
                if (pill === 'CANCELADO') return st.includes('cancelado');
                return true;
            });
        }

        // Retorna verdadeiro se o registro passar por todos os funis ativados
        return passaTexto && passaAcao && passaTipo && passaReserva && passaJogo;
    });

    // Ordenação Cronológica
    logsFiltradosCache.sort((a, b) => {
        const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return ordemCrescenteLogs ? (timeA - timeB) : (timeB - timeA);
    });

    renderizarTimelineLogsSaaS(logsFiltradosCache);
}


/* ======================================================== */
/* CONTROLADORES DA INTERFACE (GAVETA DE FILTROS - OPÇÃO 6) */
/* ======================================================== */

/**
 * Abre/Fecha a gaveta principal de filtros
 */
function togglePainelFiltroLogs() {
    const painel = document.getElementById('painel-filtros-logs');
    if (painel) {
        painel.style.display = painel.style.display === 'block' ? 'none' : 'block';
    }
}

/**
 * Alterna as abas dentro do painel (Tipo / Reserva / Jogo)
 */
function showTabFiltrosLogs(num, btnElement) {
    document.querySelectorAll('.tab-content-logs').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tab-btn-logs').forEach(el => el.classList.remove('active'));
    
    const target = document.getElementById('tab-log-' + num);
    if(target) target.classList.add('active');
    if(btnElement) btnElement.classList.add('active');
}

/**
 * Marca ou desmarca a pílula clicada (Permite Múltipla Seleção)
 */
function selecionarPilulaFiltroLogs(elementoClicado, categoria) {
    if (navigator.vibrate) navigator.vibrate(15);
    
    const valorPill = elementoClicado.textContent.trim().toUpperCase();
    const jaEstavaAtivo = elementoClicado.classList.contains('active');

    let conjuntoAlvo = null;
    if (categoria === 'AÇÃO') conjuntoAlvo = filtrosAtivosAcao;
    else if (categoria === 'TIPO') conjuntoAlvo = filtrosAtivosTipo;
    else if (categoria === 'RESERVA') conjuntoAlvo = filtrosAtivosReserva;
    else if (categoria === 'JOGO') conjuntoAlvo = filtrosAtivosJogo;

    if (!conjuntoAlvo) return;

    // Alterna a pílula clicada sem apagar as outras da mesma aba
    if (jaEstavaAtivo) {
        elementoClicado.classList.remove('active');
        conjuntoAlvo.delete(valorPill);
    } else {
        elementoClicado.classList.add('active');
        conjuntoAlvo.add(valorPill);
    }

    filtrarLogsReativoSaaS();
}


/**
 * Alterna a ordem de exibição (Mais Recentes x Mais Antigos)
 */
function alternarOrdenacaoLogsSaaS() {
    if (navigator.vibrate) navigator.vibrate(20);
    ordemCrescenteLogs = !ordemCrescenteLogs;

    const icone = document.getElementById('icone-ordem-logs');
    const txt = document.getElementById('txt-ordem-logs');

    if (ordemCrescenteLogs) {
        if (icone) icone.textContent = "arrow_upward";
        if (txt) txt.textContent = "Mais Antigos";
    } else {
        if (icone) icone.textContent = "swap_vert";
        if (txt) txt.textContent = "Mais Recentes";
    }

    filtrarLogsReativoSaaS();
}

/**
 * Exportador de Relatório de Auditoria em PDF Vetorial / Impressão Corporativa
 */
function exportarLogsPDFSaaS() {
    if (navigator.vibrate) navigator.vibrate(30);

    const listaParaExportar = (typeof logsFiltradosCache !== 'undefined' && logsFiltradosCache.length > 0) 
        ? logsFiltradosCache 
        : logsLocaisCache;

    if (!listaParaExportar || listaParaExportar.length === 0) {
        showToast("Nenhum registro disponível para exportação.", "warning");
        return;
    }

    const nomeClube = document.getElementById('txt-nome-clube')?.textContent || "SetPoint Arena";
    const dataEmissao = new Date().toLocaleString('pt-BR');
    const totalRegistros = listaParaExportar.length;
    
    // Mostra exatamente quais filtros estão sendo exportados
    const todasTags = [
    ...Array.from(filtrosAtivosAcao),
    ...Array.from(filtrosAtivosTipo),
    ...Array.from(filtrosAtivosReserva),
    ...Array.from(filtrosAtivosJogo)
	];
	const tagsMarcadas = todasTags.join(' | ') || "Visão Geral (Todos)";

    // Constrói as linhas da tabela de auditoria
    let linhasTabelaHTML = "";
    listaParaExportar.forEach(log => {
        let tagTexto = "Exclusão Manual";
        const acaoUpper = (log.acao || "").toUpperCase();

        if (acaoUpper.includes('EXCLUSÃO_CONTA')) {
            tagTexto = 'Exclusão de Conta';
        } else if (acaoUpper.includes('RECUSA')) {
            tagTexto = acaoUpper.includes('CANCELAMENTO') ? 'Recusa de Convite' : 'Recusa (Parcial)';
        } else if (acaoUpper.includes('EXPIRAÇÃO') || acaoUpper.includes('EXPIRADO')) {
            tagTexto = 'Expirado por Tempo';
        } else if (acaoUpper.includes('EVIÇÃO')) {
            tagTexto = 'Evição Parcial';
        }

        const escPdf = (typeof escapeHtmlSaaS === 'function') ? escapeHtmlSaaS : (s => String(s || ''));
        const dataLog = escPdf(log.dataLocal || log.timestamp || "-");
        const quadra = escPdf(log.quadra || "Quadra");
        const horario = escPdf(`${log.data || ''} (${log.horario || ''})`);
        const autor = escPdf(log.autor || "Sistema");
        const motivo = escPdf(log.motivo || "Não informado");
        const jogadores = escPdf(log.jogadores_completo || log.jogadores || "-");

        linhasTabelaHTML += `
            <tr>
                <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 11px;">${dataLog}</td>
                <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 11px; font-weight: bold;">${tagTexto}</td>
                <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 11px;"><b>${quadra}</b><br>${horario}</td>
                <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 11px;">${autor}</td>
                <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 11px;">${motivo}<br><small style="color: #64748b;">Jogadores: ${jogadores}</small></td>
            </tr>
        `;
    });

    // Monta o documento impresso/PDF vetorial em janela isolada
    const janelaImpressao = window.open('', '_blank');
    janelaImpressao.document.write(`
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <title>Relatório de Auditoria - ${nomeClube}</title>
            <style>
                body { font-family: 'Helvetica Neue', Arial, sans-serif; padding: 20px; color: #1e293b; }
                .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #2E8B57; padding-bottom: 12px; margin-bottom: 20px; }
                .title { font-size: 20px; font-weight: bold; color: #2E8B57; margin: 0; }
                .sub { font-size: 12px; color: #64748b; margin-top: 4px; }
                .meta-box { background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px 14px; border-radius: 6px; font-size: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; }
                th { background: #f1f5f9; color: #475569; text-align: left; padding: 8px; font-size: 11px; text-transform: uppercase; border-bottom: 2px solid #cbd5e1; }
                @media print {
                    body { padding: 0; }
                    .no-print { display: none; }
                }
            </style>
        </head>
        <body>
            <div class="header">
                <div>
                    <h1 class="title">${nomeClube}</h1>
                    <div class="sub">Relatório de Auditoria e Histórico de Cancelamentos</div>
                </div>
                <div style="text-align: right; font-size: 11px; color: #64748b;">
                    Emissão: <b>${dataEmissao}</b>
                </div>
            </div>

            <div class="meta-box">
                <span>Registros Exportados: <b>${totalRegistros}</b></span>
                <span>Filtros Ativos: <b>${tagsMarcadas}</b></span>
            </div>

            <table>
                <thead>
                    <tr>
                        <th style="width: 14%;">Data/Hora Ação</th>
                        <th style="width: 15%;">Tipo de Ação</th>
                        <th style="width: 20%;">Quadra / Agenda</th>
                        <th style="width: 18%;">Autor</th>
                        <th style="width: 33%;">Motivo & Detalhes</th>
                    </tr>
                </thead>
                <tbody>
                    ${linhasTabelaHTML}
                </tbody>
            </table>

            <script>
                window.onload = function() {
                    window.print();
                };
            </script>
        </body>
        </html>
    `);
    janelaImpressao.document.close();
}

/**
 * Oculta/Exibe o letreiro (Marquee) da barra de pesquisa baseado no foco e digitação
 */
function toggleMarqueeSaaS(valor) {
    const marquee = document.getElementById('marquee-container');
    if (!marquee) return;

    if (valor === 'focus' || valor.trim().length > 0) {
        // Se clicou dentro ou tem texto digitado, esconde a animação
        marquee.style.display = 'none';
    } else {
        // Se tirou o foco e está vazio, volta a animar
        marquee.style.display = 'flex';
    }
}