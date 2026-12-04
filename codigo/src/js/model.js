// Modelo de dados e cálculos do plano (projeção) e do mês (previsto x realizado).
import { addMonths, monthDiff, isoDate, sum, monthShortYear, listPT, MES_CURTO, pad, daysInMonth } from './util.js';
import { MERCHANTS } from './merchants.js';

export const KIND_LABEL = { despesa: 'Gasto', receita: 'Receita', invest: 'Investimento' };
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
      name: '',
      onboarded: false,
      checkinDay: 0, // 0 = domingo (Date.getDay)
      theme: 'auto',
      reserveStart: 0, // quanto já havia na reserva antes do app
      reserveGoalMonths: 6,
      investStart: 0, // quanto já havia em outros investimentos (fora a reserva e as metas)
      lastImport: null, // data da última importação de extrato/fatura (o hábito principal)
      balanceStart: 0, // saldo de antes do primeiro mês (ajustável para bater com o banco)
      createdAt: isoDate(),
      favs: [...DEFAULT_FAVS],
      planSkip: [], // “Conferir o plano”: sugestões que a pessoa disse que não tem (ids de PLAN_CHECKS)
      dupSkip: [], // conciliar no mês: pares (conta do plano | lançamento do extrato) que a pessoa disse que não são
    },
    cats: DEFAULT_CATS.map((c) => ({ ...c })),
    plan: [],
    // metas: { id, name, emoji, target, due:'YYYY-MM', saved0, cat, line, created, done? }
    goals: [],
    rules: {}, // aprendizado da importação: { 'despesa:maria silva': 'diarista' }
    autoSkip: {}, // contas automáticas desmarcadas: { 'linhaId@YYYY-MM': 1 }
    lateSkip: {}, // contas vencidas de meses anteriores que a pessoa disse que não vai pagar ou receber: { 'linhaId@YYYY-MM': 1 }
    closes: {}, // fechamento do mês: como foi coberto o que faltou (ver CLOSE_HOW)
    // pagamentos de fatura vistos no extrato antes de a fatura estar no app: [{ id, d, v, fp }] (a fatura importada
    // depois fica paga com eles)
    fatPend: [],
    // cartões de crédito: [{ id, name, close (dia do fechamento), due (dia do vencimento) }]
    cards: [],
    // faturas pagas: { 'cartão@AAAA-MM-DD (vencimento)': { d (dia do pagamento), v (quanto foi pago) } }
    fatPaid: {},
    game: {
      xp: 0,
      badges: {},
      weeks: {}, // { 'YYYY-MM-DD'(segunda): { e: lançamentos, c: 1 se fez check-in } }
      xpDays: {},
      bestStreak: 0,
      lastActive: null,
      monthsClosed: {},
      paidMonths: {},
      billsDone: {},
      totalTx: 0,
    },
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
  if (!Array.isArray(core.goals)) {
    core.goals = [];
    changed = true;
  }
  if (!Array.isArray(core.settings.favs)) {
    core.settings.favs = [...DEFAULT_FAVS];
    changed = true;
  }
  if (!core.rules || typeof core.rules !== 'object') core.rules = {};
  if (!core.autoSkip || typeof core.autoSkip !== 'object') core.autoSkip = {};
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

// ---------- plano ----------
// Linha do plano: { id, name, kind, cat, amount(centavos), type:'conta'|'verba',
//   rec:'mensal'|'anual'|'parcelas'|'unico', start:'YYYY-MM', end?, months?:[1..12], count?, day?, auto? }

export function occurs(l, mk) {
  if (!l || !l.amount) return false;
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

export function parcelaOf(l, mk) {
  if (l.rec !== 'parcelas') return null;
  return { n: monthDiff(l.start, mk) + 1, total: l.count };
}

export const txOf = (S, mk) => (S.months[mk] && S.months[mk].tx) || [];

/** Item do plano que é a fatura do cartão (o que não se paga dela vira rotativo no banco). */
export const isCardBill = (l) => l.kind === 'despesa' && (l.cat === 'cartao' || /\b(fatura|cartao)\b/.test(norm(l.name)));

/**
 * O resto de uma conta paga em parte sai do mês dela e vai para o seguinte (o item “· resto de nov”). Mapa
 * `${id do item}@${mês}` → quanto saiu, para cada item contar só uma vez: a fatura de 5.000 paga com 2.500 conta
 * 2.500 em novembro e 2.500 em dezembro (não 5.000 em novembro e mais 2.500 em dezembro).
 */
export function restsOut(S) {
  const out = new Map();
  for (const r of S.core.plan) {
    if (!r.rest || !r.amount) continue;
    const k = `${r.rest.line}@${r.rest.mk}`;
    out.set(k, (out.get(k) || 0) + r.amount);
  }
  return out;
}

/** Quanto o item do plano conta no mês mk: o previsto, menos o resto que foi para o mês seguinte. */
export function amountIn(l, mk, out) {
  const r = out.get(`${l.id}@${mk}`);
  return r ? Math.max(0, l.amount - r) : l.amount;
}

// palavras do nome que identificam uma conta (“Aluguel”, “Salário Empresa X”), sem as genéricas
const BILL_STOP = new Set(['resto', 'pagamento', 'pagto', 'compra', 'conta', 'contas', 'parcela', 'parcelas', 'boleto', 'debito', 'credito', 'transferencia', 'enviado', 'enviada', 'recebido', 'recebida', 'mensal', 'estimativa']);
const billToks = (s) => norm(s || '').split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !STOP.has(w) && !BILL_STOP.has(w));

/**
 * Regime de caixa: todo lançamento fica no mês da data dele (quando o dinheiro entrou ou saiu). O que paga a conta de
 * outro mês (a prestação de novembro paga em 5 de dezembro, o aluguel de dezembro pago em 30 de novembro) leva pm = o mês
 * da conta. Índice `${item}@${mês da conta}` → [{ t, mk (mês do lançamento) }].
 */
export function payIndex(S) {
  const idx = new Map();
  for (const mk in S.months)
    for (const t of S.months[mk].tx) {
      if (!t.p) continue;
      const k = `${t.p}@${t.pm || mk}`;
      (idx.get(k) || idx.set(k, []).get(k)).push({ t, mk });
    }
  return idx;
}

/** O pagamento da conta (item lineId) do mês mk, onde quer que ele esteja: { t, mk } ou null. */
export function billPay(S, lineId, mk, idx = payIndex(S)) {
  const a = idx.get(`${lineId}@${mk}`);
  return a ? a[0] : null;
}

/**
 * Lançamentos sem ligação com o plano que parecem pagar uma conta em aberto do mês (lançados pelo “+” em vez do
 * “Paguei”, ou do extrato sem conciliar): do mesmo tipo, com valor parecido (até 40% de diferença, ou R$ 1) e na mesma
 * categoria da conta (sem dia a dia nela) ou com o mesmo nome. Só a data perto do vencimento não basta: um gasto
 * pequeno da mesma categoria não paga a conta. Não é certeza: o app mostra a conta como “parece paga” e pede para
 * confirmar; “Não é” (settings.presumeSkip) tira o par. Devolve { byLine: id → [lançamentos], asBill: Set }.
 */
function presume(S, mk, lines, txs, amt, isPaid) {
  const skip = new Set(S.core.settings.presumeSkip || []);
  const verbaCats = new Set(lines.filter((l) => l.type === 'verba').map((l) => l.cat));
  const open = lines.filter((l) => l.type !== 'verba' && !isPaid(l));
  const byLine = new Map();
  const asBill = new Set();
  if (!open.length) return { byLine, asBill };
  for (const t of txs) {
    if (t.p || !(t.v > 0) || verbaCats.has(t.c)) continue;
    const tk = billToks(t.n);
    const near = (l) => Math.abs(amt(l) - t.v) <= Math.max(100, amt(l) * 0.4);
    const named = (l) => tk.length > 0 && billToks(l.name).some((w) => tk.includes(w));
    const cands = open.filter((l) => l.kind === t.k && !skip.has(`${l.id}@${mk}|${t.id}`) && near(l) && (l.cat === t.c || named(l)));
    if (!cands.length) continue;
    cands.sort((a, b) => (a.cat === t.c ? 0 : 1) - (b.cat === t.c ? 0 : 1) || Math.abs(amt(a) - t.v) - Math.abs(amt(b) - t.v));
    const id = cands[0].id;
    (byLine.get(id) || byLine.set(id, []).get(id)).push(t);
    asBill.add(t);
  }
  return { byLine, asBill };
}

/** Os lançamentos que parecem pagar a conta lineId do mês mk (ainda sem confirmar). */
export function guessFor(S, lineId, mk) {
  const lines = S.core.plan.filter((l) => occurs(l, mk));
  const out = restsOut(S);
  const idx = payIndex(S);
  return presume(S, mk, lines, txOf(S, mk), (l) => amountIn(l, mk, out), (l) => idx.has(`${l.id}@${mk}`)).byLine.get(lineId) || [];
}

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
      if (t.rot !== 'out') f.n++;
      f.txs.push({ t, mk });
    }
  for (const f of idx.values()) f.paid = fatPaidRec(S, f.card, f.fat);
  return [...idx.values()].sort((a, b) => a.fat.localeCompare(b.fat));
}

/** Previsto x realizado de um mês (por grupo em byCat; por item em bySub). */
export function monthCalc(S, mk) {
  const lines = S.core.plan.filter((l) => occurs(l, mk));
  const txs = txOf(S, mk);
  const parent = {};
  for (const c of S.core.cats) parent[c.id] = c.parent || c.id;
  const gid = (id) => parent[id] || id;
  const prev = { receita: 0, despesa: 0, invest: 0 };
  const real = { receita: 0, despesa: 0, invest: 0 };
  const byCat = {};
  const bySub = {};
  // por grupo: open = o que ainda falta pagar ou receber das contas (pelo previsto); verba = o previsto do dia a dia;
  // paid = o que foi pago ou recebido neste mês por conta do plano (de qualquer mês); free = o resto do realizado
  // (dia a dia e o que não estava no plano)
  const slot = (map, id, kind) => (map[id] ||= { id, kind, prev: 0, real: 0, n: 0, open: 0, verba: 0, paid: 0, free: 0 });
  const out = restsOut(S);
  const amt = new Map(lines.map((l) => [l.id, amountIn(l, mk, out)]));
  // conta paga: por um lançamento deste mês ou de outro (regime de caixa: o dinheiro saiu quando saiu)
  const idx = payIndex(S);
  const payOf = (l) => (idx.get(`${l.id}@${mk}`) || [])[0] || null;
  const paidIds = new Set(lines.filter((l) => payOf(l)).map((l) => l.id));
  // o que parece pagar uma conta em aberto conta como pagamento dela (sem contar duas vezes) até a pessoa dizer que
  // não é; como não foi confirmado, a conta ainda conta pelo previsto, se for maior (pode ter sido só uma parte)
  const { byLine: guesses, asBill } = presume(S, mk, lines, txs, (l) => amt.get(l.id), (l) => paidIds.has(l.id));
  const presumed = new Map([...guesses].map(([id, ts]) => [id, sum(ts, (t) => t.v)]));
  for (const l of lines) {
    const v = amt.get(l.id);
    prev[l.kind] += v;
    const b = slot(byCat, gid(l.cat), l.kind);
    b.prev += v;
    if (l.type === 'verba') b.verba += v;
    else if (!paidIds.has(l.id)) {
      const got = presumed.get(l.id) || 0;
      b.paid += got;
      b.open += Math.max(0, v - got);
    }
    slot(bySub, l.cat, l.kind).prev += v;
  }
  for (const t of txs) {
    // compra no cartão de fatura ainda não paga: ainda não saiu (fica fora do realizado), mas vai sair neste mês
    const cash = cashed(S, t);
    if (cash) real[t.k] += t.v;
    const b = slot(byCat, gid(t.c), t.k);
    if (cash) b.real += t.v;
    else b.card = (b.card || 0) + t.v;
    b.n++;
    // ligado a uma conta (deste mês ou de outro): é o que saiu ou entrou de fato neste mês
    if (t.p) b.paid += t.v;
    else if (!asBill.has(t)) b.free += t.v;
    const s = slot(bySub, t.c, t.k);
    if (cash) s.real += t.v;
    s.n++;
  }
  const bills = lines
    .filter((l) => l.type !== 'verba')
    .map((l) => {
      const pay = payOf(l);
      return { line: l, tx: pay ? pay.t : null, txMk: pay ? pay.mk : null, guess: pay ? null : guesses.get(l.id) || null };
    })
    .sort((a, b) => !!a.tx - !!b.tx || (a.line.day || 99) - (b.line.day || 99) || a.line.name.localeCompare(b.line.name));

  // Projeção do fim do mês, grupo a grupo: o que já aconteceu mais o que ainda falta acontecer pelo plano. Contas
  // pagas contam pelo valor pago; as em aberto, pelo previsto; o dia a dia, pelo previsto ou pelo gasto, o que for
  // maior. O gasto a mais no dia a dia (ou fora do plano) não “some” dentro de uma conta que ainda vai ser paga: pagar
  // ou receber exatamente o previsto não muda a projeção. Conta deste mês paga noutro mês não entra aqui: o dinheiro
  // saiu (ou entrou) naquele mês.
  const exp = { receita: 0, despesa: 0, invest: 0 };
  for (const b of Object.values(byCat)) {
    b.exp = b.paid + b.open + (b.verba > 0 ? Math.max(b.verba, b.free) : b.free);
    exp[b.kind] += b.exp;
  }
  // mês atual: as contas dos meses anteriores que ficaram sem pagar (ou sem receber) continuam valendo. Elas não
  // somem quando o mês vira: entram no que ainda vai sair (ou entrar) neste mês, até serem pagas (o pagamento entra
  // neste mês) ou dispensadas. As que parecem pagas por um lançamento daquele mês só pedem confirmação.
  const late = mk === isoDate().slice(0, 7) ? lateBills(S, mk, idx) : [];
  for (const x of late) if (!x.guess) exp[x.line.kind] += x.v;
  // faturas do cartão: as deste mês (pagas ou não) e, no mês atual, as de meses anteriores ainda não pagas (vencidas:
  // as compras delas ficaram fora do realizado daquele mês e ainda vão sair)
  const allFat = faturaIndex(S);
  const faturas = allFat.filter((f) => f.fat.slice(0, 7) === mk);
  const lateFat = mk === isoDate().slice(0, 7) ? allFat.filter((f) => !f.paid && f.fat.slice(0, 7) < mk) : [];
  for (const f of lateFat) exp.despesa += f.total;

  return {
    mk,
    lines,
    txs,
    prev,
    real,
    byCat,
    bySub,
    bills,
    late,
    presumed,
    faturas,
    lateFat,
    exp,
    saldoPrev: prev.receita - prev.despesa - prev.invest,
    saldoReal: real.receita - real.despesa - real.invest,
    saldoExp: exp.receita - exp.despesa - exp.invest,
  };
}

/**
 * Contas e receitas do plano de meses anteriores (desde que o app começou a ser usado, sem limite de tempo: dívida não
 * prescreve sozinha) sem pagamento ligado a elas, nem dispensadas (“Não vou pagar”, em core.lateSkip). Guardar
 * (investimento) e verbas ficam de fora: não pagar não vira dívida. guess: lançamentos daquele mês que parecem ser o
 * pagamento (falta confirmar). Devolve [{ line, mk, v, guess }].
 */
export function lateBills(S, cm = isoDate().slice(0, 7), idx = payIndex(S)) {
  const first = Object.keys(S.months).sort()[0];
  const since = (S.core.settings.createdAt || '').slice(0, 7) || first || cm;
  const skip = S.core.lateSkip || {};
  const out = restsOut(S);
  const res = [];
  for (let m = since, n = 0; m < cm && n < 240; m = addMonths(m, 1), n++) {
    const lines = S.core.plan.filter((l) => occurs(l, m));
    const due = lines.filter((l) => l.type !== 'verba' && l.kind !== 'invest' && !skip[`${l.id}@${m}`] && !idx.has(`${l.id}@${m}`) && amountIn(l, m, out) > 0);
    if (!due.length) continue;
    const { byLine } = presume(S, m, lines, txOf(S, m), (l) => amountIn(l, m, out), (l) => idx.has(`${l.id}@${m}`));
    for (const l of due) res.push({ line: l, mk: m, v: amountIn(l, m, out), guess: byLine.get(l.id) || null });
  }
  return res;
}

/**
 * Passa para o regime de caixa os lançamentos de versões antigas que ficavam no mês da conta e não no da data (o
 * pagamento adiantado ou atrasado ligado a uma conta): vão para o mês da data, com pm = o mês da conta. Devolve os
 * meses que mudaram (para salvar).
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
      if (t.p && !t.pm) t.pm = mk;
      if (t.pm === dm) delete t.pm;
      (S.months[dm] ||= { updatedAt: 0, tx: [] }).tx.push(t);
      changed.add(dm);
    }
  }
  return [...changed];
}

/** Resultado realizado de um mês: entradas − despesas − o que foi guardado. */
function realOf(S, mk) {
  let s = 0;
  for (const t of txOf(S, mk)) if (cashed(S, t)) s += t.k === 'receita' ? t.v : -t.v;
  return s;
}

/**
 * Saldo que vem do mês anterior, como no extrato do banco: o saldo inicial (ajustável) mais o resultado de
 * todos os meses antes de mk. Para um mês futuro, o mês atual entra pelo esperado e os seguintes pelo previsto.
 */
export function carryIn(S, mk) {
  const cm = isoDate().slice(0, 7);
  let bal = S.core.settings.balanceStart || 0;
  for (const m of Object.keys(S.months)) if (m < mk && m <= cm) bal += realOf(S, m);
  if (mk > cm) {
    bal += monthCalc(S, cm).saldoExp - realOf(S, cm);
    // meses seguintes pelo esperado: o plano, mais o que já se sabe deles (compras no cartão que vencem lá, contas pagas
    // adiantado). Sem nada lançado, é o próprio plano
    for (let m = addMonths(cm, 1); m < mk; m = addMonths(m, 1)) bal += monthCalc(S, m).saldoExp;
  }
  return bal;
}

// ---------- fechamento do mês: como foi coberto o que faltou ----------
// No banco não existe saldo negativo: o que faltou num mês virou dívida (cartão, rotativo, cheque especial,
// parcelamento) ou saiu da reserva. A resposta fica em core.closes[mês] = { at, parts: [{ how, v, ... }] }.
// Cartão, rotativo e cheque especial só dão nome ao saldo negativo (all: a resposta vale para o valor que for).
// Parcelamento e reserva lançam no mês uma entrada (t.cv = mês) que cobre o que faltou; o que a resposta pôs no
// plano leva l.cover = mês. Assim dá para trocar ou apagar a resposta sem sobrar nada.
export const CLOSE_HOW = {
  cartao: { emo: '💳', name: 'Gastei no cartão', help: 'Vai na fatura do mês seguinte. Sem juros, se pagar a fatura inteira.', short: 'no cartão', label: true },
  rotativo: { emo: '🧾', name: 'Paguei só parte da fatura', help: 'O resto ficou no rotativo do cartão, com juros.', short: 'no rotativo do cartão', label: true },
  cheque: { emo: '🏦', name: 'Cheque especial', help: 'A conta do banco ficou negativa, com juros.', short: 'no cheque especial', label: true },
  parcelado: { emo: '📄', name: 'Parcelei ou peguei empréstimo', help: 'O banco cobriu agora; você paga em parcelas.', short: 'parcelado', label: false },
  reserva: { emo: '🐷', name: 'Usei a reserva', help: 'Tirei da reserva para cobrir.', short: 'da reserva', label: false },
};
/** Juros estimados por mês, só para a previsão (o valor certo entra ao importar a fatura ou o extrato). */
export const CLOSE_RATE = { rotativo: 0.15, cheque: 0.08 };

export const closeOf = (S, mk) => (S.core.closes && S.core.closes[mk]) || null;

/** O que as coberturas (parcelamento, reserva) somaram ao saldo do mês. */
function coverIn(S, mk) {
  let s = 0;
  for (const t of txOf(S, mk)) if (t.cv) s += t.k === 'receita' ? t.v : -t.v;
  return s;
}

/** Quanto faltou no fim do mês mk (já fechado), antes das coberturas. 0 se não faltou. */
export function shortfall(S, mk) {
  return Math.max(0, coverIn(S, mk) - carryIn(S, addMonths(mk, 1)));
}

/** Quanto do que faltou ainda não tem resposta (negativo: a resposta cobre mais do que falta hoje). */
export function closeOpen(S, mk) {
  const g = shortfall(S, mk);
  const rec = closeOf(S, mk);
  if (!rec) return g;
  if (rec.parts.some((p) => p.all)) return 0;
  return g - sum(rec.parts, (p) => p.v);
}

/**
 * Projeção mês a mês (o coração da planilha do Cerbasi: tudo que vai entrar e sair).
 * real: parte de onde a pessoa está, como a aba Mês e o Início: o acumulado começa no saldo que veio do mês
 * anterior; o mês atual conta o que já passou do planejado (realizado ou previsto, o que for maior) e os seguintes, o
 * plano mais o que já se sabe deles (compras no cartão que vencem lá, contas pagas adiantado). Assim o acumulado de um
 * mês é o saldo anterior (start) do seguinte.
 */
export function projection(S, fromMk, n = 12, { real = false } = {}) {
  const rows = [];
  const out = restsOut(S);
  const cm = isoDate().slice(0, 7);
  let acc = real ? carryIn(S, fromMk) : 0;
  for (let i = 0; i < n; i++) {
    const mk = addMonths(fromMk, i);
    const r = { mk, receita: 0, despesa: 0, invest: 0, extras: [], start: acc };
    for (const l of S.core.plan) {
      if (!occurs(l, mk)) continue;
      r[l.kind] += amountIn(l, mk, out);
      if (l.rec !== 'mensal' && l.kind === 'despesa') r.extras.push(l);
    }
    if (real && mk >= cm) Object.assign(r, monthCalc(S, mk).exp);
    r.saldo = r.receita - r.despesa - r.invest;
    acc += r.saldo;
    r.acc = acc;
    rows.push(r);
  }
  return rows;
}

/** Quanto separar por mês para os gastos anuais/únicos dos próximos 12 meses. */
export function seasonalProvision(S, fromMk) {
  let total = 0;
  const items = new Set();
  for (let i = 0; i < 12; i++) {
    const mk = addMonths(fromMk, i);
    for (const l of S.core.plan) {
      if (l.kind === 'despesa' && (l.rec === 'anual' || l.rec === 'unico') && occurs(l, mk)) {
        total += l.amount;
        items.add(l.name);
      }
    }
  }
  return { monthly: Math.round(total / 12), total, items: [...items] };
}

/** Custo de vida mensal: média das despesas previstas; sem plano, média do realizado recente. */
export function custoDeVida(S, fromMk) {
  const planned = sum(projection(S, fromMk, 12), (r) => r.despesa) / 12;
  if (planned > 0) return Math.round(planned);
  const mks = Object.keys(S.months).filter((mk) => mk < fromMk).sort().slice(-3);
  if (!mks.length) return 0;
  return Math.round(sum(mks, (mk) => sum(txOf(S, mk).filter((t) => t.k === 'despesa'), (t) => t.v)) / mks.length);
}

/** A reserva de emergência e as subcategorias criadas dentro dela (ex.: “Reserva › Caixinha”). */
export function reserveIds(S) {
  return new Set(['reserva', ...S.core.cats.filter((c) => c.parent === 'reserva').map((c) => c.id)]);
}

export function reserveBalance(S) {
  const ids = reserveIds(S);
  let total = S.core.settings.reserveStart || 0;
  for (const mk in S.months) for (const t of S.months[mk].tx) if (ids.has(t.c)) total += t.v;
  return total;
}

// ---------- metas e investimentos ----------
/** Ideias para a primeira meta (só atalhos: nome e valor ficam por conta de quem usa). */
export const GOAL_IDEAS = [
  { name: 'Viagem em família', emoji: '✈️' },
  { name: 'Trocar de carro', emoji: '🚗' },
  { name: 'Entrada da casa', emoji: '🏠' },
  { name: 'Casamento', emoji: '💍' },
  { name: 'Estudos', emoji: '🎓' },
  { name: 'Celular novo', emoji: '📱' },
];

/** Arredonda para cima, de R$ 10 em R$ 10 (valores sugeridos por mês). */
export const roundUp10 = (c) => (c > 0 ? Math.ceil(c / 1000) * 1000 : 0);

/** Total guardado por categoria de investimento, somando todos os meses. */
export function investByCat(S) {
  const by = {};
  for (const mk in S.months) for (const t of S.months[mk].tx) if (t.k === 'invest') by[t.c] = (by[t.c] || 0) + t.v;
  return by;
}

export const activeGoals = (S) => (S.core.goals || []).filter((g) => !g.done);
export const goalById = (S, id) => (S.core.goals || []).find((g) => g.id === id) || null;
export const goalByCat = (S, cat) => (S.core.goals || []).find((g) => g.cat === cat) || null;

/**
 * Situação de uma meta no mês mk: guardado, quanto falta, meses até o prazo (contando mk, se o deste mês ainda não
 * foi guardado), quanto guardar por mês para chegar no prazo e quando chega no ritmo planejado.
 */
export function goalInfo(S, g, mk, by = investByCat(S)) {
  // meta concluída com o dinheiro usado: o resgate (g.out) zerou o saldo dela, mas ela juntou esse valor
  const saved = (g.saved0 || 0) + (by[g.cat] || 0) + (g.out ? g.out.v || 0 : 0);
  const target = g.target || 0;
  const left = Math.max(0, target - saved);
  const reached = target > 0 && saved >= target;
  const line = g.line ? S.core.plan.find((l) => l.id === g.line) || null : null;
  const planned = line ? line.amount : 0;
  // o deste mês já foi guardado: a conta do que falta começa no mês seguinte (senão o prazo parece mais perto e o
  // “por mês” cai só porque você guardou em dia)
  const nowTx = txOf(S, mk).filter((t) => t.k === 'invest' && t.c === g.cat);
  const doneNow = (line && nowTx.some((t) => t.p === line.id)) || (planned > 0 && sum(nowTx, (t) => t.v) >= planned);
  const from = doneNow ? addMonths(mk, 1) : mk;
  const months = g.due ? Math.max(1, monthDiff(from, g.due) + 1) : null;
  const need = months ? roundUp10(left / months) : null;
  const late = !reached && need != null && need > planned + 100;
  const eta = !reached && planned > 0 ? addMonths(from, Math.ceil(left / planned) - 1) : null;
  return { saved, target, left, reached, months, line, planned, need, late, eta, pct: target ? Math.min(1, Math.max(0, saved / target)) : 0, overdue: !!g.due && mk > g.due && !reached };
}

/** Dinheiro guardado hoje (reserva, metas ativas e outros investimentos) e quanto será em 12 meses pelo plano. */
export function savings(S, mk) {
  const by = investByCat(S);
  const goals = S.core.goals || [];
  // meta concluída: se o dinheiro continua guardado (kept), ele passa para “outros investimentos”; se foi usado, o
  // resgate lançado (out) zera o que ela tinha. As concluídas antes dessa escolha existir ficam de fora, como antes.
  const gone = (g) => g.done && !g.kept && !g.out;
  const skip = new Set([...reserveIds(S), ...goals.filter((g) => !g.done || gone(g)).map((g) => g.cat)]);
  const reserve = reserveBalance(S);
  const metas = sum(activeGoals(S), (g) => (g.saved0 || 0) + (by[g.cat] || 0));
  let other = S.core.settings.investStart || 0;
  for (const [c, v] of Object.entries(by)) if (!skip.has(c)) other += v;
  for (const g of goals) if (g.done && !gone(g)) other += g.saved0 || 0;
  const total = reserve + metas + other;
  const rows = projection(S, mk, 12);
  const plannedNow = rows[0] ? rows[0].invest : 0;
  const realNow = sum(txOf(S, mk).filter((t) => t.k === 'invest'), (t) => t.v);
  // o que já foi guardado neste mês não conta duas vezes
  const in12 = total + sum(rows, (r) => r.invest) - Math.min(Math.max(0, realNow), plannedNow);
  return { reserve, metas, other, total, in12, plannedNow, realNow };
}

/** Parte da renda de um item do plano: renda, contas fixas, dia a dia, anuais e parcelas, ou guardar. */
export const splitPart = (l) => (l.kind === 'receita' ? 'renda' : l.kind === 'invest' ? 'guardar' : l.type === 'verba' ? 'verbas' : l.rec === 'mensal' ? 'fixas' : 'anuais');

/** Para onde vai a renda: a média por mês dos próximos 12 meses (n = 12) ou um mês só (n = 1). */
export function planSplit(S, fromMk, n = 12) {
  const t = { renda: 0, fixas: 0, verbas: 0, anuais: 0, guardar: 0 };
  const out = restsOut(S);
  for (let i = 0; i < n; i++) {
    const mk = addMonths(fromMk, i);
    for (const l of S.core.plan) if (occurs(l, mk)) t[splitPart(l)] += amountIn(l, mk, out);
  }
  for (const k of Object.keys(t)) t[k] = Math.round(t[k] / n);
  t.sobra = t.renda - t.fixas - t.verbas - t.anuais - t.guardar;
  return t;
}

export function recentTx(S, n = 6) {
  const all = [];
  for (const mk of Object.keys(S.months).sort().slice(-3)) for (const t of S.months[mk].tx) all.push({ ...t, mk });
  return all.sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, n);
}

/** Texto da recorrência de uma linha do plano. */
export function recText(l) {
  const M = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const day = l.day && l.type !== 'verba' ? `, dia ${l.day}` : '';
  const auto = l.auto && l.type !== 'verba' ? ' · automático' : '';
  switch (l.rec) {
    case 'mensal':
      return (l.type === 'verba' ? 'por mês, aos poucos' : 'todo mês') + day + (l.end ? ` até ${M[+l.end.slice(5) - 1]}/${l.end.slice(2, 4)}` : '') + auto;
    case 'anual':
      return (l.months || []).map((m) => M[m - 1]).join(', ') + ' (todo ano)' + (l.end ? ` até ${M[+l.end.slice(5) - 1]}/${l.end.slice(2, 4)}` : '') + day + auto;
    case 'parcelas':
      return `${l.count}x a partir de ${M[+l.start.slice(5) - 1]}/${l.start.slice(2, 4)}` + day + auto;
    case 'unico':
      return `só em ${M[+l.start.slice(5) - 1]}/${l.start.slice(2, 4)}` + day + auto;
    default:
      return '';
  }
}

// ---------- itens do plano: ordem e texto curto ----------
/** Último mês em que o item acontece (null = não tem fim). */
export function lastMk(l) {
  if (l.rec === 'mensal' || l.rec === 'anual') return l.end || null;
  if (l.rec === 'unico') return l.start;
  if (l.rec === 'parcelas') return addMonths(l.start, (l.count || 1) - 1);
  return null;
}

/** O item já passou: não acontece mais de mk em diante (parcelas pagas, “só em” de um mês que passou). */
export function ended(l, mk) {
  const last = lastMk(l);
  return !!last && last < mk;
}

/** Próximo mês (de mk em diante) em que o item acontece. */
export function nextMk(l, mk) {
  for (let i = 0; i < 24; i++) {
    const m = addMonths(mk, i);
    if (occurs(l, m)) return m;
  }
  return null;
}

/** Dia do vencimento de uma conta de todo mês (na lista do plano ele fica embaixo do valor). */
export const planDay = (l, mk) => (l.rec === 'mensal' && l.type !== 'verba' && l.day && !ended(l, mk) ? l.day : null);

/**
 * Texto curto do item na lista do plano: só o que o grupo ainda não diz. “Contas fixas” já diz que é todo
 * mês e “Dia a dia” que vai aos poucos; fica o mês do gasto anual, em que parcela está, quando acaba…
 * (o dia do vencimento das contas de todo mês vem de planDay).
 */
export function planMeta(l, mk) {
  const last = lastMk(l);
  if (last && last < mk) return l.rec === 'parcelas' ? `${l.count}x · terminou em ${monthShortYear(last)}` : l.rec === 'mensal' || l.rec === 'anual' ? `terminou em ${monthShortYear(last)}` : `${monthShortYear(last)} · já passou`;
  const parts = [];
  if (l.rec === 'mensal') {
    if (l.start > mk) parts.push(`a partir de ${monthShortYear(l.start)}`);
    if (l.end) parts.push(`até ${monthShortYear(l.end)}`);
  } else if (l.rec === 'anual') {
    parts.push(`${listPT((l.months || []).map((m) => MES_CURTO[m - 1]))} · todo ano`);
    if (l.start > mk) parts.push(`a partir de ${monthShortYear(l.start)}`);
    if (l.end) parts.push(`até ${monthShortYear(l.end)}`);
  }
  else if (l.rec === 'parcelas') {
    const n = monthDiff(l.start, mk) + 1;
    parts.push(n >= 1 ? `parcela ${n} de ${l.count} · até ${monthShortYear(last)}` : `${l.count}x de ${monthShortYear(l.start)} a ${monthShortYear(last)}`);
  } else if (l.rec === 'unico') parts.push(`só em ${monthShortYear(l.start)}`);
  if (l.auto && l.type !== 'verba') parts.push('automático');
  return parts.join(' · ');
}

/**
 * Ordem dos itens num grupo do plano: primeiro o que vale todo mês (o maior primeiro), depois o que vem pela
 * frente (o mais próximo primeiro) e, no fim, o que já passou.
 */
export function planOrder(items, mk) {
  const rank = (l) => (ended(l, mk) ? 2 : l.rec === 'mensal' && (l.start || '') <= mk ? 0 : 1);
  return items
    .map((l) => ({ l, r: rank(l), n: nextMk(l, mk) || '9999-99' }))
    .sort((a, b) => a.r - b.r || (a.r === 1 ? a.n.localeCompare(b.n) : 0) || b.l.amount - a.l.amount || a.l.name.localeCompare(b.l.name, 'pt-BR'))
    .map((x) => x.l);
}

// ---------- conferir o plano ----------
/** Áreas na ordem da planilha do Cerbasi; as categorias principais criadas pela pessoa vêm antes de Guardar. */
const AREA_ORDER = ['receita', 'moradia', 'mercado', 'comer', 'transporte', 'saude', 'educacao', 'pessoal', 'lazer', 'dividas', 'filhos', 'pets', 'outros'];

/**
 * O que quase toda casa tem, por área. Cada um aparece em “Conferir o plano” até entrar no plano ou até a
 * pessoa tocar em “Não tenho”. Já está no plano quando há um item da categoria cat; se cat é um grupo, vale
 * qualquer item dele que não tenha sugestão própria; 'receita' e 'invest' valem qualquer item desse tipo.
 * line: como o item novo já vem preenchido no editor (falta só o valor).
 */
export const PLAN_CHECKS = [
  { id: 'renda', cat: 'receita', name: 'Salário ou renda do mês', line: { name: 'Salário', kind: 'receita', cat: 'salario', day: 5 } },
  { id: 'aluguel', cat: 'aluguel', name: 'Aluguel ou prestação', line: { day: 10 } },
  { id: 'condominio', cat: 'condominio', name: 'Condomínio', line: { day: 10 } },
  { id: 'luz', cat: 'luz', name: 'Luz', line: { day: 15 } },
  { id: 'agua', cat: 'agua', name: 'Água', line: { day: 15 } },
  { id: 'gas', cat: 'gas', name: 'Gás' },
  { id: 'internet', cat: 'internet', name: 'Internet', line: { day: 15 } },
  { id: 'iptu', cat: 'iptu', name: 'IPTU', yearly: true, line: { rec: 'anual', months: [2] } },
  { id: 'mercado', cat: 'mercado', name: 'Mercado', line: { type: 'verba' } },
  { id: 'comer', cat: 'comer', name: 'Comer fora e delivery', line: { type: 'verba' } },
  { id: 'transporte', cat: 'transporte', name: 'Transporte do dia a dia', line: { type: 'verba' } },
  { id: 'manut_carro', cat: 'manut_carro', name: 'Manutenção do carro', line: { type: 'verba' } },
  { id: 'seguro_carro', cat: 'seguro_carro', name: 'Seguro do carro', yearly: true, line: { rec: 'anual', months: [8] } },
  { id: 'ipva', cat: 'ipva', name: 'IPVA', yearly: true, line: { rec: 'anual', months: [1] } },
  { id: 'plano_saude', cat: 'plano_saude', name: 'Plano de saúde', line: { day: 5 } },
  { id: 'saude', cat: 'saude', name: 'Farmácia e saúde', line: { type: 'verba' } },
  { id: 'escola', cat: 'escola', name: 'Escola ou faculdade', line: { day: 5 } },
  { id: 'matricula', cat: 'matricula', name: 'Matrícula e material escolar', yearly: true, line: { rec: 'anual', months: [1] } },
  { id: 'celular', cat: 'celular', name: 'Celular', line: { day: 15 } },
  { id: 'pessoal', cat: 'pessoal', name: 'Roupas e beleza', line: { name: 'Pessoal (roupas, beleza)', type: 'verba' } },
  { id: 'presentes', cat: 'presentes', name: 'Presentes de fim de ano', yearly: true, line: { rec: 'anual', months: [12] } },
  { id: 'lazer', cat: 'lazer', name: 'Passeios e diversão', line: { name: 'Lazer', type: 'verba' } },
  { id: 'viagens', cat: 'viagens', name: 'Viagem de férias', yearly: true, line: { rec: 'anual', months: [7] } },
  { id: 'dividas', cat: 'dividas', name: 'Empréstimos e compras parceladas', line: { name: 'Parcelas', cat: 'emprestimo', rec: 'parcelas' } },
  { id: 'filhos', cat: 'filhos', name: 'Gastos com os filhos', line: { name: 'Filhos', type: 'verba' } },
  { id: 'pets', cat: 'pets', name: 'Ração e veterinário', line: { name: 'Pets', type: 'verba' } },
  { id: 'guardar', cat: 'invest', name: 'Pague-se primeiro', line: { kind: 'invest', cat: 'reserva', day: 5 } },
];

/** O item novo que a sugestão abre no editor do plano. */
export function checkLine(ck) {
  return { name: ck.name, kind: 'despesa', cat: ck.cat, ...(ck.line || {}) };
}

/**
 * Conferir o plano, por área: os itens de cada área (só os que acontecem nos próximos 12 meses) e as
 * sugestões que ainda faltam. pending = quantas faltam; skipped = as que a pessoa disse que não tem.
 */
export function planCheck(S, fromMk) {
  const skip = new Set(S.core.settings.planSkip || []);
  const byCat = {};
  for (const ck of PLAN_CHECKS) byCat[ck.cat] = ck;
  const visibleGroup = (id) => {
    const c = S.core.cats.find((x) => x.id === id);
    return !!c && c.kind === 'despesa' && !c.parent && !c.hidden;
  };
  const areaOf = (l) => (l.kind !== 'despesa' ? l.kind : visibleGroup(groupId(S, l.cat)) ? groupId(S, l.cat) : 'outros');
  const areas = new Map();
  const slot = (id) => areas.get(id) || areas.set(id, { items: [], pending: [] }).get(id);
  const months = Array.from({ length: 12 }, (_, i) => addMonths(fromMk, i));
  const covered = new Set();
  for (const l of S.core.plan) {
    if (!months.some((m) => occurs(l, m))) continue;
    const ck = byCat[l.cat] || byCat[groupId(S, l.cat)] || (l.kind !== 'despesa' ? byCat[l.kind] : null);
    if (ck) covered.add(ck.id);
    slot(areaOf(l)).items.push(l);
  }
  let pending = 0;
  const skipped = [];
  for (const ck of PLAN_CHECKS) {
    if (covered.has(ck.id)) continue;
    const kindArea = ck.cat === 'receita' || ck.cat === 'invest';
    const area = kindArea ? ck.cat : groupId(S, ck.cat);
    // categoria escondida: a pessoa já disse que não usa
    if (!kindArea && (!visibleGroup(area) || catById(S, ck.cat).hidden)) continue;
    if (skip.has(ck.id)) skipped.push(ck);
    else {
      pending++;
      slot(area).pending.push(ck);
    }
  }
  const order = [...AREA_ORDER, ...groupsOf(S, 'despesa').map((g) => g.id).filter((id) => !AREA_ORDER.includes(id)), 'invest'];
  const list = order
    .filter((id) => areas.has(id))
    .map((id) => {
      const a = areas.get(id);
      const c = id === 'receita' ? { name: 'Renda', emoji: '💼' } : id === 'invest' ? { name: 'Guardar', emoji: '🌱' } : catById(S, id);
      return { id, name: c.name, emoji: c.emoji, items: planOrder(a.items, fromMk), pending: a.pending };
    });
  return { areas: list, pending, skipped };
}

// ---------- modelos para montar o plano rápido ----------
export const BILL_TEMPLATES = [
  { name: 'Aluguel ou prestação', cat: 'aluguel', day: 10 },
  { name: 'Condomínio', cat: 'condominio', day: 10 },
  { name: 'Luz', cat: 'luz', day: 15 },
  { name: 'Água', cat: 'agua', day: 15 },
  { name: 'Internet', cat: 'internet', day: 15 },
  { name: 'Celular', cat: 'celular', day: 15 },
  { name: 'Plano de saúde', cat: 'plano_saude', day: 5 },
  { name: 'Escola / faculdade', cat: 'escola', day: 5 },
  { name: 'Academia', cat: 'academia', day: 5 },
  { name: 'Streaming (Netflix, Spotify...)', cat: 'streaming', day: 20 },
  { name: 'Parcela do carro', cat: 'parcela_carro', day: 10 },
  { name: 'Empréstimo / financiamento', cat: 'emprestimo', day: 10 },
];

export const VERBA_TEMPLATES = [
  { name: 'Mercado', cat: 'mercado' },
  { name: 'Comer fora e delivery', cat: 'comer' },
  { name: 'Transporte do dia a dia', cat: 'transporte' },
  { name: 'Lazer', cat: 'lazer' },
  { name: 'Pessoal (roupas, beleza)', cat: 'pessoal' },
  { name: 'Farmácia e saúde', cat: 'saude' },
];

export const SEASONAL_TEMPLATES = [
  { name: 'IPVA', cat: 'ipva', month: 1 },
  { name: 'IPTU', cat: 'iptu', month: 2 },
  { name: 'Matrícula e material escolar', cat: 'matricula', month: 1 },
  { name: 'Seguro do carro', cat: 'seguro_carro', month: 8 },
  { name: 'Presentes de fim de ano', cat: 'presentes', month: 12 },
  { name: 'Viagem de férias', cat: 'viagens', month: 7 },
];

// Ideias do método, parafraseadas, com a origem indicada (ver README para os links).
export const TIPS = [
  { t: 'Orçamento não é só controlar gastos: é o hábito de projetar o que vem pela frente.', s: 'Cerbasi, “orçamento inteligente”' },
  { t: 'Inverta a ordem: decida quanto guardar para os seus sonhos e só então gaste o que sobra. O que sobra define seu padrão de vida.', s: 'Cerbasi, entrevista ao Correio' },
  { t: 'Revise o plano pelo menos uma vez por mês. Ajustar faz parte, não é fracasso.', s: 'Cerbasi, entrevista ao Correio' },
  { t: 'Controle semanal ou quinzenal funciona melhor que o diário, e desanima menos.', s: 'Resumo de “Como Organizar Sua Vida Financeira”' },
  { t: 'Reserva de emergência: comece por 3 meses de custo de vida e mire em 6.', s: 'Cerbasi, entrevistas' },
  { t: 'Renda variável? Planeje pelo menor ganho provável.', s: 'Cerbasi, Forbes' },
  { t: 'IPVA, IPTU, matrícula: o que é anual entra no plano desde já, para janeiro não assustar.', s: 'Planilha de orçamento doméstico' },
  { t: 'Faça um ranking dos seus gastos: ele mostra o que cortar primeiro, se precisar.', s: 'Resumo de “Como Organizar Sua Vida Financeira”' },
  { t: 'O controle olha para o passado; o planejamento olha para o futuro e mostra se você está no ritmo certo.', s: 'Cerbasi, redes sociais' },
];
