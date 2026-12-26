
"use strict";

// ==========================================
// 1. CHASSI MOTOR INTERNO DE AUTO LOGIN (PERSISTÊNCIA)
// ==========================================
setTimeout(() => {
    const telaLoading = document.getElementById('tela-loading');
    const aindaCarregando = telaLoading && telaLoading.classList.contains('ativa');
	if (aindaCarregando) {
        console.warn('📡 [Startup Offline/Timeout] Tempo limite de 6s atingido na tela de carregamento.');
        if (typeof exibirTelaFalhaConexaoStartupSaaS === 'function') {
            exibirTelaFalhaConexaoStartupSaaS('Não foi possível conectar ao servidor da arena. Verifique sua internet e tente novamente.');
        }
    }
}, 6000);

auth.onAuthStateChanged((user) => {
    if (!carregamentoInicial) return; // Trava de segurança: roda apenas no boot

    // 🌟 INJEÇÃO DO "GOD MODE" (PASSE LIVRE DO DESENVOLVEDOR)
    const urlParams = new URLSearchParams(window.location.search);
	const godModeClube = urlParams.get('god_mode_clube') || localStorage.getItem('god_mode_clube'); 

    if (godModeClube) {
        localStorage.setItem('god_mode_clube', godModeClube);  
        carregamentoInicial = false;
        clubeAtivoId = godModeClube;
        raizBanco = `Clubes/${godModeClube}/sistemas`;    
        isGestorLogado = true;
        
        // Acorda os ouvintes mestres instantaneamente
        if (typeof iniciarOuvinteMestreSaaS === 'function') iniciarOuvinteMestreSaaS();  

        // Busca apenas o nome do clube para colocar no cabeçalho
        database.ref(`Clubes/${godModeClube}/info_clube/nome`).once('value').then((snapNome) => {
            const nomeClubeReal = snapNome.val() || godModeClube;
            document.getElementById('txt-nome-clube').textContent = nomeClubeReal;

            // Injeção da Versão no cabeçalho do Gestor (Somente Leitura)
            const elVersaoGestor = document.getElementById('txt-versao-gestor');  
            if (elVersaoGestor) {
                if (window.AndroidBridge && typeof window.AndroidBridge.getAppVersion === 'function') {
                    const versaoAndroidNativa = window.AndroidBridge.getAppVersion();
                    elVersaoGestor.textContent = "v" + versaoAndroidNativa;
                } else {
                    elVersaoGestor.textContent = "v" + versaoWebGlobal;
                }

                // 🔮 Injeção da pílula God Mode abaixo do subtítulo
                if (!document.getElementById('badge-godmode-dash')) {
                    const containerSubtitulo = elVersaoGestor.closest('.subtitulo-header') || elVersaoGestor.parentElement;
                    if (containerSubtitulo) {
                        const divBadge = document.createElement('div');
                        divBadge.id = 'badge-godmode-dash';
                        divBadge.innerHTML = `<span class="badge badge-godmode">God Mode</span>`;
                        containerSubtitulo.insertAdjacentElement('afterend', divBadge);
                    }
                }
            }

            // Guardião de Roteamento (Dashboard vs Onboarding)
            database.ref(`${raizBanco}/config/Quadras/quantidade`).once('value').then((snapQtd) => {
                const qtd = snapQtd.val();
                if (!qtd || parseInt(qtd) < 1) {
                    if (typeof abrirOnboardingPrimeiroAcessoSaaS === 'function') {
                        abrirOnboardingPrimeiroAcessoSaaS();
                    } else {
                        navegarApp('tela-gerenciador-quadras');
                    }
                } else {
                    navegarApp('tela-gestor-dashboard'); 
                }
            });
        });

        return; // 🛑 INTERROMPE AQUI! O Firebase é ignorado e você passa direto.
    }
    // 🌟 FIM DA INJEÇÃO DO GOD MODE

    if (user) {
		carregamentoInicial = false;

		// ROTA DO JOGADOR COM CONTA: quem está logado pode ser o jogador
		// salvo neste aparelho, e não o gestor. Confere antes.
		const clubeSalvoId = localStorage.getItem('setpoint_jogador_clube_id');
		const jogadorSalvoId = localStorage.getItem('jogadorLogadoId');
		const verificarJogadorSalvo = (clubeSalvoId && jogadorSalvoId)
			? database.ref(`Clubes/${clubeSalvoId}/sistemas/jogadores/${jogadorSalvoId}`).once('value')
				.then((snapJogador) => {
					const dadosJogador = snapJogador.val();
					if (!dadosJogador) return false;
					const ehEsteJogador = dadosJogador.authUid === user.uid ||
						(dadosJogador.email || '').trim().toLowerCase() === (user.email || '').toLowerCase();
					if (!ehEsteJogador) return false;

					clubeAtivoId = clubeSalvoId;
					raizBanco = `Clubes/${clubeSalvoId}/sistemas`;
					isGestorLogado = false;
					if (typeof iniciarOuvinteMestreSaaS === 'function') iniciarOuvinteMestreSaaS();

					if (typeof inicializarPushNotificationsSaaS === 'function') inicializarPushNotificationsSaaS();
					const iniciarPlanilhaSegura = setInterval(() => {
						if (typeof abrirVisaoQuadras === 'function') {
							clearInterval(iniciarPlanilhaSegura);
							abrirVisaoQuadras();
						}
					}, 50);
					return true;
				})
				.catch(() => false)
			: Promise.resolve(false);

		verificarJogadorSalvo.then((ehJogador) => {
			if (ehJogador) return;

		// ROTA DO GESTOR (Logado no Firebase Auth)
        localizarClubeGestorSaaS(user).then(({ codigoClubeEncontrado, nomeClubeReal, infoClube }) => {
            if (codigoClubeEncontrado) {
                // 🛑 TRAVA MESTRE DO DESENVOLVEDOR (KILL SWITCH NO AUTO-LOGIN)
                if (infoClube && infoClube.ativo === false) {
                    navegarApp('tela-manutencao');
                    return;
                }

                clubeAtivoId = codigoClubeEncontrado;
				raizBanco = `Clubes/${codigoClubeEncontrado}/sistemas`; 
				isGestorLogado = true;
				localStorage.removeItem('jogadorLogadoId');
				localStorage.removeItem('jogadorLogadoNome');
				localStorage.removeItem('jogadorLogadoSocio');
				localStorage.removeItem('jogadorLogadoClasse');
				localStorage.removeItem('jogadorLogadoPerfis');
                
                if (typeof iniciarOuvinteMestreSaaS === 'function') iniciarOuvinteMestreSaaS();
                
                document.getElementById('txt-nome-clube').textContent = nomeClubeReal;
				// 📱 Injeção da versão no cabeçalho do Gestor (Somente Leitura)
                const elVersaoGestor = document.getElementById('txt-versao-gestor');
                if (elVersaoGestor) {
                    if (window.AndroidBridge && typeof window.AndroidBridge.getAppVersion === 'function') {
                        const versaoAndroidNativa = window.AndroidBridge.getAppVersion();
                        elVersaoGestor.textContent = "v" + versaoAndroidNativa;
                    } else {
                        // Se não for APK (Web/PC), mostra a versão que o Firebase enviou
                        elVersaoGestor.textContent = "v" + versaoWebGlobal;
                    }
                }
                
                // 🛡️ GUARDIÃO GLOBAL: INTERCEPTA O GESTOR ANTES DO DASHBOARD
                database.ref(`${raizBanco}/config/Quadras/quantidade`).once('value').then((snapQtd) => {
                    const qtd = snapQtd.val();
                    if (!qtd || parseInt(qtd) < 1) {
                        if (typeof abrirOnboardingPrimeiroAcessoSaaS === 'function') {
                            abrirOnboardingPrimeiroAcessoSaaS();
                        } else {
                            navegarApp('tela-gerenciador-quadras');
                        }
                    } else {
                        navegarApp('tela-gestor-dashboard'); 
                    }
                });
                
            } else {
                navegarApp('tela-boas-vindas');
            }
        }).catch(() => navegarApp('tela-boas-vindas')); // Fuga em caso de falha de rede
        });
		
    } else {
		// SEM CONTA LOGADA: ninguém entra direto. Se há clube salvo
		// neste aparelho, abre a tela de login dele; senão, tela inicial.
		carregamentoInicial = false;
		const clubeSalvoId = localStorage.getItem('setpoint_jogador_clube_id');
		const clubeSalvoNome = localStorage.getItem('setpoint_jogador_clube_nome');

		if (clubeSalvoId && clubeSalvoNome) {
			clubeAtivoId = clubeSalvoId;
			raizBanco = `Clubes/${clubeSalvoId}/sistemas`;

			// 🛑 CHECAGEM DE LICENÇA (Blindado contra Offline / Timeout)
			const reqLicencaJogador = (typeof consultarFirebaseComTimeoutSaaS === 'function')
				? consultarFirebaseComTimeoutSaaS(database.ref(`Clubes/${clubeSalvoId}/info_clube/ativo`), 8000)
				: database.ref(`Clubes/${clubeSalvoId}/info_clube/ativo`).once('value');

			reqLicencaJogador.then((snapAtivo) => {
				if (snapAtivo.val() === false && !localStorage.getItem('god_mode_clube')) {
					navegarApp('tela-manutencao');
					return;
				}

				document.getElementById('nome-clube-encontrado').textContent = clubeSalvoNome;
				navegarApp('tela-jogador-login');
				const emailPushCadastro = localStorage.getItem('setpoint_push_cadastro_email');
				if (emailPushCadastro) {
					localStorage.removeItem('setpoint_push_cadastro_email');
					if (typeof trocarTabJogadorLogin === 'function') trocarTabJogadorLogin('login');
					const campoEmailPush = document.getElementById('login-jogador-email');
					if (campoEmailPush) campoEmailPush.value = emailPushCadastro;
					const campoSenhaPush = document.getElementById('acesso_user');
					if (campoSenhaPush) {
						campoSenhaPush.value = '';
						campoSenhaPush.focus();
					}
				}

			}).catch((errStartup) => {
				console.warn('📡 [Startup Offline/Timeout] Falha ao validar ambiente do jogador:', errStartup);
				if (typeof exibirTelaFalhaConexaoStartupSaaS === 'function') {
					exibirTelaFalhaConexaoStartupSaaS('Não foi possível conectar ao servidor da arena. Verifique sua internet e tente novamente.');
				} else {
					navegarApp('tela-boas-vindas');
				}
			});
		} else {
            // Checa conectividade real mesmo no primeiro acesso do zero
            const reqPingBoot = (typeof consultarFirebaseComTimeoutSaaS === 'function')
                ? consultarFirebaseComTimeoutSaaS(database.ref('Clubes/SaaS_Config/versao_web'), 5000)
                : database.ref('Clubes/SaaS_Config/versao_web').once('value');

            reqPingBoot.then(() => {
                const urlParams = new URLSearchParams(window.location.search);
                const telaDesejada = urlParams.get('tela');

                if (telaDesejada && typeof navegarApp === 'function') {
                    navegarApp(telaDesejada);
                } else {
                    navegarApp('tela-boas-vindas');
                }
            }).catch(() => {
                if (typeof exibirTelaFalhaConexaoStartupSaaS === 'function') {
                    exibirTelaFalhaConexaoStartupSaaS('Não foi possível conectar ao servidor da arena. Verifique sua internet e tente novamente.');
                } else {
                    navegarApp('tela-boas-vindas');
                }
            });
        }
    }
});


// ==========================================
// 2. FUNÇÕES DE AUTENTICAÇÃO GESTOR (SaaS)
// ==========================================

async function localizarClubeGestorSaaS(user) {
    const snapIndice = await database.ref(`Gestores/${user.uid}`).once('value').catch(() => null);
    const codigoIndice = snapIndice ? snapIndice.val() : null;

    if (codigoIndice) {
        const snapInfo = await database.ref(`Clubes/${codigoIndice}/info_clube`).once('value').catch(() => null);
        const info = snapInfo ? snapInfo.val() : null;
        if (info && info.gestor_uid === user.uid) {
            return {
                codigoClubeEncontrado: codigoIndice,
                nomeClubeReal: info.nome || codigoIndice,
                infoClube: info
            };
        }
    }

    return { codigoClubeEncontrado: null, nomeClubeReal: "Clube", infoClube: null };
}


function loginGestorAuth() { 
    const email = document.getElementById('login-email').value.trim();
    const senderSenha = document.getElementById('login-senha').value;
    if (!email || !senderSenha) return showToast('Preencha E-mail e Senha.', 'warning');
    
    auth.signInWithEmailAndPassword(email, senderSenha).then((userCredential) => {
        const user = userCredential.user;
        localizarClubeGestorSaaS(user).then(({ codigoClubeEncontrado, nomeClubeReal, infoClube }) => {
            if (codigoClubeEncontrado) {
                // 🛑 TRAVA MESTRE DO DESENVOLVEDOR (KILL SWITCH)
                if (infoClube && infoClube.ativo === false) {
                    return showToast('Acesso suspenso. Entre em contato com o suporte do SetPoint.', 'error');
                }

                clubeAtivoId = codigoClubeEncontrado;
                raizBanco = `Clubes/${codigoClubeEncontrado}/sistemas`;
                
				document.getElementById('txt-nome-clube').textContent = nomeClubeReal;
				// 📱 Injeção da versão no cabeçalho do Gestor (Somente Leitura)
                const elVersaoGestor = document.getElementById('txt-versao-gestor');
                if (elVersaoGestor) {
                    if (window.AndroidBridge && typeof window.AndroidBridge.getAppVersion === 'function') {
                        const versaoAndroidNativa = window.AndroidBridge.getAppVersion();
                        elVersaoGestor.textContent = "v" + versaoAndroidNativa;
                    } else {
                        // Se não for APK (Web/PC), mostra a versão que o Firebase enviou
                        elVersaoGestor.textContent = "v" + versaoWebGlobal;
                    }
                }
                isGestorLogado = true;
                
                // --- INÍCIO DO OUVINTE MESTRE SAAS ---
                if (typeof iniciarOuvinteMestreSaaS === 'function') iniciarOuvinteMestreSaaS();
                
                // 🛡️ GUARDIÃO GLOBAL: INTERCEPTA O GESTOR ANTES DO DASHBOARD
                database.ref(`${raizBanco}/config/Quadras/quantidade`).once('value').then((snapQtd) => {
                    const qtd = snapQtd.val();
                    if (!qtd || parseInt(qtd) < 1) {
                        if (typeof abrirOnboardingPrimeiroAcessoSaaS === 'function') {
                            abrirOnboardingPrimeiroAcessoSaaS();
                        } else {
                            navegarApp('tela-gerenciador-quadras');
                        }
                    } else {
                        navegarApp('tela-gestor-dashboard'); 
                    }
                });
                
            } else {
                showToast('Nenhum clube associado a este login.', 'error'); 
            }
        });
    }).catch(() => showToast('Dados incorretos.', 'error'));
}

function recuperarSenhaGestor() {
    const email = document.getElementById('login-email').value.trim();
    if (!email) {
        return showToast('Digite seu e-mail no campo acima para redefinir a senha.', 'warning');
    }
    
    auth.sendPasswordResetEmail(email).then(() => {
        showToast('E-mail de recuperação enviado! Verifique sua caixa de entrada.', 'success');
    }).catch((error) => {
        showToast('Erro ao enviar e-mail. Verifique se o endereço está correto.', 'error');
        console.error(error);
    });
}

function cadastrarNovoClube() { 
    const nomeClube = document.getElementById('cad-nome-clube').value.trim();
    const codigoClube = document.getElementById('cad-codigo-clube').value.trim().toUpperCase();
    const email = document.getElementById('cad-email').value.trim();
    const whatsapp = document.getElementById('cad-whatsapp').value.trim();
    const senha = document.getElementById('cad-senha').value;

    // Extrai apenas os números para validação
    const whatsLimpo = normalizarWhatsAppSaaS(whatsapp);
    const whatsValido = whatsLimpo.length === 11 ||
        (whatsapp.startsWith('+') && whatsLimpo.length >= 12 && whatsLimpo.length <= 15);

    if (!nomeClube || !codigoClube || !email || !senha) {
        return showToast('Preencha os campos obrigatórios.', 'warning');
    }

    if (!whatsValido) {
        return showToast('Digite um WhatsApp válido com DDD (ex: 41999998888).', 'warning');
    }
	
    if (senha.length < 6) return showToast('A senha deve ter pelo menos 6 caracteres.', 'warning');

    database.ref(`Clubes/${codigoClube}/info_clube`).once('value').then((snapshot) => {		
        if (snapshot.exists()) {
            showToast('Este Código de Clube já está em uso.', 'error');
        } else {
            auth.createUserWithEmailAndPassword(email, senha).then((userCredential) => {
                const estruturaInicial = {
                    info_clube: { 
                        ativo: true,
                        nome: nomeClube, 
                        gestor_uid: userCredential.user.uid, 
                        email_contato: email,
                        whatsapp: whatsLimpo,
                        plano_b2b: 'starter',
                        valor_mensal: 0,
                        dia_vencimento: 10,
                        status_pagamento: 'isento',
                        exibir_anuncios: true
                    },
                    sistemas: { 
                        config: { 
                            Abrir: true,
                            limiteIaDiario: 5, // Cota inicial automática injetada para novos clubes
                            Perfis: {
								Admin: {
									abreviacao: "Admin",
									cor: "#dc3545",
									descricao: "Perfil padrão do sistema",
									permissoes: Object.assign(
										{ super_admin: true },
										Object.fromEntries(CATALOGO_PERMISSOES.map(p => [p.chave, false]))
									)
								},
								Secretaria: {
									abreviacao: "Sec",
									cor: "#0d6efd",
									descricao: "Perfil padrão do sistema",
									permissoes: Object.assign(
										{ super_admin: false }, 
										Object.fromEntries(CATALOGO_PERMISSOES.map(p => [p.chave, ['aprovar_cadastros', 'gestao_jogadores', 'gerir_reservas'].includes(p.chave)]))
									)
								},
								Professor: {
									abreviacao: "Prof",
									cor: "#198754",
									descricao: "Perfil padrão do sistema",
									permissoes: Object.assign(
										{ super_admin: false },
										Object.fromEntries(CATALOGO_PERMISSOES.map(p => [p.chave, p.chave === 'gestor_aulas']))
									)
								}
							}
                        }, 
                        jogadores: {}, 
                        reservas: {} 
                    }
                };
                
                database.ref(`Clubes/${codigoClube}`).set(estruturaInicial).then(() => {
                    database.ref(`Gestores/${userCredential.user.uid}`).set(codigoClube).catch(() => {});
                    clubeAtivoId = codigoClube;
                    raizBanco = `Clubes/${codigoClube}/sistemas`;
                    document.getElementById('txt-nome-clube').textContent = nomeClube;
                    isGestorLogado = true;
                    
                    if (typeof iniciarOuvinteMestreSaaS === 'function') iniciarOuvinteMestreSaaS();

                    if (typeof abrirOnboardingPrimeiroAcessoSaaS === 'function') {
                        abrirOnboardingPrimeiroAcessoSaaS();
                    } else {
                        navegarApp('tela-onboarding-quadras'); 
                    }

                    showToast('Clube criado com sucesso!', 'success');
                });
            }).catch(err => {
                let msgErro = "Erro ao cadastrar. Tente novamente.";
                if (err.code === 'auth/email-already-in-use') msgErro = "Este e-mail já está cadastrado em outro clube.";
                if (err.code === 'auth/invalid-email') msgErro = "Digite um e-mail válido.";
                showToast(msgErro, 'error');
            });
        }
    });
}

// ==========================================
// 3. FUNÇÕES DE AUTENTICAÇÃO JOGADOR
// ==========================================

// Prepara a tela de busca injetando o último código salvo na memória
function abrirTelaBuscaClube() {
    const ultimoCodigo = localStorage.getItem('ultimo_codigo_acessado') || "";
    document.getElementById('input-codigo-clube').value = ultimoCodigo; 
    navegarApp('tela-jogador-codigo');
}


function verificarCodigoClube() { 
    const codigo = document.getElementById('input-codigo-clube').value.trim().toUpperCase();
    if (codigo === "") return showToast('Digite o código do clube.', 'warning');

    const btnProcurar = document.querySelector('#tela-jogador-codigo .btn-jogador');
    const txtOriginal = btnProcurar ? btnProcurar.textContent : 'Procurar Clube';
    if (btnProcurar) {
        btnProcurar.textContent = 'Buscando...';
        btnProcurar.disabled = true;
    }

    const restaurarBtn = () => {
        if (btnProcurar) {
            btnProcurar.textContent = txtOriginal;
            btnProcurar.disabled = false;
        }
    };

    const reqBuscaClube = (typeof consultarFirebaseComTimeoutSaaS === 'function')
        ? consultarFirebaseComTimeoutSaaS(database.ref(`Clubes/${codigo}/info_clube`), 6000)
        : database.ref(`Clubes/${codigo}/info_clube`).once('value');

    reqBuscaClube.then((snapshot) => {
        restaurarBtn();
        if (snapshot.exists()) {
            const infoClube = snapshot.val();

            // 🛑 TRAVA MESTRE DO DESENVOLVEDOR (KILL SWITCH)
            if (infoClube && infoClube.ativo === false) {
                return showToast('Esta arena está com o acesso suspenso temporariamente.', 'error');
            }

            clubeAtivoId = codigo;

            raizBanco = `Clubes/${codigo}/sistemas`; 
            const nomeRealClube = (infoClube && infoClube.nome) || `Clube: ${codigo}`;
            
            localStorage.setItem('setpoint_jogador_clube_id', codigo);
            localStorage.setItem('setpoint_jogador_clube_nome', nomeRealClube);
            localStorage.setItem('ultimo_codigo_acessado', codigo); 
            
            document.getElementById('nome-clube-encontrado').textContent = nomeRealClube;
            
            // Zera explicitamente o campo e limpa o cache visual do navegador
            const campoSenha = document.getElementById('acesso_user');
            if (campoSenha) campoSenha.value = "";

            navegarApp('tela-jogador-login');
        } else {
            showToast('Clube não encontrado. Verifique o código.', 'error');
        }
    }).catch(() => {
        restaurarBtn();
        showToast('Sem conexão com a internet. Verifique sua rede e tente novamente.', 'error');
    });
}


function trocarTabJogadorLogin(abaTarget, arenaVazia = false) {
    const btnLogin = document.getElementById('btn-tab-login');
    const btnSolicitar = document.getElementById('btn-tab-solicitar');
    const subLogin = document.getElementById('subtab-jogador-login');
    const subSolicitar = document.getElementById('subtab-jogador-solicitar');
    const subtitulo = document.getElementById('subtitulo-jogador-login');
    const txtWhats = document.getElementById('txt-msg-solicitar-whats');

    if (!subLogin || !subSolicitar) return;

    if (arenaVazia) {
        if (btnLogin) btnLogin.style.display = 'none';
        if (btnSolicitar) btnSolicitar.style.display = 'none';
        if (subtitulo) subtitulo.textContent = "Arena em fase de cadastro.";
        if (txtWhats) {
            txtWhats.innerHTML = "<b>Esta arena é novidade por aqui!</b><br>Nenhum atleta foi cadastrado ainda. Seja o primeiro a solicitar seu acesso com a secretaria.";
        }
        subLogin.style.display = 'none';
        subSolicitar.style.display = 'block';
        return;
    }

    if (btnLogin) btnLogin.style.display = 'block';
    if (btnSolicitar) btnSolicitar.style.display = 'block';
    if (subtitulo) {
		subtitulo.textContent = "Digite seu e-mail e sua senha.";
		subtitulo.style.display = (abaTarget === 'solicitar') ? 'none' : '';
	}
    if (txtWhats) {
        txtWhats.innerHTML = "Ainda não encontra seu nome na lista?<br>Fale com a recepção para solicitar a liberação do seu acesso.";
    }

    if (abaTarget === 'solicitar') {
        if (btnLogin) btnLogin.classList.remove('active');
        if (btnSolicitar) btnSolicitar.classList.add('active');
        subLogin.style.display = 'none';
        subSolicitar.style.display = 'block';
    } else {
        if (btnLogin) btnLogin.classList.add('active');
        if (btnSolicitar) btnSolicitar.classList.remove('active');
        subLogin.style.display = 'block';
        subSolicitar.style.display = 'none';
    }
}

function solicitarCadastroWhats() {
    if (!clubeAtivoId) return showToast('Clube não identificado.', 'warning');

    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    // 🍎 No iOS Safari (aba comum), abre a janela de forma síncrona no clique para não ser bloqueada após o Firebase
    let janelaWhats = null;
    if (!isIos || !isStandalone) {
        janelaWhats = window.open('', '_blank');
    }

    database.ref(`Clubes/${clubeAtivoId}/info_clube`).once('value').then(snap => {
        const info = snap.val() || {};
        const whatsRaw = info.whatsapp || '';
        const nomeClube = info.nome || 'Clube';
        const numLimpo = whatsRaw.replace(/\D/g, '');

        if (!numLimpo) {
            if (janelaWhats && !janelaWhats.closed) janelaWhats.close();
            return showToast('O WhatsApp da secretaria não foi cadastrado.', 'warning');
        }

        const numFinal = numLimpo.length > 11 ? numLimpo : '55' + numLimpo;
        const idLogado = localStorage.getItem('jogadorLogadoId');
        const nomeAtleta = (localStorage.getItem('jogadorLogadoNome') || '').trim();

        const textoSaudacao = (idLogado && nomeAtleta)
            ? `Olá! Sou ${nomeAtleta} da arena ${nomeClube} e gostaria de falar com a recepção pelo app SetPoint.`
            : `Olá! Sou sócio da arena ${nomeClube} e gostaria de solicitar meu primeiro acesso no app SetPoint.`;

        const msg = encodeURIComponent(textoSaudacao);
        const urlWhats = `https://api.whatsapp.com/send?phone=${numFinal}&text=${msg}`;

        if (isIos && isStandalone) {
            window.location.href = urlWhats;
        } else if (janelaWhats && !janelaWhats.closed) {
            janelaWhats.location.href = urlWhats;
        } else {
            window.location.href = urlWhats;
        }
    }).catch(err => {
        if (janelaWhats && !janelaWhats.closed) janelaWhats.close();
        console.error("Erro ao buscar WhatsApp do clube:", err);
        showToast("Erro ao conectar com a secretaria.", "error");
    });
}

// entra
async function avisarSecretariaNovoCadastroSaaS(emailPedido) {
    try {
        const snapAprovadores = await database.ref(`${raizBanco}/aprovadoresPush`).once('value');
        const aprovadores = snapAprovadores.val() || {};
        const tokens = new Set();

        Object.values(aprovadores).forEach(tokensJogador => {
            Object.keys(tokensJogador || {}).forEach(token => tokens.add(token));
        });

        if (tokens.size && typeof dispararPushCloudflare === 'function') {
            tokens.forEach(token => {
                dispararPushCloudflare(token, '🎾 Novo cadastro aguardando aprovação', `Pedido de ${emailPedido} entrou na fila.`, { tipo: 'NOVO_CADASTRO', email: emailPedido }, null);
            });
            return;
        }

        } catch (e) { console.warn('[Push] Aviso à secretaria falhou:', e); }
}


async function fazerLoginJogador() {
    const email = document.getElementById('login-jogador-email').value.trim().toLowerCase();
    const senhaDigitada = document.getElementById('acesso_user').value.trim();

    if (!email || !senhaDigitada) {
        return showToast('Por favor, digite seu e-mail e sua senha.', 'warning');
    }

    const btnEntrar = document.querySelector('#tela-jogador-login .btn-jogador');
    const txtOriginal = btnEntrar ? btnEntrar.textContent : "Entrar";
    if (btnEntrar) {
        btnEntrar.textContent = "Validando...";
        btnEntrar.disabled = true;
    }
    const restaurarBtn = () => {
        if (btnEntrar) {
            btnEntrar.textContent = txtOriginal;
            btnEntrar.disabled = false;
        }
    };

    try {
        const cred = await auth.signInWithEmailAndPassword(email, senhaDigitada);
        await cred.user.reload();

        let idJogador = null;
        let dados = null;

        const snapMembro = await database.ref(`${raizBanco}/membros/${cred.user.uid}`).once('value').catch(() => null);
        if (snapMembro && snapMembro.val()) {
            idJogador = snapMembro.val();
            const snapJogador = await database.ref(`${raizBanco}/jogadores/${idJogador}`).once('value').catch(() => null);
            dados = snapJogador ? snapJogador.val() : null;
            if (!dados) idJogador = null;
        }

        if (!dados) {
            const chaveEmail = await impressaoDigitalSenhaSaaS(email);
            const snapPrimeiro = await database.ref(`${raizBanco}/primeiroAcesso/${chaveEmail}`).once('value').catch(() => null);
            const primeiro = snapPrimeiro ? snapPrimeiro.val() : null;
            if (primeiro && primeiro.jogadorId && (primeiro.email || '').trim().toLowerCase() === email) {
                idJogador = primeiro.jogadorId;
                await database.ref(`${raizBanco}/membros/${cred.user.uid}`).set(idJogador).catch(() => {});
                const snapJogador = await database.ref(`${raizBanco}/jogadores/${idJogador}`).once('value').catch(() => null);
                dados = snapJogador ? snapJogador.val() : null;
                if (!dados) idJogador = null;
            }
        }

        if (dados) {
            if (dados.ativo === false) {
                await auth.signOut().catch(() => {});
                restaurarBtn();
                return showToast('Seu cadastro está inativo. Procure a secretaria.', 'error');
            }
            if (!dados.authUid || dados.authUid !== cred.user.uid) {
                dados.authUid = cred.user.uid;
                dados.senhaTemporariaHash = null;
                await database.ref(`${raizBanco}/membros/${cred.user.uid}`).set(idJogador).catch(() => {});
                await database.ref(`${raizBanco}/jogadores/${idJogador}`).update({
                    authUid: cred.user.uid,
                    senhaTemporariaHash: null
                }).catch(() => {});
                await sincronizarPrimeiroAcessoSaaS(idJogador, dados).catch(() => {});
            }
            concluirLoginJogadorSaaS(idJogador, dados, restaurarBtn);
            return;
        }

        const snapPedido = await database.ref(`${raizBanco}/cadastros_pendentes/${cred.user.uid}`).once('value').catch(() => null);
        const pedido = snapPedido ? snapPedido.val() : null;
        if (!pedido) {
            await auth.signOut().catch(() => {});
            restaurarBtn();
            return showToast('E-mail não encontrado neste clube. Confira o e-mail ou faça um novo cadastro.', 'error');
        }

        if (cred.user.emailVerified) {
            const jaConfirmado = pedido.emailConfirmado === true;
            await database.ref(`${raizBanco}/cadastros_pendentes/${cred.user.uid}/emailConfirmado`).set(true);
            const fcmTokenPedido = typeof obterEnderecoPushAutocadastroSaaS === 'function'
                ? await obterEnderecoPushAutocadastroSaaS().catch(() => null)
                : null;
            if (fcmTokenPedido) {
                await database.ref(`${raizBanco}/cadastros_pendentes/${cred.user.uid}/fcmToken`).set(fcmTokenPedido).catch(() => {});
            }
            if (!jaConfirmado) avisarSecretariaNovoCadastroSaaS(email);
            restaurarBtn();
            showToast('E-mail confirmado! Seu cadastro aguarda liberação da secretaria.', 'warning');
        } else {
            restaurarBtn();
            showToast('Confirme seu e-mail pelo link que mandamos e tente entrar de novo.', 'warning');
        }
        await auth.signOut().catch(() => {});
    } catch (erroLogin) {
        try {
            const chaveEmail = await impressaoDigitalSenhaSaaS(email);
            const snapPrimeiro = await database.ref(`${raizBanco}/primeiroAcesso/${chaveEmail}`).once('value').catch(() => null);
            const primeiro = snapPrimeiro ? snapPrimeiro.val() : null;

            if (primeiro && primeiro.senhaTemporariaHash) {
                if (primeiro.ativo === false) {
                    restaurarBtn();
                    return showToast('Seu cadastro está inativo. Procure a secretaria.', 'error');
                }
                const impressao = await impressaoDigitalSenhaSaaS(senhaDigitada.toUpperCase());
                if (impressao === primeiro.senhaTemporariaHash) {
                    restaurarBtn();
                    mostrarJanelaTrocaSenhaSaaS(primeiro.jogadorId, primeiro);
                    return;
                }
                restaurarBtn();
                return showToast('E-mail ou senha incorretos.', 'error');
            }

            restaurarBtn();
            showToast('E-mail ou senha incorretos.', 'error');
        } catch (erro) {
            restaurarBtn();
            showToast('Sem conexão com a internet. Verifique sua rede e tente novamente.', 'error');
        }
    }
}

function concluirLoginJogadorSaaS(idJogador, dados, restaurarBtn) {
    if (restaurarBtn) restaurarBtn();

    localStorage.setItem('jogadorLogadoId', idJogador);
    localStorage.setItem('jogadorLogadoNome', dados.nomeCompleto);
    localStorage.setItem('jogadorLogadoSocio', dados.socio || 'titular');
    localStorage.setItem('jogadorLogadoClasse', dados.classe || '');
    localStorage.setItem('jogadorLogadoPerfis', dados.perfis ? JSON.stringify(dados.perfis) : '{}');

    if (auth.currentUser && dados.authUid === auth.currentUser.uid) {
        database.ref(`${raizBanco}/membros/${auth.currentUser.uid}`).set(idJogador).catch(() => {});
    }

    if (typeof iniciarOuvinteMestreSaaS === 'function') iniciarOuvinteMestreSaaS();

    if (typeof inicializarPushNotificationsSaaS === 'function') {
        inicializarPushNotificationsSaaS();
    }
    if (dados.receber_notificacoes !== undefined) {
        localStorage.setItem('setpoint_notificacoes_ativas', dados.receber_notificacoes ? 'true' : 'false');
    }
    if (typeof sincronizarPresencaOnlineSaaS === 'function') {
        sincronizarPresencaOnlineSaaS();
    }

    showToast(`Bem-vindo, ${dados.apelido || dados.nomeCompleto}!`, 'success');
    if (typeof abrirVisaoQuadras === 'function') abrirVisaoQuadras();
}

// Janela da troca obrigatória: jogador com senha temporária cria a
// senha definitiva dele antes de entrar. Sem fechar sem trocar.
function mostrarJanelaTrocaSenhaSaaS(idJogador, dados) {
    const antiga = document.getElementById('janela-troca-senha');
    if (antiga) antiga.remove();

    const janela = document.createElement('div');
    janela.id = 'janela-troca-senha';
    janela.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,.55); display:flex; align-items:center; justify-content:center; z-index:999999; padding:16px;';
    janela.innerHTML = `
        <div style="background:${document.body.classList.contains('dark-mode') ? '#1f2937' : '#fff'}; border-radius:20px; overflow:hidden; width:100%; max-width:420px; text-align:center; box-shadow:0 20px 50px rgba(0,0,0,.3);">
            <div style="background:linear-gradient(135deg,#166534 0%,#22c55e 100%); color:#fff; padding:22px; font-size:22px; font-weight:800;">Você já usa o SetPoint?</div>
            <div style="padding:24px;">
                <div style="color:${document.body.classList.contains('dark-mode') ? '#d1d5db' : '#555'}; margin-bottom:18px;">Olá, <b>${dados.apelido || dados.nomeCompleto}</b>! Se você já joga em outro clube pelo app, sua senha é a mesma aqui. Não precisa criar outra.</div>
                <button id="btn-ja-tenho-senha" type="button" style="width:100%; padding:15px; border:none; border-radius:12px; background:linear-gradient(135deg,#166534 0%,#22c55e 100%); color:#fff; font-size:17px; font-weight:800; cursor:pointer;">Já tenho senha, quero entrar</button>
                <div id="btn-sou-novo" style="margin-top:16px; color:#166534; font-size:15px; font-weight:700; cursor:pointer;">Sou novo no app, criar minha senha</div>
                <div id="bloco-criar-senha" style="display:none; margin-top:18px;">
                    <input id="nova-senha-definitiva" type="password" placeholder="Nova senha" style="width:100%; box-sizing:border-box; padding:14px; border:1.5px solid #ccc; border-radius:12px; font-size:16px; margin-bottom:10px;">
                    <input id="nova-senha-repetir" type="password" placeholder="Repita a nova senha" style="width:100%; box-sizing:border-box; padding:14px; border:1.5px solid #ccc; border-radius:12px; font-size:16px; margin-bottom:18px;">
                    <button id="btn-salvar-nova-senha" type="button" style="width:100%; padding:15px; border:none; border-radius:12px; background:linear-gradient(135deg,#166534 0%,#22c55e 100%); color:#fff; font-size:17px; font-weight:800; cursor:pointer;">Salvar nova senha</button>
                </div>
				<div id="btn-criar-senha-depois" style="margin-top:16px; color:#888; font-size:15px; cursor:pointer;">Criar depois</div>
            </div>
        </div>`;
    document.body.appendChild(janela);
	
    document.getElementById('btn-ja-tenho-senha').onclick = () => {
        janela.remove();
        const campoSenha = document.getElementById('acesso_user');
        if (campoSenha) { campoSenha.value = ''; campoSenha.focus(); }
        showToast('Entre com a senha que você já usa no outro clube.', 'warning');
    };

    document.getElementById('btn-sou-novo').onclick = () => {
        document.getElementById('bloco-criar-senha').style.display = 'block';
        document.getElementById('btn-sou-novo').style.display = 'none';
    };

    document.getElementById('btn-salvar-nova-senha').onclick = async () => {
        const novaSenha = document.getElementById('nova-senha-definitiva').value;
        const repetir = document.getElementById('nova-senha-repetir').value;
        if (novaSenha.length < 6) {
            return showToast('A senha deve ter pelo menos 6 caracteres.', 'warning');
        }
        if (novaSenha !== repetir) {
            return showToast('As senhas não são iguais. Confira e tente de novo.', 'warning');
        }
        try {
            // Primeira entrada: cria a conta já com a senha definitiva
            const cred = await auth.createUserWithEmailAndPassword(dados.email, novaSenha);
            dados.authUid = cred.user.uid;
            await database.ref(`${raizBanco}/membros/${cred.user.uid}`).set(idJogador);
            await database.ref(`${raizBanco}/jogadores/${idJogador}`).update({
                authUid: cred.user.uid,
                senhaTemporariaHash: null
            });
            dados.senhaTemporariaHash = null;
            await sincronizarPrimeiroAcessoSaaS(idJogador, dados).catch(() => {});
            janela.remove();
            showToast('Senha criada com sucesso!', 'success');
            concluirLoginJogadorSaaS(idJogador, dados, null);
        } catch (e) {
            if (e.code === 'auth/email-already-in-use') {
                janela.remove();
                showToast('Você já tem conta. Entre com sua senha atual.', 'warning');
            } else {
                showToast('Não foi possível trocar a senha. Saia, entre de novo e tente outra vez.', 'error');
            }
        }
    };

document.getElementById('btn-criar-senha-depois').onclick = () => {
	janela.remove();
	auth.signOut().catch(() => {});
	showToast('Tudo bem. Entre de novo com a senha temporária quando quiser criar a sua senha.', 'warning');
	};
}

function esqueciSenhaJogador() {
    const email = document.getElementById('login-jogador-email').value.trim().toLowerCase();
    if (!email) {
        return showToast('Digite seu e-mail no campo acima para receber o link de nova senha.', 'warning');
    }
    auth.sendPasswordResetEmail(email)
        .then(() => showToast('Enviamos um link para seu e-mail. Abra e crie uma nova senha.', 'success'))
        .catch(() => showToast('Não foi possível enviar. Confira o e-mail digitado.', 'error'));
}

async function fazerAutocadastroJogador() {
    const nome = document.getElementById('auto-nome').value.trim();
    const apelido = document.getElementById('auto-apelido').value.trim();
    const email = document.getElementById('auto-email').value.trim().toLowerCase();
    const whatsapp = document.getElementById('auto-whatsapp').value.trim();
    const nascimento = document.getElementById('auto-nascimento').value;
    const classe = document.getElementById('auto-classe').value;
    const senha = document.getElementById('auto-senha').value;

    if (!nome || !apelido || !email || !whatsapp || !nascimento || !senha) {
        return showToast('Preencha todos os campos para enviar seu cadastro.', 'warning');
    }
    if (senha.length < 6) {
        return showToast('A senha deve ter pelo menos 6 caracteres.', 'warning');
    }
    const whatsLimpo = normalizarWhatsAppSaaS(whatsapp);
    const whatsValido = whatsLimpo.length === 11 ||
        (whatsapp.startsWith('+') && whatsLimpo.length >= 12 && whatsLimpo.length <= 15);
    if (!whatsValido) {
        return showToast('Digite um WhatsApp válido com DDD (ex: 41999998888).', 'warning');
    }
    if (!clubeAtivoId || !raizBanco) {
        return showToast('Clube não identificado. Volte e informe o código do clube.', 'warning');
    }

    try {
        // 1. Cria a conta. Se o e-mail já tem conta de outro clube,
        // entra com a senha informada para provar que é a dona.
        let uid;
        try {
            const cred = await auth.createUserWithEmailAndPassword(email, senha);
            uid = cred.user.uid;
            await cred.user.sendEmailVerification();
        } catch (erroCriacao) {
            if (erroCriacao.code !== 'auth/email-already-in-use') throw erroCriacao;
            const cred = await auth.signInWithEmailAndPassword(email, senha);
            uid = cred.user.uid;
        }

        // 2. Já é jogador neste clube? Barra na hora, sem entrar na fila.
        const snapMembro = await database.ref(`${raizBanco}/membros/${uid}`).once('value').catch(() => null);
        const chaveEmail = await impressaoDigitalSenhaSaaS(email);
        const snapPrimeiro = await database.ref(`${raizBanco}/primeiroAcesso/${chaveEmail}`).once('value').catch(() => null);
        if ((snapMembro && snapMembro.val()) || (snapPrimeiro && snapPrimeiro.val())) {
            await auth.signOut().catch(() => {});
            return showToast('Você já tem cadastro neste clube. Faça login com seu e-mail e senha, ou fale com a secretaria.', 'warning');
        }

        // 3. Pede permissão e pega o endereço deste aparelho para avisar depois
        const fcmTokenPedido = typeof obterEnderecoPushAutocadastroSaaS === 'function'
            ? await obterEnderecoPushAutocadastroSaaS().catch(() => null)
            : null;

        // 4. Grava o pedido na fila de aprovação do clube
        const partes = nascimento.split('-');
        const niver = `${partes[2]}/${partes[1]}/${partes[0]}`;
        await database.ref(`${raizBanco}/cadastros_pendentes/${uid}`).set({
            nomeCompleto: nome.toUpperCase(),
            apelido: apelido,
            email: email,
            whatsapp: normalizarWhatsAppSaaS(whatsapp),
            niver: niver,
            classe: classe,
            authUid: uid,
            solicitadoEm: Date.now(),
            emailConfirmado: auth.currentUser ? auth.currentUser.emailVerified : false,
            ...(fcmTokenPedido ? { fcmToken: fcmTokenPedido } : {})
        });

        await auth.signOut();
        showToast('Cadastro enviado! Confirme seu e-mail pelo link que mandamos e aguarde a aprovação da secretaria.', 'success');
        trocarTabJogadorLogin('login');
        document.getElementById('login-jogador-email').value = email;
        document.getElementById('acesso_user').value = '';
    } catch (erro) {
        if (erro.code === 'auth/invalid-email') {
            showToast('E-mail inválido. Confira e tente de novo.', 'error');
        } else if (erro.code === 'auth/wrong-password' || erro.code === 'auth/invalid-credential') {
            showToast('Este e-mail já tem conta e a senha não confere. Use a senha que você já tem ou recupere pelo "Esqueci minha senha".', 'error');
        } else {
            showToast('Não foi possível enviar o cadastro. Tente novamente.', 'error');
        }
    }
}

// Máscara de telefone: brasileiro formata (41) 99917-6972;
// começando com +, trata como internacional.
function mascaraTelefoneSaaS(campo) {
    campo.classList.remove('campo-obrigatorio-pendente');
    let valor = campo.value;
    const internacional = valor.trim().startsWith('+');
    let digitos = valor.replace(/\D/g, '');

    if (internacional) {
        digitos = digitos.slice(0, 15);
        if (digitos.startsWith('55') && digitos.length > 4) {
            const nacional = digitos.slice(2, 13);
            campo.value = '+55 (' + nacional.slice(0, 2) + ') ' +
                (nacional.length > 6
                    ? nacional.slice(2, 7) + '-' + nacional.slice(7)
                    : nacional.slice(2));
            return;
        }
        campo.value = '+' + digitos.replace(/(\d{1,3})(\d{0,3})(\d{0,5})(\d{0,4})/, (m, a, b, c, d) =>
            [a, b, c, d].filter(Boolean).join(' '));
        return;
    }

    // Colou com o 55 do Brasil na frente: tira o código do país
    if (digitos.length > 11 && digitos.startsWith('55')) {
        digitos = digitos.slice(2);
    }

    digitos = digitos.slice(0, 11);
    if (digitos.length <= 2) {
        campo.value = digitos ? `(${digitos}` : '';
    } else if (digitos.length <= 6) {
        campo.value = `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
    } else if (digitos.length <= 10) {
        campo.value = `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
    } else {
        campo.value = `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
    }
}

// WhatsApp no banco: só dígitos. Brasileiro sem código do país,
// internacional com código do país. Exibição formata na tela.
function normalizarWhatsAppSaaS(valor) {
    const texto = (valor || '').trim();
    let digitos = texto.replace(/\D/g, '');
    if (digitos.length > 11 && digitos.startsWith('55')) digitos = digitos.slice(2);
    return digitos;
}

function formatarWhatsAppSaaS(valor) {
    const digitos = (valor || '').replace(/\D/g, '');
    if (digitos.length === 11) {
        return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
    }
    if (digitos.length === 10) {
        return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
    }
    if (digitos.length > 11 && digitos.startsWith('55')) {
        const nacional = digitos.slice(2);
        return `+55 (${nacional.slice(0, 2)}) ${nacional.slice(2, 7)}-${nacional.slice(7)}`;
    }
    return digitos ? '+' + digitos : '';
}


// ========================================== 
// 4. FUNÇÕES DE SAÍDA (LOGOUT)
// ==========================================
function fazerLogout() { 
    // 🛡️ DESLIGA TODOS OS RADARES ANTES DE LIMPAR A MEMÓRIA
    if (typeof desligarTodosRadaresSaaS === 'function') {
        desligarTodosRadaresSaaS();
    }

    // 🌟 RASGA O INGRESSO VIP DO GOD MODE SE ELE EXISTIR
    if (localStorage.getItem('god_mode_clube')) {
        localStorage.removeItem('god_mode_clube'); 
    }

    // 🧹 HIGIENIZA O TOKEN DESTE APARELHO ANTES DE SAIR DA CONTA (Multi-Device)
    const idLogadoParaLimpeza = localStorage.getItem('jogadorLogadoId');
    const tokenDesteAparelho = localStorage.getItem('setpoint_aparelho_fcm_token');
    
    if (idLogadoParaLimpeza && typeof raizBanco !== 'undefined' && raizBanco && tokenDesteAparelho) {
        database.ref(`${raizBanco}/jogadores/${idLogadoParaLimpeza}/fcmTokens/${tokenDesteAparelho}`).remove().catch(() => {});
        database.ref(`${raizBanco}/jogadores/${idLogadoParaLimpeza}/fcmToken`).remove().catch(() => {});
    }

    auth.signOut().then(() => {
        clubeAtivoId = ""; 
        raizBanco = ""; 
        isGestorLogado = false;
        localStorage.removeItem('jogadorLogadoId'); 
        localStorage.removeItem('jogadorLogadoNome');
        localStorage.removeItem('jogadorLogadoSocio');
        localStorage.removeItem('jogadorLogadoClasse');
        localStorage.removeItem('jogadorLogadoPerfis');
		localStorage.removeItem('setpoint_jogador_clube_id');
		localStorage.removeItem('setpoint_jogador_clube_nome');
		// Redireciona limpando os parâmetros da URL (?god_mode_clube)
        window.location.href = window.location.pathname;  
    }); 
}

function trocarDeClubeJogador() {
    localStorage.removeItem('setpoint_jogador_clube_id');
    localStorage.removeItem('setpoint_jogador_clube_nome');
    localStorage.removeItem('jogadorLogadoId');
    localStorage.removeItem('jogadorLogadoNome');
    localStorage.removeItem('jogadorLogadoSocio');
    localStorage.removeItem('jogadorLogadoClasse');
    localStorage.removeItem('jogadorLogadoPerfis');
    auth.signOut().catch(() => {}).finally(() => location.reload());
}


// ==========================================
// 5. ROTEAMENTO E TUTORIAL VINDO DO SITE
// ==========================================

// Criador do Banner Interativo do Safari
function exibirAvisoInstalacaoIOS() {
    // Evita duplicar o banner se ele já estiver visível
    if (document.getElementById('banner-dica-ios')) return;

    const banner = document.createElement('div');
    banner.id = 'banner-dica-ios';
    banner.className = 'banner-dica-ios';

    banner.innerHTML = `
        <div>
            📱 <b>Dica de Instalação no Safari:</b><br>
            Toque em <b>"Compartilhar"</b> e selecione <b>"Adicionar à Tela de Início"</b>.
        </div>
        <span class="banner-ios-fechar">✕</span>
    `;

    // ⏱️ Permanece na tela por 10 segundos
    const timer = setTimeout(() => {
        if (banner.parentNode) banner.remove();
    }, 10000);

    // 👈 Toque em qualquer lugar do aviso fecha imediatamente
    banner.onclick = () => {
        clearTimeout(timer);
        banner.remove();
    };

    document.body.appendChild(banner);
}


function verificarDirecionamentoSite() {
    const urlParams = new URLSearchParams(window.location.search);
    const origemPWA = urlParams.get('pwa');

    // 🍎 SE VIER DO CARD DO IPHONE NO SITE: Dispara o aviso estendido
    if (origemPWA === 'ios') {
        setTimeout(exibirAvisoInstalacaoIOS, 800);
    }
}

window.addEventListener('load', verificarDirecionamentoSite);



// ==========================================
// 6. OCULTA BOTÕES DE FECHAR NO PWA (iOS)
// ==========================================
function aplicarRegrasInterfacePWA() {
    // Detecta especificamente se é um dispositivo Apple (iPhone/iPad)
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    
    // Detecta se está rodando fora do navegador (instalado como PWA na tela inicial)
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

    // A regra agora é cirúrgica: SÓ ESCONDE se for um iPhone instalado na tela de início
    if (isIos && isStandalone) {
        // Oculta botão de fechar na Tela de Boas-Vindas
        const btnBoasVindas = document.getElementById('btn-fechar-app');
        if (btnBoasVindas) btnBoasVindas.style.display = 'none';

        // Oculta botão de fechar no cabeçalho da Visão das Quadras
        const btnPlanilha = document.getElementById('btn-fechar-planilha');
        if (btnPlanilha) btnPlanilha.style.display = 'none';
    }
}

window.addEventListener('load', aplicarRegrasInterfacePWA);


// ==========================================
// 7. CENTRAL DE NOTIFICAÇÕES & RADAR DO SININHO (SÓCIO)
// ==========================================

// A. Abertura e Fechamento do Modal Central (Blindado contra Ghost Click)
window.travaCliqueNotificacoesSaaS = false;

function abrirModalNotificacoes() {
    const modal = document.getElementById('modal-central-notificacoes');
    if (modal) {
        modal.style.display = 'flex';

        // 1. Renderiza a lista na tela com os dados atuais
        renderizarListaNotificacoesSocioSaaS();
    }
}

function fecharModalNotificacoes(e) {
    if (e && e.target && !e.target.classList.contains('modal-overlay-notif') && !e.target.classList.contains('btn-voltar-icon')) {
        return;
    }
    const modal = document.getElementById('modal-central-notificacoes');
    if (modal) {
        modal.style.display = 'none'; 
    }

    // 🧹 Consome e apaga as notificações passivas do Firebase ao fechar a central
    const idLogado = localStorage.getItem('jogadorLogadoId');
    if (idLogado && typeof raizBanco !== 'undefined' && raizBanco) {
        database.ref(`${raizBanco}/jogadores/${idLogado}/notificacoes`).remove();
    }
}

// B. Renderiza as Notificações dentro da Central
/* ======================================================== */
/* 🛠️ GERADOR UNIVERSAL DE CARDS DE NOTIFICAÇÃO (TEMPLATE)  */
/* ======================================================== */
function gerarCardNotificacaoHTML(config) {
    const {
        classeCard = 'ranking',
        tagTexto = '🔔 Notificação',
        tagClasse = 'tag-gold',
        tagEstiloCustom = '',
        tempoTexto = 'Recente',
        titulo = '',
        detalhe = '',
        botoesHTML = null,
        estiloCard = ''
    } = config;

    const detalheFormatado = (detalhe || '').replace(/\n/g, '<br>');
    const attrEstiloCard = estiloCard ? `style="${estiloCard}"` : '';
    const attrEstiloTag = tagEstiloCustom ? `style="${tagEstiloCustom}"` : '';

    return `
        <div class="card-notif-item ${classeCard}" ${attrEstiloCard}>
            <div class="notif-header-linha">
                <span class="notif-tag ${tagClasse}" ${attrEstiloTag}>${tagTexto}</span>
                <span class="notif-tempo">${tempoTexto}</span>
            </div>
            ${titulo ? `<h4 class="notif-titulo" style="text-align: center; font-weight: 800; color: #1e293b; margin: 8px 0 6px 0;">${titulo}</h4>` : ''}
            <div class="notif-desc" style="text-align: center; line-height: 1.5;">
                ${detalheFormatado}
            </div>
            ${botoesHTML ? `<div class="btn-grupo-notif" style="margin-top: 12px;">${botoesHTML}</div>` : ''}
        </div>
    `;
}

/* ======================================================== */
/* 👥 RENDERIZADOR DA CENTRAL DE NOTIFICAÇÕES (SÓCIO)       */
/* ======================================================== */
function renderizarListaNotificacoesSocioSaaS() {
    const container = document.getElementById('container-lista-notificacoes-socio');
    const txtSubtitulo = document.getElementById('txt-contador-subtitulo');
    const idLogado = localStorage.getItem('jogadorLogadoId');
    const atleta = (jogadoresGlobal && jogadoresGlobal[idLogado]) ? jogadoresGlobal[idLogado] : {};

    if (!container) return;

    let htmlCards = '';
    let totalPendencias = 0;

    // 1. CONVITE DA TEMPORADA DO RANKING (INTERATIVO)
    if (window.temConviteRankingPendenteSocio === true) {
        totalPendencias++;

        const configRanking = (typeof configRegrasGlobal !== 'undefined' && configRegrasGlobal && configRegrasGlobal.ranking) ? configRegrasGlobal.ranking : {};
        const cal = configRanking.calendario || {};
        
        // Formata data padrão (DD/MM/AAAA) e data curta com ano em 2 dígitos (DD/MM/AA)
        const fmtData = (str) => (str && str.includes('-')) ? str.split('-').reverse().join('/') : (str || '--/--');
        const fmtDataAA = (str) => {
            if (!str || !str.includes('-')) return str || '--/--';
            const [ano, mes, dia] = str.split('-');
            return `${dia}/${mes}/${ano.slice(-2)}`;
        };

        // Nome do Torneio
        const nomeTorneio = configRanking.nomeTorneio || cal.nomeTorneio || configRanking.nome || "Torneio de Ranking";

        // Categoria do Atleta
        const modoDivTorneio = configRanking.divisaoGenero || 'separado';
        const classeAtleta = (atleta.classe || 'B').toUpperCase().replace('CLASSE_', '').trim();
        const generoAtleta = (atleta.genero === 'FEMININO') ? 'Fem' : 'Masc';
        const minhaClasseStr = (modoDivTorneio === 'unificado')
            ? `Classe ${classeAtleta} (Misto)`
            : `Classe ${classeAtleta} (${generoAtleta})`;

        // Modelo de Disputa (Lê prioritariamente o contrato oficial do torneio)
        const modeloTorneioReal = cal.formatoTorneio || configRanking.modeloAtivo || "grupos";
        const modeloFormatado = {
            piramide: "Pirâmide",
            barragem: "Barragem",
            grupos: "Fase de Grupos"
        }[modeloTorneioReal] || "Fase de Grupos"; 

        // Datas
        const dataFimInscricao = fmtData(cal.fimInscricoes || cal.fimInscricao);
        
        // Período de Jogos (DD/MM/AA à DD/MM/AA)
        const inicioJ = fmtDataAA(cal.inicioJogos || cal.inicioTorneio || cal.inicioPartidas || cal.inicio);
        const fimJ = fmtDataAA(cal.fimTorneio || cal.fimPartidas || cal.fim);
        const periodoJogos = (inicioJ !== '--/--' && fimJ !== '--/--') 
            ? `${inicioJ} à ${fimJ}` 
            : (inicioJ !== '--/--' ? inicioJ : '--/--');

        // 🛡️ AFERIÇÃO EM TEMPO REAL: Status do atleta e vagas da categoria
        const clAferir = (atleta.classe || 'B').toUpperCase().replace('CLASSE_', '').trim();
        let genAferir = (atleta.genero || 'MASCULINO').toUpperCase().trim();
        if (genAferir === 'NAO_INFORMAR') genAferir = 'MASCULINO';

        const modoDiv = configRanking.divisaoGenero || 'separado';
        const chaveCatAtleta = (modoDiv === 'unificado') ? `${clAferir}_UNIFICADO` : `${clAferir}_${genAferir}`;

        const suplenteMap = (configRanking.filaEspera && configRanking.filaEspera[chaveCatAtleta]) ? configRanking.filaEspera[chaveCatAtleta] : {};
        const suplenteObj = suplenteMap[idLogado] || null;
        const ehSuplenteConvocado = !!(suplenteObj && suplenteObj.status === 'convocado');

        const limiteVagasCat = parseInt(cal.limiteVagas, 10) || 0;
        let categoriaLotada = false;
        let totalConfirmadosCat = 0;
        const qtdFilaCat = Object.keys(suplenteMap).length;

        if (limiteVagasCat > 0) {
            const inscritosMap = configRanking.inscritosConfirmados || {};
            Object.keys(inscritosMap).forEach(id => {
                const at = (typeof jogadoresGlobal !== 'undefined' && jogadoresGlobal[id]) ? jogadoresGlobal[id] : {};
                const cl = (at.classe || 'B').toUpperCase().replace('CLASSE_', '').trim();
                let gen = (at.genero || 'MASCULINO').toUpperCase().trim();
                if (gen === 'NAO_INFORMAR') gen = 'MASCULINO';
                const catIns = (modoDiv === 'unificado') ? `${cl}_UNIFICADO` : `${cl}_${gen}`;

                if (catIns === chaveCatAtleta) {
                    totalConfirmadosCat++;
                }
            });

            // 🛡️ BLINDAGEM DA FILA: Se o teto foi atingido OU se há fila de espera ativa,
            // qualquer convite comum é barrado de entrar direto como titular.
            const temFilaEsperaAtiva = qtdFilaCat > 0;
            if ((totalConfirmadosCat >= limiteVagasCat || temFilaEsperaAtiva) && !ehSuplenteConvocado) {
                categoriaLotada = true;
            }
        }

        // HTML base dos dados da categoria e datas
        const gridBaseHTML = `<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: #fff8e1; padding: 10px 12px; border-radius: 10px; border: 1px solid #fef08a; text-align: left; margin-top: 4px;"><div style="display: flex; flex-direction: column;"><span style="font-size: 10px; text-transform: uppercase; color: #b45309; font-weight: 700;">SUA CATEGORIA</span><span style="font-size: 12px; color: #475569; font-weight: 500;">${minhaClasseStr}</span></div><div style="display: flex; flex-direction: column;"><span style="font-size: 10px; text-transform: uppercase; color: #b45309; font-weight: 700;">MODELO</span><span style="font-size: 12px; color: #475569; font-weight: 500;">${modeloFormatado}</span></div><div style="display: flex; flex-direction: column;"><span style="font-size: 10px; text-transform: uppercase; color: #b45309; font-weight: 700;">INSCRIÇÕES ATÉ</span><span style="font-size: 12px; color: #000000; font-weight: 800;">${dataFimInscricao}</span></div><div style="display: flex; flex-direction: column;"><span style="font-size: 10px; text-transform: uppercase; color: #b45309; font-weight: 700;">PERÍODO JOGOS</span><span style="font-size: 12px; color: #475569; font-weight: 500;">${periodoJogos}</span></div></div>`;

        const urlRegulamentoEscapada = cal.regulamentoUrl ? String(cal.regulamentoUrl).replace(/'/g, "\\'") : '';
        const linkRegulamentoHTML = urlRegulamentoEscapada
            ? `<div style="margin-top: 8px; text-align: center;"><button type="button" onclick="if(typeof abrirRegulamentoPdfSaaS === 'function'){ abrirRegulamentoPdfSaaS('${urlRegulamentoEscapada}'); } else { window.open('${urlRegulamentoEscapada}', '_blank', 'noopener,noreferrer'); }" style="display: inline-flex; align-items: center; justify-content: center; gap: 5px; background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; border-radius: 8px; padding: 7px 12px; font-size: 12px; font-weight: 700; cursor: pointer; width: 100%; box-sizing: border-box;"><i class="material-icons" style="font-size: 16px;">picture_as_pdf</i> Ver Regulamento Oficial (PDF)</button></div>`
            : '';

        let detalheCompletoHTML = '';
        let botoesCardHTML = '';
        let prazoEsgotado = false;

        if (ehSuplenteConvocado) {
            const expiraTimestamp = suplenteObj.expiraEm || 0;
            const diffSegundos = Math.max(0, Math.floor((expiraTimestamp - Date.now()) / 1000));
            prazoEsgotado = (diffSegundos <= 0) || (suplenteObj.janelaAberta === true);

            if (prazoEsgotado) {
                // 4. CONCORRÊNCIA ABERTA (POOL ACUMULATIVO) - COMPACTO
                detalheCompletoHTML = gridBaseHTML + linkRegulamentoHTML + `<div style="background: #fffbeb; border: 1px solid #fde68a; color: #b45309; padding: 7px 8px; border-radius: 8px; font-size: 12px; font-weight: 700; text-align: center; margin-top: 6px; line-height: 1.35;">⚡ Prazo exclusivo de 2h encerrado!<span style="display: block; font-size: 11px; font-weight: 500; color: #78350f; margin-top: 2px;">A vaga agora está aberta para concorrência com o próximo da fila:</span><span style="display: inline-flex; align-items: center; justify-content: center; gap: 4px; margin-top: 4px; font-weight: 700; font-size: 11px; color: #854d0e; background: #fef08a; padding: 3px 8px; border-radius: 6px; border: 1px solid #facc15;">🟡 Quem aceitar primeiro garante!</span></div>`;
            } else {
                // 3. CONVOCAÇÃO COM EXCLUSIVIDADE (2 HORAS) - COMPACTO
                const h = String(Math.floor(diffSegundos / 3600)).padStart(2, '0');
                const m = String(Math.floor((diffSegundos % 3600) / 60)).padStart(2, '0');
                const s = String(diffSegundos % 60).padStart(2, '0');
                const tempoStrInicial = `${h}h ${m}m ${s}s`;

                detalheCompletoHTML = gridBaseHTML + linkRegulamentoHTML + `<div style="background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; padding: 7px 8px; border-radius: 8px; font-size: 12px; font-weight: 700; text-align: center; margin-top: 6px; line-height: 1.35;">🎉 Abriu uma vaga para a sua categoria!<span style="display: flex; align-items: center; justify-content: center; gap: 4px; margin-top: 4px; font-weight: 700; font-size: 11px; color: #854d0e; background: #fef08a; padding: 3px 8px; border-radius: 6px; border: 1px solid #facc15;"><i class="material-icons" style="font-size: 13px;">timer</i> expira em <span id="timer-notif-convocado-vivo" data-expira="${expiraTimestamp}">${tempoStrInicial}</span></span></div>`;
            }

            botoesCardHTML = `
                <button class="btn-sub-action btn-ok" onclick="if(typeof aceitarVagaSuplenteRankingSocioSaaS === 'function') { aceitarVagaSuplenteRankingSocioSaaS(); } else { aceitarConviteRankingSocioSaaS(); }" style="background: #15803d !important; color: #ffffff !important; font-weight: 700;">Garantir Minha Vaga</button>
                <button class="btn-sub-action btn-no" onclick="if(typeof passarVezSuplenteRankingSocioSaaS === 'function') { passarVezSuplenteRankingSocioSaaS(); } else { recusarConviteRankingSocioSaaS(); }">Passar a Vez</button>
            `;
        } else if (categoriaLotada) {
            // 2. CONVITE PARA FILA DE ESPERA (VAGAS ESGOTADAS OU FILA ATIVA) - COMPACTO
            const txtAvisoVagas = (totalConfirmadosCat >= limiteVagasCat)
                ? `⚠️ Vagas esgotadas para sua categoria (${totalConfirmadosCat}/${limiteVagasCat})`
                : `⚠️ Todas as vagas preenchidas • (${qtdFilaCat} ${qtdFilaCat === 1 ? 'suplente' : 'suplentes'})`;

            detalheCompletoHTML = gridBaseHTML + linkRegulamentoHTML + `<div style="background: #fffbeb; border: 1px solid #fde68a; color: #b45309; padding: 7px 8px; border-radius: 8px; font-size: 12px; font-weight: 700; text-align: center; margin-top: 6px; line-height: 1.3;">${txtAvisoVagas}<span style="display: block; margin-top: 3px; font-weight: 500; font-size: 11.5px; color: #78350f;">Deseja aguardar na fila de espera?</span></div>`;
            botoesCardHTML = `
                <button class="btn-sub-action" onclick="if(typeof entrarFilaEsperaRankingSocioSaaS === 'function') { entrarFilaEsperaRankingSocioSaaS(); } else { showToast('Fila de espera em homologação...', 'info'); }" style="background: #f59e0b !important; color: #ffffff !important; font-weight: 700;">Entrar na Fila</button>
                <button class="btn-sub-action btn-no" onclick="recusarConviteRankingSocioSaaS()">Recusar</button>
            `;
        } else {
            // 1. CONVITE REGULAR COM VAGAS DISPONÍVEIS - COMPACTO
            detalheCompletoHTML = gridBaseHTML + linkRegulamentoHTML + `<div style="text-align: center; margin-top: 8px; font-size: 13px; color: #475569; font-weight: 500;">Deseja confirmar sua participação?</div>`;
            botoesCardHTML = `
                <button class="btn-sub-action btn-ok" onclick="aceitarConviteRankingSocioSaaS()">Aceitar e Entrar</button>
                <button class="btn-sub-action btn-no" onclick="recusarConviteRankingSocioSaaS()">Recusar</button>
            `;
        }

        // Definição contextual do rótulo da direita na Tag Superior
        let textoStatusDireita = 'Novo Lote';
        if (ehSuplenteConvocado) {
            textoStatusDireita = 'Vaga Aberta';
        } else if (categoriaLotada) {
            textoStatusDireita = 'Lotado';
        }

        htmlCards += gerarCardNotificacaoHTML({
            classeCard: ehSuplenteConvocado ? 'ranking vaga-convocada' : 'ranking',
            tagTexto: '🏆 RANKING OFICIAL',
            tagClasse: 'tag-gold',
            tempoTexto: textoStatusDireita,
            titulo: nomeTorneio,
            detalhe: detalheCompletoHTML,
            botoesHTML: botoesCardHTML
        });
    }

    // 2. NOTIFICAÇÕES SALVAS NO BANCO (MAPEAMENTO VIA SWITCH/CASE)
    if (atleta.notificacoes && typeof atleta.notificacoes === 'object') {
        const keysNotif = Object.keys(atleta.notificacoes);
        totalPendencias += keysNotif.length;

        keysNotif.forEach(keyNotif => {
            const n = atleta.notificacoes[keyNotif];
            const categoria = n.categoria || 'geral';

            switch (categoria) {
                case 'inicio_temporada':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'ranking',
                        tagTexto: '🏆 RANKING OFICIAL',
                        tagClasse: 'tag-gold',
                        titulo: n.titulo || 'A temporada começou!',
                        detalhe: n.detalhe || ''
                    });
                    break;

                case 'confirmado':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'confirmado',
                        tagTexto: '🏆 RANKING OFICIAL',
                        tagClasse: 'tag-gold',
                        titulo: 'Resultado confirmado.',
                        detalhe: `${n.adversario || 'O adversário'} confirmou o resultado informado por você.`
                    });
                    break;

                case 'auto_homologado':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'confirmado',
                        tagTexto: '🏆 RANKING OFICIAL',
                        tagClasse: 'tag-gold',
                        titulo: 'Placar Auto-Homologado',
                        detalhe: `O prazo de ${n.prazoHoras || 48}h expirou sem contestação e o resultado foi confirmado automaticamente.${n.detalhe ? `<div class="box-destaque-resultado"><b>Resultado:</b> ${n.detalhe}</div>` : ''}`
                    });
                    break;

                case 'recusado':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'recusado',
                        tagTexto: '🏆 RANKING OFICIAL',
                        tagClasse: 'tag-gold',
                        titulo: 'Resultado recusado.',
                        detalhe: `${n.adversario || 'O adversário'} não concordou com o placar.<br>O jogo foi encaminhado para a arbitragem decidir.`
                    });
                    break;

                case 'homologado_arb':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'homologado-arb',
                        tagTexto: '🏆 RANKING OFICIAL',
                        tagClasse: 'tag-gold',
                        titulo: 'Placar Homologado pela Arbitragem',
                        detalhe: `O árbitro analisou a contestação e manteve o resultado oficial da partida.<div class="box-destaque-resultado"><b>Resultado:</b> ${n.detalhe || '--'}</div>`
                    });
                    break;

                case 'ajustado_arb':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'ajustado-arb',
                        tagTexto: '🏆 RANKING OFICIAL',
                        tagClasse: 'tag-gold',
                        titulo: 'Placar ajustado pela Arbitragem',
                        detalhe: `O árbitro analisou e alterou o resultado oficial da partida.<div class="box-destaque-resultado"><b>Resultado:</b> ${n.detalhe || '--'}</div>`
                    });
                    break;

                case 'anulado_arb':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'anulado-arb',
                        tagTexto: '🏆 RANKING OFICIAL',
                        tagClasse: 'tag-gold',
                        titulo: 'Placar anulado pela Arbitragem',
                        detalhe: `A sua partida contra ${n.adversario || 'seu adversário'} foi anulada pela arbitragem.<div class="box-destaque-resultado"><b>Motivo:</b> ${n.detalhe || 'Decisão da arbitragem.'}</div>`
                    });
                    break;
					
				case 'lancado_direto':
                    let termoResultado = 'a sua partida';
                    if (n.ehVitoria === true) {
                        termoResultado = 'sua vitória';
                    } else if (n.ehVitoria === false) {
                        termoResultado = 'sua derrota'; 
                    }

                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'homologado-arb',
                        tagTexto: '🏆 RANKING OFICIAL',
                        tagClasse: 'tag-gold',
                        titulo: 'Resultado Registrado',
                        detalhe: `<b>${n.adversario || 'O Gestor'}</b> lançou e homologou ${termoResultado} contra <b>${n.nomeAdversarioPartida || 'seu adversário'}</b>: <b>${n.detalhe || ''}</b>.`
                    });
                    break;

                case 'cancelado_quorum':
                    if (n.isRanking || n.motivoRecusa) {
                        const blocoMotivoRecusa = n.motivoRecusa
                            ? `<div class="box-destaque-resultado"><b>Motivo:</b> ${escapeHtmlSaaS(n.motivoRecusa)}</div>`
                            : '';

                        htmlCards += gerarCardNotificacaoHTML({
                            classeCard: 'cancelado',
                            tagTexto: '🏆 RANKING OFICIAL',
                            tagClasse: 'tag-gold',
                            titulo: 'Desafio recusado.',
                            detalhe: `${n.adversario ? `<b>${escapeHtmlSaaS(n.adversario)}</b> recusou a partida de Ranking` : 'A partida de Ranking foi recusada'} de <b>${escapeHtmlSaaS(n.detalhe || 'horário pendente')}</b>.${blocoMotivoRecusa}`,
                            estiloCard: 'border-left: 4px solid #ef4444; background: #fef2f2;'
                        });
                    } else {
                        htmlCards += gerarCardNotificacaoHTML({
                            classeCard: 'cancelado',
                            tagTexto: '📅 AGENDAMENTO',
                            tagClasse: '',
                            tagEstiloCustom: 'background: #e0f2fe; color: #0369a1; font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 3px 8px; border-radius: 4px;',
                            titulo: 'Reserva cancelada.',
                            detalhe: `${n.adversario ? `<b>${escapeHtmlSaaS(n.adversario)}</b> recusou o convite.<br><br>` : ''}A sua reserva de <b>${escapeHtmlSaaS(n.detalhe || 'horário pendente')}</b> foi cancelada por falta de quórum.`,
                            estiloCard: 'border-left: 4px solid #ef4444; background: #fef2f2;'
                        });
                    }
                    break;

                case 'reserva_expirada':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'cancelado',
                        tagTexto: '⏱️ TEMPO ESGOTADO',
                        tagClasse: '',
                        tagEstiloCustom: 'background: #fee2e2; color: #991b1b; font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 3px 8px; border-radius: 4px;',
                        titulo: 'Reserva Cancelada',
                        detalhe: `Sua partida de <b>${n.detalhe || 'horário pendente'}</b> expirou sem confirmações a tempo.`,
                        estiloCard: 'border-left: 4px solid #ef4444; background: #fef2f2;'
                    });
                    break;
					
				case 'convite_recusado':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'recusado',
                        tagTexto: '📅 AGENDAMENTO',
                        tagClasse: '',
                        tagEstiloCustom: 'background: #e0f2fe; color: #0369a1; font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 3px 8px; border-radius: 4px;',
                        titulo: 'Convite recusado.',
                        detalhe: `<b>${escapeHtmlSaaS(n.adversario || 'Um convidado')}</b> recusou o convite para a partida de <b>${escapeHtmlSaaS(n.detalhe || 'horário pendente')}</b>.<br><br>O atleta foi removido e a reserva segue mantida.`,
                        estiloCard: 'border-left: 4px solid #ef4444; background: #fef2f2;'
                    });
                    break;
					
				case 'quadra_interditada':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'manutencao',
                        tagTexto: '⚠️ MANUTENÇÃO',
                        tagClasse: '',
                        tagEstiloCustom: 'background: #fef08a; color: #92400e; font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 3px 8px; border-radius: 4px;',
                        titulo: 'Quadra Interditada',
                        detalhe: `Sua reserva de <b>${n.detalhe || 'horário pendente'}</b> foi cancelada devido à interdição da quadra.`,
                        estiloCard: 'border-left: 4px solid #f59e0b; background: #fffbeb;'
                    });
                    break;	
					
				case 'remocao_jogador':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'cancelado',
                        tagTexto: '📅 AGENDAMENTO',
                        tagClasse: '',
                        tagEstiloCustom: 'background: #e0f2fe; color: #0369a1; font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 3px 8px; border-radius: 4px;',
                        titulo: 'Reserva Cancelada',
                        detalhe: escapeHtmlSaaS(n.detalhe),
                        estiloCard: 'border-left: 4px solid #ef4444; background: #fef2f2;'
                    });
                    break;	

                case 'partida_confirmada':
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'confirmado',
                        tagTexto: '📅 AGENDAMENTO',
                        tagClasse: '',
                        tagEstiloCustom: 'background: #dcfce7; color: #15803d; font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 3px 8px; border-radius: 4px;',
                        titulo: 'Partida confirmada!',
                        detalhe: `Todos os convidados confirmaram presença para a partida de <b>${n.detalhe || 'horário agendado'}</b>.`,
                        estiloCard: 'border-left: 4px solid #22c55e; background: #f0fdf4;'
                    });
                    break;

                default:
                    htmlCards += gerarCardNotificacaoHTML({
                        classeCard: 'ranking',
                        tagTexto: '🔔 NOTIFICAÇÃO',
                        tagClasse: 'tag-gold',
                        detalhe: n.mensagem || n.texto || n.detalhe || ''
                    });
                    break;
            }
        });
    }

    // 3. ATUALIZAÇÃO DE SUBTÍTULO E ESTADO VAZIO
    if (totalPendencias === 0) {
        htmlCards = `<p style="text-align: center; color: #888; margin-top: 30px; font-size: 14px;">Nenhuma notificação no momento.</p>`;
        if (txtSubtitulo) txtSubtitulo.textContent = "Sua caixa de entrada está limpa";
    } else {
        if (txtSubtitulo) {
            txtSubtitulo.textContent = totalPendencias === 1 
                ? "1 pendência não lida" 
                : `${totalPendencias} pendências não lidas`;
        }
    }

    container.innerHTML = htmlCards;

    // ⏱️ Temporizador vivo para atleta convocado na Central de Notificações
    if (window.timerNotifConvocadoInterval) {
        clearInterval(window.timerNotifConvocadoInterval);
        window.timerNotifConvocadoInterval = null;
    }
    const elTimerSininho = document.getElementById('timer-notif-convocado-vivo');
    if (elTimerSininho) {
        window.timerNotifConvocadoInterval = setInterval(() => {
            const expiraEm = parseInt(elTimerSininho.getAttribute('data-expira'), 10) || 0;
            const diff = Math.max(0, Math.floor((expiraEm - Date.now()) / 1000));
            const h = String(Math.floor(diff / 3600)).padStart(2, '0');
            const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
            const s = String(diff % 60).padStart(2, '0');
            elTimerSininho.textContent = `${h}h ${m}m ${s}s`;
            if (diff <= 0) {
                clearInterval(window.timerNotifConvocadoInterval);
                window.timerNotifConvocadoInterval = null;
                renderizarListaNotificacoesSocioSaaS();
            }
        }, 1000);
    }
	
}

// C. Dispara o Toast Informativo ao abrir o App quando houver pendências
function dispararToastNotificacoesEntradaSaaS(total) {
    if (!total || total <= 0) return;
    
    const mensagem = total === 1 
        ? "🔔 Você possui 1 nova notificação." 
        : `🔔 Você possui ${total} novas notificações.`;
        
    showToast(mensagem, "info", 4000);
}

// ==========================================
// 8. MOTOR DE VERIFICAÇÃO DE ATUALIZAÇÃO (SAAS)
// ==========================================

/**
 * Compara duas versões no formato SemVer (ex: "1.8.6" vs "1.8.7").
 * Retorna true se versaoServidor for maior que versaoLocal.
 */
function compararVersoesSemVerSaaS(versaoLocal, versaoServidor) {
    if (!versaoLocal || !versaoServidor) return false;
    
    const vLocal = versaoLocal.replace(/[^0-9.]/g, '').split('.').map(Number);
    const vServidor = versaoServidor.replace(/[^0-9.]/g, '').split('.').map(Number);
    
    const maxLen = Math.max(vLocal.length, vServidor.length);
    for (let i = 0; i < maxLen; i++) {
        const numLocal = vLocal[i] || 0;
        const numServidor = vServidor[i] || 0;
        
        if (numServidor > numLocal) return true;
        if (numServidor < numLocal) return false;
    }
    return false;
}

/**
 * Consulta o nó SaaS_Config no Firebase e avalia se o app necessita de atualização.
 * Exclusivo para distribuição direta (APK_DIRETO). Apps instalados via Google Play Store
 * são gerenciados nativamente pela própria loja.
 */
function verificarAtualizacaoDisponivelSaaS() {
    // Aborta a verificação se o usuário já clicou em Atualizar
    if (window.isBaixandoAtualizacao) return;

    // 🏪 Bloqueio nativo: se o app foi instalado pela Google Play Store, nunca exibe o modal customizado
    if (window.AndroidBridge && typeof window.AndroidBridge.isFromPlayStore === 'function' && window.AndroidBridge.isFromPlayStore() === true) {
        return;
    }

    const versaoPadraoApp = (typeof versaoWebGlobal !== 'undefined' && versaoWebGlobal) ? versaoWebGlobal : "2.1.9";
    let versaoLocal = localStorage.getItem('versaoWebLocalSimulada') || versaoPadraoApp; 
    if (window.AndroidBridge && typeof window.AndroidBridge.getAppVersion === 'function') {
        versaoLocal = window.AndroidBridge.getAppVersion();
    }

    database.ref('Clubes/SaaS_Config').once('value').then((snapshot) => {
        if (!snapshot.exists()) return;
        
        const configSaaS = snapshot.val();
        const versaoServidor = configSaaS.versao_web || versaoPadraoApp;
        const urlApk = configSaaS.url_apk || "";
        const forcar = configSaaS.forcar_atualizacao === true;
        const canal = configSaaS.canal_distribuicao || "APK_DIRETO";

        window.canalDistribuicaoSaaS = canal;
        window.urlApkAtualizacaoSaaS = urlApk;

        const haNovaVersao = compararVersoesSemVerSaaS(versaoLocal, versaoServidor);

        if (haNovaVersao && canal === "APK_DIRETO" && !window.isBaixandoAtualizacao) {
        console.log('[SaaS Update] Nova versão (' + canal + '): v' + versaoLocal + ' -> v' + versaoServidor);
        
			const elAtual = document.getElementById('lbl-versao-atual-app');
			const elNova = document.getElementById('lbl-versao-nova-app');
			const btnAdiar = document.getElementById('btn-saas-adiar-atualizacao');
			const btnConfirmar = document.getElementById('btn-saas-confirmar-atualizacao');
			const containerProgresso = document.getElementById('container-progresso-download');
			const barraProgresso = document.getElementById('barra-progresso-download');
			const txtPorcentagem = document.getElementById('txt-porcentagem-download');
			
			if (elAtual) elAtual.textContent = "v" + versaoLocal;
			if (elNova) elNova.textContent = "v" + versaoServidor;
			if (containerProgresso) containerProgresso.style.display = 'none';
			if (barraProgresso) barraProgresso.style.width = '0%';
			if (txtPorcentagem) txtPorcentagem.innerText = '0%';
			if (btnConfirmar) {
				btnConfirmar.textContent = "Atualizar Agora";
				btnConfirmar.style.display = 'block';
			}
			
			if (btnAdiar) {
				btnAdiar.style.display = forcar ? 'none' : 'inline-block';
			}

			const modal = document.getElementById('modal-atualizacao-disponivel');
			if (modal) modal.style.display = 'flex';
		}
    }).catch(err => {
        console.error("[SaaS Update] Erro ao verificar atualização:", err);
    });
}

// Dispara a verificação automaticamente no boot do aplicativo
window.addEventListener('load', () => {
    setTimeout(verificarAtualizacaoDisponivelSaaS, 1200);
});

/**
 * Executa a atualização via download direto (APK_DIRETO) com Capacitor Filesystem + FileOpener
 */
async function executarDownloadEInstalacaoApkSaaS() {
    window.isBaixandoAtualizacao = true;

    // 2. MODO TESTES (APK_DIRETO): Download silencioso via Capacitor Filesystem + FileOpener
    const btnConfirmar = document.getElementById('btn-saas-confirmar-atualizacao');
    const btnAdiar = document.getElementById('btn-saas-adiar-atualizacao');
    const containerProgresso = document.getElementById('container-progresso-download');
    const barraProgresso = document.getElementById('barra-progresso-download');
    const txtPorcentagem = document.getElementById('txt-porcentagem-download');
    const txtStatus = document.getElementById('txt-status-download');

    if (btnConfirmar) btnConfirmar.style.display = 'none';
    if (btnAdiar) btnAdiar.style.display = 'none';
    if (containerProgresso) containerProgresso.style.display = 'block';

    const url = window.urlApkAtualizacaoSaaS || "https://setpoint-gestor.github.io/app/app-debug.apk";
    const isNativo = !!(window.Capacitor && window.Capacitor.isNativePlatform());

    if (!isNativo) {
        const elNova = document.getElementById('lbl-versao-nova-app');
        const novaVersaoTexto = elNova ? elNova.textContent.replace('v', '').trim() : '';
        if (novaVersaoTexto) {
            localStorage.setItem('versaoWebLocalSimulada', novaVersaoTexto);
        }
        const modal = document.getElementById('modal-atualizacao-disponivel');
        if (modal) modal.style.display = 'none';
        window.isBaixandoAtualizacao = false;
        return;
    }

    try {
        const Filesystem = window.Capacitor.Plugins.Filesystem;
        const FileOpener = window.Capacitor.Plugins.FileOpener || window.Capacitor.Plugins.CapawesomeTeamCapacitorFileOpener;

        if (!Filesystem || !FileOpener) throw new Error("Plugins nativos ausentes.");

        if (txtStatus) txtStatus.innerText = "Baixando atualização...";

        const progressListener = await Filesystem.addListener('progress', (status) => {
            if (status.bytes > 0 && status.contentLength > 0) {
                const percent = Math.round((status.bytes / status.contentLength) * 100);
                if (barraProgresso) barraProgresso.style.width = percent + '%';
                if (txtPorcentagem) txtPorcentagem.innerText = percent + '%';
            }
        });

        const res = await Filesystem.downloadFile({
            url: url,
            path: 'app-update.apk',
            directory: 'CACHE'
        });

        if (progressListener && typeof progressListener.remove === 'function') {
            progressListener.remove();
        }

        if (txtStatus) txtStatus.innerText = "Abrindo instalador...";
        if (barraProgresso) barraProgresso.style.width = '100%';
        if (txtPorcentagem) txtPorcentagem.innerText = '100%';

        const caminhoFinal = res.path || res.uri;

        if (txtStatus) txtStatus.innerText = "Conclua a instalação na tela do Android...";

        await FileOpener.openFile({
            path: caminhoFinal,
            filePath: caminhoFinal
        });

        if (txtStatus) txtStatus.innerText = "Conclua a instalação na tela do Android...";
        window.isBaixandoAtualizacao = false;

        // Mantém o fundo escuro cobrindo o sistema; se o usuário cancelar no Android, reexibe apenas o botão de tentar novamente
        setTimeout(() => {
            if (btnConfirmar) {
                btnConfirmar.innerText = "Tentar Novamente";
                btnConfirmar.style.display = 'block';
            }
        }, 1500);

    } catch (erro) {
        console.error("Erro no download nativo:", erro);
        
        if (txtStatus) txtStatus.innerText = "Erro ao atualizar. Tente novamente.";
        if (btnConfirmar) btnConfirmar.style.display = 'block';
        window.isBaixandoAtualizacao = false;
    }
}