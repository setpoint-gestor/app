
"use strict";

// ==========================================
// 1. VARIÁVEIS GLOBAIS DO MÓDULO DE CADASTRO
// ==========================================

let perfisConfigGlobal = {};
let listenersJogadoresAtivos = false;
let refPerfisCadastroSaaS = null;
let cbPerfisCadastroSaaS = null;
let refJogadoresCadastroSaaS = null;
let cbJogadoresCadastroSaaS = null;
let modoEdicao = false;
let confeteJaDisparado = false;

function desligarListenersCadastroSaaS() {
    if (refPerfisCadastroSaaS && cbPerfisCadastroSaaS) {
        refPerfisCadastroSaaS.off('value', cbPerfisCadastroSaaS);
    }
    if (refJogadoresCadastroSaaS && cbJogadoresCadastroSaaS) {
        refJogadoresCadastroSaaS.off('value', cbJogadoresCadastroSaaS);
    }
    refPerfisCadastroSaaS = null;
    cbPerfisCadastroSaaS = null;
    refJogadoresCadastroSaaS = null;
    cbJogadoresCadastroSaaS = null;
    listenersJogadoresAtivos = false;
}

// ==========================================
// 2. INICIALIZAÇÃO DO MÓDULO AND ABAS
// ==========================================
function abrirModuloJogadores() {
    if (!exigirPermissaoPainelSaaS('gestao_jogadores')) return;
    navegarApp('tela-sub-jogadores');          
    mudarAbaJogadores('consulta'); 
	atualizarBadgePendentesSaaS();
	atualizarFaixaPendentesSaaS();
    ajustarTextosBotoesResponsivos(); // Ajusta os rótulos de acordo com o tamanho da tela

    if (!listenersJogadoresAtivos && raizBanco) {
        listenersJogadoresAtivos = true; 
        
        refPerfisCadastroSaaS = database.ref(`${raizBanco}/config/Perfis`);
        cbPerfisCadastroSaaS = (snap) => {
            perfisConfigGlobal = snap.val() || {
                'Admin': { cor: '#dc3545', abreviacao: 'Admin' },
                'Professor': { cor: '#198754', abreviacao: 'Prof' }, 
                'Financeiro': { cor: '#007bff', abreviacao: 'Fin' }
            };
            renderizarCheckboxesPerfis();
            renderizarCardsJogadores();  
        };
        refPerfisCadastroSaaS.on('value', cbPerfisCadastroSaaS);

        refJogadoresCadastroSaaS = database.ref(`${raizBanco}/jogadores`);
        cbJogadoresCadastroSaaS = (snap) => {
            jogadoresGlobal = snap.val() || {};
            renderizarCardsJogadores();
            checarAniversariosDoDia();
        };
        refJogadoresCadastroSaaS.on('value', cbJogadoresCadastroSaaS);
    }
}

// Número de cadastros aguardando aprovação, no cartão Cadastro do painel.
// Lê da memória do core.js. Só quem tem a chave Aprovar Cadastros vê.
function atualizarBadgePendentesSaaS() {
    const badge = document.getElementById('badge-pendentes-cadastro');
    if (!badge) return;
    if (!temPermissaoSaaS('aprovar_cadastros')) {
        badge.style.display = 'none';
        return;
    }
    const total = Object.values(cadastrosPendentesGlobal || {})
        .filter(p => p.emailConfirmado !== false).length;
    badge.textContent = total;
    badge.style.display = total > 0 ? '' : 'none';
}

// Limpeza de Cadastro: apaga pedidos da fila mais velhos que o prazo
// das Regras de Reserva. Prazo 0 = desativada, não apaga nada.
function limparCadastrosPendentesAntigosSaaS() {
    if (!temPermissaoSaaS('aprovar_cadastros')) return;
    const prazoDias = (typeof configRegrasGlobal !== 'undefined' && configRegrasGlobal &&
        configRegrasGlobal.DiasLimpezaCadastro !== undefined)
        ? parseInt(configRegrasGlobal.DiasLimpezaCadastro) : 30;
    if (!prazoDias || prazoDias <= 0) return;

    const limite = Date.now() - prazoDias * 24 * 60 * 60 * 1000;
    Object.entries(cadastrosPendentesGlobal || {}).forEach(([uid, pedido]) => {
        if (pedido.solicitadoEm && pedido.solicitadoEm < limite) {
            database.ref(`${raizBanco}/cadastros_pendentes/${uid}`).remove();
        }
    });
}


// Faixa e lista da fila de aprovação, dentro do Cadastro.
// Lê da memória do core.js. Só quem tem Aprovar Cadastros vê.
function atualizarFaixaPendentesSaaS() {
	limparCadastrosPendentesAntigosSaaS();
    const faixa = document.getElementById('faixa-pendentes-cadastro');
    if (!faixa) return;
    const total = Object.values(cadastrosPendentesGlobal || {})
        .filter(p => p.emailConfirmado !== false).length;
    const podeVer = temPermissaoSaaS('aprovar_cadastros') && total > 0;
    faixa.style.display = podeVer ? '' : 'none';
    if (podeVer) {
        document.getElementById('txt-faixa-pendentes').textContent =
            total === 1 ? '1 cadastro aguardando aprovação' : `${total} cadastros aguardando aprovação`;
    }
    const lista = document.getElementById('lista-pendentes-cadastro');
	if (!podeVer) lista.style.display = 'none';
	else if (lista.style.display !== 'none') renderizarListaPendentesSaaS();
}

function renderizarListaPendentesSaaS() {
    const lista = document.getElementById('lista-pendentes-cadastro');
    if (!lista) return;
    lista.innerHTML = Object.entries(cadastrosPendentesGlobal || {})
        .filter(([uid, p]) => p.emailConfirmado !== false).map(([uid, p]) => `
        <div style="background:${document.body.classList.contains('dark-mode') ? '#1f2937' : '#fff'}; border:1px solid #e5e5e5; border-radius:12px; padding:14px 16px; margin-bottom:10px; cursor:pointer;" onclick="abrirCadastroPendenteSaaS('${uid}')">
            <strong style="color:${document.body.classList.contains('dark-mode') ? '#f9fafb' : '#111'};">${p.nomeCompleto || ''}</strong> <span style="color:${document.body.classList.contains('dark-mode') ? '#d1d5db' : '#111'};">(${p.apelido || ''})</span><br>
            <span style="font-size:13px; color:${document.body.classList.contains('dark-mode') ? '#d1d5db' : '#555'};">${p.email || ''} • ${formatarWhatsAppSaaS(p.whatsapp)}<br>
            Solicitado em ${p.solicitadoEm ? new Date(p.solicitadoEm).toLocaleDateString('pt-BR') + ' às ' + new Date(p.solicitadoEm).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'}) : ''}</span>
        </div>`).join('');
}

function abrirFilaPendentesSaaS() {
    const lista = document.getElementById('lista-pendentes-cadastro');
    if (!lista) return;
    const aberta = lista.style.display !== 'none';
    if (aberta) { lista.style.display = 'none'; return; }
    renderizarListaPendentesSaaS();
    lista.style.display = '';
}

// Classe do jogador em botõezinhos: guarda no campo escondido
// e acende o botão escolhido.
function selecionarClasseJogadorSaaS(classe) {
    const campo = document.getElementById('inp-classe-jog');
    if (campo) campo.value = classe;
    document.querySelectorAll('.chip-classe-jog').forEach(chip => {
        chip.classList.toggle('ativo', chip.getAttribute('data-classe') === classe);
    });
}


// Monta a parte comum da tela de cadastro conforme o modo:
// 'novo', 'editar' ou 'pendente'. Define tudo, ligado e desligado,
// sempre do zero, para um modo não vazar para o outro.
function montarTelaCadastroSaaS(modo, pedido) {
    const ehPendente = modo === 'pendente';
    const ehEditar = modo === 'editar';

    document.getElementById('titulo-form-jog').textContent =
        ehPendente ? 'Cadastro Aguardando Aprovação' :
        ehEditar ? 'Editar Jogador' : 'Novo Cadastro';

    const subtitulo = document.getElementById('subtitulo-form-jog');
    const quando = ehPendente && pedido && pedido.solicitadoEm ? new Date(pedido.solicitadoEm) : null;
    subtitulo.textContent = quando ? 'Solicitado em ' + quando.toLocaleDateString('pt-BR') + ' às ' + quando.toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'}) : '';
    subtitulo.style.display = quando ? '' : 'none';

    document.getElementById('selo-pendente-jog').style.display = ehPendente ? '' : 'none';
    document.getElementById('decidir-depois-jogador').style.display = ehPendente ? '' : 'none';
	// Gerar nova senha temporária: só na edição de quem ainda não entrou
	const idEdicaoAtual = document.getElementById('chave-edicao-jog').value;
	const jogadorEdicao = idEdicaoAtual ? (jogadoresGlobal || {})[idEdicaoAtual] : null;
	document.getElementById('gerar-nova-senha-jogador').style.display =
		(ehEditar && jogadorEdicao && !jogadorEdicao.authUid) ? '' : 'none';
    document.getElementById('check-ativo-jog').style.display = ehEditar ? 'block' : 'none';
    document.getElementById('inp-email-jog').readOnly = ehPendente;

    const btnCancelar = document.getElementById('btn-cancelar-jogador');
    btnCancelar.textContent = ehPendente ? 'Recusar' : 'Cancelar';
    btnCancelar.style.backgroundColor = ehPendente ? '#dc3545' : '';
    btnCancelar.style.color = ehPendente ? '#fff' : '';
    btnCancelar.onclick = ehPendente ? recusarCadastroPendenteSaaS : fecharFormularioJogador;

    const btnSalvar = document.getElementById('btn-salvar-jogador');
    btnSalvar.textContent = ehPendente ? 'Aceitar' : 'Salvar Jogador';
    btnSalvar.onclick = ehPendente ? aceitarCadastroPendenteSaaS : salvarJogador;
}


// Abre o pedido pendente na tela de cadastro, para aprovar ou recusar.
// Lê da memória do core.js.
let uidPendenteAberto = null;

function abrirCadastroPendenteSaaS(uid) {
    const pedido = (cadastrosPendentesGlobal || {})[uid];
    if (!pedido) return;
    uidPendenteAberto = uid;

    document.getElementById('chave-edicao-jog').value = "";
    document.getElementById('inp-nome-jog').value = pedido.nomeCompleto || "";
    document.getElementById('inp-apelido-jog').value = pedido.apelido || "";
    document.getElementById('inp-niver-jog').value = pedido.niver || "";
    document.getElementById('inp-whats-jog').value = formatarWhatsAppSaaS(pedido.whatsapp);
    document.getElementById('inp-email-jog').value = pedido.email || "";
    document.getElementById('inp-socio-jog').value = "titular";
    document.getElementById('inp-genero-jog').value = "NAO_INFORMAR";
    document.getElementById('check-participa-ranking-jog').checked = true;
    selecionarClasseJogadorSaaS(pedido.classe || "");
    toggleCamposRankingSaaS(true);
    document.querySelectorAll('input[name="perfisDinamicos"]').forEach(c => c.checked = false);
    document.getElementById('check-ativo-jog').checked = true;
    montarTelaCadastroSaaS('pendente', pedido);
    document.getElementById('modal-form-jogador').style.display = 'flex';
}

// Relê o pedido no banco e só mantém o endereço se ele não estiver
// na carteira de nenhum jogador. Se estiver, o aparelho é de outra pessoa.
async function obterPedidoPendenteAtualSaaS(uid) {
    const snapshot = await database.ref(`${raizBanco}/cadastros_pendentes/${uid}`).once('value');
    const pedido = snapshot.val();
    if (!pedido || !pedido.fcmToken) return pedido;

    const snapJogadores = await database.ref(`${raizBanco}/jogadores`).once('value');
    const jogadores = snapJogadores.val() || {};
    const aparelhoDeJogador = Object.values(jogadores).some(jogador =>
        jogador && (jogador.fcmToken === pedido.fcmToken ||
            (jogador.fcmTokens && jogador.fcmTokens[pedido.fcmToken]))
    );

    return aparelhoDeJogador ? { ...pedido, fcmToken: null } : pedido;
}

// Aceitar o cadastro pendente: cria o jogador com os dados da tela,
// ligado à conta de login dele, e tira o pedido da fila, tudo de uma vez.
async function aceitarCadastroPendenteSaaS() {
    const pedido = await obterPedidoPendenteAtualSaaS(uidPendenteAberto);
    if (!pedido) return showToast('Pedido não encontrado na fila.', 'warning');

    const dados = lerDadosFormularioJogadorSaaS();
    if (!dados) return;

    const duplicado = Object.entries(jogadoresGlobal || {}).find(([id, j]) =>
        (j.email || '').trim().toLowerCase() === dados.email);
    if (duplicado) {
        const [idExistente, jogadorExistente] = duplicado;
        showPrompt('Cadastro Duplicado',
            `Já existe o jogador <b>${jogadorExistente.nomeCompleto || jogadorExistente.apelido}</b> com este e-mail neste clube.<br><br>Deseja vincular este login ao cadastro dele? Este login passa a abrir o cadastro dele.`,
            async () => {
                try {
                    const atualizacoes = {};
                    atualizacoes[`${raizBanco}/jogadores/${idExistente}/authUid`] = pedido.authUid || uidPendenteAberto;
                    atualizacoes[`${raizBanco}/jogadores/${idExistente}/email`] = dados.email;
                    if (pedido.fcmToken) {
                        atualizacoes[`${raizBanco}/jogadores/${idExistente}/fcmToken`] = pedido.fcmToken;
                        atualizacoes[`${raizBanco}/jogadores/${idExistente}/fcmTokens/${pedido.fcmToken}`] = true;
                    }
                    atualizacoes[`${raizBanco}/membros/${pedido.authUid || uidPendenteAberto}`] = idExistente;
                    atualizacoes[`${raizBanco}/cadastros_pendentes/${uidPendenteAberto}`] = null;
                    await database.ref().update(atualizacoes);
                    if (pedido.fcmToken && typeof enviarPushParaAtletaSaaS === 'function') {
                        enviarPushParaAtletaSaaS(idExistente, '🎾 Cadastro aprovado!', 'Seu cadastro foi aprovado. Já pode entrar no clube.', { tipo: 'CADASTRO_APROVADO', email: dados.email });
                    }
                    uidPendenteAberto = null;
                    showToast('Login vinculado ao cadastro existente!', 'success');
                    fecharFormularioJogador();
                } catch (e) {
                    showToast('Erro ao vincular o login.', 'error');
                }
            });
        return;
    }

    dados.ativo = true;
    dados.authUid = pedido.authUid || uidPendenteAberto;
    if (pedido.fcmToken) {
        dados.fcmToken = pedido.fcmToken;
        dados.fcmTokens = { [pedido.fcmToken]: true };
    }

    try {
        const novoId = database.ref(`${raizBanco}/jogadores`).push().key;
        const atualizacoes = {};
        atualizacoes[`${raizBanco}/jogadores/${novoId}`] = dados;
        atualizacoes[`${raizBanco}/membros/${dados.authUid}`] = novoId;
        atualizacoes[`${raizBanco}/cadastros_pendentes/${uidPendenteAberto}`] = null;
        await database.ref().update(atualizacoes);
        await sincronizarJogadorRankingSaaS(novoId, dados);
        if (pedido.fcmToken && typeof enviarPushParaAtletaSaaS === 'function') {
            enviarPushParaAtletaSaaS(novoId, '🎾 Cadastro aprovado!', 'Seu cadastro foi aprovado. Já pode entrar no clube.', { tipo: 'CADASTRO_APROVADO', email: dados.email });
        }
        uidPendenteAberto = null;
        showToast('Cadastro aprovado!', 'success');
        fecharFormularioJogador();
    } catch (e) {
        showToast('Erro ao aprovar o cadastro.', 'error');
    }
}


// Recusar o cadastro pendente: confirma antes e apaga o pedido da fila.
function recusarCadastroPendenteSaaS() {
    const pedido = (cadastrosPendentesGlobal || {})[uidPendenteAberto];
    if (!pedido) return showToast('Pedido não encontrado na fila.', 'warning');

    showPrompt('Recusar Cadastro', `Deseja recusar o cadastro de <b>${pedido.nomeCompleto || pedido.email}</b>? O pedido será apagado.`, async () => {
        try {
            const pedidoAtual = await obterPedidoPendenteAtualSaaS(uidPendenteAberto);
            if (!pedidoAtual) return showToast('Pedido não encontrado na fila.', 'warning');
            const fcmTokenPedido = pedidoAtual.fcmToken || null;
            const emailPedido = pedidoAtual.email || '';
            await database.ref(`${raizBanco}/cadastros_pendentes/${uidPendenteAberto}`).remove();
            if (fcmTokenPedido && typeof dispararPushCloudflare === 'function') {
                dispararPushCloudflare(fcmTokenPedido, '🎾 Cadastro não aprovado', 'Seu cadastro não foi aprovado neste clube. Fale com a secretaria para mais informações.', { tipo: 'CADASTRO_RECUSADO', email: emailPedido }, null);
            }
            uidPendenteAberto = null;
            showToast('Cadastro recusado.', 'success');
            fecharFormularioJogador();
        } catch (e) {
            showToast('Erro ao recusar o cadastro.', 'error'); 
        }
    });
}


function mudarAbaJogadores(abaId) {
    document.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.area-conteudo-jogadores').forEach(c => c.classList.remove('ativa'));
    
    if (abaId === 'consulta') {
        document.getElementById('btn-aba-consulta').classList.add('active');
        document.getElementById('conteudo-consulta').classList.add('ativa');
        
        // CORREÇÃO UX MOBILE: Auto-focus travado no celular para impedir o teclado invasivo
        if (window.innerWidth > 767) {
            document.getElementById('busca-jogador').focus();
        }

    } else if (abaId === 'aniversarios') {
        document.getElementById('btn-aba-aniversarios').classList.add('active');
        document.getElementById('conteudo-aniversarios').classList.add('ativa');
        renderizarAniversarios();
    }
}

/**
 * Filtro de Arquitetura de Conteúdo: Modifica cirurgicamente os rótulos dos botões 
 * para garantir o encaixe anatômico perfeito em telas de smartphones.
 */
function ajustarTextosBotoesResponsivos() {
    document.querySelectorAll('.pill-tabs .pill-btn').forEach(btn => {
        const texto = btn.textContent.trim();
        if (window.innerWidth <= 767) {
            if (texto.includes('Consulta')) btn.innerHTML = 'Consulta';
            if (texto.includes('Cadastro')) btn.innerHTML = 'Cadastro';
            if (texto.includes('Aniversários')) btn.innerHTML = 'Aniversários';
        } else {
            if (texto === 'Consulta') btn.innerHTML = '🔍 Consulta';
            if (texto === 'Cadastro') btn.innerHTML = '+ Novo Cadastro';
            if (texto === 'Aniversários') btn.innerHTML = '🎂 Aniversários';
        }
    });
}

function getCorDoPerfil(nomePerfil) {
    if (nomePerfil === 'Admin') return '#dc3545';
    if (perfisConfigGlobal[nomePerfil] && perfisConfigGlobal[nomePerfil].cor) return perfisConfigGlobal[nomePerfil].cor;
    return '#6c757d';
}

function getAbrevPerfil(nomePerfil) {
    if (perfisConfigGlobal[nomePerfil] && perfisConfigGlobal[nomePerfil].abreviacao) return perfisConfigGlobal[nomePerfil].abreviacao;
    return nomePerfil.substring(0, 5);
}

function capitalizarNome(str) {
    if (!str) return "";
    return str.toLowerCase().replace(/(?:^|\s)\S/g, function(a) { return a.toUpperCase(); });
}

function extrairIniciais(nome) {
    const partes = nome.trim().split(' ');
    if (partes.length === 1) return partes[0].substring(0, 2).toUpperCase();
    return (partes[0].charAt(0) + partes[partes.length - 1].charAt(0)).toUpperCase();
} 


// ==========================================
// 4. RENDERIZAÇÃO DOS SÓCIOS & FILTROS AVANÇADOS
// ==========================================

function renderizarCardsJogadores() {
    const container = document.getElementById('cards-jogadores');
    if (!container) return;
    container.innerHTML = '';
    
    // Assegura que o menu de perfis esteja alimentado com as opções do clube
    popularDropdownPerfisFiltroSaaS();

    const elBusca = document.getElementById('busca-jogador');
    const busca = elBusca ? elBusca.value.toLowerCase().trim() : "";
    
    const elStatus = document.getElementById('filtro-status');
    const filtroStatus = elStatus ? elStatus.value : 'todos';

    const elVinculo = document.getElementById('filtro-vinculo');
    const filtroVinculo = elVinculo ? elVinculo.value : 'todos';

    const elGenero = document.getElementById('filtro-genero');
    const filtroGenero = elGenero ? elGenero.value : 'todos';

    const elRankAtivo = document.getElementById('filtro-ranking-ativo');
    const filtroRankAtivo = elRankAtivo ? elRankAtivo.value : 'todos';

    const elRankClasse = document.getElementById('filtro-ranking-classe');
    const filtroRankClasse = elRankClasse ? elRankClasse.value : 'todas';

    const perfisMarcados = Array.from(document.querySelectorAll('#lista-perfis-dinamicos-filtro input[type="checkbox"]:checked')).map(c => c.value);

    const totalGeral = Object.keys(jogadoresGlobal).length;
    let arrJogadores = Object.keys(jogadoresGlobal).map(id => ({ id, dados: jogadoresGlobal[id] }));
    arrJogadores.sort((a, b) => (a.dados.nomeCompleto || "").localeCompare(b.dados.nomeCompleto || ""));

    let exibidos = 0;
    arrJogadores.forEach(jog => {
        const dados = jog.dados;
        const nomeReal = dados.nomeCompleto || "Sem Nome";
        const apelido = dados.apelido ? dados.apelido.toLowerCase() : "";
        const isAtivo = dados.ativo !== false; 

        // 1. Filtro de Status da Conta
        if (filtroStatus === 'ativos' && !isAtivo) return;
        if (filtroStatus === 'inativos' && isAtivo) return;

        // 2. Filtro de Vínculo no Clube
        if (filtroVinculo !== 'todos') {
            const vinculoAtleta = (dados.socio || 'titular').toLowerCase();
            if (vinculoAtleta !== filtroVinculo.toLowerCase()) return;
        }

        // 3. Filtro de Gênero
        if (filtroGenero !== 'todos') {
            const generoAtleta = (dados.genero || 'NAO_INFORMAR').toUpperCase();
            if (generoAtleta !== filtroGenero.toUpperCase()) return;
        }

        // 4. Filtro de Ranking (Chave de Inscrição e Classe)
        if (filtroRankAtivo === 'sim' && dados.participaRanking === false) return;
        if (filtroRankAtivo === 'nao' && dados.participaRanking !== false) return;

        if (filtroRankClasse !== 'todas') {
            if (dados.participaRanking === false) return;
            const classeAtleta = (dados.classe || '').toUpperCase();
            if (classeAtleta !== filtroRankClasse.toUpperCase()) return;
        }

        // 5. Filtro de Perfis Especiais (Exige todos os cargos selecionados)
        if (perfisMarcados.length > 0) {
            const temTodos = perfisMarcados.every(p => dados.perfis && dados.perfis[p] === true);
            if (!temTodos) return;
        }

        // 6. Filtro Textual (Nome Completo ou Apelido)
        if (busca !== "" && !nomeReal.toLowerCase().includes(busca) && !apelido.toLowerCase().includes(busca)) return;

        exibidos++;
        let badgesHtml = '';
        const corVinculo = dados.socio === 'visitante' ? '#f39c12' : '#3498db';
        badgesHtml += `<span class="badge" style="background-color: ${corVinculo}">${dados.socio === 'visitante' ? 'Staff' : (dados.socio ? capitalizarNome(dados.socio) : 'Sócio')}</span>`;

        if (dados.perfis) {
            Object.keys(dados.perfis).forEach(p => {
                if (dados.perfis[p] === true) badgesHtml += `<span class="badge" style="background-color: ${getCorDoPerfil(p)}">${getAbrevPerfil(p)}</span>`;
            });
        }

        const esc = (typeof escapeHtmlSaaS === 'function') ? escapeHtmlSaaS : (s => String(s || ''));
        const card = document.createElement('div');
        card.className = `player-card ${isAtivo ? '' : 'jogador-inativo'}`;
        const nomeEscapadoAttr = esc(nomeReal).replace(/&#039;/g, "\\'");

        card.innerHTML = `
            <div class="player-avatar">${esc(extrairIniciais(nomeReal))}</div>
            <div class="player-info">
                <h4 class="player-name">${esc(capitalizarNome(nomeReal))}</h4>
                <div style="font-size: 13px; color: #7f8c8d; margin-bottom: 5px;">Apelido: ${esc(capitalizarNome(dados.apelido))}</div>
                <div class="player-badges">${badgesHtml}</div>
            </div>
            <div class="kebab-container">
                <button class="btn-kebab" onclick="toggleKebabMenu(event, '${esc(jog.id)}')"><i class="material-icons">more_vert</i></button>
                <div id="dropdown-${esc(jog.id)}" class="dropdown-kebab">
                    <button class="dropdown-item" onclick="event.stopPropagation(); acaoEditarKebab('${esc(jog.id)}')"><i class="material-icons" style="color: #3498db;">edit</i> Editar Dados</button>
                    <button class="dropdown-item" onclick="event.stopPropagation(); acaoBloquearKebab('${esc(jog.id)}')"><i class="material-icons" style="color: #f39c12;">${isAtivo ? 'block' : 'check_circle'}</i> ${isAtivo ? 'Bloquear Sócio' : 'Ativar Sócio'}</button>
                    <button class="dropdown-item" onclick="event.stopPropagation(); acaoWhatsAppKebab('${esc(jog.id)}')"><i class="material-icons" style="color: #27ae60;">chat</i> WhatsApp</button>
                    <button class="dropdown-item item-excluir" onclick="event.stopPropagation(); acaoExcluirKebab('${esc(jog.id)}', '${nomeEscapadoAttr}')"><i class="material-icons">delete</i> Excluir Conta</button>
                </div>
            </div>`;
        container.appendChild(card);
    });

    const txtContador = document.getElementById('txt-qtd-jogadores');
    if (txtContador) {
        const temFiltroAtivo = (busca !== "" || filtroStatus !== 'todos' || filtroVinculo !== 'todos' || filtroGenero !== 'todos' || filtroRankAtivo !== 'todos' || filtroRankClasse !== 'todas' || perfisMarcados.length > 0);
        txtContador.textContent = temFiltroAtivo ? `Mostrando ${exibidos} de ${totalGeral} sócios` : `${totalGeral} sócio(s) cadastrado(s)`;
    }
}

function filtrarCardsJogadores() { 
    renderizarCardsJogadores(); 
}

// Alterna abertura da gaveta de filtros e limpa automaticamente todos os critérios de busca
function toggleGavetaFiltrosCadastroSaaS(btn) {
    const drawer = document.getElementById('drawer-filtros-cadastro');
    if (!drawer) return;
    const isOpen = drawer.style.display === 'block';
    drawer.style.display = isOpen ? 'none' : 'block';
    if (btn) btn.classList.toggle('active', !isOpen);
    if (!isOpen) popularDropdownPerfisFiltroSaaS();

    limparTodosFiltrosPesquisaSaaS();
}

// Reseta todos os seletores, caixas de texto e checkboxes para o estado limpo original
function limparTodosFiltrosPesquisaSaaS() {
    const elBusca = document.getElementById('busca-jogador');
    const elStatus = document.getElementById('filtro-status');
    const elVinculo = document.getElementById('filtro-vinculo');
    const elGenero = document.getElementById('filtro-genero');
    const elRankAtivo = document.getElementById('filtro-ranking-ativo');
    const elRankClasse = document.getElementById('filtro-ranking-classe');

    if (elBusca) elBusca.value = '';
    if (elStatus) elStatus.value = 'todos';
    if (elVinculo) elVinculo.value = 'todos';
    if (elGenero) elGenero.value = 'todos';
    if (elRankAtivo) elRankAtivo.value = 'todos';
    if (elRankClasse) {
        elRankClasse.value = 'todas';
        elRankClasse.disabled = false;
    }

    const containerPerfis = document.getElementById('container-multiselect-perfis');
    if (containerPerfis) containerPerfis.classList.remove('open');

    selecionarTodosPerfisFiltroSaaS(false);
}

// Abre/fecha a bandeja suspensa de perfis múltiplos
function toggleDropdownPerfisCadastroSaaS(event) {
    if (event) event.stopPropagation();
    const container = document.getElementById('container-multiselect-perfis');
    if (container) container.classList.toggle('open');
}

// Popula os checkboxes de perfis dinamicamente com base nas configurações da arena
function popularDropdownPerfisFiltroSaaS() {
    const containerFiltro = document.getElementById('lista-perfis-dinamicos-filtro');
    if (!containerFiltro || !perfisConfigGlobal) return;
    
    const chavesPerfis = Object.keys(perfisConfigGlobal);
	if (chavesPerfis.length === 0) return;

	// Se a lista de perfis não mudou, não reconstrói (evita travamento)
	const assinaturaPerfis = chavesPerfis.join('|');
	if (containerFiltro.dataset.assinaturaPerfis === assinaturaPerfis) return;
	containerFiltro.dataset.assinaturaPerfis = assinaturaPerfis;
    
    const marcadosAntes = Array.from(containerFiltro.querySelectorAll('input:checked')).map(c => c.value);
    containerFiltro.innerHTML = '';
    chavesPerfis.forEach(nomePerfil => {
        const label = document.createElement('label');
        label.className = 'multiselect-item';
        const estaMarcado = marcadosAntes.includes(nomePerfil) ? 'checked' : '';
        label.innerHTML = `<input type="checkbox" value="${nomePerfil}" ${estaMarcado} onchange="atualizarResumoPerfisFiltroSaaS(); filtrarCardsJogadores();"> ${nomePerfil}`;
        containerFiltro.appendChild(label);
    });
    atualizarResumoPerfisFiltroSaaS();
}

// Atualiza o texto resumo no cabeçalho do dropdown de perfis
function atualizarResumoPerfisFiltroSaaS() {
    const container = document.getElementById('container-multiselect-perfis');
    if (!container) return;
    const checks = container.querySelectorAll('.multiselect-options-list input[type="checkbox"]:checked');
    const txtResumo = document.getElementById('txt-resumo-perfis');
    if (!txtResumo) return;

    if (checks.length === 0) {
        txtResumo.textContent = "Cargos: Qualquer um";
        txtResumo.style.fontWeight = "500";
        txtResumo.style.color = "";
    } else if (checks.length === 1) {
        txtResumo.textContent = `Cargo: ${checks[0].value}`;
        txtResumo.style.fontWeight = "700";
        txtResumo.style.color = "var(--cor-primaria, #28a745)";
    } else {
        const nomes = Array.from(checks).map(c => c.value);
        txtResumo.textContent = `Cargos: ${nomes.join(', ')}`;
        txtResumo.style.fontWeight = "700";
        txtResumo.style.color = "var(--cor-primaria, #28a745)";
    }
}

// Ações rápidas de Marcar Todos ou Limpar Perfis
function selecionarTodosPerfisFiltroSaaS(marcar) {
    const container = document.getElementById('container-multiselect-perfis');
    if (!container) return;
    const checks = container.querySelectorAll('.multiselect-options-list input[type="checkbox"]');
    checks.forEach(c => c.checked = marcar);
    atualizarResumoPerfisFiltroSaaS();
    filtrarCardsJogadores();
}

// Alternância inteligente do ranking (desativa a classe se a chave for 'não')
function tratarTrocaFiltroRankingSaaS(valor) {
    const selClasse = document.getElementById('filtro-ranking-classe');
    if (selClasse) {
        if (valor === 'nao') {
            selClasse.value = 'todas';
            selClasse.disabled = true;
        } else {
            selClasse.disabled = false;
        }
    }
    filtrarCardsJogadores();
}

// Fecha o dropdown múltiplo ao clicar fora dele
window.addEventListener('click', (e) => {
    const container = document.getElementById('container-multiselect-perfis');
    if (container && !container.contains(e.target)) {
        container.classList.remove('open');
    }
});

// ==========================================
// 5. INTERAÇÕES DO MENU 3 PONTINHOS (KEBAB)
// ==========================================
function toggleKebabMenu(event, id) {
    event.stopPropagation();
    const dropdown = document.getElementById(`dropdown-${id}`);
    const estaAtivo = dropdown.classList.contains('ativo');
    
    document.querySelectorAll('.dropdown-kebab').forEach(d => d.classList.remove('ativo'));
    
    if (!estaAtivo) {
        dropdown.classList.add('ativo');
    }
}

function acaoEditarKebab(id) { 
    if (jogadoresGlobal[id]) abrirFormularioEdicao(id, jogadoresGlobal[id]); 
}

function acaoBloquearKebab(id) { 
    if (jogadoresGlobal[id]) bloquearJogadorRapido(id, jogadoresGlobal[id].ativo !== false); 
}

function acaoWhatsAppKebab(id) {  
    if (jogadoresGlobal[id]) chamarWhatsAppJogador(jogadoresGlobal[id].whatsapp || ''); 
}

function acaoExcluirKebab(id, nomeReal) { 
    confirmarExclusaoJogador(id, nomeReal); 
}

function renderizarCheckboxesPerfis() {
    const container = document.getElementById('roles-grid-container');
    if (!container) return;

    container.innerHTML = '';
    Object.keys(perfisConfigGlobal).forEach(nomePerfil => {
        const label = document.createElement('label');
        label.innerHTML = `<input type="checkbox" name="perfisDinamicos" value="${nomePerfil}"> ${nomePerfil}`;
        container.appendChild(label);
    });
}

// Função auxiliar de alternância visual do ranking
function toggleCamposRankingSaaS(ativo) {
    const box = document.getElementById('container-campos-ranking-jog');
    if (box) {
        box.style.opacity = ativo ? '1' : '0.4';
        box.style.pointerEvents = ativo ? 'auto' : 'none';
    }
}

function abrirFormularioNovoJogador() {
    modoEdicao = false;
    document.getElementById('chave-edicao-jog').value = "";
    document.getElementById('inp-nome-jog').value = ""; 
    document.getElementById('inp-nome-jog').disabled = false;
    document.getElementById('inp-apelido-jog').value = ""; 
    document.getElementById('inp-niver-jog').value = "";
    document.getElementById('inp-whats-jog').value = ""; 
    document.getElementById('inp-email-jog').value = "";
    document.getElementById('inp-socio-jog').value = "titular"; 
    document.getElementById('inp-genero-jog').value = "NAO_INFORMAR";
    document.getElementById('check-participa-ranking-jog').checked = true;
    selecionarClasseJogadorSaaS("");
    
    toggleCamposRankingSaaS(true);

    document.querySelectorAll('input[name="perfisDinamicos"]').forEach(c => c.checked = false);
    
    document.getElementById('check-ativo-jog').checked = true; 

	montarTelaCadastroSaaS('novo');
	atualizarFaixaStatus();
	document.getElementById('modal-form-jogador').style.display = 'flex';
}

function abrirFormularioEdicao(idFirebase, dados) {
    modoEdicao = true;
    document.getElementById('chave-edicao-jog').value = idFirebase;
    document.getElementById('inp-nome-jog').value = dados.nomeCompleto || "";
    document.getElementById('inp-apelido-jog').value = dados.apelido || "";
    document.getElementById('inp-niver-jog').value = dados.niver || "";
    document.getElementById('inp-whats-jog').value = formatarWhatsAppSaaS(dados.whatsapp);
    document.getElementById('inp-email-jog').value = dados.email || "";
    document.getElementById('inp-socio-jog').value = dados.socio || "titular";
    document.getElementById('inp-genero-jog').value = dados.genero || "NAO_INFORMAR";
    
    const participaRanking = (dados.participaRanking !== false);
    document.getElementById('check-participa-ranking-jog').checked = participaRanking;
    selecionarClasseJogadorSaaS(dados.classe || "");
    
    toggleCamposRankingSaaS(participaRanking);

    document.querySelectorAll('input[name="perfisDinamicos"]').forEach(c => {
        c.checked = !!(dados.perfis && dados.perfis[c.value]);
    });
    
    document.getElementById('check-ativo-jog').checked = dados.ativo !== false;

	montarTelaCadastroSaaS('editar');
	atualizarFaixaStatus();
	document.getElementById('modal-form-jogador').style.display = 'flex';
}


/* ======================================================== */
/* 🏆 AUXILIAR DE SINCRONIZAÇÃO AUTOMÁTICA COM O RANKING    */
/* ======================================================== */
async function sincronizarJogadorRankingSaaS(idJogador, dados) {
    if (!raizBanco || !idJogador) return;

    try {
        // 1. Busca configurações gerais do ranking
        const snapConfig = await database.ref(`${raizBanco}/config/ranking`).once('value');
        const configRanking = snapConfig.val() || {};
        const modoGenero = configRanking.divisaoGenero || 'separado';

        // 2. Determina a chave da tabela (ex: B_MASCULINO, B_FEMININO ou B_UNIFICADO)
        const classe = (dados.classe || 'A').toUpperCase();
        let generoKey = (dados.genero || 'MASCULINO').toUpperCase();
        if (generoKey === 'NAO_INFORMAR') generoKey = 'MASCULINO';

        const chaveTabela = (modoGenero === 'unificado') ? `${classe}_UNIFICADO` : `${classe}_${generoKey}`;
        const refTabelas = `${raizBanco}/ranking/tabelas`;

        // 3. Lê as tabelas atuais do banco
        const snapTabelas = await database.ref(refTabelas).once('value');
        const tabelasAtuais = snapTabelas.val() || {};

        let tabelasModificadas = false;

        // 4. Faxina: Se o atleta desativou o ranking ou mudou de classe/gênero, remove da tabela antiga
        Object.keys(tabelasAtuais).forEach(nomeTab => {
            if (Array.isArray(tabelasAtuais[nomeTab])) {
                const idx = tabelasAtuais[nomeTab].indexOf(idJogador);
                if (idx !== -1) {
                    if (!dados.participaRanking || nomeTab !== chaveTabela) {
                        tabelasAtuais[nomeTab].splice(idx, 1);
                        tabelasModificadas = true;
                    }
                }
            }
        });

        // 5. Atualiza o banco caso tenha havido remoção de categoria antiga
        if (tabelasModificadas) {
            await database.ref(refTabelas).set(tabelasAtuais);
        }

    } catch (e) {
        console.error("Erro ao sincronizar jogador no ranking:", e);
    }
}


// Leitura única dos campos da tela de cadastro, com validação.
// Usada pelo Salvar e pelo Aceitar pendente. Retorna null se inválido.
function lerDadosFormularioJogadorSaaS() {
    const nomeRaw = document.getElementById('inp-nome-jog').value.trim().toUpperCase();
    let apelidoRaw = document.getElementById('inp-apelido-jog').value.trim();
    const niver = document.getElementById('inp-niver-jog').value.trim();
    const whatsapp = document.getElementById('inp-whats-jog').value.trim();
    const email = document.getElementById('inp-email-jog').value.trim().toLowerCase();
    const socio = document.getElementById('inp-socio-jog').value;
    const genero = document.getElementById('inp-genero-jog').value;
    const participaRanking = document.getElementById('check-participa-ranking-jog').checked;
    const classe = document.getElementById('inp-classe-jog').value;
    const isAtivo = document.getElementById('check-ativo-jog').checked;

    const whatsLimpo = normalizarWhatsAppSaaS(whatsapp);
	const whatsValido = whatsLimpo.length === 11 ||
		(whatsapp.trim().startsWith('+') && whatsLimpo.length >= 12 && whatsLimpo.length <= 15);

	if (!nomeRaw || !apelidoRaw || !whatsapp || !email) {
			showToast("Nome, Apelido, WhatsApp e E-mail são obrigatórios.", 'warning');
			return null;
		}

	if (!whatsValido) {
		showToast("Digite um WhatsApp do jogador válido com DDD (ex: 41999998888).", "warning");
		return null;
	}

    apelidoRaw = apelidoRaw.toLowerCase().replace(/\b\w/g, l => l.toUpperCase());

    const perfisObj = {};
    document.querySelectorAll('input[name="perfisDinamicos"]:checked').forEach(c => perfisObj[c.value] = true);

    return {
        nomeCompleto: nomeRaw,
        apelido: apelidoRaw,
        socio,
        genero,
        participaRanking,
        classe,
        niver,
        whatsapp: whatsLimpo,
        email,
        ativo: isAtivo,
        perfis: perfisObj
    };
}

// Janela da senha temporária: gestor marca WhatsApp, e-mail ou os dois
// e clica em Enviar. As caixinhas começam vazias e o botão Enviar
// só acende com pelo menos uma marcada. Quem envia é o gestor.
let senhaTemporariaPendenteSaaS = null;

function mostrarSenhaTemporariaSaaS(dados, senhaTemporaria) {
    senhaTemporariaPendenteSaaS = { dados, senhaTemporaria };
    fecharJanelaSenhaTemporariaSaaS();

    const janela = document.createElement('div');
    janela.id = 'janela-senha-temporaria';
    janela.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,.55); display:flex; align-items:center; justify-content:center; z-index:999999; padding:16px;';
    janela.innerHTML = `
        <div style="background:${document.body.classList.contains('dark-mode') ? '#1f2937' : '#fff'}; border-radius:20px; overflow:hidden; width:100%; max-width:420px; text-align:center; box-shadow:0 20px 50px rgba(0,0,0,.3);">
            <div style="background:linear-gradient(135deg,#166534 0%,#22c55e 100%); color:#fff; padding:22px; font-size:22px; font-weight:800;">Senha Temporária</div>
            <div style="padding:24px;">
                <div style="color:${document.body.classList.contains('dark-mode') ? '#d1d5db' : '#555'}; font-weight:700;">${dados.nomeCompleto}</div>
                <div style="font-size:30px; font-weight:800; letter-spacing:3px; margin:14px 0 20px; color:#166534;">${senhaTemporaria}</div>
                <div style="text-align:left; font-weight:700; margin-bottom:10px; color:${document.body.classList.contains('dark-mode') ? '#d1d5db' : '#111'};">Enviar para o jogador por:</div>
                <label style="display:flex; gap:10px; align-items:center; text-align:left; padding:13px 14px; border:1.5px solid #25d366; background:rgba(37,211,102,.08); border-radius:12px; margin-bottom:10px; cursor:pointer;">
                    <input id="chk-enviar-senha-whats" type="checkbox" onchange="atualizarBotaoEnviarSenhaSaaS()" style="width:20px; height:20px; accent-color:#25d366;">
                    <span><b style="color:${document.body.classList.contains('dark-mode') ? '#d1d5db' : '#111'};">WhatsApp</b><br><span style="color:#666; font-size:14px;">${formatarWhatsAppSaaS(dados.whatsapp)}</span></span>
                </label>
                <label style="display:flex; gap:10px; align-items:center; text-align:left; padding:13px 14px; border:1.5px solid #0d6efd; background:rgba(13,110,253,.07); border-radius:12px; margin-bottom:18px; cursor:pointer;">
                    <input id="chk-enviar-senha-email" type="checkbox" onchange="atualizarBotaoEnviarSenhaSaaS()" style="width:20px; height:20px; accent-color:#0d6efd;">
                    <span><b style="color:${document.body.classList.contains('dark-mode') ? '#d1d5db' : '#111'};">E-mail</b><br><span style="color:#666; font-size:14px;">${dados.email}</span></span>
                </label>
                <button id="btn-enviar-senha" type="button" disabled onclick="enviarSenhaTemporariaSelecionadosSaaS()" style="width:100%; padding:15px; border:none; border-radius:12px; background:#9ca3af; color:#fff; font-size:17px; font-weight:800; cursor:not-allowed;">Enviar</button>
                <div onclick="fecharJanelaSenhaTemporariaSaaS()" style="margin-top:16px; color:#888; font-size:15px; cursor:pointer;">Fechar sem enviar</div>
            </div>
        </div>`;
    document.body.appendChild(janela);
}

function atualizarBotaoEnviarSenhaSaaS() {
    const ativo = document.getElementById('chk-enviar-senha-whats').checked ||
        document.getElementById('chk-enviar-senha-email').checked;
    const btn = document.getElementById('btn-enviar-senha');
    btn.disabled = !ativo;
    btn.style.background = ativo ? 'linear-gradient(135deg,#166534 0%,#22c55e 100%)' : '#9ca3af';
    btn.style.cursor = ativo ? 'pointer' : 'not-allowed';
}

function fecharJanelaSenhaTemporariaSaaS() {
    const janela = document.getElementById('janela-senha-temporaria');
    if (janela) janela.remove();
}

function mensagemSenhaTemporariaSaaS() {
    const { dados, senhaTemporaria } = senhaTemporariaPendenteSaaS;

    let nomeClube = '';
    const elNomeClube = document.getElementById('txt-nome-clube');
    if (elNomeClube && elNomeClube.textContent && elNomeClube.textContent.trim() !== 'Carregando...') {
        nomeClube = elNomeClube.textContent.trim().toUpperCase();
    } else {
        const salvo = localStorage.getItem('setpoint_jogador_clube_nome');
        if (salvo && salvo.trim()) nomeClube = salvo.trim().toUpperCase();
    }

    return `🎾 *${nomeClube}*\n` +
        `*Seu acesso foi criado!*\n\n` +
        `Olá, ${dados.apelido}! 👋\n` +
        `Seu cadastro já está pronto.\n` +
        `Acesse o app SetPoint Gestor:\n\n` +
        `📧 E-mail: ${dados.email}\n` +
        `🔑 Senha temporária: ${senhaTemporaria}\n\n` +
        `Na primeira entrada, o sistema pede para você criar a sua senha definitiva.\n\n` +
        `_Bem-vindo e bom jogo!_ 🎾`;
}

function enviarSenhaTemporariaSelecionadosSaaS() {
    const { dados } = senhaTemporariaPendenteSaaS;
    const chkWhats = document.getElementById('chk-enviar-senha-whats');
    const chkEmail = document.getElementById('chk-enviar-senha-email');
    const mensagem = mensagemSenhaTemporariaSaaS();

    if (chkWhats.checked && chkEmail.checked) {
        // Os dois marcados: abre o WhatsApp primeiro e deixa a janela
        // aberta para enviar o e-mail ao voltar, um de cada vez.
        const digitos = dados.whatsapp.replace(/\D/g, '');
        const numero = digitos.length > 11 ? digitos : '55' + digitos;
        chkWhats.checked = false;
        chkWhats.disabled = true;
        document.getElementById('btn-enviar-senha').textContent = 'Enviar e-mail';
        window.location.href = `whatsapp://send?phone=${numero}&text=${encodeURIComponent(mensagem)}`;
        return;
    }

    if (chkWhats.checked) {
        const digitos = dados.whatsapp.replace(/\D/g, '');
        const numero = digitos.length > 11 ? digitos : '55' + digitos;
        window.location.href = `whatsapp://send?phone=${numero}&text=${encodeURIComponent(mensagem)}`;
    }
    if (chkEmail.checked) {
        const assunto = encodeURIComponent('Seu acesso ao SetPoint Gestor');
        const mensagemEmail = mensagem.replace(/[*_]/g, '');
        window.open(`mailto:${dados.email}?subject=${assunto}&body=${encodeURIComponent(mensagemEmail)}`, '_self');
    }
    fecharJanelaSenhaTemporariaSaaS();
}

async function salvarJogador() {
    const dadosSalvar = lerDadosFormularioJogadorSaaS();
    if (!dadosSalvar) return;

    const idEdicao = modoEdicao ? document.getElementById('chave-edicao-jog').value : null;
    const existente = idEdicao ? (jogadoresGlobal || {})[idEdicao] : null;

    const emailDuplicado = Object.entries(jogadoresGlobal || {}).some(([id, j]) =>
        id !== idEdicao && (j.email || '').trim().toLowerCase() === dadosSalvar.email);
    if (emailDuplicado) {
        return showToast('Já existe jogador com este e-mail neste clube.', 'warning');
    }

    // Jogador ainda sem conta: gera senha temporária e guarda só a
	// impressão digital. A conta nasce na primeira entrada dele,
	// já com a senha definitiva que ele criar.
	let senhaTemporaria = null;
	if (!existente || !existente.authUid) {
		const gerada = await gerarSenhaTemporariaJogadorSaaS();
		dadosSalvar.senhaTemporariaHash = gerada.senhaTemporariaHash;
		senhaTemporaria = gerada.senhaTemporaria;
	}

    const refJogadores = `${raizBanco}/jogadores`;
    try {
        let idJogador = idEdicao;
        if (modoEdicao) {
            await database.ref(`${refJogadores}/${idEdicao}`).update(dadosSalvar);
        } else {
            const novaRef = database.ref(refJogadores).push();
            await novaRef.set(dadosSalvar);
            idJogador = novaRef.key;
            document.getElementById('busca-jogador').value = "";
        }
        await sincronizarJogadorRankingSaaS(idJogador, dadosSalvar);
        await sincronizarPrimeiroAcessoSaaS(idJogador, dadosSalvar);
        showToast(modoEdicao ? "Cadastro atualizado!" : "Jogador cadastrado!", "success");
        fecharFormularioJogador();
        if (senhaTemporaria) mostrarSenhaTemporariaSaaS(dadosSalvar, senhaTemporaria);
    } catch (e) {
        showToast("Erro ao salvar o cadastro.", "error");
    }
}

// Gera uma senha temporária nova para jogador que ainda não entrou.
// A antiga deixa de valer na hora. Abre a mesma janela de envio.
async function gerarNovaSenhaTemporariaSaaS() {
    const idJogador = document.getElementById('chave-edicao-jog').value;
    const jogador = idJogador ? (jogadoresGlobal || {})[idJogador] : null;
    if (!jogador || jogador.authUid) return;

    const gerada = await gerarSenhaTemporariaJogadorSaaS();
    try {
        await database.ref(`${raizBanco}/jogadores/${idJogador}/senhaTemporariaHash`)
            .set(gerada.senhaTemporariaHash);
        await sincronizarPrimeiroAcessoSaaS(idJogador, { ...jogador, senhaTemporariaHash: gerada.senhaTemporariaHash });
        fecharFormularioJogador();
        mostrarSenhaTemporariaSaaS(jogador, gerada.senhaTemporaria);
    } catch (e) {
        showToast('Erro ao gerar a nova senha temporária.', 'error');
    }
}


function fecharFormularioJogador() { 
    document.getElementById('modal-form-jogador').style.display = 'none'; 
}

function atualizarFaixaStatus() {
    const Counseling = document.getElementById('faixa-status-jog'); 
    const titulo = document.getElementById('titulo-form-jog'); 
    const isAtivo = document.getElementById('check-ativo-jog').checked;
    
    Counseling.className = isAtivo ? "faixa-status faixa-verde" : "faixa-status faixa-vermelha";
    titulo.textContent = modoEdicao ? (isAtivo ? "Editar Jogador (Ativo)" : "Editar Jogador (Inativo)") : "Novo Cadastro";
}

document.addEventListener('DOMContentLoaded', () => {
    const inpNiver = document.getElementById('inp-niver-jog'); 
       
    if (inpNiver) { 
        inpNiver.addEventListener('input', function(e) { 
            let x = e.target.value.replace(/\D/g, '').match(/(\d{0,2})(\d{0,2})(\d{0,4})/); 
            e.target.value = !x[2] ? x[1] : x[1] + '/' + x[2] + (x[3] ? '/' + x[3] : ''); 
        }); 
    }
});

async function bloquearJogadorRapido(id, statusAtual) { 
    try { 
        await database.ref(`${raizBanco}/jogadores/${id}`).update({ ativo: !statusAtual }); 
        showToast(`Status alterado com sucesso!`, 'success'); 
    } catch(e) { 
        showToast('Erro ao atualizar status.', 'error'); 
    } 
}

function chamarWhatsAppJogador(num) { 
    if (!num) return showToast('Sócio sem telefone.', 'warning'); 
    const limpo = num.replace(/\D/g, ''); 
    window.open(`https://wa.me/${limpo.length > 11 ? limpo : '55' + limpo}`, '_blank');  
}

function confirmarExclusaoJogador(id, nome) {
    showPrompt("Excluir Cadastro", `Deseja excluir permanentemente <b>${capitalizarNome(nome)}</b>?`, async () => {
        try {
            const atletaObj = (typeof jogadoresGlobal !== 'undefined' && jogadoresGlobal && jogadoresGlobal[id])
                ? jogadoresGlobal[id]
                : {};
            const nomeCompletoAtleta = (atletaObj.nomeCompleto || nome || "Atleta").trim();
            const apelidoAtleta = (atletaObj.apelido || nomeCompletoAtleta.split(' ')[0]).trim();
            const vinculoAtleta = atletaObj.socio || "titular";

            const autorExclusao = (typeof isGestorLogado !== 'undefined' && isGestorLogado)
                ? "Administração (Gestor)"
                : `${localStorage.getItem('jogadorLogadoNome') || "Administrador"} (Admin)`;

            await database.ref(`${raizBanco}/jogadores/${id}`).remove();
            if (atletaObj.authUid) {
                database.ref(`${raizBanco}/membros/${atletaObj.authUid}`).remove().catch(() => {});
            }
            await sincronizarPrimeiroAcessoSaaS(id, { ...atletaObj, senhaTemporariaHash: null }).catch(() => {});
            database.ref(`${raizBanco}/usuariosOnline/${id}`).remove().catch(() => {});

            const logExclusaoAdmin = {
                origem: "manual",
                timestamp: new Date().toISOString(),
                dataLocal: new Date().toLocaleString('pt-BR'),
                autor: autorExclusao,
                acao: "EXCLUSÃO_CONTA",
                motivo: `Cadastro do sócio ${nomeCompletoAtleta} excluído permanentemente pela administração da arena.`,
                clube: typeof clubeAtivoId !== 'undefined' ? clubeAtivoId : "",
                quadra: "Cadastro de Atletas",
                horario: "Painel Administrativo",
                duracao: "Conta Encerrada",
                data: new Date().toLocaleDateString('pt-BR').replace(/\//g, '-'),
                statusNoMomentoDaExclusao: "conta_excluida",
                organizadorDaReserva: nomeCompletoAtleta,
                confirmacoes: { [apelidoAtleta]: true },
                jogadores: apelidoAtleta,
                jogadores_completo: `${nomeCompletoAtleta} (${vinculoAtleta})`,
                slotsExcluidos: []
            };

            if (typeof enviarFilaLogsAoGitHubSaaS === 'function') {
                await enviarFilaLogsAoGitHubSaaS([logExclusaoAdmin]);
            }

            showToast("Jogador excluído.", "success");
        } catch (e) {
            showToast("Erro ao excluir.", "error");
        }
    });
}

function renderizarAniversarios() {
    const container = document.getElementById('lista-aniversarios'); 
    if (!container) return; 
    
    container.innerHTML = '';
    const filtroEl = document.getElementById('filtro-mes-niver'); 
    const mesFiltro = filtroEl ? parseInt(filtroEl.value) : 0; 
    const mesesStr = ["", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    
    let arrNivers = []; 
    Object.values(jogadoresGlobal).forEach(j => { 
        if (j.ativo !== false && j.niver && j.niver.length === 10) { 
            const [dia, mes] = j.niver.split('/'); 
            arrNivers.push({ 
                nome: capitalizarNome(j.nomeCompleto), 
                apelido: capitalizarNome(j.apelido), 
                dia: parseInt(dia), 
                mes: parseInt(mes) 
            }); 
        } 
    });
    
    if (mesFiltro !== 0) {
        arrNivers = arrNivers.filter(j => j.mes === mesFiltro);
    }
    
    if (arrNivers.length === 0) { 
        container.innerHTML = '<p style="text-align: center; color: #888;">Nenhum aniversariante.</p>'; 
        return; 
    }
    
    const grupos = {}; 
    arrNivers.forEach(j => { 
        if (!grupos[j.mes]) grupos[j.mes] = []; 
        grupos[j.mes].push(j); 
    });
    
    const escNiver = (typeof escapeHtmlSaaS === 'function') ? escapeHtmlSaaS : (s => String(s || ''));
    Object.keys(grupos).sort((a,b) => a - b).forEach(mes => {
        let divMes = `<div class="niver-group"><div class="niver-mes-titulo">${mesesStr[mes]}</div>`;
        grupos[mes].sort((a,b) => a.dia - b.dia).forEach(j => { 
            const ehHoje = (j.dia === new Date().getDate() && parseInt(mes) === (new Date().getMonth()+1)); 
            divMes += `<div class="niver-item ${ehHoje ? 'niver-hoje' : ''}"><div class="niver-dia">${String(j.dia).padStart(2,'0')}</div><div style="flex:1;"><div style="font-weight:bold;">${escNiver(j.nome)}${ehHoje ? '<span class="badge" style="background:#e74c3c; margin-left:10px;">🎉 Hoje!</span>' : ''}</div><div style="font-size:13px; color:#888;">${escNiver(j.apelido)}</div></div></div>`; 
        });
        container.innerHTML += divMes + '</div>';
    });
}

function checarAniversariosDoDia() { 
    if (confeteJaDisparado) return; 
    
    const d = String(new Date().getDate()).padStart(2, '0'); 
    const m = String(new Date().getMonth() + 1).padStart(2, '0'); 
    const hjStr = `${d}/${m}`; 
    
    if (Object.values(jogadoresGlobal).some(j => j.ativo !== false && j.niver && j.niver.startsWith(hjStr))) { 
        confeteJaDisparado = true; 
        dispararConfetes(); 
        showToast("🎉 Temos aniversariantes hoje!", "info"); 
    } 
}

function dispararConfetes() { 
    const duration = 3 * 1000; 
    const end = Date.now() + duration; 
    
    const interval = setInterval(() => { 
        if (Date.now() > end) return clearInterval(interval); 
        confetti({ 
            startVelocity: 30, 
            spread: 360, 
            ticks: 60, 
            zIndex: 20000, 
            origin: { x: Math.random() * 0.2 + 0.1, y: Math.random() - 0.2 } 
        }); 
        confetti({ 
            startVelocity: 30, 
            spread: 360, 
            ticks: 60, 
            zIndex: 20000, 
            origin: { x: Math.random() * 0.2 + 0.7, y: Math.random() - 0.2 } 
        }); 
    }, 250); 
}

// Escuta em tempo real o redimensionamento físico do dispositivo para alternar as strings dinamicamente
window.addEventListener('resize', () => {
    const telaCadastro = document.getElementById('tela-sub-jogadores');
    if (telaCadastro && telaCadastro.classList.contains('ativa')) {
        ajustarTextosBotoesResponsivos();
    }
});


// ==========================================
// 6. INTEGRALIZAÇÃO E AUXILIARES DE PRESENÇA SAAS
// ==========================================
function obterDadosControlePresencaSaas(idOrName) {
    if (!jogadoresGlobal) {
        return { nome: idOrName, socio: "titular", isAdmin: false };
    }
    
    let atleta = jogadoresGlobal[idOrName];
    
    if (!atleta) {
        const arrKeys = Object.keys(jogadoresGlobal);
        const keyEncontrada = arrKeys.find(k => 
            jogadoresGlobal[k].nomeCompleto && 
            jogadoresGlobal[k].nomeCompleto.toUpperCase().trim() === idOrName.toUpperCase().trim()
        );
        if (keyEncontrada) {
            atleta = jogadoresGlobal[keyEncontrada];
        }
    }
    
    if (atleta) {
        return {
            nome: atleta.nomeCompleto || idOrName,
            socio: atleta.socio || "titular",
            isAdmin: !!(atleta.perfis && atleta.perfis["Admin"] === true)
        };
    }
    
    return { nome: idOrName, socio: "titular", isAdmin: false };
}

// ==========================================
// 7. AUTOEXCLUSÃO DE CONTA DO JOGADOR (LGPD & GOOGLE PLAY)
// ==========================================

/**
 * Inicia o fluxo protegido de autoexclusão da conta do jogador logado:
 * 1. Bloqueia se estiver em torneio/ranking em andamento (Fases 3 ou 4);
 * 2. Exige confirmação explícita digitando a palavra EXCLUIR;
 * 3. Cancela/ajusta reservas futuras, limpa rankings, registra auditoria no GitHub
 *    e remove definitivamente os dados pessoais do Firebase.
 */
function solicitarAutoExclusaoSocioSaaS() {
    if (navigator.vibrate) navigator.vibrate(30);

    const isGodMode = !!localStorage.getItem('god_mode_clube');
    if ((typeof isGestorLogado !== 'undefined' && isGestorLogado) || isGodMode) {
        showToast("A autoexclusão de atleta está disponível apenas para contas de jogadores.", "warning");
        return;
    }

    const idLogado = localStorage.getItem('jogadorLogadoId');
    const nomeLogado = (localStorage.getItem('jogadorLogadoNome') || '').trim();

    if (!idLogado || typeof raizBanco === 'undefined' || !raizBanco) {
        showToast("Nenhum atleta identificado na sessão.", "warning");
        return;
    }

    if (typeof fecharSheetPerfil === 'function') {
        fecharSheetPerfil();
    }

    // 1. Trava preventiva: verifica se o atleta está em torneio/ranking ativo em andamento (Fases 3 ou 4)
    const confRanking = (typeof configRegrasGlobal !== 'undefined' && configRegrasGlobal && configRegrasGlobal.ranking)
        ? configRegrasGlobal.ranking
        : {};
    const faseAtual = parseInt(confRanking.faseAtual, 10) || 1;
    const estaInscritoTorneio = !!(confRanking.inscritosConfirmados && confRanking.inscritosConfirmados[idLogado]);
    let estaNaTabelaAtiva = false;

    if (typeof rankingTabelasGlobal !== 'undefined' && rankingTabelasGlobal) {
        Object.values(rankingTabelasGlobal).forEach(listaIds => {
            if (Array.isArray(listaIds) && listaIds.includes(idLogado)) {
                estaNaTabelaAtiva = true;
            }
        });
    }

    if (confRanking.ativo === true && (faseAtual === 3 || faseAtual === 4) && (estaInscritoTorneio || estaNaTabelaAtiva)) {
        showPrompt(
            "Torneio em Andamento",
            "Você está participando de uma edição ativa do <b>Ranking/Torneio</b> em andamento.<br><br>Para não prejudicar as chaves dos demais atletas, solicite primeiro o seu desligamento da competição ao <b>Gestor</b> ou <b>Árbitro</b> antes de excluir sua conta.",
            () => {}
        );
        return;
    }

    const atletaObj = (typeof jogadoresGlobal !== 'undefined' && jogadoresGlobal && jogadoresGlobal[idLogado])
        ? jogadoresGlobal[idLogado]
        : {};
    const ehAssinantePro = (atletaObj.isPro === true || atletaObj.pro_ativo === true);

    const avisoProHtml = ehAssinantePro
        ? `<div style="background: #fffbeb; border: 1px solid #fde68a; color: #92400e; padding: 10px 12px; border-radius: 8px; font-size: 12.5px; line-height: 1.45; margin-bottom: 12px; text-align: left;">
               ⚠️ <b>Assinatura SetPoint PRO ativa:</b> Excluir sua conta remove seus dados deste clube, mas não cancela automaticamente a cobrança recorrente na <b>Google Play Store</b>. Lembre-se de cancelar a assinatura nas configurações da loja.
           </div>`
        : '';

    const corpoModalHtml = `
        <div style="text-align: left; font-size: 13.5px; color: #475569; line-height: 1.5;">
            <p style="margin: 0 0 10px 0;">
                Esta ação é <b>permanente e irreversível</b>. Ao prosseguir:
            </p>
            <ul style="margin: 0 0 12px 0; padding-left: 18px; font-size: 13px; color: #334155;">
                <li>Seus dados pessoais (nome, e-mail, telefone e notificações) serão apagados deste clube;</li>
                <li>Suas reservas futuras serão canceladas ou ajustadas conforme o quórum da quadra;</li>
                <li>Seu acesso será encerrado imediatamente.</li>
            </ul>
            ${avisoProHtml}
            <div style="background: #fef2f2; border: 1px dashed #fca5a5; padding: 10px 12px; border-radius: 8px;">
                <label for="inp-confirmar-autoexclusao" style="display: block; font-size: 12px; font-weight: 700; color: #991b1b; margin-bottom: 6px;">
                    Digite <span style="font-weight: 900; text-decoration: underline;">EXCLUIR</span> para confirmar:
                </label>
                <input type="text" id="inp-confirmar-autoexclusao" autocomplete="off" spellcheck="false"
                       placeholder="Digite EXCLUIR aqui"
                       style="width: 100%; box-sizing: border-box; padding: 9px 10px; border: 1px solid #fca5a5; border-radius: 6px; font-size: 14px; font-weight: 800; text-align: center; text-transform: uppercase; outline: none; color: #991b1b; background: #ffffff;">
            </div>
        </div>
    `;

    const restaurarBotaoPrompt = () => {
        const btnConfirm = document.getElementById('btnPromptConfirm');
        if (btnConfirm) {
            btnConfirm.disabled = false;
            btnConfirm.style.opacity = '';
            btnConfirm.style.cursor = '';
            btnConfirm.textContent = 'Confirmar';
        }
    };

    showPrompt(
        "Excluir Minha Conta",
        corpoModalHtml,
        async () => {
            restaurarBotaoPrompt();
            await executarAutoExclusaoSocioSaaS(idLogado, nomeLogado);
        },
        () => {
            restaurarBotaoPrompt();
        }
    );

    // Configura a trava de digitação no botão recém-clonado pelo showPrompt
    setTimeout(() => {
        const btnConfirm = document.getElementById('btnPromptConfirm');
        const inpConfirm = document.getElementById('inp-confirmar-autoexclusao');

        if (btnConfirm) {
            btnConfirm.textContent = 'Excluir Conta';
            btnConfirm.disabled = true;
            btnConfirm.style.opacity = '0.45';
            btnConfirm.style.cursor = 'not-allowed';
        }

        if (inpConfirm && btnConfirm) {
            inpConfirm.oninput = () => {
                const valido = inpConfirm.value.trim().toUpperCase() === 'EXCLUIR';
                btnConfirm.disabled = !valido;
                btnConfirm.style.opacity = valido ? '1' : '0.45';
                btnConfirm.style.cursor = valido ? 'pointer' : 'not-allowed';
            };
        }
    }, 20);
}

/**
 * Executa a exclusão atômica da conta do jogador, limpa reservas futuras,
 * registra o recibo de auditoria no GitHub e encerra a sessão local.
 */
async function executarAutoExclusaoSocioSaaS(idLogado, nomeFallback) {
    const toastAguarde = showToast("Excluindo conta e atualizando registros...", "info", 0);

    try {
        const snapJogador = await database.ref(`${raizBanco}/jogadores/${idLogado}`).once('value');
        const atleta = snapJogador.val() || (typeof jogadoresGlobal !== 'undefined' && jogadoresGlobal[idLogado]) || {};

        const nomeCompletoAtleta = (atleta.nomeCompleto || nomeFallback || "Atleta").trim();
        const apelidoAtleta = (atleta.apelido || nomeCompletoAtleta.split(' ')[0]).trim();
        const vinculoAtleta = atleta.socio || localStorage.getItem('jogadorLogadoSocio') || 'titular';

        const norm = (txt) => (txt || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-zA-Z0-9 ]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .toUpperCase();

        const normNomeCompleto = norm(nomeCompletoAtleta);
        const normApelido = norm(apelidoAtleta);

        const updates = {};
        const filaLogsAuditoria = [];
        const filaNotificacoesPush = [];

        let qtdReservasCanceladas = 0;
        let qtdReservasAjustadas = 0;

        // 1. Varredura de reservas futuras para cancelamento ou ajuste de quórum
        const snapReservas = await database.ref(`${raizBanco}/reservas`).once('value');
        const todasReservas = snapReservas.val() || {};

        const agora = new Date();
        const hojeYMD = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
        const horaAtual = agora.getHours();
        const diasSemana = ["", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado", "Domingo"];

        Object.keys(todasReservas).forEach(quadraChave => {
            const slots = todasReservas[quadraChave] || {};
            const matchQ = quadraChave.match(/\d+/);
            const quadraIndex = matchQ ? `Quadra${matchQ[0]}` : "Quadra1";

            let nomeQuadraAmigavel = quadraChave;
            if (matchQ && typeof configQuadrasGlobal !== 'undefined' && configQuadrasGlobal && configQuadrasGlobal.nomes) {
                const dq = configQuadrasGlobal.nomes[matchQ[0]];
                if (dq) nomeQuadraAmigavel = typeof dq === 'object' ? (dq.nome || `Quadra ${matchQ[0]}`) : dq;
            }

            const configAula = (typeof configAulasGlobal !== 'undefined' && configAulasGlobal) ? configAulasGlobal[quadraIndex] : null;
            const aulaAtiva = !!(configAula && configAula.Ativo && configAula.Grade);

            Object.keys(slots).forEach(slotKey => {
                const r = slots[slotKey];
                if (!r || !r.dataCompleta || r.status === 'aula_cancelada') return;
                if (r.borda === undefined && parseInt(r.duracao, 10) === 2) return;
                if (r.tipo === 'aula' || r.tipo === 'manutencao') return;

                const duracao = parseInt(r.duracao, 10) || 1;
                const ehFutura = (r.dataCompleta > hojeYMD) || (r.dataCompleta === hojeYMD && (parseInt(r.hora, 10) + duracao > horaAtual));
                if (!ehFutura) return;

                const orgPuro = (r.organizador || "").replace(/\s*\(.*?\)\s*/g, "").trim();
                const orgNorm = norm(orgPuro);
                const souOrganizador = (normNomeCompleto && orgNorm === normNomeCompleto) || (normApelido && orgNorm === normApelido);

                const arrApelidos = (r.jogadores || "").split(',').map(s => s.trim()).filter(Boolean);
                const arrCompletos = (r.jogadores_completo || "").split(',').map(s => s.trim()).filter(Boolean);

                const souParticipante = arrCompletos.some(n => norm(n) === normNomeCompleto || (normApelido && norm(n) === normApelido)) ||
                                        arrApelidos.some(a => norm(a) === normNomeCompleto || (normApelido && norm(a) === normApelido));

                if (!souOrganizador && !souParticipante) return;

                const dia = parseInt(r.dia, 10);
                const hora = parseInt(r.hora, 10);
                const ehRanking = (r.isRanking === true || r.tipo === 'ranking');
                const formatData = r.dataCompleta.split('-').reverse().join('/');
                const hIniFmt = String(hora).padStart(2, '0') + ":00";
                const hFimFmt = String(hora + duracao).padStart(2, '0') + ":00";
                const quadraTexto = nomeQuadraAmigavel.toLowerCase().startsWith('quadra')
                    ? nomeQuadraAmigavel.toLowerCase()
                    : `quadra ${nomeQuadraAmigavel}`;

                const limparSlotsReserva = () => {
                    const slotsExcluidos = [{ quadra: quadraChave, dia, hora }];
                    const temAula1 = aulaAtiva && configAula.Grade[slotKey] && configAula.Grade[slotKey] !== "";
                    updates[`reservas/${quadraChave}/${slotKey}`] = temAula1 ? { status: 'aula_cancelada' } : null;

                    if (duracao === 2) {
                        const slotKey2 = `${dia}_${hora + 1}`;
                        const temAula2 = aulaAtiva && configAula.Grade[slotKey2] && configAula.Grade[slotKey2] !== "";
                        updates[`reservas/${quadraChave}/${slotKey2}`] = temAula2 ? { status: 'aula_cancelada' } : null;
                        slotsExcluidos.push({ quadra: quadraChave, dia, hora: hora + 1 });
                    }
                    return slotsExcluidos;
                };

                // Caso A: Organizador da reserva ou partida de Ranking 1x1 -> cancela a reserva inteira
                if (souOrganizador || ehRanking) {
                    const slotsExcluidos = limparSlotsReserva();
                    qtdReservasCanceladas++;

                    const confs = r.confirmacoes || {};
                    arrApelidos.forEach((ap, idx) => {
                        const comp = arrCompletos[idx] || ap;
                        if (norm(ap) === normApelido || norm(comp) === normNomeCompleto) return;

                        const idParceiro = Object.keys(jogadoresGlobal || {}).find(k => {
                            if (k === idLogado) return false;
                            const j = jogadoresGlobal[k];
                            return j && (norm(j.nomeCompleto) === norm(comp) || norm(j.apelido) === norm(ap));
                        });

                        if (idParceiro) {
                            const keyNotif = `remocao_jogador_${dia}_${hora}_${Date.now()}`;
                            updates[`jogadores/${idParceiro}/notificacoes/${keyNotif}`] = {
                                categoria: "remocao_jogador",
                                detalhe: `A partida do dia ${formatData}, das ${hIniFmt} às ${hFimFmt} na ${quadraTexto}, foi cancelada pois o organizador encerrou sua conta.`,
                                timestamp: Date.now()
                            };
                        }
                    });

                    filaNotificacoesPush.push({
                        reserva: { ...r, dia, hora },
                        organizador: nomeCompletoAtleta,
                        quadra: nomeQuadraAmigavel,
                        evento: "RESERVA_CANCELADA_ORG"
                    });

                    filaLogsAuditoria.push({
                        origem: "sistema",
                        timestamp: new Date().toISOString(),
                        dataLocal: new Date().toLocaleString('pt-BR'),
                        autor: `${nomeCompletoAtleta} (Autoexclusão pelo Usuário)`,
                        acao: "EXCLUSÃO_AGENDAMENTO",
                        motivo: "Reserva futura cancelada automaticamente devido à autoexclusão da conta do organizador.",
                        clube: typeof clubeAtivoId !== 'undefined' ? clubeAtivoId : "",
                        quadra: nomeQuadraAmigavel,
                        horario: `${hIniFmt} - ${hFimFmt}`,
                        duracao: duracao === 1 ? "1 Hora" : "2 Horas",
                        data: formatData,
                        statusNoMomentoDaExclusao: r.status || "confirmada",
                        organizadorDaReserva: r.organizador || nomeCompletoAtleta,
                        confirmacoes: confs,
                        jogadores: r.jogadores || "",
                        jogadores_completo: r.jogadores_completo || "",
                        slotsExcluidos: slotsExcluidos
                    });
                } else {
                    // Caso B: Participante em reserva de terceiro -> remove do elenco e reavalia quórum
                    const indicesManter = [];
                    arrApelidos.forEach((ap, idx) => {
                        const comp = arrCompletos[idx] || ap;
                        const ehEsteUsuario = (norm(ap) === normApelido) || (norm(comp) === normNomeCompleto);
                        if (!ehEsteUsuario) indicesManter.push(idx);
                    });

                    const novosApelidos = indicesManter.map(i => arrApelidos[i]);
                    const novosCompletos = indicesManter.map(i => arrCompletos[i] || arrApelidos[i]);

                    const novasConfs = {};
                    const confsAntigas = r.confirmacoes || {};
                    Object.keys(confsAntigas).forEach(k => {
                        if (norm(k) !== normApelido && norm(k) !== normNomeCompleto) {
                            novasConfs[k] = confsAntigas[k];
                        }
                    });

                    const isDuplaSlot = typeof configDuplasGlobal !== 'undefined' && configDuplasGlobal &&
                                        configDuplasGlobal[quadraIndex]?.Ativo &&
                                        configDuplasGlobal[quadraIndex]?.Grade?.[slotKey] === true;

                    let quorumExigido = 1;
                    if (isDuplaSlot) {
                        quorumExigido = 4;
                    } else if (typeof configRegrasGlobal !== 'undefined' && configRegrasGlobal) {
                        quorumExigido = (duracao === 1)
                            ? (configRegrasGlobal.Quorum1h !== undefined ? parseInt(configRegrasGlobal.Quorum1h, 10) : 1)
                            : (configRegrasGlobal.Quorum2h !== undefined ? parseInt(configRegrasGlobal.Quorum2h, 10) : 2);
                    }

                    const idOrg = Object.keys(jogadoresGlobal || {}).find(k => {
                        if (k === idLogado) return false;
                        const j = jogadoresGlobal[k];
                        return j && (norm(j.nomeCompleto) === orgNorm || norm(j.apelido) === orgNorm);
                    });

                    const nomeDia = diasSemana[dia] || "Dia";
                    const detalheTempo = `${nomeDia}, das ${hIniFmt} às ${hFimFmt} hs, na ${quadraTexto}`;

                    if (novosApelidos.length < quorumExigido) {
                        const slotsExcluidos = limparSlotsReserva();
                        qtdReservasCanceladas++;

                        if (idOrg) {
                            updates[`jogadores/${idOrg}/notificacoes/cancelado_quorum_${dia}_${hora}_${Date.now()}`] = {
                                categoria: "cancelado_quorum",
                                adversario: apelidoAtleta,
                                detalhe: detalheTempo,
                                timestamp: Date.now()
                            };
                        }

                        filaLogsAuditoria.push({
                            origem: "sistema",
                            timestamp: new Date().toISOString(),
                            dataLocal: new Date().toLocaleString('pt-BR'),
                            autor: `${nomeCompletoAtleta} (Autoexclusão pelo Usuário)`,
                            acao: "EXCLUSÃO_AGENDAMENTO",
                            motivo: `Reserva cancelada por falta de quórum após autoexclusão do participante ${apelidoAtleta}.`,
                            clube: typeof clubeAtivoId !== 'undefined' ? clubeAtivoId : "",
                            quadra: nomeQuadraAmigavel,
                            horario: `${hIniFmt} - ${hFimFmt}`,
                            duracao: duracao === 1 ? "1 Hora" : "2 Horas",
                            data: formatData,
                            statusNoMomentoDaExclusao: r.status || "pendente",
                            organizadorDaReserva: r.organizador || "Não Informado",
                            confirmacoes: confsAntigas,
                            jogadores: r.jogadores || "",
                            jogadores_completo: r.jogadores_completo || "",
                            slotsExcluidos: slotsExcluidos
                        });
                    } else {
                        qtdReservasAjustadas++;
                        const todosConfirmados = Object.values(novasConfs).every(v => v === true);
                        const rAtualizada = {
                            ...r,
                            jogadores: novosApelidos.join(', '),
                            jogadores_completo: novosCompletos.join(', '),
                            confirmacoes: novasConfs,
                            status: todosConfirmados ? 'confirmada' : 'pendente'
                        };
                        if (todosConfirmados) delete rAtualizada.expiraEm;

                        updates[`reservas/${quadraChave}/${slotKey}`] = rAtualizada;
                        if (duracao === 2) {
                            const rAtualizada2 = { ...rAtualizada, hora: hora + 1 };
                            delete rAtualizada2.borda;
                            updates[`reservas/${quadraChave}/${dia}_${hora + 1}`] = rAtualizada2;
                        }

                        if (idOrg) {
                            updates[`jogadores/${idOrg}/notificacoes/convite_recusado_${dia}_${hora}_${Date.now()}`] = {
                                categoria: "convite_recusado",
                                adversario: apelidoAtleta,
                                detalhe: detalheTempo,
                                timestamp: Date.now()
                            };
                        }
                    }
                }
            });
        });

        // 2. Limpeza de vínculos em convites, fila de espera e rankings gerais
        updates[`convites_ranking/pendentes/${idLogado}`] = null;
        updates[`config/ranking/inscritosConfirmados/${idLogado}`] = null;

        const confRank = (typeof configRegrasGlobal !== 'undefined' && configRegrasGlobal && configRegrasGlobal.ranking)
            ? configRegrasGlobal.ranking
            : {};
        if (confRank.filaEspera && typeof confRank.filaEspera === 'object') {
            Object.keys(confRank.filaEspera).forEach(cat => {
                if (confRank.filaEspera[cat] && confRank.filaEspera[cat][idLogado]) {
                    updates[`config/ranking/filaEspera/${cat}/${idLogado}`] = null;
                }
            });
        }

        if (typeof rankingTabelasGlobal !== 'undefined' && rankingTabelasGlobal) {
            Object.keys(rankingTabelasGlobal).forEach(cat => {
                if (Array.isArray(rankingTabelasGlobal[cat]) && rankingTabelasGlobal[cat].includes(idLogado)) {
                    updates[`ranking/tabelas/${cat}`] = rankingTabelasGlobal[cat].filter(id => id !== idLogado);
                }
            });
        }

        if (typeof rankingGeralGlobal !== 'undefined' && rankingGeralGlobal) {
            Object.keys(rankingGeralGlobal).forEach(cat => {
                if (Array.isArray(rankingGeralGlobal[cat]) && rankingGeralGlobal[cat].includes(idLogado)) {
                    updates[`ranking/ranking_geral/${cat}`] = rankingGeralGlobal[cat].filter(id => id !== idLogado);
                }
            });
        }

        if (typeof rankingPontosGeralGlobal !== 'undefined' && rankingPontosGeralGlobal) {
            Object.keys(rankingPontosGeralGlobal).forEach(cat => {
                if (rankingPontosGeralGlobal[cat] && rankingPontosGeralGlobal[cat][idLogado] !== undefined) {
                    updates[`ranking/pontos_geral/${cat}/${idLogado}`] = null;
                }
            });
        }

        // 3. Remoção da presença online e exclusão definitiva do cadastro pessoal
        updates[`usuariosOnline/${idLogado}`] = null;
        updates[`jogadores/${idLogado}`] = null;

        // Encerra e anonimiza a sessão ativa no log de acessos do dia
        if (typeof encerrarSessaoAcessoAtletaSaaS === 'function') {
            encerrarSessaoAcessoAtletaSaaS('Conta excluída pelo usuário', true);
        }

        // 4. Monta o recibo blindado de auditoria jurídica para o Gestor
        const plataformaAtual = (typeof detectarPlataformaAcessoSaaS === 'function')
            ? detectarPlataformaAcessoSaaS()
            : 'App SetPoint';
        const resumoReservasTxt = (qtdReservasCanceladas > 0 || qtdReservasAjustadas > 0)
            ? `Reservas futuras impactadas: ${qtdReservasCanceladas} cancelada(s), ${qtdReservasAjustadas} ajustada(s).`
            : 'Nenhuma reserva futura ativa no momento da exclusão.';

        const logAutoExclusao = {
            origem: "manual",
            timestamp: new Date().toISOString(),
            dataLocal: new Date().toLocaleString('pt-BR'),
            autor: `${nomeCompletoAtleta} (Autoexclusão pelo Usuário)`,
            acao: "EXCLUSÃO_CONTA",
            motivo: `O próprio usuário solicitou o encerramento permanente da conta e confirmou digitando "EXCLUIR" via ${plataformaAtual}. ${resumoReservasTxt}`,
            clube: typeof clubeAtivoId !== 'undefined' ? clubeAtivoId : "",
            quadra: "Cadastro de Atletas",
            horario: plataformaAtual,
            duracao: "Conta Encerrada",
            data: new Date().toLocaleDateString('pt-BR').replace(/\//g, '-'),
            statusNoMomentoDaExclusao: "conta_excluida",
            organizadorDaReserva: nomeCompletoAtleta,
            confirmacoes: { [apelidoAtleta]: true },
            jogadores: apelidoAtleta,
            jogadores_completo: `${nomeCompletoAtleta} (${vinculoAtleta})`,
            slotsExcluidos: []
        };

        filaLogsAuditoria.unshift(logAutoExclusao);

        // 5. Executa a gravação atômica no Firebase e envia os recibos ao GitHub
        await database.ref(raizBanco).update(updates);

        if (filaNotificacoesPush.length > 0 && typeof processarGatilhoPushSaaS === 'function') {
            filaNotificacoesPush.forEach(item => {
                processarGatilhoPushSaaS(item.reserva, item.organizador, item.quadra, item.evento);
            });
        }

        if (typeof enviarFilaLogsAoGitHubSaaS === 'function') {
            await enviarFilaLogsAoGitHubSaaS(filaLogsAuditoria);
        }

        // 6. Desliga radares, limpa memória local e redireciona para a tela inicial
        if (typeof desligarTodosRadaresSaaS === 'function') {
            desligarTodosRadaresSaaS();
        }

        localStorage.removeItem('jogadorLogadoId');
        localStorage.removeItem('jogadorLogadoNome');
        localStorage.removeItem('jogadorLogadoSocio');
        localStorage.removeItem('jogadorLogadoClasse');
        localStorage.removeItem('jogadorLogadoPerfis');
        localStorage.removeItem('setpoint_aparelho_fcm_token');
        localStorage.removeItem('setpoint_notificacoes_ativas');

        if (toastAguarde && typeof toastAguarde.fechar === 'function') {
            toastAguarde.fechar();
        }

        showToast("Sua conta e seus dados pessoais foram excluídos permanentemente.", "success", 4000);

        setTimeout(() => {
            window.location.href = window.location.pathname;
        }, 900);

    } catch (erro) {
        console.error("❌ [Autoexclusão SaaS] Falha ao excluir conta:", erro);
        if (toastAguarde && typeof toastAguarde.fechar === 'function') {
            toastAguarde.fechar();
        }
        showToast("Erro ao excluir a conta. Verifique sua conexão e tente novamente.", "error");
    }
}
