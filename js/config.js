
"use strict";

// ========================================================
// 1. ESTADO LOCAL DO HUB DE CONFIGURAÇÕES (Memória RAM do Módulo)
// ========================================================
let carrinhoAulas = {};         // Espelho local temporário para edições em lote da Grade de Aulas (SaaS)
let carrinhoDuplas = {};        // Espelho local temporário para edições em lote do Horário de Duplas (SaaS)
let carrinhoTorneios = {};      // Espelho local temporário para edições em lote do Horário de Ranking / Torneios (SaaS)
let carrinhoConvidados = {};    // Espelho local temporário para os parâmetros e regras do Concierge de Convidados (SaaS)
let quadraAulaAtual = '';       // Armazena a string da quadra ativa em edição no submódulo de Aulas
let selecaoLoteAulas = {};      // Rastreador de células selecionadas simultaneamente para atribuição em lote
let quadraDuplaAtual = '';      // Armazena a string da quadra ativa em edição no submódulo de Duplas
let quadraTorneiosAtual = '';   // Armazena a string da quadra ativa em edição no submódulo de Torneios / Ranking
let quadraConvidadosAtual = '';  // Armazena a string da quadra ativa em edição no submódulo de Convidados
let carrinhoDatasEspeciais = {};        // Espelho local das Datas Especiais em edição
let periodoDataEspecialAtivoId = null;  // ID do período selecionado no editor inline
let timerAutoSaveDatasEspeciais = null; // Temporizador de debounce (700ms) do Auto-Save
let diasLimpezaDatasEspeciaisAtual = 7; // Prazo padrão em dias (7, 30 ou 90)
let moduloGradeAutoSaveAtivo = null;    // Identificador da tela ativa ('horario-padrao' | 'aula' | 'duplas' | 'torneios' | 'convidados')
let timerAutoSaveGrades = null;         // Temporizador de debounce (700ms) do Auto-Save unificado

// ========================================================
// CONTROLE DO HUB CENTRAL DE HORÁRIOS & GRADES
// ========================================================

/**
 * Altera de escopo entre as abas originais da tela mestre (Arena / Quadras) 
 */
function mudarEscopoConfig(escopoTarget) {
    if (navigator.vibrate) navigator.vibrate(30);     

    document.getElementById('btn-escopo-arena').classList.remove('ativa');
    document.getElementById('btn-escopo-quadras').classList.remove('ativa');
    document.getElementById(`btn-escopo-${escopoTarget}`).classList.add('ativa');

    document.getElementById('escopo-conteudo-arena').classList.remove('ativa');
    document.getElementById('escopo-conteudo-quadras').classList.remove('ativa');
    document.getElementById(`escopo-conteudo-${escopoTarget}`).classList.add('ativa'); 
}

/**
 * Inicializador dos sub-módulos operacionais
 */
function montarCabecalhoAutoSaveSaaS(headerJanela, temaClasse, icone, titulo, subtitulo, fnVoltar) {
    if (!headerJanela) return;
    headerJanela.classList.remove('tema-datas-especiais', 'tema-padrao', 'tema-aulas', 'tema-duplas', 'tema-convidados', 'tema-torneios');
    if (temaClasse) headerJanela.classList.add(temaClasse);
    headerJanela.innerHTML = `
        <div>
            <h2 style="display:flex; align-items:center; gap:8px; margin:0; font-size:19px;">
                <span class="material-icons">${icone}</span> ${titulo}
            </h2>
            <span style="font-size:12px; opacity:0.9;">${subtitulo}</span>
        </div>
        <div class="de-header-actions">
            <div id="grade-pill-autosave" class="de-pill-autosave salvo">
                <span class="material-icons" id="grade-ico-autosave">cloud_done</span>
                <span id="grade-txt-autosave">Salvo</span>
            </div>
            <button type="button" class="de-btn-icon-header" onclick="${fnVoltar}()" title="Voltar">
                <span class="material-icons">arrow_back</span>
            </button>
        </div>
    `;
}

function abrirSubModulo(moduloKey) {
    if (navigator.vibrate) navigator.vibrate(40); 

    const modalJanela = document.querySelector('.modal-config-janela'); 
    const tabsEscopo = document.querySelector('.config-tabs-escopo');
    const headerJanela = document.querySelector('.modal-config-janela .header-painel');
    const footerJanela = document.querySelector('.config-modal-footer');

    // Zera rodapé em todos os submódulos (padrão Auto-Save sem botões inferiores)
    if (footerJanela) {
        footerJanela.innerHTML = '';
    }

    if (moduloKey === 'horario-padrao') {
        moduloGradeAutoSaveAtivo = 'horario-padrao';
        if (modalJanela) {
            modalJanela.classList.remove('modal-config-janela-fullscreen', 'modal-config-janela-datas-especiais');
            modalJanela.classList.add('modal-config-janela-ampla');
        }
        if (tabsEscopo) tabsEscopo.style.display = 'none';

        montarCabecalhoAutoSaveSaaS(
            headerJanela,
            'tema-padrao',
            'schedule',
            'Horário Padrão',
            'Funcionamento da arena inteira na semana.',
            'fecharTelaGradeIndividualSaaS'
        );
		
        document.getElementById('arena-visao-menu').classList.remove('ativa');
        document.getElementById('arena-visao-horario-padrao').classList.add('ativa');

        buscarHorarioPadraoFirebase();

    } else if (moduloKey === 'datas-especiais') {
        moduloGradeAutoSaveAtivo = null;
        if (modalJanela) {
            modalJanela.classList.remove('modal-config-janela-ampla', 'modal-config-janela-fullscreen');
            modalJanela.classList.add('modal-config-janela-datas-especiais');
        }
        if (tabsEscopo) tabsEscopo.style.display = 'none';

        if (headerJanela) {
            headerJanela.classList.remove('tema-padrao', 'tema-aulas', 'tema-duplas', 'tema-convidados', 'tema-torneios');
            headerJanela.classList.add('tema-datas-especiais');
            headerJanela.innerHTML = `
                <div>
                    <h2 style="display:flex; align-items:center; gap:8px; margin:0; font-size:19px;">
                        <span class="material-icons">holiday_village</span> Datas Especiais
                    </h2>
                    <span style="font-size:12px; opacity:0.9;">Feriados, recessos, festas e intervalos no meio do dia.</span>
                </div>
                <div class="de-header-actions">
                    <div id="de-pill-autosave" class="de-pill-autosave salvo">
                        <span class="material-icons" id="de-ico-autosave">cloud_done</span>
                        <span id="de-txt-autosave">Salvo</span>
                    </div>
                    <button type="button" class="de-btn-icon-header" onclick="fecharTelaDatasEspeciaisSaaS()" title="Voltar">
                        <span class="material-icons">arrow_back</span>
                    </button>
                </div>
            `;
        }

        document.getElementById('arena-visao-menu').classList.remove('ativa');
        document.getElementById('arena-visao-horario-padrao').classList.remove('ativa');
        const visaoDE = document.getElementById('arena-visao-datas-especiais');
        if (visaoDE) visaoDE.classList.add('ativa');

        inicializarModuloDatasEspeciaisSaaS();

    } else if (moduloKey === 'aula') {
        moduloGradeAutoSaveAtivo = 'aula';
        if (modalJanela) {
            modalJanela.classList.remove('modal-config-janela-ampla', 'modal-config-janela-datas-especiais');
            modalJanela.classList.add('modal-config-janela-fullscreen');
        }
        if (tabsEscopo) tabsEscopo.style.display = 'none';

        montarCabecalhoAutoSaveSaaS(
            headerJanela,
            'tema-aulas',
            'sports_tennis',
            'Grade de Aulas',
            'Bloqueios fixos de professores e turmas.',
            'fecharTelaGradeIndividualSaaS'
        );

        document.getElementById('quadras-visao-menu').classList.remove('ativa');
        const visaoAula = document.getElementById('quadras-visao-aula');
        visaoAula.classList.add('ativa');
        visaoAula.style.display = 'flex'; 

        inicializarModuloAulas(); 

    } else if (moduloKey === 'duplas') {
        moduloGradeAutoSaveAtivo = 'duplas';
        if (modalJanela) {
            modalJanela.classList.remove('modal-config-janela-ampla', 'modal-config-janela-datas-especiais');
            modalJanela.classList.add('modal-config-janela-fullscreen');
        }
        if (tabsEscopo) tabsEscopo.style.display = 'none';

        montarCabecalhoAutoSaveSaaS(
            headerJanela,
            'tema-duplas',
            'people',
            'Treino Duplas',
            'Restrições para jogos de 4 sócios.',
            'fecharTelaGradeIndividualSaaS'
        );

        document.getElementById('quadras-visao-menu').classList.remove('ativa');
        const visaoDuplas = document.getElementById('quadras-visao-duplas');
        visaoDuplas.classList.add('ativa');
        visaoDuplas.style.display = 'flex'; 
		
        inicializarModuloDuplas(); 

    } else if (moduloKey === 'torneios') {
        moduloGradeAutoSaveAtivo = 'torneios';
        if (modalJanela) {
            modalJanela.classList.remove('modal-config-janela-ampla', 'modal-config-janela-datas-especiais');
            modalJanela.classList.add('modal-config-janela-fullscreen');
        }
        if (tabsEscopo) tabsEscopo.style.display = 'none';

        montarCabecalhoAutoSaveSaaS(
            headerJanela,
            'tema-torneios',
            'emoji_events',
            'Torneios',
            'Restrições para jogos do Ranking.',
            'fecharTelaGradeIndividualSaaS'
        );

        document.getElementById('quadras-visao-menu').classList.remove('ativa');
        const visaoTorneios = document.getElementById('quadras-visao-torneios');
        if (visaoTorneios) {
            visaoTorneios.classList.add('ativa');
            visaoTorneios.style.display = 'flex'; 
        }

        inicializarModuloTorneios(); 

    } else if (moduloKey === 'convidados') {
        moduloGradeAutoSaveAtivo = 'convidados';
        if (modalJanela) {
            modalJanela.classList.remove('modal-config-janela-ampla', 'modal-config-janela-datas-especiais');
            modalJanela.classList.add('modal-config-janela-fullscreen');
        }
        if (tabsEscopo) tabsEscopo.style.display = 'none';

        montarCabecalhoAutoSaveSaaS(
            headerJanela,
            'tema-convidados',
            'payments',
            'Convidados',
            'Restrições, taxas e chaves PIX.',
            'fecharTelaGradeIndividualSaaS'
        );

        document.getElementById('quadras-visao-menu').classList.remove('ativa');
        const visaoConvidados = document.getElementById('quadras-visao-convidados');
        if (visaoConvidados) {
            visaoConvidados.classList.add('ativa');
            visaoConvidados.style.display = 'flex';  
        }

        inicializarModuloConvidados();

    } else {
        showToast(`Módulo [${moduloKey.toUpperCase()}] será integrado em breve!`, 'info');
    }
}



function executarFechamentoHubGeral() {
    const modalJanela = document.querySelector('.modal-config-janela');
    if (modalJanela) {
        modalJanela.classList.remove('modal-config-janela-ampla');
        modalJanela.classList.remove('modal-config-janela-fullscreen');
        modalJanela.classList.remove('modal-config-janela-datas-especiais');
    }

    const tabsEscopo = document.querySelector('.config-tabs-escopo');
    if (tabsEscopo) tabsEscopo.style.display = 'flex';

    moduloGradeAutoSaveAtivo = null;
    clearTimeout(timerAutoSaveGrades);
    timerAutoSaveGrades = null;

    const headerJanela = document.querySelector('.modal-config-janela .header-painel');
    if (headerJanela) {
        headerJanela.classList.remove('tema-torneios', 'tema-datas-especiais', 'tema-padrao', 'tema-aulas', 'tema-duplas', 'tema-convidados');
        headerJanela.innerHTML = `
            <div>
                <h2>⏱️ Horários & Grades</h2>
                <span style="font-size: 13px; color: #888;">Definição de expedientes e grades de quadras.</span>
            </div>
            <button class="material-icons" style="background:none; border:none; cursor:pointer; color:var(--cor-escura); font-size: 28px;" onclick="fecharModalConfig('modal-horarios')" title="Fechar Janela">arrow_back</button>
        `;
    }

    // Desativa as telas internas e restaura os menus do Hub
    document.getElementById('arena-visao-horario-padrao').classList.remove('ativa');
    const visaoDEFechar = document.getElementById('arena-visao-datas-especiais');
    if (visaoDEFechar) visaoDEFechar.classList.remove('ativa');
    document.getElementById('arena-visao-menu').classList.add('ativa');

    const visaoAula = document.getElementById('quadras-visao-aula');
    if (visaoAula) {
        visaoAula.classList.remove('ativa');
        visaoAula.style.display = 'none'; 
    }

    const visaoDuplas = document.getElementById('quadras-visao-duplas');
    if (visaoDuplas) {
        visaoDuplas.classList.remove('ativa');
        visaoDuplas.style.display = 'none'; 
    }

    const visaoTorneios = document.getElementById('quadras-visao-torneios');
    if (visaoTorneios) {
        visaoTorneios.classList.remove('ativa');
        visaoTorneios.style.display = 'none';
    }
	
	const visaoConvidados = document.getElementById('quadras-visao-convidados');
	if (visaoConvidados) {
		visaoConvidados.classList.remove('ativa');
		visaoConvidados.style.display = 'none';
	}

    const quadrasMenu = document.getElementById('quadras-visao-menu');
    if (quadrasMenu) quadrasMenu.classList.add('ativa');

    const footerJanela = document.querySelector('.config-modal-footer');
    if (footerJanela) {
        footerJanela.classList.remove('layout-duplo');
        footerJanela.innerHTML = '';
    }
   
}

// ========================================================
// MÓDULO OPERACIONAL 1: HORÁRIO PADRÃO (ARENA GERAL)
// ========================================================

function buscarHorarioPadraoFirebase() {
    const tbody = document.getElementById('tbodyHorarioPadraoSaas');
    if (!tbody) return;

    // Estado de Carregamento Limpo e Sem Poluição de Estilos inline
    tbody.innerHTML = `<tr><td colspan="4" class="txt-loading-SaaS" style="text-align: center; color: #64748b; padding: 24px 0;">Buscando parâmetros operacionais...</td></tr>`;

    // ARQUITETURA RESPONSIVA: Aproveita as classes .txt-desktop que já existem no seu CSS
    const diasSemana = {
        1: 'Segunda<span class="txt-desktop">-feira</span>', 
        2: 'Terça<span class="txt-desktop">-feira</span>', 
        3: 'Quarta<span class="txt-desktop">-feira</span>',
        4: 'Quinta<span class="txt-desktop">-feira</span>', 
        5: 'Sexta<span class="txt-desktop">-feira</span>', 
        6: 'Sábado', 
        7: 'Domingo'
    };

    database.ref(`${raizBanco}/config/Horarios/Padrao`).once('value').then((snapshot) => {
        tbody.innerHTML = '';
        const dados = snapshot.val() || {};

        for (let d = 1; d <= 7; d++) {
            const configDia = dados[d] || { status: "aberto", abertura: "06:00", fechamento: "23:00" };
            const tr = document.createElement('tr');
            tr.id = `linha_config_dia_${d}`;
            
            if (configDia.status === 'fechado') {
                tr.className = 'linha-dia-fechada';
            }

            const isFechado = configDia.status === 'fechado';

            tr.innerHTML = `
                <td>${diasSemana[d]}</td>
                <td>
                    <select id="status-SaaS-${d}" class="input-app" style="margin:0; padding:4px 8px; font-size:13px; font-weight:bold; height:32px;" onchange="toggleLinhaHorarioPadrao(${d}, this.value === 'aberto')">
                        <option value="aberto" ${configDia.status === 'aberto' ? 'selected' : ''}>Aberto</option>
                        <option value="fechado" ${configDia.status === 'fechado' ? 'selected' : ''}>Fechado</option>
                    </select>
                </td>
                <td>
                    <input type="time" id="abertura-SaaS-${d}" class="time-input-SaaS" value="${configDia.abertura || '06:00'}" ${isFechado ? 'disabled' : ''} onchange="agendarAutoSaveGradeSaaS('horario-padrao')">
                </td>
                <td>
                    <input type="time" id="fechamento-SaaS-${d}" class="time-input-SaaS" value="${configDia.fechamento || '23:00'}" ${isFechado ? 'disabled' : ''} onchange="agendarAutoSaveGradeSaaS('horario-padrao')">
                </td>
            `;
            tbody.appendChild(tr);
        }
        setStatusAutoSaveGradeSaaS('salvo', 'Salvo');
    }).catch(err => {
        console.error("Erro ao ler horários padrão:", err);
        tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: #dc3545; padding: 16px 0;">Erro ao sincronizar dados operacionais.</td></tr>`;
    });
}

function toggleLinhaHorarioPadrao(dia, isChecked) {
    if (navigator.vibrate) navigator.vibrate(25);
    
    const inputAbertura = document.getElementById(`abertura-SaaS-${dia}`);
    const inputFechamento = document.getElementById(`fechamento-SaaS-${dia}`);
    const grandfather = inputAbertura ? inputAbertura.closest('tr') : null;

    if (isChecked) {
        if (grandfather) grandfather.classList.remove('linha-dia-fechada');
        if (inputAbertura) inputAbertura.disabled = false;
        if (inputFechamento) inputFechamento.disabled = false;
    } else {
        if (grandfather) grandfather.classList.add('linha-dia-fechada');
        if (inputAbertura) inputAbertura.disabled = true;
        if (inputFechamento) inputFechamento.disabled = true;
    }

    agendarAutoSaveGradeSaaS('horario-padrao');
}

// ========================================================
// MOTOR UNIFICADO DE AUTO-SAVE (HORÁRIO PADRÃO E 4 GRADES)
// ========================================================

function setStatusAutoSaveGradeSaaS(tipo, texto) {
    const pill = document.getElementById('grade-pill-autosave');
    const ico = document.getElementById('grade-ico-autosave');
    const txt = document.getElementById('grade-txt-autosave');
    if (!pill || !ico || !txt) return;

    pill.className = `de-pill-autosave ${tipo}`;
    txt.textContent = texto;
    if (tipo === 'salvando') ico.textContent = 'sync';
    else if (tipo === 'alerta') ico.textContent = 'error_outline';
    else ico.textContent = 'cloud_done';
}

function agendarAutoSaveGradeSaaS(moduloAlvo) {
    const modulo = moduloAlvo || moduloGradeAutoSaveAtivo;
    if (!modulo) return;

    clearTimeout(timerAutoSaveGrades);
    setStatusAutoSaveGradeSaaS('salvando', 'Salvando...');

    timerAutoSaveGrades = setTimeout(() => {
        timerAutoSaveGrades = null;
        persistirGradeFirebaseSaaS(modulo);
    }, 700);
}

function persistirHorarioPadraoAutoSaveSaaS() {
    const payload = {};
    let temMadrugada = false;

    for (let d = 1; d <= 7; d++) {
        const selStatus = document.getElementById(`status-SaaS-${d}`);
        const inpAb = document.getElementById(`abertura-SaaS-${d}`);
        const inpFe = document.getElementById(`fechamento-SaaS-${d}`);
        if (!selStatus || !inpAb || !inpFe) return Promise.resolve();

        const isAberto = selStatus.value === 'aberto';
        const abertura = inpAb.value || '06:00';
        const fechamento = inpFe.value || '23:00';

        payload[d] = {
            status: isAberto ? 'aberto' : 'fechado',
            abertura,
            fechamento
        };

        if (isAberto && abertura !== '' && fechamento !== '' && fechamento < abertura) {
            temMadrugada = true;
        }
    }

    return database.ref(`${raizBanco}/config/Horarios/Padrao`).set(payload)
        .then(() => {
            regrasHorariosSaaS = payload;
            if (temMadrugada) {
                setStatusAutoSaveGradeSaaS('salvo', 'Salvo (Madrugada) ✓');
            } else {
                setStatusAutoSaveGradeSaaS('salvo', 'Salvo ✓');
            }
        })
        .catch((err) => {
            console.error('Erro no Auto-Save de Horário Padrão:', err);
            setStatusAutoSaveGradeSaaS('alerta', 'Erro ao salvar');
        });
}

function persistirGradeFirebaseSaaS(moduloAlvo) {
    const modulo = moduloAlvo || moduloGradeAutoSaveAtivo;
    if (!modulo) return Promise.resolve();

    if (modulo === 'horario-padrao') {
        return persistirHorarioPadraoAutoSaveSaaS();
    }
    if (modulo === 'aula') {
        return database.ref(`${raizBanco}/config/Horarios/Aulas`).set(carrinhoAulas)
            .then(() => {
                configAulasGlobal = JSON.parse(JSON.stringify(carrinhoAulas));
                if (typeof atualizarFiltroFantasma === 'function') atualizarFiltroFantasma();
                setStatusAutoSaveGradeSaaS('salvo', 'Salvo ✓');
            })
            .catch((err) => {
                console.error('Erro no Auto-Save de Grade de Aulas:', err);
                setStatusAutoSaveGradeSaaS('alerta', 'Erro ao salvar');
            });
    }
    if (modulo === 'duplas') {
        return database.ref(`${raizBanco}/config/Horarios/Duplas`).set(carrinhoDuplas)
            .then(() => {
                configDuplasGlobal = JSON.parse(JSON.stringify(carrinhoDuplas));
                setStatusAutoSaveGradeSaaS('salvo', 'Salvo ✓');
            })
            .catch((err) => {
                console.error('Erro no Auto-Save de Treino Duplas:', err);
                setStatusAutoSaveGradeSaaS('alerta', 'Erro ao salvar');
            });
    }
    if (modulo === 'torneios') {
        return database.ref(`${raizBanco}/config/Horarios/Torneios`).set(carrinhoTorneios)
            .then(() => {
                configTorneiosGlobal = JSON.parse(JSON.stringify(carrinhoTorneios));
                setStatusAutoSaveGradeSaaS('salvo', 'Salvo ✓');
            })
            .catch((err) => {
                console.error('Erro no Auto-Save de Torneios:', err);
                setStatusAutoSaveGradeSaaS('alerta', 'Erro ao salvar');
            });
    }
    if (modulo === 'convidados') {
        return persistirConvidadosAutoSaveSaaS();
    }
    return Promise.resolve();
}

function fecharTelaGradeIndividualSaaS() {
    if (navigator.vibrate) navigator.vibrate(25);

    const moduloSaindo = moduloGradeAutoSaveAtivo;

    // Se estiver saindo da Grade de Aulas com células marcadas em lote sem atribuir professor
    if (moduloSaindo === 'aula' && typeof selecaoLoteAulas !== 'undefined' && selecaoLoteAulas && Object.keys(selecaoLoteAulas).length > 0) {
        const qtdPendente = Object.keys(selecaoLoteAulas).length;
        showPrompt(
            'Horários Selecionados Pendentes',
            `Você selecionou <b>${qtdPendente} horário(s)</b> em lote, mas ainda não atribuiu um professor.<br><br>Deseja sair e descartar essa seleção?`,
            () => {
                selecaoLoteAulas = {};
                if (typeof atualizarBotaoFabLote === 'function') atualizarBotaoFabLote();
                if (timerAutoSaveGrades) {
                    clearTimeout(timerAutoSaveGrades);
                    timerAutoSaveGrades = null;
                    persistirGradeFirebaseSaaS(moduloSaindo);
                }
                executarFechamentoHubGeral();
            }
        );
        return;
    }

    if (timerAutoSaveGrades) {
        clearTimeout(timerAutoSaveGrades);
        timerAutoSaveGrades = null;
        persistirGradeFirebaseSaaS(moduloSaindo);
    }

    executarFechamentoHubGeral();
}


// ========================================================
// MÓDULO OPERACIONAL 2: GRADE DE AULAS (INDIVIDUAL QUADRAS)
// ========================================================

function inicializarModuloAulas() {
    selecaoLoteAulas = {};
    atualizarBotaoFabLote();

    Promise.all([
        database.ref(`${raizBanco}/config/Quadras`).once('value'),
        database.ref(`${raizBanco}/config/Horarios/Aulas`).once('value')
    ]).then(([snapQuadras, snapAulas]) => {
        const quadrasObj = snapQuadras.val() || {};
        const qtdQuadras = quadrasObj.quantidade || 2;
        const nomesQuadras = quadrasObj.nomes || {};
        
        configAulasGlobal = snapAulas.val() || {};
        carrinhoAulas = JSON.parse(JSON.stringify(configAulasGlobal)); 

        renderizarAbasQuadrasAulas(qtdQuadras, nomesQuadras);

    }).catch(err => {
        console.error("Erro ao carregar módulo de Aulas:", err);
        showToast("Erro ao sincronizar a matriz de aulas.", "error");
    });
}


function renderizarAbasQuadrasAulas(qtd, nomes) {
    const containerPC = document.getElementById('aulas-tabs-quadras-desktop');
    if(containerPC) containerPC.innerHTML = ''; 
    let primeiraQuadra = '';

    for (let i = 1; i <= qtd; i++) {
        // Extração rica e segura do nome da quadra
        const nomeDaQuadra = typeof nomes[i] === 'object' ? (nomes[i].nome || `Quadra ${i}`) : (nomes[i] || `Quadra ${i}`);
        const quadraKey = `Quadra${i}`;
        if (i === 1) primeiraQuadra = quadraKey;

        const btn = document.createElement('button');
        btn.className = 'quadra-pill';
        btn.id = `btn-aula-${quadraKey}`;
        btn.textContent = `Quadra ${i}`;
        btn.onclick = () => selecionarQuadraAulaConfig(quadraKey, nomeDaQuadra);
        
        if(containerPC) containerPC.appendChild(btn);
    }
    
    // 🛡️ LAPIDAÇÃO PREMIUM UX: Ajuste visual cirúrgico para 1 quadra
    const btnMapaGrade = document.querySelector('#quadras-visao-aula .container-titulo-central button');
    
    if (parseInt(qtd) === 1) {
        if (containerPC) containerPC.style.setProperty('display', 'none', 'important');
        if (btnMapaGrade) btnMapaGrade.style.setProperty('display', 'none', 'important');
    } else {
        if (containerPC) containerPC.style.removeProperty('display');
        if (btnMapaGrade) btnMapaGrade.style.removeProperty('display');
    }
    
    // Passagem protegida para a quadra inicial
    const nomeInicial = typeof nomes[1] === 'object' ? (nomes[1].nome || 'Quadra 1') : (nomes[1] || 'Quadra 1');
    selecionarQuadraAulaConfig(primeiraQuadra, nomeInicial);
}





function selecionarQuadraAulaConfig(quadraKey, nomeExibicao) {
    if (navigator.vibrate) navigator.vibrate(20);
    quadraAulaAtual = quadraKey;
    selecaoLoteAulas = {}; 
    atualizarBotaoFabLote();

    document.querySelectorAll('#aulas-tabs-quadras-desktop .quadra-pill').forEach(btn => btn.classList.remove('ativa'));
    const btnAtivo = document.getElementById(`btn-aula-${quadraKey}`);
    if (btnAtivo) btnAtivo.classList.add('ativa');

    const lblMobile = document.getElementById('lbl-quadra-titulo-aulas');
    if (lblMobile) {
        if (nomeExibicao) lblMobile.textContent = nomeExibicao;
        const containerTitulo = lblMobile.closest('.container-titulo-central') || lblMobile.parentElement;
        if (containerTitulo) {
            containerTitulo.onclick = () => abrirMapaUniversal('aula');
        }
    }

    if (!carrinhoAulas[quadraKey]) {
        carrinhoAulas[quadraKey] = { Ativo: false, Grade: {} };
    }

    document.getElementById('chk-aulas-ativas').checked = carrinhoAulas[quadraKey].Ativo === true;
    
    atualizarFiltroFantasma();
    renderizarGradeAulas();
}



// ========================================================
// MOTOR UNIVERSAL: GERENCIADOR DINÂMICO DO MAPA DE QUADRAS
// ========================================================
function abrirMapaUniversal(tipoTela) {
    const grid = document.getElementById('grid-numerico-quadras');
    if (!grid) return;

    if (navigator.vibrate) navigator.vibrate(20);

    const modal = document.getElementById('modal-mapa-quadras');
    const btnGrade = document.getElementById('btn-toggle-grade');
    const btnLista = document.getElementById('btn-toggle-lista');
    const inputBusca = document.getElementById('input-busca-mapa-quadras');

    // BLINDAGEM PREMIUM: Reseta a barra de pesquisa sempre que o modal abre
    if (inputBusca) {
        inputBusca.value = '';
    }

    let quadraAtual, selecionarConfigFn;
    if (tipoTela === 'aula') {
        quadraAtual = quadraAulaAtual;
        selecionarConfigFn = selecionarQuadraAulaConfig;
    } else if (tipoTela === 'duplas') {
        quadraAtual = quadraDuplaAtual;
        selecionarConfigFn = selecionarQuadraDuplaConfig;
    } else if (tipoTela === 'torneios') {
        quadraAtual = quadraTorneiosAtual;
        selecionarConfigFn = selecionarQuadraTorneiosConfig;
    } else if (tipoTela === 'convidados') {
        quadraAtual = quadraConvidadosAtual;
        selecionarConfigFn = selecionarQuadraConvidadosConfig;
    }

    database.ref(`${raizBanco}/config/Quadras`).once('value').then((snapshot) => {
        const configQuadras = snapshot.val() || {};
        const qtdSalva = configQuadras.quantidade || 2;
        const nomesSalvos = configQuadras.nomes || {};

        const atualizarBotoesEestilo = () => {
            grid.innerHTML = '';

            // Captura o valor digitado diretamente da memória RAM
            const termo = inputBusca ? inputBusca.value.toLowerCase().trim() : '';

            // Sincroniza as classes de controle visual do CSS para ocultar/exibir a busca
            if (window.modoVisualizacaoQuadras === 'grade') {
                grid.style.setProperty('grid-template-columns', 'repeat(4, 1fr)', 'important');
                if (modal) {
                    modal.classList.add('modal-modo-grade');
                    modal.classList.remove('modal-modo-lista');
                }
            } else {
                grid.style.setProperty('grid-template-columns', '50px 1fr', 'important');
                if (modal) {
                    modal.classList.add('modal-modo-lista');
                    modal.classList.remove('modal-modo-grade');
                }
            }

            for (let i = 1; i <= qtdSalva; i++) {
                // Tratamento seguro: extrai a string de texto caso a quadra seja um objeto rico
                const nomeQuadra = typeof nomesSalvos[i] === 'object' ? (nomesSalvos[i].nome || `Quadra ${i}`) : (nomesSalvos[i] || `Quadra ${i}`);
                const quadraKey = `Quadra${i}`;

                // ALGORITMO REATIVO: Oculta dinamicamente linhas sem correspondência
                if (window.modoVisualizacaoQuadras === 'lista' && termo !== '') {
                    if (!nomeQuadra.toLowerCase().includes(termo)) {
                        continue; // Salta a renderização sem tocar no Firebase
                    }
                }

                const acaoClique = () => {
                    if (navigator.vibrate) navigator.vibrate(30);
                    selecionarConfigFn(quadraKey, nomeQuadra);
                    fecharModalConfig('modal-mapa-quadras');
                };

                if (window.modoVisualizacaoQuadras === 'grade') {
                    const btnBloco = document.createElement('button');
                    btnBloco.className = 'btn-quadra-grade';
                    btnBloco.style.padding = '12px 5px';
                    btnBloco.style.fontSize = '15px';
                    btnBloco.style.fontWeight = 'bold';
                    btnBloco.style.border = '1px solid #cbd5e1';
                    btnBloco.style.borderRadius = '8px';
                    btnBloco.style.cursor = 'pointer';
                    btnBloco.textContent = i;
                    btnBloco.onclick = acaoClique;

                    if (quadraAtual === quadraKey) {
                        btnBloco.style.backgroundColor = 'var(--cor-primaria)';
                        btnBloco.style.color = 'white';
                        btnBloco.style.borderColor = 'var(--cor-primaria)';
                    } else {
                        btnBloco.style.backgroundColor = '#f8fafc';
                        btnBloco.style.color = '#334155';
                    }
                    grid.appendChild(btnBloco);

                } else {
                    const btnNum = document.createElement('button');
                    btnNum.className = 'btn-quadra-num';
                    btnNum.style.padding = '12px 5px';
                    btnNum.style.fontSize = '15px';
                    btnNum.style.fontWeight = 'bold';
                    btnNum.style.border = '1px solid #cbd5e1';
                    btnNum.style.borderRadius = '8px';
                    btnNum.style.cursor = 'pointer';
                    btnNum.textContent = i;
                    btnNum.onclick = acaoClique;

                    const btnNome = document.createElement('button');
                    btnNome.className = 'btn-quadra-nome';
                    btnNome.style.padding = '12px 12px';
                    btnNome.style.fontSize = '14px';
                    btnNome.style.fontWeight = '500';
                    btnNome.style.border = '1px solid #cbd5e1';
                    btnNome.style.borderRadius = '8px';
                    btnNome.style.cursor = 'pointer';
                    btnNome.style.textAlign = 'left';
                    btnNome.style.whiteSpace = 'nowrap';
                    btnNome.style.overflow = 'hidden';
                    btnNome.style.textOverflow = 'ellipsis';
                    btnNome.textContent = nomeQuadra;
                    btnNome.onclick = acaoClique;

                    if (quadraAtual === quadraKey) {
                        btnNum.style.backgroundColor = 'var(--cor-primaria)';
                        btnNum.style.color = 'white';
                        btnNum.style.borderColor = 'var(--cor-primaria)';
                        btnNome.style.backgroundColor = 'var(--cor-primaria)';
                        btnNome.style.color = 'white';
                        btnNome.style.borderColor = 'var(--cor-primaria)';
                    } else {
                        btnNum.style.backgroundColor = '#f8fafc';
                        btnNum.style.color = '#334155';
                        btnNome.style.backgroundColor = '#f8fafc';
                        btnNome.style.color = '#334155';
                    }

                    grid.appendChild(btnNum);
                    grid.appendChild(btnNome);
                }
            }
        };

        if (window.modoVisualizacaoQuadras === 'grade') {
            if (btnGrade) btnGrade.classList.add('active');
            if (btnLista) btnLista.classList.remove('active');
        } else {
            if (btnLista) btnLista.classList.add('active');
            if (btnGrade) btnGrade.classList.remove('active');
        }

        if (btnGrade) {
            btnGrade.onclick = () => {
                window.modoVisualizacaoQuadras = 'grade';
                btnGrade.classList.add('active');
                if (btnLista) btnLista.classList.remove('active');
                if (inputBusca) inputBusca.value = ''; // Limpa ao voltar para a grade
                atualizarBotoesEestilo();
            };
        }

        if (btnLista) {
            btnLista.onclick = () => {
                window.modoVisualizacaoQuadras = 'lista';
                btnLista.classList.add('active');
                if (btnGrade) btnGrade.classList.remove('active');
                atualizarBotoesEestilo();
            };
        }

        // VITAL: Vincula o ouvinte reativo de digitação sem delay
        if (inputBusca) {
            inputBusca.oninput = () => {
                atualizarBotoesEestilo();
            };
        }

        atualizarBotoesEestilo();
        abrirModalConfig('modal-mapa-quadras');
    });
}



function toggleChaveMestraAulas(isAtivo) {
    carrinhoAulas[quadraAulaAtual].Ativo = isAtivo;
    selecaoLoteAulas = {}; 
    atualizarBotaoFabLote();
    renderizarGradeAulas();
    agendarAutoSaveGradeSaaS('aula');
}


function renderizarGradeAulas() {
    const tbody = document.getElementById('tbodyGradeAulas');
    tbody.innerHTML = '';
    const dadosQuadra = carrinhoAulas[quadraAulaAtual] || { Grade: {} };
    const grade = dadosQuadra.Grade || {};
    const isAtiva = dadosQuadra.Ativo;

    const filtroProf = document.getElementById('filtro-professores-aulas').value;

    const tabelaScroll = document.querySelector('#quadras-visao-aula .tabela-grade-scroll');
    if (tabelaScroll) {
        if (isAtiva) tabelaScroll.classList.remove('tabela-grade-desativada');
        else tabelaScroll.classList.add('tabela-grade-desativada');
    }

    for (let h = 6; h <= 22; h++) {
        const tr = document.createElement('tr');
        const txtHora = `<span class="time-part">${String(h).padStart(2,'0')}:00</span><span class="time-sep"> - </span><span class="time-part">${String(h+1).padStart(2,'0')}:00</span>`;
        
        let tdHoraEsq = document.createElement('td');
        tdHoraEsq.className = 'horario-celula';
        tdHoraEsq.innerHTML = txtHora;
        tr.appendChild(tdHoraEsq);

        for (let d = 1; d <= 7; d++) {
            const td = document.createElement('td');
            const key = `${d}_${h}`;

            let bloqueadoPorHorario = false;
            if (typeof regrasHorariosSaaS !== 'undefined' && regrasHorariosSaaS && regrasHorariosSaaS[d]) {
                const regraDia = regrasHorariosSaaS[d];
                if (regraDia.status === 'fechado') {
                    bloqueadoPorHorario = true;
                } else {
                    const inicio = parseInt(regraDia.abertura?.split(':')[0]) || 6;
                    const fim = parseInt(regraDia.fechamento?.split(':')[0]) || 23;
                    if (h < inicio || h >= fim) bloqueadoPorHorario = true;
                }
            }

            if (bloqueadoPorHorario) {
                td.className = 'celula-bloqueada-padrao';
            } else {
                const profNome = grade[key];

                // 1. Escudo de Duplas e Ranking (quando não houver professor atribuído)
                const duplaExistente = !profNome && (configDuplasGlobal[quadraAulaAtual] && configDuplasGlobal[quadraAulaAtual].Grade && configDuplasGlobal[quadraAulaAtual].Grade[key] === true);
                const rankingExistente = !profNome && (configTorneiosGlobal[quadraAulaAtual] && configTorneiosGlobal[quadraAulaAtual].Grade && configTorneiosGlobal[quadraAulaAtual].Grade[key] === true);

                if (profNome) {
                    td.className = 'celula-aula-atribuida';
                    td.textContent = profNome;

                    if (filtroProf !== 'todos' && profNome !== filtroProf) {
                        td.classList.add('celula-apagada-filtro');
                    }
                    td.onclick = () => alternarSelecaoLote(key, td);
                    td.oncontextmenu = (e) => { 
                        e.preventDefault(); 
                        if(Object.keys(selecaoLoteAulas).length > 0) abrirModalAtribuicaoProfessor(); 
                    };
                } else if (duplaExistente) {
                    td.className = 'celula-duplas-atribuida';
                    td.textContent = 'Dupla';
                    td.style.cursor = 'not-allowed';
                    td.style.setProperty('pointer-events', 'auto', 'important');
                    td.onclick = () => {
                        if (navigator.vibrate) navigator.vibrate(30);
                        showToast(`Horário indisponível: Reservado para Treino de Duplas`, 'warning');
                    };
                } else if (rankingExistente) {
                    td.className = 'celula-torneios-atribuida';
                    td.textContent = 'Ranking';
                    td.style.cursor = 'not-allowed';
                    td.style.setProperty('pointer-events', 'auto', 'important');
                    td.onclick = () => {
                        if (navigator.vibrate) navigator.vibrate(30);
                        showToast(`Horário indisponível: Reservado para Ranking / Torneios`, 'warning');
                    };
                } else if (selecaoLoteAulas[key] === true) {
                    td.className = 'celula-selecionada-lote';
                    td.textContent = ''; 
                    td.onclick = () => alternarSelecaoLote(key, td);
                    td.oncontextmenu = (e) => { 
                        e.preventDefault(); 
                        if(Object.keys(selecaoLoteAulas).length > 0) abrirModalAtribuicaoProfessor(); 
                    };
                } else {
                    td.className = 'celula-livre';
                    td.textContent = '';
                    td.onclick = () => alternarSelecaoLote(key, td);
                    td.oncontextmenu = (e) => { 
                        e.preventDefault(); 
                        if(Object.keys(selecaoLoteAulas).length > 0) abrirModalAtribuicaoProfessor(); 
                    };
                }
            }
            tr.appendChild(td);
        }
        
        let tdHoraDir = document.createElement('td');
        tdHoraDir.className = 'horario-celula';
        tdHoraDir.innerHTML = txtHora;
        tr.appendChild(tdHoraDir);

        tbody.appendChild(tr);
    }
}



function alternarSelecaoLote(key, td) {
    // Bloqueia qualquer ação se a chave mestra das aulas estiver desativada
    if (!carrinhoAulas[quadraAulaAtual] || !carrinhoAulas[quadraAulaAtual].Ativo) return;

    const grade = carrinhoAulas[quadraAulaAtual].Grade || {};

    // 1. CAMINHO DE EXCLUSÃO RÁPIDA: Se a célula já possui um professor, deleta na hora
    if (grade[key]) {
        if (navigator.vibrate) navigator.vibrate(25);
        delete carrinhoAulas[quadraAulaAtual].Grade[key]; // Remove o professor da memória
        
        atualizarFiltroFantasma(); // Atualiza a lista de filtros de professores
        renderizarGradeAulas();    // Repinta a grade atualizada
        agendarAutoSaveGradeSaaS('aula');
        return;
    }

    // 2. CAMINHO DE SELEÇÃO EM LOTE: Se a célula está vazia, joga para o rascunho
    if (navigator.vibrate) navigator.vibrate(20);
    if (selecaoLoteAulas[key] === true) {
        delete selecaoLoteAulas[key];
    } else {
        selecaoLoteAulas[key] = true;
    }
    
    atualizarBotaoFabLote();
    renderizarGradeAulas();
}



function selecionarTudoAulas() {
    if (!carrinhoAulas[quadraAulaAtual] || !carrinhoAulas[quadraAulaAtual].Ativo) return;
    const tbody = document.getElementById('tbodyGradeAulas');
    const filtroProf = document.getElementById('filtro-professores-aulas').value;
    const grade = carrinhoAulas[quadraAulaAtual].Grade || {};

    for (let r = 0; r < tbody.rows.length; r++) {
        const hora = r + 6;
        for (let d = 1; d <= 7; d++) {
            const td = tbody.rows[r].cells[d];
            if (td.classList.contains('celula-livre') || td.classList.contains('celula-aula-atribuida') || td.classList.contains('celula-selecionada-lote')) {
                const key = `${d}_${hora}`;
                
                if (filtroProf !== 'todos') {
                    if (grade[key] === filtroProf || !grade[key]) {
                        selecaoLoteAulas[key] = true;
                    }
                } else {
                    selecaoLoteAulas[key] = true;
                }
            }
        }
    }
    atualizarBotaoFabLote();
    renderizarGradeAulas();
}

function limparTudoAulas() {
    if (!carrinhoAulas[quadraAulaAtual] || !carrinhoAulas[quadraAulaAtual].Ativo) return;
    const tbody = document.getElementById('tbodyGradeAulas');
    const filtroProf = document.getElementById('filtro-professores-aulas').value;
    const grade = carrinhoAulas[quadraAulaAtual].Grade || {};

    for (let r = 0; r < tbody.rows.length; r++) {
        const hora = r + 6;
        for (let d = 1; d <= 7; d++) {
            const key = `${d}_${hora}`;
            if (selecaoLoteAulas[key] === true) {
                delete selecaoLoteAulas[key];
            } else if (filtroProf === 'todos') {
                delete grade[key];
            } else if (grade[key] === filtroProf) {
                delete grade[key];
            }
        }
    }
    atualizarBotaoFabLote();
    renderizarGradeAulas();
    agendarAutoSaveGradeSaaS('aula');
}

function atualizarBotaoFabLote() {
    const fab = document.getElementById('fab-atribuir-professor');
    if (!fab) return;

    const qtd = Object.keys(selecaoLoteAulas).length;
    if (qtd > 0) {
        document.getElementById('fab-qtd-selecionada').textContent = `+${qtd}`;
        fab.style.display = 'flex';
    } else {
        fab.style.display = 'none';
    }
}

function abrirModalAtribuicaoProfessor() {
    if (navigator.vibrate) navigator.vibrate(30);
    carregarProfessoresAtribuicao();
    abrirModalConfig('modalAtribuirProfessor');
}

function fecharModalAtribuicao() {
    fecharModalConfig('modalAtribuirProfessor');
}

function confirmarAtribuicaoProfessor() {
    const profSelecionado = document.getElementById('select-atribuir-professor').value;
    
    if (navigator.vibrate) navigator.vibrate(40);
    
    if (!carrinhoAulas[quadraAulaAtual].Grade) {
        carrinhoAulas[quadraAulaAtual].Grade = {};
    }

    Object.keys(selecaoLoteAulas).forEach(key => {
        if (profSelecionado === "") {
            delete carrinhoAulas[quadraAulaAtual].Grade[key];
        } else {
            carrinhoAulas[quadraAulaAtual].Grade[key] = profSelecionado;
        }
    });

    selecaoLoteAulas = {};
    atualizarBotaoFabLote();
    fecharModalAtribuicao();
    atualizarFiltroFantasma();
    renderizarGradeAulas(); 
    agendarAutoSaveGradeSaaS('aula');
}

function carregarProfessoresAtribuicao() {
    database.ref(`${raizBanco}/jogadores`).once('value').then(snap => {
        const jogs = snap.val() || {};
        const sel = document.getElementById('select-atribuir-professor');
        if (!sel) return;
        
        // Restaura o placeholder original do seu APK de ontem
        sel.innerHTML = '<option value="">Selecione o professor...</option>';
        
        Object.keys(jogs).forEach(key => {
            const j = jogs[key];
            if (j.perfis && j.perfis['Professor'] === true) {
                const primeiroNome = j.apelido ? j.apelido.split(' ')[0] : j.nomeCompleto.split(' ')[0];
                sel.innerHTML += `<option value="${primeiroNome}">${j.nomeCompleto}</option>`;
            }
        });
    }).catch(e => console.error("Erro ao carregar professores: ", e));
}

function atualizarFiltroFantasma() {
    const selectFiltro = document.getElementById('filtro-professores-aulas');
    if (!selectFiltro) return;

    const valorVelho = selectFiltro.value;
    selectFiltro.innerHTML = `<option value="todos">Todos</option>`;

    const grade = carrinhoAulas[quadraAulaAtual]?.Grade || {};
    const professoresListados = new Set();

    Object.keys(grade).forEach(k => {
        if (grade[k]) professoresListados.add(grade[k]);
    });

    professoresListados.forEach(prof => {
        const opt = document.createElement('option');
        opt.value = prof;
        opt.textContent = prof;
        selectFiltro.appendChild(opt);
    });

    if (professoresListados.has(valorVelho)) {
        selectFiltro.value = valorVelho;
    } else {
        selectFiltro.value = 'todos';
    }
}

function aplicarFiltroProfessoresAulas(valor) {
    selecaoLoteAulas = {};
    atualizarBotaoFabLote();
    renderizarGradeAulas();
}


// ========================================================
// INOVAÇÃO COMPLETA: MÓDULO HORÁRIO DE DUPLAS (SSOT)
// ========================================================

function inicializarModuloDuplas() {
    Promise.all([
        database.ref(`${raizBanco}/config/Quadras`).once('value'),
        database.ref(`${raizBanco}/config/Horarios/Duplas`).once('value')
    ]).then(([snapQuadras, snapDuplas]) => {
        const quadrasObj = snapQuadras.val() || {};
        const qtdQuadras = quadrasObj.quantidade || 2;
        const nomesQuadras = quadrasObj.nomes || {};
        
        configDuplasGlobal = snapDuplas.val() || {};
        carrinhoDuplas = JSON.parse(JSON.stringify(configDuplasGlobal)); 

        renderizarAbasQuadrasDuplas(qtdQuadras, nomesQuadras);

    }).catch(err => {
        console.error("Erro ao carregar módulo de Duplas:", err);
        showToast("Erro ao sincronizar os dados de Duplas.", "error");
    });
}


function renderizarAbasQuadrasDuplas(qtd, nomes) {
    const containerPC = document.getElementById('duplas-tabs-quadras-desktop');
    if(containerPC) containerPC.innerHTML = '';
    let primeiraQuadra = '';

    for (let i = 1; i <= qtd; i++) {
        // Extração rica e segura do nome da quadra (suporta os novos objetos salvos ontem)
        const nomeDaQuadra = typeof nomes[i] === 'object' ? (nomes[i].nome || `Quadra ${i}`) : (nomes[i] || `Quadra ${i}`);
        const quadraKey = `Quadra${i}`;
        if (i === 1) primeiraQuadra = quadraKey;

        const btn = document.createElement('button');
        btn.className = 'quadra-pill';
        btn.id = `btn-dupla-${quadraKey}`;
        
        btn.textContent = `Quadra ${i}`;
        
        btn.onclick = () => selecionarQuadraDuplaConfig(quadraKey, nomeDaQuadra);
        
        if(containerPC) containerPC.appendChild(btn);
    }
    
    // 🛡️ LAPIDAÇÃO PREMIUM UX: Ajuste visual cirúrgico para 1 quadra
    const btnMapaDuplas = document.querySelector('#quadras-visao-duplas .container-titulo-central button');
    
    if (parseInt(qtd) === 1) {
        if(containerPC) containerPC.style.setProperty('display', 'none', 'important');
        if(btnMapaDuplas) btnMapaDuplas.style.setProperty('display', 'none', 'important');
    } else {
        if(containerPC) containerPC.style.removeProperty('display');
        if(btnMapaDuplas) btnMapaDuplas.style.removeProperty('display');
    }
    
    // Passagem protegida para a quadra inicial
    const nomeInicial = typeof nomes[1] === 'object' ? (nomes[1].nome || 'Quadra 1') : (nomes[1] || 'Quadra 1');
    selecionarQuadraDuplaConfig(primeiraQuadra, nomeInicial);
}



function selecionarQuadraDuplaConfig(quadraKey, nomeExibicao) {
    if (navigator.vibrate) navigator.vibrate(20);
    quadraDuplaAtual = quadraKey;

    document.querySelectorAll('#duplas-tabs-quadras-desktop .quadra-pill').forEach(btn => btn.classList.remove('ativa'));
    const btnAtivo = document.getElementById(`btn-dupla-${quadraKey}`);
    if (btnAtivo) btnAtivo.classList.add('ativa');

    const lblMobile = document.getElementById('lbl-quadra-titulo-duplas');
    if (lblMobile) {
        if (nomeExibicao) lblMobile.textContent = nomeExibicao;
        const containerTitulo = lblMobile.closest('.container-titulo-central') || lblMobile.parentElement;
        if (containerTitulo) {
            containerTitulo.onclick = () => abrirMapaUniversal('duplas');
        }
    }

    if (!carrinhoDuplas[quadraKey]) {
        carrinhoDuplas[quadraKey] = { Ativo: false, Grade: {} };
    }
	// 🛡️ GARANTIA DA PROPRIEDADE: Se a quadra veio do Firebase sem a caixinha Grade, injeta ela vazia para evitar o erro de undefined no clique
    if (!carrinhoDuplas[quadraKey].Grade) {
        carrinhoDuplas[quadraKey].Grade = {};
    }

    document.getElementById('chk-duplas-ativas').checked = carrinhoDuplas[quadraKey].Ativo === true;
    
    renderizarGradeDuplas();
}

function toggleChaveMestraDuplas(isAtivo) {
    carrinhoDuplas[quadraDuplaAtual].Ativo = isAtivo;
    renderizarGradeDuplas();
    agendarAutoSaveGradeSaaS('duplas');
}

function renderizarGradeDuplas() {
    const tbody = document.getElementById('tbodyGradeDuplas');
    tbody.innerHTML = '';
    const dadosQuadra = carrinhoDuplas[quadraDuplaAtual] || { Grade: {} };
    const grade = dadosQuadra.Grade || {};
    const isAtiva = dadosQuadra.Ativo;

    const tabelaScroll = document.querySelector('#quadras-visao-duplas .tabela-grade-scroll');
    if (tabelaScroll) {
        if (isAtiva) tabelaScroll.classList.remove('tabela-grade-desativada');
        else tabelaScroll.classList.add('tabela-grade-desativada');
    }

    for (let h = 6; h <= 22; h++) {
        const tr = document.createElement('tr');
        const txtHora = `<span class="time-part">${String(h).padStart(2,'0')}:00</span><span class="time-sep ="> - </span><span class="time-part">${String(h+1).padStart(2,'0')}:00</span>`;
        
        let tdHoraEsq = document.createElement('td');
        tdHoraEsq.className = 'horario-celula';
        tdHoraEsq.innerHTML = txtHora;
        tr.appendChild(tdHoraEsq);

        for (let d = 1; d <= 7; d++) {
            const td = document.createElement('td');
            const key = `${d}_${h}`;

            // 1. ESCUDO DO HORÁRIO PADRÃO (FUNCIONAMENTO DA ARENA)
            let bloqueadoPorHorario = false;
            if (typeof regrasHorariosSaaS !== 'undefined' && regrasHorariosSaaS[d]) {
                const regraDia = regrasHorariosSaaS[d];
                if (regraDia.status === 'fechado') {
                    td.className = 'celula-bloqueada-padrao'; // Salvaguarda
                    bloqueadoPorHorario = true;
                } else {
                    const inicio = parseInt(regraDia.abertura?.split(':')[0]) || 6;
                    const fim = parseInt(regraDia.fechamento?.split(':')[0]) || 23;
                    if (h < inicio || h >= fim) bloqueadoPorHorario = true;
                }
            }

            if (bloqueadoPorHorario) {
                td.className = 'celula-bloqueada-padrao';
            } else {
                // 2. INOVAÇÃO: ESCUDO ANTICONFLITO DA GRADE DE AULAS
                const aulaExistente = (configAulasGlobal[quadraDuplaAtual] && configAulasGlobal[quadraDuplaAtual].Grade) ? configAulasGlobal[quadraDuplaAtual].Grade[key] : null;

                // 2.5. ESCUDO ANTICONFLITO DE HORÁRIO DE RANKING / TORNEIOS
                const rankingExistente = (configTorneiosGlobal[quadraDuplaAtual] && configTorneiosGlobal[quadraDuplaAtual].Grade && configTorneiosGlobal[quadraDuplaAtual].Grade[key] === true);

                if (aulaExistente) {
                    td.className = 'celula-aula';
                    td.textContent = 'Aula'; 
                    td.style.cursor = 'not-allowed';
                    
                    // FORÇA O NAVEGADOR A ESCUTAR O CLICK EXCLUSIVAMENTE NESSA CÉLULA DE AULA
                    td.style.setProperty('pointer-events', 'auto', 'important');

                    td.onclick = () => {
                        if (navigator.vibrate) navigator.vibrate(30);
                        showToast(`Horário indisponível: Aula com o Professor ${aulaExistente}`, 'warning');
                    };
                } else if (rankingExistente) {
                    td.className = 'celula-torneios-atribuida';
                    td.textContent = 'Ranking'; 
                    td.style.cursor = 'not-allowed';
                    td.style.setProperty('pointer-events', 'auto', 'important');

                    td.onclick = () => {
                        if (navigator.vibrate) navigator.vibrate(30);
                        showToast(`Horário indisponível: Reservado para Ranking / Torneios`, 'warning');
                    };
                } else {
                    // 3. ESTADO NORMAL DA CÉLULA (LIVRE OU ATIVA PARA DUPLAS)
                    if (grade[key] === true) {
                        td.className = 'celula-duplas-atribuida'; 
                        td.textContent = 'Dupla';
                    } else {
                        td.className = 'celula-livre';
                        td.textContent = '';
                    }

                    // CLIQUE DIRETO (TOGGLE LIGA/DESLIGA)
                    td.onclick = () => {
                        if (!carrinhoDuplas[quadraDuplaAtual].Ativo) return;
                        if (navigator.vibrate) navigator.vibrate(25);

                        // 🛡️ A LINHA MÁGICA: Recria a Grade vazia se o Firebase tiver apagado
                        if (!carrinhoDuplas[quadraDuplaAtual].Grade) carrinhoDuplas[quadraDuplaAtual].Grade = {};

                        if (carrinhoDuplas[quadraDuplaAtual].Grade[key] === true) {
                            delete carrinhoDuplas[quadraDuplaAtual].Grade[key];
                        } else {
                            carrinhoDuplas[quadraDuplaAtual].Grade[key] = true; 
                        }
                        renderizarGradeDuplas();
                        agendarAutoSaveGradeSaaS('duplas');
                    };
                }
            }
            tr.appendChild(td);
        }
        
        let tdHoraDir = document.createElement('td');
        tdHoraDir.className = 'horario-celula';
        tdHoraDir.innerHTML = txtHora;
        tr.appendChild(tdHoraDir);

        tbody.appendChild(tr);
    }
}


function selecionarTudoDuplas() {
    if (!carrinhoDuplas[quadraDuplaAtual] || !carrinhoDuplas[quadraDuplaAtual].Ativo) return;
    
    // 🛡️ PROTEÇÃO: Recria a Grade para evitar o erro de 'undefined'
    if (!carrinhoDuplas[quadraDuplaAtual].Grade) carrinhoDuplas[quadraDuplaAtual].Grade = {};
    
    const tbody = document.getElementById('tbodyGradeDuplas');
    
    for (let r = 0; r < tbody.rows.length; r++) {
        const hora = r + 6;
        for (let d = 1; d <= 7; d++) {
            const td = tbody.rows[r].cells[d];
            if (td.classList.contains('celula-livre')) {
                const key = `${d}_${hora}`;
                carrinhoDuplas[quadraDuplaAtual].Grade[key] = true;
            }
        }
    }
    renderizarGradeDuplas();
    agendarAutoSaveGradeSaaS('duplas');
}


function limparTudoDuplas() {
    if (!carrinhoDuplas[quadraDuplaAtual] || !carrinhoDuplas[quadraDuplaAtual].Ativo) return;
    carrinhoDuplas[quadraDuplaAtual].Grade = {};
    renderizarGradeDuplas();
    agendarAutoSaveGradeSaaS('duplas');
}


// ========================================================
// INOVAÇÃO COMPLETA: MÓDULO HORÁRIO DE RANKING / TORNEIOS (SSOT)
// ========================================================

function inicializarModuloTorneios() {
    Promise.all([
        database.ref(`${raizBanco}/config/Quadras`).once('value'),
        database.ref(`${raizBanco}/config/Horarios/Torneios`).once('value')
    ]).then(([snapQuadras, snapTorneios]) => {
        const quadrasObj = snapQuadras.val() || {};
        const qtdQuadras = quadrasObj.quantidade || 2;
        const nomesQuadras = quadrasObj.nomes || {};
        
        configTorneiosGlobal = snapTorneios.val() || {};
        carrinhoTorneios = JSON.parse(JSON.stringify(configTorneiosGlobal)); 

        renderizarAbasQuadrasTorneios(qtdQuadras, nomesQuadras);

    }).catch(err => {
        console.error("Erro ao carregar módulo de Torneios:", err);
        showToast("Erro ao sincronizar os dados de Torneios.", "error");
    });
}

function renderizarAbasQuadrasTorneios(qtd, nomes) {
    const containerPC = document.getElementById('torneios-tabs-quadras-desktop');
    if (containerPC) containerPC.innerHTML = '';
    let primeiraQuadra = '';

    for (let i = 1; i <= qtd; i++) {
        const nomeDaQuadra = typeof nomes[i] === 'object' ? (nomes[i].nome || `Quadra ${i}`) : (nomes[i] || `Quadra ${i}`);
        const quadraKey = `Quadra${i}`;
        if (i === 1) primeiraQuadra = quadraKey;

        const btn = document.createElement('button');
        btn.className = 'quadra-pill';
        btn.id = `btn-torneio-${quadraKey}`;
        btn.textContent = `Quadra ${i}`;
        btn.onclick = () => selecionarQuadraTorneiosConfig(quadraKey, nomeDaQuadra);
        
        if (containerPC) containerPC.appendChild(btn);
    }
    
    const btnMapaTorneios = document.querySelector('#quadras-visao-torneios .container-titulo-central button');
    
    if (parseInt(qtd) === 1) {
        if (containerPC) containerPC.style.setProperty('display', 'none', 'important');
        if (btnMapaTorneios) btnMapaTorneios.style.setProperty('display', 'none', 'important');
    } else {
        if (containerPC) containerPC.style.removeProperty('display');
        if (btnMapaTorneios) btnMapaTorneios.style.removeProperty('display');
    }
    
    const nomeInicial = typeof nomes[1] === 'object' ? (nomes[1].nome || 'Quadra 1') : (nomes[1] || 'Quadra 1');
    selecionarQuadraTorneiosConfig(primeiraQuadra, nomeInicial);
}

function selecionarQuadraTorneiosConfig(quadraKey, nomeExibicao) {
    if (navigator.vibrate) navigator.vibrate(20);
    quadraTorneiosAtual = quadraKey;

    document.querySelectorAll('#torneios-tabs-quadras-desktop .quadra-pill').forEach(btn => btn.classList.remove('ativa'));
    const btnAtivo = document.getElementById(`btn-torneio-${quadraKey}`);
    if (btnAtivo) btnAtivo.classList.add('ativa');

    const lblMobile = document.getElementById('lbl-quadra-titulo-torneios');
    if (lblMobile) {
        if (nomeExibicao) lblMobile.textContent = nomeExibicao;
        const containerTitulo = lblMobile.closest('.container-titulo-central') || lblMobile.parentElement;
        if (containerTitulo) {
            containerTitulo.onclick = () => abrirMapaUniversal('torneios');
        }
    }

    if (!carrinhoTorneios[quadraKey]) {
        carrinhoTorneios[quadraKey] = { Ativo: false, Grade: {} };
    }
    if (!carrinhoTorneios[quadraKey].Grade) {
        carrinhoTorneios[quadraKey].Grade = {};
    }

    document.getElementById('chk-torneios-ativos').checked = carrinhoTorneios[quadraKey].Ativo === true;
    
    renderizarGradeTorneios();
}

function toggleChaveMestraTorneios(isAtivo) {
    carrinhoTorneios[quadraTorneiosAtual].Ativo = isAtivo;
    renderizarGradeTorneios();
    agendarAutoSaveGradeSaaS('torneios');
}

function renderizarGradeTorneios() {
    const tbody = document.getElementById('tbodyGradeTorneios');
    tbody.innerHTML = '';
    const dadosQuadra = carrinhoTorneios[quadraTorneiosAtual] || { Grade: {} };
    const grade = dadosQuadra.Grade || {};
    const isAtiva = dadosQuadra.Ativo;

    const tabelaScroll = document.querySelector('#quadras-visao-torneios .tabela-grade-scroll');
    if (tabelaScroll) {
        if (isAtiva) tabelaScroll.classList.remove('tabela-grade-desativada');
        else tabelaScroll.classList.add('tabela-grade-desativada');
    }

    for (let h = 6; h <= 22; h++) {
        const tr = document.createElement('tr');
        const txtHora = `<span class="time-part">${String(h).padStart(2,'0')}:00</span><span class="time-sep"> - </span><span class="time-part">${String(h+1).padStart(2,'0')}:00</span>`;
        
        let tdHoraEsq = document.createElement('td');
        tdHoraEsq.className = 'horario-celula';
        tdHoraEsq.innerHTML = txtHora;
        tr.appendChild(tdHoraEsq);

        for (let d = 1; d <= 7; d++) {
            const td = document.createElement('td');
            const key = `${d}_${h}`;

            // 1. ESCUDO DO HORÁRIO PADRÃO (FUNCIONAMENTO DA ARENA)
            let bloqueadoPorHorario = false;
            if (typeof regrasHorariosSaaS !== 'undefined' && regrasHorariosSaaS[d]) {
                const regraDia = regrasHorariosSaaS[d];
                if (regraDia.status === 'fechado') {
                    td.className = 'celula-bloqueada-padrao';
                    bloqueadoPorHorario = true;
                } else {
                    const inicio = parseInt(regraDia.abertura?.split(':')[0]) || 6;
                    const fim = parseInt(regraDia.fechamento?.split(':')[0]) || 23;
                    if (h < inicio || h >= fim) bloqueadoPorHorario = true;
                }
            }

            if (bloqueadoPorHorario) {
                td.className = 'celula-bloqueada-padrao';
            } else {
                // 2. ESCUDO ANTICONFLITO DA GRADE DE AULAS
                const aulaExistente = (configAulasGlobal[quadraTorneiosAtual] && configAulasGlobal[quadraTorneiosAtual].Grade) ? configAulasGlobal[quadraTorneiosAtual].Grade[key] : null;

                // 2.5. ESCUDO ANTICONFLITO DE TREINO DE DUPLAS
                const duplaExistente = (configDuplasGlobal[quadraTorneiosAtual] && configDuplasGlobal[quadraTorneiosAtual].Grade && configDuplasGlobal[quadraTorneiosAtual].Grade[key] === true);

                if (aulaExistente) {
                    td.className = 'celula-aula';
                    td.textContent = 'Aula'; 
                    td.style.cursor = 'not-allowed';
                    td.style.setProperty('pointer-events', 'auto', 'important');

                    td.onclick = () => {
                        if (navigator.vibrate) navigator.vibrate(30);
                        showToast(`Horário indisponível: Aula com o Professor ${aulaExistente}`, 'warning');
                    };
                } else if (duplaExistente) {
                    td.className = 'celula-duplas-atribuida';
                    td.textContent = 'Dupla'; 
                    td.style.cursor = 'not-allowed';
                    td.style.setProperty('pointer-events', 'auto', 'important');

                    td.onclick = () => {
                        if (navigator.vibrate) navigator.vibrate(30);
                        showToast(`Horário indisponível: Reservado para Treino de Duplas`, 'warning');
                    };
                } else {
                    // 3. ESTADO NORMAL DA CÉLULA (LIVRE OU ATIVA PARA RANKING)
                    if (grade[key] === true) {
                        td.className = 'celula-torneios-atribuida'; 
                        td.textContent = 'Ranking';
                    } else {
                        td.className = 'celula-livre';
                        td.textContent = '';
                    }

                    // CLIQUE DIRETO (TOGGLE LIGA/DESLIGA)
                    td.onclick = () => {
                        if (!carrinhoTorneios[quadraTorneiosAtual].Ativo) return;
                        if (navigator.vibrate) navigator.vibrate(25);

                        if (!carrinhoTorneios[quadraTorneiosAtual].Grade) carrinhoTorneios[quadraTorneiosAtual].Grade = {};

                        if (carrinhoTorneios[quadraTorneiosAtual].Grade[key] === true) {
                            delete carrinhoTorneios[quadraTorneiosAtual].Grade[key];
                        } else {
                            carrinhoTorneios[quadraTorneiosAtual].Grade[key] = true;
                        }
                        renderizarGradeTorneios();
                        agendarAutoSaveGradeSaaS('torneios');
                    };
                }
            }
            tr.appendChild(td);
        }
        
        let tdHoraDir = document.createElement('td');
        tdHoraDir.className = 'horario-celula';
        tdHoraDir.innerHTML = txtHora;
        tr.appendChild(tdHoraDir);

        tbody.appendChild(tr);
    }
}

function selecionarTudoTorneios() {
    if (!carrinhoTorneios[quadraTorneiosAtual] || !carrinhoTorneios[quadraTorneiosAtual].Ativo) return;
    
    if (!carrinhoTorneios[quadraTorneiosAtual].Grade) carrinhoTorneios[quadraTorneiosAtual].Grade = {};
    
    const tbody = document.getElementById('tbodyGradeTorneios');
    
    for (let r = 0; r < tbody.rows.length; r++) {
        const hora = r + 6;
        for (let d = 1; d <= 7; d++) {
            const td = tbody.rows[r].cells[d];
            if (td.classList.contains('celula-livre')) {
                const key = `${d}_${hora}`;
                carrinhoTorneios[quadraTorneiosAtual].Grade[key] = true;
            }
        }
    }
    renderizarGradeTorneios();
    agendarAutoSaveGradeSaaS('torneios');
}

function limparTudoTorneios() {
    if (!carrinhoTorneios[quadraTorneiosAtual] || !carrinhoTorneios[quadraTorneiosAtual].Ativo) return;
    carrinhoTorneios[quadraTorneiosAtual].Grade = {};
    renderizarGradeTorneios();
    agendarAutoSaveGradeSaaS('torneios');
}

// ========================================================
// INOVAÇÃO COMPLETA: MÓDULO HORÁRIO DE CONVIDADOS (SSOT)
// ========================================================

function inicializarModuloConvidados() {
    Promise.all([
        database.ref(`${raizBanco}/config/Quadras`).once('value'),
        database.ref(`${raizBanco}/config/Horarios/Convidados`).once('value')
    ]).then(([snapQuadras, snapConvidados]) => {
        const quadrasObj = snapQuadras.val() || {};
        const qtdQuadras = quadrasObj.quantidade || 2;
        const nomesQuadras = quadrasObj.nomes || {};

        configConvidadosGlobal = snapConvidados.val() || {};
        carrinhoConvidados = JSON.parse(JSON.stringify(configConvidadosGlobal));

        // Retrocompatibilidade: se a raiz de Convidados não possuir os campos mestres,
        // realiza o harvest da primeira quadra que tiver dados para compor o padrão da arena.
        if (!carrinhoConvidados.Taxa || !carrinhoConvidados.ChavePix || !carrinhoConvidados.Whatsapp) {
            for (const k of Object.keys(carrinhoConvidados)) {
                if (k.startsWith('Quadra')) {
                    const qItem = carrinhoConvidados[k];
                    if (!carrinhoConvidados.Taxa && qItem?.Taxa) carrinhoConvidados.Taxa = qItem.Taxa;
                    if (!carrinhoConvidados.ChavePix && qItem?.ChavePix) carrinhoConvidados.ChavePix = qItem.ChavePix;
                    if (!carrinhoConvidados.Whatsapp && qItem?.Whatsapp) carrinhoConvidados.Whatsapp = qItem.Whatsapp;
                    if (!carrinhoConvidados.Recebedor && qItem?.Recebedor) carrinhoConvidados.Recebedor = qItem.Recebedor;
                }
            }
            if (!carrinhoConvidados.Recebedor) carrinhoConvidados.Recebedor = 'Arena';
        }

        renderizarAbasQuadrasConvidados(qtdQuadras, nomesQuadras);

    }).catch(err => {
        console.error("Erro ao carregar módulo de Convidados:", err);
        showToast("Erro ao sincronizar os dados de Convidados.", "error");
    });
}

function renderizarAbasQuadrasConvidados(qtd, nomes) {
    const containerPC = document.getElementById('convidados-tabs-quadras-desktop');
    if (containerPC) containerPC.innerHTML = '';
    let primeiraQuadra = '';

    for (let i = 1; i <= qtd; i++) {
        const nomeDaQuadra = typeof nomes[i] === 'object' ? (nomes[i].nome || `Quadra ${i}`) : (nomes[i] || `Quadra ${i}`);
        const quadraKey = `Quadra${i}`;
        if (i === 1) primeiraQuadra = quadraKey;

        const btn = document.createElement('button');
        btn.className = 'quadra-pill';
        btn.id = `btn-convidado-${quadraKey}`;
        btn.textContent = `Quadra ${i}`;
        btn.onclick = () => selecionarQuadraConvidadosConfig(quadraKey, nomeDaQuadra);
        
        if (containerPC) containerPC.appendChild(btn);
    }
    
    const btnMapaConvidados = document.querySelector('#quadras-visao-convidados .container-titulo-central button');
    
    if (parseInt(qtd) === 1) {
        if (containerPC) containerPC.style.setProperty('display', 'none', 'important');
        if (btnMapaConvidados) btnMapaConvidados.style.setProperty('display', 'none', 'important');
    } else {
        if (containerPC) containerPC.style.removeProperty('display');
        if (btnMapaConvidados) btnMapaConvidados.style.removeProperty('display');
    }
    
    const nomeInicial = typeof nomes[1] === 'object' ? (nomes[1].nome || 'Quadra 1') : (nomes[1] || 'Quadra 1');
    selecionarQuadraConvidadosConfig(primeiraQuadra, nomeInicial);
}

// 🏛️ ABERTURA DO MODAL 3 PONTINHOS: PARÂMETROS PADRÃO DA ARENA
function abrirModalPadraoArenaConvidados() {
    if (navigator.vibrate) navigator.vibrate(20);

    const inpTaxaGlobal = document.getElementById('txt-taxa-convidado-global');
    const selRecGlobal = document.getElementById('select-recebedor-convidado-global');
    const inpPixGlobal = document.getElementById('txt-chave-pix-convidado-global');
    const inpWhatsGlobal = document.getElementById('txt-whatsapp-convidado-global');

    if (inpTaxaGlobal) inpTaxaGlobal.value = carrinhoConvidados.Taxa || '';
    if (selRecGlobal) selRecGlobal.value = carrinhoConvidados.Recebedor || 'Arena';
    if (inpPixGlobal) inpPixGlobal.value = carrinhoConvidados.ChavePix || '';
    if (inpWhatsGlobal) inpWhatsGlobal.value = carrinhoConvidados.Whatsapp || '';

    abrirModalConfig('modal-padrao-arena-convidados');
}

// 💾 GRAVAÇÃO DOS DADOS GLOBAIS NO RASCUNHO (MEMÓRIA RAM)
function salvarPadraoArenaConvidadosSaaS() {
    if (navigator.vibrate) navigator.vibrate(30);

    const inpTaxaGlobal = document.getElementById('txt-taxa-convidado-global');
    const selRecGlobal = document.getElementById('select-recebedor-convidado-global');
    const inpPixGlobal = document.getElementById('txt-chave-pix-convidado-global');
    const inpWhatsGlobal = document.getElementById('txt-whatsapp-convidado-global');

    carrinhoConvidados.Taxa = inpTaxaGlobal ? inpTaxaGlobal.value.trim() : '';
    carrinhoConvidados.Recebedor = selRecGlobal ? selRecGlobal.value : 'Arena';
    carrinhoConvidados.ChavePix = inpPixGlobal ? inpPixGlobal.value.trim() : '';
    carrinhoConvidados.Whatsapp = inpWhatsGlobal ? inpWhatsGlobal.value.trim() : '';

    // Se a quadra atualmente em exibição na tela estiver utilizando valores herdados,
    // atualiza imediatamente os campos dela para refletir o novo padrão da arena
    if (quadraConvidadosAtual && carrinhoConvidados[quadraConvidadosAtual]) {
        const qData = carrinhoConvidados[quadraConvidadosAtual];
        const inpTaxa = document.getElementById('txt-taxa-convidado');
        const inpPix = document.getElementById('txt-chave-pix-convidado');
        const inpWhats = document.getElementById('txt-whatsapp-convidado');
        const selRec = document.getElementById('select-recebedor-convidado');

        if (inpTaxa) inpTaxa.value = qData.Taxa || carrinhoConvidados.Taxa || '';
        if (inpPix) inpPix.value = qData.ChavePix || carrinhoConvidados.ChavePix || '';
        if (inpWhats) inpWhats.value = qData.Whatsapp || carrinhoConvidados.Whatsapp || '';
        if (selRec) selRec.value = qData.Recebedor || carrinhoConvidados.Recebedor || 'Arena';
    }

    fecharModalConfig('modal-padrao-arena-convidados');
    agendarAutoSaveGradeSaaS('convidados');
}

function selecionarQuadraConvidadosConfig(quadraKey, nomeExibicao) {
    if (navigator.vibrate) navigator.vibrate(20);

    // 1. Salva os dados em edição da quadra anterior com regra de Herança com Exceção Preservada:
    // Se o valor digitado for preenchido E diferente do padrão global da arena, grava como exceção exclusiva.
    // Se estiver vazio ou for idêntico ao padrão, remove a chave para herdar automaticamente!
    if (quadraConvidadosAtual && carrinhoConvidados[quadraConvidadosAtual]) {
        const inpTaxaAnt = document.getElementById('txt-taxa-convidado');
        const inpPixAnt = document.getElementById('txt-chave-pix-convidado');
        const inpWhatsAnt = document.getElementById('txt-whatsapp-convidado');
        const selRecAnt = document.getElementById('select-recebedor-convidado');

        const vTaxa = inpTaxaAnt ? inpTaxaAnt.value.trim() : '';
        const vPix = inpPixAnt ? inpPixAnt.value.trim() : '';
        const vWhats = inpWhatsAnt ? inpWhatsAnt.value.trim() : '';
        const vRec = selRecAnt ? selRecAnt.value : 'Arena';

        if (vTaxa && vTaxa !== carrinhoConvidados.Taxa) {
            carrinhoConvidados[quadraConvidadosAtual].Taxa = vTaxa;
        } else {
            delete carrinhoConvidados[quadraConvidadosAtual].Taxa;
        }

        if (vPix && vPix !== carrinhoConvidados.ChavePix) {
            carrinhoConvidados[quadraConvidadosAtual].ChavePix = vPix;
        } else {
            delete carrinhoConvidados[quadraConvidadosAtual].ChavePix;
        }

        if (vWhats && vWhats !== carrinhoConvidados.Whatsapp) {
            carrinhoConvidados[quadraConvidadosAtual].Whatsapp = vWhats;
        } else {
            delete carrinhoConvidados[quadraConvidadosAtual].Whatsapp;
        }

        if (vRec && vRec !== carrinhoConvidados.Recebedor) {
            carrinhoConvidados[quadraConvidadosAtual].Recebedor = vRec;
        } else {
            delete carrinhoConvidados[quadraConvidadosAtual].Recebedor;
        }
    }

    quadraConvidadosAtual = quadraKey;

    document.querySelectorAll('#convidados-tabs-quadras-desktop .quadra-pill').forEach(btn => btn.classList.remove('ativa'));
    const btnAtivo = document.getElementById(`btn-convidado-${quadraKey}`);
    if (btnAtivo) btnAtivo.classList.add('ativa');

    const lblMobile = document.getElementById('lbl-quadra-titulo-convidados');
    if (lblMobile) {
        if (nomeExibicao) lblMobile.textContent = nomeExibicao;
        const containerTitulo = lblMobile.closest('.container-titulo-central') || lblMobile.parentElement;
        if (containerTitulo) {
            containerTitulo.onclick = () => abrirMapaUniversal('convidados');
        }
    }

    if (!carrinhoConvidados[quadraKey]) {
        carrinhoConvidados[quadraKey] = { Ativo: false, Grade: {} };
    }

    document.getElementById('chk-convidados-ativos').checked = carrinhoConvidados[quadraKey].Ativo === true;

    // 2. Carrega para exibição: se a quadra tiver exceção customizada, exibe ela; senão, herda o padrão global
    const taxaCarregar = carrinhoConvidados[quadraKey].Taxa || carrinhoConvidados.Taxa || '';
    const pixCarregar = carrinhoConvidados[quadraKey].ChavePix || carrinhoConvidados.ChavePix || '';
    const whatsCarregar = carrinhoConvidados[quadraKey].Whatsapp || carrinhoConvidados.Whatsapp || '';
    const recebedorCarregar = carrinhoConvidados[quadraKey].Recebedor || carrinhoConvidados.Recebedor || 'Arena';

    const inpTaxa = document.getElementById('txt-taxa-convidado');
    const inpPix = document.getElementById('txt-chave-pix-convidado');
    const inpWhats = document.getElementById('txt-whatsapp-convidado');
    const selRecebedor = document.getElementById('select-recebedor-convidado');

    if (inpTaxa) {
        inpTaxa.value = taxaCarregar;
        inpTaxa.classList.remove('campo-obrigatorio-pendente');
    }
    if (inpPix) {
        inpPix.value = pixCarregar;
        inpPix.classList.remove('campo-obrigatorio-pendente');
    }
    if (inpWhats) {
        inpWhats.value = whatsCarregar;
        inpWhats.classList.remove('campo-obrigatorio-pendente');
    }
    if (selRecebedor) {
        selRecebedor.value = recebedorCarregar;
    }

    renderizarGradeConvidados();
}

function toggleChaveMestraConvidados(isAtivo) {
    if (!carrinhoConvidados[quadraConvidadosAtual]) {
        carrinhoConvidados[quadraConvidadosAtual] = { Ativo: false, Grade: {} };
    }
    carrinhoConvidados[quadraConvidadosAtual].Ativo = isAtivo;

    // Abertura Contextual: ao ligar sem parâmetros, abre a gaveta e foca na taxa
    if (isAtivo) {
        const inpTaxa = document.getElementById('txt-taxa-convidado');
        const inpPix = document.getElementById('txt-chave-pix-convidado');
        const inpWhats = document.getElementById('txt-whatsapp-convidado');
        const gaveta = document.getElementById('gaveta-taxas-convidados');

        const taxaVal = inpTaxa ? inpTaxa.value.trim() : '';
        const pixVal = inpPix ? inpPix.value.trim() : '';
        const whatsVal = inpWhats ? inpWhats.value.trim() : '';

        if ((!taxaVal || !pixVal || !whatsVal) && gaveta) {
            gaveta.style.display = 'block';
            if (inpTaxa && !taxaVal) {
                setTimeout(() => inpTaxa.focus(), 150);
            }
        }
    }

    renderizarGradeConvidados();
    agendarAutoSaveGradeSaaS('convidados');
}

function toggleGavetaTaxasConvidados() {
    const gaveta = document.getElementById('gaveta-taxas-convidados');
    if (!gaveta) return;
    gaveta.style.display = (gaveta.style.display === 'none' || !gaveta.style.display) ? 'block' : 'none';
}

function mascaraMoedaRealSaaS(el) {
    el.classList.remove('campo-obrigatorio-pendente');
    let valor = el.value.replace(/\D/g, "");
    valor = (valor / 100).toFixed(2) + "";
    valor = valor.replace(".", ",");
    valor = valor.replace(/(\d)(\d{3})(\d{3}),/g, "$1.$2.$3,");
    valor = valor.replace(/(\d)(\d{3}),/g, "$1.$2,");
    el.value = valor === "0,00" ? "" : valor;
}

function mascaraTelefoneSaaS(el) {
    el.classList.remove('campo-obrigatorio-pendente');
    let valor = el.value.replace(/\D/g, "");
    if (valor.length > 11) valor = valor.substring(0, 11);
    if (valor.length > 10) {
        valor = valor.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
    } else if (valor.length > 5) {
        valor = valor.replace(/^(\d{2})(\d{4})(\d{0,4})$/, "($1) $2-$3");
    } else if (valor.length > 2) {
        valor = valor.replace(/^(\d{2})(\d{0,5})$/, "($1) $2");
    } else if (valor.length > 0) {
        valor = valor.replace(/^(\d*)$/, "($1");
    }
    el.value = valor;
}

function renderizarGradeConvidados() {
    const tbody = document.getElementById('tbodyGradeConvidados');
    if (!tbody) return;
    tbody.innerHTML = '';
    
    const dadosQuadra = carrinhoConvidados[quadraConvidadosAtual] || { Grade: {} };
    const grade = dadosQuadra.Grade || {};
    const isAtiva = dadosQuadra.Ativo;

    const tabelaScroll = document.querySelector('#quadras-visao-convidados .tabela-grade-scroll');
    if (tabelaScroll) {
        if (isAtiva) tabelaScroll.classList.remove('tabela-grade-desativada');
        else tabelaScroll.classList.add('tabela-grade-desativada');
    }

    for (let h = 6; h <= 22; h++) {
        const tr = document.createElement('tr');
        const txtHora = `<span class="time-part">${String(h).padStart(2,'0')}:00</span><span class="time-sep"> - </span><span class="time-part">${String(h+1).padStart(2,'0')}:00</span>`;
        
        let tdHoraEsq = document.createElement('td');
        tdHoraEsq.className = 'horario-celula';
        tdHoraEsq.innerHTML = txtHora;
        tr.appendChild(tdHoraEsq);

        for (let d = 1; d <= 7; d++) {
            const td = document.createElement('td');
            const key = `${d}_${h}`;

            // 1. Escudo do Horário Padrão da Arena
            let bloqueadoPorHorario = false;
            if (typeof regrasHorariosSaaS !== 'undefined' && regrasHorariosSaaS[d]) {
                const regraDia = regrasHorariosSaaS[d];
                if (regraDia.status === 'fechado') {
                    bloqueadoPorHorario = true;
                } else {
                    const inicio = parseInt(regraDia.abertura?.split(':')[0]) || 6;
                    const fim = parseInt(regraDia.fechamento?.split(':')[0]) || 23;
                    if (h < inicio || h >= fim) bloqueadoPorHorario = true;
                }
            }

            if (bloqueadoPorHorario) {
                td.className = 'celula-bloqueada-padrao';
            } else {
                // 2. Escudos Anticonflito: Aulas, Duplas e Ranking
                const aulaExistente = (configAulasGlobal[quadraConvidadosAtual] && configAulasGlobal[quadraConvidadosAtual].Grade) ? configAulasGlobal[quadraConvidadosAtual].Grade[key] : null;
                const duplaExistente = (configDuplasGlobal[quadraConvidadosAtual] && configDuplasGlobal[quadraConvidadosAtual].Grade && configDuplasGlobal[quadraConvidadosAtual].Grade[key] === true);
                const rankingExistente = (configTorneiosGlobal[quadraConvidadosAtual] && configTorneiosGlobal[quadraConvidadosAtual].Grade && configTorneiosGlobal[quadraConvidadosAtual].Grade[key] === true);

                if (aulaExistente) {
                    td.className = 'celula-aula';
                    td.textContent = 'Aula'; 
                    td.style.cursor = 'not-allowed';
                    td.style.setProperty('pointer-events', 'auto', 'important');
                    td.onclick = () => {
                        if (navigator.vibrate) navigator.vibrate(30);
                        showToast(`Horário indisponível: Aula com o Professor ${aulaExistente}`, 'warning');
                    };
                } else if (duplaExistente) {
                    td.className = 'celula-duplas-atribuida';
                    td.textContent = 'Dupla'; 
                    td.style.cursor = 'not-allowed';
                    td.style.setProperty('pointer-events', 'auto', 'important');
                    td.onclick = () => {
                        if (navigator.vibrate) navigator.vibrate(30);
                        showToast(`Horário indisponível: Reservado para Treino de Duplas`, 'warning');
                    };
                } else if (rankingExistente) {
                    td.className = 'celula-torneios-atribuida';
                    td.textContent = 'Ranking'; 
                    td.style.cursor = 'not-allowed';
                    td.style.setProperty('pointer-events', 'auto', 'important');
                    td.onclick = () => {
                        if (navigator.vibrate) navigator.vibrate(30);
                        showToast(`Horário indisponível: Reservado para Ranking / Torneios`, 'warning');
                    };
                } else {
                    // 3. Célula Livre ou 'Exceto'
                    if (grade[key] === true) {
                        td.className = 'celula-aula-atribuida'; 
                        td.style.backgroundColor = '#ef4444'; 
                        td.style.color = '#ffffff';
                        td.style.fontWeight = '700';
                        td.style.textAlign = 'center';
                        td.textContent = 'exceto';
                    } else {
                        td.className = 'celula-livre';
                        td.style.backgroundColor = '';
                        td.textContent = '';
                    }

                    td.onclick = () => {
                        if (!carrinhoConvidados[quadraConvidadosAtual].Ativo) return;
                        if (navigator.vibrate) navigator.vibrate(25);

                        if (!carrinhoConvidados[quadraConvidadosAtual].Grade) carrinhoConvidados[quadraConvidadosAtual].Grade = {};

                        if (carrinhoConvidados[quadraConvidadosAtual].Grade[key] === true) {
                            delete carrinhoConvidados[quadraConvidadosAtual].Grade[key];
                        } else {
                            carrinhoConvidados[quadraConvidadosAtual].Grade[key] = true;
                        }
                        renderizarGradeConvidados();
                        agendarAutoSaveGradeSaaS('convidados');
                    };
                }
            }
            tr.appendChild(td);
        }
        
        let tdHoraDir = document.createElement('td');
        tdHoraDir.className = 'horario-celula';
        tdHoraDir.innerHTML = txtHora;
        tr.appendChild(tdHoraDir);

        tbody.appendChild(tr);
    }
}

function selecionarTudoConvidados() {
    if (!carrinhoConvidados[quadraConvidadosAtual] || !carrinhoConvidados[quadraConvidadosAtual].Ativo) return;
    
    if (!carrinhoConvidados[quadraConvidadosAtual].Grade) carrinhoConvidados[quadraConvidadosAtual].Grade = {};
    
    const tbody = document.getElementById('tbodyGradeConvidados');
    if (!tbody) return;
    
    for (let r = 0; r < tbody.rows.length; r++) {
        const hora = r + 6;
        for (let d = 1; d <= 7; d++) {
            const td = tbody.rows[r].cells[d];
            if (td.classList.contains('celula-livre')) {
                const key = `${d}_${hora}`;
                carrinhoConvidados[quadraConvidadosAtual].Grade[key] = true;
            }
        }
    }
    renderizarGradeConvidados();
    agendarAutoSaveGradeSaaS('convidados');
}

function limparTudoConvidados() {
    if (!carrinhoConvidados[quadraConvidadosAtual] || !carrinhoConvidados[quadraConvidadosAtual].Ativo) return;
    carrinhoConvidados[quadraConvidadosAtual].Grade = {};
    renderizarGradeConvidados();
    agendarAutoSaveGradeSaaS('convidados');
}

function sincronizarInputsQuadraAtivaConvidadosSaaS() {
    if (!quadraConvidadosAtual || !carrinhoConvidados[quadraConvidadosAtual]) return;

    const inpTaxaAtiva = document.getElementById('txt-taxa-convidado');
    const inpPixAtiva = document.getElementById('txt-chave-pix-convidado');
    const inpWhatsAtiva = document.getElementById('txt-whatsapp-convidado');
    const selRecAtiva = document.getElementById('select-recebedor-convidado');

    const vTaxa = inpTaxaAtiva ? inpTaxaAtiva.value.trim() : '';
    const vPix = inpPixAtiva ? inpPixAtiva.value.trim() : '';
    const vWhats = inpWhatsAtiva ? inpWhatsAtiva.value.trim() : '';
    const vRec = selRecAtiva ? selRecAtiva.value : 'Arena';

    if (vTaxa && vTaxa !== carrinhoConvidados.Taxa) {
        carrinhoConvidados[quadraConvidadosAtual].Taxa = vTaxa;
    } else {
        delete carrinhoConvidados[quadraConvidadosAtual].Taxa;
    }

    if (vPix && vPix !== carrinhoConvidados.ChavePix) {
        carrinhoConvidados[quadraConvidadosAtual].ChavePix = vPix;
    } else {
        delete carrinhoConvidados[quadraConvidadosAtual].ChavePix;
    }

    if (vWhats && vWhats !== carrinhoConvidados.Whatsapp) {
        carrinhoConvidados[quadraConvidadosAtual].Whatsapp = vWhats;
    } else {
        delete carrinhoConvidados[quadraConvidadosAtual].Whatsapp;
    }

    if (vRec && vRec !== carrinhoConvidados.Recebedor) {
        carrinhoConvidados[quadraConvidadosAtual].Recebedor = vRec;
    } else {
        delete carrinhoConvidados[quadraConvidadosAtual].Recebedor;
    }
}

function persistirConvidadosAutoSaveSaaS() {
    sincronizarInputsQuadraAtivaConvidadosSaaS();

    const quadrasKeys = Object.keys(carrinhoConvidados).filter(k => k.startsWith('Quadra'));
    for (const qKey of quadrasKeys) {
        const qData = carrinhoConvidados[qKey];
        if (qData && qData.Ativo === true) {
            const taxaEfetiva = (qData.Taxa || carrinhoConvidados.Taxa || '').trim();
            const pixEfetivo = (qData.ChavePix || carrinhoConvidados.ChavePix || '').trim();
            const whatsEfetivo = (qData.Whatsapp || carrinhoConvidados.Whatsapp || '').trim();
            const whatsNumeros = whatsEfetivo.replace(/\D/g, '');

            const taxaInvalida = !taxaEfetiva || taxaEfetiva === '0,00';
            const pixInvalido = !pixEfetivo;
            const whatsInvalido = whatsNumeros.length !== 11;

            if (taxaInvalida || pixInvalido || whatsInvalido) {
                if (qKey === quadraConvidadosAtual) {
                    const inpTaxa = document.getElementById('txt-taxa-convidado');
                    const inpPix = document.getElementById('txt-chave-pix-convidado');
                    const inpWhats = document.getElementById('txt-whatsapp-convidado');
                    if (inpTaxa) inpTaxa.classList.toggle('campo-obrigatorio-pendente', taxaInvalida);
                    if (inpPix) inpPix.classList.toggle('campo-obrigatorio-pendente', pixInvalido);
                    if (inpWhats) inpWhats.classList.toggle('campo-obrigatorio-pendente', whatsInvalido);
                }
                const labelAlerta = (!taxaInvalida && !pixInvalido && whatsInvalido)
                    ? 'WhatsApp inválido'
                    : 'Preencha taxa e PIX';
                setStatusAutoSaveGradeSaaS('alerta', labelAlerta);
                return Promise.resolve();
            }
        }
    }

    document.querySelectorAll('.campo-obrigatorio-pendente').forEach(el => el.classList.remove('campo-obrigatorio-pendente'));

    return database.ref(`${raizBanco}/config/Horarios/Convidados`).set(carrinhoConvidados)
        .then(() => {
            configConvidadosGlobal = JSON.parse(JSON.stringify(carrinhoConvidados));
            setStatusAutoSaveGradeSaaS('salvo', 'Salvo ✓');
        })
        .catch((err) => {
            console.error('Erro no Auto-Save de Convidados:', err);
            setStatusAutoSaveGradeSaaS('alerta', 'Erro ao salvar');
        });
}

// ========================================================
// MÓDULO OPERACIONAL: DATAS ESPECIAIS (AUTO-SAVE + INTERVALOS)
// ========================================================

function formatarDataBRDatasEspeciais(ymd) {
    if (!ymd || !ymd.includes('-')) return '--/--';
    const [a, m, d] = ymd.split('-');
    return `${d}/${m}/${a}`;
}

function formatarDiaCurtoDatasEspeciais(ymd) {
    const diasSem = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const [a, m, d] = ymd.split('-').map(Number);
    const dt = new Date(a, m - 1, d);
    return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')} <span style="font-weight:400; opacity:0.75;">(${diasSem[dt.getDay()]})</span>`;
}

function gerarIntervaloDatasEspeciais(inicio, fim) {
    const lista = [];
    if (!inicio || !fim || fim < inicio) return lista;
    const [ai, mi, di] = inicio.split('-').map(Number);
    const [af, mf, df] = fim.split('-').map(Number);
    const atual = new Date(ai, mi - 1, di);
    const limite = new Date(af, mf - 1, df);
    let seguranca = 0;
    while (atual <= limite && seguranca < 31) {
        const y = atual.getFullYear();
        const m = String(atual.getMonth() + 1).padStart(2, '0');
        const d = String(atual.getDate()).padStart(2, '0');
        lista.push(`${y}-${m}-${d}`);
        atual.setDate(atual.getDate() + 1);
        seguranca++;
    }
    return lista;
}

function obterPadraoDiaDataEspecialSaaS(ymd) {
    let status = 'aberto';
    let abertura = '06:00';
    let fechamento = '23:00';

    if (ymd && ymd.includes('-') && typeof regrasHorariosSaaS !== 'undefined' && regrasHorariosSaaS) {
        const [a, m, d] = ymd.split('-').map(Number);
        const dt = new Date(a, m - 1, d);
        const diaIdx = dt.getDay() === 0 ? 7 : dt.getDay(); // 1=Seg ... 7=Dom
        const regra = regrasHorariosSaaS[diaIdx];

        if (regra) {
            status = regra.status === 'fechado' ? 'fechado' : 'aberto';
            abertura = regra.abertura || '06:00';
            fechamento = regra.fechamento || '23:00';
        }
    }

    return { status, abertura, fechamento, intervalos: [] };
}

function setStatusAutoSaveDatasEspeciais(tipo, texto) {
    const pill = document.getElementById('de-pill-autosave');
    const ico = document.getElementById('de-ico-autosave');
    const txt = document.getElementById('de-txt-autosave');
    if (!pill || !ico || !txt) return;

    pill.className = `de-pill-autosave ${tipo}`;
    txt.textContent = texto;
    if (tipo === 'salvando') ico.textContent = 'sync';
    else if (tipo === 'alerta') ico.textContent = 'error_outline';
    else ico.textContent = 'cloud_done';
}

let editandoCabecalhoDataEspecial = false;

function fecharMenusCardDataEspecialSaaS() {
    document.querySelectorAll('.de-kebab-menu.aberto').forEach((m) => m.classList.remove('aberto'));
}

function toggleMenuCardDataEspecialSaaS(event, id) {
    if (event) event.stopPropagation();
    const menu = document.getElementById(`de-kebab-menu-${id}`);
    if (!menu) return;
    const estavaAberto = menu.classList.contains('aberto');
    fecharMenusCardDataEspecialSaaS();
    if (!estavaAberto) {
        menu.classList.add('aberto');
    }
}

document.addEventListener('click', () => {
    fecharMenusCardDataEspecialSaaS();
});

function editarCabecalhoDataEspecialSaaS(event, id) {
    if (event) event.stopPropagation();
    fecharMenusCardDataEspecialSaaS();
    if (navigator.vibrate) navigator.vibrate(25);

    if (periodoDataEspecialAtivoId !== id) {
        if (timerAutoSaveDatasEspeciais && periodoDataEspecialAtivoId) {
            clearTimeout(timerAutoSaveDatasEspeciais);
            timerAutoSaveDatasEspeciais = null;
            persistirPeriodoDataEspecialFirebaseSaaS(periodoDataEspecialAtivoId);
        }
        periodoDataEspecialAtivoId = id;
    }

    editandoCabecalhoDataEspecial = true;
    renderizarListaDatasEspeciaisSaaS();
    renderizarEditorDatasEspeciaisSaaS();

    const inpTitulo = document.getElementById('inp-de-titulo');
    if (inpTitulo) {
        inpTitulo.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => inpTitulo.focus(), 150);
    }
}

function recolherCabecalhoDataEspecialSaaS() {
    if (navigator.vibrate) navigator.vibrate(20);
    editandoCabecalhoDataEspecial = false;
    renderizarEditorDatasEspeciaisSaaS();
}

function inicializarModuloDatasEspeciaisSaaS() {
    clearTimeout(timerAutoSaveDatasEspeciais);
    timerAutoSaveDatasEspeciais = null;
    editandoCabecalhoDataEspecial = false;

    database.ref(`${raizBanco}/config/Horarios/Especiais`).once('value').then((snap) => {
        const dados = snap.val() || {};
        configDatasEspeciaisGlobal = dados;
        carrinhoDatasEspeciais = JSON.parse(JSON.stringify(dados));

        const diasRam = (typeof diasLimpezaDatasEspeciaisGlobal !== 'undefined')
            ? parseInt(diasLimpezaDatasEspeciaisGlobal, 10)
            : 7;
        sincronizarUiPrazoFaxinaDatasEspeciaisSaaS(diasRam);

        const ids = Object.keys(carrinhoDatasEspeciais);
        periodoDataEspecialAtivoId = ids.length > 0 ? ids[0] : null;

        renderizarListaDatasEspeciaisSaaS();
        if (periodoDataEspecialAtivoId) {
            renderizarEditorDatasEspeciaisSaaS();
        }
        setStatusAutoSaveDatasEspeciais('salvo', 'Salvo');
    });
}

function validarPeriodoDataEspecialSaaS(p) {
    if (!p) return { ok: false, motivo: 'Período inválido' };
    if (!p.titulo || !p.titulo.trim()) return { ok: false, motivo: 'Informe o título' };
    if (!p.inicio || !p.fim || p.fim < p.inicio) return { ok: false, motivo: 'Datas inválidas' };

    const dias = p.dias || {};
    for (const dKey of Object.keys(dias)) {
        const dObj = dias[dKey];
        if (dObj.status === 'aberto' && Array.isArray(dObj.intervalos)) {
            for (const intv of dObj.intervalos) {
                if (!intv.inicio || !intv.fim || intv.fim <= intv.inicio) {
                    return { ok: false, motivo: 'Intervalo inválido' };
                }
            }
        }
    }
    return { ok: true };
}

function persistirPeriodoDataEspecialFirebaseSaaS(idAlvo) {
    const id = idAlvo || periodoDataEspecialAtivoId;
    if (!id || !carrinhoDatasEspeciais[id]) return Promise.resolve();

    const p = carrinhoDatasEspeciais[id];
    const check = validarPeriodoDataEspecialSaaS(p);
    if (!check.ok) {
        setStatusAutoSaveDatasEspeciais('alerta', check.motivo);
        return Promise.resolve();
    }

    p.atualizadoEm = Date.now();
    return database.ref(`${raizBanco}/config/Horarios/Especiais/${id}`).set(p)
        .then(() => {
            configDatasEspeciaisGlobal[id] = JSON.parse(JSON.stringify(p));
            setStatusAutoSaveDatasEspeciais('salvo', 'Salvo ✓');
            renderizarListaDatasEspeciaisSaaS();
        })
        .catch((err) => {
            console.error('Erro no Auto-Save de Datas Especiais:', err);
            setStatusAutoSaveDatasEspeciais('alerta', 'Erro ao salvar');
        });
}

function agendarAutoSaveDatasEspeciaisSaaS() {
    clearTimeout(timerAutoSaveDatasEspeciais);
    const idAtual = periodoDataEspecialAtivoId;
    if (!idAtual || !carrinhoDatasEspeciais[idAtual]) return;

    const check = validarPeriodoDataEspecialSaaS(carrinhoDatasEspeciais[idAtual]);
    if (!check.ok) {
        setStatusAutoSaveDatasEspeciais('alerta', check.motivo);
        return;
    }

    setStatusAutoSaveDatasEspeciais('salvando', 'Salvando...');
    timerAutoSaveDatasEspeciais = setTimeout(() => {
        timerAutoSaveDatasEspeciais = null;
        persistirPeriodoDataEspecialFirebaseSaaS(idAtual);
    }, 700);
}

function fecharTelaDatasEspeciaisSaaS() {
    if (navigator.vibrate) navigator.vibrate(25);
    fecharMenusCardDataEspecialSaaS();
    if (timerAutoSaveDatasEspeciais) {
        clearTimeout(timerAutoSaveDatasEspeciais);
        timerAutoSaveDatasEspeciais = null;
        persistirPeriodoDataEspecialFirebaseSaaS(periodoDataEspecialAtivoId);
    }
    executarFechamentoHubGeral();
}

function renderizarListaDatasEspeciaisSaaS() {
    const container = document.getElementById('lista-datas-especiais-saas');
    const lblQtd = document.getElementById('lbl-qtd-datas-especiais');
    const editor = document.getElementById('editor-datas-especiais-saas');
    if (!container) return;

    const ids = Object.keys(carrinhoDatasEspeciais);
    if (lblQtd) lblQtd.textContent = `Períodos Cadastrados (${ids.length})`;

    if (ids.length === 0) {
        container.innerHTML = `<div class="de-estado-vazio">Nenhuma data especial cadastrada. Clique em <b>+ Nova Data Especial</b> para começar.</div>`;
        if (editor) editor.style.display = 'none';
        return;
    }

    if (editor) editor.style.display = 'flex';
    container.innerHTML = '';

    ids.forEach((id) => {
        const p = carrinhoDatasEspeciais[id];
        const diasKeys = Object.keys(p.dias || {});
        const qtdFechados = diasKeys.filter(d => p.dias[d]?.status === 'fechado').length;
        const qtdIntervalos = diasKeys.reduce((acc, d) => acc + ((p.dias[d]?.intervalos || []).length), 0);

        const faixaTxt = p.inicio === p.fim
            ? formatarDataBRDatasEspeciais(p.inicio)
            : `${formatarDataBRDatasEspeciais(p.inicio)} a ${formatarDataBRDatasEspeciais(p.fim)} (${diasKeys.length} dias)`;

        const card = document.createElement('div');
        card.className = `de-card-periodo ${id === periodoDataEspecialAtivoId ? 'selecionado' : ''} ${p.ativo !== false ? '' : 'inativo'}`;
        card.onclick = () => selecionarPeriodoDataEspecialSaaS(id);

        card.innerHTML = `
            <div>
                <div class="de-card-info-titulo">${p.titulo || '(Sem título)'}</div>
                <div class="de-card-info-sub">
                    <span>${faixaTxt}</span>
                    ${qtdIntervalos > 0 ? `<span class="de-pill de-pill-roxa">${qtdIntervalos} intervalo(s)</span>` : ''}
                    ${qtdFechados > 0 ? `<span class="de-pill de-pill-vermelha">${qtdFechados} dia(s) fechado(s)</span>` : ''}
                </div>
            </div>
            <div class="de-card-controles" onclick="event.stopPropagation()">
                <label class="de-switch" title="Ativar / Pausar período">
                    <input type="checkbox" ${p.ativo !== false ? 'checked' : ''} onchange="alternarAtivoDataEspecialSaaS('${id}', this.checked)">
                    <span class="de-slider"></span>
                </label>
                <div class="de-kebab-wrap">
                    <button type="button" class="de-btn-kebab-card" onclick="toggleMenuCardDataEspecialSaaS(event, '${id}')" title="Mais opções">
                        <span class="material-icons">more_vert</span>
                    </button>
                    <div id="de-kebab-menu-${id}" class="de-kebab-menu">
                        <button type="button" class="de-kebab-item" onclick="editarCabecalhoDataEspecialSaaS(event, '${id}')">
                            <span class="material-icons">edit</span>
                            <span>Editar</span>
                        </button>
                        <button type="button" class="de-kebab-item danger" onclick="fecharMenusCardDataEspecialSaaS(); excluirPeriodoDataEspecialSaaS('${id}')">
                            <span class="material-icons">delete</span>
                            <span>Excluir</span>
                        </button>
                    </div>
                </div>
            </div>
        `;
        container.appendChild(card);
    });
}

function selecionarPeriodoDataEspecialSaaS(id) {
    fecharMenusCardDataEspecialSaaS();
    if (timerAutoSaveDatasEspeciais && periodoDataEspecialAtivoId) {
        clearTimeout(timerAutoSaveDatasEspeciais);
        timerAutoSaveDatasEspeciais = null;
        persistirPeriodoDataEspecialFirebaseSaaS(periodoDataEspecialAtivoId);
    }
    periodoDataEspecialAtivoId = id;
    editandoCabecalhoDataEspecial = false;
    renderizarListaDatasEspeciaisSaaS();
    renderizarEditorDatasEspeciaisSaaS();
}

function verificarConflitoDatasEspeciaisSaaS(inicioYMD, fimYMD, ignorarId = null) {
    if (!inicioYMD || !fimYMD || fimYMD < inicioYMD) return null;

    const datasTeste = gerarIntervaloDatasEspeciais(inicioYMD, fimYMD);
    const ids = Object.keys(carrinhoDatasEspeciais || {});

    for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (id === ignorarId) continue;

        const p = carrinhoDatasEspeciais[id];
        if (!p || p.ativo === false || !p.inicio || !p.fim) continue;

        const dataColisao = datasTeste.find(d => d >= p.inicio && d <= p.fim);
        if (dataColisao) {
            return {
                idConflito: id,
                tituloConflito: (p.titulo && p.titulo.trim()) ? p.titulo.trim() : 'outro período ativo',
                dataConflito: dataColisao
            };
        }
    }
    return null;
}

function obterProximaDataLivreEspecialSaaS(baseYMD) {
    if (!baseYMD || !baseYMD.includes('-')) return baseYMD;
    const [a, m, d] = baseYMD.split('-').map(Number);
    const dt = new Date(a, m - 1, d);

    for (let i = 0; i < 365; i++) {
        const ymd = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        if (!verificarConflitoDatasEspeciaisSaaS(ymd, ymd, null)) {
            return ymd;
        }
        dt.setDate(dt.getDate() + 1);
    }
    return baseYMD;
}

function criarNovoPeriodoDataEspecialSaaS() {
    if (navigator.vibrate) navigator.vibrate(25);
    fecharMenusCardDataEspecialSaaS();
    const novoId = `especial_${Date.now()}`;
    const hoje = (typeof obterDataLocalYMDSaaS === 'function')
        ? obterDataLocalYMDSaaS()
        : new Date().toISOString().split('T')[0];
    const dataInicialLivre = obterProximaDataLivreEspecialSaaS(hoje);

    carrinhoDatasEspeciais[novoId] = {
        titulo: '',
        ativo: true,
        inicio: dataInicialLivre,
        fim: dataInicialLivre,
        dias: {
            [dataInicialLivre]: obterPadraoDiaDataEspecialSaaS(dataInicialLivre)
        }
    };
    periodoDataEspecialAtivoId = novoId;
    editandoCabecalhoDataEspecial = true;
    renderizarListaDatasEspeciaisSaaS();
    renderizarEditorDatasEspeciaisSaaS();
    setStatusAutoSaveDatasEspeciais('alerta', 'Informe o título');

    const inpTitulo = document.getElementById('inp-de-titulo');
    if (inpTitulo) inpTitulo.focus();
}

function alternarAtivoDataEspecialSaaS(id, ativo) {
    const p = carrinhoDatasEspeciais[id];
    if (!p) return;

    if (ativo) {
        const conflito = verificarConflitoDatasEspeciaisSaaS(p.inicio, p.fim, id);
        if (conflito) {
            if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
            showToast(`Conflito: ${formatarDataBRDatasEspeciais(conflito.dataConflito)} já pertence a "${conflito.tituloConflito}".`, 'warning', 4500);
            renderizarListaDatasEspeciaisSaaS();
            return;
        }
    }

    p.ativo = ativo;
    periodoDataEspecialAtivoId = id;
    renderizarListaDatasEspeciaisSaaS();
    agendarAutoSaveDatasEspeciaisSaaS();
}

function excluirPeriodoDataEspecialSaaS(id) {
    const p = carrinhoDatasEspeciais[id];
    if (!p) return;

    showPrompt(
        'Excluir Data Especial?',
        `Deseja remover <b>${p.titulo || 'esta data especial'}</b>? A planilha voltará a seguir o Horário Padrão nestas datas.`,
        () => {
            database.ref(`${raizBanco}/config/Horarios/Especiais/${id}`).remove()
                .then(() => {
                    delete carrinhoDatasEspeciais[id];
                    delete configDatasEspeciaisGlobal[id];
                    const restantes = Object.keys(carrinhoDatasEspeciais);
                    periodoDataEspecialAtivoId = restantes[0] || null;
                    editandoCabecalhoDataEspecial = false;
                    renderizarListaDatasEspeciaisSaaS();
                    if (periodoDataEspecialAtivoId) renderizarEditorDatasEspeciaisSaaS();
                    setStatusAutoSaveDatasEspeciais('salvo', 'Excluído ✓');
                    showToast('Data especial removida.', 'success');
                })
                .catch((err) => {
                    console.error('Erro ao excluir Data Especial:', err);
                    showToast('Erro ao remover data especial.', 'error');
                });
        }
    );
}

function renderizarEditorDatasEspeciaisSaaS() {
    const p = carrinhoDatasEspeciais[periodoDataEspecialAtivoId];
    if (!p) return;

    const inpTitulo = document.getElementById('inp-de-titulo');
    const inpInicio = document.getElementById('inp-de-inicio');
    const inpFim = document.getElementById('inp-de-fim');
    const formTopo = document.querySelector('#editor-datas-especiais-saas .de-form-grid-topo');
    const tbody = document.getElementById('tbody-datas-especiais-saas');
    if (!tbody) return;

    if (inpTitulo) inpTitulo.value = p.titulo || '';
    if (inpInicio) inpInicio.value = p.inicio || '';
    if (inpFim) inpFim.value = p.fim || '';

    const deveExibirCabecalho = editandoCabecalhoDataEspecial || !(p.titulo && p.titulo.trim());
    if (formTopo) {
        formTopo.style.display = deveExibirCabecalho ? 'grid' : 'none';

        let btnRecolher = document.getElementById('btn-de-recolher-cabecalho');
        if (deveExibirCabecalho && p.titulo && p.titulo.trim()) {
            if (!btnRecolher) {
                btnRecolher = document.createElement('button');
                btnRecolher.id = 'btn-de-recolher-cabecalho';
                btnRecolher.type = 'button';
                btnRecolher.className = 'de-btn de-btn-outline de-btn-recolher-topo';
                btnRecolher.innerHTML = `<span class="material-icons" style="font-size:15px;">expand_less</span> Concluir edição`;
                btnRecolher.onclick = recolherCabecalhoDataEspecialSaaS;
                formTopo.appendChild(btnRecolher);
            }
            btnRecolher.style.display = 'inline-flex';
        } else if (btnRecolher) {
            btnRecolher.style.display = 'none';
        }
    }

    tbody.innerHTML = '';
    if (!p.dias) p.dias = {};

    const datas = gerarIntervaloDatasEspeciais(p.inicio, p.fim);
    datas.forEach((dataStr) => {
        if (!p.dias[dataStr]) {
            p.dias[dataStr] = obterPadraoDiaDataEspecialSaaS(dataStr);
        }
        const dObj = p.dias[dataStr];
        const isFechado = dObj.status === 'fechado';

        const tr = document.createElement('tr');
        if (isFechado) tr.className = 'de-dia-fechado';
        tr.innerHTML = `
            <td>${formatarDiaCurtoDatasEspeciais(dataStr)}</td>
            <td>
                <select class="de-sel" onchange="alterarCampoDiaDataEspecialSaaS('${dataStr}', 'status', this.value)">
                    <option value="aberto" ${!isFechado ? 'selected' : ''}>Aberto</option>
                    <option value="fechado" ${isFechado ? 'selected' : ''}>Fechado</option>
                </select>
            </td>
            <td><input type="time" class="de-inp" value="${dObj.abertura || '06:00'}" ${isFechado ? 'disabled' : ''} onchange="alterarCampoDiaDataEspecialSaaS('${dataStr}', 'abertura', this.value)"></td>
            <td><input type="time" class="de-inp" value="${dObj.fechamento || '22:00'}" ${isFechado ? 'disabled' : ''} onchange="alterarCampoDiaDataEspecialSaaS('${dataStr}', 'fechamento', this.value)"></td>
            <td>
                ${isFechado ? '—' : `<button type="button" class="de-btn de-btn-roxo de-btn-add-intervalo" onclick="adicionarIntervaloDataEspecialSaaS('${dataStr}')" title="Adicionar Intervalo">+<span class="de-txt-intervalo-desktop"> Intervalo</span></button>`}
            </td>
        `;
        tbody.appendChild(tr);

        if (!isFechado && Array.isArray(dObj.intervalos)) {
            dObj.intervalos.forEach((intv, idx) => {
                const trInt = document.createElement('tr');
                trInt.className = 'de-linha-intervalo';
                trInt.innerHTML = `
                    <td colspan="5">
                        <div class="de-intervalo-flex">
                            <span class="de-pill de-pill-roxa"><span class="material-icons" style="font-size:14px;">event_busy</span> Evento</span>
                            <span>Das</span>
                            <input type="time" class="de-inp" value="${intv.inicio || '12:00'}" onchange="alterarIntervaloDataEspecialSaaS('${dataStr}', ${idx}, 'inicio', this.value)">
                            <span>às</span>
                            <input type="time" class="de-inp" value="${intv.fim || '16:00'}" onchange="alterarIntervaloDataEspecialSaaS('${dataStr}', ${idx}, 'fim', this.value)">
                            <input type="text" class="de-inp de-inp-motivo" value="${(intv.motivo || '').replace(/"/g, '&quot;')}" placeholder="Motivo do bloqueio (ex: Festa, Reunião)..." oninput="alterarIntervaloDataEspecialSaaS('${dataStr}', ${idx}, 'motivo', this.value)">
                            <button type="button" class="de-btn de-btn-danger-soft" onclick="removerIntervaloDataEspecialSaaS('${dataStr}', ${idx})">Remover</button>
                        </div>
                    </td>
                `;
                tbody.appendChild(trInt);
            });
        }
    });
}

function aoAlterarTituloDataEspecialSaaS(val) {
    if (!carrinhoDatasEspeciais[periodoDataEspecialAtivoId]) return;
    carrinhoDatasEspeciais[periodoDataEspecialAtivoId].titulo = val;
    agendarAutoSaveDatasEspeciaisSaaS();
}

function aoAlterarDatasDataEspecialSaaS(qual) {
    const p = carrinhoDatasEspeciais[periodoDataEspecialAtivoId];
    if (!p) return;

    const iniAnterior = p.inicio;
    const fimAnterior = p.fim;

    const inpIni = document.getElementById('inp-de-inicio');
    const inpFim = document.getElementById('inp-de-fim');
    const ini = inpIni.value;
    let fim = inpFim.value;

    if (qual === 'inicio' && (!fim || fim < ini)) {
        fim = ini;
        inpFim.value = fim;
    }
    if (fim < ini) {
        showToast('A Data Fim não pode ser menor que a Data Início.', 'warning');
        inpFim.value = ini;
        fim = ini;
    }

    if (p.ativo !== false) {
        const conflito = verificarConflitoDatasEspeciaisSaaS(ini, fim, periodoDataEspecialAtivoId);
        if (conflito) {
            if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
            inpIni.value = iniAnterior;
            inpFim.value = fimAnterior;
            showToast(`Conflito: ${formatarDataBRDatasEspeciais(conflito.dataConflito)} já pertence a "${conflito.tituloConflito}".`, 'warning', 4500);
            return;
        }
    }

    p.inicio = ini;
    p.fim = fim;

    const novasDatas = gerarIntervaloDatasEspeciais(ini, fim);
    const novosDias = {};
    novasDatas.forEach((d) => {
        novosDias[d] = (p.dias && p.dias[d]) ? p.dias[d] : obterPadraoDiaDataEspecialSaaS(d);
    });
    p.dias = novosDias;

    renderizarEditorDatasEspeciaisSaaS();
    agendarAutoSaveDatasEspeciaisSaaS();
}

function alterarCampoDiaDataEspecialSaaS(dataStr, campo, valor) {
    const p = carrinhoDatasEspeciais[periodoDataEspecialAtivoId];
    if (!p || !p.dias || !p.dias[dataStr]) return;

    p.dias[dataStr][campo] = valor;
    if (campo === 'status' && valor === 'fechado') {
        p.dias[dataStr].intervalos = [];
    }
    renderizarEditorDatasEspeciaisSaaS();
    agendarAutoSaveDatasEspeciaisSaaS();
}

function adicionarIntervaloDataEspecialSaaS(dataStr) {
    const p = carrinhoDatasEspeciais[periodoDataEspecialAtivoId];
    if (!p || !p.dias || !p.dias[dataStr]) return;

    p.dias[dataStr].intervalos = p.dias[dataStr].intervalos || [];
    p.dias[dataStr].intervalos.push({ inicio: '12:00', fim: '16:00', motivo: '' });
    renderizarEditorDatasEspeciaisSaaS();
    agendarAutoSaveDatasEspeciaisSaaS();
}

function alterarIntervaloDataEspecialSaaS(dataStr, idx, campo, valor) {
    const p = carrinhoDatasEspeciais[periodoDataEspecialAtivoId];
    if (!p || !p.dias?.[dataStr]?.intervalos?.[idx]) return;

    p.dias[dataStr].intervalos[idx][campo] = valor;
    agendarAutoSaveDatasEspeciaisSaaS();
}

function removerIntervaloDataEspecialSaaS(dataStr, idx) {
    const p = carrinhoDatasEspeciais[periodoDataEspecialAtivoId];
    if (!p || !p.dias?.[dataStr]?.intervalos) return;

    p.dias[dataStr].intervalos.splice(idx, 1);
    renderizarEditorDatasEspeciaisSaaS();
    agendarAutoSaveDatasEspeciaisSaaS();
}

function fecharTodosDiasDataEspecialSaaS() {
    const p = carrinhoDatasEspeciais[periodoDataEspecialAtivoId];
    if (!p || !p.dias) return;

    Object.keys(p.dias).forEach((d) => {
        p.dias[d].status = 'fechado';
        p.dias[d].intervalos = [];
    });
    renderizarEditorDatasEspeciaisSaaS();
    agendarAutoSaveDatasEspeciaisSaaS();
}

function aplicarPrimeiroDiaDataEspecialSaaS() {
    const p = carrinhoDatasEspeciais[periodoDataEspecialAtivoId];
    if (!p || !p.dias) return;

    const keys = Object.keys(p.dias).sort();
    if (keys.length < 2) return;
    const modelo = p.dias[keys[0]];
    keys.slice(1).forEach((d) => {
        p.dias[d] = JSON.parse(JSON.stringify(modelo));
    });
    renderizarEditorDatasEspeciaisSaaS();
    agendarAutoSaveDatasEspeciaisSaaS();
}

function sincronizarUiPrazoFaxinaDatasEspeciaisSaaS(dias) {
    const diasValidos = [7, 30, 90].includes(parseInt(dias, 10)) ? parseInt(dias, 10) : 7;
    diasLimpezaDatasEspeciaisAtual = diasValidos;

    const badge = document.getElementById('badge-de-prazo-faxina');
    if (badge) badge.textContent = `${diasValidos}d`;

    document.querySelectorAll('#modal-de-faxina-saas .de-radio-card').forEach((card) => {
        const ehSelecionado = parseInt(card.dataset.val, 10) === diasValidos;
        card.classList.toggle('ativo', ehSelecionado);
        const radio = card.querySelector('input[type="radio"]');
        if (radio) radio.checked = ehSelecionado;
    });
}

function abrirModalFaxinaDatasEspeciaisSaaS() {
    if (navigator.vibrate) navigator.vibrate(20);
    const diasRam = (typeof diasLimpezaDatasEspeciaisGlobal !== 'undefined')
        ? parseInt(diasLimpezaDatasEspeciaisGlobal, 10)
        : diasLimpezaDatasEspeciaisAtual;
    sincronizarUiPrazoFaxinaDatasEspeciaisSaaS(diasRam);

    const hint = document.getElementById('de-mini-autosave-hint');
    if (hint) {
        hint.innerHTML = `<span class="material-icons" style="font-size:14px; color:#7c3aed;">cloud_done</span><span>Alterações salvas automaticamente</span>`;
    }

    const modal = document.getElementById('modal-de-faxina-saas');
    if (modal) modal.classList.add('aberto');
}

function fecharModalFaxinaDatasEspeciaisSaaS() {
    const modal = document.getElementById('modal-de-faxina-saas');
    if (modal) modal.classList.remove('aberto');
}

function selecionarPrazoFaxinaDatasEspeciaisSaaS(dias) {
    const diasValidos = [7, 30, 90].includes(parseInt(dias, 10)) ? parseInt(dias, 10) : 7;
    if (navigator.vibrate) navigator.vibrate(25);

    sincronizarUiPrazoFaxinaDatasEspeciaisSaaS(diasValidos);
    setStatusAutoSaveDatasEspeciais('salvando', 'Salvando...');

    const hint = document.getElementById('de-mini-autosave-hint');
    if (hint) {
        hint.innerHTML = `<span class="material-icons" style="font-size:14px; color:#7c3aed;">sync</span><span>Salvando...</span>`;
    }

    database.ref(`${raizBanco}/config/DiasLimpezaDatasEspeciais`).set(diasValidos)
        .then(() => {
            diasLimpezaDatasEspeciaisGlobal = diasValidos;
            window.diasLimpezaDatasEspeciaisGlobal = diasValidos;
            if (typeof configRegrasGlobal === 'object' && configRegrasGlobal) {
                configRegrasGlobal.DiasLimpezaDatasEspeciais = diasValidos;
            }
            setStatusAutoSaveDatasEspeciais('salvo', 'Salvo ✓');
            if (hint) {
                hint.innerHTML = `<span class="material-icons" style="font-size:14px; color:#10b981;">cloud_done</span><span>Salvo automaticamente ✓</span>`;
            }
        })
        .catch((err) => {
            console.error('Erro ao salvar prazo de auto-limpeza de Datas Especiais:', err);
            setStatusAutoSaveDatasEspeciais('alerta', 'Erro ao salvar');
            if (hint) {
                hint.innerHTML = `<span class="material-icons" style="font-size:14px; color:#dc2626;">error_outline</span><span>Erro ao salvar no banco</span>`;
            }
        });
}
