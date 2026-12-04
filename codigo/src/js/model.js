// Modelo de dados e cálculos: categorias, cartão de crédito, o caixa (entradas, saídas e saldo) e o planejamento.
import { monthDiff, isoDate, sum, pad, daysInMonth } from './util.js';
import { MERCHANTS } from './merchants.js';

// 3: "Metas" virou categoria principal de investimento (cada meta é uma subcategoria dela)
export const CORE_VERSION = 3;

// Categorias em dois níveis, como na planilha de orçamento doméstico do Cerbasi: grupos
// (Habitação/Moradia, Transporte, Saúde, Educação, Despesas pessoais, Lazer...) e itens.
// kw = palavras e estabelecimentos (separados por vírgula) usados na busca e na importação.
const C = (id, name, emoji, kind, parent, kw) => {
  const c = { id, name, emoji, kind };
  if (parent) c.parent = parent;
  if (kw) c.kw = kw;
  return c;
};
const D = 'despesa';
const R = 'receita';
const I = 'invest';

export const DEFAULT_CATS = [
  // grupos de gasto
  C('mercado', 'Mercado', '🛒', D, null, 'alimentacao, compras do mes'),
  C('comer', 'Comer fora', '🍔', D, null, 'refeicao'),
  C('transporte', 'Transporte', '🚗', D, null, 'locomocao'),
  C('moradia', 'Moradia', '🏠', D, null, 'casa, habitacao'),
  C('lazer', 'Lazer', '🎬', D, null, 'diversao, entretenimento'),
  C('pessoal', 'Pessoal', '👕', D, null, 'despesas pessoais'),
  C('saude', 'Saúde', '🩺', D, null, ''),
  C('educacao', 'Educação', '📚', D, null, 'estudo, ensino'),
  C('outros', 'Outros', '✨', D, null, 'eventuais, diversos'),
  C('dividas', 'Dívidas e tarifas', '🏦', D, null, 'servicos financeiros'),
  C('filhos', 'Filhos', '🧒', D, null, 'dependentes, criancas'),
  C('pets', 'Pets', '🐾', D, null, 'cachorro, gato'),
  // moradia (habitação)
  C('aluguel', 'Aluguel ou prestação', '🔑', D, 'moradia', 'aluguel, prestacao, financiamento imobiliario, imobiliaria'),
  C('condominio', 'Condomínio', '🏢', D, 'moradia', 'condominio'),
  C('iptu', 'IPTU', '🧾', D, 'moradia', 'iptu'),
  C('luz', 'Luz', '💡', D, 'moradia', 'energia, energia eletrica, enel, light, cemig, copel, coelba, celpe, cosern, energisa, cpfl, equatorial, neoenergia, eletropaulo, celesc, coelce, rge'),
  C('agua', 'Água', '🚿', D, 'moradia', 'agua, saneamento, sabesp, cedae, copasa, sanepar, embasa, compesa, caesb, cagece, casan, corsan, saneago, aguas'),
  C('gas', 'Gás', '🔥', D, 'moradia', 'comgas, naturgy, ultragaz, liquigas, supergasbras, botijao'),
  C('internet', 'Internet e telefone', '📶', D, 'moradia', 'internet, banda larga, fibra, vivo fibra, claro net, net servicos, oi fibra, tim live, brisanet, telefone fixo'),
  C('streaming', 'TV e streaming', '📺', D, 'moradia', 'tv por assinatura, streaming, netflix, spotify, disney, prime video, amazon prime, hbo, max, globoplay, youtube premium, youtube, deezer, apple com bill, paramount, crunchyroll, sky, star plus, telecine'),
  C('diarista', 'Diarista e faxina', '🧹', D, 'moradia', 'diarista, faxina, faxineira, empregada, domestica'),
  C('manut_casa', 'Manutenção da casa', '🔧', D, 'moradia', 'reparo, conserto, encanador, eletricista, reforma, material de construcao'),
  C('casa_itens', 'Casa e decoração', '🛋️', D, 'moradia', 'leroy merlin, telhanorte, tok stok, tok&stok, camicado, mobly, etna, utilidades'),
  // mercado
  C('supermercado', 'Supermercado', '🛍️', D, 'mercado', 'supermercado, supermercados, mercado, mercadinho, atacadista, carrefour, assai, atacadao, pao de acucar, extra hiper, mercado extra, sams club, zaffari, condor, angeloni, savegnago, guanabara, mateus, nordestao, hiper, minimercado, oba hortifruti, st marche, dia supermercado'),
  C('feira', 'Feira e hortifrúti', '🥕', D, 'mercado', 'feira, hortifruti, sacolao, verdurao, quitanda'),
  C('padaria', 'Padaria', '🥖', D, 'mercado', 'padaria, panificadora, panificacao'),
  C('acougue', 'Açougue', '🥩', D, 'mercado', 'acougue, casa de carnes, frigorifico'),
  // comer fora
  C('restaurante', 'Restaurante', '🍽️', D, 'comer', 'restaurante, churrascaria, pizzaria, lanchonete, hamburgueria, outback, madero, coco bambu, mcdonalds, mc donalds, burger king, bk brasil, subway, habibs, spoleto, giraffas, china in box, almoco, jantar'),
  C('delivery', 'Delivery', '🛵', D, 'comer', 'ifood, rappi, aiqfome, ze delivery, uber eats, 99food, james delivery, delivery'),
  C('lanche', 'Lanche e café', '☕', D, 'comer', 'cafe, cafeteria, starbucks, sorveteria, kopenhagen, cacau show, doceria, lanche, confeitaria'),
  C('bar', 'Bar', '🍺', D, 'comer', 'bar, boteco, choperia, pub, cervejaria'),
  // transporte
  C('combustivel', 'Combustível', '⛽', D, 'transporte', 'combustivel, gasolina, etanol, diesel, posto, auto posto, shell, petrobras, br mania, posto ipiranga, postos'),
  C('app_taxi', 'App e táxi', '🚕', D, 'transporte', 'uber, 99app, 99 tecnologia, 99pop, 99 taxi, cabify, indrive, taxi'),
  C('onibus', 'Ônibus e metrô', '🚌', D, 'transporte', 'onibus, metro, trem, bilhete unico, recarga transporte, sptrans, cptm, top transporte'),
  C('estacion', 'Estacionamento e pedágio', '🅿️', D, 'transporte', 'estacionamento, pedagio, estapar, zona azul, sem parar, conectcar, veloe, taggy, move mais'),
  C('manut_carro', 'Manutenção do carro', '🔩', D, 'transporte', 'oficina, mecanica, mecanico, pneu, pneus, auto pecas, autopecas, lava jato, lavagem, revisao'),
  C('seguro_carro', 'Seguro do carro', '🛡️', D, 'transporte', 'seguro auto, porto seguro, azul seguros, tokio marine, hdi seguros, allianz'),
  C('ipva', 'IPVA e licenciamento', '📄', D, 'transporte', 'ipva, detran, licenciamento'),
  C('parcela_carro', 'Parcela do carro', '🚙', D, 'transporte', 'financiamento veiculo, consorcio'),
  // saúde
  C('plano_saude', 'Plano de saúde', '🏥', D, 'saude', 'plano de saude, unimed, amil, bradesco saude, sulamerica, hapvida, notredame, intermedica, prevent senior, porto saude'),
  C('consultas', 'Consultas e exames', '🔬', D, 'saude', 'consulta, clinica, laboratorio, exame, fleury, dasa, lavoisier, delboni, hospital, medico'),
  C('dentista', 'Dentista', '🦷', D, 'saude', 'dentista, odonto, odontologia, ortodontia'),
  C('farmacia', 'Farmácia', '💊', D, 'saude', 'farmacia, drogaria, drogasil, droga raia, drogaraia, raia drogasil, pague menos, panvel, drogaria pacheco, drogarias pacheco, ultrafarma, drogaria araujo, farmacia nissei, sao joao farmacias, remedio'),
  C('terapia', 'Terapia', '🧠', D, 'saude', 'terapia, psicologo, psicologa, psicoterapia, psiquiatra'),
  // educação
  C('escola', 'Escola e faculdade', '🎓', D, 'educacao', 'escola, colegio, faculdade, universidade, mensalidade escolar'),
  C('cursos', 'Cursos e idiomas', '📝', D, 'educacao', 'curso, cursos, idiomas, ingles, udemy, alura, coursera, duolingo, hotmart'),
  C('livros', 'Livros e material', '✏️', D, 'educacao', 'livraria, livros, papelaria, kindle, saraiva'),
  C('matricula', 'Matrícula e material escolar', '🏫', D, 'educacao', 'matricula, material escolar, uniforme escolar'),
  // pessoal
  C('roupas', 'Roupas e calçados', '👟', D, 'pessoal', 'renner, riachuelo, c&a, zara, hering, centauro, netshoes, nike, adidas, arezzo, shein, lojas marisa, calcados, roupas'),
  C('beleza', 'Beleza e cabelo', '💇', D, 'pessoal', 'salao, cabeleireiro, barbearia, manicure, boticario, natura, sephora, estetica'),
  C('academia', 'Academia e esporte', '🏋️', D, 'pessoal', 'academia, smartfit, smart fit, bluefit, selfit, bodytech, gympass, wellhub, totalpass, crossfit'),
  C('celular', 'Celular', '📱', D, 'pessoal', 'celular, vivo, claro, tim, oi, recarga'),
  C('higiene', 'Higiene e cuidados', '🧼', D, 'pessoal', 'perfumaria, cosmeticos, higiene'),
  C('presentes', 'Presentes', '🎁', D, 'pessoal', 'presente, presentes'),
  // lazer
  C('passeios', 'Passeios e cinema', '🎟️', D, 'lazer', 'cinema, cinemark, kinoplex, cinepolis, ingresso com, sympla, eventim, ticketmaster, teatro, show, parque, museu'),
  C('viagens', 'Viagens', '✈️', D, 'lazer', 'viagem, hotel, hoteis, pousada, airbnb, booking, latam, gol linhas, voegol, azul linhas, decolar, 123milhas, passagem aerea, hurb'),
  C('hobbies', 'Hobbies', '🎨', D, 'lazer', 'hobby, artesanato'),
  C('jogos', 'Jogos e apps', '🎮', D, 'lazer', 'steam, playstation, psn, xbox, nintendo, google play, jogos'),
  C('festas', 'Festas', '🎉', D, 'lazer', 'festa, balada'),
  // dívidas e tarifas
  C('cartao', 'Juros e anuidade do cartão', '💳', D, 'dividas', 'anuidade, juros, encargos, iof, rotativo, juros de mora'),
  C('emprestimo', 'Empréstimo e financiamento', '📃', D, 'dividas', 'emprestimo, consignado, credito pessoal, financiamento, parcela emprestimo'),
  C('tarifas', 'Tarifas bancárias', '🏧', D, 'dividas', 'tarifa, tarifas, pacote de servicos, pacote servicos, tar pacote, tar mensal, cesta de servicos, cesta, manutencao de conta'),
  // filhos
  C('escola_filhos', 'Escola dos filhos', '🎒', D, 'filhos', 'creche, bercario, escolinha'),
  C('mesada', 'Mesada', '🐷', D, 'filhos', 'mesada'),
  C('baba', 'Babá e cuidados', '🍼', D, 'filhos', 'baba, fraldas'),
  C('brinquedos', 'Brinquedos', '🧸', D, 'filhos', 'brinquedos, ri happy, pbkids'),
  // pets
  C('racao', 'Ração e petiscos', '🦴', D, 'pets', 'petz, cobasi, petlove, racao'),
  C('veterinario', 'Veterinário', '🐶', D, 'pets', 'veterinario, veterinaria, clinica veterinaria'),
  C('banho_tosa', 'Banho e tosa', '🛁', D, 'pets', 'pet shop, petshop, banho e tosa'),
  // outros (eventuais)
  C('compras_online', 'Compras online', '📦', D, 'outros', 'shopee, mercado livre, mercadolivre, amazon, amazon br, magalu, magazine luiza, americanas, aliexpress, casas bahia, temu, kabum'),
  C('doacoes', 'Doações e dízimo', '🤲', D, 'outros', 'doacao, dizimo, oferta, igreja, vaquinha'),
  C('imprevistos', 'Imprevistos', '🧯', D, 'outros', 'imprevisto, emergencia'),
  C('saque', 'Saque em dinheiro', '💵', D, 'outros', 'saque, saque atm, saque 24h, banco24horas, saque banco 24 horas, saque caixa'),
  C('impostos', 'Impostos e taxas', '🏛️', D, 'outros', 'imposto, darf, gru, taxa'),
  // receitas
  C('salario', 'Salário', '💼', R, null, 'salario, folha, pagamento de salario, pgto salario, credito salario, remuneracao, proventos, vencimentos'),
  C('extra', 'Renda extra', '💸', R, null, 'renda extra'),
  C('outras_rec', 'Outras receitas', '💰', R, null, ''),
  C('freela', 'Freela e bicos', '🛠️', R, 'extra', 'freela, freelance, servico prestado, honorarios'),
  C('vendas', 'Vendas', '🏷️', R, 'extra', 'venda, vendas'),
  C('decimo', '13º salário', '🎄', R, 'outras_rec', 'decimo terceiro, 13o salario, 13 salario'),
  C('ferias_rec', 'Férias', '🏖️', R, 'outras_rec', 'ferias'),
  C('restituicao', 'Restituição do IR', '🧾', R, 'outras_rec', 'restituicao, irpf, imposto de renda'),
  C('rendimentos', 'Rendimentos', '📈', R, 'outras_rec', 'rendimento, rendimentos, rend pago, juros poupanca, dividendos, jcp'),
  C('reembolso', 'Reembolso', '↩️', R, 'outras_rec', 'reembolso, estorno, devolucao'),
  // guardar
  C('reserva', 'Reserva de emergência', '🛟', I, null, 'reserva, reserva de emergencia'),
  C('investir', 'Investimentos', '🌱', I, null, 'aplicacao, aplic, cdb, tesouro, lci, lca, rdb, fundo, poupanca, caixinha, cofrinho, porquinho, investimento'),
  C('previdencia', 'Previdência', '🧓', I, 'investir', 'previdencia, pgbl, vgbl'),
  C('sonhos', 'Metas', '🎯', I, null, 'meta, metas, sonho, sonhos, objetivo'),
];

/** Os 9 atalhos padrão da tela de lançar (o resto fica em “Mais”). */
export const DEFAULT_FAVS = ['mercado', 'comer', 'transporte', 'moradia', 'lazer', 'pessoal', 'saude', 'educacao', 'outros'];
export const MAX_FAVS = 9;

export function defaultCore() {
  return {
    v: CORE_VERSION,
    updatedAt: 0,
    settings: {
      onboarded: false,
      theme: 'auto',
      lastImport: null, // data da última importação de extrato ou fatura
      balanceStart: 0, // saldo de antes do primeiro lançamento (ajustável para bater com o banco)
      createdAt: isoDate(),
      favs: [...DEFAULT_FAVS],
    },
    cats: DEFAULT_CATS.map((c) => ({ ...c })),
    plan: [], // planejamento (ver occurs)
    rules: {}, // aprendizado da importação: { 'despesa:maria silva': 'diarista' }
    // pagamentos de fatura vistos no extrato antes de a fatura estar no app: [{ id, d, v, fp }] (a fatura importada
    // depois fica paga com eles)
    fatPend: [],
    // cartões de crédito: [{ id, name, close (dia do fechamento), due (dia do vencimento) }]
    cards: [],
    // faturas pagas: { 'cartão@AAAA-MM-DD (vencimento)': { d (dia do pagamento), v (quanto foi pago) } }
    fatPaid: {},
  };
}

export const emptyState = () => ({ core: defaultCore(), months: {} });

// Itens criados pelo assistente na versão 1 → subcategorias novas.
const TEMPLATE_REMAP = {
  'Aluguel ou prestação': 'aluguel',
  Condomínio: 'condominio',
  Luz: 'luz',
  Água: 'agua',
  'Internet / TV': 'internet',
  Celular: 'celular',
  'Plano de saúde': 'plano_saude',
  'Escola / faculdade': 'escola',
  Academia: 'academia',
  'Streaming e assinaturas': 'streaming',
  'Parcela do carro': 'parcela_carro',
  'Empréstimo / financiamento': 'emprestimo',
  IPVA: 'ipva',
  IPTU: 'iptu',
  'Matrícula e material escolar': 'matricula',
  'Seguro do carro': 'seguro_carro',
  'Presentes de fim de ano': 'presentes',
  'Viagem de férias': 'viagens',
  '13º salário (1ª parcela)': 'decimo',
  '13º salário (2ª parcela)': 'decimo',
  '1/3 de férias': 'ferias_rec',
};

/** Atualiza dados antigos. Devolve true se mudou algo que precisa ser salvo. */
export function migrateCore(core) {
  let changed = false;
  const from = core.v || 1;
  const old = from < CORE_VERSION;
  for (const d of DEFAULT_CATS) {
    const c = core.cats.find((x) => x.id === d.id);
    if (!c) {
      core.cats.push({ ...d });
      changed = true;
    } else if (old && !c.custom) {
      Object.assign(c, { name: d.name, emoji: d.emoji, kind: d.kind, kw: d.kw });
      if (d.parent) c.parent = d.parent;
      else delete c.parent;
    }
  }
  if (old) {
    if (from < 2) {
      const parentOf = Object.fromEntries(DEFAULT_CATS.map((c) => [c.id, c.parent || null]));
      for (const l of core.plan || []) {
        const to = TEMPLATE_REMAP[l.name];
        if (to && parentOf[to] === l.cat) l.cat = to;
      }
    }
    core.v = CORE_VERSION;
    changed = true;
  }
  if (!Array.isArray(core.settings.favs)) {
    core.settings.favs = [...DEFAULT_FAVS];
    changed = true;
  }
  if (!core.rules || typeof core.rules !== 'object') core.rules = {};
  return changed;
}

// ---------- categorias ----------
export const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export function catById(S, id) {
  return S.core.cats.find((c) => c.id === id) || { id, name: 'Sem categoria', emoji: '•', kind: 'despesa' };
}
export function groupId(S, id) {
  const c = S.core.cats.find((x) => x.id === id);
  return c && c.parent ? c.parent : id;
}
export const groupsOf = (S, kind) => S.core.cats.filter((c) => c.kind === kind && !c.parent && !c.hidden);
export const subsOf = (S, gid) => S.core.cats.filter((c) => c.parent === gid && !c.hidden);
/** Categoria com o mesmo nome (sem acento e sem maiúsculas). parent: undefined = qualquer lugar; null = só grupos. */
export function catByName(S, kind, name, parent) {
  const n = norm(name).replace(/\s+/g, ' ').trim();
  return S.core.cats.find((c) => c.kind === kind && !c.hidden && (parent === undefined || (c.parent || null) === parent) && norm(c.name).replace(/\s+/g, ' ').trim() === n) || null;
}
export function catPath(S, id) {
  const c = catById(S, id);
  return c.parent ? `${catById(S, c.parent).name} › ${c.name}` : c.name;
}
/** Grupos e seus itens, na ordem para listar. */
export function catTree(S, kind) {
  return groupsOf(S, kind).map((g) => ({ g, subs: subsOf(S, g.id) }));
}

/** Atalhos da tela de lançar: tudo, se couber; senão os favoritos + “Mais”. */
export function quickCats(S, kind) {
  const all = catTree(S, kind).flatMap(({ g, subs }) => [g, ...subs]);
  if (all.length <= 10) return { list: all, more: false };
  const favs = (S.core.settings.favs || DEFAULT_FAVS).map((id) => all.find((c) => c.id === id)).filter(Boolean).slice(0, MAX_FAVS);
  return { list: favs, more: true };
}

const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'com', 'para', 'por', 'ou', 'a', 'o']);

export function searchCats(S, kind, q) {
  const words = norm(q)
    .split(/[^a-z0-9&]+/)
    .filter((w) => w && !STOP.has(w));
  if (!words.length) return [];
  const res = [];
  for (const c of S.core.cats) {
    if (c.kind !== kind || c.hidden) continue;
    const name = norm(c.name);
    const kws = norm(`${c.kw || ''},${(MERCHANTS[c.id] || '').replace(/[*!]/g, '')}`).split(',').map((k) => k.trim()).filter(Boolean);
    const g = c.parent ? norm(catById(S, c.parent).name) : '';
    let score = 0;
    for (const w of words) {
      if (name.startsWith(w) || name.includes(' ' + w)) score += 4;
      else if (name.includes(w)) score += 3;
      else if (kws.some((k) => k === w || k.startsWith(w) || k.includes(' ' + w))) score += 2;
      else if (g.includes(w)) score += 1;
      else {
        score = -1;
        break;
      }
    }
    if (score > 0) res.push({ c, score: score + (c.parent ? 0.1 : 0) });
  }
  return res
    .sort((a, b) => b.score - a.score)
    .slice(0, 14)
    .map((r) => r.c);
}

/** Índice de frases (nomes + palavras-chave + estabelecimentos conhecidos) para reconhecer descrições. */
export function buildMatcher(S) {
  const list = [];
  const seen = new Map(); // `${categoria}|${frase}|${prefixo}` → item da lista
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const add = (p, c, prefix, boost = 0) => {
    if (p.length < 2) return;
    const key = `${c.id}|${p}|${prefix}`;
    const len = p.length + boost;
    const old = seen.get(key);
    if (old) {
      // frase repetida: fica o peso maior (o Delivery já tem "ifood" nas palavras-chave, e o "ifood!" dos
      // estabelecimentos ainda precisa vencer "pizzaria" e "restaurante")
      old.len = Math.max(old.len, len);
      return;
    }
    const body = esc(p).replace(/\s+/g, '[^a-z0-9&]+');
    // "termo*" pega o começo de palavra (abreviações de fatura); os outros pegam a palavra inteira (plural com s).
    // Número colado no fim vale ("RAIA123", "RENNER512").
    const re = new RegExp(prefix ? `(^|[^a-z0-9&])${body}` : `(^|[^a-z0-9&])${body}s?($|[^a-z&])`);
    const m = { re, len, cat: c.id, kind: c.kind, sub: !!c.parent };
    seen.set(key, m);
    list.push(m);
  };
  const visible = new Map();
  for (const c of S.core.cats) {
    if (c.hidden) continue;
    visible.set(c.id, c);
    add(norm(c.name), c, false);
    for (const p of (c.kw || '').split(',')) add(norm(p).trim(), c, false);
  }
  for (const [id, str] of Object.entries(MERCHANTS)) {
    // categoria escondida ou apagada: o estabelecimento vai para o grupo dela
    let c = visible.get(id);
    if (!c) {
      const d = DEFAULT_CATS.find((x) => x.id === id);
      c = d && d.parent ? visible.get(d.parent) : null;
    }
    if (!c) continue;
    for (const raw of str.split(',')) {
      // "termo!" = vale mais que qualquer outra palavra da descrição ("IFD*BURGER" é delivery, não restaurante)
      const t = raw.trim().replace(/!$/, '');
      const boost = raw.trim().endsWith('!') ? 30 : 0;
      if (t.endsWith('*')) add(t.slice(0, -1), c, true, boost);
      else add(t, c, false, boost);
    }
  }
  return list;
}

export function kwMatch(matcher, kind, text) {
  const n = norm(text);
  let best = null;
  for (const m of matcher) {
    if (m.kind !== kind || !m.re.test(n)) continue;
    if (!best || m.len > best.len || (m.len === best.len && m.sub && !best.sub)) best = m;
  }
  return best ? best.cat : null;
}

/** Sugere categoria pela descrição digitada: histórico primeiro, depois palavras-chave. */
export function suggestCat(S, kind, note, matcher) {
  const n = norm(note).trim();
  if (n.length < 3) return null;
  const mks = Object.keys(S.months).sort().slice(-6).reverse();
  for (const mk of mks) {
    const t = S.months[mk].tx
      .slice()
      .reverse()
      .find((x) => x.k === kind && x.n && !x.ap && !x.p && norm(x.n).trim() === n);
    if (t) return t.c;
  }
  return kwMatch(matcher || buildMatcher(S), kind, n);
}


// ---------- lançamentos ----------
// Lançamento: { id, d (dia em que o dinheiro entrou ou saiu), v (centavos), k: 'receita' | 'despesa' | 'invest', c
//   (categoria), n? (descrição), im? (importado), fp? (marca da importação) }. Investimento conta como saída; o resgate
//   vem como investimento negativo (o dinheiro volta para a conta). Compra no cartão: veja abaixo.

/** Efeito no saldo: entrada soma, saída tira (estorno e resgate vêm negativos e invertem). */
export const signed = (t) => (t.k === 'receita' ? t.v : -t.v);

// ---------- cartão de crédito em regime de caixa ----------
// A compra no cartão conta quando a fatura é paga: o lançamento leva card (o cartão), buy (a data da compra), fat (o
// vencimento da fatura em que ela cai) e d (no regime de caixa, o dia em que o dinheiro sai: o vencimento, enquanto a
// fatura não é paga; o dia do pagamento, depois). Até a fatura ser paga, a compra entra no que ainda vai sair, não no
// realizado. Pagou só parte: o resto vai para a próxima fatura (lançamentos com rot: 'out' nesta e 'in' na próxima).

const isoOf = (y, m, d) => {
  const t = y * 12 + (m - 1);
  const yy = Math.floor(t / 12);
  const mm = (t % 12) + 1;
  return `${yy}-${pad(mm)}-${pad(Math.min(d, daysInMonth(`${yy}-${pad(mm)}`)))}`;
};

export const cardById = (S, id) => (S.core.cards || []).find((c) => c.id === id) || null;

/** Vencimento da fatura em que cai uma compra feita em buy: a partir do dia do fechamento, ela vai para a fatura seguinte. */
export function dueFor(card, buy) {
  const [y, m, d] = buy.split('-').map(Number);
  const cm = d >= card.close ? m + 1 : m; // mês em que esta fatura fecha
  return isoOf(y, card.due > card.close ? cm : cm + 1, card.due);
}

/** Vencimento da fatura seguinte (mesmo cartão). */
export function nextDue(card, fat) {
  const [y, m] = fat.split('-').map(Number);
  return isoOf(y, m + 1, card ? card.due : +fat.slice(8, 10));
}

export const fatKey = (card, fat) => `${card}@${fat}`;
export const fatPaidRec = (S, card, fat) => (S.core.fatPaid || {})[fatKey(card, fat)] || null;
/** O lançamento já saiu do bolso? Só não saiu a compra no cartão de uma fatura ainda não paga. */
export const cashed = (S, t) => !t.card || !t.fat || !!fatPaidRec(S, t.card, t.fat);

/** Faturas de todos os cartões: `${cartão}@${vencimento}` → { key, card, fat, total, n, txs: [{ t, mk }], paid }. */
export function faturaIndex(S) {
  const idx = new Map();
  for (const mk in S.months)
    for (const t of S.months[mk].tx) {
      if (!t.card || !t.fat) continue;
      const k = fatKey(t.card, t.fat);
      let f = idx.get(k);
      if (!f) idx.set(k, (f = { key: k, card: t.card, fat: t.fat, total: 0, n: 0, txs: [] }));
      f.total += t.v;
      if (!t.rot) f.n++;
      f.txs.push({ t, mk });
    }
  for (const f of idx.values()) f.paid = fatPaidRec(S, f.card, f.fat);
  return [...idx.values()].sort((a, b) => a.fat.localeCompare(b.fat));
}

/**
 * Cada lançamento fica no mês da data dele (versões antigas deixavam alguns no mês de uma conta do plano). Devolve os
 * meses que mudaram, para salvar.
 */
export function cashMigrate(S) {
  const changed = new Set();
  for (const mk of Object.keys(S.months)) {
    const b = S.months[mk];
    const move = b.tx.filter((t) => t.d && t.d.slice(0, 7) !== mk);
    if (!move.length) continue;
    b.tx = b.tx.filter((t) => !move.includes(t));
    changed.add(mk);
    for (const t of move) {
      const dm = t.d.slice(0, 7);
      (S.months[dm] ||= { updatedAt: 0, tx: [] }).tx.push(t);
      changed.add(dm);
    }
  }
  return [...changed];
}

// ---------- fluxo de caixa ----------

/** Saldo da conta: o saldo inicial mais tudo o que já entrou e saiu (a compra no cartão sai quando a fatura é paga). */
export function saldo(S) {
  let s = S.core.settings.balanceStart || 0;
  for (const mk in S.months) for (const t of S.months[mk].tx) if (cashed(S, t)) s += signed(t);
  return s;
}

const byNewest = (a, b) => (b.t || 0) - (a.t || 0) || String(b.id).localeCompare(String(a.id));

/**
 * O mês no caixa, como no extrato do banco. Compras de uma fatura paga viram uma linha só (a fatura), no dia do
 * pagamento. Devolve { entradas, saidas, start (saldo antes do mês), end (saldo no fim dele), days: [{ d, rows, end
 * (saldo no fim do dia) }] }, do dia mais recente para o mais antigo. Linha: { tx: { t, mk } } ou { fat: { key, card,
 * fat, v, n } }; v = efeito no saldo.
 */
export function monthFlow(S, mk) {
  let start = S.core.settings.balanceStart || 0;
  const rows = [];
  const fats = new Map();
  for (const m in S.months)
    for (const t of S.months[m].tx) {
      if (!cashed(S, t)) continue;
      const tm = t.d.slice(0, 7);
      if (tm < mk) start += signed(t);
      if (tm !== mk) continue;
      if (t.card && t.fat) {
        const key = `${fatKey(t.card, t.fat)}|${t.d}`;
        let r = fats.get(key);
        if (!r) {
          fats.set(key, (r = { d: t.d, v: 0, t: 0, fat: { key: fatKey(t.card, t.fat), card: t.card, fat: t.fat, v: 0, n: 0 } }));
          rows.push(r);
        }
        r.v += signed(t);
        r.fat.v += t.v;
        if (!t.rot) r.fat.n++;
        r.t = Math.max(r.t, t.t || 0);
      } else rows.push({ d: t.d, v: signed(t), t: t.t || 0, id: t.id, tx: { t, mk: m } });
    }
  let entradas = 0;
  let saidas = 0;
  const byDay = new Map();
  for (const r of rows) {
    if (r.v >= 0) entradas += r.v;
    else saidas -= r.v;
    (byDay.get(r.d) || byDay.set(r.d, []).get(r.d)).push(r);
  }
  let bal = start;
  const days = [...byDay.keys()].sort().map((d) => {
    const list = byDay.get(d).sort(byNewest);
    bal += sum(list, (r) => r.v);
    return { d, rows: list, end: bal };
  });
  return { mk, entradas, saidas, start, end: bal, days: days.reverse() };
}

/**
 * Faturas ainda não pagas que aparecem no mês mk do caixa. No mês atual: as vencidas, as que vencem nele e a que está
 * aberta (a que recebe as compras de hoje) de cada cartão. Num mês seguinte: as que vencem nele.
 */
export function faturasAPagar(S, mk, today = isoDate()) {
  const cm = today.slice(0, 7);
  if (mk < cm) return [];
  return faturaIndex(S).filter((f) => {
    if (f.paid || !f.total) return false;
    if (mk > cm) return f.fat.slice(0, 7) === mk;
    const card = cardById(S, f.card);
    return f.fat.slice(0, 7) <= cm || (card && f.fat <= dueFor(card, today));
  });
}

// ---------- planejamento ----------
// Item: { id, name, kind: 'receita' (a receber) | 'despesa' ou 'invest' (a gastar), amount (centavos), rec: 'mensal' |
//   'anual' | 'parcelas' | 'unico', start: 'AAAA-MM', end?, months?: [1..12] (anual), count? (parcelas), over?: {
//   'AAAA-MM': valor só naquele mês (0 = não tem naquele mês) }, pfrom? (parcelas pagas antes, quando continua outro
//   item), cat? }. Não se liga aos lançamentos: é o plano.

export function occurs(l, mk) {
  if (!l || !l.amount) return false;
  if (l.over && l.over[mk] === 0) return false;
  const start = l.start || '2000-01';
  switch (l.rec) {
    case 'mensal':
      return mk >= start && (!l.end || mk <= l.end);
    case 'anual':
      return mk >= start && (!l.end || mk <= l.end) && (l.months || []).includes(+mk.slice(5, 7));
    case 'parcelas': {
      const d = monthDiff(start, mk);
      return d >= 0 && d < (l.count || 1);
    }
    case 'unico':
      return mk === start;
    default:
      return false;
  }
}

/** Parcela n de total no mês mk (pfrom: parcelas antes deste item, quando ele continua outro). */
export function parcelaOf(l, mk) {
  if (l.rec !== 'parcelas') return null;
  const before = l.pfrom || 0;
  return { n: monthDiff(l.start, mk) + 1 + before, total: (l.count || 1) + before };
}

/** Repete em outros meses (mudar o valor pergunta: só neste mês ou deste em diante). */
export const repeats = (l) => l.rec === 'mensal' || l.rec === 'anual' || (l.rec === 'parcelas' && (l.count || 1) > 1);

/**
 * O mês no planejamento: { receber: [{ l, v }], gastar: [{ l, v }], totR, totG, sobra }, do maior valor para o menor.
 * Versões antigas mandavam o resto de uma conta paga em parte para o mês seguinte (item com rest): ele sai do mês de
 * origem, para não contar duas vezes.
 */
export function planMonth(S, mk) {
  const out = new Map();
  for (const r of S.core.plan) if (r.rest && r.amount) out.set(`${r.rest.line}@${r.rest.mk}`, (out.get(`${r.rest.line}@${r.rest.mk}`) || 0) + r.amount);
  const items = [];
  for (const l of S.core.plan) {
    if (!occurs(l, mk)) continue;
    const base = l.over && l.over[mk] != null ? l.over[mk] : l.amount;
    const v = Math.max(0, base - (out.get(`${l.id}@${mk}`) || 0));
    if (v > 0) items.push({ l, v });
  }
  const order = (a, b) => b.v - a.v || a.l.name.localeCompare(b.l.name);
  const receber = items.filter((x) => x.l.kind === 'receita').sort(order);
  const gastar = items.filter((x) => x.l.kind !== 'receita').sort(order);
  const totR = sum(receber, (x) => x.v);
  const totG = sum(gastar, (x) => x.v);
  return { mk, receber, gastar, totR, totG, sobra: totR - totG };
}
