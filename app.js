/* Doçuras da Deusa · loja online (versão de teste)
   Almoço: mesmo motor do site atual (planilha + Pix copia e cola).
   Encomendas e festas: catálogo do cardápio atual, pedido fechado no WhatsApp.
   Eventos: mesmos nomes e endpoints do site atual, para o painel continuar lendo. */
(function () {
  'use strict';

  var C = window.CATALOGO, CF = C.config, ALC = C.almoco, EN = C.encomenda, FE = C.festas;
  var $app = document.getElementById('app'), $camada = document.getElementById('camada');
  var DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  var qs = new URLSearchParams(location.search);

  /* ---------- utilidades ---------- */
  var S = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(v) { var p = Number(v || 0).toFixed(2).split('.'); return 'R$ ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1]; }
  function brlCurto(v) { return Number.isInteger(v) ? 'R$ ' + v : brl(v); }
  function kgTxt(v) { return String(v).replace('.', ',') + ' kg'; }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function soDig(s) { return String(s || '').replace(/\D/g, ''); }
  // tira o +55 que o celular preenche sozinho; sem isso o número era cortado em 11 dígitos
  function celBR(s) { var d = soDig(s); return (d.length > 11 && d.slice(0, 2) === '55' ? d.slice(2) : d).slice(0, 11); }
  function zapValido(s) { var d = celBR(s); return d.length === 10 || (d.length === 11 && d.charAt(2) === '9'); }
  function mascaraCel(v) { var d = celBR(v); if (d.length < 3) return d; if (d.length < 8) return '(' + d.slice(0, 2) + ') ' + d.slice(2); return '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + ' ' + d.slice(-4); }
  function byId(l, id) { for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function soma(a) { return a.reduce(function (s, x) { return s + x; }, 0); }
  function toast(m) { var t = document.getElementById('toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, 1800); }

  /* ---------- datas (horário do Recife) ---------- */
  function hojeISO() {
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    function g(t) { return p.filter(function (x) { return x.type === t; })[0].value; }
    return g('year') + '-' + g('month') + '-' + g('day');
  }
  function dowIso(iso) { var a = iso.split('-').map(Number); return new Date(Date.UTC(a[0], a[1] - 1, a[2])).getUTCDay(); }
  function somaDias(iso, n) { var a = iso.split('-').map(Number); return new Date(Date.UTC(a[0], a[1] - 1, a[2] + n)).toISOString().slice(0, 10); }
  function dataBR(iso) { var a = iso.split('-'); return a[2] + '/' + a[1]; }
  function diasUteisDepois(iso, n) { var d = iso, c = 0; while (c < n) { d = somaDias(d, 1); var w = dowIso(d); if (w !== 0 && w !== 6) c++; } return d; }
  function horariosDoDia(iso) {
    var f = EN.horario[dowIso(iso)], l = [];
    if (!f) return l;
    // pedido para hoje: só horários a partir de 2 horas depois de agora
    var desde = iso === hojeISO() ? minutosAgora() + 120 : 0;
    for (var m = f[0] * 60; m <= f[1] * 60; m += 30) if (m >= desde) l.push(Math.floor(m / 60) + 'h' + (m % 60 ? '30' : ''));
    return l;
  }
  function minutosAgora() {
    var p = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Recife', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    function g(t) { return Number(p.filter(function (x) { return x.type === t; })[0].value); }
    return g('hour') * 60 + g('minute');
  }
  // antes do prazo de dias úteis o pedido vai como orçamento, sujeito à confirmação no WhatsApp
  function encEmCimaDaHora(iso) { return !!iso && iso < diasUteisDepois(hojeISO(), EN.diasUteisMinimos);
  }
  // primeiro dia que o site aceita para encomendas: pula os dias de agenda fechada
  function primeiroDia() { var h = hojeISO(); return EN.fechadoAte && h <= EN.fechadoAte ? somaDias(EN.fechadoAte, 1) : h; }
  function festasAtivo() { return hojeISO() <= FE.ativoAte; }
  // dias de retirada do Natal que já passaram não aparecem para o cliente
  FE.datas = FE.datas.filter(function (d) { return d.iso >= hojeISO(); });

  /* ---------- limite de pedidos por horário nos dias de festa ----------
     A contagem vem do Apps Script (acao=site_vagas). Sem resposta, nenhum horário é bloqueado. */
  FE.pedidosPorJanela = 6;
  var ocupacao = {}; // { '2026-12-24': { '960': 4 } }: minutos do início e quantidade de pedidos
  function limitesJanela(b) { var n = String(b).match(/\d+/g) || []; return [Number(n[0]) * 60, Number(n[1]) * 60]; }
  // horários do dia: o dia com "ate" no catálogo fecha mais cedo
  function janelasDoDia(iso) {
    var d = FE.datas.filter(function (x) { return x.iso === iso; })[0];
    return FE.janelas.filter(function (b) { return !d || !d.ate || limitesJanela(b)[1] <= d.ate * 60; });
  }
  function janelaDe(min) {
    for (var i = 0; i < FE.janelas.length; i++) { var l = limitesJanela(FE.janelas[i]); if (min >= l[0] && (min < l[1] || (min === l[1] && i === FE.janelas.length - 1))) return FE.janelas[i]; }
    return '';
  }
  function janelaCheia(iso, janela) {
    if (!iso || !janela || !FE.datas.some(function (d) { return d.iso === iso; })) return false;
    var o = ocupacao[iso] || {}, n = 0;
    Object.keys(o).forEach(function (m) { if (janelaDe(Number(m)) === janela) n += Number(o[m]) || 0; });
    return n >= FE.pedidosPorJanela;
  }
  function horaCheia(iso, t) { var p = String(t).split('h'); return janelaCheia(iso, janelaDe(Number(p[0]) * 60 + (Number(p[1]) || 0))); }
  function buscarVagas() {
    if (!CF.motor || !festasAtivo()) return;
    motorGet('site_vagas').then(function (j) {
      if (!j || !j.ok || !j.pedidos) return;
      var mudou = JSON.stringify(j.pedidos) !== JSON.stringify(ocupacao); ocupacao = j.pedidos;
      if (mudou && location.hash === '#pedido' && !st.folha) render();
    }).catch(function () {});
  }

  /* ---------- origem e eventos (mesmo formato do site atual) ---------- */
  var sid = S.get('dd_sid', null); if (!sid) { sid = uid() + uid(); S.set('dd_sid', sid); }
  var origem = S.get('dd_origem', null);
  if (qs.get('utm_source') || !origem) {
    var src = (qs.get('utm_source') || '').toLowerCase();
    origem = { utm_source: src === 'ig' ? 'instagram' : src, utm_medium: qs.get('utm_medium') || '', utm_campaign: qs.get('utm_campaign') || '', utm_content: qs.get('utm_content') || '', referrer: document.referrer || '' };
    S.set('dd_origem', origem);
  }
  if (qs.get('interno') === '1') S.set('dd_interno', true);
  var interno = !!S.get('dd_interno', false) || CF.modoTeste;
  // destino: 'motor' (página inicial e almoço) ou 'cardapio' (encomendas e festas)
  var lead = S.get('dd_lead', null);
  function track(destino, evento, dados, guardar) {
    var url = destino === 'motor' ? CF.motor : CF.cardapio;
    if (!url || qs.get('teste') === '1') return;
    var p = Object.assign({ evento: evento, ts: new Date().toISOString(), session_id: sid, lead_id: lead && lead.id ? lead.id : '', dispositivo: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop', pagina: location.pathname }, origem, dados || {}, interno ? { interno: true } : {});
    Object.keys(p).forEach(function (k) { if (p[k] && typeof p[k] === 'object') p[k] = JSON.stringify(p[k]); });
    if (guardar) { guardarEnvio(url, p); return; }
    try { fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(p) }).catch(function () {}); } catch (e) {}
  }
  /* pedidos: ficam guardados no aparelho até o envio terminar. Se o celular cortar na troca para o WhatsApp,
     o site reenvia quando o cliente voltar para a página ou abrir o site de novo (até 7 dias). */
  var enviandoFila = {};
  function guardarEnvio(url, p) { var f = S.get('dd_fila', []), id = uid(); f.push({ id: id, url: url, p: p, em: Date.now() }); S.set('dd_fila', f); enviarDaFila({ id: id, url: url, p: p }); }
  function enviarDaFila(x) {
    if (enviandoFila[x.id] && Date.now() - enviandoFila[x.id] < 30000) return;
    enviandoFila[x.id] = Date.now();
    try {
      fetch(x.url, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(x.p) })
        .then(function () { S.set('dd_fila', S.get('dd_fila', []).filter(function (y) { return y.id !== x.id; })); }, function () { delete enviandoFila[x.id]; });
    } catch (e) { delete enviandoFila[x.id]; }
  }
  function reenviarFila() {
    var f = S.get('dd_fila', []).filter(function (x) { return Date.now() - x.em < 7 * 864e5; });
    if (f.length) { S.set('dd_fila', f); f.forEach(enviarDaFila); }
  }
  window.addEventListener('online', reenviarFila);
  window.addEventListener('pageshow', reenviarFila);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) reenviarFila(); });
  var vistos = {};
  function trackUmaVez(chave, destino, evento, dados) { if (vistos[chave]) return; vistos[chave] = 1; track(destino, evento, dados); }

  /* ---------- Pix copia e cola (BR Code do Banco Central) ---------- */
  function crc16(s) { var c = 0xFFFF; for (var i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (var j = 0; j < 8; j++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c.toString(16).toUpperCase().padStart(4, '0'); }
  function campo(id, v) { return id + String(v.length).padStart(2, '0') + v; }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').trim(); }
  function chavePix(c) {
    c = String(c || '').trim();
    if (/@/.test(c)) return c.toLowerCase();
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(c)) return c.toLowerCase();
    var d = c.replace(/\D/g, ''); if (/^\+/.test(c)) return '+' + d; return d || c;
  }
  function pixPayload(o) {
    var conta = campo('00', 'br.gov.bcb.pix') + campo('01', chavePix(o.chave));
    var p = campo('00', '01') + campo('26', conta) + campo('52', '0000') + campo('53', '986');
    if (o.valor) p += campo('54', Number(o.valor).toFixed(2));
    p += campo('58', 'BR') + campo('59', semAcento(o.nome).slice(0, 25) || 'Docuras da Deusa') + campo('60', semAcento(o.cidade).slice(0, 15) || 'Recife');
    p += campo('62', campo('05', (semAcento(o.txid).replace(/ /g, '') || '***').slice(0, 25)));
    p += '6304'; return p + crc16(p);
  }
  function qrHTML(txt) { try { var q = window.qrcode(0, 'M'); q.addData(txt); q.make(); return q.createImgTag(6, 0, 'QR Code do Pix'); } catch (e) { return ''; } }

  /* ---------- motor do almoço ---------- */
  function motorGet(acao, extra) { return fetch(CF.motor + '?' + new URLSearchParams(Object.assign({ acao: acao }, extra || {}))).then(function (r) { return r.json(); }); }
  function motorPost(acao, dados) { return fetch(CF.motor, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ acao: acao }, dados)) }).then(function (r) { return r.json(); }); }
  function almocoDemo() {
    var fechado = qs.get('demo') === 'fechado';
    return { ok: true, demo: true, aberto: !fechado, motivo: 'Reservas encerradas por hoje', eh_hoje: true, data: hojeISO(), dia_txt: DIAS[dowIso(hojeISO())] + ', ' + dataBR(hojeISO()),
      limite_hora: '11h', retirada: 'das 11h30 às 13h30', proteina: 'Frango xadrez', preco_p: 15, preco_m: 15, max_acomp: 3,
      acompanhamentos: ['Arroz branco', 'Feijão', 'Batata frita', 'Macarrão', 'Farofa', 'Salada'],
      extras: [{ nome: 'Coca Cola lata', preco: 6 }, { nome: 'Suco natural', preco: 5 }, { nome: 'Fatia de bolo', preco: 8 }],
      formas: [{ id: 'pix', nome: 'Pix agora' }, { id: 'cartao', nome: 'Cartão por link no WhatsApp' }, { id: 'loja', nome: 'Pagar na loja antes' }],
      pix_chave: 'docurasdadeusa.pe@gmail.com', pix_nome: 'Docuras da Deusa', pix_cidade: 'Recife' };
  }
  function normalizarAlmoco(j) {
    if (!j.proteina && j.proteinas && j.proteinas.length) j.proteina = j.proteinas[0].nome || j.proteinas[0];
    j.acompanhamentos = j.acompanhamentos || [];
    j.extras = (j.extras || []).filter(function (x) { return x && x.nome && Number(x.preco) > 0; });
    j.formas = (j.formas && j.formas.length) ? j.formas : [{ id: 'pix', nome: 'Pix agora' }];
    j.formas.forEach(function (f) { if (f.id === 'loja') f.nome = 'Pagar na loja antes'; });
    return j;
  }
  // foto escolhida no Caderninho (campo foto, ex.: "feijoada" vira img/almoco-feijoada.webp); sem escolha, usa a busca por palavra
  function fotoAlmoco(AL) { if (AL && AL.ok && /^[a-z0-9-]+$/.test(String(AL.foto || ''))) return 'img/almoco-' + AL.foto + '.webp'; return fotoPrato(AL && AL.ok ? AL.proteina : ''); }
  function fotoPrato(nome) { for (var i = 0; i < ALC.fotos.length; i++) if (ALC.fotos[i][0].test(nome || '')) return ALC.fotos[i][1]; return 'img/almoco-strogonoff.webp'; }

  /* ---------- estado ---------- */
  var st = {
    AL: null,
    alm: { acomp: [], extras: {}, forma: 'pix', lista: true, aceite: false },
    almFeito: null, enviando: false,
    cliente: S.get('dd_cliente', null) || (function () { var c = S.get('dd_cliente_almoco', null); return c ? { nome: c.nome || '', whats: c.celular || '' } : { nome: '', whats: '' }; })(),
    carrinho: S.get('dd_carrinho2', null),
    enc: { data: '', horario: '', festaData: '', janela: '', aceite: false, novidades: false },
    folha: null, erros: {}
  };
  function salvarCarrinho() { if (st.carrinho && st.carrinho.itens.length) S.set('dd_carrinho2', st.carrinho); else { st.carrinho = null; S.del('dd_carrinho2'); } }
  function salvarCliente() { S.set('dd_cliente', st.cliente); }
  function ultimoPedido() { return S.get('dd_ultimo', null); }

  /* ================= TELAS ================= */
  function icZap() { return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.6-5.2A8.5 8.5 0 1 1 21 11.5z"/></svg>'; }
  function icPin() { return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M12 2C8.1 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13c0-3.9-3.1-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>'; }
  function icMais() { return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'; }
  function topo() {
    return (CF.modoTeste ? '<div class="teste">Versão de teste · nada aqui vale como pedido real</div>' : '') +
      '<header class="topo"><img class="logo" src="img/logo-coracao.webp" alt="" width="44" height="42"><div class="marca"><p class="assin">Doçuras da <b>Deusa</b></p><p class="slogan">Carinho que vira sabor.</p></div>' +
      '<a class="btn-zap" href="https://wa.me/' + CF.whatsapp + '" target="_blank" rel="noopener" aria-label="Falar no WhatsApp" data-zap="topo">' + icZap() + '</a></header>' +
      '';
  }

  function destacarUltima(t) { var p = String(t).trim().split(' '); if (p.length < 2) return '<b>' + esc(t) + '</b>'; var u = p.pop(); return esc(p.join(' ')) + ' <b>' + esc(u) + '</b>'; }
  /* ---------- destaques (carrossel do topo) ---------- */
  function destaques() {
    var AL = st.AL, h = '<div class="destaques" id="destaques">';
    var bDeusa = '<button type="button" class="dest deusa" data-acao="ir" data-h="#cat/bolos"><span class="dtxt"><span class="eb">Feito à mão</span><span class="dnome">Cada bolo é decorado pela <b>Deusa</b></span><span class="dacao">Ver os bolos ›</span></span><img class="dfoto mae" src="img/enc-deusa.webp" alt="A Deusa decorando um bolo"></button>';
    // almoço
    var ok = AL && AL.ok && AL.aberto, img = fotoAlmoco(AL);
    var eb = AL && AL.ok && AL.dia_txt ? cap(String(AL.dia_txt).split(',')[0]) + ' · almoço' : 'Almoço do dia';
    var nome = AL && AL.ok && AL.proteina ? AL.proteina : 'Prato do dia';
    var acao = !AL ? 'Carregando…' : !AL.ok ? 'Ver no WhatsApp' : ok ? (AL.eh_hoje === false ? 'Reserve para ' + AL.dia_txt : 'Reserve até ' + (AL.limite_hora || '11h')) : (AL.motivo || 'Reservas fechadas hoje');
    var bAlm = '<button type="button" class="dest rosa" data-acao="ir" data-h="#almoco" data-caminho="almoco"><span class="dtxt"><span class="eb">' + esc(eb) + '</span><span class="dnome">' + destacarUltima(nome) + '</span>' +
      (AL && AL.ok && AL.preco_p ? '<span class="dvl">' + brlCurto(Number(AL.preco_p)) + '</span>' : '') + '<span class="dacao">' + esc(acao) + ' ›</span></span>' +
      (img ? '<img class="dfoto suave" src="' + esc(img) + '" alt="">' : '') + '</button>';
    // com o almoço aberto, ele vem primeiro
    h += ok ? bAlm + bDeusa : bDeusa + bAlm;
    if (festasAtivo()) h += '<button type="button" class="dest verde" data-acao="ir" data-h="#cat/festas" data-caminho="natal"><span class="dtxt"><span class="eb">Festas de fim de ano</span><span class="dnome">Sua <b>ceia</b> pronta</span><span class="dsub">Retirada 30 e 31/12</span><span class="dacao">Ver o cardápio ›</span></span><img class="dfoto" src="img/festas-familia.webp" alt=""></button>';
    h += '<button type="button" class="dest azul" data-acao="ir" data-h="#cat/kits" data-caminho="encomenda"><span class="dtxt"><span class="eb">Para sua festa</span><span class="dnome"><b>Kits</b> festa</span><span class="dsub">Bolo, salgados e doces para até 25 pessoas</span><span class="dacao">A partir de ' + brlCurto(EN.kits[0].preco) + ' ›</span></span><img class="dfoto" src="img/enc-lacos.webp" alt=""></button>';
    h += '</div><div class="pontos" aria-hidden="true">' + (festasAtivo() ? '<i class="on"></i><i></i><i></i><i></i>' : '<i class="on"></i><i></i><i></i>') + '</div>';
    return h;
  }

  /* ---------- categorias ---------- */
  var CATS = [
    { id: 'almoco', nome: 'Almoço', img: 'img/almoco-strogonoff.webp', h: '#almoco' },
    { id: 'kits', nome: 'Kits festa', img: 'img/enc-bordas.webp', h: '#cat/kits' },
    { id: 'bolos', nome: 'Bolos', img: 'img/enc-alpino.webp', h: '#cat/bolos' },
    { id: 'salgados', nome: 'Salgados', img: 'img/enc-coxinha.webp', h: '#cat/salgados' },
    { id: 'doces', nome: 'Doces', img: 'img/enc-brigadeiro.webp', h: '#cat/doces' },
    { id: 'empadoes', nome: 'Empadões', img: 'img/festas-empadao_camarao.webp', h: '#cat/empadoes' },
    { id: 'festas', nome: 'Festas 2026', img: 'img/festas-empadao_frango.webp', h: '#cat/festas', sazonal: true }
  ];
  function catsAtivas() {
    if (!festasAtivo()) return CATS.filter(function (c) { return !c.sazonal; });
    var n = byId(CATS, 'festas');
    return [{ id: 'festas', nome: 'Ano Novo', img: n.img, h: n.h, natal: true }].concat(CATS.filter(function (c) { return !c.sazonal; }));
  }
  function categorias() {
    return '<div class="cats">' + catsAtivas().map(function (c) {
      return '<button type="button" class="cat' + (c.natal ? ' natal' : '') + '" data-acao="ir" data-h="' + c.h + '"' + (c.natal ? ' data-caminho="natal"' : '') + '><span class="cimg"><img src="' + c.img + '" alt="" width="64" height="64"></span><span>' + c.nome + '</span></button>';
    }).join('') + '</div>';
  }

  /* ---------- cartões de produto ---------- */
  function cardProd(o) {
    // o: {tipo, id, g, carrinho, img, nome, sub, preco, selo, peq}
    return '<button type="button" class="pc' + (o.peq ? ' peq' : '') + '" data-acao="folha" data-tipo="' + o.tipo + '" data-id="' + o.id + '"' + (o.g ? ' data-g="' + o.g + '"' : '') + (o.carrinho ? ' data-carrinho="' + o.carrinho + '"' : '') + ' aria-label="' + esc(o.nome + ', ' + o.preco) + '">' +
      '<span class="pimg">' + (o.img ? '<img src="' + o.img + '" alt="" loading="lazy" decoding="async">' : '') + (o.selo ? '<span class="pselo">' + esc(o.selo) + '</span>' : '') + '<span class="pmais" aria-hidden="true">' + icMais() + '</span></span>' +
      '<span class="pnome">' + esc(o.nome) + '</span>' + (o.sub ? '<span class="psub">' + esc(o.sub) + '</span>' : '') + '<span class="ppreco">' + o.preco + '</span></button>';
  }
  function cardKit(k) {
    return '<button type="button" class="pc kit" data-acao="folha" data-tipo="kit" data-id="' + k.id + '" aria-label="Montar Kit ' + esc(k.nome) + '">' +
      '<span class="pimg kitbg"><span class="kp"><b>' + k.pessoas + '</b>pessoas</span><img class="kitfoto" src="img/enc-kit-' + k.id + '.webp" alt="" loading="lazy" onerror="this.remove()"><span class="kpes">' + k.pessoas + ' pessoas</span>' + (k.selo ? '<span class="pselo">' + esc(k.selo) + '</span>' : '') + '<span class="pmais" aria-hidden="true">' + icMais() + '</span></span>' +
      '<span class="pnome">Kit ' + esc(k.nome) + '</span><span class="psub">' + kgTxt(k.kg) + ' de bolo, ' + k.sal + ' salgados e ' + k.doc + ' doces</span><span class="ppreco">' + brlCurto(k.preco) + '</span></button>';
  }
  function cBolo(b, peq) { return cardProd({ tipo: 'bolo', id: b.id, img: 'img/enc-' + b.id + '.webp', nome: b.nome, preco: brlCurto(b.kg) + ' <small>o kg</small>', selo: b.selo, peq: peq }); }
  function cUnid(p, g, carrinho, peq) { return cardProd({ tipo: 'unid', id: p.id, g: g, carrinho: carrinho, img: 'img/enc-' + p.id + '.webp', nome: p.nome, preco: brl(p.preco) + ' <small>un.</small>', peq: peq }); }
  function cCombo(p) { return cardProd({ tipo: 'combo', id: p.id, img: 'img/festas-' + p.id + '.webp', nome: 'Combo ' + p.nome, sub: 'Até ' + p.pessoas + ' pessoas', preco: brlCurto(p.preco), selo: p.selo }); }
  function cAvulso(it, carrinho) { return cardProd({ tipo: 'avulso', id: it.id, carrinho: carrinho, img: 'img/festas-' + it.id + '.webp', nome: it.nome, preco: '<small>a partir de</small> ' + brlCurto(it.tam[0][1]) }); }
  // empadões no cardápio normal: mesmo cadastro das festas, mas entram no pedido de encomenda
  function empadoesNormais() { return EN.empadoes.map(avulso).filter(Boolean); }
  function cEmpadao(it) { return cAvulso(it, 'encomenda'); }
  function avulso(id) { for (var i = 0; i < FE.avulsos.length; i++) { var p = byId(FE.avulsos[i].itens, id); if (p) return p; } return null; }

  // cards de modelo: festas abrem o bolo de festa com o modelo escolhido; encomenda abre a escolha do sabor
  function cModeloFesta(m) {
    var min = Math.min.apply(null, saboresFesta().map(function (s) { return s.kg; })) * EN.boloKg.min;
    return cardProd({ tipo: 'bolofesta', id: m.id, carrinho: 'festas', img: 'img/festas-modelo_' + m.id + '.webp', nome: m.nome, sub: m.grupo, preco: '<small>a partir de</small> ' + brlCurto(min) });
  }
  function cModeloEnc(m) {
    return '<button type="button" class="pc" data-acao="folha" data-tipo="modelo" data-id="' + m.id + '" aria-label="' + esc('Modelo ' + m.nome + ', escolher sabor') + '"><span class="pimg"><img src="img/enc-' + m.id + '.webp" alt="" loading="lazy" decoding="async">' + (m.selo ? '<span class="pselo">' + esc(m.selo) + '</span>' : '') + '<span class="pmais" aria-hidden="true">' + icMais() + '</span></span><span class="pnome">' + esc(m.nome) + '</span><span class="psub">Escolher sabor ›</span></button>';
  }
  function ancoras(lista) {
    return '<nav class="ancoras" aria-label="Seções">' + lista.map(function (x, i) { return '<button type="button" class="anc' + (i === 0 ? ' on' : '') + '" data-acao="ancora" data-v="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('') + '</nav>';
  }
  function idSec(t) { return 'sec-' + t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-'); }

  function fileira(titulo, sub, cards, ver, area) {
    return '<section class="fil"' + (area ? ' data-area="' + area + '"' : '') + '><div class="filtop"><div><h2 class="filt">' + titulo + '</h2>' + (sub ? '<p class="leg">' + sub + '</p>' : '') + '</div>' +
      (ver ? '<button type="button" class="ver" data-acao="ir" data-h="' + ver + '">Ver tudo ›</button>' : '') + '</div><div class="trilho">' + cards.join('') + '</div></section>';
  }

  function topoDesktop(h) {
    var n = st.carrinho ? st.carrinho.itens.length : 0;
    var it = [['', 'Início'], ['#almoco', 'Almoço'], ['#cat/kits', 'Encomendas']];
    if (festasAtivo()) it.push(['#cat/festas', 'Festas 2026']);
    it.push(['#retirada', 'Onde retirar']);
    return '<header class="topd"><div class="in"><button type="button" class="marca-d" data-acao="ir" data-h=""><img src="img/logo-coracao.webp" alt="" width="40" height="38"><span><span class="assin">Doçuras da <b>Deusa</b></span><span class="slogan">Carinho que vira sabor.</span></span></button>' +
      '<nav class="menu-d" aria-label="Menu">' + it.map(function (x) {
        var on = x[0] === h || (x[0] === '#cat/kits' && /^#cat\/(kits|bolos|salgados|doces|empadoes)$/.test(h)) || (x[0] === '' && (!h || h === '#'));
        return '<button type="button" data-acao="ir" data-h="' + x[0] + '"' + (on ? ' class="on" aria-current="page"' : '') + '>' + x[1] + '</button>';
      }).join('') + '</nav>' +
      '<a class="zap-d" href="https://wa.me/' + CF.whatsapp + '" target="_blank" rel="noopener" data-zap="topo_desktop">' + icZap() + '<span>WhatsApp</span></a>' +
      '<button type="button" class="ped-d" data-acao="ver-pedido"><span>Pedido</span>' + (n ? '<i>' + n + '</i><b>' + brl(totalCarrinho()) + '</b>' : '') + '</button></div></header>';
  }
  function faixaDeusa() {
    return '<section class="faixa-d"><img class="fd-foto" src="img/enc-deusa.webp" alt="A Deusa decorando um bolo"><div class="in"><div class="fd-txt"><p class="eb">Feito à mão</p><p class="fd-t">Cada bolo é decorado pela <b>Deusa</b>.</p>' +
      '<p class="fd-l">Kits festa, bolos em chantininho, salgados e doces. Retirada na Várzea, perto do Instituto Ricardo Brennand.</p>' +
      '<div class="fd-btns"><button type="button" class="btnp" data-acao="ir" data-h="#cat/kits">Ver encomendas</button>' + (festasAtivo() ? '<button type="button" class="btns" data-acao="ir" data-h="#cat/festas">Festas de fim de ano</button>' : '') + '</div></div>' +
      '</div></section>';
  }

  /* ---------- banner de Natal (fixo: não depende da planilha) ---------- */
  function heroNatal() {
    return '<section class="hero-natal" id="hero-natal" data-area="festas"><div class="hn-in">' +
      '<div class="hn-txt"><img class="hn-oi" src="img/oi-meu-amor-rosa.webp" alt="Oi, meu amor!" width="184" height="35">' +
      '<p class="hn-selo">Ano Novo · pedidos abertos</p>' +
      '<h1 class="hn-t"><span>Sua ceia</span> <span>pronta,</span><br><span>feita pela</span> <span class="hn-v">Deusa<i>.</i></span></h1></div>' +
      '<div class="hn-palco" aria-hidden="true">' +
      '<img class="hn-bico hn-b1" src="img/bico-estrela-verde.webp" alt="" width="52" height="52">' +
      '<div class="hn-emp"><div class="hn-rola"><span class="hn-prato"></span><img class="hn-gira" src="img/natal-empadao.webp" alt="" width="360" height="360" fetchpriority="high"></div></div>' +
      '<img class="hn-bico hn-b2" src="img/bico-roseta-rosa.webp" alt="" width="62" height="62">' +
      '<img class="hn-bico hn-b3" src="img/bico-espiral-verde.webp" alt="" width="44" height="44"></div>' +
      '<div class="hn-acao"><p class="hn-ilus">Imagens ilustrativas</p>' +
      '<button type="button" class="btnp hn-cta" data-acao="ir" data-h="#cat/festas" data-caminho="natal"><span>Pedir para o Ano Novo</span><span aria-hidden="true">›</span></button></div>' +
      '</div></section>';
  }

  /* ---------- box do almoço: o relógio escolhe a versão, só o nome do prato vem da planilha ---------- */
  function agoraRecife() {
    var p = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Recife', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    function g(t) { return Number(p.filter(function (x) { return x.type === t; })[0].value); }
    return { dia: dowIso(hojeISO()), h: g('hour') % 24 + g('minute') / 60 };
  }
  function estadoAlmoco() {
    var a = agoraRecife(), util = a.dia >= 1 && a.dia <= 5;
    if (util && a.h >= 7 && a.h < 11) return 'aberto';
    if (!util || (a.dia === 5 && a.h >= 11)) return 'semana';
    return a.h < 7 ? 'cedo' : 'tarde';
  }
  function boxAlmoco() {
    var est = estadoAlmoco(), AL = st.AL, h = '<section class="alm-box" id="alm-box" data-estado="' + est + '">';
    if (est === 'aberto') {
      var nome = AL && AL.ok && AL.proteina ? AL.proteina : 'Prato do dia';
      var fechou = !!(AL && AL.ok && AL.aberto === false), motivo = fechou ? String(AL.motivo || '') : '';
      h += '<p class="alm-eb on">● Reserva aberta até 11h</p><p class="alm-t">' + esc(nome) + '</p>' +
        '<p class="alm-l">Com 3 acompanhamentos à sua escolha · R$ 15</p>' +
        '<button type="button" class="alm-btn" data-acao="ir" data-h="#almoco" data-caminho="almoco">' + (fechou ? (/esgot/i.test(motivo) ? 'Esgotou hoje' : 'Ver o almoço de hoje') : 'Reservar meu prato') + '</button>';
    } else {
      var T = { cedo: ['A lista de reserva ainda não abriu', 'Abre hoje às 7h'], tarde: ['A reserva de hoje já fechou', 'Abre amanhã às 7h'], semana: ['A lista de reserva ainda não abriu', 'Abre segunda às 7h'] }[est];
      var hoje = agoraRecife().dia;
      h += '<p class="alm-eb">Almoço do dia · R$ 15</p><p class="alm-t">' + T[0] + '</p>' +
        '<div class="alm-dias">' + ['S', 'T', 'Q', 'Q', 'S'].map(function (l, i) { return '<i' + (hoje === i + 1 ? ' class="hoje"' : '') + '>' + l + '</i>'; }).join('') +
        '<span>das 7h às 11h<br><b>' + T[1] + '</b></span></div>' +
        '<a class="alm-zap" href="https://wa.me/' + CF.whatsapp + '?text=' + encodeURIComponent('Oi! Quero receber o cardápio do almoço do dia por aqui.') + '" target="_blank" rel="noopener" data-zap="lista_almoco">' + icZap() + 'Receber o cardápio do dia no WhatsApp</a>';
    }
    return h + '</section>';
  }
  function atualizarBoxAlmoco() { var b = document.getElementById('alm-box'); if (b) b.outerHTML = boxAlmoco(); }

  /* ---------- movimento do banner: rolagem e botão flutuante ---------- */
  var heroObs = null, heroRaf = 0;
  function iniciarHero() {
    var hero = document.getElementById('hero-natal'), cta = hero && hero.querySelector('.hn-cta'), fl = document.getElementById('flut-natal');
    if (heroObs) { heroObs.disconnect(); heroObs = null; }
    if (!hero) return;
    moverHero();
    if (fl && cta && 'IntersectionObserver' in window) {
      heroObs = new IntersectionObserver(function (es) { var e = es[0]; fl.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top < 0); });
      heroObs.observe(cta);
    }
  }
  function moverHero() {
    var hero = document.getElementById('hero-natal'); if (!hero) return;
    var p = Math.max(0, Math.min(1, window.scrollY / 420)), e = 1 - Math.pow(1 - p, 2);
    hero.style.setProperty('--p', e.toFixed(3));
  }
  window.addEventListener('scroll', function () { if (heroRaf) return; heroRaf = requestAnimationFrame(function () { heroRaf = 0; moverHero(); }); }, { passive: true });

  /* ---------- entrada animada: uma vez por visita, depois da abertura ---------- */
  var entradaFeita = false;
  function tocarEntrada() {
    if (entradaFeita) return; entradaFeita = true;
    document.body.classList.add('entrada');
    setTimeout(function () { document.body.classList.remove('entrada'); }, 2600);
  }
  // abertura do primeiro acesso do dia: quem decide se aparece é o script no topo do index.html
  function abertura() {
    var ab = document.getElementById('abertura');
    if (!ab || !document.documentElement.classList.contains('com-abertura')) return Promise.resolve();
    function img(src) { return new Promise(function (ok) { var i = new Image(); i.onload = i.onerror = ok; i.src = src; }); }
    function espera(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
    var pronto = Promise.all([document.fonts ? document.fonts.ready : null, img('img/natal-empadao.webp'), img('img/deusa-beijo.webp')]);
    return Promise.all([espera(1900), Promise.race([pronto, espera(2800)])]).then(function () {
      ab.classList.add('sai');
      setTimeout(function () { document.documentElement.classList.remove('com-abertura'); if (ab.parentNode) ab.parentNode.removeChild(ab); }, 700);
      return espera(250);
    });
  }

  function telaLoja() {
    var h = topo();
    h += (festasAtivo() ? heroNatal() : faixaDeusa()) + categorias() + boxAlmoco();
    var u = ultimoPedido();
    if (u && Date.now() - u.em < 7 * 864e5) h += '<div class="ultimo"><div style="flex:1;min-width:0"><p class="eb">Seu último pedido</p><p style="font-weight:800;margin-top:2px">' + esc(u.resumo) + '</p></div><button type="button" class="btns" data-acao="ir" data-h="#confirmado">Ver</button></div>';

    var mais = [cardKit(byId(EN.kits, 'classico')), cBolo(byId(EN.bolos, 'alpino')), cUnid(byId(EN.salgados, 'coxinha'), 'sal', 'encomenda'), cUnid(byId(EN.doces, 'brigadeiro'), 'doc', 'encomenda'), cBolo(byId(EN.bolos, 'red_velvet'))];
    if (festasAtivo()) mais.splice(1, 0, cCombo(byId(FE.combos, 'familia')));
    h += fileira('Mais pedidos', '', mais, '', 'encomenda');

    if (festasAtivo()) {
      h += '<section class="faixa-festas" data-area="festas">' + fileira('Festas de fim de ano', 'Retirada 30 e 31/12, com hora marcada', FE.combos.map(cCombo).concat(['empadao_frango', 'empadao_camarao', 'salpicao', 'pave_pistache'].map(function (id) { return cAvulso(avulso(id)); })), '#cat/festas') + '</section>';
    }
    h += fileira('Kits festa', 'Você escolhe sabores e decoração', EN.kits.map(cardKit), '#cat/kits');
    h += fileira('Bolos', 'Em chantininho, de ' + kgTxt(EN.boloKg.min) + ' a ' + kgTxt(EN.boloKg.max), EN.bolos.map(function (b) { return cBolo(b); }), '#cat/bolos');
    h += fileira('Salgados', 'Mínimo de ' + EN.minPorSabor + ' por sabor', EN.salgados.map(function (p) { return cUnid(p, 'sal', 'encomenda', true); }), '#cat/salgados');
    h += fileira('Doces', 'Mínimo de ' + EN.minPorSabor + ' por sabor', EN.doces.map(function (p) { return cUnid(p, 'doc', 'encomenda', true); }), '#cat/doces');
    h += fileira('Empadões', 'Camarão, frango e bacalhau, em 1,2 kg ou 2 kg', empadoesNormais().map(cEmpadao), '#cat/empadoes', 'encomenda');

    return h + rodape();
  }

  /* ---------- telas de categoria ---------- */
  function telaCategoria(id) {
    var c = byId(CATS, id) || CATS[1], h = '<div class="cat-top"><button type="button" class="voltar-c" data-acao="voltar" aria-label="Voltar">‹</button><h1 class="tt" style="margin:0"><b>' + esc(c.nome) + '</b><span class="pt">.</span></h1></div>';
    h += '<nav class="chips-cat" aria-label="Categorias">' + catsAtivas().map(function (x) { return '<button type="button" class="chip-c" data-acao="ir" data-h="' + x.h + '" aria-current="' + (x.id === id) + '">' + x.nome + '</button>'; }).join('') + '</nav><div class="cat-lay"><aside class="side-d" aria-label="Categorias">' + catsAtivas().map(function (x) { return '<button type="button" data-acao="ir" data-h="' + x.h + '"' + (x.id === id ? ' class="on" aria-current="page"' : '') + '><img src="' + x.img + '" alt="">' + x.nome + '</button>'; }).join('') + '</aside><div class="tela">';
    if (id === 'kits') {
      h += '<p class="lead">Bolo, salgados e doces. Você escolhe sabores e decoração. Peça com ' + EN.diasUteisMinimos + ' dias úteis.</p><div class="grade">' + EN.kits.map(cardKit).join('') + '</div>';
    } else if (id === 'bolos') {
      h += '<p class="lead">Em chantininho, de ' + kgTxt(EN.boloKg.min) + ' a ' + kgTxt(EN.boloKg.max) + '. Troca de cor dentro da paleta sem custo.</p>';
      if (festasAtivo()) h += '<button type="button" class="atalho-festa" data-acao="ir" data-h="#cat/festas"><img src="img/festas-modelo_lacos.webp" alt="" width="64" height="64" loading="lazy"><span style="flex:1"><b>Modelos de festa para a virada</b><span class="af-leg">' + FE.modelos.length + ' decorações especiais de fim de ano</span></span><span class="af-ir">Ver em Festas 2026 ›</span></button>';
      h += ancoras([['sec-sabores', 'Sabores'], ['sec-modelos', 'Modelos de decoração']]);
      h += '<h2 class="sub-sec" id="sec-sabores">Sabores</h2><div class="grade">' + EN.bolos.map(function (b) { return cBolo(b); }).join('') + '</div>';
      h += '<h2 class="sub-sec" id="sec-modelos">Modelos de decoração</h2><p class="leg">Escolha o visual e depois o sabor. Também dá para mandar uma foto de referência.</p><div class="grade">' + EN.modelos.map(cModeloEnc).join('') + '</div>';
    } else if (id === 'salgados' || id === 'doces') {
      var l = id === 'salgados' ? EN.salgados : EN.doces;
      h += '<p class="lead">Mínimo de ' + EN.minPorSabor + ' unidades por sabor, de ' + EN.passo + ' em ' + EN.passo + '.</p><div class="grade g3">' + l.map(function (p) { return cUnid(p, id === 'salgados' ? 'sal' : 'doc', 'encomenda', true); }).join('') + '</div>';
    } else if (id === 'empadoes') {
      h += '<p class="lead">Massa que desmancha na boca, com recheio cremoso. Escolha o sabor e o tamanho.</p><div class="grade">' + empadoesNormais().map(cEmpadao).join('') + '</div>';
    } else if (id === 'festas') {
      var sab = saboresFesta();
      h += '<p class="lead">Ceia para a virada do ano. Retirada 30 e 31/12, com hora marcada.</p>';
      h += ancoras([['sec-bolos', 'Bolos'], ['sec-combos', 'Combos']].concat(FE.avulsos.map(function (g) { return [idSec(g.secao), g.secao]; })).concat([['sec-salgados', 'Salgados'], ['sec-doces', 'Doces']]));
      h += '<h2 class="sub-sec" id="sec-bolos">Bolos de festa</h2><p class="leg">Escolha o modelo, depois o sabor e o tamanho.</p><div class="grade g-mod">' + FE.modelos.map(cModeloFesta).join('') + '</div>';
      h += '<button type="button" class="linha-sab" data-acao="folha" data-tipo="bolofesta" data-id="festa"><b>' + sab.length + ' sabores</b><span>' + sab.slice(0, 3).map(function (s) { return esc(s.nome); }).join(', ') + ' e mais</span><u>ver todos</u></button>';
      h += '<h2 class="sub-sec" id="sec-combos">Combos</h2><div class="grade">' + FE.combos.map(cCombo).join('') + '</div>';
      FE.avulsos.forEach(function (g) { h += '<h2 class="sub-sec" id="' + idSec(g.secao) + '">' + esc(g.secao) + '</h2><div class="grade">' + g.itens.map(cAvulso).join('') + '</div>'; });
      h += '<h2 class="sub-sec" id="sec-salgados">Salgados</h2><div class="grade g3">' + EN.salgados.map(function (p) { return cUnid(p, 'sal', 'festas', true); }).join('') + '</div>';
      h += '<h2 class="sub-sec" id="sec-doces">Doces</h2><div class="grade g3">' + EN.doces.map(function (p) { return cUnid(p, 'doc', 'festas', true); }).join('') + '</div>';
    }
    return h + '</div></div>';
  }

  function telaRetirada() {
    return '<div class="cat-top"><button type="button" class="voltar-c" data-acao="voltar" aria-label="Voltar">‹</button><h1 class="tt" style="margin:0"><b>Onde</b> retirar<span class="pt">.</span></h1></div><div class="tela">' +
      '<p class="lead">Kits, bolos, salgados, doces e pedidos de festas são retirados em ' + esc(CF.endereco) + ', perto do Instituto Ricardo Brennand.</p>' +
      '<a class="mapa-link" href="img/mapa-docuras.png" target="_blank" rel="noopener" aria-label="Abrir o mapa em tamanho grande">' + mapaSVG() + '</a><p class="leg" style="margin-top:6px">Toque no mapa para ampliar.</p>' +
      '<a class="btns" style="margin-top:12px" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(CF.endereco) + '" target="_blank" rel="noopener" data-mapa="1">Abrir no Google Maps</a>' +
      '<div class="horas"><p><b>Encomendas</b></p><p>Segunda a sexta, das 8h às 18h</p><p>Sábado, das 8h às 16h</p><p>Domingo, das 8h às 12h</p></div>' +
      '<p class="leg" style="margin-top:10px">Não fazemos entrega. Se preferir, embalamos com cuidado e colocamos no carro de aplicativo pedido e pago por você.</p></div>';
  }

  function navInferior(atual) {
    var n = st.carrinho ? st.carrinho.itens.length : 0;
    var it = [['', 'Início', '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
      ['#almoco', 'Almoço', '<path d="M4 13h16a8 8 0 0 1-16 0zM12 5v3M8 6v2M16 6v2"/>'],
      ['#cat/kits', 'Encomendas', '<path d="M4 10h16v10H4zM2 7h20v3H2zM12 7v13M12 7c-2-4-6-4-6-1 0 2 4 1 6 1 2 0 6 1 6-1 0-3-4-3-6 1"/>']];
    if (festasAtivo()) it.push(['#cat/festas', 'Festas', '<path d="M12 3l3 6 6 .5-4.5 4 1.5 6.5-6-3.5-6 3.5 1.5-6.5L3 9.5 9 9z"/>']);
    it.push(['#pedido', 'Pedido', '<path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>']);
    var h = '';
    if (!n && (!atual || atual === '#') && festasAtivo()) h += '<button type="button" class="flut flut-natal" id="flut-natal" data-acao="ir" data-h="#cat/festas" data-caminho="natal"><b>Pedir para o Ano Novo</b><span aria-hidden="true">›</span></button>';
    if (n && atual !== '#pedido') h += '<button type="button" class="flut" data-acao="ver-pedido"><span>' + n + (n > 1 ? ' itens' : ' item') + ' · ' + (st.carrinho.tipo === 'festas' ? 'festas' : 'encomenda') + '</span><b>Ver pedido · ' + brl(totalCarrinho()) + '</b></button>';
    return h + '<nav class="nav-inf" aria-label="Navegação"><div class="in">' + it.map(function (x) {
      var on = x[0] === atual || (x[0] === '#cat/kits' && /^#cat\/(kits|bolos|salgados|doces|empadoes)$/.test(atual));
      return '<button type="button" class="ni' + (on ? ' on' : '') + '" data-acao="' + (x[0] === '#pedido' ? 'ver-pedido' : 'ir') + '" data-h="' + x[0] + '"' + (on ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + x[2] + '</svg><span>' + x[1] + '</span>' + (x[0] === '#pedido' && n ? '<i class="badge">' + n + '</i>' : '') + '</button>';
    }).join('') + '</div></nav>';
  }

  function mapaSVG() {
    return "<svg class=\"mapa\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1052 703\" role=\"img\" aria-label=\"Mapa ilustrativo da Várzea, Recife: Doçuras da Deusa na Rua Barão de Mamoré, 327, perto da Av. Prof. Luiz Freire. Instituto Ricardo Brennand a oeste, IFPE a sudeste e UFPE ao norte e a leste.\" font-family=\"Raleway, Arial, sans-serif\"><defs><filter id=\"sombra\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"160%\"><feDropShadow dx=\"0\" dy=\"4\" stdDeviation=\"6\" flood-color=\"#3A2220\" flood-opacity=\".14\"/></filter><clipPath id=\"cantos\"><rect width=\"1052\" height=\"703\" rx=\"36\"/></clipPath></defs><g clip-path=\"url(#cantos)\"><!-- fundo --><rect width=\"1052\" height=\"703\" fill=\"#FFF7FA\"/><!-- mata e área verde a oeste (Brennand e Vila Militar) --><path d=\"M0 40 C60 60 120 120 150 210 C175 290 185 360 230 420 C280 490 300 560 330 703 L0 703 Z\" fill=\"#E3F1E7\"/><path d=\"M330 703 C360 640 420 600 520 590 C600 585 640 640 660 703 Z\" fill=\"#E3F1E7\"/><path d=\"M40 40 C110 60 180 120 215 210 L205 330 C180 300 150 240 120 170 C95 110 65 70 40 40 Z\" fill=\"#F6EEDF\"/><!-- campus da UFPE --><path d=\"M430 0 L1000 0 C985 120 985 260 990 420 L840 515 C760 490 690 468 600 440 C520 418 450 398 410 386 L440 250 L470 120 Z\" fill=\"#E4F4FA\"/><rect x=\"928\" y=\"288\" width=\"40\" height=\"40\" rx=\"6\" fill=\"#CFEBD7\"/><rect x=\"928\" y=\"346\" width=\"40\" height=\"40\" rx=\"6\" fill=\"#CFEBD7\"/><rect x=\"826\" y=\"352\" width=\"12\" height=\"26\" rx=\"3\" fill=\"#B9E3F2\"/><rect x=\"812\" y=\"520\" width=\"24\" height=\"32\" rx=\"4\" fill=\"#B9E3F2\"/><!-- riachos do campus --><path d=\"M440 160 C480 140 520 130 580 126\" fill=\"none\" stroke=\"#9FD8EC\" stroke-width=\"5\" stroke-linecap=\"round\"/><path d=\"M592 140 C650 160 700 185 760 192 C785 192 782 150 778 0\" fill=\"none\" stroke=\"#9FD8EC\" stroke-width=\"5\" stroke-linecap=\"round\"/><!-- IFPE --><path d=\"M610 470 L700 500 L700 610 L610 640 Z\" fill=\"#EEE6F5\"/><!-- ruas do bairro (malha) --><g fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"9\" stroke-linecap=\"round\"><path d=\"M240 215 L420 240\"/><path d=\"M245 250 L425 270\"/><path d=\"M250 285 L430 300\"/><path d=\"M262 200 L280 340\"/><path d=\"M300 205 L315 350\"/><path d=\"M338 210 L350 360\"/><path d=\"M375 215 L385 370\"/><path d=\"M285 420 L360 380\"/><path d=\"M290 455 L400 420\"/><path d=\"M300 490 L430 470\"/><path d=\"M330 520 L480 520\"/><path d=\"M300 395 L290 700\"/><path d=\"M360 440 L370 580\"/><path d=\"M430 470 L445 560\"/><path d=\"M500 440 L520 520\"/><path d=\"M560 455 L580 540\"/><path d=\"M590 500 L660 520\"/><path d=\"M840 420 L980 420\"/><path d=\"M850 470 L970 470\"/><path d=\"M900 520 L950 650\"/><path d=\"M600 200 L760 230\"/><path d=\"M640 260 L640 420\"/><path d=\"M700 330 L900 330\"/><path d=\"M250 70 L420 140\"/><path d=\"M270 120 L290 175\"/><path d=\"M330 120 L350 175\"/></g><g fill=\"none\" stroke=\"#F0D3DE\" stroke-width=\"2\"><path d=\"M240 215 L420 240\"/><path d=\"M245 250 L425 270\"/><path d=\"M250 285 L430 300\"/><path d=\"M262 200 L280 340\"/><path d=\"M300 205 L315 350\"/><path d=\"M338 210 L350 360\"/><path d=\"M375 215 L385 370\"/><path d=\"M285 420 L360 380\"/><path d=\"M290 455 L400 420\"/><path d=\"M300 490 L430 470\"/><path d=\"M330 520 L480 520\"/><path d=\"M300 395 L290 700\"/><path d=\"M360 440 L370 580\"/><path d=\"M430 470 L445 560\"/><path d=\"M500 440 L520 520\"/><path d=\"M560 455 L580 540\"/><path d=\"M590 500 L660 520\"/><path d=\"M840 420 L980 420\"/><path d=\"M850 470 L970 470\"/><path d=\"M900 520 L950 650\"/><path d=\"M600 200 L760 230\"/><path d=\"M640 260 L640 420\"/><path d=\"M700 330 L900 330\"/><path d=\"M250 70 L420 140\"/><path d=\"M270 120 L290 175\"/><path d=\"M330 120 L350 175\"/></g><!-- vias principais --><g fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><!-- estrada diagonal a oeste --><path d=\"M200 328 L95 703\" stroke=\"#FFFFFF\" stroke-width=\"10\"/><path d=\"M200 328 L95 703\" stroke=\"#EBD2DB\" stroke-width=\"2\"/><!-- R. Mário Campelo --><path d=\"M205 0 C212 120 222 230 232 325 C245 420 270 520 300 703\" stroke=\"#FFFFFF\" stroke-width=\"16\"/><path d=\"M205 0 C212 120 222 230 232 325 C245 420 270 520 300 703\" stroke=\"#EBC3D2\" stroke-width=\"3\"/><!-- R. Acadêmico Hélio Ramos --><path d=\"M492 95 C470 190 440 290 405 380\" stroke=\"#FFFFFF\" stroke-width=\"14\"/><path d=\"M492 95 C470 190 440 290 405 380\" stroke=\"#EBC3D2\" stroke-width=\"3\"/><!-- R. João Francisco Lisboa (topo) --><path d=\"M230 60 L430 150\" stroke=\"#FFFFFF\" stroke-width=\"12\"/><!-- avenida do campus (Av. dos Reitores) --><path d=\"M590 80 C700 95 820 110 990 125\" stroke=\"#FFFFFF\" stroke-width=\"16\"/><path d=\"M590 80 C700 95 820 110 990 125\" stroke=\"#CDE6D3\" stroke-width=\"5\"/><!-- Av. Jorn. Aníbal Fernandes --><path d=\"M875 140 C840 200 800 260 760 320\" stroke=\"#FFFFFF\" stroke-width=\"12\"/><!-- Av. Prof. Luiz Freire --><path d=\"M198 328 C300 350 420 385 560 425 C700 465 850 515 1052 580\" stroke=\"#FFFFFF\" stroke-width=\"26\"/><path d=\"M198 328 C300 350 420 385 560 425 C700 465 850 515 1052 580\" stroke=\"#E7B6C8\" stroke-width=\"6\"/><!-- BR-101 --><path d=\"M1032 0 C1000 120 988 230 992 330 C996 450 1010 560 1040 703\" stroke=\"#C7D3DC\" stroke-width=\"30\"/><path d=\"M1032 0 C1000 120 988 230 992 330 C996 450 1010 560 1040 703\" stroke=\"#E9EEF2\" stroke-width=\"4\" stroke-dasharray=\"14 12\"/></g><!-- rotatória --><circle cx=\"198\" cy=\"328\" r=\"22\" fill=\"#FFF7FA\" stroke=\"#FFFFFF\" stroke-width=\"12\"/><circle cx=\"198\" cy=\"328\" r=\"22\" fill=\"none\" stroke=\"#EBC3D2\" stroke-width=\"3\"/><!-- nomes das ruas --><g font-weight=\"700\" fill=\"#A07F89\"><text x=\"585\" y=\"426\" font-size=\"17\" transform=\"rotate(16 585 426)\">Av. Prof. Luiz Freire</text><text x=\"860\" y=\"545\" font-size=\"17\" transform=\"rotate(18 860 545)\">Av. Prof. Luiz Freire</text><text x=\"186\" y=\"40\" font-size=\"15\" transform=\"rotate(86 186 40)\">R. Mário Campelo</text><text x=\"438\" y=\"330\" font-size=\"14\" transform=\"rotate(-70 438 330)\">R. Acad. Hélio Ramos</text><text x=\"252\" y=\"58\" font-size=\"13\" transform=\"rotate(24 252 58)\">R. João Francisco Lisboa</text><text x=\"748\" y=\"326\" font-size=\"13\" transform=\"rotate(-56 748 326)\">Av. Aníbal Fernandes</text></g><g transform=\"translate(958 302)\"><rect x=\"-22\" y=\"-14\" width=\"44\" height=\"28\" rx=\"8\" fill=\"#7E8E99\"/><text y=\"6\" text-anchor=\"middle\" font-size=\"15\" font-weight=\"800\" fill=\"#FFFFFF\">101</text></g><!-- áreas --><text x=\"690\" y=\"70\" font-size=\"15\" font-weight=\"800\" letter-spacing=\"3\" fill=\"#6E9FB5\">CIDADE UNIVERSITÁRIA</text><text x=\"300\" y=\"640\" font-size=\"20\" font-weight=\"800\" letter-spacing=\"6\" fill=\"#D2B3BE\">VÁRZEA</text><!-- UFPE: CAC, CIn e Reitoria --><g font-weight=\"800\" fill=\"#2C6E8F\"><g transform=\"translate(560 32)\"><circle r=\"16\" fill=\"#FFFFFF\" stroke=\"#BFE3F2\" stroke-width=\"3\"/><path d=\"M-8 -1 L0 -6 L8 -1 L0 4 Z M-5 1 V5 C-2 7 2 7 5 5 V1\" fill=\"#2C6E8F\"/></g><text x=\"586\" y=\"30\" font-size=\"14\">CAC · UFPE</text><text x=\"586\" y=\"46\" font-size=\"11\" font-weight=\"700\" fill=\"#5C93AC\">Centro de Artes e Comunicação</text><g transform=\"translate(700 300)\"><circle r=\"16\" fill=\"#FFFFFF\" stroke=\"#BFE3F2\" stroke-width=\"3\"/><path d=\"M-8 -1 L0 -6 L8 -1 L0 4 Z M-5 1 V5 C-2 7 2 7 5 5 V1\" fill=\"#2C6E8F\"/></g><text x=\"610\" y=\"270\" font-size=\"14\">CIn · UFPE</text><text x=\"610\" y=\"286\" font-size=\"11\" font-weight=\"700\" fill=\"#5C93AC\">Centro de Informática</text></g><g filter=\"url(#sombra)\"><rect x=\"826\" y=\"150\" width=\"138\" height=\"62\" rx=\"18\" fill=\"#FFFFFF\"/></g><g transform=\"translate(856 181)\"><circle r=\"18\" fill=\"#2C6E8F\"/><path d=\"M-9 6 H9 M-7 6 V-3 M-2.5 6 V-3 M2.5 6 V-3 M7 6 V-3 M-10 -4 L0 -11 L10 -4 Z\" stroke=\"#FFFFFF\" stroke-width=\"2.2\" fill=\"none\" stroke-linejoin=\"round\"/></g><text x=\"882\" y=\"177\" font-size=\"15\" font-weight=\"800\" fill=\"#2C6E8F\">Reitoria</text><text x=\"882\" y=\"195\" font-size=\"12\" font-weight=\"700\" fill=\"#5C93AC\">UFPE</text><!-- IFPE --><g filter=\"url(#sombra)\"><rect x=\"612\" y=\"540\" width=\"146\" height=\"56\" rx=\"18\" fill=\"#FFFFFF\"/></g><g transform=\"translate(640 568)\"><circle r=\"16\" fill=\"#6B4E8A\"/><path d=\"M-8 -1 L0 -6 L8 -1 L0 4 Z M-5 1 V5 C-2 7 2 7 5 5 V1\" fill=\"#FFFFFF\"/></g><text x=\"664\" y=\"564\" font-size=\"15\" font-weight=\"800\" fill=\"#6B4E8A\">IFPE</text><text x=\"664\" y=\"582\" font-size=\"11\" font-weight=\"700\" fill=\"#8C73A8\">Campus Recife</text><!-- Instituto Ricardo Brennand --><g filter=\"url(#sombra)\"><rect x=\"36\" y=\"498\" width=\"196\" height=\"64\" rx=\"18\" fill=\"#FFFFFF\"/></g><g transform=\"translate(66 530)\"><circle r=\"18\" fill=\"#1F7A44\"/><path d=\"M-9 8 H9 M-7 8 V-2 M7 8 V-2 M-7 -2 H7 M-4 -2 V-8 H4 V-2 M-1 -8 V-12 H3\" stroke=\"#FFFFFF\" stroke-width=\"2.2\" fill=\"none\" stroke-linejoin=\"round\"/></g><text x=\"92\" y=\"525\" font-size=\"14\" font-weight=\"800\" fill=\"#1F7A44\">Instituto Ricardo</text><text x=\"92\" y=\"543\" font-size=\"14\" font-weight=\"800\" fill=\"#1F7A44\">Brennand</text><text x=\"196\" y=\"600\" font-size=\"11\" font-weight=\"700\" fill=\"#5E9C74\" text-anchor=\"middle\">Vila Militar</text><!-- Doçuras da Deusa --><circle cx=\"303\" cy=\"405\" r=\"34\" fill=\"#D92B68\" opacity=\".14\"/><g transform=\"translate(281 342)\"><path d=\"M22 0C9.8 0 0 9.6 0 21.6 0 37.8 22 60 22 60s22-22.2 22-38.4C44 9.6 34.2 0 22 0z\" fill=\"#D92B68\"/><circle cx=\"22\" cy=\"21.4\" r=\"8.5\" fill=\"#FFFFFF\"/></g><g filter=\"url(#sombra)\"><rect x=\"330\" y=\"426\" width=\"232\" height=\"66\" rx=\"20\" fill=\"#FFFFFF\"/></g><text x=\"350\" y=\"455\" font-size=\"18\" font-weight=\"400\" fill=\"#3A2220\">Doçuras da <tspan font-weight=\"800\">Deusa</tspan></text><text x=\"350\" y=\"477\" font-size=\"13\" font-weight=\"700\" fill=\"#7A5E58\">R. Barão de Mamoré, 327</text><!-- norte --><g transform=\"translate(60 640)\"><circle r=\"24\" fill=\"#FFFFFF\" stroke=\"#F0D3DE\" stroke-width=\"2\"/><path d=\"M0 -15 L6 4 L0 0 L-6 4 Z\" fill=\"#D92B68\"/><text y=\"17\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" fill=\"#3A2220\">N</text></g><text x=\"1028\" y=\"688\" text-anchor=\"end\" font-size=\"11\" font-weight=\"700\" fill=\"#A07F89\">Mapa ilustrativo, fora de escala</text></g></svg>";
  }
  function rodape() {
    var h = '<button type="button" class="ret-card" data-acao="ir" data-h="#retirada"><span class="rc-mapa">' + mapaSVG() + '</span><span class="rc-txt"><span class="eb">Retirada de encomendas e festas</span><b>' + esc(CF.endereco) + '</b><span class="leg">Perto do Instituto Ricardo Brennand · ver horários ›</span></span></button>' +
      '<footer><p class="assin" style="color:var(--choc)">Doçuras da <b>Deusa</b></p><p>Carinho que vira sabor.</p>' +
      '<p>Retirada de encomendas e festas: ' + esc(CF.endereco) + '</p>' +
      '<p><a href="https://wa.me/' + CF.whatsapp + '" target="_blank" rel="noopener" data-zap="rodape">WhatsApp ' + CF.whatsappTexto + '</a> · <a href="https://instagram.com/' + CF.instagram + '" target="_blank" rel="noopener">@' + CF.instagram + '</a></p>' +
      '<p><a href="privacidade.html">Privacidade e seus dados</a></p><p style="margin-top:10px;font-size:12px">Imagens ilustrativas.</p>';
    if (CF.modoTeste) {
      var b = location.pathname;
      h += '<p style="margin-top:14px;font-weight:800;color:var(--choc)">Simular (só no teste)</p><p><a href="' + b + '?demo=1">almoço aberto</a> · <a href="' + b + '?demo=fechado">almoço fechado</a> · <a href="' + b + '">dados reais da planilha</a></p>';
    }
    return h + '</footer>';
  }

  /* ---------- almoço ---------- */
  function extrasEscolhidos() { var AL = st.AL; return (AL && AL.extras || []).filter(function (x) { return st.alm.extras[x.nome] > 0; }).map(function (x) { return { nome: x.nome, qtd: st.alm.extras[x.nome], preco: Number(x.preco) }; }); }
  function precoPrato() { return Number(st.AL.preco_p || st.AL.preco_m || 0); }
  function totalAlmoco() { return precoPrato() + extrasEscolhidos().reduce(function (s, x) { return s + x.qtd * x.preco; }, 0); }
  function ehBebida(n) { return /coca|antarctica|guaran|refri|suco|[aá]gua|lata|garrafa|fanta|sprite|pepsi/i.test(n); }

  function telaAlmoco() {
    var AL = st.AL, A = st.alm, h = '<div class="tela"><div class="volta"><button type="button" data-acao="voltar">‹ Loja</button>';
    if (!AL) return h + '</div><p class="lead" style="margin-top:20px">Buscando o cardápio de hoje…</p></div>';
    if (st.almFeito) return telaAlmocoFeito();
    if (!AL.ok || !AL.aberto) {
      h += '<p class="status off">Fechado</p></div><h1 class="tt" style="margin-top:16px"><b>Almoço</b> do dia<span class="pt">.</span></h1>';
      h += '<div class="aviso">' + esc(AL.ok ? (AL.motivo || 'As reservas de hoje estão fechadas.') : 'Não conseguimos abrir as reservas agora.') + ' Fale com a gente no WhatsApp que a Deusa responde.</div>';
      return h + '<a class="btnp verde" style="margin-top:16px" href="https://wa.me/' + CF.whatsapp + '?text=' + encodeURIComponent('Oi! Quero saber do almoço de hoje.') + '" target="_blank" rel="noopener" data-zap="almoco_fechado">Chamar no WhatsApp</a></div>';
    }
    var img = fotoAlmoco(AL), max = AL.max_acomp || 3;
    h += '<p class="status on">● Aberto até ' + esc(AL.limite_hora || '11h') + '</p></div>';
    h += '<div class="cab-prato">' + (img ? '<img class="mini" src="' + esc(img) + '" alt="" width="76" height="76">' : '') +
      '<div style="flex:1;min-width:0"><p class="eb">Almoço de ' + esc(AL.dia_txt || 'hoje') + '</p><h1 class="tt"><b>Monte</b> seu prato<span class="pt">.</span></h1></div></div>';
    h += '<p class="lead">Reserve até ' + esc(AL.limite_hora || '11h') + (AL.retirada ? '. Retirada ' + esc(AL.retirada) : '') + '.</p>';
    h += '<p class="num" style="margin-top:12px">' + brlCurto(precoPrato()) + ' <span class="un">tamanho único</span></p>';

    h += '<h2 class="bloco">Proteína do dia</h2><div class="op fixo"><span class="ck on" aria-hidden="true"></span><span>' + esc(AL.proteina || '') + '</span></div>';
    if (AL.acompanhamentos.length) {
      h += '<h2 class="bloco">Acompanhamentos <span>' + A.acomp.length + ' de ' + max + '</span></h2><div role="group" aria-label="Acompanhamentos, até ' + max + '">';
      AL.acompanhamentos.forEach(function (n) {
        var on = A.acomp.indexOf(n) >= 0, bloq = !on && A.acomp.length >= max;
        h += '<button type="button" class="op" data-acao="acomp" data-v="' + esc(n) + '" aria-pressed="' + on + '"' + (bloq ? ' aria-disabled="true"' : '') + '><span class="ck" aria-hidden="true"></span><span>' + esc(n) + '</span></button>';
      });
      h += '</div>' + erro('acomp');
    }
    if (AL.extras.length) {
      var beb = AL.extras.filter(function (x) { return ehBebida(x.nome); }), sob = AL.extras.filter(function (x) { return !ehBebida(x.nome); });
      [['Bebidas', beb], ['Sobremesas', sob]].forEach(function (g) {
        if (!g[1].length) return;
        h += '<h2 class="bloco">' + g[0] + ' <span>opcional</span></h2>';
        g[1].forEach(function (x) {
          var q = A.extras[x.nome] || 0;
          h += '<div class="item"><div style="flex:1"><p style="font-weight:700">' + esc(x.nome) + '</p><p class="leg">' + brl(Number(x.preco)) + '</p></div>' + passo('extra', x.nome, q, 0, 10, x.nome) + '</div>';
        });
      });
    }
    if (AL.formas.length > 1) {
      h += '<h2 class="bloco">Como quer pagar</h2><div role="radiogroup" aria-label="Forma de pagamento">';
      var legs = AL.mp_online ? { pix: 'A reserva confirma sozinha assim que o Pix cair', cartao: 'Pague numa página segura do Mercado Pago e volte para cá', loja: 'Pague antes das ' + (AL.limite_hora || '11h') + ' para confirmar' }
        : { pix: 'A Deusa confere o Pix e separa o seu prato', cartao: 'A reserva vale depois do pagamento', loja: 'Pague antes das ' + (AL.limite_hora || '11h') + ' para confirmar' };
      AL.formas.forEach(function (f) {
        h += '<button type="button" class="op" role="radio" data-acao="alm-forma" data-v="' + esc(f.id) + '" aria-checked="' + (A.forma === f.id) + '"><span class="ck" aria-hidden="true"></span><span style="flex:1">' + esc(f.nome) + '<span class="leg">' + esc(legs[f.id] || '') + '</span></span></button>';
      });
      h += '</div>';
    }
    h += dadosCliente();
    h += '<label class="aceite"><input type="checkbox" data-campo="alm.lista"' + (A.lista ? ' checked' : '') + '><span>Quero receber o cardápio do almoço pelo WhatsApp.</span></label>';
    h += '<label class="aceite"><input type="checkbox" data-campo="alm.aceite"' + (A.aceite ? ' checked' : '') + '><span>' + esc(ALC.politica) + '</span></label>' + erro('aceite');
    h += erro('geral') + '</div>';
    var txt = { pix: 'Reservar e pagar no Pix', cartao: AL.mp_online ? 'Reservar e pagar no cartão' : 'Reservar e receber o link do cartão', loja: 'Reservar e pagar na loja' }[A.forma] || 'Reservar';
    h += '<div class="barra"><div class="in"><div class="tot"><span style="font-weight:700">Total</span><b>' + brl(totalAlmoco()) + '</b></div><button type="button" class="btnp" data-acao="reservar"' + (st.enviando ? ' disabled' : '') + '>' + (st.enviando ? 'Reservando…' : txt) + '</button></div></div>';
    return h;
  }
  /* Pix do Mercado Pago: pergunta ao motor a cada 5 segundos se o pagamento caiu, até a validade do Pix. */
  function acompanharPix(codigo, minutos) {
    var fim = Date.now() + minutos * 60000;
    var passo = function () {
      var F = st.almFeito;
      if (!F || F.codigo !== codigo || F.pago || Date.now() > fim) return;
      motorGet('site_status_almoco', { codigo: codigo }).then(function (j) {
        var G = st.almFeito;
        if (j && j.ok && j.pago && G && G.codigo === codigo) {
          G.pago = true; track('motor', G.forma === 'cartao' ? 'almoco_cartao_pago' : 'almoco_pix_pago', { codigo: codigo, valor: G.valor });
          if (G.forma === 'cartao') S.del('dd_alm_cartao');
          render(); window.scrollTo(0, 0); return;
        }
        setTimeout(passo, 5000);
      }).catch(function () { setTimeout(passo, 8000); });
    };
    setTimeout(passo, 5000);
  }
  function linhasAlmoco() { return [st.AL.proteina].concat(st.almFeito.acomp).concat(st.almFeito.extras.map(function (x) { return x.qtd + 'x ' + x.nome; })).join(' · '); }
  function telaAlmocoFeito() {
    var F = st.almFeito, AL = st.AL, nome = st.cliente.nome.trim(), h = '<div class="tela"><div class="volta"><button type="button" data-acao="voltar">‹ Loja</button></div>';
    h += '<p class="eb" style="margin-top:8px">Reserva ' + esc(F.codigo) + '</p>';
    if (F.pago) {
      var msgOk = 'Oi! Paguei a reserva ' + F.codigo + ' (' + brl(F.valor) + '): ' + linhasAlmoco() + '. Nome: ' + nome + '.';
      h += '<h1 class="tt"><b>Reserva</b> confirmada<span class="pt">.</span></h1><p class="lead">Recebemos seu ' + (F.forma === 'cartao' ? 'pagamento' : 'Pix') + ' de ' + brl(F.valor) + '. Seu prato já está separado.</p>';
      h += '<a class="btns largo" style="margin-top:16px" href="https://wa.me/' + CF.whatsapp + '?text=' + encodeURIComponent(msgOk) + '" target="_blank" rel="noopener" data-zap="almoco_confirmado">Falar com a gente no WhatsApp</a>';
    } else if (F.forma === 'cartao' && F.link) {
      var msgC = 'Oi! Paguei no cartão a reserva ' + F.codigo + ' (' + brl(F.valor) + '): ' + linhasAlmoco() + '. Nome: ' + nome + '.';
      h += '<h1 class="tt"><b>Pague</b> para confirmar<span class="pt">.</span></h1>';
      if (F.recusado) h += '<div class="aviso" style="margin-top:12px">O pagamento não foi aprovado. Tente de novo com outro cartão ou volte e escolha o Pix.</div>';
      h += '<p class="lead">Toque no botão para pagar ' + brl(F.valor) + ' no cartão, numa página segura do Mercado Pago. Depois você volta para cá e a reserva confirma sozinha.</p>';
      h += '<a class="btnp" style="margin-top:16px" href="' + esc(F.link) + '" rel="noopener">Pagar com cartão</a>';
      if (F.voltou) {
        h += '<p class="leg" style="margin-top:12px;text-align:center">Conferindo o pagamento. Pode deixar esta tela aberta.</p>';
        h += '<a class="btns largo" style="margin-top:10px" href="https://wa.me/' + CF.whatsapp + '?text=' + encodeURIComponent(msgC) + '" target="_blank" rel="noopener" data-zap="almoco_comprovante">Paguei e não confirmou</a>';
      }
    } else if (F.forma !== 'pix') {
      var cartao = F.forma === 'cartao';
      var msg = cartao ? 'Oi! Fiz a reserva ' + F.codigo + ' (' + brl(F.valor) + ') e quero pagar no cartão. Pode me mandar o link? Nome: ' + nome + '.'
        : 'Oi! Fiz a reserva ' + F.codigo + ' (' + brl(F.valor) + ') e vou passar na loja para pagar. Nome: ' + nome + '.';
      h += '<h1 class="tt"><b>Falta</b> o pagamento<span class="pt">.</span></h1><p class="lead">' + (cartao ? 'Vamos te mandar o link do cartão no WhatsApp. A reserva vale depois do pagamento.' : 'Passe na loja e pague ' + brl(F.valor) + ' antes das ' + esc(AL.limite_hora || '11h') + '. A reserva só vale depois do pagamento.') + '</p>';
      h += '<a class="btnp verde" style="margin-top:16px" href="https://wa.me/' + CF.whatsapp + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener" data-zap="almoco_reserva">' + (cartao ? 'Pedir o link no WhatsApp' : 'Avisar no WhatsApp') + '</a>';
    } else {
      var msgP = 'Oi! Paguei o Pix da reserva ' + F.codigo + ' (' + brl(F.valor) + '): ' + linhasAlmoco() + '. Nome: ' + nome + '.';
      h += '<h1 class="tt"><b>Pague</b> para confirmar<span class="pt">.</span></h1><p class="lead">Pague ' + brl(F.valor) + ' no Pix. ' +
        (F.mp ? 'Assim que o pagamento cair, esta tela confirma sozinha.' : 'A Deusa confere e separa o seu prato.') + '</p>';
      h += '<div class="qr">' + qrHTML(F.pix) + '</div><code class="pixcode" id="pixcode">' + esc(F.pix) + '</code>';
      h += '<button type="button" class="btnp" style="margin-top:12px" data-acao="copiar-pix">Copiar Pix copia e cola</button>';
      if (F.mp) {
        h += '<p class="leg" style="margin-top:12px;text-align:center">Aguardando o pagamento. Pode deixar esta tela aberta.</p>';
        h += '<a class="btns largo" style="margin-top:10px" href="https://wa.me/' + CF.whatsapp + '?text=' + encodeURIComponent(msgP) + '" target="_blank" rel="noopener" data-zap="almoco_comprovante">Paguei e não confirmou</a>';
      } else {
        h += '<a class="btnp verde" style="margin-top:10px" href="https://wa.me/' + CF.whatsapp + '?text=' + encodeURIComponent(msgP) + '" target="_blank" rel="noopener" data-zap="almoco_comprovante">Mandar o comprovante no WhatsApp</a>';
      }
    }
    h += '<div class="aviso" style="margin-top:18px"><b>' + esc(linhasAlmoco()) + '</b><br>Total ' + brl(F.valor) + (AL.retirada ? '. Retirada ' + esc(AL.retirada) : '') + '.</div>';
    if (F.teste) h += '<p class="leg" style="margin-top:10px">Modo de teste: esta reserva não foi gravada na planilha.</p>';
    return h + '<button type="button" class="btns largo" style="margin-top:12px" data-acao="nova-reserva">Reservar outro prato</button></div>';
  }

  function dadosCliente() {
    var c = st.cliente;
    return '<h2 class="bloco">Seus dados</h2>' +
      '<label class="campo"><span>Nome</span><input type="text" autocomplete="name" data-campo="cliente.nome" value="' + esc(c.nome) + '" maxlength="60"></label>' + erro('nome') +
      '<label class="campo"><span>WhatsApp com DDD</span><input type="tel" inputmode="numeric" autocomplete="tel" data-campo="cliente.whats" value="' + esc(mascaraCel(c.whats)) + '" placeholder="(81) 9 9999 9999" maxlength="20"></label>' + erro('whats') +
      '<p class="leg" style="margin-top:6px">Guardamos no seu aparelho para o próximo pedido.</p>';
  }
  function erro(k) { return st.erros[k] ? '<p class="erro" role="alert">' + esc(st.erros[k]) + '</p>' : ''; }
  function passo(grupo, id, q, min, max, nome, rot) {
    return '<div class="passo"><button type="button" data-acao="passo" data-g="' + grupo + '" data-id="' + esc(id) + '" data-d="-1"' + (q <= min ? ' disabled' : '') + ' aria-label="Menos ' + esc(nome) + '">−</button>' +
      '<output aria-live="polite">' + (rot != null ? rot : q) + '</output><button type="button" data-acao="passo" data-g="' + grupo + '" data-id="' + esc(id) + '" data-d="1"' + (q >= max ? ' disabled' : '') + ' aria-label="Mais ' + esc(nome) + '">+</button></div>';
  }

  /* ---------- seletor de decoração (igual ao cardápio atual) ---------- */
  function corNome(id) { var c = byId(EN.paleta, id); return c ? c.nome : id; }
  function modNovo(id) { if (id === 'foto') return { id: 'foto', topo: false }; var M = byId(EN.modelos, id); return { id: id, custom: false, cores: M.partes.map(function (p) { return p[1]; }), outras: M.partes.map(function () { return ''; }), topo: false }; }
  function modDescBase(S) {
    if (S.id === 'foto') return 'personalizado por foto';
    var M = byId(EN.modelos, S.id);
    if (M.fixo) return M.nome + ', em chantininho de chocolate';
    if (!S.custom) return M.nome + ', cores da foto';
    return M.nome + ': ' + M.partes.map(function (p, i) { return p[0].toLowerCase() + ' em ' + (S.cores[i] === 'outra' ? 'outra cor (' + (S.outras[i] || '').trim() + ')' : corNome(S.cores[i])); }).join(', ');
  }
  function modDesc(S) { return S ? modDescBase(S) + (S.topo ? ', com topo de bolo (orçamento à parte)' : '') : ''; }
  function modValido(S) { return !!S && (S.id === 'foto' || !S.custom || S.cores.every(function (c, i) { return c !== 'outra' || (S.outras[i] || '').trim().length > 1; })); }
  function modHTML(S) {
    var sel = S ? S.id : null, h = '<div class="mods">';
    EN.modelos.forEach(function (m) { h += '<button type="button" class="mod" aria-pressed="' + (sel === m.id) + '" data-acao="mod" data-v="' + m.id + '"><img src="img/enc-' + m.id + '.webp" alt="" loading="lazy"><span>' + esc(m.nome) + '</span></button>'; });
    h += '<button type="button" class="mod" aria-pressed="' + (sel === 'foto') + '" data-acao="mod" data-v="foto"><span class="foto-ref" aria-hidden="true">+</span><span>Tenho uma foto de referência</span></button></div>';
    if (!S) return h;
    if (S.id === 'foto') h += '<p class="aviso">' + esc(EN.notaFoto) + '</p>';
    else {
      var M = byId(EN.modelos, S.id);
      if (M.fixo) h += '<p class="aviso">Feito só em chantininho de chocolate, sem troca de cor.</p>';
      else {
        h += '<div class="modo"><button type="button" data-acao="cmodo" data-v="foto" aria-pressed="' + !S.custom + '">Como na foto</button><button type="button" data-acao="cmodo" data-v="custom" aria-pressed="' + !!S.custom + '">Quero outras cores</button></div>';
        if (S.custom) {
          M.partes.forEach(function (p, i) {
            h += '<div class="parte"><b>' + esc(p[0]) + '</b><div class="sws">';
            EN.paleta.forEach(function (c) { h += '<button type="button" class="sw" style="background:' + c.hex + '" aria-label="' + esc(p[0] + ' em ' + c.nome) + '" title="' + esc(c.nome) + '" aria-pressed="' + (S.cores[i] === c.id) + '" data-acao="cor" data-v="' + i + ':' + c.id + '"></button>'; });
            h += '<button type="button" class="sw-outra" aria-pressed="' + (S.cores[i] === 'outra') + '" data-acao="cor" data-v="' + i + ':outra">Outra cor</button></div>' +
              (S.cores[i] === 'outra' ? '<input class="outra" type="text" maxlength="40" placeholder="Qual cor? Ex.: terracota" data-outra="' + i + '" value="' + esc(S.outras[i]) + '">' : '') + '</div>';
          });
          h += '<p class="aviso">' + esc(EN.notaOutra) + '</p>';
        }
        h += '<p class="resumo-mod">' + esc(modDescBase(S)) + '</p>';
      }
    }
    h += '<label class="aceite"><input type="checkbox" data-campo="mod.topo"' + (S.topo ? ' checked' : '') + '><span>Quero orçamento de topo de bolo<span class="leg">' + esc(EN.notaTopo) + '</span></span></label>';
    return h;
  }

  /* ---------- folhas de produto ---------- */
  function maxOp(qtd, listado) { return Math.max(1, Math.min(listado, Math.floor(qtd / EN.minPorSabor))); }
  function dividir5(qtd, n) { var p = EN.passo, b = Math.floor(qtd / n / p) * p, r = qtd - b * n; return Array.from({ length: n }, function () { var v = b; if (r > 0) { v += p; r -= p; } return v; }); }
  function abrirFolha(d) {
    var f = { tipo: d.tipo, id: d.id, g: d.g, carrinho: d.carrinho, qtd: 1, obs: '' };
    if (d.tipo === 'kit') Object.assign(f, { bolo: null, mod: null, sal: [], salQ: [], doc: [], docQ: [] });
    if (d.tipo === 'bolo') Object.assign(f, { kg: EN.boloKg.min, mod: null });
    if (d.tipo === 'bolofesta') Object.assign(f, { sabor: null, kg: EN.boloKg.min, modelo: byId(FE.modelos, d.id) ? d.id : null });
    if (d.tipo === 'avulso') f.tam = 0;
    if (d.tipo === 'unid') f.qtd = EN.minPorSabor;
    if (d.tipo === 'combo') f.escolha = '';
    st.folha = f; st.erros = {};
    document.body.style.overflow = 'hidden';
    renderFolha();
    var t = document.getElementById('folha-t'); if (t) t.focus();
    if (d.tipo === 'kit') track('cardapio', 'kit_aberto', { kit: d.id });
    if (d.tipo === 'bolo') track('cardapio', 'bolo_aberto', { bolo: d.id });
    if (d.tipo === 'bolofesta') track('cardapio', 'festas_bolo_aberto', { modelo: f.modelo || '' });
    if (d.tipo === 'modelo') track('cardapio', 'modelo_clique', { modelo: d.id, origem: 'categoria_bolos' });
  }
  function fecharFolha() { st.folha = null; st.erros = {}; $camada.innerHTML = ''; document.body.style.overflow = ''; }
  function renderFolha() {
    if (!st.folha) { $camada.innerHTML = ''; return; }
    var sc = document.querySelector('.folha'), sb = document.querySelector('.fd-body'), top = sc ? sc.scrollTop : 0, topB = sb ? sb.scrollTop : 0;
    $camada.innerHTML = folhaHtml();
    sc = document.querySelector('.folha'); if (sc) sc.scrollTop = top;
    sb = document.querySelector('.fd-body'); if (sb) sb.scrollTop = topB;
  }
  function produtoFolha(f) {
    if (f.tipo === 'kit') return byId(EN.kits, f.id);
    if (f.tipo === 'bolo') return byId(EN.bolos, f.id);
    if (f.tipo === 'unid') return byId(f.g === 'sal' ? EN.salgados : EN.doces, f.id);
    if (f.tipo === 'combo') return byId(FE.combos, f.id);
    if (f.tipo === 'avulso') { for (var i = 0; i < FE.avulsos.length; i++) { var p = byId(FE.avulsos[i].itens, f.id); if (p) return p; } }
    return null;
  }
  function saboresFesta() { return [FE.boloPistache].concat(EN.bolos); }
  function tipoCarrinho(f) { return f.tipo === 'avulso' ? (f.carrinho === 'encomenda' ? 'encomenda' : 'festas') : f.tipo === 'combo' || f.tipo === 'bolofesta' ? 'festas' : f.tipo === 'unid' ? f.carrinho : 'encomenda'; }
  function precoFolha(f) {
    var p = produtoFolha(f);
    if (f.tipo === 'kit' || f.tipo === 'combo') return p.preco;
    if (f.tipo === 'bolo') return p.kg * f.kg;
    if (f.tipo === 'unid') return p.preco * f.qtd;
    if (f.tipo === 'avulso') return p.tam[f.tam][1];
    if (f.tipo === 'bolofesta') { var s = byId(saboresFesta(), f.sabor); return s ? s.kg * f.kg : null; }
    return null;
  }
  function chipsImg(lista, sel, max, acao, pasta) {
    return '<div class="chips-img">' + lista.map(function (p) {
      var on = sel.indexOf(p.id) >= 0, dis = !on && sel.length >= max && max > 1;
      return '<button type="button" class="chip-img" aria-pressed="' + on + '"' + (dis ? ' disabled' : '') + ' data-acao="' + acao + '" data-v="' + p.id + '"><img src="' + pasta + p.id + '.webp" alt=""><span>' + esc(p.nome) + '</span></button>';
    }).join('') + '</div>';
  }
  function distHTML(g, lista, total) {
    var f = st.folha, ids = f[g], q = f[g + 'Q']; if (!ids.length) return '';
    if (ids.length === 1) return '<div class="item"><p style="flex:1;font-weight:700">' + esc(byId(lista, ids[0]).nome) + '</p><p style="font-weight:800">' + q[0] + ' unidades</p></div>';
    var falta = total - soma(q), h = '';
    ids.forEach(function (id, i) {
      h += '<div class="item"><p style="flex:1;font-weight:700">' + esc(byId(lista, id).nome) + '</p>' +
        '<div class="passo"><button type="button" data-acao="dist" data-v="' + g + ':' + i + ':-1"' + (q[i] - EN.passo < EN.minPorSabor ? ' disabled' : '') + ' aria-label="Menos">−</button><output>' + q[i] + '</output><button type="button" data-acao="dist" data-v="' + g + ':' + i + ':1"' + (falta < EN.passo ? ' disabled' : '') + ' aria-label="Mais">+</button></div></div>';
    });
    return h + (falta === 0 ? '<p class="leg dist-ok">Total de ' + total + ' distribuído. Mínimo de ' + EN.minPorSabor + ' por sabor.</p>' : '<p class="erro">Faltam ' + falta + ' para completar ' + total + '. Use o + em algum sabor.</p>');
  }
  function folhaValida(f) {
    if (f.tipo === 'kit') { var K = byId(EN.kits, f.id); return f.bolo && modValido(f.mod) && f.sal.length && soma(f.salQ) === K.sal && f.doc.length && soma(f.docQ) === K.doc; }
    if (f.tipo === 'bolo') return modValido(f.mod);
    if (f.tipo === 'bolofesta') return f.sabor && f.modelo;
    if (f.tipo === 'combo') { var c = byId(FE.combos, f.id); return !c.escolha || !!f.escolha; }
    return true;
  }
  function imgFolha(f) {
    if (f.tipo === 'kit') return 'img/enc-kit-' + f.id + '.webp';
    if (f.tipo === 'bolo' || f.tipo === 'unid' || f.tipo === 'modelo') return 'img/enc-' + f.id + '.webp';
    if (f.tipo === 'combo' || f.tipo === 'avulso') return 'img/festas-' + f.id + '.webp';
    return 'img/festas-modelo_' + (f.modelo || FE.modelos[0].id) + '.webp';
  }
  function folhaHtml() {
    var f = st.folha, p = produtoFolha(f), h = '<div class="veu" data-acao="fechar-folha"><div class="folha" role="dialog" aria-modal="true" aria-labelledby="folha-t" data-parar="1"><div class="fd-img"><img src="' + imgFolha(f) + '" alt=""></div><div class="fd-body"><div class="alca" aria-hidden="true"></div>';
    h += '<button type="button" class="fechar" data-acao="fechar-folha" aria-label="Fechar">×</button>';

    if (f.tipo === 'kit') {
      var K = p, mS = maxOp(K.sal, K.opSal), mD = maxOp(K.doc, K.opDoc);
      h += '<h2 class="st" id="folha-t" tabindex="-1"><b>Kit ' + esc(K.nome) + '</b><span class="pt">.</span></h2><p class="lead">Até ' + K.pessoas + ' pessoas · ' + kgTxt(K.kg) + ' de bolo, ' + K.sal + ' salgados e ' + K.doc + ' doces. ' + brl(K.preco) + '</p>';
      h += '<h3 class="bloco">Sabor do bolo <span>' + (f.bolo ? '1 de 1' : 'escolha 1') + '</span></h3>' + chipsImg(EN.bolos, f.bolo ? [f.bolo] : [], 1, 'kit-bolo', 'img/enc-');
      h += '<h3 class="bloco">Decoração <span>' + (f.mod ? 'escolhida' : 'escolha 1') + '</span></h3>' + modHTML(f.mod);
      h += '<h3 class="bloco">Salgados <span>' + f.sal.length + ' de ' + mS + '</span></h3>' + chipsImg(EN.salgados, f.sal, mS, 'kit-sal', 'img/enc-') + distHTML('sal', EN.salgados, K.sal);
      h += '<h3 class="bloco">Doces <span>' + f.doc.length + ' de ' + mD + '</span></h3>' + chipsImg(EN.doces, f.doc, mD, 'kit-doc', 'img/enc-') + distHTML('doc', EN.doces, K.doc);
      h += '<label class="campo"><span>Tema, nome ou recado (opcional)</span><textarea data-campo="folha.obs" maxlength="300">' + esc(f.obs) + '</textarea></label>';
    } else if (f.tipo === 'bolo') {
      h += '<img class="ft" src="img/enc-' + p.id + '.webp" alt=""><h2 class="st" id="folha-t" tabindex="-1" style="margin-top:14px"><b>' + esc(p.nome) + '</b><span class="pt">.</span></h2><p class="lead">' + esc(p.desc) + '</p><p class="leg">' + brlCurto(p.kg) + ' o kg</p>';
      h += '<div class="item" style="border:0;margin-top:8px"><div style="flex:1"><p style="font-weight:800">Tamanho</p><p class="leg">Serve cerca de ' + Math.round(f.kg * 10) + ' pessoas</p></div>' + passo('kg', 'kg', f.kg, EN.boloKg.min, EN.boloKg.max, 'peso', kgTxt(f.kg)) + '</div>';
      if (f.kg >= EN.boloKg.max) h += '<p class="leg">Precisa de um bolo maior? Fale com a gente pelo WhatsApp.</p>';
      h += '<h3 class="bloco">Decoração <span>' + (f.mod ? 'escolhida' : 'opcional') + '</span></h3>' + modHTML(f.mod);
      h += '<label class="campo"><span>Recado ou observação (opcional)</span><textarea data-campo="folha.obs" maxlength="300">' + esc(f.obs) + '</textarea></label>';
    } else if (f.tipo === 'unid') {
      h += '<img class="ft" src="img/enc-' + p.id + '.webp" alt=""><h2 class="st" id="folha-t" tabindex="-1" style="margin-top:14px"><b>' + esc(p.nome) + '</b><span class="pt">.</span></h2><p class="lead">' + brl(p.preco) + ' a unidade. Mínimo de ' + EN.minPorSabor + ', de ' + EN.passo + ' em ' + EN.passo + '.</p>';
      h += '<div class="item" style="border:0;margin-top:8px"><p style="flex:1;font-weight:800">Unidades</p>' + passo('unid', 'q', f.qtd, EN.minPorSabor, 500, p.nome) + '</div>';
    } else if (f.tipo === 'combo') {
      h += '<img class="ft" src="img/festas-' + p.id + '.webp" alt=""><h2 class="st" id="folha-t" tabindex="-1" style="margin-top:14px"><b>Combo ' + esc(p.nome) + '</b><span class="pt">.</span></h2><p class="lead">Até ' + p.pessoas + ' pessoas. ' + esc(p.desc) + '.</p>';
      if (p.escolha) { h += '<h3 class="bloco">' + esc(p.escolha.rotulo) + '</h3><div class="chips">' + p.escolha.opcoes.map(function (o) { return '<button type="button" class="chip" data-acao="escolha" data-v="' + esc(o) + '" aria-pressed="' + (f.escolha === o) + '">' + esc(o) + '</button>'; }).join('') + '</div>'; }
      h += '<div class="item" style="border:0;margin-top:8px"><p style="flex:1;font-weight:800">Quantidade</p>' + passo('folha', 'q', f.qtd, 1, 10, p.nome) + '</div>';
    } else if (f.tipo === 'avulso') {
      h += '<img class="ft" src="img/festas-' + p.id + '.webp" alt=""><h2 class="st" id="folha-t" tabindex="-1" style="margin-top:14px"><b>' + esc(p.nome) + '</b><span class="pt">.</span></h2><p class="lead">' + esc(p.desc) + '</p>';
      h += '<h3 class="bloco">Tamanho</h3><div class="chips">' + p.tam.map(function (t, i) { return '<button type="button" class="chip alto" data-acao="tam" data-v="' + i + '" aria-pressed="' + (f.tam === i) + '">' + esc(t[0]) + '<span class="leg">' + esc(t[2]) + ' · ' + brlCurto(t[1]) + '</span></button>'; }).join('') + '</div>';
      h += '<div class="item" style="border:0;margin-top:8px"><p style="flex:1;font-weight:800">Quantidade</p>' + passo('folha', 'q', f.qtd, 1, 10, p.nome) + '</div>';
    } else if (f.tipo === 'modelo') {
      var M = byId(EN.modelos, f.id);
      h += '<img class="ft" src="img/enc-' + M.id + '.webp" alt=""><h2 class="st" id="folha-t" tabindex="-1" style="margin-top:14px"><b>' + esc(M.nome) + '</b><span class="pt">.</span></h2><p class="lead">Escolha o sabor do bolo. Depois você ajusta o tamanho e as cores.</p>';
      h += '<div class="lista-sab">' + EN.bolos.map(function (s) { return '<button type="button" class="op" data-acao="mod-sabor" data-v="' + s.id + '"><span class="ck" aria-hidden="true"></span><span style="flex:1">' + esc(s.nome) + '<span class="leg">' + esc(s.desc) + '</span></span><span class="leg">' + brlCurto(s.kg) + '/kg</span></button>'; }).join('') + '</div>';
      return h + '</div></div></div>';
    } else if (f.tipo === 'bolofesta') {
      var mEsc = byId(FE.modelos, f.modelo);
      h += '<h2 class="st" id="folha-t" tabindex="-1"><b>Bolo de festa</b><span class="pt">.</span></h2>';
      if (mEsc) h += '<div class="mod-esc"><img src="img/festas-modelo_' + mEsc.id + '.webp" alt="" width="64" height="64"><span style="flex:1"><span class="leg">Modelo escolhido</span><b>' + esc(mEsc.nome) + '</b></span><button type="button" class="trocar" data-acao="ancora" data-v="sec-trocar-modelo">trocar</button></div><p class="lead">Agora escolha o sabor e o tamanho.</p>';
      else h += '<p class="lead">Escolha o sabor, o tamanho e o modelo.</p>';
      h += '<h3 class="bloco">Sabor</h3><div class="lista-sab">' + saboresFesta().map(function (s) { return '<button type="button" class="op" data-acao="sabor" data-v="' + s.id + '" aria-pressed="' + (f.sabor === s.id) + '"><span class="ck" aria-hidden="true"></span><span style="flex:1">' + esc(s.nome) + (s.id === 'pistache' ? ' <span class="eb selo">Novo</span>' : '') + '<span class="leg">' + esc(s.desc) + '</span></span><span class="leg">' + brlCurto(s.kg) + '/kg</span></button>'; }).join('') + '</div>';
      h += '<div class="item" style="border:0;margin-top:8px"><div style="flex:1"><p style="font-weight:800">Tamanho</p><p class="leg">Serve cerca de ' + Math.round(f.kg * 10) + ' pessoas</p></div>' + passo('kg', 'kg', f.kg, EN.boloKg.min, EN.boloKg.max, 'peso', kgTxt(f.kg)) + '</div>';
      ['Para a ceia', 'Para a virada'].filter(function (g) { return FE.modelos.some(function (m) { return m.grupo === g; }); }).forEach(function (g, i) {
        h += '<h3 class="bloco"' + (i === 0 ? ' id="sec-trocar-modelo"' : '') + '>' + (mEsc && i === 0 ? 'Trocar modelo: ' : '') + g + '</h3><div class="mods">' + FE.modelos.filter(function (m) { return m.grupo === g; }).map(function (m) { return '<button type="button" class="mod" aria-pressed="' + (f.modelo === m.id) + '" data-acao="modfesta" data-v="' + m.id + '"><img src="img/festas-modelo_' + m.id + '.webp" alt="" loading="lazy"><span>' + esc(m.nome) + '</span></button>'; }).join('') + '</div>';
      });
    }

    var tc = tipoCarrinho(f), pr = precoFolha(f);
    if (st.carrinho && st.carrinho.tipo !== tc) {
      h += '<div class="aviso">Seu pedido já tem itens de ' + (st.carrinho.tipo === 'festas' ? 'festas de fim de ano' : 'encomenda') + ', que têm outra data de retirada. Este item começa um pedido separado.</div>' +
        '<div style="display:flex;gap:10px;margin-top:12px"><button type="button" class="btns" style="flex:1" data-acao="fechar-folha">Manter o atual</button><button type="button" class="btnp" style="flex:1" data-acao="add" data-novo="1"' + (folhaValida(f) ? '' : ' disabled') + '>Começar novo</button></div>';
    } else {
      var mult = (f.tipo === 'unid') ? 1 : f.qtd;
      h += '<button type="button" class="btnp" style="margin-top:16px" data-acao="add"' + (folhaValida(f) ? '' : ' disabled') + '>Adicionar' + (pr != null ? ' · ' + brl(pr * mult) : '') + '</button>';
    }
    return h + '</div></div></div>';
  }

  function adicionar(novo) {
    var f = st.folha, p = produtoFolha(f), tc = tipoCarrinho(f), item;
    if (!folhaValida(f)) return;
    if (novo || !st.carrinho) st.carrinho = { tipo: tc, itens: [] };
    if (f.tipo === 'kit') {
      var md = modDesc(f.mod), b = byId(EN.bolos, f.bolo);
      item = { nome: 'Kit ' + p.nome, preco: p.preco, qtd: 1, detalhe: ['bolo ' + b.nome + ' ' + kgTxt(p.kg), md, 'salgados: ' + f.sal.map(function (s, i) { return f.salQ[i] + ' ' + byId(EN.salgados, s).nome; }).join(', '), 'doces: ' + f.doc.map(function (s, i) { return f.docQ[i] + ' ' + byId(EN.doces, s).nome; }).join(', '), f.obs.trim()].filter(Boolean).join(' · '), avaliar: /personalizado por foto|outra cor/.test(md), topo: !!f.mod.topo };
      track('cardapio', 'kit_montado', { kit: f.id, bolo: f.bolo, modelo: md, salgados: f.sal.map(function (s, i) { return s + ' ' + f.salQ[i]; }).join('|'), doces: f.doc.map(function (s, i) { return s + ' ' + f.docQ[i]; }).join('|') });
    } else if (f.tipo === 'bolo') {
      var md2 = f.mod ? modDesc(f.mod) : 'decoração a combinar';
      item = { nome: 'Bolo ' + p.nome, preco: p.kg * f.kg, qtd: 1, detalhe: [kgTxt(f.kg), md2, f.obs.trim()].filter(Boolean).join(' · '), avaliar: /personalizado por foto|outra cor/.test(md2), topo: !!(f.mod && f.mod.topo) };
      track('cardapio', 'item_adicionado', { tipo: 'bolos', item: f.id, kg: f.kg, modelo: f.mod ? f.mod.id : '' });
    } else if (f.tipo === 'unid') {
      item = { nome: p.nome, preco: p.preco, qtd: f.qtd, unid: true, detalhe: '' };
      track('cardapio', tc === 'festas' ? 'festas_item' : 'item_adicionado', { tipo: f.g === 'sal' ? 'salgados' : 'doces', item: f.id, qtd: f.qtd });
    } else if (f.tipo === 'combo') {
      item = { nome: 'Combo ' + p.nome, preco: p.preco, qtd: f.qtd, detalhe: f.escolha ? 'empadão de ' + f.escolha.toLowerCase() : '' };
      track('cardapio', 'festas_combo', { combo: f.id, escolha: f.escolha || '' });
    } else if (f.tipo === 'avulso') {
      item = { nome: p.nome, preco: p.tam[f.tam][1], qtd: f.qtd, detalhe: p.tam[f.tam][0] };
      if (tc === 'festas') track('cardapio', 'festas_item', { item: f.id, tamanho: p.tam[f.tam][0] });
      else track('cardapio', 'item_adicionado', { tipo: 'empadoes', item: f.id, tamanho: p.tam[f.tam][0], qtd: f.qtd });
    } else if (f.tipo === 'bolofesta') {
      var s = byId(saboresFesta(), f.sabor), m = byId(FE.modelos, f.modelo);
      item = { nome: 'Bolo de festa ' + s.nome, preco: s.kg * f.kg, qtd: 1, detalhe: kgTxt(f.kg) + ' · modelo ' + m.nome };
      track('cardapio', 'festas_bolo', { sabor: f.sabor, kg: f.kg, modelo: f.modelo });
    }
    item.uid = uid();
    // salgados e doces do mesmo sabor somam na mesma linha
    var junto = item.unid && st.carrinho.itens.filter(function (x) { return x.unid && x.nome === item.nome; })[0];
    if (junto) junto.qtd += item.qtd; else st.carrinho.itens.push(item);
    salvarCarrinho(); fecharFolha(); render(); toast('Adicionado ao pedido');
  }

  /* ---------- pedido ---------- */
  function totalCarrinho() { return st.carrinho ? st.carrinho.itens.reduce(function (t, i) { return t + i.preco * i.qtd; }, 0) : 0; }
  function telaPedido() {
    var c = st.carrinho, E = st.enc, h = '<div class="tela"><div class="volta"><button type="button" data-acao="voltar">‹ Continuar escolhendo</button></div>';
    if (!c) return h + '<h1 class="tt" style="margin-top:20px"><b>Seu pedido</b> está vazio<span class="pt">.</span></h1><p class="lead">Escolha um kit, um bolo ou algo das festas na loja.</p></div>';
    var festas = c.tipo === 'festas', tot = totalCarrinho();
    h += '<p class="eb" style="margin-top:8px">' + (festas ? 'Festas de fim de ano' : 'Encomenda') + '</p><h1 class="tt"><b>Seu</b> pedido<span class="pt">.</span></h1>';
    c.itens.forEach(function (i) {
      var ctl = i.unid ? passo('item', i.uid, i.qtd, EN.minPorSabor, 500, i.nome) : (i.nome.indexOf('Kit') === 0 || i.nome.indexOf('Bolo') === 0) ? '' : passo('item', i.uid, i.qtd, 1, 10, i.nome);
      h += '<div class="item"><div style="flex:1;min-width:0"><p style="font-weight:800">' + (i.unid ? i.qtd + ' ' : (i.qtd > 1 ? i.qtd + 'x ' : '')) + esc(i.nome) + '</p>' + (i.detalhe ? '<p class="leg">' + esc(i.detalhe) + '</p>' : '') + '<p style="font-weight:800;margin-top:4px">' + brl(i.preco * i.qtd) + '</p>' +
        '<button type="button" class="btnl" data-acao="remover" data-id="' + i.uid + '">Remover</button></div>' + ctl + '</div>';
    });
    h += '<div class="item" style="border:0"><p style="flex:1;font-weight:700">Total</p><p style="font-size:22px;font-weight:800">' + brl(tot) + '</p></div>';
    if (c.itens.some(function (i) { return i.avaliar; })) h += '<p class="aviso">Seu pedido tem decoração por foto ou outra cor. Avaliamos no WhatsApp se há custo adicional antes de confirmar.</p>';
    if (c.itens.some(function (i) { return i.topo; })) h += '<p class="aviso">O topo de bolo é orçado à parte. Envie a referência no WhatsApp.</p>';
    h += '<p class="aviso">Para confirmar, a Deusa pede um sinal de 50% (' + brl(tot * EN.sinal) + ') pelo WhatsApp. O restante é pago na retirada, em Pix, cartão ou dinheiro.</p>';

    h += '<h2 class="bloco">Retirada</h2><p class="leg">' + esc(CF.endereco) + ', perto do Instituto Ricardo Brennand.</p>';
    if (festas) {
      h += '<p class="leg" style="margin-top:12px">Dia</p><div class="chips" role="group" aria-label="Dia da retirada">' + FE.datas.map(function (d) { return '<button type="button" class="chip" data-acao="festa-data" data-v="' + d.iso + '" aria-pressed="' + (E.festaData === d.iso) + '">' + d.rotulo + '</button>'; }).join('') + '</div>' + erro('data');
      h += '<p class="leg" style="margin-top:14px">Horário</p><div class="chips" role="group" aria-label="Horário da retirada">' + janelasDoDia(E.festaData).map(function (b) { var ch = janelaCheia(E.festaData, b); return '<button type="button" class="chip" data-acao="janela" data-v="' + b + '" aria-pressed="' + (!ch && E.janela === b) + '"' + (ch ? ' disabled aria-label="' + b + ', horário cheio"' : '') + '>' + b + '</button>'; }).join('') + '</div>' + erro('horario');
      h += '<p class="leg" style="margin-top:8px">Cada horário recebe até ' + FE.pedidosPorJanela + ' pedidos.' + (janelasDoDia(E.festaData).some(function (b) { return janelaCheia(E.festaData, b); }) ? ' Os riscados já estão cheios.' : '') + '</p>';
    } else {
      var hrs = E.data && E.data >= primeiroDia() ? horariosDoDia(E.data).filter(function (t) { return !horaCheia(E.data, t); }) : [], urg = E.data >= primeiroDia() && encEmCimaDaHora(E.data);
      h += (primeiroDia() > hojeISO() ? '<p class="aviso">A agenda até ' + dataBR(EN.fechadoAte) + ' já está completa. Escolha um dia a partir de ' + dataBR(primeiroDia()) + '.</p>' : '') + '<label class="campo"><span>Para quando você quer?</span><div class="data-campo' + (E.data ? '' : ' vazio') + '"><input type="date" data-campo="enc.data" min="' + primeiroDia() + '" value="' + esc(E.data) + '"><i aria-hidden="true">Escolher a data</i></div></label>' + erro('data');
      if (urg) h += '<p class="aviso">Dia ' + dataBR(E.data) + ' é em cima da hora. A Deusa confirma pelo WhatsApp se consegue fazer até lá.</p>';
      h += '<label class="campo"><span>Horário' + (E.data ? ' de ' + DIAS[dowIso(E.data)] : '') + '</span><select data-campo="enc.horario"' + (E.data && hrs.length ? '' : ' disabled') + '><option value="">' + (!E.data ? 'Escolha o dia primeiro' : hrs.length ? 'Escolher' : 'Sem horários neste dia') + '</option>' + hrs.map(function (t) { return '<option' + (E.horario === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' + erro('horario');
      h += '<p class="leg" style="margin-top:6px">Segunda a sexta das 8h às 18h, sábado das 8h às 16h e domingo das 8h às 12h. Sujeito à agenda: a Deusa confirma no WhatsApp.</p>';
    }
    h += '<div class="mapa-mini"><a class="mapa-link" href="img/mapa-docuras.png" target="_blank" rel="noopener" aria-label="Abrir o mapa em tamanho grande">' + mapaSVG() + '</a>' + '<a class="btns" style="margin-top:10px" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(CF.endereco) + '" target="_blank" rel="noopener">Abrir no Google Maps</a></div>';
    h += dadosCliente();
    h += '<label class="aceite"><input type="checkbox" data-campo="enc.aceite"' + (E.aceite ? ' checked' : '') + '><span>Li e aceito: ' + esc(EN.politica) + '</span></label>' + erro('aceite');
    h += '<label class="aceite"><input type="checkbox" data-campo="enc.novidades"' + (E.novidades ? ' checked' : '') + '><span>Quero receber novidades e o cardápio da semana no WhatsApp (opcional).</span></label>';
    h += erro('geral') + '</div>';
    h += '<div class="barra"><div class="in"><div class="tot"><span style="font-weight:700">Sinal de 50%</span><b>' + brl(tot * EN.sinal) + '</b></div><button type="button" class="btnp" data-acao="enviar">' + (!festas && encEmCimaDaHora(E.data) ? 'Enviar pedido para confirmação' : 'Enviar pedido e combinar o sinal') + '</button></div></div>';
    return h;
  }

  function telaConfirmado() {
    var u = ultimoPedido(), h = '<div class="tela">';
    if (!u) return h + '<p class="lead" style="margin-top:20px">Nenhum pedido recente.</p><button type="button" class="btns largo" data-acao="voltar">Voltar para a loja</button></div>';
    h += '<div class="ok" aria-hidden="true"><svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>';
    h += '<h1 class="tt" style="text-align:center;margin-top:16px"><b>' + (u.orcamento ? 'Pedido enviado para confirmação' : 'Pedido enviado') + '</b><span class="pt">.</span></h1>';
    h += u.orcamento
      ? '<p class="lead" style="text-align:center">Como a data está próxima, a Deusa confirma pelo WhatsApp se consegue fazer até lá. Só depois dessa confirmação você paga o sinal de ' + brl(u.total * EN.sinal) + '.</p>'
      : '<p class="lead" style="text-align:center">Agora é só combinar o sinal de ' + brl(u.total * EN.sinal) + ' no WhatsApp. A Deusa confirma o pedido depois do sinal.</p>';
    h += '<div class="aviso" style="margin-top:20px">' + u.linhas.map(esc).join('<br>') + '<br>Retirada ' + esc(u.retirada) + '<br>' + esc(CF.endereco) + '<br>Código: ' + esc(u.id) + '</div>';
    h += '<a class="btnp verde" style="margin-top:20px" href="https://wa.me/' + CF.whatsapp + '?text=' + encodeURIComponent(u.msg) + '" target="_blank" rel="noopener" data-zap="pedido_de_novo">Abrir o WhatsApp de novo</a>';
    return h + '<button type="button" class="btns largo" style="margin-top:12px" data-acao="voltar">Voltar para a loja</button></div>';
  }

  /* ---------- ações ---------- */
  function validarCliente(er) {
    if (!st.cliente.nome || st.cliente.nome.trim().length < 2) er.nome = 'Escreva seu nome.';
    if (!zapValido(st.cliente.whats)) er.whats = 'Confira o WhatsApp com DDD.';
  }
  function focarErro() { var el = document.querySelector('.erro'); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }

  function reservar() {
    var AL = st.AL, A = st.alm, er = {};
    if (!AL || !AL.ok || !AL.aberto || st.enviando) return;
    if (AL.acompanhamentos.length && !A.acomp.length) er.acomp = 'Escolha pelo menos um acompanhamento.';
    validarCliente(er);
    if (!A.aceite) er.aceite = 'Para reservar, aceite a política de cancelamento.';
    st.erros = er;
    if (Object.keys(er).length) { render(); focarErro(); return; }
    salvarCliente(); S.set('dd_cliente_almoco', { nome: st.cliente.nome.trim(), celular: celBR(st.cliente.whats) });
    var extras = extrasEscolhidos(), valorLocal = totalAlmoco();
    var concluir = function (j, teste) {
      var valor = j.valor || valorLocal;
      st.almFeito = { codigo: j.codigo, valor: valor, forma: A.forma, acomp: A.acomp.slice(), extras: extras, teste: teste,
        mp: !!j.mp, pago: false, link: j.mp_link || '',
        pix: j.pix || pixPayload({ chave: AL.pix_chave, nome: AL.pix_nome, cidade: AL.pix_cidade, valor: valor, txid: j.codigo }) };
      track('motor', 'almoco_reserva', { codigo: j.codigo, tamanho: 'P', valor: valor, forma: A.forma, extras: extras.length });
      st.enviando = false; render(); window.scrollTo(0, 0);
      // cartão: guarda a reserva para mostrar de novo quando o cliente voltar do Mercado Pago
      if (j.mp_link && !teste) S.set('dd_alm_cartao', { ts: Date.now(), feito: st.almFeito });
      if (j.mp && !teste) acompanharPix(j.codigo, j.expira_min || 30);
    };
    if (CF.modoTeste || AL.demo) { concluir({ codigo: 'TESTE' + Math.floor(Math.random() * 900 + 100) }, true); return; }
    st.enviando = true; render();
    motorPost('site_reserva_almoco', {
      data: AL.data, tamanho: 'P', proteina: AL.proteina, acompanhamentos: A.acomp,
      nome: st.cliente.nome.trim(), celular: celBR(st.cliente.whats), aceite_lista: A.lista ? 'SIM' : 'NÃO',
      extras: extras.map(function (x) { return { nome: x.nome, qtd: x.qtd }; }), forma: A.forma,
      origem: origem.utm_source || 'site', session_id: sid
    }).then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.erro) || 'Não deu para reservar agora.');
      concluir(j, false);
    }).catch(function (err) {
      st.enviando = false; st.erros = { geral: err.message || 'Não deu para reservar agora. Tente de novo ou fale com a gente no WhatsApp.' }; render(); focarErro();
    });
  }

  function enviarPedido() {
    var c = st.carrinho, E = st.enc, er = {}, festas = c.tipo === 'festas', retirada, urg = !festas && encEmCimaDaHora(E.data);
    if (festas) {
      if (!E.festaData) er.data = 'Escolha o dia.';
      if (!E.janela || janelasDoDia(E.festaData).indexOf(E.janela) < 0) er.horario = 'Escolha o horário.'; else if (janelaCheia(E.festaData, E.janela)) er.horario = 'Esse horário encheu. Escolha outro.';
      retirada = E.festaData ? byId(FE.datas.map(function (d) { return { id: d.iso, r: d.rotulo }; }), E.festaData).r + ', ' + E.janela : '';
    } else {
      if (!E.data) er.data = 'Escolha o dia.'; else if (E.data < primeiroDia()) er.data = primeiroDia() > hojeISO() ? 'Escolha um dia a partir de ' + dataBR(primeiroDia()) + '.' : 'Escolha um dia a partir de hoje.';
      if (!E.horario) er.horario = 'Escolha o horário.'; else if (horaCheia(E.data, E.horario)) er.horario = 'Esse horário encheu. Escolha outro.';
      retirada = E.data ? cap(DIAS[dowIso(E.data)]) + ', ' + dataBR(E.data) + ' às ' + E.horario : '';
    }
    validarCliente(er);
    if (!E.aceite) er.aceite = 'Para enviar, aceite a política de cancelamento.';
    st.erros = er;
    if (Object.keys(er).length) { render(); focarErro(); return; }
    salvarCliente();
    var tot = totalCarrinho(), id = (festas ? 'FES' : urg ? 'ORC' : 'ENC') + Date.now().toString(36).slice(-5).toUpperCase();
    var linhas = c.itens.map(function (i) { return (i.unid ? i.qtd + ' ' : i.qtd + 'x ') + i.nome + (i.detalhe ? ' (' + i.detalhe + ')' : '') + ': ' + brl(i.preco * i.qtd); });
    var abertura = urg ? ['Olá! Fiz um pedido pelo site para uma data próxima.', 'Sei que vocês confirmam por aqui se conseguem fazer até lá.', 'Código: ' + id, ''] : ['Olá! Fiz um pedido pelo site.', 'Código: ' + id, ''];
    var msg = abertura.concat(linhas).concat(['', 'Total: ' + brl(tot), 'Sinal de 50%: ' + brl(tot * EN.sinal), 'Retirada: ' + retirada, 'Nome: ' + st.cliente.nome.trim(), '', 'Li e aceito a política de cancelamento.']);
    if (c.itens.some(function (i) { return i.topo; })) msg.push('Quero orçamento de topo de bolo. Vou mandar a referência.');
    if (c.itens.some(function (i) { return i.avaliar; })) msg.push('Tenho decoração por foto ou outra cor para avaliar.');
    msg = msg.join('\n');
    var cel = celBR(st.cliente.whats), nome = st.cliente.nome.trim();
    // mesmo cliente do cardápio antigo: reaproveita o lead; celular novo cria outro
    var novoLead = !lead || soDig(lead.celular) !== cel;
    if (novoLead) { lead = { id: 'L' + uid(), nome: nome, celular: cel }; S.set('dd_lead', lead); }
    // o pedido vai primeiro: se o celular cortar os envios ao trocar para o WhatsApp, o que se perde é a estatística
    var topo = c.itens.some(function (i) { return i.topo; }) ? 'sim' : 'nao';
    if (festas) {
      track('cardapio', 'festas_pedido', { codigo: id, nome: nome, celular: cel, dia: dataBR(E.festaData), janela: E.janela, // só "24/12": com o dia da semana, o Caderninho gravava 31/12/1969
       
        itens: linhas.join(' | '), subtotal: tot, desconto: 0, total: tot, sinal: tot * EN.sinal, topo_bolo: topo }, true);
    } else {
      track('cardapio', 'whatsapp_click', { codigo: id, total: tot, subtotal: tot, data_festa: E.data, hora_retirada: E.horario.replace('h', ':').replace(/:$/, ':00'),
        itens: linhas.join(' | '), aceite_condicoes: 'sim', topo_bolo: topo, orcamento: urg ? 'sim' : 'nao' }, true);
    }
    if (novoLead) track('cardapio', 'lead', { nome: nome, email: '', celular: cel, consentimento: 'sim', novidades: E.novidades ? 'sim' : 'nao', area: c.tipo });
    track('cardapio', 'simulacao', { total: tot, qtd_itens: c.itens.length, itens: linhas.join(' | '), kits: c.itens.filter(function (i) { return i.nome.indexOf('Kit') === 0; }).map(function (i) { return i.nome; }).join(', '), area: c.tipo });
    window.open('https://wa.me/' + CF.whatsapp + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
    S.set('dd_ultimo', { id: id, orcamento: urg, em: Date.now(), total: tot, retirada: retirada, linhas: linhas, msg: msg, resumo: c.itens.length + (c.itens.length > 1 ? ' itens' : ' item') + ', retirada ' + retirada });
    st.carrinho = null; salvarCarrinho();
    st.enc = { data: '', horario: '', festaData: '', janela: '', aceite: false, novidades: false };
    location.hash = '#confirmado';
  }

  document.addEventListener('click', function (ev) {
    var z = ev.target.closest('[data-zap]'); if (z) track('motor', 'whatsapp_direto', { origem: z.dataset.zap });
    var cm = ev.target.closest('[data-caminho]'); if (cm) track('motor', 'inicio_caminho', { caminho: cm.dataset.caminho });
    var t = ev.target.closest('[data-acao]');
    if (!t) return;
    if (t.classList.contains('veu') && ev.target.closest('[data-parar]')) return;
    var a = t.dataset.acao, v = t.dataset.v, f = st.folha, A = st.alm;
    switch (a) {
      case 'ir': st.erros = {}; location.hash = t.dataset.h; break;
      case 'voltar': st.erros = {}; if (location.hash) location.hash = ''; else render(); break;
      case 'rolar': var s = document.getElementById(t.dataset.alvo); if (s) s.scrollIntoView({ behavior: 'smooth' }); track(t.dataset.alvo === 'festas' ? 'cardapio' : 'cardapio', 'secao_clique', { secao: t.dataset.alvo }); break;
      case 'acomp':
        if (t.getAttribute('aria-disabled') === 'true') return;
        var i = A.acomp.indexOf(v), max = st.AL.max_acomp || 3;
        if (i >= 0) A.acomp.splice(i, 1); else if (A.acomp.length < max) A.acomp.push(v);
        delete st.erros.acomp; render(); break;
      case 'alm-forma': A.forma = v; render(); break;
      case 'reservar': reservar(); break;
      case 'nova-reserva': st.almFeito = null; A.acomp = []; A.extras = {}; render(); break;
      case 'copiar-pix':
        var code = st.almFeito && st.almFeito.pix;
        if (navigator.clipboard) navigator.clipboard.writeText(code).then(function () { toast('Pix copiado'); }, function () { toast('Toque e segure no código para copiar'); });
        else toast('Toque e segure no código para copiar');
        track('motor', 'almoco_pix_copiado', { codigo: st.almFeito.codigo }); break;
      case 'passo':
        var d = +t.dataset.d, g = t.dataset.g, id = t.dataset.id;
        if (g === 'extra') { A.extras[id] = Math.max(0, (A.extras[id] || 0) + d); if (A.extras[id] === 1 && d > 0) track('motor', 'almoco_extra', { item: id }); if (!A.extras[id]) delete A.extras[id]; render(); }
        else if (g === 'folha') { f.qtd = Math.max(1, f.qtd + d); renderFolha(); }
        else if (g === 'unid') { f.qtd = Math.max(EN.minPorSabor, f.qtd + d * EN.passo); renderFolha(); }
        else if (g === 'kg') { f.kg = Math.min(EN.boloKg.max, Math.max(EN.boloKg.min, f.kg + d * EN.boloKg.passo)); renderFolha(); }
        else if (g === 'item') { st.carrinho.itens.forEach(function (x) { if (x.uid === id) x.qtd = x.unid ? Math.max(EN.minPorSabor, x.qtd + d * EN.passo) : Math.max(1, x.qtd + d); }); salvarCarrinho(); render(); }
        break;
      case 'folha': abrirFolha({ tipo: t.dataset.tipo, id: t.dataset.id, g: t.dataset.g, carrinho: t.dataset.carrinho }); break;
      case 'fechar-folha': if (ev.target === t || t.tagName === 'BUTTON') fecharFolha(); break;
      case 'kit-bolo': f.bolo = v; renderFolha(); break;
      case 'kit-sal': case 'kit-doc':
        if (t.disabled) return;
        var gg = a === 'kit-sal' ? 'sal' : 'doc', K = byId(EN.kits, f.id), tot = gg === 'sal' ? K.sal : K.doc, mx = maxOp(tot, gg === 'sal' ? K.opSal : K.opDoc), arr = f[gg];
        if (arr.indexOf(v) >= 0) arr.splice(arr.indexOf(v), 1); else if (mx === 1) { arr.length = 0; arr.push(v); } else if (arr.length < mx) arr.push(v);
        f[gg + 'Q'] = arr.length ? dividir5(tot, arr.length) : [];
        renderFolha(); break;
      case 'dist':
        var pr = v.split(':'), K2 = byId(EN.kits, f.id), tt = pr[0] === 'sal' ? K2.sal : K2.doc, q = f[pr[0] + 'Q'], nv = q[+pr[1]] + (+pr[2]) * EN.passo;
        if (nv >= EN.minPorSabor && soma(q) - q[+pr[1]] + nv <= tt) { q[+pr[1]] = nv; renderFolha(); } break;
      case 'mod': if (!f.mod || f.mod.id !== v) { f.mod = modNovo(v); track('cardapio', 'modelo_clique', { modelo: v }); } renderFolha(); break;
      case 'cmodo': f.mod.custom = v === 'custom'; renderFolha(); break;
      case 'cor': var c2 = v.split(':'); f.mod.cores[+c2[0]] = c2[1]; renderFolha(); break;
      case 'escolha': f.escolha = v; renderFolha(); break;
      case 'tam': f.tam = +v; renderFolha(); break;
      case 'sabor': f.sabor = v; renderFolha(); break;
      case 'modfesta': f.modelo = v; renderFolha(); break;
      case 'mod-sabor':
        st.folha = { tipo: 'bolo', id: v, qtd: 1, obs: '', kg: EN.boloKg.min, mod: modNovo(f.id) };
        track('cardapio', 'bolo_aberto', { bolo: v, modelo: f.id });
        renderFolha(); var tf = document.getElementById('folha-t'); if (tf) tf.focus(); break;
      case 'ancora':
        var alvo = document.getElementById(v);
        if (alvo) {
          var lento = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
          alvo.scrollIntoView({ behavior: lento ? 'smooth' : 'auto', block: 'start' });
          if (t.classList.contains('anc')) { Array.prototype.forEach.call(document.querySelectorAll('.anc'), function (b) { b.classList.toggle('on', b === t); }); }
        }
        break;
      case 'add': adicionar(!!t.dataset.novo); break;
      case 'remover': st.carrinho.itens = st.carrinho.itens.filter(function (x) { return x.uid !== t.dataset.id; }); salvarCarrinho(); render(); break;
      case 'ver-pedido':
        location.hash = '#pedido';
        track('cardapio', st.carrinho && st.carrinho.tipo === 'festas' ? 'festas_pedido_aberto' : 'secao_clique', { secao: 'pedido' }); break;
      case 'festa-data': st.enc.festaData = v; if (janelaCheia(v, st.enc.janela) || janelasDoDia(v).indexOf(st.enc.janela) < 0) st.enc.janela = ''; delete st.erros.data; render(); break;
      case 'janela': st.enc.janela = v; delete st.erros.horario; render(); track('cardapio', 'festas_janela', { janela: v, dia: st.enc.festaData }); break;
      case 'enviar': enviarPedido(); break;
    }
  });

  function aplicarCampo(el) {
    if (el.dataset.outra != null && st.folha && st.folha.mod) { st.folha.mod.outras[+el.dataset.outra] = el.value; var b = document.querySelector('.folha [data-acao="add"]'); if (b) b.disabled = !folhaValida(st.folha); return; }
    var k = el.dataset.campo; if (!k) return;
    var v = el.type === 'checkbox' ? el.checked : el.value, p = k.split('.');
    if (p[0] === 'cliente') {
      if (p[1] === 'whats') { v = celBR(v); el.value = mascaraCel(el.value); }
      st.cliente[p[1]] = v; return;
    }
    if (p[0] === 'alm') { st.alm[p[1]] = v; return; }
    if (p[0] === 'enc') { st.enc[p[1]] = v; if (p[1] === 'data') { st.enc.horario = ''; delete st.erros.data; render(); } return; }
    if (p[0] === 'folha' && st.folha) { st.folha[p[1]] = v; return; }
    if (p[0] === 'mod' && st.folha && st.folha.mod) { st.folha.mod[p[1]] = v; return; }
  }
  document.addEventListener('input', function (ev) { if (ev.target.type !== 'date') aplicarCampo(ev.target); });
  document.addEventListener('change', function (ev) { aplicarCampo(ev.target); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && st.folha) fecharFolha(); });

  /* ---------- acessos por área (para o painel) ---------- */
  var obs = null;
  function observarAreas() {
    if (!('IntersectionObserver' in window)) return;
    if (obs) obs.disconnect();
    obs = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var area = e.target.dataset.area;
        if (area === 'encomenda') trackUmaVez('enc', 'cardapio', 'acesso', { retorno: !!S.get('dd_visitou_enc', false) }), S.set('dd_visitou_enc', true);
        if (area === 'festas') trackUmaVez('fes', 'cardapio', 'festas_acesso', {});
      });
    }, { threshold: 0, rootMargin: '0px 0px -60% 0px' });
    document.querySelectorAll('[data-area]').forEach(function (el) { obs.observe(el); });
  }

  /* ---------- render ---------- */
  function render() {
    var h = location.hash, html, nav = true;
    if (h === '#almoco') { html = telaAlmoco(); nav = !(st.AL && st.AL.ok && st.AL.aberto) || !!st.almFeito; }
    else if (h === '#pedido') { html = telaPedido(); nav = !st.carrinho; }
    else if (h === '#confirmado') html = telaConfirmado();
    else if (h === '#retirada') html = telaRetirada();
    else if (/^#cat\//.test(h)) html = telaCategoria(h.slice(5));
    else html = telaLoja();
    document.body.classList.toggle('com-nav', nav);
    $app.dataset.rota = (!h || h === '#') ? 'loja' : /^#cat\//.test(h) ? 'cat' : 'form';
    $app.dataset.cat = /^#cat\//.test(h) ? h.slice(5) : '';
    $app.innerHTML = topoDesktop(h) + html + (nav ? navInferior(h) : '') + '<div id="toast" class="toast" role="status" aria-live="polite"></div>';
    if (!h || h === '#') { observarAreas(); pontosDestaque(); iniciarHero(); }
    else if (/^#cat\//.test(h)) { var cc = document.querySelector('.chip-c[aria-current="true"]'); if (cc) cc.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  }
  function pontosDestaque() {
    var d = document.getElementById('destaques'), p = document.querySelectorAll('.pontos i');
    if (!d || !p.length) return;
    d.addEventListener('scroll', function () { var i = Math.round(d.scrollLeft / (d.firstChild.offsetWidth + 12)); p.forEach(function (x, k) { x.classList.toggle('on', k === i); }); }, { passive: true });
  }
  var ultimoHash = location.hash;
  window.addEventListener('hashchange', function () {
    if (st.folha) fecharFolha();
    if (location.hash !== '#almoco') st.almFeito = null;
    var mudou = location.hash !== ultimoHash; ultimoHash = location.hash;
    render(); if (mudou) window.scrollTo(0, 0);
    if (location.hash === '#pedido') buscarVagas();
  });

  // volta do Mercado Pago (cartão): ?mp=ALM-0001 mostra a reserva de novo e confere o pagamento
  var mpVolta = qs.get('mp'), mpSalvo = S.get('dd_alm_cartao', null);
  if (mpVolta && mpSalvo && mpSalvo.feito && mpSalvo.feito.codigo === mpVolta && Date.now() - mpSalvo.ts < 3 * 3600000) {
    st.almFeito = mpSalvo.feito; st.almFeito.voltou = true;
    st.almFeito.recusado = /rejected|failure|null/.test(String(qs.get('collection_status') || qs.get('status') || ''));
    history.replaceState(null, '', location.pathname + '#almoco'); ultimoHash = '#almoco';
    acompanharPix(mpVolta, 15);
  }
  // links antigos: ?almoco abre o almoço; #kits, #bolos, #salgados, #festas e #retirada rolam até a seção
  if (qs.has('almoco') && location.hash !== '#almoco') { history.replaceState(null, '', location.pathname + location.search + '#almoco'); ultimoHash = '#almoco'; }
  var mapaAntigo = { '#kits': '#cat/kits', '#bolos': '#cat/bolos', '#salgados': '#cat/salgados', '#festas': '#cat/festas' };
  if (mapaAntigo[location.hash]) { history.replaceState(null, '', location.pathname + location.search + mapaAntigo[location.hash]); ultimoHash = location.hash; }
  render();
  abertura().then(tocarEntrada);
  reenviarFila(); buscarVagas();
  track('motor', 'acesso', { retorno: !!S.get('dd_visitou', false) }); S.set('dd_visitou', true);

  // almoço do dia vindo da planilha (no teste, ?demo=1 usa um cardápio de exemplo)
  (qs.get('demo') ? Promise.reject(new Error('demo')) : motorGet('site_almoco')).then(function (j) {
    if (!j || !j.ok) throw new Error((j && j.erro) || 'sem dados');
    st.AL = normalizarAlmoco(j);
  }).catch(function (e) {
    st.AL = (CF.modoTeste || qs.get('demo')) ? normalizarAlmoco(almocoDemo()) : { ok: false, erro: String(e.message || e) };
  }).then(function () {
    if (!st.AL.ok || !st.AL.aberto) st.alm.forma = 'pix';
    else if (!st.AL.formas.some(function (f) { return f.id === st.alm.forma; })) st.alm.forma = st.AL.formas[0].id;
    if (st.folha) return;
    if (!location.hash || location.hash === '#') atualizarBoxAlmoco(); else render();
  });
  // o box do almoço troca de versão sozinho às 7h e às 11h, sem recarregar
  setInterval(function () { var b = document.getElementById('alm-box'); if (b && b.dataset.estado !== estadoAlmoco()) atualizarBoxAlmoco(); }, 60000);
})();
