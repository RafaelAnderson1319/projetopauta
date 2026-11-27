"use strict";
const $ = (s) => document.querySelector(s),
  main = $("#main"),
  dlg = $("#dlg"),
  uid = () => crypto.randomUUID(),
  now = new Date(),
  D = (d = new Date()) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10),
  add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n),
  monday = (d) => add(d, -((d.getDay() + 6) % 7)),
  fmt = (d, o) => new Date(d).toLocaleDateString("pt-BR", o),
  dt = (s) => new Date(s + "T12:00"),
  esc = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  color = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#268e78");
const pages = [
    "Dashboard",
    "Calendário",
    "Posts",
    "Banco de ideias",
    "Biblioteca",
    "Métricas",
    "Tarefas",
    "Perfis",
    "Conexões",
  ],
  icons = [
    "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    "M3 6h18v15H3z M7 3v6 M17 3v6 M3 11h18",
    "M3 4h18v16H3z M9 4v16 M15 4v16",
    "M9 17c0-3-4-4-4-8a7 7 0 0 1 14 0c0 4-4 5-4 8z M9 20h6",
    "M4 4h4v16H4z M11 4h4v16h-4z M17 5l3-1 3 15-3 1z",
    "M3 3v18h18 M7 16v-5 M12 16V6 M17 16V9",
    "M3 4h18v16H3z M7 12l3 3 7-7",
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M2 21v-3a7 7 0 0 1 14 0v3 M16 5a4 4 0 0 1 0 7 M18 15q4 1 4 6",
    "M21 21l-5-5 M10 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16",
    "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20q2 2 4 0",
    "M12 4v16 M4 12h16",
    "M12 3l10 17H2z M12 9v5 M12 17v.1",
    "M4 12l5 5L20 6",
    "M12 3a9 9 0 1 0 .01 0 M12 7v6l3 2",
    "M5 8l7 7 7-7",
  ];
const ic = (n) =>
    '<svg aria-hidden="true" class="ic" viewBox="0 0 24 24"><path d="' +
    icons[n] +
    '"/></svg>',
  stages = [
    "Ideia",
    "Roteiro/Criação",
    "Em edição",
    "Aprovado",
    "Agendado",
    "Publicado",
  ],
  formats = ["Reels", "Carrossel", "Foto", "Stories"],
  checks = [
    "Capa",
    "Legenda revisada",
    "Hashtags",
    "Música",
    "Horário definido",
  ];
let page = 0,
  scope = "",
  week = 0,
  cal = new Date(),
  weekly = false,
  filterF = "",
  filterS = "",
  email = "",
  rev = 0,
  busy = false;
function seed() {
  let profiles = ["Casa Forma", "Café Botânico", "Rota Livre"].map(
    (name, i) => ({
      id: uid(),
      name,
      user: ["@casaforma", "@cafebotanico", "@rotalivre"][i],
      color: ["#298d76", "#eba26f", "#9483c5"][i],
      pic: "assets/p" + i + ".jpg",
      goal: [16, 12, 10][i],
      sample: true,
    }),
  );
  let posts = [];
  function make(title, i, d, status, img) {
    posts.push({
      id: uid(),
      title,
      p: profiles[i].id,
      date: D(d) + "T" + ["10:00", "14:30", "18:00"][i],
      status,
      format: formats[posts.length % 4],
      img: "assets/p" + img + ".jpg",
      sample: true,
      created: D(add(now, -10)),
    });
  }
  let titles = [
    "Texturas que transformam a casa",
    "O ritual do café coado",
    "Trilhas para desacelerar",
    "Luz natural em cada canto",
    "Do grão à xícara",
    "Um roteiro pela serra",
    "Cores para o fim de tarde",
  ];
  for (let i = 0; i < 24; i++)
    make(titles[i % 7], i % 3, add(now, -1 - Math.floor(i / 2)), 5, i % 5);
  for (let i = 0; i < 9; i++) make(titles[i % 7], i % 3, add(now, i), 4, i % 5);
  make("Bastidores do estúdio", 0, add(now, -1), 2, 0);
  make("Receita da semana", 1, add(now, -2), 3, 1);
  make("Guia de materiais naturais", 0, add(now, 3), 0, 3);
  return {
    profiles,
    posts,
    ideas: [
      {
        id: uid(),
        p: profiles[0].id,
        title: "Uma casa, três paletas",
        tags: "decoração",
        priority: "Alta",
        sample: true,
        created: D(add(now, -9)),
      },
    ],
    library: [
      {
        id: uid(),
        p: profiles[0].id,
        title: "Interiores naturais",
        type: "Hashtags",
        body: "#designbrasileiro #interiores #casanatural",
        sample: true,
      },
    ],
    tasks: [],
    metrics: [],
  };
}
let state;
try {
  state = JSON.parse(localStorage.pautaDemo || "null");
} catch {}
state ??= seed();
const prof = (id) => state.profiles.find((x) => x.id === id) || {},
  selected = (a) => a.filter((x) => !scope || x.p === scope),
  selProfiles = () => state.profiles.filter((x) => !scope || x.id === scope),
  btn = (act, label, cls = "btn") =>
    '<button type="button" class="' +
    cls +
    '" data-act="' +
    act +
    '">' +
    label +
    "</button>",
  dot = (p) => '<i class="dot" style="background:' + color(p.color) + '"></i>',
  av = (p) =>
    p.pic &&
    /^(assets\/p[0-4]\.jpg|data:image\/(png|jpeg|webp);base64,)/.test(p.pic)
      ? '<img class="avatar" src="' + esc(p.pic) + '" alt="">'
      : dot(p),
  opts = (a, v) =>
    a
      .map(
        (x) =>
          "<option " + (x === v ? "selected" : "") + ">" + esc(x) + "</option>",
      )
      .join(""),
  optP = (v) =>
    state.profiles
      .map(
        (p) =>
          '<option value="' +
          p.id +
          '" ' +
          (p.id === v ? "selected" : "") +
          ">" +
          esc(p.name) +
          "</option>",
      )
      .join("");
function notify(t) {
  let e = $("#toast");
  e.textContent = t;
  e.style.display = "block";
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => (e.style.display = "none"), 3200);
}
async function api(path, method = "GET", body) {
  let r = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).error || "Serviço indisponível.",
    );
  return r.json();
}
async function save() {
  if (busy) return;
  busy = true;
  try {
    if (email) {
      let v = await api("state", "PUT", { state, rev });
      rev = v.rev;
    } else localStorage.pautaDemo = JSON.stringify(state);
    dlg.close();
    render();
  } catch (e) {
    notify(e.message);
    if (email) await sync();
  } finally {
    busy = false;
  }
}
async function sync() {
  try {
    let a = await api("state");
    email = a.email;
    rev = a.rev;
    state = a.state || seed();
    if (!a.state) await save();
    scope = "";
    try {
      await loadIG();
    } catch {
      notify("Não foi possível carregar as conexões.");
    }
    render();
  } catch {
    location.replace("/login");
  }
}
function modal(title, body) {
  dlg.innerHTML =
    '<div class="sectionhead"><h2>' +
    esc(title) +
    "</h2>" +
    btn("close", "✕", "iconbtn") +
    "</div>" +
    body;
  if (!dlg.open) dlg.showModal();
}
function showPage(i) {
  page = i;
  dlg.close();
  render();
  window.scrollTo(0, 0);
}
function item(p) {
  let pr = prof(p.p);
  return (
    '<button class="item" data-act="post:' +
    p.id +
    '">' +
    (p.img ? '<img class="thumb" src="' + esc(p.img) + '" alt="">' : "") +
    "<div><strong>" +
    esc(p.title) +
    '</strong><span class="meta">' +
    dot(pr) +
    esc(pr.name) +
    " · " +
    esc(p.format) +
    '</span></div><span class="spacer"></span><span class="meta">' +
    esc(stamp(p.date)) +
    "</span></button>"
  );
}
function stamp(d) {
  if (!d) return "Sem data";
  return (
    (d.slice(0, 10) === D()
      ? "Hoje"
      : fmt(d, { day: "2-digit", month: "short" })) +
    " · " +
    d.slice(11, 16)
  );
}
function group(title, body, action = "") {
  return (
    '<section class="card"><div class="sectionhead"><h2>' +
    title +
    "</h2>" +
    action +
    "</div>" +
    body +
    "</section>"
  );
}
function render() {
  document.documentElement.dataset.theme =
    localStorage.theme === "dark" ? "dark" : "light";
  document.body.classList.toggle("dark", localStorage.theme === "dark");
  $("#nav").innerHTML =
    pages
      .slice(0, 7)
      .map((n, i) =>
        btn("nav:" + i, ic(i) + n, page === i ? "active" : "navbtn"),
      )
      .join("") +
    btn("nav:8", ic(7) + "Conexões", page === 8 ? "active" : "navbtn");
  $("#sideprofiles").innerHTML =
    state.profiles
      .map((p) => btn("scope:" + p.id, dot(p) + esc(p.name)))
      .join("") + btn("nav:7", "＋　Gerenciar perfis");
  $("#account").innerHTML = ic(7) + (email ? "Minha conta" : "Entrar na conta");
  $("#scope").innerHTML =
    ic(7) + esc(prof(scope).name || "Todos os perfis") + ic(14);
  $(".searchbtn").innerHTML = ic(8) + "<span>Buscar</span><kbd>Ctrl K</kbd>";
  $("#bell").innerHTML = ic(9);
  $("#bell").classList.toggle("notify", alerts().length > 0);
  $("#bottom").innerHTML =
    [0, 1, 2, 3]
      .map((i) =>
        btn(
          "nav:" + i,
          ic(i) + (i === 3 ? "Ideias" : pages[i]),
          page === i ? "active" : "",
        ),
      )
      .join("") + btn("more", "•••<span>Mais</span>");
  main.innerHTML =
    '<div class="crumb">Workspace　/　' +
    pages[page] +
    '</div><div class="heading"><div><h1>' +
    [
      "Dashboard",
      "Calendário editorial",
      "Posts",
      "Banco de ideias",
      "Biblioteca",
      "Métricas",
      "Tarefas",
      "Perfis",
      "Conexões",
    ][page] +
    '</h1><p class="sub">' +
    [
      "Sua operação de conteúdo em um só lugar.",
      "Organize as publicações por data.",
      "Acompanhe cada etapa da produção.",
      "Guarde pautas para os próximos posts.",
      "Hashtags, legendas e CTAs por perfil.",
      "Acompanhe a evolução dos seus perfis.",
      "Organize os próximos passos da produção.",
      "Identidade e metas dos seus perfis.",
      "Gerencie as autorizações do Instagram.",
    ][page] +
    "</p></div>" +
    (page === 8
      ? btn("igGuide", "Como conectar")
      : btn(
          ["new", "new", "new", "idea", "lib", "metric", "task", "profile"][
            page
          ],
          ic(10) +
            [
              "Novo post",
              "Novo post",
              "Novo post",
              "Nova ideia",
              "Novo item",
              "Registro manual",
              "Nova tarefa",
              "Novo perfil",
            ][page],
          "btn primary",
        )) +
    "</div>" +
    (page === 0
      ? dashboard()
      : page === 1
        ? calendar()
        : page === 2
          ? kanban()
          : page === 8
            ? connectionsIG()
            : page === 5
              ? metricsIG()
              : other());
}
function alerts() {
  return selected(state.posts).filter(
    (p) =>
      p.date &&
      (p.date.slice(0, 10) === D() ||
        (p.date.slice(0, 10) < D() && p.status !== 5)),
  );
}
function dashboard() {
  let ps = selected(state.posts),
    start = add(monday(now), week * 7),
    days = Array.from({ length: 7 }, (_, i) => D(add(start, i))),
    wp = ps.filter((p) => days.includes(p.date?.slice(0, 10))),
    sched = ps
      .filter((p) => p.status === 4 && p.date >= D())
      .sort((a, b) => a.date.localeCompare(b.date)),
    late = ps.filter(
      (p) => p.status !== 5 && p.date && p.date.slice(0, 10) < D(),
    ),
    stale = [
      ...ps.filter((p) => p.status === 0),
      ...selected(state.ideas),
    ].filter((x) => x.created <= D(add(now, -7)));
  let series = days.map((d) =>
      selProfiles().map(
        (p) => wp.filter((x) => x.p === p.id && x.date.startsWith(d)).length,
      ),
    ),
    max = Math.max(
      3,
      3 *
        Math.ceil(
          Math.max(...series.map((a) => a.reduce((s, n) => s + n, 0))) / 3,
        ),
    );
  let chart =
    '<div class="legend">' +
    selProfiles()
      .map((p) => "<span>" + dot(p) + esc(p.name) + "</span>")
      .join("") +
    '</div><div class="chart"><div class="axis">' +
    [max, (max * 2) / 3, max / 3, 0]
      .map((n) => "<span>" + n + "</span>")
      .join("") +
    '</div><div class="bars">' +
    series
      .map(
        (a, i) =>
          '<div class="daybar"><div class="stacks" title="' +
          a.join(" / ") +
          '">' +
          a
            .map(
              (n, j) =>
                '<i style="height:' +
                (n / max) * 120 +
                "px;background:" +
                color(selProfiles()[j].color) +
                '"></i>',
            )
            .join("") +
          "</div><small>" +
          ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"][i] +
          "</small></div>",
      )
      .join("") +
    "</div></div>";
  let goals = selProfiles()
    .map((p) => {
      let n = ps.filter(
        (x) =>
          x.p === p.id && x.status === 5 && x.date?.startsWith(D().slice(0, 7)),
      ).length;
      return (
        '<div class="goal"><div class="row">' +
        av(p) +
        "<strong>" +
        esc(p.name) +
        '</strong><span class="spacer"></span><b>' +
        n +
        " / " +
        p.goal +
        '</b></div><div class="track"><i style="background:' +
        color(p.color) +
        ";width:" +
        Math.min(100, (n / p.goal) * 100) +
        '%"></i></div></div>'
      );
    })
    .join("");
  let art = "";
  return (
    '<section class="hero">' +
    art +
    '<div><span class="eyebrow">VISÃO GERAL</span><h2>Panorama editorial</h2><p>' +
    fmt(now, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }) +
    '</p></div></section><div class="stats">' +
    [
      [
        "Posts da semana",
        wp.length,
        "publicações no período",
        1,
        "#e1f1e9",
        "#297c63",
      ],
      [
        "Agendados",
        sched.length,
        "próximas publicações",
        13,
        "#e6effc",
        "#5483b5",
      ],
      [
        "Ideias paradas",
        stale.length,
        "há pelo menos 7 dias",
        3,
        "#fbefda",
        "#af7831",
      ],
      [
        "Posts atrasados",
        late.length,
        "pendentes de publicação",
        11,
        "#fae8e1",
        "#b16850",
      ],
    ]
      .map(
        ([t, n, s, i, b, c]) =>
          '<div class="stat"><div class="khead"><span class="tileicon" style="background:' +
          b +
          ";color:" +
          c +
          '">' +
          ic(i) +
          "</span>" +
          t +
          "</div><strong>" +
          n +
          "</strong><small>" +
          s +
          "</small></div>",
      )
      .join("") +
    '</div><div class="twocol">' +
    group(
      "Posts da semana",
      chart,
      '<select aria-label="Semana do gráfico" id="week"><option value="0">Esta semana</option><option value="-1" ' +
        (week === -1 ? "selected" : "") +
        ">Semana passada</option></select>",
    ) +
    group(
      "Metas do mês",
      goals,
      '<span class="meta">' + fmt(now, { month: "long" }) + "</span>",
    ) +
    "</div>" +
    group(
      "Próximos posts",
      sched.slice(0, 5).map(item).join("") || empty(),
      btn("nav:1", "Ver calendário", "link"),
    )
  );
}
function empty() {
  return '<p class="empty">Nenhum registro por aqui.</p>';
}
function filters() {
  return (
    '<select id="ff" aria-label="Formato"><option value="">Todos os formatos</option>' +
    opts(formats, filterF) +
    '</select><select id="fs" aria-label="Status"><option value="">Todos os status</option>' +
    opts(stages, filterS) +
    "</select>"
  );
}
function filtered() {
  return selected(state.posts).filter(
    (p) =>
      (!filterF || p.format === filterF) &&
      (!filterS || stages[p.status] === filterS),
  );
}
function ticket(p) {
  return (
    '<button draggable="true" data-drag="' +
    p.id +
    '" class="ticket" style="--c:' +
    color(prof(p.p).color) +
    '" data-act="post:' +
    p.id +
    '">' +
    esc(p.title) +
    (page === 2 && p.status === 5 && aboveIG(p)
      ? '<span class="tag">Acima da média</span>'
      : "") +
    (page === 2
      ? '<p class="meta">' +
        esc(p.format) +
        " · " +
        esc(prof(p.p).name) +
        "</p>"
      : "") +
    "</button>"
  );
}
function kanban() {
  return (
    '<div class="filters">' +
    filters() +
    '<button type="button" class="btn" data-clean-scheduled>Excluir todos os agendados</button></div><div class="board">' +
    stages
      .map(
        (s, i) =>
          '<section class="column" data-stage="' +
          i +
          '"><h3>' +
          s +
          " · " +
          filtered().filter((p) => p.status === i).length +
          "</h3>" +
          filtered()
            .filter((p) => p.status === i)
            .map(ticket)
            .join("") +
          "</section>",
      )
      .join("") +
    "</div>"
  );
}
function calendar() {
  let first = new Date(cal.getFullYear(), cal.getMonth(), 1),
    start = monday(weekly ? cal : first),
    count = weekly
      ? 7
      : Math.ceil(
          (((first.getDay() + 6) % 7) +
            new Date(cal.getFullYear(), cal.getMonth() + 1, 0).getDate()) /
            7,
        ) * 7;
  return (
    '<div class="filters">' +
    btn("prev", "‹") +
    "<b>" +
    fmt(cal, { month: "long", year: "numeric" }) +
    "</b>" +
    btn("next", "›") +
    btn("weekly", weekly ? "Semanal" : "Mensal") +
    filters() +
    btn("csv", "CSV") +
    btn("pdf", "PDF") +
    '</div><div class="calendar">' +
    ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]
      .map((s) => '<b class="weekday">' + s + "</b>")
      .join("") +
    Array.from({ length: count }, (_, i) => {
      let d = add(start, i),
        s = D(d);
      return (
        '<div class="cell" data-day="' +
        s +
        '"><button class="' +
        (s === D() ? "today" : "") +
        '" data-act="day:' +
        s +
        '">' +
        d.getDate() +
        "</button>" +
        filtered()
          .filter((p) => p.date?.startsWith(s))
          .map(ticket)
          .join("") +
        "</div>"
      );
    }).join("") +
    "</div>"
  );
}
function field(n, t, v = "", type = "text", extra = "") {
  return (
    "<label>" +
    t +
    '<input name="' +
    n +
    '" type="' +
    type +
    '" value="' +
    esc(v) +
    '" ' +
    extra +
    "></label>"
  );
}
function area(n, t, v) {
  return (
    "<label>" +
    t +
    '<textarea name="' +
    n +
    '">' +
    esc(v) +
    "</textarea></label>"
  );
}
function select(n, t, o) {
  return "<label>" + t + '<select name="' + n + '">' + o + "</select></label>";
}
function form(title, html, cb) {
  modal(
    title,
    "<form>" +
      html +
      '<div class="actions"><button class="btn primary">Salvar</button>' +
      btn("close", "Cancelar") +
      "</div></form>",
  );
  dlg.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    try {
      await cb(Object.fromEntries(new FormData(e.target)), e.target);
    } catch (err) {
      notify(err.message);
    }
  };
}
function ensureP() {
  if (state.profiles.length) return true;
  notify("Cadastre um perfil primeiro.");
  profile();
  return false;
}
function post(id, day, idea) {
  if (!ensureP()) return;
  let p = state.posts.find((x) => x.id === id) || {
      id: uid(),
      title: idea?.title || "",
      p: idea?.p || scope,
      date: (day || D()) + "T10:00",
      status: idea ? 4 : 0,
    },
    existing = !!id;
  form(
    existing ? "Editar post" : "Novo post",
    field("title", "Título", p.title, "text", 'required maxlength="180"') +
      '<div class="pair">' +
      select("p", "Perfil", optP(p.p)) +
      select("format", "Formato", opts(formats, p.format)) +
      '</div><div class="pair">' +
      select("status", "Etapa", opts(stages, stages[p.status])) +
      field("date", "Data e hora", p.date, "datetime-local") +
      "</div>" +
      area("caption", "Legenda", p.caption) +
      field("tags", "Hashtags", p.tags) +
      area("script", "Roteiro", p.script) +
      area("refs", "Referências (links)", p.refs) +
      area("notes", "Observações", p.notes) +
      field("owner", "Responsável", p.owner) +
      "<b>Checklist</b>" +
      checks
        .map(
          (c, i) =>
            '<label class="check"><input type="checkbox" name="c' +
            i +
            '" ' +
            (p.checks?.includes(i) ? "checked" : "") +
            ">" +
            c +
            "</label>",
        )
        .join("") +
      '<label>Anexar imagem, vídeo ou PDF<input name="files" type="file" multiple accept="image/*,video/*,application/pdf"></label>' +
      (p.files || [])
        .map((f, i) => btn("file:" + p.id + ":" + i, esc(f.name)))
        .join("") +
      (p.status === 5
        ? linkedIG(p) +
          '<b>Registro manual do post</b><div class="pair">' +
          ["Alcance", "Curtidas", "Comentários", "Salvamentos"]
            .map((n, i) =>
              field("m" + i, n, p.stats?.[i] || 0, "number", 'min="0"'),
            )
            .join("") +
          "</div>"
        : "") +
      (existing
        ? '<div class="actions">' +
          btn("copyPost", "Copiar legenda + hashtags") +
          btn("dup:" + p.id, "Duplicar post") +
          btn("del:posts:" + p.id, "Excluir") +
          "</div>"
        : ""),
    async (v, f) => {
      let files = [...(p.files || [])];
      for (let file of f.elements.files.files) {
        if (!email) throw Error("Entre na sua conta para guardar anexos.");
        if (file.size > 25 * 1024 * 1024)
          throw Error("Limite de 25 MB por arquivo.");
        let r = await fetch("/api/file", { method: "POST", body: file });
        if (!r.ok) throw Error("Falha ao guardar anexo.");
        files.push({ name: file.name, id: (await r.json()).id });
      }
      delete v.files;
      Object.assign(p, v, {
        sample: false,
        status: stages.indexOf(v.status),
        checks: checks.map((_, i) => i).filter((i) => v["c" + i]),
        files,
        created: p.created || D(),
        stats: [0, 1, 2, 3].map((i) => Number(v["m" + i] ?? p.stats?.[i] ?? 0)),
      });
      if (!existing) state.posts.push(p);
      if (idea) state.ideas = state.ideas.filter((x) => x.id !== idea.id);
      await save();
    },
  );
}
function profile(id) {
  let p = prof(id);
  if (!id && state.profiles.length >= 3)
    return notify("Você já tem três perfis. Edite um deles em Perfis.");
  form(
    id ? "Editar perfil" : "Novo perfil",
    field("name", "Nome", p.name, "text", "required") +
      field("user", "@usuário", p.user, "text", "required") +
      '<div class="pair">' +
      field("color", "Cor", p.color || "#298d76", "color") +
      field(
        "goal",
        "Meta mensal de posts",
        p.goal || 12,
        "number",
        'min="1" required',
      ) +
      "</div>" +
      field("niche", "Nicho", p.niche) +
      field("audience", "Público-alvo", p.audience) +
      field("tone", "Tom de voz", p.tone) +
      '<label>Avatar<input type="file" name="avatar" accept="image/png,image/jpeg,image/webp"></label>',
    async (v, f) => {
      let img = f.avatar.files[0];
      if (img) {
        if (img.size > 350000) throw Error("Use um avatar de até 350 KB.");
        p.pic = await new Promise((resolve, reject) => {
          let r = new FileReader();
          r.onload = () => resolve(r.result);
          r.onerror = reject;
          r.readAsDataURL(img);
        });
      }
      delete v.avatar;
      Object.assign(p, v, {
        sample: false,
        id: id || uid(),
        goal: Number(v.goal),
      });
      if (!id) state.profiles.push(p);
      await save();
    },
  );
}
const types = {
    idea: "ideas",
    lib: "library",
    task: "tasks",
    metric: "metrics",
  },
  labels = {
    idea: "Ideia",
    lib: "Item da biblioteca",
    task: "Tarefa",
    metric: "Registro semanal",
  },
  met = [
    "Seguidores",
    "Alcance",
    "Curtidas",
    "Comentários",
    "Salvamentos",
    "Compartilhamentos",
  ];
function editor(t, id) {
  if (!ensureP()) return;
  let arr = state[types[t]],
    x = arr.find((z) => z.id === id) || { id: uid(), p: scope },
    html = select("p", "Perfil", optP(x.p));
  if (t !== "metric")
    html += field("title", "Título", x.title, "text", "required");
  if (t === "idea")
    html +=
      field("tags", "Tags", x.tags) +
      select(
        "priority",
        "Prioridade",
        opts(["Média", "Alta", "Baixa"], x.priority),
      );
  if (t === "lib")
    html +=
      select(
        "type",
        "Categoria",
        opts(["Hashtags", "Legenda", "CTA"], x.type),
      ) +
      field("topic", "Tema", x.topic) +
      area("body", "Conteúdo", x.body);
  if (t === "task")
    html +=
      field("date", "Prazo", x.date, "date") +
      select(
        "status",
        "Status",
        opts(["Pendente", "Em andamento", "Concluída"], x.status),
      ) +
      select(
        "post",
        "Post relacionado",
        '<option value="">Nenhum</option>' +
          state.posts
            .map(
              (p) =>
                '<option value="' +
                p.id +
                '" ' +
                (p.id === x.post ? "selected" : "") +
                ">" +
                esc(p.title) +
                "</option>",
            )
            .join(""),
      );
  if (t === "metric")
    html +=
      field(
        "date",
        "Semana de referência",
        x.date || D(monday(now)),
        "date",
        "required",
      ) +
      '<div class="pair">' +
      met
        .map((n, i) =>
          field("m" + i, n, x["m" + i] || 0, "number", 'min="0" required'),
        )
        .join("") +
      "</div>";
  form(
    labels[t],
    html + (id ? btn("del:" + types[t] + ":" + id, "Excluir") : ""),
    async (v) => {
      if (v.post && state.posts.find((p) => p.id === v.post)?.p !== v.p)
        throw Error("Escolha um post do mesmo perfil.");
      if (t === "metric") {
        v.date = D(monday(dt(v.date)));
        if (arr.some((z) => z.id !== id && z.p === v.p && z.date === v.date))
          throw Error("Já existe um registro para esta semana.");
      }
      Object.assign(x, v, { sample: false, created: x.created || D() });
      if (!id) arr.push(x);
      await save();
    },
  );
}
function other() {
  if (page === 7)
    return group(
      "Meus perfis",
      state.profiles
        .map(
          (p) =>
            '<div class="item">' +
            av(p) +
            "<div><b>" +
            esc(p.name) +
            '</b><span class="meta">' +
            esc(p.user) +
            '</span></div><span class="spacer"></span>' +
            btn("profile:" + p.id, "Editar") +
            btn("igDeleteProfile:" + p.id, "Excluir") +
            "</div>",
        )
        .join("") || empty(),
    );
  let t = ["idea", "lib", "metric", "task"][page - 3],
    a = selected(state[types[t]]);
  let list = a
    .map(
      (x) =>
        '<div class="item"><div><strong>' +
        esc(x.title || fmt(dt(x.date), { day: "numeric", month: "long" })) +
        '</strong><span class="meta">' +
        dot(prof(x.p)) +
        esc(prof(x.p).name) +
        " · " +
        esc(x.priority || x.type || x.status || x.m0 + " seguidores") +
        (x.tags ? " · " + esc(x.tags) : "") +
        (x.body ? " · " + esc(x.body) : "") +
        '</span></div><span class="spacer"></span>' +
        (t === "idea"
          ? btn("convert:" + x.id, "Criar post")
          : t === "lib"
            ? btn("copy:" + x.id, "Copiar")
            : "") +
        btn(t + ":" + x.id, "Editar") +
        "</div>",
    )
    .join("");
  let extra = "";
  if (t === "metric") {
    let ranking = selected(state.posts)
      .filter((p) => p.status === 5 && p.stats?.[0] > 0)
      .sort((a, b) => b.stats[0] - a.stats[0]);
    extra =
      '<div class="twocol">' +
      group(
        "Evolução de seguidores",
        selProfiles()
          .map((p) => {
            let z = a
                .filter((x) => x.p === p.id)
                .sort((x, y) => x.date.localeCompare(y.date)),
              mx = Math.max(1, ...z.map((x) => +x.m0));
            return (
              "<p>" +
              dot(p) +
              esc(p.name) +
              "</p>" +
              z
                .map(
                  (x) =>
                    '<div class="goal"><span class="meta">' +
                    esc(x.date) +
                    " · " +
                    Number(x.m0) +
                    '</span><div class="track"><i style="width:' +
                    (Number(x.m0) / mx) * 100 +
                    "%;background:" +
                    color(p.color) +
                    '"></i></div></div>',
                )
                .join("")
            );
          })
          .join(""),
      ) +
      group(
        "Melhores posts por alcance",
        ranking
          .map(
            (p) =>
              item(p) +
              "<small>" +
              Number(p.stats[0]) +
              " contas alcançadas</small>",
          )
          .join("") || empty(),
      ) +
      "</div>";
  }
  return (
    extra +
    group(
      ["Ideias salvas", "Itens salvos", "Registros semanais", "Minhas tarefas"][
        page - 3
      ],
      list || empty(),
    )
  );
}
function account() {
  modal(
    "Minha conta",
    "<p>" +
      esc(email) +
      '</p><div class="actions">' +
      btn("signout", "Sair") +
      btn("clean", "Apagar exemplos") +
      "</div>",
  );
}
function search() {
  modal(
    "Busca global",
    '<input id="query" placeholder="Buscar posts, ideias ou hashtags" autofocus><div id="results"></div>',
  );
  $("#query").oninput = (e) => {
    let term = e.target.value.toLocaleLowerCase().trim();
    $("#results").innerHTML = term
      ? [
          ["posts", "post"],
          ["ideas", "idea"],
          ["library", "lib"],
        ]
          .flatMap(([k, t]) =>
            selected(state[k])
              .filter((x) =>
                [x.title, x.tags, x.body].some((s) =>
                  s?.toLowerCase().includes(term),
                ),
              )
              .map((x) => btn(t + ":" + x.id, esc(x.title), "item")),
          )
          .join("") || empty()
      : "";
  };
}
function exportCSV() {
  let rows = [
    ["Perfil", "Título", "Formato", "Status", "Data e hora"],
    ...filtered()
      .filter((p) => p.date?.startsWith(D(cal).slice(0, 7)))
      .map((p) => [
        prof(p.p).name,
        p.title,
        p.format,
        stages[p.status],
        p.date,
      ]),
  ];
  let url = URL.createObjectURL(
    new Blob(
      [
        "\ufeff" +
          rows
            .map((r) =>
              r
                .map(
                  (x) =>
                    '"' +
                    String(x ?? "")
                      .replace(/^[=+@-]/, "'$&")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(";"),
            )
            .join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  let a = document.createElement("a");
  a.href = url;
  a.download = "calendario-" + D(cal).slice(0, 7) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function act(s) {
  let [t, id, k] = s.split(":");
  if (t.startsWith("ig")) return actionIG(t, id, k);
  if (t === "nav") return showPage(+id);
  if (t === "close") return dlg.close();
  if (t === "theme") {
    localStorage.theme = localStorage.theme === "dark" ? "light" : "dark";
    return render();
  }
  if (t === "scope") {
    scope = id || "";
    dlg.close();
    return render();
  }
  if (t === "profilesel")
    return modal(
      "Selecionar perfil",
      btn("scope", "Todos os perfis", "item") +
        state.profiles
          .map((p) => btn("scope:" + p.id, dot(p) + esc(p.name), "item"))
          .join(""),
    );
  if (t === "more")
    return modal(
      "Menu",
      pages
        .map((n, i) => btn("nav:" + i, ic(i === 8 ? 7 : i) + n, "item"))
        .join("") +
        btn("theme", "Alternar tema", "item") +
        btn("account", "Minha conta", "item"),
    );
  if (t === "new" || t === "day" || t === "post")
    return post(t === "post" ? id : null, t === "day" ? id : null);
  if (t === "profile") return profile(id);
  if (types[t]) return editor(t, id);
  if (t === "convert")
    return post(
      null,
      null,
      state.ideas.find((x) => x.id === id),
    );
  if (t === "del") {
    if (
      await askConfirm(
        "Este registro será removido permanentemente. Deseja continuar?",
        { title: "Excluir registro" },
      )
    ) {
      state[id] = state[id].filter((x) => x.id !== k);
      await save();
      notify("Registro excluído.");
    }
    return;
  }
  if (t === "copy" || t === "copyPost") {
    await navigator.clipboard.writeText(
      t === "copy"
        ? state.library.find((x) => x.id === id).body
        : [
            dlg.querySelector("[name=caption]").value,
            dlg.querySelector("[name=tags]").value,
          ].join("\n\n"),
    );
    return notify("Copiado.");
  }
  if (t === "dup") {
    let p = structuredClone(state.posts.find((x) => x.id === id));
    Object.assign(p, {
      id: uid(),
      title: p.title + " (cópia)",
      status: 0,
      sample: false,
    });
    state.posts.push(p);
    await save();
    return post(p.id);
  }
  if (t === "file") {
    let f = state.posts.find((x) => x.id === id).files[k],
      a = document.createElement("a");
    a.href = "/api/file/" + encodeURIComponent(f.id);
    a.download = f.name;
    a.click();
    return;
  }
  if (t === "weekly") {
    weekly = !weekly;
    return render();
  }
  if (t === "prev" || t === "next") {
    let n = t === "next" ? 1 : -1;
    cal = weekly
      ? add(cal, n * 7)
      : new Date(cal.getFullYear(), cal.getMonth() + n, 1);
    return render();
  }
  if (t === "pdf") {
    weekly = false;
    render();
    return print();
  }
  if (t === "csv") return exportCSV();
  if (t === "search") return search();
  if (t === "alerts")
    return modal(
      "Posts de hoje e atrasados",
      alerts().map(item).join("") || empty(),
    );
  if (t === "account") return account();
  if (t === "signout") {
    await api("logout", "POST", {});
    email = "";
    scope = "";
    location.replace("/login");
    return;
  }
  if (
    t === "clean" &&
    (await askConfirm(
      "Os dados de exemplo serão apagados. Perfis com conteúdo próprio serão preservados.",
      { title: "Limpar dados de exemplo", confirmLabel: "Limpar dados" },
    ))
  ) {
    let used = new Set();
    for (let key of ["posts", "ideas", "tasks", "metrics", "library"]) {
      state[key] = state[key].filter((x) => !x.sample);
      state[key].forEach((x) => used.add(x.p));
    }
    state.profiles = state.profiles.filter((p) => !p.sample || used.has(p.id));
    scope = "";
    await save();
  }
}
document.onclick = (e) => {
  let b = e.target.closest("[data-act]");
  if (b) act(b.dataset.act).catch((err) => notify(err.message));
  else if (e.target.classList.contains("cell"))
    post(null, e.target.dataset.day);
};
document.onchange = (e) => {
  if (e.target.id === "week") week = +e.target.value;
  else if (e.target.id === "ff") filterF = e.target.value;
  else if (e.target.id === "fs") filterS = e.target.value;
  else return;
  render();
};
document.onkeydown = (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    search();
  }
};
document.ondragstart = (e) => {
  let x = e.target.closest("[data-drag]");
  if (x) e.dataTransfer.setData("text/plain", x.dataset.drag);
};
document.ondragover = (e) => {
  if (e.target.closest("[data-day],[data-stage]")) e.preventDefault();
};
document.ondrop = (e) => {
  let z = e.target.closest("[data-day],[data-stage]"),
    p = state.posts.find((x) => x.id === e.dataTransfer.getData("text/plain"));
  if (!z || !p) return;
  e.preventDefault();
  if (z.dataset.day)
    p.date = z.dataset.day + "T" + (p.date?.slice(11) || "10:00");
  else p.status = +z.dataset.stage;
  save();
};
if (new URLSearchParams(location.search).has("instagram")) {
  page = 8;
  notify(
    new URLSearchParams(location.search).get("instagram") === "conectado"
      ? "Instagram conectado."
      : "Autorização não concluída. Confira a conta, o consentimento e o endereço de retorno.",
  );
  history.replaceState(null, "", "/");
}
sync();
